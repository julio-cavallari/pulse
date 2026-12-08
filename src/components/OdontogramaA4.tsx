import React from "react";
import Odontograma2D from "./Odontograma2D";
import { type DentalMark, dentalMarkLabel } from "../lib/dental";

/**
 * Bloco do odontograma no A4.
 *
 * Precisa caber em meia página com a legenda legível a 100%: fonte em pt,
 * nada de cor como única informação (o A4 pode sair em preto e branco) e a
 * lista em texto ao lado garante que nenhuma marca dependa só do desenho.
 */
export function OdontogramaA4({
  marks,
  title = "Odontograma",
  compacto = false,
}: {
  marks: DentalMark[];
  title?: string;
  /** Sem legenda (quando o documento já é curto e o desenho basta). */
  compacto?: boolean;
}) {
  if (!marks.length) return null;
  return (
    <section className="dc-odonto-a4">
      <h2>{title}</h2>
      <div className="dc-odonto-a4-grid">
        <Odontograma2D marks={marks} readOnly legenda={!compacto} />
        <ul className="dc-odonto-a4-lista">
          {marks.map((m, i) => (
            <li key={`${m.fdi}-${m.face}-${m.cond}-${i}`}>{dentalMarkLabel(m)}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
