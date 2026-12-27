/** Os servidores de `npm run mestre` e `npm run jogador`, sobre uma cópia da campanha fictícia. */
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer, request } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { RAIZ } from "../modelo/wiki.ts";
import { type Modo, servir } from "../servir.ts";

const raiz = mkdtempSync(join(tmpdir(), "servir-"));
for (const pasta of ["mestre", "jogadores", "retratos"]) cpSync(join(RAIZ, "exemplo", pasta), join(raiz, pasta), { recursive: true });
const parar: (() => Promise<void>)[] = [];
after(async () => { for (const p of parar) await p(); rmSync(raiz, { recursive: true, force: true }); });

const avisos: Record<Modo, string[]> = { mestre: [], jogador: [] };
// Um programa qualquer já usa a primeira porta do mestre.
const intruso = createServer((_, r) => r.end("outro programa"));
await new Promise<void>((pronto) => intruso.listen(0, "127.0.0.1", pronto));
const ocupada = (intruso.address() as AddressInfo).port;
parar.push(() => new Promise((pronto) => { intruso.close(() => pronto()); intruso.closeAllConnections(); }));
const CAMPANHA = join(raiz, "mestre/producao/campanha.yml"), GUIA = join(raiz, "jogadores/guia.md"), PAGINA = join(raiz, "mestre/pessoas/zulmira-sal.md");
writeFileSync(CAMPANHA, `${readFileSync(CAMPANHA, "utf8")}portas: { mestre: ${ocupada}, jogador: ${ocupada} }\n`);

const abrir = async (modo: Modo) => { const s = await servir(raiz, modo, (t) => avisos[modo].push(t)); parar.push(s.parar); return s; };
const mestre = await abrir("mestre"), jogador = await abrir("jogador");

/** Pedido cru: o `fetch` arrumaria os ".." antes de mandar. */
const pedir = (porta: number, path: string, { method = "GET", host = `localhost:${porta}` } = {}) =>
  new Promise<{ codigo: number; tipo?: string; cache?: string; corpo: string }>((pronto, falha) => {
    request({ host: "127.0.0.1", port: porta, path, method, headers: { host } }, (r) => {
      let corpo = "";
      r.setEncoding("utf8").on("data", (d) => { corpo += d; }).on("end", () => pronto({ codigo: r.statusCode!, tipo: r.headers["content-type"], cache: r.headers["cache-control"], corpo }));
    }).on("error", falha).end();
  });
async function ate(condicao: () => boolean | Promise<boolean>, oque: string) {
  for (let i = 0; i < 100; i++) { if (await condicao()) return; await new Promise((p) => setTimeout(p, 100)); }
  assert.fail(`não aconteceu: ${oque}`);
}
const trocar = (arquivo: string, de: string, para: string) => writeFileSync(arquivo, readFileSync(arquivo, "utf8").replace(de, para));

test("cada comando entrega a sua pasta, com o tipo certo, e pula a porta ocupada", async () => {
  assert(mestre.porta !== ocupada && jogador.porta !== ocupada && mestre.porta !== jogador.porta);
  assert(avisos.mestre.some((t) => t.includes(`A porta ${ocupada} já está em uso`)));
  for (const [caminho, tipo] of [["/", "text/html"], ["/vidrana.html?x=1", "text/html"], ["/estilo.css", "text/css"], ["/navegador.js", "text/javascript"],
    ["/previas.json", "application/json"], ["/retratos/zumbido.webp", "image/webp"], ["/retratos/cenas/vidrana.webp", "image/webp"]] as const) {
    const r = await pedir(mestre.porta, caminho);
    assert.equal(r.codigo, 200, caminho);
    assert(r.tipo!.startsWith(tipo), `${caminho}: ${r.tipo}`);
    assert.equal(r.cache, "no-cache");
  }
  assert.match((await pedir(jogador.porta, "/")).corpo, /Quem chega à ilha/);
  assert.equal((await pedir(mestre.porta, "/", { method: "HEAD" })).corpo, "");
  assert.equal((await pedir(mestre.porta, "/", { method: "POST" })).codigo, 405);
  assert.equal((await pedir(mestre.porta, "/", { host: "site-de-fora.com" })).codigo, 403);
});

test("nada fora da pasta servida sai, e o do jogador não entrega nada do mestre", async () => {
  const absoluto = CAMPANHA.replaceAll("\\", "/");
  for (const caminho of ["/../mestre/index.html", "/../../mestre/indice.md", "/%2e%2e/mestre/index.html", "/..%2fmestre/index.html", "/..%5cmestre%5cindex.html", "/..\\mestre\\index.html",
    "/%252e%252e/mestre/index.html", "//mestre/index.html", `/${absoluto}`, `/${encodeURIComponent(absoluto)}`, "/index.html%00.css", "/teo-lamparim.html", "/previas.json", "/textos.json", "/grafo.html",
    "/retratos/teo-lamparim.webp", "/%E0%A4%A", "/__proto__", "/constructor", "/retratos", "/retratos/"]) {
    const r = await pedir(jogador.porta, caminho);
    assert([400, 404].includes(r.codigo), `${caminho}: ${r.codigo}`);
    assert(!/dormi|Zumbido|sistema:/.test(r.corpo), caminho);
  }
});

test("atalho posto na pasta servida não leva para fora", async (t) => {
  try { symlinkSync(join(raiz, "mestre"), join(raiz, "dist/jogadores/atalho"), "junction"); } catch { return t.skip("sem permissão para criar atalho"); }
  assert.equal((await pedir(jogador.porta, "/atalho/indice.md")).codigo, 404);
});

test("salvar refaz a página; erro ou segredo no guia mantém a última versão boa", async () => {
  const pagina = async () => (await pedir(mestre.porta, "/zulmira-sal.html")).corpo, guia = async () => (await pedir(jogador.porta, "/")).corpo;
  trocar(PAGINA, "coleciona dívidas", "coleciona conchas");
  await ate(async () => (await pagina()).includes("coleciona conchas"), "página nova");
  await ate(() => avisos.jogador.some((t) => t.includes("Atualizado")), "guia refeito");

  trocar(PAGINA, "tipo: pessoa", "tipo: gente");
  await ate(() => avisos.mestre.some((t) => /ERRO: mestre\/pessoas\/zulmira-sal\.md[\s\S]*versão anterior continua no ar/.test(t)), "aviso de erro");
  assert((await pagina()).includes("coleciona conchas"));
  trocar(PAGINA, "tipo: gente", "tipo: pessoa");

  trocar(GUIA, "no cais.", "no cais. Zumbido também.");
  await ate(() => avisos.jogador.some((t) => /ERRO: O guia dos jogadores cita segredos: zumbido/.test(t)), "aviso de segredo");
  assert(!(await guia()).includes("Zumbido"));
  assert(!readFileSync(join(raiz, "dist/jogadores/index.html"), "utf8").includes("Zumbido"));
  await assert.rejects(servir(raiz, "jogador", () => {}), /cita segredos: zumbido/);
  trocar(GUIA, "Zumbido também.", "Sejam bem-vindos.");
  await ate(async () => (await guia()).includes("Sejam bem-vindos."), "guia corrigido");

  // Sem nada salvo, ninguém gera de novo.
  await new Promise((p) => setTimeout(p, 1500));
  const quando = () => statSync(join(raiz, "dist/mestre/index.html")).mtimeMs, antes = quando(), n = avisos.mestre.length;
  await new Promise((p) => setTimeout(p, 1500));
  assert.equal(quando(), antes);
  assert.equal(avisos.mestre.length, n);
});
