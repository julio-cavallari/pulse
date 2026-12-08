import React, { useState } from "react";
import ReactDOM from "react-dom/client";
import "@fontsource-variable/manrope";
import "@fontsource-variable/plus-jakarta-sans";
import "../src/styles/tokens.css";
import ArcadaView from "../src/components/ArcadaView";
import { BodyMap, type BodyMark } from "../src/components/BodyMap";
import { ModeloTabs, type Modelo } from "../src/components/ModeloTabs";
import type { DentalMark } from "../src/lib/dental";

const DENTAIS: DentalMark[] = [
  { fdi: 36, face: "oclusal", cond: "carie", note: "sulco" },
  { fdi: 11, face: null, cond: "coroa", note: "" },
  { fdi: 38, face: null, cond: "ausente", note: "siso extraído" },
];

function App() {
  const [modelo, setModelo] = useState<Modelo>("arcada");
  const [dental, setDental] = useState<DentalMark[]>(DENTAIS);
  const [corpo, setCorpo] = useState<BodyMark[]>([]);
  return (
    <div style={{ display: "grid", gap: 16, padding: 24, maxWidth: 1100, margin: "0 auto" }}>
      <h1 style={{ font: "800 22px/1.2 'Plus Jakarta Sans Local', sans-serif", margin: 0 }}>
        ModeloTabs — um canvas por vez
      </h1>
      <p style={{ font: "600 12px/1.4 sans-serif", margin: 0, color: "#4c566b" }}>
        canvas no DOM: <b id="ncanvas">{document.querySelectorAll("canvas").length}</b> · modelo: <b id="nmodelo">{modelo}</b>
      </p>
      <ModeloTabs
        modelo={modelo}
        onChange={(m) => { setModelo(m); (window as any).__troca = m; }}
        arcadaPrimeiro
        badgeArcada={dental.length}
        badgeCorpo={corpo.length}
      >
        {(m) =>
          m === "arcada" ? (
            <ArcadaView marks={dental} onChange={setDental} history={[]} />
          ) : (
            <BodyMap marks={corpo} onChange={setCorpo} history={[]} />
          )
        }
      </ModeloTabs>
    </div>
  );
}
ReactDOM.createRoot(document.getElementById("root")!).render(<App />);
