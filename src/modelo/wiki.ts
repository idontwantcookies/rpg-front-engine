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

export class ErroNaWiki extends Error {}

function validar<T extends z.ZodType>(esquema: T, dados: unknown, arquivo: string): z.infer<T> {
  const r = esquema.safeParse(dados);
  if (!r.success) throw new ErroNaWiki(`${arquivo}:\n${z.prettifyError(r.error)}`);
  return r.data;
}

export function separarCabecalho(texto: string, arquivo: string): [unknown, string] {
  const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(texto);
  if (!m) throw new ErroNaWiki(`${arquivo}: falta a ficha no topo`);
  return [parse(m[1]!), m[2]!.trim()];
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
    const posicao = (arquivo: string) => (ordem.indexOf(basename(arquivo, ".md")) + 1) || Infinity;
    const paginas = this.#arquivos("**/*.md").sort((a, b) => posicao(a) - posicao(b) || 0);
    for (const arquivo of paginas) this.#abrir(arquivo);
    this.#conferirSoltos();
    this.#conferirAtos();
    this.#conferirCategorias();

    for (const slug of ordem) this.achar(slug, "ordem.yml");
    for (const alvo of [...Object.values(this.campanha.renomeadas), ...Object.keys(this.campanha.coresPorPai)]) this.achar(alvo, "campanha.yml");
    for (const p of this.paginas.values()) {
      for (const alvo of [...p.alvos(), ...(p.dados.pai ? [p.dados.pai] : [])]) this.achar(alvo, p.slug);
      // Índices e páginas de produção citam todo mundo; não contam como "Aparece em".
      if (p.dados.tipo === "indice" || p.dados.tipo === "producao") continue;
      for (const alvo of p.alvos()) {
        if (alvo !== p.slug) this.citadaEm.set(alvo, [...(this.citadaEm.get(alvo) ?? []), p.slug]);
      }
    }
  }

  achar(slug: string, de = "?"): Cabecalho {
    const achada = this.paginas.get(slug)?.dados;
    if (!achada) throw new ErroNaWiki(`${de}: link para página que não existe: ${slug}`);
    return achada;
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
    if (this.paginas.has(slug)) throw new ErroNaWiki(`slug repetido: ${slug}`);
    const [bruto, corpo] = separarCabecalho(readFileSync(arquivo, "utf8"), arquivo);
    if (bruto && typeof bruto === "object" && "nacao" in bruto) throw new ErroNaWiki(`${arquivo}: o campo "nacao" agora se chama "categoria"`);
    const dados = validar(Cabecalho, bruto, arquivo);
    const caminho = relative(this.raiz, arquivo).replaceAll(sep, "/");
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
      if (!(p instanceof Personagem || p instanceof Missao)) throw new ErroNaWiki(`${f}: não há personagem ou missão com esse nome`);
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
      for (const id of lista) if (!ids.includes(id)) throw new ErroNaWiki(`${de}: a categoria ${id} não está na lista de campanha.yml`);
    }
  }

  #arquivos(padrao: string): string[] {
    return globSync(padrao, { cwd: join(this.raiz, "mestre") }).sort().map((f) => join(this.raiz, "mestre", f));
  }

  #yml<T extends z.ZodType>(esquema: T, arquivo: string): z.infer<T> {
    return validar(esquema, parse(readFileSync(arquivo, "utf8")), arquivo);
  }
}
