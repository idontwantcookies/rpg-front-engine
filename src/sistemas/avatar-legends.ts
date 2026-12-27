/** Avatar Legends: The Roleplaying Game. */
import { z } from "zod";
import { escapar } from "../componentes.ts";
import { comum, configuracaoComum, mesa, sistema } from "./comum.ts";

const nivel = z.enum(["menor", "maior", "mestre", "lendário"]);

export default sistema({
  personagem: z.strictObject({
    ...comum,
    nivel,
    treinamento: z.string(),
    impulso: z.string(),
    principio: z.strictObject({ nome: z.string(), valor: z.number().int().min(0).max(3) }),
    fadiga: z.number().int().positive().optional(),
    condicoes: z.array(z.string()).default([]),
    tecnicas: z.array(z.strictObject({ nome: z.string(), efeito: z.string() })).default([]),
    mesa,
  }),
  missao: z.strictObject({
    ...comum,
    tipos: z.array(z.enum(["escolta", "transporte", "investigação", "exploração", "treino",
      "negociação", "combate", "infiltração"])).min(1),
    objetivo: z.string(),
    /** Os princípios que entram em choque na missão. */
    tensao: z.string(),
    /** Movimentos prováveis: situação na cena e o movimento do sistema. */
    movimentos: z.array(z.strictObject({ quando: z.string(), movimento: z.string() })).default([]),
  }),
  configuracao: z.strictObject({
    ...configuracaoComum,
    fadigaPorNivel: z.record(nivel, z.number().int().positive()),
  }),
  linhasDePersonagem: (f, { fadigaPorNivel }, marcas) => [
    ["Nível", escapar(f.nivel)],
    ["Treinamento", escapar(f.treinamento)],
    ["Impulso", escapar(f.impulso)],
    ["Princípio", `<b class="principio">${escapar(f.principio.nome)} +${f.principio.valor}</b><span class="trilha" aria-hidden="true">${
      Array.from({ length: 3 }, (_, i) => `<i class="${i < f.principio.valor ? "cheio" : ""}"></i>`).join("")}</span>`],
    ["Fadiga", marcas.caixas("Fadiga", f.fadiga ?? fadigaPorNivel[f.nivel])],
    ["Condições", marcas.opcoes(f.condicoes)],
    ["Técnicas", f.tecnicas.map((t) => `<b>${escapar(t.nome)}</b>: ${escapar(t.efeito)}`).join("<br>")],
  ],
  linhasDeMissao: (f) => [
    ["Tipo", escapar(f.tipos.join(", "))],
    ["Objetivo", escapar(f.objetivo)],
    ["Tensão", escapar(f.tensao)],
    ["Movimentos prováveis", f.movimentos.map((m) => `${escapar(m.quando)}: <b>${escapar(m.movimento)}</b>`).join("<br>")],
  ],
  estilo: `
.principio{font:400 27px/1 var(--titulo)}
.trilha{display:inline-flex;gap:12px;margin-left:18px}
.trilha i{width:14px;height:14px;rotate:45deg;border:2px solid var(--campo2)}
.trilha .cheio{background:var(--ouro);border-color:var(--campo)}
`,
});
