/**
 * Texto de uma página em HTML. Lista de páginas, tabela de personagens e afins viram os
 * componentes de `componentes.ts`; o Markdown não precisa de marca nenhuma para isso.
 */
import { marked, type Token, type Tokens } from "marked";
import { type Cartao, Componentes, escapar, fichasDeTexto, folha, type Secao } from "./componentes.ts";
import { NEUTRA } from "./modelo/esquemas.ts";
import { LINK, type Pagina } from "./modelo/pagina.ts";
import { ErroNaWiki } from "./modelo/wiki.ts";

export const paraId = (t: string) =>
  t.replace(/<[^>]+>/g, "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** `![descrição](retrato:slug)`: a imagem vem da ficha da página, e trocar lá troca aqui. */
const RETRATO_DE = /\]\(retrato:([\w-]+)\)/g;
const NO_COMECO = /^<a [^>]*data-p="([\w-]+)"[^>]*>(.*?)<\/a>([\s\S]*)$/;
const CITADOS = /<a [^>]*data-p="([\w-]+)"[^>]*>(.*?)<\/a>/g;
const inline = (texto: string) => marked.parseInline(texto, { async: false }).trim();

/** Tira a pontuação que ligava o complemento ao nome: ", a gata da torre" vira "A gata da torre". */
function complemento(resto: string): string | undefined {
  const [, sinal, texto] = /^\s*([,:]?)\s*([\s\S]*)$/.exec(resto)!;
  const limpo = /^\([^()]*\)$/.test(texto!) ? texto!.slice(1, -1) : texto!;
  return (sinal || limpo !== texto ? limpo.replace(/^\p{L}/u, (l) => l.toUpperCase()) : limpo) || undefined;
}

export class Corpo extends Componentes {
  /** Nome da seção da abertura em que a página está. O gerador preenche. */
  nomeDoGrupo(_: Pagina): string | undefined { return undefined; }

  #comLinks(p: Pagina): string {
    return p.corpo.replace(LINK, (_, slug, nome) => this.link(slug, nome)).replace(RETRATO_DE, (_, slug: string) => {
      const { retrato } = this.w.achar(slug, p.slug);
      if (!retrato) throw new ErroNaWiki(`${p.slug}: ${slug} não tem retrato`);
      return `](/retratos/${retrato}.webp)`;
    });
  }

  /** Só o que está escrito na página, sem o que os cartões trazem das outras. É o que a busca lê. */
  textoPuro(p: Pagina): string { return marked.parse(this.#comLinks(p), { async: false }); }

  corpo(p: Pagina): string {
    // O endereço da própria página já é um id: seção com o mesmo nome ganha número.
    const vezes = new Map([[p.slug, 1]]);
    return this.#blocos(p, marked.lexer(this.#comLinks(p)))
      .replace(/<ul>\n([\s\S]*?)<\/ul>/g, (lista, itens: string) => this.#topicos(lista, itens))
      .replace(/<h2>(.*?)<\/h2>/g, (_, t: string) => {
        const id = paraId(t), vez = (vezes.get(id) ?? 0) + 1;
        vezes.set(id, vez);
        return `<h2 id="${id}${vez > 1 ? `-${vez}` : ""}">${t}</h2>`;
      })
      .replace(/<p><img src="\/(retratos\/[^"]+)" alt="([^"]*)"><\/p>\n(?:<p>((?:(?!<\/?p>|<img)[\s\S])*)<\/p>)?/g,
        (_, src: string, alt: string, legenda = "") =>
          `<figure><img src="${src}" alt="${alt}"${this.tamanho(src.slice(9, -5))} loading="lazy"><figcaption>${legenda}</figcaption></figure>`)
      .replace(/(?:<figure>[\s\S]*?<\/figure>\n?)+/g, (f) => `<div class="figuras">${f}</div>`)
      .replace(/<pre><code[^>]*>([\s\S]*?)<\/code><\/pre>/g, (_, texto: string) =>
        `<div class="copiavel"><button type="button" data-copiar="bloco">Copiar</button><pre class="bloco">${texto}</pre></div>`)
      .replace(/<table( class="larga")?>/g, '<div class="rolagem"><table$1>').replaceAll("</table>", "</table></div>");
  }

  /** Percorre os blocos do texto e troca os que têm um componente próprio. */
  #blocos(p: Pagina, todos: Token[]): string {
    const blocos = todos.filter((t) => t.type !== "space");
    let html = "", nivel = 2, secao = "";
    for (let i = 0; i < blocos.length; i++) {
      const t = blocos[i]!, seguinte = blocos[i + 1];
      if (t.type === "heading") {
        nivel = Math.min((t as Tokens.Heading).depth + 1, 4);
        secao = (t as Tokens.Heading).text;
      }
      if (t.type === "paragraph" && t.raw.trim() === "Páginas desta seção:" && seguinte?.type === "list") {
        const secoes = this.#secoes(seguinte as Tokens.List, nivel);
        if (secoes) {
          // Uma seção só: a frase vira o título. Várias: cada uma ganha o nome que tem na abertura.
          if (secoes.length === 1) secoes[0]!.titulo ??= "Páginas desta seção";
          else html += marked.parser([t]);
          for (const s of secoes) s.titulo ??= this.nomeDoGrupo(this.w.paginas.get(s.cartoes[0]!.slug)!);
          html += this.#desenhar(secoes);
          i++;
          continue;
        }
      }
      if (t.type === "list" && !(t as Tokens.List).ordered) {
        const secoes = this.#secoes(t as Tokens.List, nivel);
        html += secoes ? this.#desenhar(secoes) : this.#papeis(t as Tokens.List) ?? marked.parser([t]);
      } else if (t.type === "table") {
        const tecnicas = this.#ehTecnicas(seguinte) ? seguinte : undefined;
        const ficha = this.#ficha(t as Tokens.Table, tecnicas);
        if (ficha && tecnicas) i++;
        html += ficha ?? this.#comSegredo(t as Tokens.Table, secao) ?? this.#tabela(p, t as Tokens.Table) ?? this.#larga(t as Tokens.Table);
      } else html += marked.parser([t]);
    }
    return html;
  }

  #desenhar(secoes: Secao[]): string {
    return secoes.map((s) => this.secao({ ...s, id: s.titulo && `grupo-${paraId(s.titulo)}` })).join("");
  }

  /** Páginas de um índice que cabem em cartões: as que apontam para ele, menos textos de apoio. */
  #filhas(slug: string): string[] {
    const pai = this.w.paginas.get(slug);
    if (pai?.dados.tipo !== "indice") return [];
    return [...this.w.paginas.values()].filter((f) => f.dados.pai === slug && !["indice", "producao"].includes(f.dados.tipo)).map((f) => f.slug);
  }

  /**
   * Lista em que todo item é uma página vira seções de cartões. Item solto entra na seção corrente;
   * índice com páginas dentro, ou item com "nome: página, página", abre uma seção com o nome dele.
   */
  #secoes({ items }: Tokens.List, nivel: number): Secao[] | undefined {
    if (items.some((i) => i.tokens.some((t) => t.type !== "text"))) return undefined;
    const secoes: Secao[] = [];
    const abertas = new Map<string, Secao>();
    let solta: Secao | undefined;
    for (const { text } of items) {
      const html = inline(text);
      const [, slug, nome, resto] = NO_COMECO.exec(html) ?? [];
      const [, rotulo, lista] = /^((?:<a [^>]*>.*?<\/a>|[^<>:]+)):\s+(<a [\s\S]*<\/a>)$/.exec(html) ?? [];
      if (rotulo && !lista!.replace(CITADOS, "").replace(/,| e /g, "").trim()) {
        const cartoes = [...lista!.matchAll(CITADOS)].map(([, s, titulo]) => ({ slug: s!, titulo }));
        secoes.push({ titulo: rotulo, nivel, cartoes });
        solta = undefined;
        continue;
      }
      const [, href, avulso] = /^<a href="([\w-]+\.html)">(.*)<\/a>$/.exec(html) ?? [];
      if (href) {
        if (!solta) secoes.push(solta = { nivel, cartoes: [] });
        solta.cartoes.push({ slug: href, titulo: avulso, href });
        continue;
      }
      if (!slug || !this.w.paginas.has(slug)) return undefined;
      const nota = complemento(resto!), cartao: Cartao = { slug, titulo: nome, nota };
      const filhas = nota ? [] : this.#filhas(slug);
      const dona = abertas.get(this.w.paginas.get(slug)!.dados.pai ?? "");
      if (filhas.length) {
        const secao = { titulo: this.link(slug, nome), nivel, cartoes: filhas.map((f) => ({ slug: f })) };
        abertas.set(slug, secao);
        secoes.push(secao);
        solta = undefined;
      } else if (dona) dona.cartoes.push(cartao);
      else {
        if (!solta) secoes.push(solta = { nivel, cartoes: [] });
        solta.cartoes.push(cartao);
      }
    }
    return secoes;
  }

  /** "Suporte: Fulano." e "Antagonista: Beltrano." ganham retrato; o resto da lista segue como tópicos. */
  #papeis({ items }: Tokens.List): string | undefined {
    const resto: string[] = [], papeis: Parameters<Componentes["papeis"]>[0] = [];
    for (const { text, tokens } of items) {
      const html = inline(text);
      const [, papel, nome, texto] = /^<strong>([^:<]+): (<a [\s\S]*?<\/a>)\.?<\/strong>\s*([\s\S]+)$/.exec(html) ?? [];
      const slugs = [...(nome ?? "").matchAll(CITADOS)].map((m) => m[1]!);
      if (!slugs.length || slugs.some((s) => !this.w.achar(s).retrato) || tokens.some((t) => t.type !== "text")) resto.push(text);
      else papeis.push({ papel: papel!, slugs, nome: nome!, texto: texto! });
    }
    if (!papeis.length) return undefined;
    return this.papeis(papeis) + (resto.length ? marked.parse(resto.map((r) => `- ${r}`).join("\n"), { async: false }) : "");
  }

  #ehTecnicas(t?: Token): t is Tokens.Table {
    return t?.type === "table" && (t as Tokens.Table).header[0]!.text === "Técnica";
  }

  /** Tabela "Ficha", com a de técnicas logo depois, vira a mesma folha das páginas de personagem. */
  #ficha(t: Tokens.Table, tecnicas?: Tokens.Table): string | undefined {
    if (t.header[0]!.text !== "Ficha" || t.header[1]?.text) return undefined;
    const linhas = t.rows.map(([k, v]): [string, string] => [inline(k!.text), inline(v!.text)]);
    if (tecnicas) linhas.push(["Técnicas", tecnicas.rows.map(([nome, efeito]) => `<b>${inline(nome!.text)}</b>: ${inline(efeito!.text)}`).join("<br>")]);
    return folha("<h3>Ficha</h3>", linhas);
  }

  /**
   * Tabela com a coluna "Só para o mestre" vira fichas de texto, de qualquer tamanho: uma parte por coluna,
   * sem as células vazias. O que vem entre parênteses no fim do nome vira o selo, e a seção com o nome
   * de uma categoria dá a cor, como no guia dos jogadores; as outras ficam na cor neutra.
   */
  #comSegredo(t: Tokens.Table, secao: string): string | undefined {
    if (!t.header.some((c) => c.text === "Só para o mestre")) return undefined;
    const categoria = this.w.campanha.categorias.find((c) => c.nome === secao)?.id ?? NEUTRA;
    return fichasDeTexto(t.rows.map((linha) => {
      const [, nome, selo] = /^(.*?)(?: \(([^()]*)\))?$/.exec(inline(linha[0]!.text))!;
      const partes = linha.slice(1).map((c, i) => ({ titulo: inline(t.header[i + 1]!.text), html: inline(c.text) }));
      return { nome: nome!, selo: selo?.replace(/^\p{L}/u, (l) => l.toUpperCase()), categoria, partes: partes.filter((p) => p.html) };
    }));
  }

  /** Tabela em que toda linha começa por uma página vira cartões; a longa, de nome e texto, vira fichas. */
  #tabela(p: Pagina, t: Tokens.Table): string | undefined {
    // Nas páginas de prompts a tabela é só um sumário.
    if (p.dados.tipo === "producao") return undefined;
    const colunas = t.header.map((c) => inline(c.text));
    const linhas = t.rows.map((l) => l.map((c) => inline(c.text)));
    const nomes = linhas.map((l) => NO_COMECO.exec(l[0]!));
    if (nomes.every((n) => n && this.w.paginas.has(n[1]!))) {
      const cartoes = nomes.map((n, i): Cartao => {
        const [, slug, titulo, resto] = n!;
        const campos = linhas[i]!.slice(1).map((v, c): [string, string] => [colunas[c + 1]!, v]);
        // Linha que aponta para um índice mostra quem ela cita, e não a capa do índice.
        const citados = [...campos.map(([, v]) => v).join(" ").matchAll(CITADOS)].map((m) => this.w.achar(m[1]!).retrato).filter((r) => r !== undefined);
        const fotos = this.w.paginas.get(slug!)!.dados.tipo === "indice" && citados.length ? citados : undefined;
        return { slug: slug!, titulo, nota: complemento(resto!), campos, fotos };
      });
      const letras = linhas.flatMap((l) => l.slice(1)).join("").replace(/<[^>]+>/g, "").length / linhas.length;
      return this.cartoes(cartoes, undefined, letras > 180 ? "largos" : "");
    }
    if (colunas.length !== 2 || linhas.length < 8) return undefined;
    return fichasDeTexto(linhas.map(([nome, html]) => {
      const dono = [...nome!.matchAll(CITADOS)].map((m) => this.w.paginas.get(m[1]!)?.dados.categoria)[0];
      return { nome: nome!, categoria: dono, partes: [{ html: html! }] };
    }));
  }

  /** Tabela comum. A de quatro colunas ou mais leva o nome da coluna em cada célula, para se empilhar no celular. */
  #larga(t: Tokens.Table): string {
    const html = marked.parser([t]);
    if (t.header.length < 4) return html;
    const colunas = t.header.map((c) => escapar(inline(c.text).replace(/<[^>]+>/g, "").replace(/&quot;/g, '"')));
    let i = 0;
    return html.replace("<table>", '<table class="larga">').replace(/<td/g, () => `<td data-coluna="${colunas[i++ % colunas.length]}"`);
  }

  /** Lista em que todo item começa com um rótulo em negrito vira uma lista de termos. */
  #topicos(lista: string, itens: string): string {
    const partes = [...itens.matchAll(/<li>([\s\S]*?)<\/li>/g)]
      .map((i) => /^<strong>(.+?):<\/strong>\s*([\s\S]*)$/.exec(i[1]!.trim()));
    if (!partes.every((p) => p !== null)) return lista;
    return `<dl class="topicos">${partes.map(([, rotulo, texto]) => {
      const s = / \((decidido|proposta|[^()]*aprovado[^()]*)\)$/.exec(rotulo!);
      return `<div><dt>${s ? rotulo!.replace(s[0], "") + this.selo(s[1]!) : rotulo}</dt><dd>${texto}</dd></div>`;
    }).join("")}</dl>`;
  }
}
