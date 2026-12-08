/**
 * Odontograma: dente, face e condição.
 *
 * O vocabulário é fechado de propósito — é o que o servidor aceita e o que o
 * odontograma sabe desenhar. Condição nova entra aqui, no sanitizador do
 * servidor (`sanitizeDentalMarks`) e no desenho, nesta ordem.
 */

/** Superfícies do dente. `null` (na marca) significa dente inteiro. */
export type DentalFace = "mesial" | "distal" | "oclusal" | "vestibular" | "lingual";

export type DentalCond =
  | "carie"
  | "restauracao"
  | "ausente"
  | "extracao_indicada"
  | "coroa"
  | "implante"
  | "canal"
  | "fratura"
  | "lesao_periapical";

/** Uma marca do odontograma. */
export interface DentalMark {
  /** FDI: 11..18, 21..28, 31..38, 41..48. */
  fdi: number;
  /** Superfície, ou `null` para o dente inteiro. */
  face: DentalFace | null;
  cond: DentalCond;
  /** Observação livre, até 200 caracteres. */
  note: string;
}

/** Marca vinda de outra consulta, com a data em que foi registrada. */
export interface DentalMarkHistory extends DentalMark {
  date: string;
}

/** Ordem de exibição nas listas e na legenda. */
export const DENTAL_CONDS: DentalCond[] = [
  "carie",
  "restauracao",
  "ausente",
  "extracao_indicada",
  "coroa",
  "implante",
  "canal",
  "fratura",
  "lesao_periapical",
];

export const DENTAL_FACES: DentalFace[] = ["mesial", "distal", "oclusal", "vestibular", "lingual"];

export const COND_LABEL: Record<DentalCond, string> = {
  carie: "Cárie",
  restauracao: "Restauração",
  ausente: "Ausente",
  extracao_indicada: "Extração indicada",
  coroa: "Coroa",
  implante: "Implante",
  canal: "Tratamento de canal",
  fratura: "Fratura",
  lesao_periapical: "Lesão periapical",
};

/** Só estas condições fazem sentido por face; as outras são do dente inteiro. */
export const COND_DE_SUPERFICIE: ReadonlySet<DentalCond> = new Set<DentalCond>(["carie", "restauracao", "fratura"]);

/**
 * Tom visual. Mesma linguagem do mapa corporal: vermelho = problema ativo,
 * âmbar = atenção, azul = condição de tratamento, verde = resolvido.
 */
export type DentalTone = "hot" | "warm" | "info" | "calm";

export const COND_TONE: Record<DentalCond, DentalTone> = {
  carie: "hot",
  lesao_periapical: "hot",
  fratura: "hot",
  extracao_indicada: "warm",
  ausente: "warm",
  coroa: "info",
  implante: "info",
  canal: "info",
  restauracao: "calm",
};

export const TONE_COLOR: Record<DentalTone, number> = {
  hot: 0xe5383b,
  warm: 0xe09a12,
  info: 0x2f6bff,
  calm: 0x12a06a,
};

const QUADRANTE = { 1: "superior direito", 2: "superior esquerdo", 3: "inferior esquerdo", 4: "inferior direito" } as const;

const NOME_DENTE: Record<number, string> = {
  1: "incisivo central",
  2: "incisivo lateral",
  3: "canino",
  4: "1º pré-molar",
  5: "2º pré-molar",
  6: "1º molar",
  7: "2º molar",
  8: "3º molar (siso)",
};

/** 36 -> "36 · 1º molar inferior esquerdo" */
export function fdiToLabel(fdi: number): string {
  const q = Math.floor(fdi / 10) as 1 | 2 | 3 | 4;
  const p = fdi % 10;
  if (!QUADRANTE[q] || !NOME_DENTE[p]) return String(fdi);
  return `${fdi} · ${NOME_DENTE[p]} ${QUADRANTE[q]}`;
}

/** Todos os 32 FDI, na ordem em que o odontograma desenha. */
export const FDI_ALL: number[] = (() => {
  const out: number[] = [];
  // Superior: 18..11 (direita do paciente, à esquerda da tela) e 21..28.
  for (let p = 8; p >= 1; p--) out.push(10 + p);
  for (let p = 1; p <= 8; p++) out.push(20 + p);
  // Inferior: 48..41 e 31..38.
  for (let p = 8; p >= 1; p--) out.push(40 + p);
  for (let p = 1; p <= 8; p++) out.push(30 + p);
  return out;
})();

/** Os 28 que o modelo 3D tem (o asset não traz terceiros molares). */
export const FDI_3D: number[] = FDI_ALL.filter((f) => f % 10 !== 8);

/** Marcas de um dente específico. */
export function marksForTooth<T extends DentalMark>(marks: T[], fdi: number): T[] {
  return marks.filter((m) => m.fdi === fdi);
}

/** Histórico de um dente, mais recente primeiro. */
export function historyForTooth(history: DentalMarkHistory[], fdi: number): DentalMarkHistory[] {
  return history.filter((m) => m.fdi === fdi).sort((a, b) => b.date.localeCompare(a.date));
}

/** Uma linha legível para impressão e para a lista. */
export function dentalMarkLabel(m: DentalMark): string {
  const face = m.face ? ` (${m.face})` : "";
  return `${m.fdi} ${COND_LABEL[m.cond]}${face}`;
}

/**
 * Dente marcado que o 3D não tem (siso): o 2D desenha, o 3D não.
 * A aba avisa para o dado não parecer perdido.
 */
export function marcasSoNo2D(marks: DentalMark[]): DentalMark[] {
  const tem3d = new Set(FDI_3D);
  return marks.filter((m) => !tem3d.has(m.fdi));
}

/** O dente tem alguma marca? (para pintar o 3D) */
export function toothHasMark(marks: DentalMark[], fdi: number): boolean {
  return marks.some((m) => m.fdi === fdi);
}

/** Tom do dente no 3D: a condição mais grave manda. */
export function toothTone(marks: DentalMark[], fdi: number): DentalTone | null {
  const doDente = marks.filter((m) => m.fdi === fdi);
  if (!doDente.length) return null;
  if (doDente.some((m) => COND_TONE[m.cond] === "hot")) return "hot";
  if (doDente.some((m) => COND_TONE[m.cond] === "warm")) return "warm";
  if (doDente.some((m) => COND_TONE[m.cond] === "info")) return "info";
  return "calm";
}
