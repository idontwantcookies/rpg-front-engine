/** Os sistemas de RPG que campanha.yml pode escolher, em `sistema`. */
import avatarLegends from "./avatar-legends.ts";
import type { Sistema } from "./comum.ts";
import dnd5e from "./dnd5e.ts";

export const SISTEMAS = { "avatar-legends": avatarLegends, dnd5e } satisfies Record<string, Sistema>;
export type NomeDoSistema = keyof typeof SISTEMAS;
