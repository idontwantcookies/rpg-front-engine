/**
 * Gera a wiki, mostra no navegador e gera de novo a cada arquivo salvo.
 *   npm run mestre  [-- --campanha exemplo]   a wiki inteira, com segredos
 *   npm run jogador [-- --campanha exemplo]   só o guia dos jogadores
 * O servidor entrega o que está na memória, copiado da última geração que deu certo. Por isso uma geração
 * com erro não derruba nada, e nenhum endereço alcança um arquivo do disco.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { connect } from "node:net";
import { extname, join, relative, resolve, sep } from "node:path";
import { parseArgs } from "node:util";
import { gerar } from "./gerar.ts";
import { prepararGuia } from "./guia.ts";
import { explicar, RAIZ, Wiki } from "./modelo/wiki.ts";

export type Modo = "mestre" | "jogador";
const SAIDA: Record<Modo, string> = { mestre: "dist/mestre", jogador: "dist/jogadores" };
const TIPOS: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml; charset=utf-8", ".webp": "image/webp",
};
/** De quanto em quanto tempo procurar arquivos salvos. */
const PAUSA = 400;

type Arquivos = Map<string, Buffer>;

/** Cada comando escreve só na própria pasta: os dois podem ficar ligados juntos. */
async function montar(raiz: string, modo: Modo): Promise<Arquivos> {
  if (modo === "mestre") await gerar({ raiz });
  else await prepararGuia(new Wiki(raiz));
  const pasta = join(raiz, SAIDA[modo]);
  return new Map(readdirSync(pasta, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => {
    const caminho = join(f.parentPath, f.name);
    return [relative(pasta, caminho).split(sep).join("/"), readFileSync(caminho)];
  }));
}

/** Muda quando algum arquivo da campanha muda. */
function retratoDaPasta(raiz: string): string {
  return ["mestre", "jogadores", "retratos", "originais"].flatMap((pasta) => {
    try {
      return readdirSync(join(raiz, pasta), { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && !f.name.endsWith(".tmp")).map((f) => {
        const caminho = join(f.parentPath, f.name), { mtimeMs, size } = statSync(caminho);
        return `${caminho}|${mtimeMs}|${size}`;
      });
    } catch { return []; /* a pasta não existe, ou um arquivo sumiu no meio da leitura */ }
  }).join("\n");
}

function responder(arquivos: Arquivos, pedido: IncomingMessage, resposta: ServerResponse): void {
  const enviar = (codigo: number, corpo: string | Buffer, tipo = "text/plain; charset=utf-8") => {
    // no-cache, e não no-store: o navegador sempre confere a página, mas o voltar ainda cai na mesma posição.
    resposta.writeHead(codigo, { "Content-Type": tipo, "Content-Length": Buffer.byteLength(corpo), "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff" });
    resposta.end(pedido.method === "HEAD" ? undefined : corpo);
  };
  // Outro site não pode usar um domínio próprio que aponte para este computador.
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(pedido.headers.host ?? "")) return enviar(403, "Abra por localhost.");
  if (pedido.method !== "GET" && pedido.method !== "HEAD") return enviar(405, "Só leitura.");
  let nome: string;
  try { nome = decodeURIComponent(pedido.url!.replace(/[?#].*$/s, "").slice(1)) || "index.html"; } catch { return enviar(400, "Endereço inválido."); }
  const corpo = arquivos.get(nome);
  return corpo ? enviar(200, corpo, TIPOS[extname(nome)] ?? "application/octet-stream") : enviar(404, "Esta página não existe.");
}

/** No Windows, dá para abrir uma porta que outro programa já usa; por isso, antes, vê se alguém responde. */
const ocupada = async (porta: number) => (await Promise.all(["127.0.0.1", "::1"].map((host) => new Promise<boolean>((pronto) => {
  const s = connect({ port: porta, host, timeout: 500 });
  const fim = (r: boolean) => { s.destroy(); pronto(r); };
  s.on("connect", () => fim(true)).on("error", () => fim(false)).on("timeout", () => fim(false));
})))).includes(true);

async function ouvir(servidor: Server, primeira: number): Promise<number> {
  for (let porta = primeira; porta < primeira + 50 && porta < 65536; porta++) {
    if (await ocupada(porta)) continue;
    const abriu = await new Promise<boolean>((pronto, falha) => {
      const erro = (e: NodeJS.ErrnoException) => (e.code === "EADDRINUSE" || e.code === "EACCES" ? pronto(false) : falha(e));
      servidor.once("error", erro).listen(porta, "127.0.0.1", () => { servidor.off("error", erro); pronto(true); });
    });
    if (abriu) return porta;
  }
  throw new Error(`nenhuma porta livre a partir da ${primeira}`);
}

export async function servir(raiz: string, modo: Modo, avisar: (texto: string) => void = console.log) {
  let visto = retratoDaPasta(raiz), antes = visto;
  // Sem uma primeira versão boa não há o que mostrar: o erro sobe e o comando para.
  let arquivos = await montar(raiz, modo);
  const servidor = createServer((pedido, resposta) => responder(arquivos, pedido, resposta));
  const pedida = new Wiki(raiz).campanha.portas[modo], porta = await ouvir(servidor, pedida);
  const endereco = `http://localhost:${porta}`;
  const hora = () => new Date().toLocaleTimeString("pt-BR");
  let parado = false, relogio: NodeJS.Timeout;
  const vigiar = async () => {
    const agora = retratoDaPasta(raiz);
    // Só gera quando duas leituras seguidas são iguais: vários arquivos salvos de uma vez contam como um.
    if (agora !== visto && agora === antes) {
      visto = agora;
      try {
        arquivos = await montar(raiz, modo);
        avisar(`${hora()} Atualizado. Recarregue a página no navegador.`);
      } catch (e) {
        avisar(`${hora()} ${explicar(e)}\nA versão anterior continua no ar. Corrija e salve de novo.`);
      }
    }
    antes = agora;
    if (!parado) relogio = setTimeout(vigiar, PAUSA);
  };
  relogio = setTimeout(vigiar, PAUSA);
  if (porta !== pedida) avisar(`A porta ${pedida} já está em uso; usei a ${porta}.`);
  avisar(`${modo === "mestre" ? "Wiki do mestre, com segredos" : "Guia dos jogadores"}: ${endereco}\nSó este computador consegue abrir. Ao salvar um arquivo, a página é refeita. Para parar, Ctrl+C.`);
  return { endereco, porta, parar: () => new Promise<void>((pronto) => { parado = true; clearTimeout(relogio); servidor.close(() => pronto()); servidor.closeAllConnections(); }) };
}

if (import.meta.main) {
  const { values, positionals: [modo] } = parseArgs({ allowPositionals: true, options: { campanha: { type: "string" } } });
  if (modo !== "mestre" && modo !== "jogador") throw new Error("uso: npm run mestre ou npm run jogador");
  await servir(values.campanha ? resolve(values.campanha) : RAIZ, modo).catch((e) => {
    console.error(`${explicar(e)}\nNada foi aberto. Corrija e rode o comando de novo.`);
    process.exit(1);
  });
}
