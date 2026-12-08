#!/usr/bin/env node
/**
 * Build do asset da arcada odontológica.
 *
 * Entrada: teeth.glb do organui/teeth-3d (BodyParts3D / Anatomography 4.3).
 *   Baixe em https://github.com/organui/teeth-3d -> public/models/teeth.glb
 *   e passe o caminho com --src (ou ARCADA_SRC). Não é versionado.
 *
 * Saída: public/anatomia/arcada.glb (versionado).
 *
 * O que faz (e por quê):
 *   1. unifica 33 materiais em 3 (tooth/gum/bone)  -> menos draw calls
 *   2. grava extras.fdi e extras.kind em cada nó   -> runtime não repete heurística
 *   3. normaliza a escala para 55 mm de largura    -> 1 unidade = 1 metro no three
 *   4. centraliza na origem                        -> câmera não precisa recentralizar
 *   5. quantiza + meshopt                          -> 1,45 MB -> ~464 KB
 *   6. valida e falha (exit 1) se algo sair do esperado
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** Largura adulta de referência: distância entre os segundos molares opostos, em mm. */
export const LARGURA_MM = 55;
/** Teto de tamanho do arquivo entregue. */
export const MAX_KB = 700;
/** Quantos dentes o asset do BodyParts3D traz. */
export const DENTES_ESPERADOS = 28;

/** Comprimento clínico da coroa, em mm — usado no corte da raiz no render. */
export const COROA_MM = {
  "central-incisor": 10.5,
  "lateral-incisor": 9.5,
  canine: 11.0,
  "first-premolar": 8.5,
  "second-premolar": 8.5,
  "first-molar": 7.5,
  "second-molar": 7.5,
  "third-molar": 7.0,
};

/** "upper-right-first-molar" -> 7.5 */
export function coroaMmFromStructureId(id) {
  const m = /^(upper|lower)-(right|left)-(.+)$/.exec(String(id || ""));
  if (!m) return null;
  return COROA_MM[m[3]] ?? null;
}

export const POSICAO_FDI = {
  "central-incisor": 1,
  "lateral-incisor": 2,
  canine: 3,
  "first-premolar": 4,
  "second-premolar": 5,
  "first-molar": 6,
  "second-molar": 7,
  // O asset do BodyParts3D não traz terceiros molares, mas o mapeamento existe
  // para o dia em que um asset com siso entrar (e para o teste do contrato).
  "third-molar": 8,
};

/**
 * "upper-right-first-molar" -> 16
 * "lower-left-central-incisor" -> 31
 * "upper-gum" -> null
 */
export function fdiFromStructureId(id) {
  const m = /^(upper|lower)-(right|left)-(.+)$/.exec(String(id || ""));
  if (!m) return null;
  const [, arch, side, kind] = m;
  const pos = POSICAO_FDI[kind];
  if (!pos) return null;
  const quad = arch === "upper" ? (side === "right" ? 1 : 2) : side === "left" ? 3 : 4;
  return quad * 10 + pos;
}

/** "upper-gum" / "right-maxilla" / "mandible" -> "gum" | "bone"; dente -> "tooth" */
export function kindFromStructureId(id) {
  const s = String(id || "").toLowerCase();
  if (/gum/.test(s)) return "gum";
  if (/maxilla|mandible/.test(s)) return "bone";
  // dentes vêm como "upper-right-central-incisor" (sem a palavra "tooth")
  if (/^(upper|lower)-(right|left)-/.test(s)) return "tooth";
  if (/tooth/.test(s)) return "tooth";
  return null;
}

export const CORES = {
  tooth: [0.96, 0.95, 0.9, 1],
  gum: [0.79, 0.54, 0.53, 1],
  bone: [0.85, 0.81, 0.72, 1],
};
export const RUGOSIDADE = { tooth: 0.35, gum: 0.6, bone: 0.7 };

async function executar(SRC, DEST) {
  const { NodeIO } = await import("@gltf-transform/core");
  const { ALL_EXTENSIONS } = await import("@gltf-transform/extensions");
  const { dedup, weld, quantize, prune, meshopt } = await import("@gltf-transform/functions");
  const { MeshoptEncoder, MeshoptDecoder } = await import("meshoptimizer");

  await MeshoptEncoder.ready;
  await MeshoptDecoder.ready;

  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });

  const doc = await io.read(SRC);
  const root = doc.getRoot();

  // ---------- 1. valida a entrada e anota extras ----------
  const nodes = root.listNodes();
  const dentes = [];

  for (const node of nodes) {
    const extras = node.getExtras() || {};
    const id = extras.structureId || node.getName();
    const kind = kindFromStructureId(id);
    if (!kind) {
      console.error(`Nó sem classificação: "${id}"`);
      process.exit(1);
    }
    const fdi = kind === "tooth" ? fdiFromStructureId(id) : null;
    if (kind === "tooth" && !fdi) {
      console.error(`Dente sem FDI reconhecido: "${id}"`);
      process.exit(1);
    }
    const coroaMm = kind === "tooth" ? coroaMmFromStructureId(id) : null;
    node.setExtras({ ...extras, structureId: id, kind, fdi, coroaMm });
    if (kind === "tooth") dentes.push({ id, fdi });
  }

  if (dentes.length !== DENTES_ESPERADOS) {
    console.error(`Esperava ${DENTES_ESPERADOS} dentes, achei ${dentes.length}.`);
    process.exit(1);
  }
  const fdis = dentes.map((d) => d.fdi);
  const dup = fdis.filter((f, i) => fdis.indexOf(f) !== i);
  if (dup.length) {
    console.error(`FDI duplicado: ${[...new Set(dup)].join(", ")}`);
    process.exit(1);
  }
  if (new Set(fdis).size !== DENTES_ESPERADOS) {
    console.error(`Esperava ${DENTES_ESPERADOS} FDI distintos, achei ${new Set(fdis).size}.`);
    process.exit(1);
  }

  // ---------- 2. três materiais ----------
  const porCategoria = { tooth: [], gum: [], bone: [] };
  for (const node of nodes) {
    const { kind } = node.getExtras();
    const mesh = node.getMesh();
    if (!mesh) continue;
    for (const prim of mesh.listPrimitives()) {
      const mat = prim.getMaterial();
      if (mat && !porCategoria[kind].includes(mat)) porCategoria[kind].push(mat);
    }
  }
  for (const [kind, lista] of Object.entries(porCategoria)) {
    if (!lista.length) continue;
    const base = lista[0];
    base.setName(kind);
    base.setBaseColorFactor(CORES[kind]);
    base.setMetallicFactor(0);
    base.setRoughnessFactor(RUGOSIDADE[kind]);
    base.setDoubleSided(true);
    for (const m of lista.slice(1)) {
      for (const mesh of root.listMeshes()) {
        for (const prim of mesh.listPrimitives()) if (prim.getMaterial() === m) prim.setMaterial(base);
      }
      m.dispose();
    }
  }
  for (const kind of ["tooth", "gum", "bone"]) {
    if (!porCategoria[kind].length) {
      console.error(`Categoria "${kind}" sem material — o asset mudou de forma inesperada.`);
      process.exit(1);
    }
  }

  // ---------- 3. escala e centralização ----------
  const bounds = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  for (const mesh of root.listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute("POSITION");
      if (!pos) continue;
      const mn = pos.getMinNormalized([]);
      const mx = pos.getMaxNormalized([]);
      for (let i = 0; i < 3; i++) {
        bounds.min[i] = Math.min(bounds.min[i], mn[i]);
        bounds.max[i] = Math.max(bounds.max[i], mx[i]);
      }
    }
  }
  const larguraUnidades = Math.max(bounds.max[0] - bounds.min[0], bounds.max[2] - bounds.min[2]);
  const escala = LARGURA_MM / 1000 / larguraUnidades; // unidades -> metro
  const centro = [0, 1, 2].map((i) => (bounds.min[i] + bounds.max[i]) / 2);

  for (const node of nodes) {
    const t = node.getTranslation();
    node.setTranslation([(t[0] - centro[0]) * escala, (t[1] - centro[1]) * escala, (t[2] - centro[2]) * escala]);
    const s = node.getScale();
    node.setScale([s[0] * escala, s[1] * escala, s[2] * escala]);
  }

  // ---------- 4. comprime ----------
  await doc.transform(
    dedup(),
    prune({ keepAttributes: false, keepIndices: true }),
    weld({ tolerance: 0.0001 }),
    quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }),
    meshopt({ encoder: MeshoptEncoder, level: "medium" }),
  );

  fs.mkdirSync(path.dirname(DEST), { recursive: true });
  await io.write(DEST, doc);

  // ---------- 5. valida a saída ----------
  const kb = fs.statSync(DEST).size / 1024;
  const tris = root.listMeshes().reduce(
    (s, m) => s + m.listPrimitives().reduce((a, p) => {
      const idx = p.getIndices();
      return a + (idx ? idx.getCount() / 3 : p.getAttribute("POSITION").getCount() / 3);
    }, 0),
    0,
  );

  console.log("");
  console.log("=== arcada.glb ===");
  console.log("origem:     ", SRC);
  console.log("destino:    ", DEST);
  console.log("nós:        ", nodes.length);
  console.log("dentes:     ", dentes.length);
  console.log("materiais:  ", root.listMaterials().length, `(${root.listMaterials().map((m) => m.getName()).join(", ")})`);
  console.log("triângulos: ", tris);
  console.log("escala:     ", `${LARGURA_MM} mm de largura -> ${(larguraUnidades * escala).toFixed(4)} unidades`);
  console.log("tamanho:    ", `${kb.toFixed(0)} KB`);
  console.log("FDI:        ", fdis.sort((a, b) => a - b).join(" "));

  if (kb > MAX_KB) {
    console.error(`\nFALHOU: ${kb.toFixed(0)} KB passa do teto de ${MAX_KB} KB.`);
    process.exit(1);
  }
  console.log(`\nOK — ${kb.toFixed(0)} KB (teto ${MAX_KB} KB)`);
}

async function main() {
  const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const args = process.argv.slice(2);
  const i = args.indexOf("--src");
  const src = (i >= 0 ? args[i + 1] : null) || process.env.ARCADA_SRC || "";
  const dest = path.join(ROOT, "public/anatomia/arcada.glb");

  if (!src) {
    console.error("Falta a origem. Baixe public/models/teeth.glb de github.com/organui/teeth-3d");
    console.error("e rode: node scripts/build-arcada.mjs --src /caminho/teeth.glb");
    process.exit(1);
  }
  if (!fs.existsSync(src)) {
    console.error(`Não achei o arquivo: ${src}`);
    process.exit(1);
  }
  await executar(src, dest);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
