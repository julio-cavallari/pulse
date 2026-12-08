import React, { useState } from "react";
import ReactDOM from "react-dom/client";
import "@fontsource-variable/manrope";
import "@fontsource-variable/plus-jakarta-sans";
import "../src/styles/tokens.css";
import Odontograma2D from "../src/components/Odontograma2D";
import { COND_LABEL, DENTAL_CONDS, type DentalCond, type DentalMark } from "../src/lib/dental";

// Uma marca de cada condição, espalhada por dentes e faces.
const TODAS: DentalMark[] = [
  { fdi: 18, face: null, cond: "ausente", note: "" },
  { fdi: 16, face: "oclusal", cond: "carie", note: "" },
  { fdi: 14, face: "mesial", cond: "restauracao", note: "" },
  { fdi: 21, face: null, cond: "coroa", note: "" },
  { fdi: 23, face: "vestibular", cond: "fratura", note: "" },
  { fdi: 25, face: null, cond: "implante", note: "" },
  { fdi: 46, face: null, cond: "canal", note: "" },
  { fdi: 36, face: null, cond: "extracao_indicada", note: "" },
  { fdi: 31, face: null, cond: "lesao_periapical", note: "" },
  { fdi: 47, face: "distal", cond: "carie", note: "" },
  { fdi: 37, face: "lingual", cond: "restauracao", note: "" },
];

function App() {
  const [marks, setMarks] = useState<DentalMark[]>(TODAS);
  const [cond, setCond] = useState<DentalCond>("carie");
  const [sel, setSel] = useState<number | null>(null);
  return (
    <div style={{ display: "grid", gap: 14, padding: 24, maxWidth: 1100, margin: "0 auto" }}>
      <h1 style={{ font: "800 22px/1.2 'Plus Jakarta Sans Local', sans-serif", margin: 0 }}>Odontograma 2D — verificação</h1>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {DENTAL_CONDS.map((c) => (
          <button key={c} onClick={() => setCond(c)}
            style={{ font: "600 11.5px/1 sans-serif", padding: "6px 10px", borderRadius: 999,
              border: "1px solid " + (cond === c ? "#2f6bff" : "#d7dce6"),
              background: cond === c ? "#2f6bff" : "#fff", color: cond === c ? "#fff" : "#4c566b", cursor: "pointer" }}>
            {COND_LABEL[c]}
          </button>
        ))}
        <span style={{ font: "600 12px/1 sans-serif", alignSelf: "center" }}>
          {sel === null ? "nada" : sel} · {marks.length} marcas
        </span>
        <button onClick={() => setMarks(TODAS)} style={{ font: "700 12px/1 sans-serif", padding: "7px 12px", borderRadius: 8, cursor: "pointer" }}>Restaurar</button>
      </div>
      <Odontograma2D marks={marks} onChange={setMarks} cond={cond} selected={sel} onDente={setSel} />
      <h2 style={{ font: "800 15px/1.2 'Plus Jakarta Sans Local', sans-serif", margin: 0 }}>Impressão (sem legenda, denso)</h2>
      <Odontograma2D marks={marks} readOnly legenda={false} />
    </div>
  );
}
ReactDOM.createRoot(document.getElementById("root")!).render(<App />);
