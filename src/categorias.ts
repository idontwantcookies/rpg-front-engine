/** As categorias de campanha.yml em CSS. A folha de estilo só conhece as texturas; as cores vêm da campanha. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Campanha, Categoria } from "./modelo/esquemas.ts";
import { ErroNaWiki } from "./modelo/wiki.ts";

/** Cores e textura em um seletor. */
const visual = (seletor: string, { cores, textura }: Pick<Categoria, "cores" | "textura">) =>
  (cores || textura ? `${seletor}{${[
    cores && `--campo:${cores.campo};--campo2:${cores.campo2};--fundo:${cores.fundo}`,
    textura && `--trama:var(--t-${textura})`,
  ].filter(Boolean).join(";")}}\n` : "");

/** O guia dos jogadores leva só as categorias que usa, e nenhum CSS das fichas, que é o `doSistema`. */
export function folhaDeEstilo(campanha: Campanha, categorias = campanha.categorias, doSistema = ""): string {
  const base = readFileSync(join(import.meta.dirname, "estilo.css"), "utf8");
  for (const { id } of categorias) {
    // O id vira classe na página: igual a uma da folha, traria o visual dela junto.
    if (new RegExp(`(\\.|--f-)${id}(?![\\w-])`).test(base)) throw new ErroNaWiki(`campanha.yml: a categoria não pode se chamar ${id}, que é um nome usado pela folha de estilo`);
  }
  // As cores do grafo também são lidas pelo nome, nos nós de duas cores.
  const noGrafo = categorias.filter((c) => c.grafo);
  const doGrafo = noGrafo.length ? `.grafo{${noGrafo.map((c) => `--f-${c.id}:${c.grafo}`).join(";")}}\n` : "";
  return base.replace("/* categorias */\n", () => visual(":root", campanha)
    + categorias.map((c) => visual(`.${c.id}`, c) + (c.grafo ? `.f-${c.id}{--c1:${c.grafo}}\n` : "")).join("") + doGrafo) + doSistema.trimStart();
}
