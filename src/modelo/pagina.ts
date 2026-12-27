import type { FichaDeMissao, FichaDePersonagem } from "../sistemas/comum.ts";
import type { Cabecalho } from "./esquemas.ts";
import type { Prompt, PromptDeCena, PromptDeRetrato } from "./prompt.ts";

export const LINK = /\[\[([\w-]+)(?:\|([^\]]+))?\]\]/g;

type Do<T extends Cabecalho["tipo"]> = Extract<Cabecalho, { tipo: T }>;

/** Uma página da wiki: a história (corpo) e, conforme o tipo, a parte técnica e o prompt. */
export class Pagina<C extends Cabecalho = Cabecalho, P extends Prompt = Prompt> {
  readonly slug: string;
  readonly arquivo: string;
  readonly dados: C;
  readonly corpo: string;
  readonly prompt?: P;

  constructor(slug: string, arquivo: string, dados: C, corpo: string, prompt?: P) {
    this.slug = slug;
    this.arquivo = arquivo;
    this.dados = dados;
    this.corpo = corpo;
    this.prompt = prompt;
  }

  /** Páginas ligadas a esta, na ordem em que aparecem, sem repetir. */
  alvos(): string[] {
    const { legenda = "", ficha, relacoes, elenco } = this.dados;
    const texto = [this.corpo, legenda, ...Object.values(ficha)].join(" ");
    return [...new Set([...[...texto.matchAll(LINK)].map((m) => m[1]!), ...relacoes.map((r) => r[1]), ...elenco])];
  }
}

export class Personagem extends Pagina<Do<"pessoa">, PromptDeRetrato> {
  readonly fichaTecnica?: FichaDePersonagem;

  constructor(slug: string, arquivo: string, dados: Do<"pessoa">, corpo: string,
    extras: { fichaTecnica?: FichaDePersonagem; prompt?: PromptDeRetrato } = {}) {
    super(slug, arquivo, dados, corpo, extras.prompt);
    this.fichaTecnica = extras.fichaTecnica;
  }
}

export class Missao extends Pagina<Do<"missao">, PromptDeCena> {
  readonly fichaTecnica?: FichaDeMissao;

  constructor(slug: string, arquivo: string, dados: Do<"missao">, corpo: string,
    extras: { fichaTecnica?: FichaDeMissao; prompt?: PromptDeCena } = {}) {
    super(slug, arquivo, dados, corpo, extras.prompt);
    this.fichaTecnica = extras.fichaTecnica;
  }

  override alvos(): string[] {
    return [...new Set([...super.alvos(), ...this.dados.abre])];
  }
}

/** Um lugar é uma página, e a categoria é o grupo a que ele pertence. */
export class Lugar extends Pagina<Do<"lugar">, PromptDeCena> {
  /** Onde fica no mapa do lugar que o contém ou, sem `dentroDe`, no da campanha. */
  get posicao() { return this.dados.posicao; }

  override alvos(): string[] {
    return [...new Set([...super.alvos(), ...(this.dados.dentroDe ? [this.dados.dentroDe] : [])])];
  }
}
