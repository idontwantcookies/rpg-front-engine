import assert from "node:assert/strict";
import { cpSync, existsSync, globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import sharp from "sharp";
import { parse } from "yaml";
import { gerar } from "../gerar.ts";
import { conferirSegredos, gerarGuia, htmlDoGuia, segredos } from "../guia.ts";
import { Categoria } from "../modelo/esquemas.ts";
import { Lugar } from "../modelo/pagina.ts";
import { PromptDeCena, PromptDeObjeto, PromptDeRetrato } from "../modelo/prompt.ts";
import { folhaDeEstilo } from "../categorias.ts";
import { ErroNaWiki, lerTexto, RAIZ } from "../modelo/wiki.ts";
import avatarLegends from "../sistemas/avatar-legends.ts";
import dnd5e, { caixasDeVida, comSinal, modificador, proficiencia, xp } from "../sistemas/dnd5e.ts";

// No Windows, o cache do sharp segura os arquivos abertos, e a cópia temporária não poderia ser apagada.
sharp.cache(false);

/** Campanha fictícia: os testes que precisam de uma página certa usam esta, e nunca citam a de verdade. */
const EXEMPLO = join(RAIZ, "exemplo");
const exemplo = await gerar({ raiz: EXEMPLO });

/** Gera uma cópia do exemplo com arquivos trocados: caminho e texto novo, ou `null` para apagar. */
async function variante(trocas: Record<string, ((texto: string) => string | Buffer) | null>, depois?: (pronta: Awaited<ReturnType<typeof gerar>>) => void) {
  const raiz = mkdtempSync(join(tmpdir(), "wiki-"));
  try {
    for (const pasta of ["mestre", "jogadores", "retratos"]) cpSync(join(EXEMPLO, pasta), join(raiz, pasta), { recursive: true });
    for (const [caminho, trocar] of Object.entries(trocas)) {
      const arquivo = join(raiz, caminho);
      mkdirSync(dirname(arquivo), { recursive: true });
      if (trocar) writeFileSync(arquivo, trocar(existsSync(arquivo) ? readFileSync(arquivo, "utf8") : ""));
      else rmSync(arquivo, { recursive: true });
    }
    const pronta = await gerar({ raiz });
    depois?.(pronta);
    return pronta;
  } finally {
    rmSync(raiz, { recursive: true, force: true });
  }
}
const CAMPANHA = "mestre/producao/campanha.yml", MAPA = "mestre/producao/grafo.yml";
const semInicial = (t: string) => t.replace(/^missaoInicial: .*\n/m, "");
const MAPA_VAZIO = "{ nos: {}, missoes: {}, personagens: {} }";

/** O que vale para qualquer campanha, conferido na de verdade e na fictícia. No exemplo, cada verificação precisa ter o que verificar; a campanha de verdade pode estar no começo. */
for (const [campanha, { w, desenho, paginas }] of [["campanha", await gerar()], ["exemplo", exemplo]] as const) {
  const todas = [...w.paginas.values()];
  const prompts = todas.map((p) => p.prompt);
  const noExemplo = (tem: boolean, falta?: string) => assert(tem || campanha !== "exemplo", falta);

  test(`${campanha}: cada página tem um arquivo, e links, seções e imagens existem`, () => {
    for (const slug of w.paginas.keys()) assert(paginas.has(`${slug}.html`), slug);
    const ids = new Map([...paginas].map(([nome, html]) => {
      const lista = [...html.replace(/<svg[\s\S]*?<\/svg>/g, "").matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]!);
      assert.equal(new Set(lista).size, lista.length, `id repetido em ${nome}`);
      return [nome, new Set(lista)];
    }));
    for (const [nome, html] of paginas) {
      assert(!html.includes("[["), nome);
      for (const [, alvo] of html.replace(/<svg[\s\S]*?<\/svg>/g, "").matchAll(/href="([^"]+)"/g)) {
        if (/^https:|\.css$/.test(alvo!)) continue;
        const [arquivo, secao] = alvo!.split("#");
        const dela = ids.get(arquivo || nome);
        assert(dela, `${nome} aponta para ${alvo}`);
        if (secao) assert(dela.has(secao), `${nome} aponta para ${alvo}`);
      }
      for (const [, src] of html.matchAll(/src="(retratos\/[^"]+)"/g)) assert(existsSync(join(w.raiz, "dist/mestre", src!)), src);
    }
  });

  test(`${campanha}: o menu lateral leva a todas as páginas e marca a atual`, () => {
    for (const [nome, html] of paginas) {
      const menu = /<nav id="menu"[\s\S]*?<\/nav>/.exec(html)![0];
      for (const alvo of paginas.keys()) assert(menu.includes(`href="${alvo}"`), `${alvo} não está no menu`);
      assert.equal(/href="([^"]+)"[^>]*aria-current/.exec(menu)![1], nome);
    }
  });

  test(`${campanha}: prompt de cena chama cada personagem pelo nome salvo no GPT`, () => {
    const cenas = prompts.filter((p) => p instanceof PromptDeCena);
    noExemplo(cenas.some((c) => c.personagens.length > 1));
    for (const cena of cenas) {
      for (const slug of cena.personagens) {
        const p = w.prompt(slug) as PromptDeRetrato;
        assert(cena.texto().includes(`- ${p.nomeNoGpt} (saved character`), cena.slug);
        assert(cena.texto().includes(p.aparencia.trim()), cena.slug);
      }
      assert(cena.texto().startsWith(w.estilo.cena.trim()), cena.slug);
      assert(!cena.texto().includes(w.estilo.arte.trim()), cena.slug);
      assert(cena.comEstilo().includes(w.estilo.arte.trim()), cena.slug);
      assert(!cena.comEstilo().includes(w.estilo.enquadramento.trim()), cena.slug);
    }
  });

  test(`${campanha}: todo prompt copiado de personagem começa pelo nome`, () => {
    const retratos = prompts.filter((p) => p instanceof PromptDeRetrato);
    noExemplo(retratos.length > 0);
    for (const p of retratos) {
      const inicio = `CHARACTER NAME: ${p.nomeNoGpt}\n`;
      assert(p.texto().startsWith(inicio), p.slug);
      assert(p.comEstilo().startsWith(inicio), p.slug);
    }
  });

  test(`${campanha}: prompt de artefato mostra só o objeto e dispensa as regras de gente`, () => {
    const objetos = prompts.filter((p) => p instanceof PromptDeObjeto);
    noExemplo(objetos.length > 0);
    for (const p of objetos) {
      assert(p.texto().startsWith(`OBJECT NAME: ${p.nomeNoGpt}\n`), p.slug);
      assert(p.comEstilo().includes(w.estilo.arte.trim()), p.slug);
      assert(!p.comEstilo().includes(w.estilo.maos.trim()), p.slug);
      assert(p.texto().includes("Follow the ARTIFACTS section."), p.slug);
      assert(p.texto().includes(w.estilo.objeto.trim()), p.slug);
      assert(p.texto().endsWith(w.estilo.enquadramentoDoObjeto.trim()), p.slug);
    }
    for (const p of prompts) {
      if (p) assert.equal(p.comEstilo().includes(w.estilo.artefato.trim()), p instanceof PromptDeObjeto, p.slug);
    }
  });

  test(`${campanha}: prompt de espírito usa a seção SPIRITS, e o de pessoa não`, () => {
    const ehEspirito = (slug: string) => (w.prompt(slug) as PromptDeRetrato).espirito;
    const usos = prompts.filter((p) => p !== undefined).map((p) => {
      const deve = p instanceof PromptDeCena ? p.personagens.some(ehEspirito) : p instanceof PromptDeRetrato && p.espirito;
      assert.equal(p.comEstilo().includes(w.estilo.espirito.trim()), deve, p.slug);
      return `${p.constructor.name} ${deve}`;
    });
    for (const caso of ["PromptDeRetrato true", "PromptDeRetrato false", "PromptDeCena true"]) noExemplo(usos.includes(caso), caso);
  });

  test(`${campanha}: guia dos jogadores sai limpo e recusa cada segredo plantado`, () => {
    const proibidos = segredos(w);
    gerarGuia(w);
    const original = readFileSync(join(w.raiz, "jogadores/guia.md"), "utf8");
    const { retratos } = parse(readFileSync(join(w.raiz, "jogadores/liberados.yml"), "utf8")) as { retratos: string[] };
    const com = (extra: string) => () => conferirSegredos(htmlDoGuia(w, `${original}\n${extra}\n`), proibidos, retratos);
    assert.doesNotThrow(com("Um texto qualquer."));
    for (const termo of proibidos) assert.throws(com(`Dizem que ${termo.toUpperCase()} volta.`), ErroNaWiki, termo);
    // Partido por uma marca no meio da palavra, e escondido num comentário.
    const termo = proibidos.find((t) => /^[a-z]{6,}$/.test(t))!;
    assert.throws(com(`Dizem que ${termo.slice(0, 3)}**${termo.slice(3)}** volta.`), /cita segredos/);
    assert.throws(com(`<!-- ${termo} -->`), /cita segredos/);
    assert.throws(com("Veja [[pagina]]."), /aponta para a wiki do mestre/);
    assert.throws(com("![retrato](retratos/imagem-qualquer.webp)"), /imagem não liberada/);
  });

  test(`${campanha}: índice usa os cartões da abertura, com todas as páginas que ele lista`, () => {
    let comCartoes = 0;
    for (const p of todas.filter((q) => q.dados.tipo === "indice")) {
      const html = desenho.corpo(p);
      assert(!/<li><a [^>]*data-p/.test(html), `${p.slug} ainda tem lista crua`);
      for (const alvo of p.alvos()) assert(html.includes(`data-p="${alvo}"`), `${p.slug} perdeu ${alvo}`);
      const lista = /^- \[\[/m.test(p.corpo)
        || todas.some((f) => f.dados.pai === p.slug && !["indice", "producao"].includes(f.dados.tipo));
      if (!lista) continue;
      assert(html.includes('<div class="cartoes '), p.slug);
      comCartoes++;
    }
    noExemplo(comCartoes > 0);
    // O cartão é o mesmo da abertura, letra por letra.
    for (const p of todas.filter((q) => q.dados.tipo === "pessoa")) {
      assert(paginas.get("index.html")!.includes(desenho.cartao({ slug: p.slug }, "retratos")), p.slug);
    }
  });

  test(`${campanha}: trocar lista e tabela por componente não apaga texto`, () => {
    const palavras = (html: string) => new Set(html.replace(/<[^>]+>/g, " ").toLowerCase().match(/[\p{L}\p{N}]+/gu));
    for (const p of todas) {
      const tem = palavras(desenho.corpo(p));
      // O nome da primeira coluna sai quando a linha vira cartão, porque o cartão já é a coisa.
      const semTitulos = desenho.textoPuro(p).replace(/<thead>[\s\S]*?<\/thead>/g, "");
      assert.deepEqual([...palavras(semTitulos)].filter((x) => !tem.has(x)), [], p.slug);
    }
  });

  test(`${campanha}: retrato oficial no meio do texto vem da ficha da página, e não de um caminho repetido`, () => {
    const donos = new Map(todas.filter((p) => p.dados.retrato).map((p) => [p.dados.retrato!, p.slug]));
    let usos = 0;
    for (const p of todas) {
      for (const [, nome] of p.corpo.matchAll(/\(\/retratos\/(.+?)\.webp\)/g)) {
        assert(!donos.has(nome!), `${p.slug}: use ![descrição](retrato:${donos.get(nome!)})`);
      }
      const html = desenho.corpo(p);
      assert(!html.includes('src="retrato:'), p.slug);
      for (const [, slug] of p.corpo.matchAll(/\]\(retrato:([\w-]+)\)/g)) {
        assert(html.includes(`retratos/${w.paginas.get(slug!)!.dados.retrato}.webp`), `${p.slug}: ${slug}`);
        usos++;
      }
    }
    noExemplo(usos > 0);
  });

  test(`${campanha}: busca lê só o texto da própria página, sem o dos cartões`, () => {
    const textos = desenho.textos();
    let vistos = 0;
    for (const p of todas.filter((q) => q.dados.tipo === "indice")) {
      const html = desenho.corpo(p);
      for (const { dados } of todas.filter((f) => f.dados.pai === p.slug)) {
        if (!html.includes(dados.resumo)) continue;
        assert(!textos[p.slug]!.includes(dados.resumo), p.slug);
        vistos++;
      }
    }
    noExemplo(vistos > 0);
  });
}

test("link para página que não existe é recusado", () => {
  assert.throws(() => exemplo.desenho.link("nao-existe"), ErroNaWiki);
});

test("campo com nome errado na ficha é recusado", () => {
  const base = { situacao: "proposta", nivel: "maior", treinamento: "x", impulso: "x", principio: { nome: "x", valor: 1 } };
  assert(avatarLegends.personagem.safeParse(base).success);
  assert(!avatarLegends.personagem.safeParse({ ...base, treinamentos: "x" }).success);
});

test("cartão, cena e busca do exemplo, página por página", () => {
  const { w, desenho, paginas } = exemplo;
  const corpo = (slug: string) => desenho.corpo(w.paginas.get(slug)!);
  const cartao = desenho.cartao({ slug: "teo-lamparim" }, "retratos");
  assert(corpo("pessoas").includes(cartao));
  assert(paginas.get("index.html")!.includes(cartao));
  const cena = w.prompt("o-farol-apagado");
  assert(cena instanceof PromptDeCena);
  assert.deepEqual(cena.personagens, ["teo-lamparim", "nilda-corda"]);
  assert(corpo("guilda-dos-relojoeiros").includes("retratos/nilda-corda.webp"));
  const { resumo } = w.paginas.get("teo-lamparim")!.dados;
  assert(corpo("pessoas").includes(resumo));
  assert(!desenho.textos()["pessoas"]!.includes(resumo));
});

test("tabela com a coluna Só para o mestre vira fichas, com selo, cor da seção e sem célula vazia", async () => {
  const { nome, id } = exemplo.w.campanha.categorias[0]!;
  const tabela = `\n\n## ${nome}\n\n| Grupo | O que se sabe | Só para o mestre |\n| --- | --- | --- |\n| Remadores (proposta) | Remam | Mentem |\n| Faroleiros | Vigiam | |\n\n## Outros\n\n| Grupo | Só para o mestre |\n| --- | --- |\n| Andarilhos | Somem |\n`;
  await variante({ "mestre/sociedades/guilda-dos-relojoeiros.md": (t) => t + tabela }, ({ paginas }) => {
    const html = paginas.get("guilda-dos-relojoeiros.html")!;
    assert(html.includes(`<article class="${id}"><h4>Remadores<small>Proposta</small></h4><p><b>O que se sabe</b>Remam</p><p><b>Só para o mestre</b>Mentem</p></article>`));
    assert(html.includes(`<article class="${id}"><h4>Faroleiros</h4><p><b>O que se sabe</b>Vigiam</p></article>`));
    assert(html.includes('<article class="neutra"><h4>Andarilhos</h4>'));
  });
});

test("nome, atos, grupos e endereços antigos vêm de campanha.yml", () => {
  const { w, paginas } = exemplo;
  const inicio = paginas.get("index.html")!, grafo = paginas.get("grafo.html")!;
  assert(inicio.includes("<title>O Farol de Vidrana</title>"));
  assert(inicio.includes(`content="${w.campanha.busca.wiki}"`));
  assert(inicio.includes(`<p class="resumo">${w.campanha.abertura}</p>`));
  assert(inicio.includes('{ "lente-antiga": "lente-de-sal" }'));
  assert(grafo.includes('data-ato="3" aria-pressed="true">Parte 3</button>'));
  assert(/<h2 style="left:0px">Parte 1, Nível 1<\/h2>/.test(grafo));
  const guia = htmlDoGuia(w);
  assert(guia.includes("<title>O Farol de Vidrana: guia dos jogadores</title>"));
  assert(guia.includes(`content="${w.campanha.busca.guia}"`));
  // No menu, o grupo marcado segue a ordem alfabética dos títulos; na abertura, a ordem da wiki.
  const [, menu, abertura] = /<nav id="menu"([\s\S]*?)<\/nav>([\s\S]*)$/.exec(inicio)!;
  assert(menu!.indexOf("Dona Zulmira") < menu!.indexOf("Rufo, o capitão"));
  assert(abertura!.indexOf("Rufo, o capitão") < abertura!.indexOf("Dona Zulmira"));
});

test("página que não entra em nenhum grupo faz a geração falhar e diz qual é", async () => {
  await assert.rejects(variante({ "mestre/pessoas/zulmira-sal.md": (t) => t.replace("pai: outros-npcs", "pai: vidrana") }),
    (e: Error) => e instanceof ErroNaWiki && /mestre\/pessoas\/zulmira-sal\.md.*nenhum grupo/.test(e.message));
});

test("ato ou missão inicial que não existe é recusado", async () => {
  await assert.rejects(variante({ "mestre/pessoas/zulmira-sal.md": (t) => t.replace("atos: [2]", "atos: [4]") }), /zulmira-sal\.md: o ato 4/);
  await assert.rejects(variante({ [MAPA]: (t) => t.replace("ato: 3", "ato: 4") }), /tempestade: o ato 4/);
  await assert.rejects(variante({ [CAMPANHA]: (t) => t.replace("ato: 1", "ato: 4") }), /grupo missao: o ato 4/);
  await assert.rejects(variante({ [CAMPANHA]: (t) => t.replace("missaoInicial: o-farol-apagado", "missaoInicial: nao-existe") }), /missaoInicial não existe: nao-existe/);
});

test("mapa das missões aceita campanha sem missão inicial, com missão isolada e sem missão nenhuma", async () => {
  const isolada = { [MAPA]: () => MAPA_VAZIO, "mestre/missoes/o-farol-apagado.md": (t: string) => t.replace(/^abre: .*\n/m, "") };
  const casos = {
    "sem missão inicial": [await variante({ [CAMPANHA]: semInicial }), 4],
    "missões isoladas": [await variante(isolada), 3],
    "missões isoladas, sem inicial": [await variante({ ...isolada, [CAMPANHA]: semInicial }), 3],
    "sem missão": [await variante({
      [CAMPANHA]: semInicial, [MAPA]: () => MAPA_VAZIO, "mestre/missoes": null, "mestre/indice.md": (t) => t.replace(/^.*(missoes|o-farol).*\n/gm, ""),
    }), 0],
  } as const;
  for (const [caso, [{ paginas }, missoes]] of Object.entries(casos)) {
    const html = paginas.get("grafo.html")!;
    assert(!/Infinity|NaN|undefined|(width|height):-/.test(html), caso);
    assert.equal(html.match(/class="no missao/g)?.length ?? 0, missoes, caso);
  }
});

test("categorias vêm de campanha.yml: classes, efeitos, cores do grafo e do guia", () => {
  const { w, paginas } = exemplo;
  const css = readFileSync(join(EXEMPLO, "dist/mestre/estilo.css"), "utf8");
  for (const { id, cores, grafo } of w.campanha.categorias) {
    assert(css.includes(`.f-${id}{--c1:${grafo}}`), id);
    assert(css.includes(`--f-${id}:${grafo}`), id);
    assert.equal(css.includes(`.${id}{--campo:${cores?.campo}`), Boolean(cores), id);
    assert(paginas.get("grafo.html")!.includes(`data-cor="${id}"`), id);
  }
  for (const t of Categoria.shape.textura.unwrap().options) assert(css.includes(`--t-${t}:url(`), t);
  const navegador = readFileSync(join(EXEMPLO, "dist/mestre/navegador.js"), "utf8");
  for (const e of Categoria.shape.efeito.unwrap().options) if (e !== "folhas") assert(navegador.includes(`=== "${e}"`), e);
  const canvas = (slug: string) => /<article[\s\S]*?<\/header>/.exec(paginas.get(`${slug}.html`)!)![0].match(/data-efeito="(\w+)"/)?.[1];
  assert.equal(canvas("teo-lamparim"), "brasas");
  assert.equal(canvas("nilda-corda"), undefined);
  assert.equal(canvas("capitao-rufo"), undefined);
  // Sem categoria, a cor de corSemCategoria; dentro de `espiritos`, a da página mais a do pai.
  const cores = (slug: string) => new RegExp(`data-no="${slug}" data-cores="([^"]*)"`).exec(paginas.get("grafo.html")!)![1];
  assert.equal(cores("teo-lamparim"), "chama");
  assert.equal(cores("zumbido"), "sino");
  assert.equal(cores("capitao-rufo"), "cais");
  const guia = htmlDoGuia(w);
  assert(guia.includes('<section class="engrenagem"><h3>Oficina'));
  assert(guia.includes('<section class="mare"><h3>Mar'));
  assert(!/chama|sino|cais\{/.test(/<style>[\s\S]*<\/style>/.exec(guia)![0].replace(/--t-chamas/g, "")), "o guia só leva as categorias que usa");
});

test("categoria sem cor de grafo dá cor às seções e fica fora do grafo, e página não pode usá-la", async () => {
  const nova = (t: string) => t.replace("  - { id: cais", '  - { id: vela, nome: Velas, cores: { campo: "#111111", campo2: "#222222", fundo: "#000000" } }\n  - { id: cais');
  const { w, paginas } = await variante({ [CAMPANHA]: nova });
  assert(!paginas.get("grafo.html")!.includes("vela"));
  const guia = readFileSync(join(EXEMPLO, "jogadores/guia.md"), "utf8").replace("### Mar", "### Velas");
  const html = htmlDoGuia(w, guia);
  assert(html.includes('<section class="vela"><h3>Velas') && html.includes(".vela{--campo:#111111"));
  assert(!html.includes("undefined"));
  await assert.rejects(variante({ [CAMPANHA]: nova, "mestre/pessoas/zulmira-sal.md": (t) => t.replace("categoria: mare", "categoria: vela") }), /a categoria vela precisa da cor grafo/);
});

test("campanha sem categorias gera tudo com o visual da wiki", async () => {
  const semLinha = (t: string) => t.replace(/^categoria: .*\n/m, "");
  const { w, paginas } = await variante({
    [CAMPANHA]: (t) => t.replace(/^categorias:\n(  .*\n)+/m, "").replace(/^cor.*\n/gm, ""),
    [MAPA]: (t) => t.replace(/cores: \[.*?\]/g, "cores: []").replace(/(zulmira-sal: ).*/, "$1[]"),
    ...Object.fromEntries([...exemplo.w.paginas.values()].map((p) => [p.arquivo, semLinha])),
  });
  assert.equal(w.campanha.categorias.length, 0);
  assert([...w.paginas.values()].every((p) => p.dados.categoria === "neutra"));
  const grafo = paginas.get("grafo.html")!;
  assert(!grafo.includes("data-cor="));
  assert(grafo.includes('data-nota="Várias'));
  assert(!/Infinity|NaN|undefined/.test(grafo));
  assert(htmlDoGuia(w, readFileSync(join(EXEMPLO, "jogadores/guia.md"), "utf8")).includes('<section class="neutra">'));
});

test("categoria, textura ou efeito desconhecido e campo nacao são recusados", async () => {
  const pagina = "mestre/pessoas/zulmira-sal.md";
  await assert.rejects(variante({ [pagina]: (t) => t.replace("categoria: mare", "categoria: lua") }), /zulmira-sal\.md: a categoria lua não está/);
  await assert.rejects(variante({ [pagina]: (t) => t.replace("categoria: mare", "nacao: mare") }), /zulmira-sal\.md: o campo "nacao" agora se chama "categoria"/);
  await assert.rejects(variante({ [MAPA]: (t) => t.replace("[mare, cais]", "[lua]") }), /a categoria lua não está/);
  await assert.rejects(variante({ [CAMPANHA]: (t) => t.replace("corSemCategoria: cais", "corSemCategoria: lua") }), /campanha\.yml: a categoria lua não está/);
  await assert.rejects(variante({ [CAMPANHA]: (t) => t.replace("textura: chamas", "textura: listras") }), /campanha\.yml:[\s\S]*textura/);
  await assert.rejects(variante({ [CAMPANHA]: (t) => t.replace("efeito: brasas", "efeito: neve") }), /campanha\.yml:[\s\S]*efeito/);
  await assert.rejects(variante({ [CAMPANHA]: (t) => t.replace("id: sino", "id: mare") }), /categoria repetida: mare/);
  await assert.rejects(variante({ [CAMPANHA]: (t) => t.replace("  - { id: cais", "  - { id: neutra, nome: X, grafo: \"#fff\" }\n  - { id: cais") }), /não pode se chamar neutra/);
});

test("lugar aceita posição em porcentagem; outro tipo ou valor fora do mapa é recusado", async () => {
  const vidrana = exemplo.w.paginas.get("vidrana");
  assert(vidrana instanceof Lugar);
  assert.deepEqual(vidrana.posicao, { x: 37.25, y: 81.5 });
  const lugar = "mestre/lugares/vidrana.md", com = (posicao: string) => ({ [lugar]: (t: string) => t.replace("{ x: 37.25, y: 81.5 }", posicao) });
  const { w } = await variante(com("{ x: 0, y: 100 }"));
  assert.deepEqual((w.paginas.get("vidrana") as Lugar).posicao, { x: 0, y: 100 });
  for (const errada of ["{ x: -1, y: 50 }", "{ x: 50, y: 100.1 }", "{ x: 50 }", "{ x: 50, y: meio }", "[10, 20]"]) {
    await assert.rejects(variante(com(errada)), /vidrana\.md:[\s\S]*posicao/, errada);
  }
  await assert.rejects(variante({ "mestre/pessoas/zulmira-sal.md": (t) => t.replace("atos:", "posicao: { x: 1, y: 1 }\natos:") }), /zulmira-sal\.md:[\s\S]*posicao/);
});

test("posição de lugar não aparece no guia dos jogadores nem na wiki", () => {
  gerarGuia(exemplo.w);
  const saida = join(EXEMPLO, "dist");
  const textos = globSync("**/*.{html,css,js,json}", { cwd: saida });
  assert(textos.some((f) => f.startsWith("jogadores")) && textos.some((f) => f.startsWith("mestre")));
  for (const f of textos) assert(!/posicao|37[.,]25|81[.,]5/.test(readFileSync(join(saida, f), "utf8")), f);
});

test("lugar dentro de outro: caminho, cartões, menu, grafo e fora do guia", async () => {
  const { w, paginas, desenho } = exemplo;
  assert.deepEqual(w.foraDe("sala-da-lanterna"), ["vidrana", "torre"]);
  assert.deepEqual(w.dentroDe("vidrana"), ["torre"]);
  assert.deepEqual((w.paginas.get("torre") as Lugar).posicao, { x: 62, y: 12 });
  const de = (slug: string) => paginas.get(`${slug}.html`)!;
  assert.match(de("sala-da-lanterna"), /<p class="onde">Fica em <a href="vidrana\.html"[^>]*>Vidrana<\/a> › <a href="torre\.html"[^>]*>Torre do farol<\/a><\/p>/);
  assert(!de("vidrana").includes('class="onde"') && de("vidrana").includes("Dentro de Vidrana"));
  assert(de("vidrana").includes(desenho.cartao({ slug: "torre" }, "quadros")));
  assert(!(w.citadaEm.get("vidrana") ?? []).includes("torre"));
  const menu = de("vidrana").slice(de("vidrana").indexOf('id="menu"'));
  const em = (t: string) => { const i = menu.indexOf(t); assert(i > 0, t); return i; };
  assert(em('data-p="vidrana"') < em('data-p="torre" class="chama" style="--nivel:1"'));
  assert(em('data-p="torre"') < em('data-p="sala-da-lanterna" class="chama" style="--nivel:2"'));
  assert(paginas.get("grafo.html")!.includes('data-de="torre" data-para="vidrana" class="fraca"'));
  assert(!/lanterna<|torre do farol/i.test(htmlDoGuia(w)));

  const vidrana = "mestre/lugares/vidrana.md", torre = "mestre/lugares/torre.md";
  const dentro = (alvo: string) => (t: string) => t.replace("tipo: lugar\n", `tipo: lugar\ndentroDe: ${alvo}\n`);
  await assert.rejects(variante({ [vidrana]: dentro("vidrana") }), /vidrana\.md: o lugar fica dentro de si mesmo: .*vidrana > vidrana$/);
  await assert.rejects(variante({ [vidrana]: dentro("sala-da-lanterna") }), /dentro de si mesmo/);
  await assert.rejects(variante({ [vidrana]: dentro("lugares") }), /vidrana\.md: dentroDe precisa apontar para um lugar, e lugares não é um/);
  await assert.rejects(variante({ [torre]: (t) => t.replace("dentroDe: vidrana", "dentroDe: sumiu") }), /torre\.md: link para página que não existe: sumiu/);
  await assert.rejects(variante({ "mestre/pessoas/zulmira-sal.md": (t) => t.replace("atos:", "dentroDe: vidrana\natos:") }), /zulmira-sal\.md:[\s\S]*dentroDe/);
});

test("imagem nova é reduzida a partir de .png, .jpg ou .webp, e a mensagem de falta diz onde pôr", async () => {
  const pagina = "mestre/pessoas/zulmira-sal.md", com = (retrato: string) => ({ [pagina]: (t: string) => t.replace("atos:", `retrato: ${retrato}\natos:`) });
  for (const [ext, pasta] of [["png", "originais/retratos"], ["JPG", "originais/retratos"], ["webp", "originais/retratos"], ["jpeg", "retratos"]] as const) {
    const imagem = await sharp({ create: { width: 1200, height: 1600, channels: 3, background: "#884422" } }).toFormat(ext === "JPG" ? "jpeg" : ext).toBuffer();
    const { paginas } = await variante({ ...com("zulmira"), [`${pasta}/zulmira.${ext}`]: () => imagem });
    assert(paginas.get("zulmira-sal.html")!.includes('src="retratos/zulmira.webp" alt="Dona Zulmira" width="900" height="1200"'), ext);
  }
  // A imagem de uma cena toma o lugar do desenho de mesmo nome, mesmo antes de ser reduzida.
  const cena = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: "#224488" } }).png().toBuffer();
  const desenhada = { "mestre/lugares/torre.md": (t: string) => t.replace("atos:", "cena: torre\natos:"), "retratos/cenas/torre.svg": () => "<svg id=\"desenho\" xmlns=\"http://www.w3.org/2000/svg\" width=\"40\" height=\"30\"></svg>" };
  assert((await variante(desenhada)).paginas.get("torre.html")!.includes('<svg id="desenho"'));
  assert((await variante({ ...desenhada, "originais/retratos/cenas/torre.png": () => cena })).paginas.get("torre.html")!.includes('src="retratos/cenas/torre.webp"'));
  await assert.rejects(variante(com("zulmira")), /falta a imagem zulmira: ponha zulmira\.png, \.jpg ou \.webp em originais\/retratos/);
  await assert.rejects(variante(com("zulmira.png")), /escreva só o nome, sem \.png/);
  await assert.rejects(variante({ ...com("zulmira"), "originais/retratos/zulmira.png": () => "não é imagem" }), /não é uma imagem/);
});

test("arquivo salvo por editor do Windows vale, e YAML quebrado diz o arquivo", async () => {
  const pagina = "mestre/pessoas/zulmira-sal.md";
  const { w } = await variante({ [pagina]: (t) => `\uFEFF${t.replaceAll("\n", "\r\n")}` });
  assert.equal(w.paginas.get("zulmira-sal")!.dados.titulo, "Dona Zulmira");
  await assert.rejects(variante({ [pagina]: (t) => t.replace("Dona Zulmira", "Zulmira: a dona") }), (e: Error) => e instanceof ErroNaWiki && /zulmira-sal\.md: não consegui ler o YAML.*aspas/.test(e.message));
  assert(!lerTexto(join(EXEMPLO, pagina)).includes("\r"));
});

test("nome de arquivo que nenhum link alcança e elenco sem retrato dizem o que corrigir", async () => {
  const pagina = () => "---\ntitulo: Nova\ntipo: pessoa\npai: pessoas\nresumo: Uma frase.\n---\n\nTexto.\n";
  await assert.rejects(variante({ "mestre/pessoas/Dona Ana.md": pagina }), /Dona Ana\.md: no nome do arquivo, use só letras sem acento/);
  await assert.rejects(variante({ "mestre/pessoas/ana.md.txt": pagina }), /ana\.md\.txt: tire o \.txt/);
  await assert.rejects(variante({ "mestre/pessoas/ana.md": pagina, "mestre/lugares/torre.md": (t) => t.replace("atos:", "elenco: [ana]\natos:") }), /torre: ana está no elenco, mas não tem retrato/);
});

test("sistema desconhecido, ou ficha de outro sistema, é recusado", async () => {
  await assert.rejects(variante({ [CAMPANHA]: (t) => t.replace("sistema: avatar-legends", "sistema: gurps") }), /campanha\.yml:[\s\S]*avatar-legends[\s\S]*dnd5e[\s\S]*sistema/);
  await assert.rejects(variante({ [CAMPANHA]: (t) => t.replace("sistema: avatar-legends", "sistema: dnd5e") }), ErroNaWiki);
  // Avatar Legends precisa da fadiga por nível; sem o arquivo, o erro diz onde ela fica.
  await assert.rejects(variante({ "mestre/producao/sistema.yml": null }), /sistema\.yml:[\s\S]*fadigaPorNivel/);
});

test("ficha do Avatar Legends mostra princípio, fadiga e condições", () => {
  const { paginas } = exemplo;
  const teo = paginas.get("teo-lamparim.html")!, farol = paginas.get("o-farol-apagado.html")!;
  assert(teo.includes('<b class="principio">Dever +2</b>'));
  assert.equal(teo.match(/data-marca="teo-lamparim\/fadiga-\d"/g)!.length, 5);
  assert(teo.includes('data-marca="teo-lamparim/culpado"'));
  assert(teo.includes("<dt>Quer</dt><dd>A chama de volta.</dd>"));
  assert(farol.includes("<dt>Tensão</dt><dd>Dever contra verdade</dd>"));
});

test("contas do D&D 5e: modificador, XP, proficiência e caixas de vida", () => {
  assert.deepEqual([1, 8, 9, 10, 11, 12, 20, 30].map(modificador), [-5, -1, -1, 0, 0, 1, 5, 10]);
  assert.deepEqual([modificador(8), modificador(10), modificador(18)].map(comSinal), ["−1", "+0", "+4"]);
  assert.deepEqual([0, "1/8", "1/4", "1/2", 1, 5, 10, 15, 20, 21, 30].map((nd) => xp(nd as Parameters<typeof xp>[0])),
    ["0 ou 10", "25", "50", "100", "200", "1.800", "5.900", "13.000", "25.000", "33.000", "155.000"]);
  assert.deepEqual([0, "1/2", 4, 5, 8, 9, 12, 13, 16, 17, 20, 21, 24, 25, 28, 29, 30].map((nd) => proficiencia(nd as Parameters<typeof xp>[0])),
    [2, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9]);
  assert.deepEqual([4, 20, 21, 144, 676].map(caixasDeVida),
    [{ quantas: 4, vale: 1 }, { quantas: 20, vale: 1 }, { quantas: 5, vale: 5 }, { quantas: 15, vale: 10 }, { quantas: 14, vale: 50 }]);
});

test("ficha do D&D 5e vai do NPC de uma linha ao monstro completo", async () => {
  assert(dnd5e.personagem.safeParse({ situacao: "proposta" }).success);
  for (const errada of [{ nd: "1/3" }, { nd: 31 }, { atributos: { forca: 10 } }, { nivel: "maior" }, { tamanho: "gigante" }]) {
    assert(!dnd5e.personagem.safeParse({ situacao: "proposta", ...errada }).success, JSON.stringify(errada));
  }
  const { paginas } = await variante({
    [CAMPANHA]: (t) => t.replace("sistema: avatar-legends", "sistema: dnd5e"),
    "mestre/producao/sistema.yml": null,
    "mestre/pessoas/teo-lamparim.ficha.yml": () => "situacao: proposta\ntipo: humanoide (humano)\nmesa: { quer: A chama de volta. }\n",
    "mestre/pessoas/zumbido.ficha.yml": () => `situacao: proposta
tipo: espírito
tamanho: grande
ca: { valor: 15, armadura: armadura natural }
pv: { valor: 45, dados: 6d10+12 }
nd: 1/2
atributos: { forca: 8, destreza: 18, constituicao: 14, inteligencia: 10, sabedoria: 13, carisma: 20 }
salvaguardas: { Destreza: 6 }
imunidadesACondicoes: [Caído]
magias: { atributo: Carisma, cd: 14, ataque: 6, lista: { Truques: [Luz], "1º círculo (4 espaços)": [Sono, Névoa] } }
acoes: [{ nome: Badalada, texto: "Todos perdem a <próxima> palavra." }]
acoesDeCovil: [{ nome: Eco, texto: O sino toca. }]
`,
    "mestre/missoes/o-farol-apagado.ficha.yml": () => `situacao: proposta
objetivo: Subir até a lanterna
nivelRecomendado: 2 a 3
encontros: [{ quem: Gaivota, quantos: 1d4 }]
testes: [{ quando: Notar a rachadura, cd: 13, pericia: Percepção }]
depois: Os barcos voltam.
`,
  });
  const teo = paginas.get("teo-lamparim.html")!, zumbido = paginas.get("zumbido.html")!, farol = paginas.get("o-farol-apagado.html")!;
  assert(teo.includes("<dt>Criatura</dt><dd>humanoide (humano)</dd>"));
  assert(teo.includes("<dt>Quer</dt><dd>A chama de volta.</dd>"));
  assert(!teo.includes("<dt>Ações</dt>") && !teo.includes("data-marca="));
  for (const parte of ["<b>1/2</b> (100 XP)", "<b>15</b> (armadura natural)", "<small>FOR</small><b>−1</b>8", "<small>CAR</small><b>+5</b>20", "Destreza +6",
    "Carisma, CD 14, ataque +6", "<b>1º círculo (4 espaços):</b> Sono, Névoa", "<b>Badalada.</b> Todos perdem a &lt;próxima&gt; palavra.", "<dt>Ações de covil</dt>", "5 por caixa"]) {
    assert(zumbido.includes(parte), parte);
  }
  assert.equal(zumbido.match(/data-marca="zumbido\/pv-\d+"/g)!.length, 9);
  assert(zumbido.includes('data-marca="zumbido/cego"') && !zumbido.includes('data-marca="zumbido/caído"'));
  for (const parte of ["2 a 3", "<b>1d4 × Gaivota</b>", "Notar a rachadura: <b>Percepção, CD 13</b>", "Os barcos voltam."]) assert(farol.includes(parte), parte);
});

test("ordem.yml é opcional e, quando existe, manda na ordem das páginas", async () => {
  const ordem = "mestre/producao/ordem.yml";
  assert(!existsSync(join(EXEMPLO, ordem)));
  const { w } = await variante({ [ordem]: () => "- zumbido\n- indice\n" });
  assert.deepEqual([...w.paginas.keys()].slice(0, 2), ["zumbido", "indice"]);
  assert.equal(w.paginas.size, exemplo.w.paginas.size);
  await assert.rejects(variante({ [ordem]: () => "- nao-existe\n" }), /ordem\.yml: link para página que não existe: nao-existe/);
});

test("efeito da abertura e nome no navegador vêm da campanha", async () => {
  const abertura = (html: string) => /<header class="abertura">(<canvas[^>]*>)?/.exec(html)![1];
  assert.match(abertura(exemplo.paginas.get("index.html")!)!, /data-efeito="folhas"/);
  assert(exemplo.paginas.get("index.html")!.includes('"o-farol-de-vidrana/menu"'));
  const { paginas } = await variante({ [CAMPANHA]: (t) => t.replace(/^efeitoDaAbertura: .*$/m, "chave: outra") });
  assert.equal(abertura(paginas.get("index.html")!), undefined);
  assert(paginas.get("index.html")!.includes('"outra/menu"'));
});

test("cores da campanha valem na wiki e no guia, e as das categorias passam por cima", async () => {
  const { w } = await variante({ [CAMPANHA]: (t) => `${t}cores: { campo: "#111213", campo2: "#212223", fundo: "#313233" }\ntextura: ondas\n` });
  const css = folhaDeEstilo(w.campanha);
  const daCampanha = css.indexOf(":root{--campo:#111213;--campo2:#212223;--fundo:#313233;--trama:var(--t-ondas)}");
  assert(daCampanha > css.indexOf("--campo:#22406f") && daCampanha < css.indexOf(".chama{--campo"));
  assert(folhaDeEstilo(w.campanha, []).includes("--campo:#111213"));
  assert(!folhaDeEstilo(exemplo.w.campanha).includes(":root{--campo"));
});

test("cena em .svg vale na página, no painel, na prévia e no guia, que confere o texto dela", async () => {
  const svg = (texto: string) => () => `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="27"><title>${texto}</title></svg>`;
  const trocas = {
    "retratos/cenas/vidrana.webp": null, "retratos/cenas/vidrana.svg": svg("A torre"),
    "mestre/producao/inicio.yml": () => "destaques: [vidrana]", "jogadores/liberados.yml": () => "retratos: [cenas/vidrana.svg]",
    "jogadores/guia.md": (t: string) => t.replace("capa: cenas/vidrana", "capa: cenas/vidrana.svg"),
  };
  let previa: string[] = [];
  const { paginas } = await variante(trocas, ({ w, desenho }) => { gerarGuia(w); previa = desenho.previas()["vidrana"]!.i; });
  assert(paginas.get("vidrana.html")!.includes("<title>A torre</title>"));
  assert(paginas.get("index.html")!.includes('src="retratos/cenas/vidrana.svg"'));
  assert.deepEqual(previa, ["cenas/vidrana.svg"]);
  await assert.rejects(variante({ ...trocas, "retratos/cenas/vidrana.svg": svg("Zumbido") }, ({ w }) => { gerarGuia(w); }), /cita segredos: zumbido/);
});
