/** Formato dos arquivos escritos à mão. Campo com nome errado é recusado. */
import { z } from "zod";
import { Situacao } from "../sistemas/comum.ts";
import { SISTEMAS, type NomeDoSistema } from "../sistemas/indice.ts";

/** Categoria de quem não tem nenhuma. */
export const NEUTRA = "neutra";
const relacao = z.union([
  z.tuple([z.string(), z.string()]),
  z.tuple([z.string(), z.string(), z.string()]),
]);

/** De 0 a 100, a partir do canto superior esquerdo. */
const porcento = z.number().min(0).max(100);
const ponto = z.strictObject({ x: porcento, y: porcento });

const comum = {
  titulo: z.string(),
  pai: z.string().optional(),
  resumo: z.string(),
  /** Id de uma categoria de campanha.yml. */
  categoria: z.string().default(NEUTRA),
  /** Números da lista `atos` de campanha.yml. */
  atos: z.array(z.number().int()).default([]),
  /** Dados curtos do cabeçalho, como idade e ofício. */
  ficha: z.record(z.string(), z.union([z.string(), z.number()])).default({}),
  /** [como se liga, slug, complemento opcional] */
  relacoes: z.array(relacao).default([]),
  retrato: z.string().optional(),
  legenda: z.string().optional(),
  cena: z.string().optional(),
  /** Quem aparece no topo da página. Cada um precisa ter retrato. */
  elenco: z.array(z.string()).default([]),
};

/** Topo de cada página .md */
export const Cabecalho = z.discriminatedUnion("tipo", [
  z.strictObject({ tipo: z.literal("pessoa"), ...comum }),
  z.strictObject({
    tipo: z.literal("missao"), ...comum,
    abre: z.array(z.string()).default([]),
  }),
  z.strictObject({
    tipo: z.literal("lugar"), ...comum,
    /** Página do lugar em que este fica. É a geografia; `pai` continua sendo o índice do menu. */
    dentroDe: z.string().optional(),
    /**
     * Onde fica no mapa, em porcentagem da imagem: no mapa do lugar de `dentroDe` ou, sem ele, no da campanha.
     * Pode revelar um lugar secreto: nunca vai para o guia dos jogadores.
     */
    posicao: ponto.optional(),
  }),
  z.strictObject({ tipo: z.literal("sociedade"), ...comum }),
  z.strictObject({ tipo: z.literal("artefato"), ...comum }),
  z.strictObject({ tipo: z.literal("indice"), ...comum }),
  z.strictObject({ tipo: z.literal("producao"), ...comum }),
]);
export type Cabecalho = z.infer<typeof Cabecalho>;

const slug = z.string().regex(/^[\w-]+$/);
const Cor = z.string().regex(/^#[0-9a-f]{3,8}$/i, "a cor precisa ser como #1c5a3a");
export const Efeito = z.enum(["folhas", "brasas", "bolhas", "vento"]);
/** Desenho repetido no fundo. Cada nome é uma variável --t-nome de estilo.css. */
const Textura = z.enum(["meandros", "chamas", "ondas", "rajadas"]);
/** O campo, a parte clara e a escura. */
const CoresDaPagina = z.strictObject({ campo: Cor, campo2: Cor, fundo: Cor });
/** O grupo a que uma página pertence, como nação, facção ou reino. Dá as cores da página e as do grafo. */
export const Categoria = z.strictObject({
  id: z.string().regex(/^[a-z][a-z0-9-]*$/),
  nome: z.string(),
  /** Sem elas, valem as da campanha. */
  cores: CoresDaPagina.optional(),
  textura: Textura.optional(),
  /** Partículas do cabeçalho, desenhadas em navegador.ts. */
  efeito: Efeito.optional(),
  /** Cor no grafo e nos filtros dele. Sem ela, a categoria só dá cor às seções e aos cartões com o nome dela. */
  grafo: Cor.optional(),
  /** Onde os personagens dela se juntam no grafo, em porcentagem. Sem ele, a posição é calculada. */
  canto: ponto.optional(),
});
export type Categoria = z.infer<typeof Categoria>;

const Porta = z.number().int().min(1024).max(65535);

/** mestre/producao/campanha.yml: o que muda de uma campanha para outra. */
export const Campanha = z.strictObject({
  nome: z.string(),
  /** Nome sob o qual o navegador guarda o menu e as marcas das fichas. Sem ele, sai do nome da campanha; trocar perde as marcas. */
  chave: z.string().regex(/^[\w-]+$/).optional(),
  /** Onde `npm run mestre` e `npm run jogador` abrem. Porta ocupada: vale a próxima livre. */
  portas: z.strictObject({ mestre: Porta, jogador: Porta }).default({ mestre: 8000, jogador: 8010 }),
  /** Sistema de RPG, que define os campos das fichas. */
  sistema: z.enum(Object.keys(SISTEMAS) as NomeDoSistema[]),
  /** Frase da abertura, embaixo do nome. */
  abertura: z.string(),
  /** Partículas do fundo da abertura. Sem ele, o fundo fica parado. */
  efeitoDaAbertura: Efeito.optional(),
  /** Cores e textura da abertura, do grafo e das páginas sem categoria, na wiki e no guia. Sem elas, valem as de estilo.css. */
  cores: CoresDaPagina.optional(),
  textura: Textura.optional(),
  /** Descrição de cada site para a busca do Claude. */
  busca: z.strictObject({ wiki: z.string(), guia: z.string() }),
  atos: z.array(z.strictObject({ numero: z.number().int(), nome: z.string() })),
  categorias: z.array(Categoria).default([]),
  /** Categoria que dá a cor, no grafo, das páginas sem nenhuma. */
  corSemCategoria: z.string().optional(),
  /** Página pai: categoria que se soma à das páginas dela, no grafo. */
  coresPorPai: z.record(z.string(), z.string()).default({}),
  /** Seções do menu e da abertura. A página entra na primeira em que combina com todos os critérios. */
  grupos: z.array(z.strictObject({
    id: slug,
    titulo: z.string(),
    tipo: z.enum(Cabecalho.options.map((o) => o.shape.tipo.value)).optional(),
    pai: z.string().optional(),
    ato: z.number().int().optional(),
    /** Ordem alfabética no menu, em vez da ordem da wiki. */
    alfabetica: z.boolean().default(false),
  })).min(1),
  /** Onde o mapa das missões começa. */
  missaoInicial: z.string().optional(),
  /** Endereço antigo: página atual. */
  renomeadas: z.record(slug, slug).default({}),
});
export type Campanha = z.infer<typeof Campanha>;

/** slug.prompt.yml */
export const DadosDoPrompt = z.discriminatedUnion("tipo", [
  z.strictObject({
    tipo: z.literal("retrato"),
    situacao: Situacao,
    /** Nome com que o personagem foi salvo no GPT. */
    nomeNoGpt: z.string(),
    /** Aparência em uma frase, em inglês, para cenas com vários personagens. */
    aparencia: z.string(),
    /** Usa a seção SPIRITS do estilo. */
    espirito: z.boolean().default(false),
    texto: z.string(),
  }),
  z.strictObject({
    tipo: z.literal("cena"),
    situacao: Situacao,
    /** Quem aparece e o que faz. */
    personagens: z.array(z.strictObject({ slug: z.string(), acao: z.string() })).default([]),
    texto: z.string(),
    enquadramento: z.string(),
  }),
  z.strictObject({
    tipo: z.literal("objeto"),
    situacao: Situacao,
    /** Nome com que o artefato foi salvo no GPT. */
    nomeNoGpt: z.string(),
    texto: z.string(),
  }),
]);
export type DadosDoPrompt = z.infer<typeof DadosDoPrompt>;

/** mestre/producao/estilo.yml: as regras de arte. Nada disto está no código. */
export const Estilo = z.strictObject({
  arte: z.string(), cor: z.string(), maos: z.string(), personagem: z.string(), espirito: z.string(), artefato: z.string(), enquadramento: z.string(),
  /** Abrem o prompt de cena e o de artefato; o enquadramento do artefato fecha o dele. */
  cena: z.string(), objeto: z.string(), enquadramentoDoObjeto: z.string(),
});
const Borda = z.enum(["obrigatoria", "opcional", "gatilho"]);
export type Borda = z.infer<typeof Borda>;
/** Até duas categorias, lado a lado. */
const Cores = z.array(z.string()).max(2);
const ligacoes = {
  cores: Cores, borda: Borda.default("opcional"),
  abre: z.array(z.string()).default([]), ajuda: z.array(z.string()).default([]),
};
/** mestre/producao/grafo.yml: cores e bordas das missões, as que não têm página e as ligações entre elas. */
export const MapaDeMissoes = z.strictObject({
  nos: z.record(z.string(), z.strictObject({
    titulo: z.string(), pagina: z.string(), resumo: z.string(), ato: z.number().int(), ...ligacoes,
  })),
  missoes: z.record(z.string(), z.strictObject(ligacoes)),
  personagens: z.record(z.string(), Cores),
});
export type MapaDeMissoes = z.infer<typeof MapaDeMissoes>;

export type Estilo = z.infer<typeof Estilo>;
