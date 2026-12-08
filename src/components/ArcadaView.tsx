import React, { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Check, Loader2, Trash2 } from "lucide-react";
import Arcada3D from "./Arcada3D";
import Odontograma2D from "./Odontograma2D";
import {
  COND_LABEL,
  DENTAL_CONDS,
  DENTAL_FACES,
  FDI_3D,
  type DentalCond,
  type DentalFace,
  type DentalMark,
  type DentalMarkHistory,
  fdiToLabel,
  historyForTooth,
  marcasSoNo2D,
} from "../lib/dental";
import "../styles/arcada-view.css";

const Arcada3DLazy = React.lazy(() => import("./Arcada3D"));

/**
 * A aba da arcada: decide 3D ou 2D, guarda o estado clínico e o dente escolhido.
 *
 * O estado (marcas + seleção) vive AQUI, acima do canvas, para sobreviver à
 * troca de aba do ModeloTabs. Só o contexto WebGL é descartado.
 */

function temWebgl(): boolean {
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export default function ArcadaView({
  marks,
  onChange,
  history = [],
  readOnly = false,
  clinicNome,
}: {
  marks: DentalMark[];
  onChange: (next: DentalMark[]) => void;
  history?: DentalMarkHistory[];
  readOnly?: boolean;
  clinicNome?: string;
}) {
  const [modo, setModo] = useState<"3d" | "2d">(() => (temWebgl() ? "3d" : "2d"));
  const [selected, setSelected] = useState<number | null>(null);
  const [cond, setCond] = useState<DentalCond>("carie");
  const [face, setFace] = useState<DentalFace | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const suporta3d = useMemo(() => temWebgl(), []);
  const so2d = useMemo(() => marcasSoNo2D(marks), [marks]);

  const doDente = useMemo(() => (selected === null ? [] : marks.filter((m) => m.fdi === selected)), [marks, selected]);
  const histDente = useMemo(() => (selected === null ? [] : historyForTooth(history, selected)), [history, selected]);

  // Ao trocar de dente, limpa o rascunho (face/nota) e adota a condição já usada nele.
  useEffect(() => {
    setFace(null);
    setNote("");
    const primeira = doDente[0];
    if (primeira) {
      setCond(primeira.cond);
      setFace(primeira.face);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  /** Condição só por face quando ela existe por superfície. */
  const condAceitaFace = useMemo(
    () => COND_DE_SUPERFICIE_LOCAL.has(cond),
    [cond],
  );

  useEffect(() => {
    if (!condAceitaFace) setFace(null);
  }, [condAceitaFace]);

  const marcar = () => {
    if (selected === null || readOnly) return;
    const novo: DentalMark = { fdi: selected, face: condAceitaFace ? face : null, cond, note: note.trim().slice(0, 200) };
    const existe = marks.find((m) => m.fdi === novo.fdi && m.face === novo.face && m.cond === novo.cond);
    if (existe) {
      // Já marcado: atualiza a observação em vez de duplicar.
      onChange(marks.map((m) => (m === existe ? { ...m, note: novo.note } : m)));
    } else {
      onChange([...marks, novo]);
    }
    setNote("");
  };

  const tirar = (m: DentalMark) => {
    if (readOnly) return;
    onChange(marks.filter((x) => x !== m));
  };

  return (
    <div className="arv">
      <div className="arv-top">
        <div className="arv-top-left">
          <span className="field-label">Arcada dentária</span>
          {marks.length > 0 && (
            <span className="badge badge-info">
              {marks.length} {marks.length === 1 ? "marca" : "marcas"}
            </span>
          )}
        </div>
        {suporta3d && (
          <div className="arv-seg" role="group" aria-label="Modo de visualização">
            <button type="button" aria-pressed={modo === "3d"} className={modo === "3d" ? "is-on" : ""} onClick={() => setModo("3d")}>
              3D
            </button>
            <button type="button" aria-pressed={modo === "2d"} className={modo === "2d" ? "is-on" : ""} onClick={() => setModo("2d")}>
              Odontograma
            </button>
          </div>
        )}
      </div>

      {so2d.length > 0 && (
        <p className="arv-aviso">
          <AlertTriangle size={14} />
          {so2d.length === 1
            ? `O dente ${so2d[0].fdi} está marcado só no odontograma: o modelo 3D não tem terceiros molares.`
            : `${so2d.length} marcas estão só no odontograma (o modelo 3D não tem terceiros molares).`}
        </p>
      )}

      {modo === "3d" && suporta3d ? (
        <React.Suspense
          fallback={
            <div className="arv-loading">
              <Loader2 size={18} className="arv-spin" /> Abrindo a arcada…
            </div>
          }
        >
          <Arcada3DLazy
            marks={marks}
            history={history}
            readOnly={readOnly}
            selected={selected}
            onSelect={setSelected}
            onFail={() => setModo("2d")}
          />
        </React.Suspense>
      ) : (
        <Odontograma2D
          marks={marks}
          onChange={onChange}
          cond={cond}
          selected={selected}
          onDente={setSelected}
          readOnly={readOnly}
        />
      )}

      {selected !== null && (
        <section className="arv-painel" aria-label={`Dente ${selected}`}>
          <header className="arv-painel-head">
            <div>
              <h4>{fdiToLabel(selected)}</h4>
              <p>
                {doDente.length} {doDente.length === 1 ? "marca" : "marcas"} nesta consulta
                {histDente.length ? ` · ${histDente.length} no histórico` : ""}
              </p>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSelected(null)}>
              Fechar
            </button>
          </header>

          {!readOnly && (
            <div className="arv-form">
              <div className="arv-faces" role="group" aria-label="Face do dente">
                <button
                  type="button"
                  className={face === null ? "is-on" : ""}
                  aria-pressed={face === null}
                  onClick={() => setFace(null)}
                >
                  Dente inteiro
                </button>
                {DENTAL_FACES.map((f) => (
                  <button
                    key={f}
                    type="button"
                    className={face === f ? "is-on" : ""}
                    aria-pressed={face === f}
                    disabled={!condAceitaFace}
                    title={condAceitaFace ? f : `${COND_LABEL[cond]} é do dente inteiro`}
                    onClick={() => setFace(f)}
                  >
                    {f}
                  </button>
                ))}
              </div>

              <div className="arv-conds" role="group" aria-label="Condição">
                {DENTAL_CONDS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`arv-cond t-${c === cond ? "on" : "off"}${c === cond ? " is-on" : ""}`}
                    aria-pressed={c === cond}
                    onClick={() => setCond(c)}
                  >
                    {COND_LABEL[c]}
                  </button>
                ))}
              </div>

              <div className="arv-note">
                <input
                  className="input"
                  placeholder="Observação (até 200 caracteres)"
                  maxLength={200}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
                <button type="button" className="btn btn-primary btn-sm" onClick={marcar} disabled={busy}>
                  <Check size={14} /> Marcar
                </button>
              </div>
            </div>
          )}

          {(doDente.length > 0 || histDente.length > 0) && (
            <div className="arv-lista">
              <span className="field-label">Registrado</span>
              <ul>
                {doDente.map((m) => (
                  <li key={`${m.fdi}-${m.face}-${m.cond}`}>
                    <span className={`arv-dot t-${tomDe(m.cond)}`} aria-hidden="true" />
                    <strong>{COND_LABEL[m.cond]}</strong>
                    {m.face ? <em> · {m.face}</em> : null}
                    {m.note ? <span className="arv-obs"> — {m.note}</span> : null}
                    {!readOnly && (
                      <button type="button" className="arv-del" onClick={() => tirar(m)} aria-label={`Tirar ${COND_LABEL[m.cond]}`}>
                        <Trash2 size={13} />
                      </button>
                    )}
                  </li>
                ))}
                {histDente
                  .filter((h) => !doDente.some((m) => m.face === h.face && m.cond === h.cond))
                  .map((h) => (
                    <li key={`h-${h.date}-${h.face}-${h.cond}`} className="is-past">
                      <span className={`arv-dot t-${tomDe(h.cond)}`} aria-hidden="true" />
                      {COND_LABEL[h.cond]}
                      {h.face ? <em> · {h.face}</em> : null}
                      <span className="arv-data">{new Date(h.date).toLocaleDateString("pt-BR")}</span>
                    </li>
                  ))}
              </ul>
            </div>
          )}
        </section>
      )}

      <p className="arv-credito">Arcada 3D: BodyParts3D © DBCLS (CC BY-SA 2.1 JP), via OrganUI</p>
    </div>
  );
}

/** Cópia local para não importar do módulo de tipos um conjunto que é regra de UI. */
const COND_DE_SUPERFICIE_LOCAL = new Set<DentalCond>(["carie", "restauracao", "fratura"]);

function tomDe(c: DentalCond): string {
  if (c === "carie" || c === "fratura" || c === "lesao_periapical") return "hot";
  if (c === "ausente" || c === "extracao_indicada") return "warm";
  if (c === "restauracao") return "calm";
  return "info";
}
