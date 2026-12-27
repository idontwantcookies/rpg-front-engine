/** O que toda ficha tem, em qualquer sistema de RPG. Cada sistema fica em um arquivo ao lado e entra na lista de `indice.ts`. */
import { z } from "zod";

/** Só o mestre decide; o que o Claude sugere entra como "proposta". */
export const Situacao = z.enum(["decidido", "proposta"]);

const conferir = z.string().optional();
/** Campos de qualquer ficha. */
export const comum = { situacao: Situacao, conferir };
/** O que ajuda a interpretar o personagem na mesa. */
export const mesa = z.strictObject({
  quer: z.string().optional(),
  fraqueza: z.string().optional(),
  segredo: z.string().optional(),
  gesto: z.string().optional(),
}).default({});
/** Campo de sistema.yml que vale para todas as fichas de personagem. */
export const configuracaoComum = { conferir };

export type FichaDeMissao = z.infer<z.ZodObject<typeof comum>>;
export type FichaDePersonagem = FichaDeMissao & { mesa: z.infer<typeof mesa> };
export type Configuracao = z.infer<z.ZodObject<typeof configuracaoComum>>;

/** [rótulo, HTML]. A linha sem conteúdo não aparece. */
export type Linha = [rotulo: string, html: string | undefined];

/** Caixas que o mestre marca durante a sessão, guardadas no navegador. */
export interface Marcas {
  /** Uma caixa para cada texto. */
  opcoes(textos: string[]): string;
  /** Várias caixas iguais: "Fadiga 1", "Fadiga 2"... */
  caixas(nome: string, quantas: number): string;
}

export interface Sistema<P = FichaDePersonagem, M = FichaDeMissao, C = Configuracao> {
  /** slug.ficha.yml de um personagem. */
  personagem: z.ZodType<P>;
  /** slug.ficha.yml de uma missão. */
  missao: z.ZodType<M>;
  /** mestre/producao/sistema.yml, que é opcional se todos os campos forem. */
  configuracao: z.ZodType<C>;
  /** O que a ficha mostra. As linhas de `mesa` entram depois, sozinhas. */
  linhasDePersonagem(ficha: P, configuracao: C, marcas: Marcas): Linha[];
  linhasDeMissao(ficha: M): Linha[];
  /** CSS só deste sistema. */
  estilo?: string;
}

/** Confere os tipos de um sistema por dentro e o devolve no formato que a wiki usa. */
export const sistema = <P extends FichaDePersonagem, M extends FichaDeMissao, C extends Configuracao>(s: Sistema<P, M, C>): Sistema => s as unknown as Sistema;
