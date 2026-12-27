/**
 * Gera o guia dos jogadores em dist/jogadores. O conteúdo vem só da pasta `jogadores/`.
 * Antes de gravar, `conferirSegredos` compara o HTML pronto com a lista de segredos e recusa o que vazar.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { marked, type Token, type Tokens } from "marked";
import { parse } from "yaml";
import { z } from "zod";
import { arquivo, escapar, fichasDeTexto } from "./componentes.ts";
import { folhaDeEstilo } from "./categorias.ts";
import { NEUTRA, type Categoria } from "./modelo/esquemas.ts";
import { ErroNaWiki, type Wiki } from "./modelo/wiki.ts";

const Topo = z.strictObject({ titulo: z.string(), resumo: z.string(), capa: z.string() });
const Liberados = z.strictObject({ retratos: z.array(z.string()) });
const Segredos = z.strictObject({ permitidos: z.array(z.string()), termos: z.array(z.string()) });

const simples = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ");

/** Tudo que o guia não pode dizer: os termos da lista e o nome das páginas de pessoa, missão e artefato. */
export function segredos(w: Wiki): string[] {
  const lista = Segredos.parse(parse(readFileSync(join(w.raiz, "mestre/producao/segredos.yml"), "utf8")));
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

export function htmlDoGuia(w: Wiki, texto = readFileSync(join(w.raiz, "jogadores/guia.md"), "utf8")): string {
  const [, topo, corpo] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(texto) ?? [];
  const { nome, busca, categorias } = w.campanha;
  /** Só as cores das seções entram no guia: o nome de uma categoria pode ser segredo. */
  const usadas = new Set<Categoria>();
  const { titulo, resumo, capa } = Topo.parse(parse(topo ?? ""));
  let dentro = "", aberta = false;
  const fechar = () => { if (aberta) dentro += "</section>"; aberta = false; };
  for (const t of marked.lexer(corpo!)) {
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

export function gerarGuia(w: Wiki): string {
  const html = htmlDoGuia(w);
  const { retratos } = Liberados.parse(parse(readFileSync(join(w.raiz, "jogadores/liberados.yml"), "utf8")));
  conferirSegredos(html, segredos(w), retratos);
  const saida = join(w.raiz, "dist/jogadores");
  rmSync(saida, { recursive: true, force: true });
  for (const nome of retratos) {
    const de = join(w.raiz, "retratos", arquivo(nome)), para = join(saida, "retratos", arquivo(nome));
    if (!existsSync(de)) throw new ErroNaWiki(`Imagem liberada que não existe: ${nome}`);
    // Desenho é texto, e também pode citar um segredo.
    if (nome.endsWith(".svg")) conferirSegredos(readFileSync(de, "utf8"), segredos(w), retratos);
    mkdirSync(dirname(para), { recursive: true });
    cpSync(de, para);
  }
  mkdirSync(saida, { recursive: true });
  writeFileSync(join(saida, "index.html"), html);
  return html;
}
