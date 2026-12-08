import React, { useState } from "react";
import ReactDOM from "react-dom/client";
import "@fontsource-variable/manrope";
import "@fontsource-variable/plus-jakarta-sans";
import "../src/styles/tokens.css";
import Arcada3D from "../src/components/Arcada3D";
import { COND_LABEL, DENTAL_CONDS, type DentalCond, type DentalMark } from "../src/lib/dental";

const INICIAIS: DentalMark[] = [
  { fdi: 36, face: "oclusal", cond: "carie", note: "sulco profundo" },
  { fdi: 11, face: null, cond: "coroa", note: "" },
  { fdi: 21, face: "vestibular", cond: "restauracao", note: "" },
  { fdi: 46, face: null, cond: "canal", note: "" },
  { fdi: 38, face: null, cond: "ausente", note: "extraído" },
  { fdi: 24, face: null, cond: "fratura", note: "" },
];

function App() {
  const [marks, setMarks] = useState<DentalMark[]>(INICIAIS);
  const [selected, setSelected] = useState<number | null>(null);
  const [cond, setCond] = useState<DentalCond>("carie");

  const toggle = () => {
    if (selected === null) return;
    const existe = marks.findIndex((m) => m.fdi === selected && m.cond === cond);
    if (existe >= 0) setMarks(marks.filter((_, i) => i !== existe));
    else setMarks([...marks, { fdi: selected, face: null, cond, note: "" }]);
  };

  return (
    <div style={{ display: "grid", gap: 16, padding: 24, maxWidth: 1100, margin: "0 auto" }}>
      <h1 style={{ font: "800 22px/1.2 'Plus Jakarta Sans Local', sans-serif", margin: 0 }}>
        Arcada 3D — verificação
      </h1>
      <Arcada3D
        marks={marks}
        history={[{ fdi: 36, face: null, cond: "restauracao", note: "", date: "2026-05-01T10:00:00Z" }]}
        selected={selected}
        onSelect={setSelected}
        onFail={() => console.error("[arcada] falhou")}
      />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <span style={{ font: "600 12px/1 sans-serif" }}>
          {selected === null ? "Nenhum dente selecionado" : `Selecionado: ${selected}`}
        </span>
        {DENTAL_CONDS.map((c) => (
          <button
            key={c}
            onClick={() => setCond(c)}
            style={{
              font: "600 11.5px/1 sans-serif",
              padding: "6px 10px",
              borderRadius: 999,
              border: "1px solid " + (cond === c ? "#2f6bff" : "#d7dce6"),
              background: cond === c ? "#2f6bff" : "#fff",
              color: cond === c ? "#fff" : "#4c566b",
              cursor: "pointer",
            }}
          >
            {COND_LABEL[c]}
          </button>
        ))}
        <button onClick={toggle} style={{ font: "700 12px/1 sans-serif", padding: "7px 12px", borderRadius: 8, cursor: "pointer" }}>
          Alternar marca
        </button>
      </div>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(<App />);
