/**
 * Peças visuais da wiki, usadas igual na abertura e em todas as páginas: cartões, seções,
 * painel de retratos, aliado e antagonista, ficha. Quem decide onde cada uma entra é `corpo.ts`.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { temImagem } from "./imagens.ts";
import { LINK, type Pagina } from "./modelo/pagina.ts";
import { ErroNaWiki, type Wiki } from "./modelo/wiki.ts";

export const escapar = (t: string | number) =>
  String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** Endereço de uma página ("slug") ou de uma seção dela ("slug/secao"). */
export const endereco = (alvo: string) => {
  const [slug, secao] = alvo.split("/");
  return `${slug}.html${secao ? `#${secao}` : ""}`;
};

/** Imagem sem extensão é .webp; só o desenho diz que é .svg. */
export const arquivo = (nome: string) => (nome.endsWith(".svg") ? nome : `${nome}.webp`);

/** Tipos que, sem elenco próprio, mostram quem citam. */
const INDICES = ["indice", "producao", "sociedade"];

/** Pessoa em retrato, missão e lugar em quadro, texto de apoio em linha. */
export type Formato = "retratos" | "quadros" | "linhas";

export interface Cartao {
  slug: string;
  /** Página sem arquivo em `mestre/`, como o grafo. */
  href?: string;
  /** No lugar do título da página. */
  titulo?: string;
  /** Complemento escrito na página, que pode ter links. */
  nota?: string;
  /** Dados da linha de uma tabela: [coluna, conteúdo]. Entram no lugar do resumo. */
  campos?: [string, string][];
  /** No lugar das imagens da página. */
  fotos?: string[];
}

export interface Secao {
  titulo?: string;
  id?: string;
  /** Nível do título, de 2 a 4. */
  nivel?: number;
  cartoes: Cartao[];
  /** Sem ele, cada página usa o formato do próprio tipo. */
  formato?: Formato;
}

export interface FichaDeTexto { nome: string; selo?: string; categoria?: string; partes: { titulo?: string; html: string }[] }

/** Cartões só de texto, com o nome numa faixa colorida. O guia dos jogadores usa os mesmos. */
export function fichasDeTexto(fichas: FichaDeTexto[]): string {
  return `<div class="origens">${fichas.map(({ nome, selo, categoria, partes }) =>
    `<article${categoria ? ` class="${categoria}"` : ""}><h4>${nome}${selo ? `<small>${selo}</small>` : ""}</h4>`
    + partes.map((p) => `<p>${p.titulo ? `<b>${p.titulo}</b>` : ""}${p.html}</p>`).join("") + "</article>").join("")}</div>`;
}

/** Folha com moldura e uma lista de dados. */
export function folha(titulo: string, linhas: [string, string][], rodape = ""): string {
  return `<section class="tecnica">${titulo}<dl>${linhas.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>${rodape}</section>`;
}

export class Componentes {
  readonly w: Wiki;
  /** Largura e altura de cada imagem: a página reserva o espaço e o voltar cai no lugar certo. */
  readonly #medidas: Map<string, [number, number]>;
  constructor(w: Wiki, medidas: Map<string, [number, number]>) { this.w = w; this.#medidas = medidas; }

  link(slug: string, conteudo?: string): string {
    const { titulo } = this.w.achar(slug);
    return `<a href="${endereco(slug)}" data-p="${slug}">${conteudo ?? escapar(titulo)}</a>`;
  }

  /** Texto curto, com links [[slug|texto]]. */
  emLinha(texto: string | number): string {
    return escapar(texto).replace(LINK, (_, slug, nome) => this.link(slug, nome));
  }

  selo(situacao: string): string {
    return ` <span class="selo ${situacao === "proposta" ? "proposta" : "decidido"}">${situacao}</span>`;
  }

  tamanho(nome: string): string {
    const m = this.#medidas.get(nome);
    return m ? ` width="${m[0]}" height="${m[1]}"` : "";
  }

  imagem(nome: string, alt = ""): string {
    return `<img src="retratos/${arquivo(nome)}" alt="${escapar(alt)}"${this.tamanho(nome)} loading="lazy">`;
  }

  /** Cena desenhada (.svg) em retratos/cenas ou, se houver, a imagem, que tem prioridade. */
  cena(p: Pagina): string {
    const nome = this.#nomeDaCena(p.dados.cena!);
    return nome.endsWith(".svg") ? readFileSync(join(this.w.raiz, "retratos", nome), "utf8") : this.imagem(nome, p.dados.legenda ?? p.dados.titulo);
  }

  #nomeDaCena(cena: string): string {
    const nome = `cenas/${cena}`;
    return !temImagem(this.w.raiz, nome) && existsSync(join(this.w.raiz, "retratos", `${nome}.svg`)) ? `${nome}.svg` : nome;
  }

  /** Imagens que representam uma página: o retrato, a cena, quem aparece nela ou, nos índices, quem ela cita. */
  capa(slug: string): string[] {
    const p = this.w.paginas.get(slug)!;
    const { retrato, cena, elenco } = p.dados;
    if (retrato) return [retrato];
    if (cena) return [this.#nomeDaCena(cena)];
    if (elenco.length) return elenco.map((s) => {
      const { retrato: imagem } = this.w.achar(s);
      if (!imagem) throw new ErroNaWiki(`${slug}: ${s} está no elenco, mas não tem retrato`);
      return imagem;
    });
    return this.citadas(p).map(([, imagem]) => imagem);
  }

  /** Até quatro páginas citadas por um índice, primeiro as que ficam dentro dele, cada uma com uma imagem diferente. */
  citadas(p: Pagina): [slug: string, imagem: string][] {
    if (!INDICES.includes(p.dados.tipo)) return [];
    const quadros = new Map<string, string>();
    const alvos = p.alvos(), dentro = (s: string) => this.w.paginas.get(s)?.dados.pai === p.slug;
    for (const slug of [...alvos.filter(dentro), ...alvos.filter((s) => !dentro(s))]) {
      const tipo = this.w.paginas.get(slug)?.dados.tipo;
      // Índice não entra em índice: sem isso, dois que se citam nunca terminariam.
      if (!tipo || slug === p.slug) continue;
      if (INDICES.includes(tipo) && !this.w.paginas.get(slug)!.dados.elenco.length) continue;
      const imagem = this.capa(slug).find((i) => !quadros.has(i));
      if (imagem) quadros.set(imagem, slug);
      if (quadros.size === 4) break;
    }
    return [...quadros].map(([imagem, slug]) => [slug, imagem]);
  }

  /** Retratos em faixas inclinadas, que abrem ao passar o mouse. */
  painel(quadros: [slug: string, imagem: string][]): string {
    return `<div class="painel">${quadros.map(([slug, imagem]) =>
      this.link(slug, `${this.imagem(imagem)}<b>${escapar(this.w.achar(slug).titulo)}</b>`)).join("")}</div>`;
  }

  /** Formato de uma página dentro de outra. Índice com imagem vira quadro. */
  formato(slug: string): Formato {
    const { tipo } = this.w.paginas.get(slug)!.dados;
    if (tipo === "pessoa") return "retratos";
    return tipo === "producao" || (tipo === "indice" && !this.capa(slug).length) ? "linhas" : "quadros";
  }

  cartao({ slug, href, titulo, nota, campos, fotos }: Cartao, formato: Formato): string {
    if (href) return `<a href="${href}"><b>${titulo}</b></a>`;
    const p = this.w.paginas.get(slug)!;
    const imagens = (fotos ?? this.capa(slug)).map((c) => this.imagem(c)).join("");
    const dentro = p.dados.cena && !fotos ? this.cena(p) : imagens;
    const foto = { retratos: imagens, linhas: "", quadros: `<span class="quadro ${dentro ? "" : "vazio"} ${p.dados.categoria}">${dentro}</span>` }[formato];
    const link = this.link(slug, `${foto}<b>${titulo ?? escapar(p.dados.titulo)}</b>${campos ? "" : `<span>${escapar(p.dados.resumo)}</span>`}`);
    if (!nota && !campos) return link;
    return `<div class="cartao${campos ? "" : " completo"}">${link}${nota ? `<p>${nota}</p>` : ""}`
      + (campos ? `<dl>${campos.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>` : "") + "</div>";
  }

  /** Grades de cartões, uma para cada formato. */
  cartoes(lista: Cartao[], formato?: Formato, classe = ""): string {
    const grupos = Map.groupBy(lista, (c) => formato ?? (c.href ? "linhas" : this.formato(c.slug)));
    return (["retratos", "quadros", "linhas"] as const).filter((f) => grupos.has(f)).map((f) =>
      `<div class="cartoes ${f}${classe && ` ${classe}`}">${grupos.get(f)!.map((c) => this.cartao(c, f)).join("")}</div>`).join("");
  }

  secao({ titulo, id, nivel = 2, cartoes, formato }: Secao): string {
    return `<section class="grupo">${titulo ? `<h${nivel}${id ? ` id="${id}"` : ""}>${titulo}</h${nivel}>` : ""}${this.cartoes(cartoes, formato)}</section>`;
  }

  /** Quem ajuda e quem atrapalha numa missão: retrato, papel, nome e texto. */
  papeis(lista: { papel: string; slugs: string[]; nome: string; texto: string }[]): string {
    return `<div class="papeis">${lista.map(({ papel, slugs, nome, texto }) =>
      `<div class="papel"><span>${slugs.map((s) => this.link(s, this.imagem(this.w.achar(s).retrato!, this.w.achar(s).titulo))).join("")}</span>`
      + `<div><small>${papel}</small><b>${nome}</b><p>${texto}</p></div></div>`).join("")}</div>`;
  }
}
