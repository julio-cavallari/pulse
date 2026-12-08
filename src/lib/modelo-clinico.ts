/**
 * Regra de qual modelo clínico a ficha mostra (corpo inteiro ou arcada).
 *
 * Fica fora do componente para ser testada em Node puro — é a garantia do
 * "um canvas WebGL por vez": só o modelo escolhido é montado.
 */

export type Modelo = "arcada" | "corpo";

/** Chave do localStorage: a preferência é por USUÁRIO, não por clínica. */
export function chaveModelo(userId: string): string {
  return `pulso.modelo.${userId || "anon"}`;
}

/** Default: arcada quando a clínica atende odontologia; senão corpo. */
export function defaultModelo(clinic: { arcada?: boolean } | null | undefined): Modelo {
  return clinic?.arcada ? "arcada" : "corpo";
}

type LeitorDeStorage = Pick<Storage, "getItem">;

/**
 * Escolha manual > default da clínica.
 * Um valor corrompido no storage não deve prender a ficha num modelo: cai no default.
 */
export function modeloInicial(
  clinic: { arcada?: boolean } | null | undefined,
  userId: string,
  storage: LeitorDeStorage | null = typeof window !== "undefined" ? window.localStorage : null,
): Modelo {
  const salvo = storage?.getItem(chaveModelo(userId));
  if (salvo === "arcada" || salvo === "corpo") return salvo;
  return defaultModelo(clinic);
}

export function salvarModelo(
  userId: string,
  modelo: Modelo,
  storage: Pick<Storage, "setItem"> | null = typeof window !== "undefined" ? window.localStorage : null,
): void {
  storage?.setItem(chaveModelo(userId), modelo);
}

/**
 * A ordem das abas na ficha: `true` = arcada primeiro (clínica odontológica).
 *
 * As DUAS visões existem em todo atendimento — o corpo não some do paciente de
 * odontologia (ATM, cervicalgia, dor no ombro) e a arcada não some do paciente
 * de medicina (um dente pode ser a queixa). Esta função decide só a ordem.
 */
export function arcadaPrimeiro(clinic: { arcada?: boolean } | null | undefined): boolean {
  return Boolean(clinic?.arcada);
}
