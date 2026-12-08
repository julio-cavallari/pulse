import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource-variable/manrope";
import "@fontsource-variable/plus-jakarta-sans";
import "../src/styles/tokens.css";
import "../src/styles/odontograma.css";
import { OdontogramaA4 } from "../src/components/OdontogramaA4";
import { DENTAL_CONDS, type DentalMark, type DentalCond, type DentalFace } from "../src/lib/dental";

const faces: Array<DentalFace | null> = [null, "oclusal", "mesial"];
const TODAS: DentalMark[] = [];
let i = 0;
for (const q of [1, 2, 3, 4]) for (let p = 1; p <= 8; p++) {
  TODAS.push({ fdi: q * 10 + p, face: faces[i % 3], cond: DENTAL_CONDS[i % DENTAL_CONDS.length] as DentalCond, note: "" });
  i++;
}

function App() {
  return (
    <div style={{ padding: 20, background: "#fff", color: "#000", fontFamily: "serif" }}>
      <div style={{ maxWidth: "180mm", margin: "0 auto" }}>
        <h1 style={{ fontSize: "14pt", margin: "0 0 4mm" }}>Prontuário — teste de impressão</h1>
        <p style={{ fontSize: "10pt", margin: "0 0 6mm" }}>
          Documento de teste para verificar o odontograma no A4 (32 dentes, 9 condições).
        </p>
        <OdontogramaA4 marks={TODAS} />
      </div>
    </div>
  );
}
ReactDOM.createRoot(document.getElementById("root")!).render(<App />);
