/**
 * Mostra o prompt de uma página, pronto para colar.
 *   npm run -s prompt -- teo-lamparim
 *   npm run -s prompt -- teo-lamparim --com-estilo
 */
import { Wiki } from "./modelo/wiki.ts";

const slug = process.argv[2];
const wiki = new Wiki();
const prompt = slug ? wiki.prompt(slug) : undefined;
if (!prompt) {
  console.error(slug ? `${slug} não tem prompt` : "uso: npm run -s prompt -- slug [--com-estilo]");
  process.exit(1);
}
console.log(process.argv.includes("--com-estilo") ? prompt.comEstilo() : prompt.texto());
