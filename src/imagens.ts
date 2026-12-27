/** Imagens da campanha: acha a original que alguém pôs em `originais/retratos`, reduz e guarda em `retratos/` como .webp. */
import { existsSync, mkdirSync, readdirSync, renameSync } from "node:fs";
import { dirname, join, parse as partes } from "node:path";
import sharp from "sharp";
import { arquivo } from "./componentes.ts";
import { ErroNaWiki } from "./modelo/wiki.ts";

// Com o cache, o sharp seguraria os arquivos abertos, e no Windows ninguém poderia trocá-los com a wiki no ar.
sharp.cache(false);

const FORMATOS = [".png", ".jpg", ".jpeg", ".webp"];

/** Arquivo com esse nome em um dos formatos aceitos, em maiúsculas ou minúsculas. */
function original(pasta: string, nome: string): string | undefined {
  const { dir, base } = partes(join(pasta, nome));
  if (!existsSync(dir)) return undefined;
  const achado = readdirSync(dir).find((f) => partes(f).name === base && FORMATOS.includes(partes(f).ext.toLowerCase()));
  return achado && join(dir, achado);
}

/** Se já existe a imagem reduzida, ou uma original para reduzir. */
export const temImagem = (raiz: string, nome: string): boolean =>
  existsSync(join(raiz, "retratos", arquivo(nome))) || ["originais/retratos", "retratos"].some((p) => original(join(raiz, p), nome) !== undefined);

/** Reduz as imagens que faltam e devolve a largura e a altura de todas. */
export async function prepararImagens(raiz: string, nomes: string[], fonte?: string): Promise<Map<string, [number, number]>> {
  const pastas = [...(fonte ? [fonte] : []), join(raiz, "originais/retratos"), join(raiz, "retratos")];
  const medidas = new Map<string, [number, number]>();
  for (const nome of nomes) {
    if (FORMATOS.some((f) => nome.toLowerCase().endsWith(f))) throw new ErroNaWiki(`imagem ${nome}: escreva só o nome, sem ${partes(nome).ext}`);
    const destino = join(raiz, "retratos", arquivo(nome));
    if (!existsSync(destino)) {
      const de = nome.endsWith(".svg") ? undefined : pastas.map((p) => original(p, nome)).find((f) => f !== undefined);
      if (!de) throw new ErroNaWiki(`falta a imagem ${nome}: ponha ${partes(nome).name}.png, .jpg ou .webp em originais/retratos${nome.includes("/") ? `/${dirname(nome)}` : ""}`);
      mkdirSync(dirname(destino), { recursive: true });
      const largura = nome.startsWith("cenas/") ? 1536 : nome.startsWith("anteriores/") ? 600 : 900;
      // Grava ao lado e só então troca o nome: outro comando nunca lê uma imagem pela metade.
      const parcial = `${destino}.${process.pid}.tmp`;
      await sharp(de).autoOrient().resize(largura, 1200, { fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toFile(parcial)
        .catch(() => { throw new ErroNaWiki(`${de} não é uma imagem que dê para abrir; salve de novo como .png ou .jpg`); });
      renameSync(parcial, destino);
    }
    const { width, height } = await sharp(destino).metadata().catch(() => {
      throw new ErroNaWiki(`${destino} não é uma imagem; se ela vem do Git LFS, rode git lfs pull`);
    });
    medidas.set(nome, [width, height]);
  }
  return medidas;
}
