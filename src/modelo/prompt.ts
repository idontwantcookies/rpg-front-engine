import type { DadosDoPrompt, Estilo } from "./esquemas.ts";

type Retrato = Extract<DadosDoPrompt, { tipo: "retrato" }>;
type Cena = Extract<DadosDoPrompt, { tipo: "cena" }>;
type Objeto = Extract<DadosDoPrompt, { tipo: "objeto" }>;

/**
 * Texto que gera uma imagem. `texto()` é para o projeto do ChatGPT, que já tem
 * o estilo nas instruções; `comEstilo()` serve para qualquer outro lugar.
 */
export abstract class Prompt {
  readonly slug: string;
  readonly situacao: DadosDoPrompt["situacao"];
  protected readonly estilo: Estilo;

  constructor(slug: string, dados: DadosDoPrompt, estilo: Estilo) {
    this.slug = slug;
    this.estilo = estilo;
    this.situacao = dados.situacao;
  }

  abstract texto(): string;
  protected abstract regras(estilo: Estilo): string[];

  comEstilo(): string {
    return [this.texto(), ...this.regras(this.estilo)].map((t) => t.trim()).join("\n\n");
  }
}

export class PromptDeRetrato extends Prompt {
  readonly nomeNoGpt: string;
  readonly aparencia: string;
  readonly espirito: boolean;
  readonly #descricao: string;

  constructor(slug: string, dados: Retrato, estilo: Estilo) {
    super(slug, dados, estilo);
    this.nomeNoGpt = dados.nomeNoGpt;
    this.aparencia = dados.aparencia;
    this.espirito = dados.espirito;
    this.#descricao = dados.texto.trim();
  }

  texto(): string {
    const nome = `CHARACTER NAME: ${this.nomeNoGpt}\n`
      + "Use this name to identify the character in this project and in future images. "
      + "The name is only a label: never write it in the image.";
    const espirito = this.espirito ? ["The subject is a spirit. Follow the SPIRITS section."] : [];
    return [nome, ...espirito, this.#descricao].join("\n\n");
  }

  protected regras(e: Estilo): string[] {
    return this.espirito ? [e.arte, e.cor, e.espirito, e.enquadramento] : [e.arte, e.cor, e.maos, e.personagem, e.enquadramento];
  }
}

export class PromptDeCena extends Prompt {
  readonly #dados: Cena;
  readonly #personagens: { retrato: PromptDeRetrato; acao: string }[];

  /** `retratos` devolve o prompt de um personagem pelo slug. */
  constructor(slug: string, dados: Cena, estilo: Estilo, retratos: (slug: string) => PromptDeRetrato) {
    super(slug, dados, estilo);
    this.#dados = dados;
    this.#personagens = dados.personagens.map((p) => ({ retrato: retratos(p.slug), acao: p.acao }));
  }

  get personagens(): string[] {
    return this.#personagens.map((p) => p.retrato.slug);
  }

  texto(): string {
    const comGente = this.#personagens.length > 0;
    const partes = [
      this.estilo.cena.trim(),
      `SCENE\n${this.#dados.texto.trim()}`,
    ];
    if (comGente) {
      // O nome chama o personagem do projeto; a aparência garante o resultado se ele não for encontrado.
      const linhas = this.#personagens.map(({ retrato, acao }) =>
        `- ${retrato.nomeNoGpt} (saved character${retrato.espirito ? ", a spirit: follow the SPIRITS section" : ""}; keep the same face, hair, clothes and colors): ${retrato.aparencia.trim()} ${acao.trim()}`);
      partes.push(`CHARACTERS\nEach one must be clearly recognizable and different from the others. If earlier images of them are available in this project, match them; otherwise follow the descriptions below. The names are only labels: never write them in the image.\n${linhas.join("\n")}`);
    }
    partes.push(`FRAMING\n${this.#dados.enquadramento.trim()} No text, no signs with writing, no logo, no watermark, no border.`);
    return partes.join("\n\n");
  }

  protected regras(e: Estilo): string[] {
    const espirito = this.#personagens.some((p) => p.retrato.espirito) ? [e.espirito] : [];
    return [e.arte, e.cor, e.maos, e.personagem, ...espirito];
  }
}

/** Um artefato sozinho, sem ninguém na imagem. */
export class PromptDeObjeto extends Prompt {
  readonly nomeNoGpt: string;
  readonly #descricao: string;

  constructor(slug: string, dados: Objeto, estilo: Estilo) {
    super(slug, dados, estilo);
    this.nomeNoGpt = dados.nomeNoGpt;
    this.#descricao = dados.texto.trim();
  }

  texto(): string {
    return [
      `OBJECT NAME: ${this.nomeNoGpt}\n`
        + "Use this name to identify the object in this project and in future images. "
        + "The name is only a label: never write it in the image.",
      this.estilo.objeto.trim(),
      "The subject is a magical artifact. Follow the ARTIFACTS section.",
      this.#descricao,
      this.estilo.enquadramentoDoObjeto.trim(),
    ].join("\n\n");
  }

  protected regras(e: Estilo): string[] {
    return [e.arte, e.cor, e.artefato];
  }
}
