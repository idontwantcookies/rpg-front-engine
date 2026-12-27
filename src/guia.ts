/**
 * Gera o guia dos jogadores em dist/jogadores. O conteúdo vem só da pasta `jogadores/`.
 * Antes de gravar, `conferirSegredos` compara o HTML pronto com a lista de segredos e recusa o que vazar.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { marked, type Token, type Tokens } from "marked";
import { z } from "zod";
import { arquivo, escapar, fichasDeTexto } from "./componentes.ts";
import { folhaDeEstilo } from "./categorias.ts";
import { prepararImagens } from "./imagens.ts";
import { NEUTRA, type Categoria } from "./modelo/esquemas.ts";
import { ErroNaWiki, lerTexto, lerYaml, separarCabecalho, validar, type Wiki } from "./modelo/wiki.ts";

const Topo = z.strictObject({ titulo: z.string(), resumo: z.string(), capa: z.string() });
const Liberados = z.strictObject({ retratos: z.array(z.string()) });
const Segredos = z.strictObject({ permitidos: z.array(z.string()), termos: z.array(z.string()) });

/** Um .yml da campanha, conferido. */
function ler<T extends z.ZodType>(w: Wiki, esquema: T, caminho: string): z.infer<T> {
  return validar(esquema, lerYaml(lerTexto(join(w.raiz, caminho)), caminho), caminho);
}
const liberados = (w: Wiki) => ler(w, Liberados, "jogadores/liberados.yml").retratos;

const simples = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ");

/** Tudo que o guia não pode dizer: os termos da lista e o nome das páginas de pessoa, missão e artefato. */
export function segredos(w: Wiki): string[] {
  const lista = ler(w, Segredos, "mestre/producao/segredos.yml");
  const paginas = [...w.paginas.values()].filter((p) =>
    ["pessoa", "missao", "artefato"].includes(p.dados.tipo) && !lista.permitidos.includes(p.slug));
  return [...new Set([...lista.termos, ...paginas.flatMap((p) => [p.dados.titulo, p.slug.replaceAll("-", " ")])].map((t) => simples(t).trim()))];
}

/** Recusa o guia se ele citar um segredo, apontar para a wiki do mestre ou usar imagem não liberada. */
export function conferirSegredos(html: string, proibidos: string[], liberados: string[]): void {
  const semEstilo = html.replace(/<style>[\s\S]*?<\/style>/g, " ");
  const texto = ` ${simples(semEstilo)}`;
  const vazou = proibidos.filter((t) => texto.includes(` ${t}`));
  // Uma tag no meio da palavra não pode esconder o termo.
  const semTags = ` ${simples(semEstilo.replace(/<[^>]+>/g, ""))}`;
  vazou.push(...proibidos.filter((t) => !vazou.includes(t) && semTags.includes(` ${t}`)));
  if (vazou.length) throw new ErroNaWiki(`O guia dos jogadores cita segredos: ${vazou.join(", ")}`);
  if (html.includes("[[") || /mestre\/|claude\.ai/.test(semEstilo)) throw new ErroNaWiki("O guia dos jogadores aponta para a wiki do mestre");
  for (const [, nome] of html.matchAll(/retratos\/([\w/-]+\.\w+)/g)) {
    if (!liberados.map(arquivo).includes(nome!)) throw new ErroNaWiki(`O guia dos jogadores usa uma imagem não liberada: ${nome}`);
  }
}

/** Cada linha da tabela vira um cartão: nome, quem são e o que o personagem traz. */
function cartoes(t: Tokens.Table): string {
  const celula = (c: Tokens.TableCell) => marked.parser([{ type: "text", raw: c.text, text: c.text, tokens: c.tokens }] as Token[]).replace(/<\/?p>/g, "").trim();
  return fichasDeTexto(t.rows.map(([nome, quem, traz]) => ({
    nome: celula(nome!).replace(" (exclusivo)", ""),
    selo: nome!.text.endsWith("(exclusivo)") ? "Exclusivo" : undefined,
    partes: [{ html: celula(quem!) }, { titulo: celula(t.header[2]!), html: celula(traz!) }],
  })));
}

export function htmlDoGuia(w: Wiki, texto = lerTexto(join(w.raiz, "jogadores/guia.md"))): string {
  const [topo, corpo] = separarCabecalho(texto, "jogadores/guia.md");
  const { nome, busca, categorias } = w.campanha;
  /** Só as cores das seções entram no guia: o nome de uma categoria pode ser segredo. */
  const usadas = new Set<Categoria>();
  const { titulo, resumo, capa } = validar(Topo, topo, "jogadores/guia.md");
  let dentro = "", aberta = false;
  const fechar = () => { if (aberta) dentro += "</section>"; aberta = false; };
  for (const t of marked.lexer(corpo)) {
    if (t.type === "heading" && (t as Tokens.Heading).depth <= 3) fechar();
    if (t.type === "heading" && (t as Tokens.Heading).depth === 3) {
      const categoria = categorias.find((c) => c.nome === (t as Tokens.Heading).text);
      if (categoria) usadas.add(categoria);
      dentro += `<section class="${categoria?.id ?? NEUTRA}">`;
      aberta = true;
    }
    dentro += t.type === "table" ? cartoes(t as Tokens.Table) : marked.parser([t]);
  }
  fechar();
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>${escapar(nome)}: guia dos jogadores</title>
<meta name="claude:search" content="${escapar(busca.guia)}">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Alegreya+Sans:ital,wght@0,400;0,500;0,700;0,800;1,400&family=Federo&display=swap">
<style>
${folhaDeEstilo(w.campanha, [...usadas])}
</style>
</head>
<body class="guia">
<main>
<header class="abertura" style="--capa:url(retratos/${arquivo(capa)})"><div class="placa"><p class="pai">${escapar(nome)}</p><h1>${titulo}</h1><p class="resumo">${resumo}</p></div></header><div class="faixa"></div>
<div class="corpo">${dentro}</div>
</main>
</body>
</html>
`;
}

/** Reduz as imagens liberadas que faltam e gera o guia. */
export async function prepararGuia(w: Wiki, fonte?: string): Promise<string> {
  await prepararImagens(w.raiz, liberados(w), fonte);
  return gerarGuia(w);
}

export function gerarGuia(w: Wiki): string {
  const html = htmlDoGuia(w);
  const retratos = liberados(w), proibidos = segredos(w);
  conferirSegredos(html, proibidos, retratos);
  // Tudo é conferido antes de apagar a versão anterior.
  for (const nome of retratos) {
    const de = join(w.raiz, "retratos", arquivo(nome));
    if (!existsSync(de)) throw new ErroNaWiki(`Imagem liberada que não existe: ${nome}`);
    // Desenho é texto, e também pode citar um segredo.
    if (nome.endsWith(".svg")) conferirSegredos(readFileSync(de, "utf8"), proibidos, retratos);
  }
  const saida = join(w.raiz, "dist/jogadores");
  rmSync(saida, { recursive: true, force: true });
  for (const nome of retratos) {
    const de = join(w.raiz, "retratos", arquivo(nome)), para = join(saida, "retratos", arquivo(nome));
    mkdirSync(dirname(para), { recursive: true });
    cpSync(de, para);
  }
  mkdirSync(saida, { recursive: true });
  writeFileSync(join(saida, "index.html"), html);
  return html;
}
