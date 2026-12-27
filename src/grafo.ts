/** Calcula a posição de cada página nos dois grafos: o mapa das missões e as relações entre personagens. */
import { NEUTRA, type Borda, type Campanha, type MapaDeMissoes } from "./modelo/esquemas.ts";
import { Missao, type Pagina, Personagem } from "./modelo/pagina.ts";
import { ErroNaWiki, type Wiki } from "./modelo/wiki.ts";

export interface No {
  id: string; pagina: string; titulo: string; cores: string[]; borda?: Borda; resumo?: string; atos: number[];
  tipo: "missao" | "pessoa" | "lugar"; imagem?: string; x: number; y: number;
}
export interface Aresta { de: string; para: string; rotulo?: string; fraca?: boolean; via?: { x: number; y: number }[] }
export interface Grafo { nos: No[]; arestas: Aresta[]; colunas?: { x: number; texto: string }[]; largura: number; altura: number }

const COLUNA = 262, LINHA = 96, TOPO = 52;

/** Cor de uma página no grafo quando grafo.yml não diz outra. */
const daCategoria = (w: Wiki, categoria: string): string[] =>
  (categoria === NEUTRA ? [w.campanha.corSemCategoria ?? []].flat() : [categoria]);

export function grafoDasMissoes(w: Wiki, mapa: MapaDeMissoes): Grafo {
  const nos = new Map<string, No>();
  const niveis = new Map<string, number>();
  const arestas: Aresta[] = [];
  const ligar = (de: string, l: { abre: string[]; ajuda: string[] }) => {
    for (const para of l.abre) arestas.push({ de, para });
    for (const para of l.ajuda) arestas.push({ de, para, fraca: true });
  };
  for (const p of w.paginas.values()) {
    if (!(p instanceof Missao)) continue;
    const { titulo, categoria, atos, abre, ficha } = p.dados;
    const { cores = daCategoria(w, categoria), borda = "opcional" } = mapa.missoes[p.slug] ?? {};
    nos.set(p.slug, { id: p.slug, pagina: p.slug, titulo, cores, borda, atos, tipo: "missao", x: 0, y: 0 });
    if (Number(ficha["Nível"])) niveis.set(p.slug, Number(ficha["Nível"]));
    ligar(p.slug, { abre, ajuda: [] });
  }
  for (const [id, { titulo, pagina, resumo, cores, borda, ato, ...l }] of Object.entries(mapa.nos)) {
    w.achar(pagina.split("/")[0]!, "grafo.yml");
    nos.set(id, { id, pagina, titulo, resumo, cores, borda, atos: [ato], tipo: "missao", x: 0, y: 0 });
    ligar(id, l);
  }
  for (const [id, l] of Object.entries(mapa.missoes)) ligar(id, l);
  for (const a of arestas) {
    for (const id of [a.de, a.para]) if (!nos.has(id)) throw new ErroNaWiki(`grafo.yml: missão que não existe: ${id}`);
  }
  for (const id of Object.keys(mapa.missoes)) if (!nos.has(id)) throw new ErroNaWiki(`grafo.yml: missão que não existe: ${id}`);

  // Coluna = caminho mais longo até a missão. As que não nascem da abertura encostam na seguinte.
  const colunas = new Map<string, number>();
  const visitando = new Set<string>();
  const coluna = (id: string): number => {
    const pronta = colunas.get(id);
    if (pronta !== undefined) return pronta;
    if (visitando.has(id)) throw new ErroNaWiki(`grafo.yml: ${id} abre a si mesma`);
    visitando.add(id);
    const c = Math.max(-1, ...arestas.filter((a) => a.para === id).map((a) => coluna(a.de))) + 1;
    colunas.set(id, c);
    return c;
  };
  for (const id of nos.keys()) coluna(id);
  const { missaoInicial, atos } = w.campanha;
  if (missaoInicial && !nos.has(missaoInicial)) throw new ErroNaWiki(`campanha.yml: missaoInicial não existe: ${missaoInicial}`);
  const daAbertura = new Set(missaoInicial ? [missaoInicial] : []);
  for (const id of daAbertura) for (const a of arestas) if (a.de === id) daAbertura.add(a.para);
  const encostar = (id: string): number => {
    const seguintes = arestas.filter((a) => a.de === id);
    if (!daAbertura.has(id) && seguintes.length) colunas.set(id, Math.min(...seguintes.map((a) => encostar(a.para))) - 1);
    return colunas.get(id)!;
  };
  for (const id of nos.keys()) encostar(id);

  // Linha cheia que pula colunas ganha um ponto de passagem em cada uma, para não correr atrás de outra missão.
  type Ponto = { x: number; y: number };
  const grupos: No[][] = [];
  for (const n of nos.values()) (grupos[colunas.get(n.id)!] ??= []).push(n);
  const vagas: Ponto[][] = grupos.map((g) => [...g]);
  const vizinhos = new Map<Ponto, Ponto[]>();
  const unir = (a: Ponto, b: Ponto) => { for (const [p, q] of [[a, b], [b, a]] as const) vizinhos.set(p, [...(vizinhos.get(p) ?? []), q]); };
  for (const a of arestas) {
    let antes: Ponto = nos.get(a.de)!;
    if (!a.fraca) {
      a.via = [];
      for (let c = colunas.get(a.de)! + 1; c < colunas.get(a.para)!; c++) {
        const ponto = { x: c * COLUNA, y: 0 };
        a.via.push(ponto);
        vagas[c]!.push(ponto);
        unir(antes, ponto);
        antes = ponto;
      }
    }
    unir(antes, nos.get(a.para)!);
  }

  // Ordem na coluna: média das vizinhas, repetida até acomodar, para cruzar poucas linhas.
  const altura = (p: Ponto) => ("id" in p ? LINHA : 34);
  const total = (g: Ponto[]) => g.reduce((s, p) => s + altura(p), 0);
  const maior = Math.max(0, ...vagas.map(total));
  const centralizar = (g: Ponto[]) => {
    let y = (maior - total(g)) / 2;
    for (const p of g) { p.y = y + (altura(p) - LINHA) / 2; y += altura(p); }
  };
  vagas.forEach(centralizar);
  for (let volta = 0; volta < 40; volta++) {
    for (const g of volta % 2 ? vagas.toReversed() : vagas) {
      const peso = new Map(g.map((p) => {
        const v = vizinhos.get(p) ?? [];
        return [p, v.reduce((s, q) => s + q.y, 0) / (v.length || 1)];
      }));
      g.sort((a, b) => peso.get(a)! - peso.get(b)!);
      centralizar(g);
    }
  }
  for (const n of nos.values()) n.x = colunas.get(n.id)! * COLUNA;
  for (const p of vagas.flat()) p.y += TOPO;
  const titulos = grupos.flatMap((g, i) => {
    const ato = g[0]!.atos[0], nivel = niveis.get(g[0]!.id);
    const nome = ato !== grupos[i - 1]?.[0]!.atos[0] && atos.find((a) => a.numero === ato)?.nome;
    const texto = [nome, nivel && `Nível ${nivel}`].filter(Boolean).join(", ");
    return texto ? [{ x: i * COLUNA, texto }] : [];
  });
  return { nos: [...nos.values()], arestas, colunas: titulos, largura: Math.max(0, grupos.length * COLUNA - 48), altura: maior + TOPO };
}

/** Onde cada categoria se junta, de 0 a 1. As que não dizem ficam em volta do centro, que é de quem não tem categoria. */
function cantos(campanha: Campanha): Map<string, [number, number]> {
  const categorias = campanha.categorias.filter((c) => c.grafo);
  return new Map([[NEUTRA, [0.5, 0.5]], ...categorias.map(({ id, canto }, i): [string, [number, number]] => {
    const volta = (i / categorias.length) * 2 * Math.PI;
    return [id, canto ? [canto.x / 100, canto.y / 100] : [0.5 + 0.4 * Math.cos(volta), 0.5 + 0.4 * Math.sin(volta)]];
  })]);
}

function coresDaPagina(w: Wiki, p: Pagina, mapa: MapaDeMissoes): string[] {
  const { categoria, pai } = p.dados;
  const doPai = w.campanha.coresPorPai[pai ?? ""];
  if (doPai) return [...new Set(categoria === NEUTRA ? [doPai] : [categoria, doPai])];
  return mapa.personagens[p.slug] ?? daCategoria(w, categoria);
}

export function grafoDasPessoas(w: Wiki, mapa: MapaDeMissoes): Grafo {
  for (const slug of Object.keys(mapa.personagens)) w.achar(slug, "grafo.yml");
  const canto = cantos(w.campanha);
  const nos: No[] = [];
  const arestas: Aresta[] = [];
  const folga = Math.sqrt([...w.paginas.values()].filter((p) => ["pessoa", "sociedade", "lugar"].includes(p.dados.tipo)).length / 50);
  const largura = 1720 * folga, altura = 1420 * folga;
  const par = (a: string, b: string) => arestas.some((x) => (x.de === a && x.para === b) || (x.de === b && x.para === a));
  for (const p of w.paginas.values()) {
    const { titulo, categoria, atos, tipo, retrato } = p.dados;
    const pessoa = p instanceof Personagem;
    if (!pessoa && tipo !== "sociedade" && tipo !== "lugar") continue;
    // Pontos de partida em espiral ao redor do canto da categoria: a conta dá sempre o mesmo desenho.
    const [cx, cy] = canto.get(categoria)!, i = nos.length;
    nos.push({ id: p.slug, pagina: p.slug, titulo, cores: coresDaPagina(w, p, mapa), atos, tipo: pessoa ? "pessoa" : "lugar", imagem: retrato,
      x: cx * largura + Math.cos(i * 2.4) * (30 + i * 3), y: cy * altura + Math.sin(i * 2.4) * (30 + i * 3) });
    if (pessoa) for (const [rotulo, para] of p.dados.relacoes) arestas.push({ de: p.slug, para, rotulo });
  }
  for (const p of w.paginas.values()) {
    if (p.dados.tipo !== "sociedade" && p.dados.tipo !== "lugar") continue;
    for (const s of p.dados.elenco) if (!par(p.slug, s)) arestas.push({ de: s, para: p.slug, fraca: true });
    const fora = p.dados.tipo === "lugar" && p.dados.dentroDe;
    if (fora && !par(p.slug, fora)) arestas.push({ de: p.slug, para: fora, fraca: true });
  }
  const porId = new Map(nos.map((n) => [n.id, n]));
  const uteis = arestas.filter((a) => porId.has(a.de) && porId.has(a.para));
  const ligados = nos.filter((n) => uteis.some((a) => a.de === n.id || a.para === n.id));

  for (let passo = 0; passo < 600; passo++) {
    const calor = 1 - passo / 600;
    const forca = new Map(ligados.map((n) => {
      const [cx, cy] = canto.get(w.paginas.get(n.id)!.dados.categoria)!;
      return [n, { x: (cx * largura - n.x) * 0.018, y: (cy * altura - n.y) * 0.018 }];
    }));
    for (const [i, a] of ligados.entries()) {
      for (const b of ligados.slice(i + 1)) {
        const dx = a.x - b.x || 0.1, dy = (a.y - b.y) * 0.8 || 0.1, d = Math.hypot(dx, dy);
        const f = 14000 / (d * d) + (d < 180 ? (180 - d) * 0.6 : 0);
        forca.get(a)!.x += (dx / d) * f; forca.get(a)!.y += (dy / d) * f;
        forca.get(b)!.x -= (dx / d) * f; forca.get(b)!.y -= (dy / d) * f;
      }
    }
    for (const { de, para } of uteis) {
      const a = porId.get(de)!, b = porId.get(para)!;
      const d = Math.hypot(b.x - a.x, b.y - a.y) || 1, f = (d - 190) * 0.02;
      forca.get(a)!.x += ((b.x - a.x) / d) * f; forca.get(a)!.y += ((b.y - a.y) / d) * f;
      forca.get(b)!.x -= ((b.x - a.x) / d) * f; forca.get(b)!.y -= ((b.y - a.y) / d) * f;
    }
    for (const [n, f] of forca) {
      const m = Math.min(1, (40 * calor + 2) / (Math.hypot(f.x, f.y) || 1));
      n.x += f.x * m; n.y += f.y * m;
    }
  }
  const minX = Math.min(...ligados.map((n) => n.x)), minY = Math.min(...ligados.map((n) => n.y));
  for (const n of ligados) { n.x = Math.round(n.x - minX + 75); n.y = Math.round(n.y - minY + 55); }
  return { nos: ligados, arestas: uteis,
    largura: Math.max(0, ...ligados.map((n) => n.x)) + 75, altura: Math.max(0, ...ligados.map((n) => n.y)) + 100 };
}
