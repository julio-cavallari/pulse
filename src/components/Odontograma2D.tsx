import React, { useMemo } from "react";
import {
  COND_LABEL,
  COND_TONE,
  DENTAL_CONDS,
  DENTAL_FACES,
  type DentalCond,
  type DentalFace,
  type DentalMark,
  fdiToLabel,
} from "../lib/dental";
import { ALTURA, DENTE, LARGURA, MARGEM, SLOTS, GAP, LINHA_MEDIA, FACES_POLIGONO, ordemVisual, posicaoDente } from "../lib/odontograma";
import "../styles/odontograma.css";

/*
 * Odontograma 2D.
 *
 * É o fallback sem WebGL e a base da impressão A4 — não uma versão pobre do 3D.
 * Cobre os 32 FDI (inclusive os sisos, que o modelo 3D não tem) e é o formato
 * que o dentista já lê.
 *
 * Desenho clássico em cruz: superior em cima (18→11 | 21→28), inferior embaixo
 * (48→41 | 31→38). Cada dente é uma coroa quadrada com as 5 faces clicáveis.
 */

type Props = {
  marks: DentalMark[];
  onChange?: (next: DentalMark[]) => void;
  /** Condição aplicada ao clicar (vem do painel). */
  cond?: DentalCond;
  onDente?: (fdi: number) => void;
  selected?: number | null;
  readOnly?: boolean;
  /** Mostra a legenda das condições (desligar na impressão compacta). */
  legenda?: boolean;
};

export default function Odontograma2D({
  marks,
  onChange,
  cond = "carie",
  onDente,
  selected = null,
  readOnly = false,
  legenda = true,
}: Props) {
  const porDente = useMemo(() => {
    const map = new Map<number, DentalMark[]>();
    for (const m of marks) {
      const lista = map.get(m.fdi) ?? [];
      lista.push(m);
      map.set(m.fdi, lista);
    }
    return map;
  }, [marks]);

  const alternar = (fdi: number, face: DentalFace | null) => {
    if (readOnly || !onChange) return;
    onDente?.(fdi);
    const existe = marks.find((m) => m.fdi === fdi && m.face === face && m.cond === cond);
    if (existe) {
      onChange(marks.filter((m) => m !== existe));
      return;
    }
    onChange([...marks, { fdi, face, cond, note: "" }]);
  };

  return (
    <div className={`odo ${readOnly ? "is-readonly" : ""}`}>
      <svg
        className="odo-svg"
        viewBox={`0 0 ${LARGURA} ${ALTURA}`}
        role="img"
        aria-label="Odontograma, 32 dentes com numeração FDI"
      >
        <line
          x1={MARGEM + 8 * (DENTE + GAP) + (DENTE + LINHA_MEDIA) / 2}
          y1={MARGEM - 6}
          x2={MARGEM + 8 * (DENTE + GAP) + (DENTE + LINHA_MEDIA) / 2}
          y2={ALTURA - MARGEM + 6}
          className="odo-linha-media"
        />
        {ordemVisual().map((fdi) => (
          <Dente
            key={fdi}
            fdi={fdi}
            marcas={porDente.get(fdi) ?? []}
            selecionado={selected === fdi}
            onFace={alternar}
          />
        ))}
      </svg>

      {legenda && (
        <ul className="odo-legenda" aria-label="Legenda das condições">
          {DENTAL_CONDS.map((c) => (
            <li key={c}>
              <span className={`odo-amostra t-${COND_TONE[c]}`} aria-hidden="true">
                {marcaVisual(c)}
              </span>
              {COND_LABEL[c]}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Formas das condições no odontograma.
 *
 * Cada condição precisa ser distinguível por FORMA, não só por cor: o A4 sai
 * em preto e branco e parte dos dentistas e pacientes tem daltonismo. Cárie e
 * restauração usavam a mesma barra e só a cor mudava — isso foi corrigido.
 */
export function formaDaCondicao(c: DentalCond): {
  /** Símbolo do dente inteiro (ou da face, quando a condição é de superfície). */
  simbolo: string;
  /** `true` quando o símbolo é de traço (pinta a face inteira), `false` quando é marcador. */
  marcador: boolean;
} {
  switch (c) {
    case "carie":
      return { simbolo: "×", marcador: false };
    case "restauracao":
      return { simbolo: "▨", marcador: false };
    case "ausente":
      return { simbolo: "∅", marcador: true };
    case "extracao_indicada":
      return { simbolo: "⟋", marcador: true };
    case "coroa":
      return { simbolo: "◯", marcador: true };
    case "implante":
      return { simbolo: "⊓", marcador: true };
    case "canal":
      return { simbolo: "‖", marcador: true };
    case "fratura":
      return { simbolo: "⚡", marcador: true };
    case "lesao_periapical":
      return { simbolo: "◉", marcador: true };
  }
}

/** Para a legenda. */
export function marcaVisual(c: DentalCond): string {
  return formaDaCondicao(c).simbolo;
}

function Dente({
  fdi,
  marcas,
  selecionado,
  onFace,
}: {
  fdi: number;
  marcas: DentalMark[];
  selecionado: boolean;
  onFace: (fdi: number, face: DentalFace | null) => void;
}) {
  const { x, y } = posicaoDente(fdi);
  const inteiro = marcas.filter((m) => m.face === null);
  const tom =
    inteiro.find((m) => COND_TONE[m.cond] === "hot")?.cond ??
    inteiro.find((m) => COND_TONE[m.cond] === "warm")?.cond ??
    inteiro[0]?.cond ??
    null;

  return (
    <g className={`odo-dente${selecionado ? " is-sel" : ""}${tom ? ` t-${COND_TONE[tom]}` : ""}`}>
      <rect x={x} y={y} width={DENTE} height={DENTE} rx={7} className="odo-coroa" />
      {tom && (
        <text x={x + DENTE / 2} y={y + DENTE / 2 + 7} className="odo-simbolo">
          {marcaVisual(tom)}
        </text>
      )}
      {DENTAL_FACES.map((face) => {
        const daFace = marcas.filter((m) => m.face === face);
        const pontos = FACES_POLIGONO[face].map(([px, py]) => `${x + px},${y + py}`).join(" ");
        // A face mostra o símbolo da condição: preto e branco não depende de cor.
        const cx = x + FACES_POLIGONO[face].reduce((s, [px]) => s + px, 0) / FACES_POLIGONO[face].length;
        const cy = y + FACES_POLIGONO[face].reduce((s, [, py]) => s + py, 0) / FACES_POLIGONO[face].length;
        return (
          <g key={face}>
            <polygon
              points={pontos}
              className={`odo-face${daFace.length ? ` t-${COND_TONE[daFace[0].cond]}` : ""}`}
              onClick={() => onFace(fdi, face)}
              role="button"
              tabIndex={0}
              aria-label={`${fdiToLabel(fdi)}, face ${face}${daFace.length ? `, ${COND_LABEL[daFace[0].cond]}` : ""}`}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onFace(fdi, face);
                }
              }}
            >
              <title>{`${fdiToLabel(fdi)} — ${face}`}</title>
            </polygon>
            {daFace[0] && (
              <text x={cx} y={cy + 3.5} className={`odo-face-simbolo t-${COND_TONE[daFace[0].cond]}`}>
                {marcaVisual(daFace[0].cond)}
              </text>
            )}
          </g>
        );
      })}
      <text x={x + DENTE / 2} y={y + DENTE + 15} className="odo-fdi">
        {fdi}
      </text>
    </g>
  );
}
