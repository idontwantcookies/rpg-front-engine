/**
 * Gera dist/mestre/ (um .html por página, index.html, grafo.html e retratos) e o INDICE.md.
 *   npm run gerar -- [--campanha exemplo] [--retratos pasta]
 * --campanha é a pasta que tem mestre/, jogadores/ e retratos/; sem ele, é a do repositório.
 * A imagem nova sai de originais/retratos, em .png, .jpg ou .webp, e é reduzida para retratos/.
 * --retratos aponta para outra pasta de originais.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { dirname, join, relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";
import { arquivo, endereco, escapar, folha } from "./componentes.ts";
import { folhaDeEstilo } from "./categorias.ts";
import { Corpo, paraId } from "./corpo.ts";
import { prepararGuia } from "./guia.ts";
import { type Grafo, grafoDasMissoes, grafoDasPessoas } from "./grafo.ts";
import { prepararImagens } from "./imagens.ts";
import type { Campanha, Borda } from "./modelo/esquemas.ts";
import { Missao, Pagina, Personagem } from "./modelo/pagina.ts";
import { PromptDeObjeto, PromptDeRetrato } from "./modelo/prompt.ts";
import { ErroNaWiki, explicar, lerTexto, lerYaml, RAIZ, validar, Wiki } from "./modelo/wiki.ts";
import type { FichaDeMissao, Linha, Marcas } from "./sistemas/comum.ts";

const BORDAS: Record<Borda, string> = { obrigatoria: "obrigatória", opcional: "opcional", gatilho: "oculta até um gatilho" };

const semTags = (html: string) => html.replace(/<[^>]+>/g, " ")
  .replace(/&(lt|gt|quot|#39|amp);/g, (_, e: string) => ({ lt: "<", gt: ">", quot: '"', "#39": "'", amp: "&" })[e]!).replace(/\s+/g, " ").trim();
const ler = (...partes: string[]) => readFileSync(join(...partes), "utf8");
const CODIGO = import.meta.dirname;
/** mestre/producao/inicio.yml */
const Inicio = z.strictObject({ destaques: z.array(z.string()) });
/** Fundo animado, desenhado por navegador.ts. */
const canvas = (efeito?: string) => (efeito ? `<canvas data-efeito="${efeito}" aria-hidden="true"></canvas>` : "");

class Desenho extends Corpo {
  override nomeDoGrupo(p: Pagina): string | undefined {
    return escapar(this.#grupoDe(p).titulo);
  }

  /** Primeiro grupo de campanha.yml em que a página combina com todos os critérios. */
  #grupoDe(p: Pagina): Campanha["grupos"][number] {
    const { tipo, pai, atos } = p.dados;
    const grupo = this.w.campanha.grupos.find((g) =>
      (!g.tipo || g.tipo === tipo) && (!g.pai || g.pai === pai) && (g.ato === undefined || atos.includes(g.ato)));
    if (!grupo) throw new ErroNaWiki(`${p.arquivo}: a página não entra em nenhum grupo de mestre/producao/campanha.yml e ficaria fora do menu`);
    return grupo;
  }

  /** Fundo animado da categoria. */
  #efeito(categoria: string): string {
    const efeito = this.w.campanha.categorias.find((c) => c.id === categoria)?.efeito;
    return canvas(efeito);
  }

  /** Índice das seções, só para páginas longas. */
  #sumario(corpo: string): string {
    const secoes = [...corpo.matchAll(/<h2 id="([^"]+)">(.*?)<\/h2>/g)];
    if (secoes.length < 4) return "";
    return `<nav class="sumario" aria-label="Nesta página"><b>Nesta página</b><ul>`
      + secoes.map(([, id, t]) => `<li><a href="#${id}">${t!.replace(/<[^>]+>/g, "")}</a></li>`).join("") + "</ul></nav>";
  }

  pagina(p: Pagina): string {
    const dentro = this.w.dentroDe(p.slug);
    const corpo = this.corpo(p) + (dentro.length ? this.secao({ id: "lugares-dentro", titulo: `Dentro de ${escapar(p.dados.titulo)}`, cartoes: dentro.map((slug) => ({ slug })) }) : "");
    const d = p.dados;
    const ficha = Object.entries(d.ficha).map(([k, v]) => `<div><dt>${escapar(k)}</dt><dd>${this.emLinha(v)}</dd></div>`).join("");
    const legenda = d.legenda && d.tipo !== "pessoa" ? `<p class="legenda">${this.emLinha(d.legenda)}</p>` : "";
    return `<article id="${p.slug}" class="${d.tipo} ${d.categoria}"><header><div class="titulo">${this.#efeito(d.categoria)}<div class="placa">`
      + `${d.pai ? `<p class="pai">${this.link(d.pai)}</p>` : ""}<h1>${escapar(d.titulo)}</h1><p class="resumo">${escapar(d.resumo)}</p>${this.#ondeFica(p)}`
      + (ficha && `<dl class="ficha">${ficha}</dl>`) + `</div></div>${this.#figura(p)}</header><div class="faixa"></div>`
      + `<div class="corpo">${legenda}${this.#sumario(corpo)}${corpo}${this.#tecnica(p)}${this.#prompt(p)}</div>${this.#ligacoes(p)}</article>`;
  }

  /** O caminho de lugares até este, do mais de fora para o mais perto. */
  #ondeFica(p: Pagina): string {
    const fora = this.w.foraDe(p.slug);
    return fora.length ? `<p class="onde">Fica em ${fora.map((s) => this.link(s)).join(" › ")}</p>` : "";
  }

  /** Cada lugar logo depois do que o contém, com a profundidade. O de fora que não está na lista não conta. */
  #aninhar(paginas: Pagina[]): [p: Pagina, nivel: number][] {
    const slugs = new Set(paginas.map((p) => p.slug));
    const fora = (p: Pagina) => this.w.foraDe(p.slug).filter((s) => slugs.has(s));
    const comDentro = (p: Pagina): [Pagina, number][] =>
      [[p, fora(p).length], ...paginas.filter((f) => fora(f).at(-1) === p.slug).flatMap(comDentro)];
    return paginas.filter((p) => !fora(p).length).flatMap(comDentro);
  }

  #figura(p: Pagina): string {
    const d = p.dados;
    if ((p instanceof Personagem || d.tipo === "artefato") && d.retrato) {
      return `<figure class="retrato">${this.imagem(d.retrato, d.titulo)}</figure>`;
    }
    if (d.cena) return `<div class="cena">${this.cena(p)}</div>`;
    if (d.elenco.length) {
      const quadros = d.elenco.map((s) => {
        const { retrato, titulo } = this.w.achar(s);
        return `<figure>${this.link(s, this.imagem(retrato!, titulo))}<figcaption>${this.link(s)}</figcaption></figure>`;
      });
      return `<div class="elenco">${quadros.join("")}</div>`;
    }
    const citadas = this.citadas(p);
    return citadas.length ? this.painel(citadas) : "";
  }

  #tecnica(p: Pagina): string {
    const { sistema, configuracao } = this.w;
    if (p instanceof Personagem && p.fichaTecnica) {
      const { quer, fraqueza, segredo, gesto } = p.fichaTecnica.mesa;
      const daMesa: Linha[] = [["Quer", quer], ["Fraqueza", fraqueza], ["Segredo", segredo], ["Gesto", gesto]].map(([k, v]) => [k!, v && escapar(v)]);
      return this.#blocoTecnico(p.fichaTecnica, [...sistema.linhasDePersonagem(p.fichaTecnica, configuracao, marcas(p.slug)), ...daMesa], p.slug);
    }
    if (p instanceof Missao && p.fichaTecnica) return this.#blocoTecnico(p.fichaTecnica, sistema.linhasDeMissao(p.fichaTecnica));
    return "";
  }

  #blocoTecnico(f: FichaDeMissao, linhas: Linha[], limpar?: string): string {
    const conferir = [f.conferir, limpar && this.w.configuracao.conferir].filter(Boolean).join(" ");
    return folha(`<h2>Ficha técnica${this.selo(f.situacao)}</h2>`, linhas.filter((l): l is [string, string] => Boolean(l[1])),
      (conferir && `<p class="conferir">A conferir: ${escapar(conferir)}</p>`)
      + (limpar ? `<button type="button" class="leve" data-limpar="${limpar}">Limpar marcas da ficha</button>` : ""));
  }

  #prompt(p: Pagina): string {
    if (!p.prompt) return "";
    const nome = p.prompt instanceof PromptDeRetrato || p.prompt instanceof PromptDeObjeto ? `<p>Nome no GPT: <b>${escapar(p.prompt.nomeNoGpt)}</b></p>` : "";
    return `<details class="prompt"><summary>Prompt da imagem${this.selo(p.prompt.situacao)}</summary>${nome}`
      + `<div class="acoes"><button type="button" data-copiar="texto">Copiar para o projeto do GPT</button>`
      + `<button type="button" data-copiar="estilo">Copiar com as regras de estilo</button></div>`
      + `<pre class="texto">${escapar(p.prompt.texto())}</pre>`
      + `<pre class="estilo" hidden>${escapar(p.prompt.comEstilo())}</pre></details>`;
  }

  #ligacoes(p: Pagina): string {
    const secao = (titulo: string, itens: string[]) =>
      itens.length ? `<section><h2>${titulo}</h2><ul>${itens.map((i) => `<li>${i}</li>`).join("")}</ul></section>` : "";
    const medalhoes = p.dados.relacoes.map(([como, slug, extra]) => {
      const { retrato, titulo } = this.w.achar(slug);
      const foto = retrato ? this.imagem(retrato) : `<i>${escapar(titulo[0]!)}</i>`;
      return `<li>${this.link(slug, `<span class="aro">${foto}</span><small>${escapar(como)}</small><b>${escapar(titulo)}</b>`
        + (extra ? `<small>${escapar(extra)}</small>` : ""))}</li>`;
    });
    const html = (medalhoes.length ? `<section class="medalhoes"><h2>Relações</h2><ul>${medalhoes.join("")}</ul></section>` : "")
      + secao("Aparece em", (this.w.citadaEm.get(p.slug) ?? []).map((s) => this.link(s)));
    return html && `<footer class="ligacoes">${html}</footer>`;
  }

  /** Páginas do painel da abertura: personagens, pelo retrato, ou lugares, pela cena. */
  #destaques(): [string, string][] {
    const lista = "mestre/producao/inicio.yml";
    const { destaques } = validar(Inicio, lerYaml(lerTexto(join(this.w.raiz, lista)), lista), lista);
    return destaques.map((slug) => {
      this.w.achar(slug, "inicio.yml");
      const [imagem] = this.capa(slug);
      if (!imagem) throw new ErroNaWiki(`inicio.yml: ${slug} não tem retrato nem cena`);
      return [slug, imagem];
    });
  }

  /** Seções da abertura e do menu, sem as vazias. */
  #grupos() {
    const paginas = Map.groupBy(this.w.paginas.values(), (p) => this.#grupoDe(p));
    return this.w.campanha.grupos.filter((g) => paginas.has(g)).map((g) => ({ ...g, titulo: escapar(g.titulo), paginas: paginas.get(g)! }));
  }

  /** Menu lateral, com o grupo da página atual aberto. */
  menu(atual: string): string {
    const item = (slug: string, texto: string, classe = "", nivel = 0) =>
      `<a href="${slug === "index" ? "index.html" : endereco(slug)}" data-p="${slug}"${classe && ` class="${classe}"`}${slug === atual ? ' aria-current="page"' : ""}${nivel ? ` style="--nivel:${nivel}"` : ""}>${texto}</a>`;
    return item("index", "Início") + item("grafo", "Grafo da campanha") + this.#grupos().map(({ titulo, alfabetica, paginas }) => {
      const itens = alfabetica ? paginas.toSorted((a, b) => a.dados.titulo.localeCompare(b.dados.titulo, "pt")) : paginas;
      return `<details${itens.some((p) => p.slug === atual) ? " open" : ""}><summary>${titulo}</summary>`
        + this.#aninhar(itens).map(([p, nivel]) => item(p.slug, escapar(p.dados.titulo), p.dados.categoria, nivel)).join("") + "</details>";
    }).join("");
  }

  inicio(): string {
    const { nome, abertura, efeitoDaAbertura } = this.w.campanha;
    return `<div id="inicio" class="inicio"><header class="abertura">${canvas(efeitoDaAbertura)}`
      + `<div class="placa"><h1>${escapar(nome)}</h1><p class="resumo">${escapar(abertura)}</p></div>`
      + `${this.painel(this.#destaques())}</header><div class="faixa"></div><div class="grupos">${this.#secoes()}</div></div>`;
  }

  #secoes(): string {
    return this.#grupos().map(({ id, titulo, tipo, paginas }) => this.secao({
      id: `grupo-${id}`, titulo, cartoes: paginas.map((p) => ({ slug: p.slug })), formato: tipo === "indice" ? "linhas" : undefined,
    })).join("");
  }

  /** Página do grafo: os dois mapas, com filtro por ato e categoria feito no navegador. */
  grafo(): string {
    const categorias = this.w.campanha.categorias.filter((c) => c.grafo);
    const botoes = (campo: string, opcoes: (readonly [string | number, string])[]) => opcoes.map(([v, nome]) =>
      `<button type="button" class="filtro ${campo === "cor" ? `f-${v}` : ""}" data-${campo}="${v}" aria-pressed="true">${nome}</button>`).join("");
    return `<article id="grafo" class="grafo neutra"><header class="titulo"><div class="placa"><h1>Grafo da campanha</h1>`
      + `<p class="resumo">Passe o mouse ou toque para ver as ligações. Clique para abrir a página.</p></div></header><div class="faixa"></div>`
      + `<div class="controles"><div role="group" aria-label="O que mostrar"><button type="button" data-mapa="missoes" aria-pressed="true">Missões</button>`
      + `<button type="button" data-mapa="pessoas" aria-pressed="false">Personagens e lugares</button></div>`
      + `<div role="group" aria-label="Atos">${botoes("ato", this.w.campanha.atos.map((a) => [a.numero, escapar(a.nome)] as const))}</div>`
      + (categorias.length ? `<div role="group" aria-label="Cores">${botoes("cor", categorias.map((c) => [c.id, escapar(c.nome)] as const))}</div>` : "")
      + `<div role="group" aria-label="Tamanho"><button type="button" data-zoom="-1" aria-label="Diminuir">−</button><button type="button" data-zoom="1" aria-label="Aumentar">+</button></div></div>`
      + this.#mapa("missoes", grafoDasMissoes(this.w, this.w.mapa),
        `<span class="moldura obrigatoria"></span> Obrigatória <span class="moldura opcional"></span> Opcional <span class="moldura gatilho"></span> Oculta até um gatilho. `
        + "Duas cores: a missão é das duas. Linha cheia: abre a seguinte. Linha tracejada: outra forma de chegar ou uma vantagem.")
      + this.#mapa("pessoas", grafoDasPessoas(this.w, this.w.mapa), "Linha cheia: relação entre personagens. Linha tracejada: faz parte do lugar ou do grupo.")
      + `<aside id="detalhe">Passe o mouse ou toque em um item do grafo para ver o resumo aqui.</aside></article>`;
  }

  #mapa(id: string, g: Grafo, legenda: string): string {
    const em = new Map(g.nos.map((n) => [n.id, n]));
    let linhas = "", rotulos = "";
    for (const { de, para, rotulo, fraca, via = [] } of g.arestas) {
      const a = em.get(de)!, b = em.get(para)!;
      let antes: { x: number; y: number } = a;
      const caminho = id === "missoes"
        ? [...via, b].reduce((d, p) => {
          const x = p === b ? p.x - 12 : p.x, y = p.y + 36;
          return `${d}C${antes.x + 262} ${antes.y + 36} ${p.x - 48} ${y} ${x} ${y}${(antes = p) === b ? "" : `H${p.x + 214}`}`;
        }, `M${a.x + 214} ${a.y + 36}`)
        : `M${a.x} ${a.y}L${b.x} ${b.y}`;
      linhas += `<path d="${caminho}" data-de="${de}" data-para="${para}"${fraca ? ` class="fraca"` : ""}${id === "missoes" ? ` marker-end="url(#seta-missoes)"` : ""}/>`;
      if (rotulo) rotulos += `<i data-de="${de}" data-para="${para}">${escapar(rotulo)}</i>`;
    }
    const nomes = new Map(this.w.campanha.categorias.map((c) => [c.id, escapar(c.nome)]));
    const nos = g.nos.map((n) => {
      const cores = n.cores.map((c) => `f-${c}`);
      const [c1 = "f-varias", c2 = c1] = cores;
      const nota = [n.cores.map((c) => nomes.get(c)).join(" + ") || "Várias", n.borda && BORDAS[n.borda]].filter(Boolean).join(", ");
      return `<a class="no ${n.tipo} ${n.borda ?? ""}" href="${endereco(n.pagina)}" data-p="${n.pagina.split("/")[0]}" data-no="${n.id}" data-cores="${n.cores.join(" ")}" data-atos="${n.atos.join(" ")}" data-nota="${nota}"${n.resumo ? ` data-r="${escapar(n.resumo)}"` : ""} style="left:${n.x}px;top:${n.y}px;--c1:var(--${c1});--c2:var(--${c2})">`
        + `${n.imagem ? `<b>${this.imagem(n.imagem)}</b>` : ""}<span>${escapar(n.titulo)}</span></a>`;
    }).join("");
    const colunas = (g.colunas ?? []).map((c) => `<h2 style="left:${c.x}px">${escapar(c.texto)}</h2>`).join("");
    return `<section class="mapa" data-mapa="${id}"${id === "missoes" ? "" : " hidden"}><p>${legenda}</p><div class="janela" tabindex="0" role="region" aria-label="Mapa"><div class="tela" style="width:${g.largura}px;height:${g.altura}px">`
      + `<svg width="${g.largura}" height="${g.altura}" aria-hidden="true"><defs><marker id="seta-${id}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L10 5L0 10z"/></marker></defs>${linhas}</svg>${colunas}${nos}${rotulos}</div></div></section>`;
  }

  /** Texto de cada página, para a busca. */
  textos(): Record<string, string> {
    return Object.fromEntries([...this.w.paginas.values()].map((p) =>
      [p.slug, semTags(`${escapar(p.dados.resumo)} ${this.textoPuro(p)} ${this.#tecnica(p)}`)]));
  }

  /** Só o que a prévia ao passar o mouse precisa. */
  previas(): Record<string, { t: string; r: string; i: string[] }> {
    const paginas = [...this.w.paginas.values()];
    const slugs = new Set(paginas.flatMap((p) => [p.slug, ...p.alvos()]));
    return Object.fromEntries([...slugs].sort().map((s) => {
      const { titulo: t, resumo: r } = this.w.achar(s);
      return [s, { t, r, i: this.capa(s) }];
    }));
  }
}

/** As caixas de uma ficha. O navegador guarda as marcas pelo slug e pela chave de cada uma. */
function marcas(slug: string): Marcas {
  const marca = (chave: string, rotulo: string, texto = "") =>
    `<button type="button" class="marca" data-marca="${slug}/${escapar(chave)}" aria-pressed="false" aria-label="${escapar(rotulo)}"><i></i>${escapar(texto)}</button>`;
  const grupo = (itens: string[]) => (itens.length ? `<span class="marcas">${itens.join("")}</span>` : "");
  return {
    opcoes: (textos) => grupo(textos.map((t) => marca(t.toLowerCase(), t, t))),
    caixas: (nome, quantas) => grupo(Array.from({ length: quantas }, (_, i) => marca(`${nome.toLowerCase()}-${i + 1}`, `${nome} ${i + 1}`))),
  };
}

function indice(w: Wiki): string {
  const linhas = [...w.paginas.values()].map((p) => {
    const extras = [p.prompt && "prompt", (p instanceof Personagem || p instanceof Missao) && p.fichaTecnica && "ficha"].filter(Boolean);
    return `- ${p.arquivo}${extras.length ? ` (+${extras.join(", ")})` : ""} | ${p.dados.resumo} | ${p.alvos().join(", ")}`;
  });
  return `# Índice da wiki do mestre\n\nGerado por src/gerar.ts; não editar. Formato: caminho | resumo | liga com\n\n${linhas.join("\n")}\n`;
}

export async function gerar({ raiz = RAIZ, fonte }: { raiz?: string; fonte?: string } = {}) {
  const w = new Wiki(raiz);
  for (const reservado of ["index", "grafo"]) if (w.paginas.has(reservado)) throw new ErroNaWiki(`${reservado} é um nome reservado; dê outro nome à página`);
  const previas = new Desenho(w, new Map()).previas();
  const noTexto = [...w.paginas.values()].flatMap((p) => [...p.corpo.matchAll(/\(\/retratos\/(.+?)\.webp\)/g)].map((m) => m[1]!));
  const retratos = [...new Set([...Object.values(previas).flatMap((p) => p.i), ...noTexto])];
  const desenho = new Desenho(w, await prepararImagens(raiz, retratos, fonte));

  const modelo = ler(CODIGO, "modelo.html");
  const { nome, chave = paraId(nome), busca, renomeadas } = w.campanha;
  /** Script do navegador, sem os tipos e com o nome sob o qual ele guarda as coisas. */
  const script = (codigo: string) => stripTypeScriptTypes(ler(CODIGO, codigo)).replaceAll("{{CHAVE}}", chave);
  const trocas = Object.entries(renomeadas).map((par) => par.map((s) => JSON.stringify(s)).join(": ")).join(", ");
  const doMenu = script("menu.ts").replace("{/* renomeadas, de campanha.yml */}", `{ ${trocas} }`);
  const montar = (slug: string, titulo: string, conteudo: string) => {
    const partes: Record<string, string> = {
      TITULO: escapar(titulo), CAMPANHA: escapar(nome), BUSCA: escapar(busca.wiki), MENU: desenho.menu(slug), SCRIPT_DO_MENU: doMenu, CONTEUDO: conteudo,
    };
    return modelo.replace(/\{\{(\w+)\}\}/g, (_, chave: string) => partes[chave]!);
  };
  /** Cada página da wiki, pelo nome do arquivo. */
  const paginas = new Map([
    ["index.html", montar("index", nome, desenho.inicio())],
    ["grafo.html", montar("grafo", `Grafo · ${nome}`, desenho.grafo())],
    ...[...w.paginas.values()].map((p) =>
      [`${p.slug}.html`, montar(p.slug, `${p.dados.titulo} · ${nome}`, desenho.pagina(p))] as const),
  ]);

  const saida = join(raiz, "dist/mestre");
  rmSync(saida, { recursive: true, force: true });
  for (const nome of retratos) {
    const destino = join(saida, "retratos", arquivo(nome));
    mkdirSync(dirname(destino), { recursive: true });
    copyFileSync(join(raiz, "retratos", arquivo(nome)), destino);
  }
  mkdirSync(saida, { recursive: true });
  const arquivos = {
    ...Object.fromEntries(paginas),
    "estilo.css": folhaDeEstilo(w.campanha, undefined, w.sistema.estilo),
    "navegador.js": script("navegador.ts"),
    "previas.json": JSON.stringify(previas),
    "textos.json": JSON.stringify(desenho.textos()),
  };
  for (const [nome, texto] of Object.entries(arquivos)) writeFileSync(join(saida, nome), texto);
  writeFileSync(join(raiz, "INDICE.md"), indice(w));
  return { w, desenho, paginas };
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { campanha: { type: "string" }, retratos: { type: "string" } } });
  const raiz = values.campanha ? resolve(values.campanha) : RAIZ;
  const { w } = await gerar({ raiz, fonte: values.retratos }).then(async (pronta) => (await prepararGuia(pronta.w, values.retratos), pronta))
    .catch((e) => { console.error(explicar(e)); process.exit(1); });
  const dist = relative(process.cwd(), join(raiz, "dist")).replaceAll("\\", "/");
  console.log(`${w.paginas.size} páginas em ${dist}/mestre. Guia dos jogadores em ${dist}/jogadores`);
}
