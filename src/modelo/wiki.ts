import { existsSync, globSync, readFileSync } from "node:fs";
import { basename, join, relative, sep } from "node:path";
import { parse } from "yaml";
import { z } from "zod";
import { NEUTRA, Cabecalho, Campanha, DadosDoPrompt, Estilo, MapaDeMissoes } from "./esquemas.ts";
import type { Configuracao, Sistema } from "../sistemas/comum.ts";
import { SISTEMAS } from "../sistemas/indice.ts";
import { Lugar, Missao, Pagina, Personagem } from "./pagina.ts";
import { PromptDeCena, PromptDeObjeto, PromptDeRetrato, type Prompt } from "./prompt.ts";

/** Pasta da campanha: tem `mestre/`, `jogadores/` e `retratos/`. O código pode estar em outra. */
export const RAIZ = join(import.meta.dirname, "../..");

// As mensagens de campo errado saem em português.
z.config(z.locales.pt());

export class ErroNaWiki extends Error {}

/** O erro como aparece no terminal: o de conteúdo só diz o que corrigir; o do programa traz tudo. */
export const explicar = (e: unknown): string => `ERRO: ${e instanceof ErroNaWiki ? e.message : e instanceof Error ? e.stack : e}`;

/** Texto de um arquivo, igual em qualquer editor: sem a marca do começo e com o fim de linha do Unix. */
export function lerTexto(arquivo: string): string {
  if (!existsSync(arquivo)) throw new ErroNaWiki(`falta o arquivo ${arquivo}`);
  return readFileSync(arquivo, "utf8").replace(/^\uFEFF/, "").replaceAll("\r\n", "\n");
}

/** YAML com o nome do arquivo no erro. */
export function lerYaml(texto: string, arquivo: string): unknown {
  try { return parse(texto); } catch (e) {
    throw new ErroNaWiki(`${arquivo}: não consegui ler o YAML. Depois dos dois-pontos vai um espaço, e texto com dois-pontos no meio ou começado por # precisa de aspas.\n${(e as Error).message}`);
  }
}

export function validar<T extends z.ZodType>(esquema: T, dados: unknown, arquivo: string): z.infer<T> {
  const r = esquema.safeParse(dados);
  if (!r.success) throw new ErroNaWiki(`${arquivo}:\n${z.prettifyError(r.error)}`);
  return r.data;
}

export function separarCabecalho(texto: string, arquivo: string): [unknown, string] {
  const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(texto);
  if (!m) throw new ErroNaWiki(`${arquivo}: falta a ficha no topo, entre duas linhas com ---`);
  return [lerYaml(m[1]!, arquivo), m[2]!.trim()];
}

export class Wiki {
  readonly raiz: string;
  readonly paginas = new Map<string, Pagina>();
  readonly citadaEm = new Map<string, string[]>();
  readonly campanha: Campanha;
  readonly estilo: Estilo;
  readonly sistema: Sistema;
  /** mestre/producao/sistema.yml */
  readonly configuracao: Configuracao;
  readonly mapa: MapaDeMissoes;
  readonly #prompts = new Map<string, Prompt>();
  readonly #arquivosDePrompt = new Map<string, string>();

  constructor(raiz = RAIZ) {
    this.raiz = raiz;
    this.campanha = this.#yml(Campanha, join(raiz, "mestre/producao/campanha.yml"));
    this.estilo = this.#yml(Estilo, join(raiz, "mestre/producao/estilo.yml"));
    this.sistema = SISTEMAS[this.campanha.sistema];
    const doSistema = join(raiz, "mestre/producao/sistema.yml");
    this.configuracao = existsSync(doSistema) ? this.#yml(this.sistema.configuracao, doSistema) : validar(this.sistema.configuracao, {}, doSistema);
    this.mapa = this.#yml(MapaDeMissoes, join(raiz, "mestre/producao/grafo.yml"));
    // Sem ordem.yml, as páginas seguem a ordem alfabética das pastas.
    const daOrdem = join(raiz, "mestre/producao/ordem.yml");
    const ordem = existsSync(daOrdem) ? this.#yml(z.array(z.string()), daOrdem) : [];
    for (const arquivo of this.#arquivos("**/*.prompt.yml")) {
      this.#arquivosDePrompt.set(basename(arquivo, ".prompt.yml"), arquivo);
    }
    const [comTxt] = this.#arquivos("**/*.{md,yml}.txt");
    if (comTxt) throw new ErroNaWiki(`${this.#nome(comTxt)}: tire o .txt do fim do nome; o editor de texto deve ter acrescentado`);
    const posicao = (arquivo: string) => (ordem.indexOf(basename(arquivo, ".md")) + 1) || Infinity;
    const paginas = this.#arquivos("**/*.md").sort((a, b) => posicao(a) - posicao(b) || 0);
    for (const arquivo of paginas) this.#abrir(arquivo);
    this.#conferirSoltos();
    this.#conferirAtos();
    this.#conferirCategorias();
    this.#conferirLugares();

    for (const slug of ordem) this.achar(slug, "ordem.yml");
    for (const alvo of [...Object.values(this.campanha.renomeadas), ...Object.keys(this.campanha.coresPorPai)]) this.achar(alvo, "campanha.yml");
    for (const p of this.paginas.values()) {
      for (const alvo of [...p.alvos(), ...(p.dados.pai ? [p.dados.pai] : [])]) this.achar(alvo, p.slug);
      // Índices e páginas de produção citam todo mundo; não contam como "Aparece em".
      if (p.dados.tipo === "indice" || p.dados.tipo === "producao") continue;
      for (const alvo of p.alvos()) {
        // O lugar de fora já mostra os de dentro em cartões.
        if (alvo !== p.slug && !(p instanceof Lugar && p.dados.dentroDe === alvo)) this.citadaEm.set(alvo, [...(this.citadaEm.get(alvo) ?? []), p.slug]);
      }
    }
  }

  achar(slug: string, de = "?"): Cabecalho {
    const achada = this.paginas.get(slug)?.dados;
    if (!achada) throw new ErroNaWiki(`${de}: link para página que não existe: ${slug}`);
    return achada;
  }

  /** Os lugares que contêm este, do mais de fora para o mais perto. */
  foraDe(slug: string): string[] {
    const p = this.paginas.get(slug), fora = p instanceof Lugar ? p.dados.dentroDe : undefined;
    return fora ? [...this.foraDe(fora), fora] : [];
  }

  /** Os lugares que ficam direto dentro deste. */
  dentroDe(slug: string): string[] {
    return [...this.paginas.values()].filter((p) => p instanceof Lugar && p.dados.dentroDe === slug).map((p) => p.slug);
  }

  /** Prompt de um personagem, missão, lugar ou artefato. */
  prompt(slug: string): Prompt | undefined {
    const pronto = this.#prompts.get(slug);
    const arquivo = this.#arquivosDePrompt.get(slug);
    if (pronto || !arquivo) return pronto;
    const dados = this.#yml(DadosDoPrompt, arquivo);
    const prompt = dados.tipo === "retrato"
      ? new PromptDeRetrato(slug, dados, this.estilo)
      : dados.tipo === "objeto" ? new PromptDeObjeto(slug, dados, this.estilo)
      : new PromptDeCena(slug, dados, this.estilo, (s) => this.#retrato(s, slug));
    this.#prompts.set(slug, prompt);
    return prompt;
  }

  #retrato(slug: string, de: string): PromptDeRetrato {
    const p = this.prompt(slug);
    if (!(p instanceof PromptDeRetrato)) throw new ErroNaWiki(`${de}: falta ${slug}.prompt.yml, do tipo retrato`);
    return p;
  }

  #abrir(arquivo: string) {
    const slug = basename(arquivo, ".md");
    if (this.paginas.has(slug)) throw new ErroNaWiki(`${this.#nome(arquivo)}: já existe outra página com o nome ${slug}`);
    const caminho = this.#nome(arquivo);
    if (!/^[\w-]+$/.test(slug)) throw new ErroNaWiki(`${caminho}: no nome do arquivo, use só letras sem acento, números e hífen`);
    const [bruto, corpo] = separarCabecalho(lerTexto(arquivo), caminho);
    if (bruto && typeof bruto === "object" && "nacao" in bruto) throw new ErroNaWiki(`${caminho}: o campo "nacao" agora se chama "categoria"`);
    const dados = validar(Cabecalho, bruto, caminho);
    const prompt = this.prompt(slug);
    const ficha = arquivo.replace(/\.md$/, ".ficha.yml");
    if (dados.tipo === "pessoa") {
      if (prompt && !(prompt instanceof PromptDeRetrato)) throw new ErroNaWiki(`${slug}: personagem usa prompt do tipo retrato`);
      const fichaTecnica = existsSync(ficha) ? this.#yml(this.sistema.personagem, ficha) : undefined;
      this.paginas.set(slug, new Personagem(slug, caminho, dados, corpo, { fichaTecnica, prompt }));
      return;
    }
    if (dados.tipo === "artefato") {
      if (prompt && !(prompt instanceof PromptDeObjeto)) throw new ErroNaWiki(`${slug}: artefato usa prompt do tipo objeto`);
      this.paginas.set(slug, new Pagina(slug, caminho, dados, corpo, prompt));
      return;
    }
    if (prompt && !(prompt instanceof PromptDeCena)) throw new ErroNaWiki(`${slug}: ${dados.tipo} usa prompt do tipo cena`);
    if (dados.tipo === "missao") {
      const fichaTecnica = existsSync(ficha) ? this.#yml(this.sistema.missao, ficha) : undefined;
      this.paginas.set(slug, new Missao(slug, caminho, dados, corpo, { fichaTecnica, prompt }));
    } else if (dados.tipo === "lugar") {
      this.paginas.set(slug, new Lugar(slug, caminho, dados, corpo, prompt));
    } else {
      this.paginas.set(slug, new Pagina(slug, caminho, dados, corpo, prompt));
    }
  }

  /** Valida todos os prompts e recusa ficha técnica sem página. */
  #conferirSoltos() {
    for (const slug of this.#arquivosDePrompt.keys()) this.prompt(slug);
    for (const f of this.#arquivos("**/*.ficha.yml")) {
      const p = this.paginas.get(basename(f, ".ficha.yml"));
      if (!(p instanceof Personagem || p instanceof Missao)) throw new ErroNaWiki(`${this.#nome(f)}: não há personagem ou missão com esse nome`);
    }
  }

  /** `dentroDe` só aponta para outro lugar, e nenhum lugar fica dentro de si mesmo. */
  #conferirLugares() {
    for (const p of this.paginas.values()) {
      if (!(p instanceof Lugar)) continue;
      const passou = [p.slug];
      for (let fora = p.dados.dentroDe; fora; fora = (this.paginas.get(fora) as Lugar).dados.dentroDe) {
        const de = this.paginas.get(passou.at(-1)!)!.arquivo;
        if (this.achar(fora, de).tipo !== "lugar") throw new ErroNaWiki(`${de}: dentroDe precisa apontar para um lugar, e ${fora} não é um`);
        if (passou.includes(fora)) throw new ErroNaWiki(`${de}: o lugar fica dentro de si mesmo: ${[...passou, fora].join(" > ")}`);
        passou.push(fora);
      }
    }
  }

  /** Todo ato citado precisa estar em campanha.yml. */
  #conferirAtos() {
    const atos = new Set(this.campanha.atos.map((a) => a.numero));
    const citados: [de: string, atos: number[]][] = [
      ...[...this.paginas.values()].map((p): [string, number[]] => [p.arquivo, p.dados.atos]),
      ...Object.entries(this.mapa.nos).map(([id, n]): [string, number[]] => [`grafo.yml, ${id}`, [n.ato]]),
      ...this.campanha.grupos.map((g): [string, number[]] => [`campanha.yml, grupo ${g.id}`, g.ato === undefined ? [] : [g.ato]]),
    ];
    for (const [de, lista] of citados) {
      for (const ato of lista) if (!atos.has(ato)) throw new ErroNaWiki(`${de}: o ato ${ato} não está na lista de campanha.yml`);
    }
  }

  /** Toda categoria citada precisa estar em campanha.yml. */
  #conferirCategorias() {
    const { categorias, corSemCategoria, coresPorPai } = this.campanha;
    const ids = categorias.map((c) => c.id);
    for (const id of ids) if (ids.indexOf(id) !== ids.lastIndexOf(id)) throw new ErroNaWiki(`campanha.yml: categoria repetida: ${id}`);
    const { nos, missoes, personagens } = this.mapa;
    const citadas: [de: string, categorias: string[]][] = [
      ...[...this.paginas.values()].map((p): [string, string[]] => [p.arquivo, p.dados.categoria === NEUTRA ? [] : [p.dados.categoria]]),
      ...[...Object.entries(nos), ...Object.entries(missoes)].map(([id, m]): [string, string[]] => [`grafo.yml, ${id}`, m.cores]),
      ...Object.entries(personagens).map(([id, cores]): [string, string[]] => [`grafo.yml, ${id}`, cores]),
      ["campanha.yml", [...(corSemCategoria ? [corSemCategoria] : []), ...Object.values(coresPorPai)]],
    ];
    for (const [de, lista] of citadas) {
      for (const id of lista) {
        if (!ids.includes(id)) throw new ErroNaWiki(`${de}: a categoria ${id} não está na lista de campanha.yml`);
        if (!categorias.find((c) => c.id === id)!.grafo) throw new ErroNaWiki(`${de}: a categoria ${id} precisa da cor grafo em campanha.yml`);
      }
    }
  }

  #arquivos(padrao: string): string[] {
    return globSync(padrao, { cwd: join(this.raiz, "mestre") }).sort().map((f) => join(this.raiz, "mestre", f));
  }

  #yml<T extends z.ZodType>(esquema: T, arquivo: string): z.infer<T> {
    const nome = this.#nome(arquivo);
    return validar(esquema, lerYaml(lerTexto(arquivo), nome), nome);
  }

  /** O caminho a partir da pasta da campanha, como aparece nos erros e no índice. */
  #nome(arquivo: string): string { return relative(this.raiz, arquivo).replaceAll(sep, "/"); }
}
