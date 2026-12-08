import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { Bone, Layers, Minus, Plus, RotateCcw, X } from "lucide-react";
import {
  TONE_COLOR,
  fdiToLabel,
  type DentalMark,
  type DentalTone,
  toothTone,
} from "../lib/dental";
import "../styles/arcada3d.css";

/*
 * Arcada dentária do prontuário.
 *
 * Modelo: public/anatomia/arcada.glb, derivado do organui/teeth-3d
 * (BodyParts3D / Anatomography 4.3, CC BY-SA 2.1 Japan — ver CREDITOS.md).
 * 28 dentes + gengiva superior/inferior + maxilas + mandíbula, cada um com
 * extras.fdi e extras.kind. O clique é por DENTE (a face é escolhida no
 * painel); a câmera é enquadrada pelos dentes, nunca pelo osso.
 */

/**
 * Câmera: direção, up e QUANTO a arcada preenche o quadro (`d`).
 * `d = 1` encaixa a arcada inteira com a folga de `distanciaPara`; menor que 1
 * aproxima (corta as bordas de propósito); maior que 1 afasta.
 */
export const VIEWS = {
  frente: { label: "Frente", dir: [0.02, 0.04, 1], up: [0, 1, 0], d: 1 },
  sorriso: { label: "Sorriso", dir: [0.05, 0.12, 1], up: [0, 1, 0], d: 0.78 },
  oclusal: { label: "Oclusal", dir: [0, 1, 0.02], up: [0, 0, -1], d: 1 },
  inferior: { label: "Inferior", dir: [0, -1, 0.02], up: [0, 0, 1], d: 1 },
  tres_quartos: { label: "3/4", dir: [0.8, 0.3, 0.9], up: [0, 1, 0], d: 1 },
  lado: { label: "Lado", dir: [1, 0.04, 0.04], up: [0, 1, 0], d: 1 },
} as const;

export type ArcadaViewKey = keyof typeof VIEWS;

type LayerKey = "gengiva" | "osso";
export const LAYER_LABEL: Record<LayerKey, string> = {
  gengiva: "Gengiva",
  osso: "Osso",
};

/** Distância da câmera para caber uma esfera de raio `r` com folga. */
export function distanciaCamera(span: number, fovDeg: number, fator: number): number {
  return (span / 2 / Math.tan(((fovDeg / 2) * Math.PI) / 180)) * fator;
}

interface PartInfo {
  fdi: number | null;
  kind: "tooth" | "gum" | "bone" | null;
  mesh: THREE.Mesh;
  center: THREE.Vector3;
  radius: number;
  root: THREE.Object3D;
}

const reduceMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export default function Arcada3D({
  marks,
  history = [],
  readOnly = false,
  selected = null,
  onSelect,
  onFail,
}: {
  marks: DentalMark[];
  history?: Array<DentalMark & { date: string }>;
  readOnly?: boolean;
  selected?: number | null;
  onSelect?: (fdi: number | null) => void;
  onFail?: () => void;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const pinsRef = useRef<HTMLDivElement | null>(null);
  const api = useRef<{
    parts: Map<number, PartInfo>;
    gums: THREE.Object3D[];
    bones: THREE.Object3D[];
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    home: { pos: THREE.Vector3; target: THREE.Vector3 };
    tween: (pos: THREE.Vector3, target: THREE.Vector3) => void;
    paint: () => void;
    kick: () => void;
    aplicarClip: () => void;
    span: number;
    distanciaPara: (fator: number) => number;
  } | null>(null);

  const [progress, setProgress] = useState(0);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [hover, setHover] = useState<{ fdi: number; x: number; y: number } | null>(null);
  const [view, setView] = useState<ArcadaViewKey>("sorriso");
  const [layers, setLayers] = useState<Record<LayerKey, boolean>>({ gengiva: true, osso: false });

  // Estado lido pelo laço de desenho sem recriar a cena.
  const live = useRef({
    hover: null as number | null,
    selected: null as number | null,
    tones: new Map<number, DentalTone>(),
  });

  const toneMap = useMemo(() => {
    const map = new Map<number, DentalTone>();
    const todas: DentalMark[] = [...marks, ...history];
    const fdis = new Set(todas.map((m) => m.fdi));
    for (const fdi of fdis) {
      const tone = toothTone(todas, fdi);
      if (tone) map.set(fdi, tone);
    }
    return map;
  }, [marks, history]);

  // Vista atual, lida pelo ResizeObserver sem recriar a cena.
  const viewRef = useRef<ArcadaViewKey>(view);
  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  // ---------- Cena ----------
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let raf = 0;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch {
      setFailed(true);
      onFail?.();
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.localClippingEnabled = true;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(renderer.domElement);
    renderer.domElement.className = "ar3-canvas";

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 1.0;

    const key = new THREE.DirectionalLight(0xfff6ee, 2.1);
    key.position.set(0.6, 1.2, 1.0);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xdfe9ff, 0.8);
    fill.position.set(-1.1, 0.35, -0.5);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0xffffff, 0.55);
    rim.position.set(0, -0.9, 0.4);
    scene.add(rim);

    const camera = new THREE.PerspectiveCamera(30, 1, 0.0001, 10);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.rotateSpeed = 0.7;
    controls.zoomSpeed = 1.15;
    controls.screenSpacePanning = true;
    controls.zoomToCursor = true;

    const size = () => {
      const w = host.clientWidth || 1;
      const h = host.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    size();

    let dirty = 4;
    const kick = () => {
      dirty = Math.max(dirty, 3);
    };
    controls.addEventListener("change", kick);
    const ro = new ResizeObserver(() => {
      size();
      // Muda o aspect: a distância que cabe a arcada muda junto.
      if (api.current) {
        const v = viewRef.current;
        api.current.camera.position.setLength(api.current.distanciaPara(VIEWS[v].d));
      }
      kick();
    });
    ro.observe(host);

    let anim: { from: THREE.Vector3; to: THREE.Vector3; tFrom: THREE.Vector3; tTo: THREE.Vector3; t0: number; dur: number } | null = null;
    const tween = (pos: THREE.Vector3, target: THREE.Vector3) => {
      if (reduceMotion()) {
        camera.position.copy(pos);
        controls.target.copy(target);
        anim = null;
        return;
      }
      kick();
      anim = { from: camera.position.clone(), to: pos.clone(), tFrom: controls.target.clone(), tTo: target.clone(), t0: performance.now(), dur: 620 };
    };

    const parts = new Map<number, PartInfo>();
    const gums: THREE.Object3D[] = [];
    const bones: THREE.Object3D[] = [];
    const teeth: THREE.Mesh[] = [];

    /**
     * O asset traz a raiz e a gengiva cobre só parte dela. Com a gengiva ligada,
     * cada dente é cortado no colo clínico (extras.coroaMm, gravado no build):
     * sobra coroa, some raiz. É clipping no material, não remoção de geometria —
     * desligar a gengiva devolve a raiz inteira para quem quiser ver.
     *
     * Orientação: no arco superior a coroa aponta para baixo (-Y), no inferior
     * para cima (+Y). O plano corta o lado da raiz.
     */
    const planos = new Map<THREE.Mesh, THREE.Plane>();
    const infoDente = new Map<THREE.Mesh, { superior: boolean; coroaMm: number }>();
    const aplicarClip = () => {
      const usar = layersRef.current.gengiva;
      for (const [mesh, plano] of planos) {
        const mat = mesh.material as THREE.MeshPhysicalMaterial;
        mat.clippingPlanes = usar ? [plano] : [];
      }
    };

    /**
     * Plano de corte no colo: mantém a coroa, descarta a raiz.
     *
     * `THREE.Plane(normal, constante)` mantém o semi-espaço onde
     * `normal · p + constante >= 0`.
     *  - Arco superior: coroa aponta para -Y. A coroa vai de caixa.min.y (borda
     *    incisal) até min.y + coroa. Queremos MANTER y <= colo, então normal -Y
     *    e constante = colo.
     *  - Arco inferior: coroa aponta para +Y. A coroa vai de max.y (borda
     *    incisal) até max.y - coroa. Queremos MANTER y >= colo, então normal +Y
     *    e constante = -colo.
     */
    const planoDoDente = (mesh: THREE.Mesh, superior: boolean, coroaMm: number): THREE.Plane => {
      const caixa = new THREE.Box3().setFromObject(mesh);
      const coroa = coroaMm / 1000; // mm -> m (o asset está em metros)
      if (superior) {
        const colo = Math.min(caixa.max.y, caixa.min.y + coroa);
        return new THREE.Plane(new THREE.Vector3(0, -1, 0), colo);
      }
      const colo = Math.max(caixa.min.y, caixa.max.y - coroa);
      return new THREE.Plane(new THREE.Vector3(0, 1, 0), -colo);
    };

    const paint = () => {
      kick();
      const L = live.current;
      for (const p of parts.values()) {
        const mat = p.mesh.material as THREE.MeshPhysicalMaterial;
        if (p.fdi === L.selected) {
          mat.emissive.setHex(0x2f6bff);
          mat.emissiveIntensity = 0.5;
        } else if (p.fdi !== null && L.tones.has(p.fdi)) {
          mat.emissive.setHex(TONE_COLOR[L.tones.get(p.fdi)!]);
          mat.emissiveIntensity = 0.42;
        } else if (p.fdi !== null && p.fdi === L.hover) {
          mat.emissive.setHex(0x9db8ff);
          mat.emissiveIntensity = 0.28;
        } else {
          mat.emissive.setHex(0x000000);
          mat.emissiveIntensity = 0;
        }
      }
    };

    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    loader.load(
      "/anatomia/arcada.glb",
      (gltf) => {
        if (disposed) return;
        const root = gltf.scene;

        // Classifica por extras.kind (gravado no build) e monta a lista de peças.
        const clinico = { dentes: new THREE.Box3(), todo: new THREE.Box3() };
        const coletar = (o: THREE.Object3D) => {
          for (const child of o.children) {
            // o nó pode ser o pai da mesh: lê extras do pai e da mesh
            const ud = { ...(child.userData || {}) };
            const kind = (ud.kind as PartInfo["kind"]) || null;
            if (child instanceof THREE.Mesh && kind) {
              const mat = (child.material as THREE.MeshPhysicalMaterial).clone();
              mat.metalness = 0;
              mat.roughness = kind === "tooth" ? 0.32 : kind === "gum" ? 0.6 : 0.72;
              mat.clearcoat = kind === "tooth" ? 0.45 : 0.12;
              mat.clearcoatRoughness = kind === "tooth" ? 0.3 : 0.6;
              mat.side = THREE.DoubleSide;
              // Cor clínica, independente da cor gravada no arquivo.
              mat.color.setHex(kind === "tooth" ? 0xf4efe4 : kind === "gum" ? 0xc98a86 : 0xd6cbb6);
              child.material = mat;

              child.geometry.computeBoundingSphere();
              const sphere = child.geometry.boundingSphere!.clone().applyMatrix4(child.matrixWorld);
              const fdi = Number.isInteger(ud.fdi) ? (ud.fdi as number) : null;

              // Ponto de ancoragem do pin: o meio da COROA. A caixa do dente
              // inclui a raiz, então o centro dela cai no osso. A coroa cresce
              // para -Y no arco superior e +Y no inferior; a âncora fica a 30%
              // do comprimento da coroa a partir da borda incisal.
              const caixa = new THREE.Box3().setFromObject(child);
              const centroCaixa = caixa.getCenter(new THREE.Vector3());
              const sup = /^upper/.test(String(ud.structureId || ""));
              const coroaMm = Number(ud.coroaMm) || 9;
              const coroa = coroaMm / 1000;
              const alturaCaixa = caixa.max.y - caixa.min.y;
              // nunca usa mais que a altura real da caixa (dentes curtos existem)
              const passo = Math.min(coroa * 0.3, alturaCaixa * 0.3);
              const ancora =
                kind === "tooth"
                  ? new THREE.Vector3(centroCaixa.x, (sup ? caixa.min.y : caixa.max.y) + (sup ? passo : -passo), centroCaixa.z)
                  : centroCaixa;

              if (kind === "tooth" && fdi !== null) {
                parts.set(fdi, { fdi, kind, mesh: child, center: ancora, radius: sphere.radius, root: child });
                teeth.push(child);
                // O plano é calculado DEPOIS de recentralizar o modelo; aqui só guarda.
                infoDente.set(child, { superior: sup, coroaMm });
                clinico.dentes.expandByObject(child);
              } else if (kind === "gum") {
                gums.push(child);
                clinico.dentes.expandByObject(child);
              } else if (kind === "bone") {
                bones.push(child);
              }
            }
            coletar(child);
          }
        };
        root.updateMatrixWorld(true);
        coletar(root);
        clinico.todo.setFromObject(root);

        // Aplica as camadas.
        const aplicar = () => {
          for (const g of gums) g.visible = layersRef.current.gengiva;
          for (const b of bones) b.visible = layersRef.current.osso;
          aplicarClip();
          kick();
        };
        aplicar();

        scene.add(root);

        // Enquadra pelos dentes+gengiva: o osso domina o bbox e jogaria os dentes para fora.
        const alvo = clinico.dentes.isEmpty() ? clinico.todo : clinico.dentes;
        const centro = alvo.getCenter(new THREE.Vector3());
        root.position.sub(centro);
        root.updateMatrixWorld(true);

        // Agora sim: com o modelo no lugar final, cada colo é medido no mundo.
        for (const [mesh, info] of infoDente) planos.set(mesh, planoDoDente(mesh, info.superior, info.coroaMm));

        const dim = alvo.getSize(new THREE.Vector3());
        const span = Math.max(dim.x, dim.y, dim.z);
        camera.near = span / 800;
        camera.far = span * 40;
        camera.updateProjectionMatrix();

        // Enquadramento: precisa caber nos DOIS eixos. A arcada é larga e baixa,
        // então num viewport retrato a altura manda; num paisagem, a largura.
        const raio = Math.max(dim.length() / 2, span / 2);
        const distanciaPara = (fator: number) => {
          const tanV = Math.tan(((camera.fov / 2) * Math.PI) / 180);
          const tanH = tanV * Math.max(camera.aspect, 0.0001);
          // distância mínima para o raio caber na vertical e na horizontal
          const dV = raio / Math.sin(Math.atan(tanV));
          const dH = raio / Math.sin(Math.atan(tanH));
          return Math.max(dV, dH) * fator;
        };

        const v = VIEWS.sorriso;
        const homePos = new THREE.Vector3(...v.dir).normalize().multiplyScalar(distanciaPara(v.d));
        camera.up.set(0, 1, 0);
        camera.position.copy(homePos);
        controls.target.set(0, 0, 0);
        controls.minDistance = span * 0.12;
        controls.maxDistance = distanciaPara(4);
        controls.update();

        api.current = { parts, gums, bones, camera, controls, home: { pos: homePos.clone(), target: new THREE.Vector3() }, tween, paint, kick, span, distanciaPara, aplicarClip };
        aplicar();
        kick();
        setReady(true);
      },
      (ev) => {
        if (ev.total) setProgress(Math.round((ev.loaded / ev.total) * 100));
      },
      () => {
        if (disposed) return;
        setFailed(true);
        onFail?.();
      },
    );

    // ---------- Mouse ----------
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const pick = (ev: PointerEvent): number | null => {
      const r = renderer.domElement.getBoundingClientRect();
      ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const visiveis = teeth.filter((m) => {
        let p: THREE.Object3D | null = m;
        while (p) {
          if (!p.visible) return false;
          p = p.parent;
        }
        return true;
      });
      const hit = ray.intersectObjects(visiveis, false)[0];
      if (!hit) return null;
      const info = [...parts.values()].find((p) => p.mesh === hit.object);
      return info?.fdi ?? null;
    };

    let down: { x: number; y: number } | null = null;
    let lastMove = 0;
    const onMove = (ev: PointerEvent) => {
      const now = performance.now();
      if (now - lastMove < 40 || down) return;
      lastMove = now;
      const fdi = pick(ev);
      if (fdi !== live.current.hover) {
        live.current.hover = fdi;
        paint();
      }
      const r = host.getBoundingClientRect();
      setHover(fdi !== null ? { fdi, x: ev.clientX - r.left, y: ev.clientY - r.top } : null);
      renderer.domElement.style.cursor = fdi !== null ? "pointer" : "grab";
    };
    const onDown = (ev: PointerEvent) => {
      down = { x: ev.clientX, y: ev.clientY };
    };
    const onUp = (ev: PointerEvent) => {
      if (!down) return;
      const moved = Math.hypot(ev.clientX - down.x, ev.clientY - down.y);
      down = null;
      if (moved > 5) return;
      const fdi = pick(ev);
      if (readOnly) return;
      onSelect?.(fdi);
    };
    const onLeave = () => {
      live.current.hover = null;
      setHover(null);
      paint();
    };
    renderer.domElement.addEventListener("pointermove", onMove);
    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointerup", onUp);
    renderer.domElement.addEventListener("pointerleave", onLeave);

    // ---------- Laço ----------
    const v3 = new THREE.Vector3();
    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (document.hidden) return;
      if (controls.update()) kick();
      if (anim) kick();

      // Os pins acompanham a câmera mesmo quando a cena não redesenha:
      // são 5-32 elementos HTML e dependem da projeção, não do dirty flag.
      const pins = pinsRef.current;
      if (pins) {
        const w = host.clientWidth;
        const h = host.clientHeight;
        const camDir = camera.getWorldDirection(new THREE.Vector3());
        for (const el of Array.from(pins.children) as HTMLElement[]) {
          const p = parts.get(Number(el.dataset.fdi));
          if (!p) {
            el.style.display = "none";
            continue;
          }
          v3.copy(p.center).project(camera);
          const toPart = p.center.clone().sub(camera.position).normalize();
          const facing = toPart.dot(camDir) > 0;
          el.style.display = v3.z > 1 || !facing ? "none" : "";
          el.style.transform = `translate(${((v3.x + 1) / 2) * w}px, ${((1 - v3.y) / 2) * h}px) translate(-50%, -50%)`;
        }
      }

      if (dirty <= 0) return;
      dirty -= 1;
      if (anim) {
        const k = Math.min(1, (performance.now() - anim.t0) / anim.dur);
        const e = 1 - Math.pow(1 - k, 3);
        camera.position.lerpVectors(anim.from, anim.to, e);
        controls.target.lerpVectors(anim.tFrom, anim.tTo, e);
        if (k >= 1) anim = null;
      }
      renderer.render(scene, camera);
    };
    loop();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.domElement.removeEventListener("pointermove", onMove);
      renderer.domElement.removeEventListener("pointerdown", onDown);
      renderer.domElement.removeEventListener("pointerup", onUp);
      renderer.domElement.removeEventListener("pointerleave", onLeave);
      controls.dispose();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          m.geometry.dispose();
          (m.material as THREE.Material).dispose();
        }
      });
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      api.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Camadas: guarda em ref para o handler da cena não recriar tudo.
  const layersRef = useRef(layers);
  useEffect(() => {
    layersRef.current = layers;
    const a = api.current;
    if (!a) return;
    for (const g of a.gums) g.visible = layers.gengiva;
    for (const b of a.bones) b.visible = layers.osso;
    a.aplicarClip();
    a.kick();
  }, [layers]);

  // Marcas e seleção
  useEffect(() => {
    live.current.tones = toneMap;
    live.current.selected = selected;
    api.current?.paint();
  }, [toneMap, selected]);

  // Preset de câmera
  useEffect(() => {
    const a = api.current;
    if (!a || !ready) return;
    const v = VIEWS[view];
    a.camera.up.set(...(v.up as unknown as [number, number, number]));
    a.tween(
      new THREE.Vector3(...(v.dir as unknown as [number, number, number])).normalize().multiplyScalar(a.distanciaPara(v.d)),
      new THREE.Vector3(),
    );
  }, [view, ready]);

  // Zoom pelos botões
  const zoom = (f: number) => {
    const a = api.current;
    if (!a) return;
    const dir = a.camera.position.clone().sub(a.controls.target);
    const len = THREE.MathUtils.clamp(dir.length() * f, a.controls.minDistance, a.controls.maxDistance);
    a.tween(a.controls.target.clone().add(dir.setLength(len)), a.controls.target.clone());
  };

  const voltar = () => {
    onSelect?.(null);
    const a = api.current;
    if (!a) return;
    a.camera.up.set(0, 1, 0);
    a.tween(a.home.pos.clone(), a.home.target.clone());
  };

  const marcados = [...toneMap.keys()];
  const selLabel = selected !== null ? fdiToLabel(selected) : null;
  const hoverLabel = hover ? fdiToLabel(hover.fdi) : "";

  if (failed) {
    return (
      <div className="ar3 is-failed">
        <p>Não deu para abrir a arcada 3D neste computador.</p>
      </div>
    );
  }

  return (
    <div className="ar3">
      <div ref={hostRef} className="ar3-host" />

      {!ready && (
        <div className="ar3-loading" role="status">
          <span className="ar3-spinner" aria-hidden="true" />
          Abrindo a arcada… {progress > 0 ? `${progress}%` : ""}
        </div>
      )}

      <div ref={pinsRef} className="ar3-pins" aria-hidden={!ready}>
        {marcados.map((fdi) => (
          <button
            key={fdi}
            type="button"
            data-fdi={fdi}
            className={`ar3-pin t-${toneMap.get(fdi)}`}
            onClick={() => onSelect?.(fdi)}
            title={fdiToLabel(fdi)}
          >
            {fdi}
          </button>
        ))}
      </div>

      {hover !== null && !selLabel && (
        <div className="ar3-tip" style={{ transform: `translate(${hover.x + 14}px, ${hover.y + 10}px)` }}>
          {hoverLabel}
        </div>
      )}

      {ready && (
        <>
          <div className="ar3-zoom" role="group" aria-label="Zoom">
            <button type="button" onClick={() => zoom(0.72)} aria-label="Aproximar">
              <Plus size={18} />
            </button>
            <button type="button" onClick={() => zoom(1.4)} aria-label="Afastar">
              <Minus size={18} />
            </button>
            <button type="button" onClick={voltar} aria-label="Voltar ao enquadramento inicial" title="Voltar">
              <RotateCcw size={16} />
            </button>
          </div>

          <div className="ar3-top">
            <div className="ar3-seg" role="group" aria-label="Vista da arcada">
              {(Object.keys(VIEWS) as ArcadaViewKey[]).map((k) => (
                <button key={k} type="button" aria-pressed={view === k} className={view === k ? "is-on" : ""} onClick={() => setView(k)}>
                  {VIEWS[k].label}
                </button>
              ))}
            </div>
          </div>

          <div className="ar3-layers" role="group" aria-label="Camadas">
            <Layers size={14} aria-hidden="true" />
            {(Object.keys(LAYER_LABEL) as LayerKey[]).map((k) => (
              <button key={k} type="button" aria-pressed={layers[k]} className={layers[k] ? "is-on" : ""} onClick={() => setLayers((l) => ({ ...l, [k]: !l[k] }))}>
                {LAYER_LABEL[k]}
              </button>
            ))}
          </div>

          <p className="ar3-hint">Arraste para girar · role para dar zoom · clique num dente para marcar</p>
        </>
      )}

      {selLabel && (
        <aside className="ar3-card" aria-label="Dente escolhido">
          <div className="ar3-card-head">
            <span className="ar3-card-ico" aria-hidden="true">
              <Bone size={18} />
            </span>
            <button type="button" className="ar3-x" onClick={() => onSelect?.(null)} aria-label="Fechar seleção">
              <X size={16} />
            </button>
          </div>
          <h4>{selLabel}</h4>
          <p className="ar3-card-sub">
            {marks.filter((m) => m.fdi === selected).length} marca(s) nesta consulta
            {history.some((h) => h.fdi === selected) ? ` · ${history.filter((h) => h.fdi === selected).length} no histórico` : ""}
          </p>
        </aside>
      )}

      <p className="ar3-credit">Arcada 3D: BodyParts3D © DBCLS (CC BY-SA 2.1 JP), via OrganUI</p>
    </div>
  );
}
