/**
 * D&D 5e, regras de 2014. As tabelas são as do SRD 5.1.
 * Quase tudo é opcional: a mesma ficha serve a um monstro completo e a um NPC de três linhas.
 */
import { z } from "zod";
import { escapar } from "../componentes.ts";
import { comum, configuracaoComum, mesa, sistema } from "./comum.ts";

const textos = z.array(z.string()).default([]);
const blocos = z.array(z.strictObject({ nome: z.string(), texto: z.string() })).default([]);
/** Nome e bônus total: { Destreza: 9 }. */
const bonus = z.record(z.string(), z.number().int()).default({});
const valor = z.number().int().min(1).max(30);

const ATRIBUTOS = { forca: "FOR", destreza: "DES", constituicao: "CON", inteligencia: "INT", sabedoria: "SAB", carisma: "CAR" } as const;
const CONDICOES = ["Agarrado", "Amedrontado", "Atordoado", "Caído", "Cego", "Enfeitiçado", "Envenenado", "Exaustão",
  "Impedido", "Incapacitado", "Inconsciente", "Invisível", "Paralisado", "Petrificado", "Surdo"];
/** XP por nível de desafio, de 1 a 30. */
const XP = [200, 450, 700, 1100, 1800, 2300, 2900, 3900, 5000, 5900, 7200, 8400, 10000, 11500, 13000, 15000, 18000, 20000,
  22000, 25000, 33000, 41000, 50000, 62000, 75000, 90000, 105000, 120000, 135000, 155000];
const XP_BAIXO = { "0": "0 ou 10", "1/8": "25", "1/4": "50", "1/2": "100" };

const NivelDeDesafio = z.union([z.number().int().min(0).max(30), z.enum(["1/8", "1/4", "1/2"])]);
type NivelDeDesafio = z.infer<typeof NivelDeDesafio>;

export const comSinal = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);
export const modificador = (n: number) => Math.floor((n - 10) / 2);
export const xp = (nd: NivelDeDesafio) =>
  XP_BAIXO[String(nd) as keyof typeof XP_BAIXO] ?? String(XP[Number(nd) - 1]).replace(/\B(?=(\d{3})+$)/g, ".");
export const proficiencia = (nd: NivelDeDesafio) => (typeof nd === "string" || nd < 5 ? 2 : 2 + Math.floor((nd - 1) / 4));

const lista = (itens: string[]) => escapar(itens.join(", "));
const comBonus = (b: Record<string, number>) => lista(Object.entries(b).map(([nome, n]) => `${nome} ${comSinal(n)}`));
const paragrafos = (itens: string[]) => itens.length ? `<div class="bloco">${itens.map((i) => `<p>${i}</p>`).join("")}</div>` : "";
const nomeados = (itens: { nome: string; texto: string }[]) => paragrafos(itens.map((i) => `<b>${escapar(i.nome)}.</b> ${escapar(i.texto)}`));

/** Uma caixa por ponto até 20; daí em diante, cada caixa vale mais, para caber na folha. */
export function caixasDeVida(pv: number): { quantas: number; vale: number } {
  const vale = [1, 5, 10, 20, 50].find((v) => pv / v <= 20) ?? 100;
  return { quantas: Math.ceil(pv / vale), vale };
}

export default sistema({
  personagem: z.strictObject({
    ...comum,
    tamanho: z.enum(["miúdo", "pequeno", "médio", "grande", "enorme", "imenso"]).optional(),
    /** Humanoide (humano), morto-vivo... */
    tipo: z.string().optional(),
    tendencia: z.string().optional(),
    ca: z.strictObject({ valor: z.number().int().positive(), armadura: z.string().optional() }).optional(),
    pv: z.strictObject({ valor: z.number().int().positive(), dados: z.string().optional() }).optional(),
    deslocamento: z.string().optional(),
    atributos: z.strictObject({ forca: valor, destreza: valor, constituicao: valor, inteligencia: valor, sabedoria: valor, carisma: valor }).optional(),
    salvaguardas: bonus,
    pericias: bonus,
    vulnerabilidades: textos,
    resistencias: textos,
    imunidades: textos,
    imunidadesACondicoes: textos,
    sentidos: textos,
    idiomas: textos,
    nd: NivelDeDesafio.optional(),
    caracteristicas: blocos,
    magias: z.strictObject({
      atributo: z.string().optional(),
      cd: z.number().int().optional(),
      ataque: z.number().int().optional(),
      /** Círculo ou frequência, e as magias: { "Truques": [Luz], "1º círculo (4 espaços)": [Escudo] }. */
      lista: z.record(z.string(), z.array(z.string())),
    }).optional(),
    acoes: blocos,
    reacoes: blocos,
    acoesLendarias: blocos,
    acoesDeCovil: blocos,
    mesa,
  }),
  missao: z.strictObject({
    ...comum,
    objetivo: z.string(),
    nivelRecomendado: z.union([z.string(), z.number().int()]).optional(),
    encontros: z.array(z.strictObject({ quem: z.string(), quantos: z.union([z.string(), z.number().int()]).default(1), nota: z.string().optional() })).default([]),
    testes: z.array(z.strictObject({ quando: z.string(), cd: z.number().int().positive(), pericia: z.string() })).default([]),
    recompensa: z.string().optional(),
    /** O que muda no mundo depois da missão. */
    depois: z.string().optional(),
  }),
  configuracao: z.strictObject(configuracaoComum),
  linhasDePersonagem(f, _, marcas) {
    const { pv, ca, magias } = f;
    const vida = pv && caixasDeVida(pv.valor);
    return [
      ["Criatura", lista([f.tipo, f.tamanho, f.tendencia].filter((t) => t !== undefined))],
      ["Nível de desafio", f.nd === undefined ? undefined : `<b>${f.nd}</b> (${xp(f.nd)} XP)`],
      ["Bônus de proficiência", f.nd === undefined ? undefined : comSinal(proficiencia(f.nd))],
      ["Classe de armadura", ca && `<b>${ca.valor}</b>${ca.armadura ? ` (${escapar(ca.armadura)})` : ""}`],
      ["Deslocamento", f.deslocamento && escapar(f.deslocamento)],
      ["Pontos de vida", pv && `<div class="bloco"><b>${pv.valor}</b>${pv.dados ? ` (${escapar(pv.dados)})` : ""}${vida!.vale > 1 ? `, ${vida!.vale} por caixa` : ""}${marcas.caixas("PV", vida!.quantas)}</div>`],
      ["Atributos", f.atributos && `<div class="bloco atributos">${Object.entries(ATRIBUTOS).map(([chave, nome]) => {
        const n = f.atributos![chave as keyof typeof ATRIBUTOS];
        return `<span><small>${nome}</small><b>${comSinal(modificador(n))}</b>${n}</span>`;
      }).join("")}</div>`],
      ["Salvaguardas", comBonus(f.salvaguardas)],
      ["Perícias", comBonus(f.pericias)],
      ["Vulnerabilidades", lista(f.vulnerabilidades)],
      ["Resistências", lista(f.resistencias)],
      ["Imunidades", lista(f.imunidades)],
      ["Imunidades a condições", lista(f.imunidadesACondicoes)],
      ["Sentidos", lista(f.sentidos)],
      ["Idiomas", lista(f.idiomas)],
      ["Características", nomeados(f.caracteristicas)],
      ["Magias", magias && paragrafos([
        [magias.atributo && escapar(magias.atributo), magias.cd && `CD ${magias.cd}`, magias.ataque !== undefined && `ataque ${comSinal(magias.ataque)}`].filter(Boolean).join(", "),
        ...Object.entries(magias.lista).map(([circulo, nomes]) => `<b>${escapar(circulo)}:</b> ${lista(nomes)}`),
      ].filter(Boolean))],
      ["Ações", nomeados(f.acoes)],
      ["Reações", nomeados(f.reacoes)],
      ["Ações lendárias", nomeados(f.acoesLendarias)],
      ["Ações de covil", nomeados(f.acoesDeCovil)],
      // Sem pontos de vida a ficha é de um NPC que não luta: as condições só ocupariam espaço.
      ["Condições", pv && `<div class="bloco">${marcas.opcoes(CONDICOES.filter((c) => !f.imunidadesACondicoes.some((i) => i.toLowerCase() === c.toLowerCase())))}</div>`],
    ];
  },
  linhasDeMissao: (f) => [
    ["Objetivo", escapar(f.objetivo)],
    ["Nível recomendado", f.nivelRecomendado === undefined ? undefined : escapar(f.nivelRecomendado)],
    ["Recompensa", f.recompensa && escapar(f.recompensa)],
    ["Encontros", paragrafos(f.encontros.map((e) => `<b>${escapar(e.quantos)} × ${escapar(e.quem)}</b>${e.nota ? `: ${escapar(e.nota)}` : ""}`))],
    ["Testes", paragrafos(f.testes.map((t) => `${escapar(t.quando)}: <b>${escapar(t.pericia)}, CD ${t.cd}</b>`))],
    ["O que muda depois", f.depois && escapar(f.depois)],
  ],
  estilo: `
.tecnica dl>div:has(>dd>.bloco){grid-column:1/-1}
.bloco p{margin:0 0 8px}
.bloco .marcas{margin-top:6px}
.atributos{display:grid;grid-template-columns:repeat(auto-fit,minmax(74px,1fr));gap:10px}
.atributos span{display:grid;justify-items:center;padding:8px 4px;border:1px solid var(--ouro)}
.atributos small{font-size:15px;color:var(--fraca)}
.atributos b{font:400 27px/1.1 var(--titulo)}
`,
});
