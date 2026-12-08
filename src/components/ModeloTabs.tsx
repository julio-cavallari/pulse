import React, { useEffect, useState } from "react";
import { CircleDot, Stethoscope } from "lucide-react";
import { type Modelo, defaultModelo, modeloInicial, salvarModelo, chaveModelo } from "../lib/modelo-clinico";

export { defaultModelo, modeloInicial, salvarModelo, chaveModelo };
export type { Modelo };

/*
 * Duas visões do mesmo paciente: corpo inteiro e arcada.
 *
 * REGRA: um canvas WebGL por vez. Só o modelo escolhido é montado; trocar de aba
 * desmonta o anterior (cada Body3D/Arcada3D já limpa renderer, geometrias e
 * canvas no cleanup). Dois contextos vivos custam GPU à toa e o navegador
 * limita a ~8-16 por aba.
 *
 * A escolha manual vence o default e é lembrada por usuário (localStorage).
 */

export function ModeloTabs({
  modelo,
  onChange,
  mostrarArcada,
  badgeArcada,
  badgeCorpo,
  children,
}: {
  modelo: Modelo;
  onChange: (m: Modelo) => void;
  /** A clínica atende odontologia (ou já existe marca dentária na nota). */
  mostrarArcada: boolean;
  badgeArcada?: number;
  badgeCorpo?: number;
  children: (m: Modelo) => React.ReactNode;
}) {
  // Só monta o modelo ativo: a garantia do "um canvas por vez" mora aqui.
  const [montado, setMontado] = useState<Modelo>(modelo);
  useEffect(() => setMontado(modelo), [modelo]);

  const abas: Array<{ id: Modelo; label: string; badge?: number; ico: React.ReactNode }> = [];
  if (mostrarArcada) {
    abas.push({ id: "arcada", label: "Arcada dentária", badge: badgeArcada, ico: <CircleDot size={14} /> });
  }
  abas.push({ id: "corpo", label: "Corpo inteiro", badge: badgeCorpo, ico: <Stethoscope size={14} /> });

  // Clínica sem odontologia não deve ficar presa na aba da arcada (dado antigo).
  useEffect(() => {
    if (!mostrarArcada && modelo === "arcada") onChange("corpo");
  }, [mostrarArcada, modelo, onChange]);

  return (
    <div className="p360-modelo">
      {abas.length > 1 && (
        <div className="p360-modelo-tabs" role="tablist" aria-label="Modelo clínico">
          {abas.map((a) => (
            <button
              key={a.id}
              type="button"
              role="tab"
              aria-selected={modelo === a.id}
              className={`p360-modelo-tab${modelo === a.id ? " is-active" : ""}`}
              onClick={() => {
                if (a.id === modelo) return;
                onChange(a.id);
              }}
            >
              {a.ico}
              {a.label}
              {typeof a.badge === "number" && a.badge > 0 && <span className="p360-modelo-badge">{a.badge}</span>}
            </button>
          ))}
        </div>
      )}
      <div className="p360-modelo-body">{montado === modelo ? children(modelo) : null}</div>
    </div>
  );
}
