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
 * A aba da arcada aparece quando a clínica é odontológica OU quando já existe
 * marca dentária registrada. O segundo caso evita esconder dado de quem tem
 * `arcada = 0` mas recebeu marcas por API/integração.
 */
export function mostrarArcada(clinic: { arcada?: boolean } | null | undefined, temMarca: boolean): boolean {
  return Boolean(clinic?.arcada) || temMarca;
}
