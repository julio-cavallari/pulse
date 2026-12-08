/**
 * Geometria do odontograma 2D.
 *
 * Fica fora do componente para poder ser testada em Node puro (o runner do
 * projeto roda `.mjs`, sem build de JSX). O componente só desenha.
 */

export const DENTE = 46;
export const GAP = 4;
export const MARGEM = 18;
export const LINHA_MEDIA = 14;
/**
 * 17 slots: 8 do quadrante da esquerda (índices 0..7), o vão da linha média e
 * 8 do quadrante da direita (índices 9..16). O índice 8 é o espaço central.
 */
export const SLOTS = 17;
/** Largura total: margens + 17 slots + 16 vãos. */
export const LARGURA = MARGEM * 2 + SLOTS * DENTE + (SLOTS - 1) * GAP;
export const ALTURA_LINHA = DENTE + 22;
export const ALTURA = MARGEM * 2 + ALTURA_LINHA * 2;

export type LinhaOdontograma = "superior" | "inferior";

/**
 * Canto superior esquerdo de cada dente no SVG.
 *
 * Quadrantes 1 e 4 (direita do paciente) ficam à ESQUERDA da tela, como numa
 * boca vista de frente. Dentro de cada hemiarcada, a posição 1 (incisivo
 * central) é a mais próxima da linha média.
 */
export function posicaoDente(fdi: number): { x: number; y: number; linha: LinhaOdontograma } {
  const q = Math.floor(fdi / 10);
  const p = fdi % 10;
  const superior = q === 1 || q === 2;
  const esquerdaDaTela = q === 1 || q === 4;
  // Índices 0..7 (esquerda) e 9..16 (direita). O 8 é o vão da linha média,
  // por isso o +LINHA_MEDIA a partir do slot 9.
  const indice = esquerdaDaTela ? 8 - p : 8 + p;
  const x = MARGEM + indice * (DENTE + GAP) + (indice >= 9 ? LINHA_MEDIA : 0);
  const y = superior ? MARGEM : MARGEM + ALTURA_LINHA;
  return { x, y, linha: superior ? "superior" : "inferior" };
}

/** Os 5 polígonos das faces, relativos ao canto do dente. */
export const FACES_POLIGONO = {
  mesial: [
    [DENTE * 0.26, DENTE * 0.26],
    [DENTE * 0.43, DENTE * 0.26],
    [DENTE * 0.43, DENTE * 0.74],
    [DENTE * 0.26, DENTE * 0.74],
  ],
  distal: [
    [DENTE * 0.57, DENTE * 0.26],
    [DENTE * 0.74, DENTE * 0.26],
    [DENTE * 0.74, DENTE * 0.74],
    [DENTE * 0.57, DENTE * 0.74],
  ],
  oclusal: [
    [DENTE * 0.43, DENTE * 0.26],
    [DENTE * 0.57, DENTE * 0.26],
    [DENTE * 0.57, DENTE * 0.74],
    [DENTE * 0.43, DENTE * 0.74],
  ],
  vestibular: [
    [DENTE * 0.26, DENTE * 0.26],
    [DENTE * 0.74, DENTE * 0.26],
    [DENTE * 0.57, DENTE * 0.39],
    [DENTE * 0.43, DENTE * 0.39],
  ],
  lingual: [
    [DENTE * 0.26, DENTE * 0.74],
    [DENTE * 0.74, DENTE * 0.74],
    [DENTE * 0.57, DENTE * 0.61],
    [DENTE * 0.43, DENTE * 0.61],
  ],
} as const;

export type FaceKey = keyof typeof FACES_POLIGONO;

/** Área (shoelace) — usada no teste para garantir que nenhuma face é degenerada. */
export function areaPoligono(pontos: ReadonlyArray<readonly [number, number]>): number {
  let soma = 0;
  for (let i = 0; i < pontos.length; i++) {
    const [x1, y1] = pontos[i];
    const [x2, y2] = pontos[(i + 1) % pontos.length];
    soma += x1 * y2 - x2 * y1;
  }
  return Math.abs(soma) / 2;
}

/** Ordem visual dos 32 dentes, da esquerda para a direita, linha por linha. */
export function ordemVisual(): number[] {
  const superior: number[] = [];
  for (let p = 8; p >= 1; p--) superior.push(10 + p); // 18..11
  for (let p = 1; p <= 8; p++) superior.push(20 + p); // 21..28
  const inferior: number[] = [];
  for (let p = 8; p >= 1; p--) inferior.push(40 + p); // 48..41
  for (let p = 1; p <= 8; p++) inferior.push(30 + p); // 31..38
  return [...superior, ...inferior];
}
