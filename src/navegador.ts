/** Roda no navegador, no fim de cada página. O gerador tira os tipos e grava como navegador.js. */
{
  interface Previa { t: string; r: string; i: string[] }
  const pegar = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  let dados: Record<string, Previa> = {};
  void fetch("previas.json").then((r) => r.json()).then((d) => { dados = d; });
  const previa = pegar("previa");
  const parado = matchMedia("(prefers-reduced-motion: reduce)");

  // --- Partículas do cabeçalho: a categoria escolhe o efeito pelo nome ------
  type Efeito = "folhas" | "brasas" | "bolhas" | "vento";
  interface Grao { x: number; y: number; z: number; fase: number }

  class Particulas {
    readonly #tela: HTMLCanvasElement;
    readonly #efeito: Efeito;
    readonly #graos: Grao[];
    #quadro = 0;

    constructor(tela: HTMLCanvasElement, efeito: Efeito) {
      this.#tela = tela;
      this.#efeito = efeito;
      this.#graos = Array.from({ length: efeito === "vento" ? 14 : 34 }, () => ({
        x: Math.random(), y: Math.random(), z: 0.35 + Math.random() * 0.65, fase: Math.random() * 6.28,
      }));
    }

    ligar() {
      const { clientWidth: w, clientHeight: h } = this.#tela;
      const dpr = Math.min(devicePixelRatio, 2);
      this.#tela.width = w * dpr;
      this.#tela.height = h * dpr;
      const c = this.#tela.getContext("2d")!;
      let antes = performance.now();
      const passo = (agora: number) => {
        const dt = Math.min((agora - antes) / 1000, 0.05);
        antes = agora;
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
        c.clearRect(0, 0, w, h);
        for (const g of this.#graos) this.#desenhar(c, g, w, h, agora / 1000, dt);
        this.#quadro = requestAnimationFrame(passo);
      };
      this.desligar();
      this.#quadro = requestAnimationFrame(passo);
    }

    desligar() { cancelAnimationFrame(this.#quadro); }

    #desenhar(c: CanvasRenderingContext2D, g: Grao, w: number, h: number, t: number, dt: number) {
      const vento = Math.sin(t * 0.8 + g.fase);
      const volta = (v: number) => (v < -0.08 ? 1.08 : v > 1.08 ? -0.08 : v);
      const x = g.x * w, y = g.y * h;
      c.globalAlpha = 0.25 + g.z * 0.55;
      if (this.#efeito === "brasas") {
        g.y = volta(g.y - dt * 0.11 * g.z); g.x = volta(g.x + vento * dt * 0.02);
        c.fillStyle = g.z > 0.7 ? "#ffd36b" : "#ff8a3c";
        c.globalAlpha *= 0.6 + 0.4 * Math.sin(t * 5 + g.fase);
        c.beginPath(); c.arc(x, y, 1 + g.z * 2.4, 0, 6.29); c.fill();
      } else if (this.#efeito === "bolhas") {
        g.y = volta(g.y - dt * 0.05 * g.z); g.x = volta(g.x + vento * dt * 0.01);
        c.strokeStyle = "#c9f0ff"; c.lineWidth = 1.5;
        c.beginPath(); c.arc(x, y, 2 + g.z * 7, 0, 6.29); c.stroke();
      } else if (this.#efeito === "vento") {
        g.x = volta(g.x + dt * 0.09 * g.z);
        c.strokeStyle = "#fff6d8"; c.lineWidth = 1.5; c.lineCap = "round";
        const l = 60 + g.z * 90;
        c.beginPath(); c.moveTo(x - l, y);
        c.quadraticCurveTo(x - l / 2, y + vento * 14, x, y);
        c.arc(x, y - 9, 9, 1.57, -2.4, true); c.stroke();
      } else {
        g.y = volta(g.y + dt * 0.05 * g.z); g.x = volta(g.x + dt * (0.03 + vento * 0.02));
        c.save(); c.translate(x, y); c.rotate(t * 0.7 * g.z + g.fase);
        c.fillStyle = g.z > 0.65 ? "#e9c25a" : "#8fc796";
        const s = 3 + g.z * 6;
        c.beginPath(); c.moveTo(-s, 0); c.quadraticCurveTo(0, -s * 0.8, s, 0); c.quadraticCurveTo(0, s * 0.8, -s, 0);
        c.fill(); c.restore();
      }
    }
  }

  const tela = document.querySelector<HTMLCanvasElement>("canvas[data-efeito]");
  const particulas = tela && !parado.matches ? new Particulas(tela, tela.dataset.efeito as Efeito) : undefined;
  particulas?.ligar();

  // --- Troca de página --------------------------------------------------------
  // Cada página é um arquivo: o voltar e a posição na página ficam por conta do navegador.
  // Aqui só o retrato clicado cresce até o lugar novo, onde o navegador sabe fazer isso.
  let clicada: HTMLImageElement | null = null;
  const batizar = (foto: HTMLElement | null, troca: ViewTransition | null) => {
    if (!foto || !troca) return;
    foto.style.viewTransitionName = "retrato";
    void troca.finished.finally(() => { foto.style.viewTransitionName = ""; });
  };
  addEventListener("pageswap", (e) => { batizar(clicada, e.viewTransition); clicada = null; });
  addEventListener("pagereveal", (e) => batizar(document.querySelector<HTMLElement>(".retrato img"), e.viewTransition));

  // O navegador pode remontar a página ao voltar. O que estava aberto nela volta também, antes da rolagem.
  const [chegada] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
  const voltou = chegada?.type === "back_forward" || chegada?.type === "reload";
  function lembrar<T>(nome: string, ler: () => T, devolver: (estado: T) => void) {
    const chave = `{{CHAVE}}/${nome}${location.pathname}`;
    try {
      const guardado = voltou && sessionStorage.getItem(chave);
      if (guardado) devolver(JSON.parse(guardado));
    } catch { /* sem armazenamento */ }
    addEventListener("pagehide", () => {
      try { sessionStorage.setItem(chave, JSON.stringify(ler())); } catch { /* sem armazenamento */ }
    });
  }
  const dobras = [...document.querySelectorAll<HTMLDetailsElement>("main details")];
  if (dobras.length) lembrar("dobras", () => dobras.map((d) => d.open), (abertas) => dobras.forEach((d, i) => { d.open = abertas[i]!; }));

  // --- Prévia ao passar o mouse -----------------------------------------------
  /** Põe retratos, nome e resumo de um link na caixa. Devolve falso se a página não tem prévia. */
  function preencher(caixa: HTMLElement, link: HTMLElement): boolean {
    const { p: pagina, r: resumo, nota } = link.dataset;
    // Missão sem página própria leva o resumo dela no link, não o da página que a contém.
    const p = resumo ? { t: link.textContent!, r: resumo, i: [] } : dados[pagina!];
    if (!p) return false;
    caixa.replaceChildren();
    if (p.i.length) {
      const fotos = document.createElement("span");
      fotos.append(...p.i.map((nome) => Object.assign(new Image(), { src: `retratos/${nome.endsWith(".svg") ? nome : `${nome}.webp`}`, alt: "" })));
      caixa.append(fotos);
    }
    caixa.className = p.i.length > 1 || p.i[0]?.startsWith("cenas/") ? "larga" : "";
    const texto = document.createElement("div");
    const nome = document.createElement("b");
    nome.textContent = p.t;
    texto.append(nome, p.r);
    if (nota) texto.append(Object.assign(document.createElement("small"), { textContent: nota }));
    caixa.append(texto);
    return true;
  }

  function abrirPrevia(link: HTMLElement) {
    // O grafo mostra a descrição na faixa de baixo, para não cobrir as ligações.
    previa.hidden = Boolean(link.matches(".cartoes>a, .completo>a") || link.closest(".elenco, .painel, .medalhoes, .grafo")) || !preencher(previa, link);
    if (previa.hidden) return;
    const r = link.getBoundingClientRect();
    if (link.closest(".menu")) {
      previa.style.left = `${r.right + 12}px`;
      previa.style.top = `${Math.max(8, Math.min(r.top, innerHeight - previa.offsetHeight - 8))}px`;
      return;
    }
    const acima = r.bottom + previa.offsetHeight + 12 > innerHeight;
    previa.style.left = `${Math.max(8, Math.min(r.left, innerWidth - previa.offsetWidth - 8))}px`;
    previa.style.top = `${acima ? r.top - previa.offsetHeight - 8 : r.bottom + 8}px`;
  }

  if (matchMedia("(hover: hover)").matches) {
    document.addEventListener("mouseover", (e) => {
      const link = (e.target as Element).closest<HTMLElement>("a[data-p]");
      if (link) abrirPrevia(link); else previa.hidden = true;
    });
    document.addEventListener("scroll", () => { previa.hidden = true; }, { passive: true, capture: true });
  }

  // --- Grafo ------------------------------------------------------------------
  function ligarGrafo(grafo: HTMLElement) {
    const nos = [...grafo.querySelectorAll<HTMLElement>("[data-no]")];
    const linhas = [...grafo.querySelectorAll<HTMLElement | SVGElement>("[data-de]")];
    const detalhe = pegar("detalhe");
    const dica = detalhe.textContent!;
    let foco: string | undefined;

    function destacar(id?: string) {
      if (id === foco) return;
      foco = id;
      const perto = new Set([id]);
      for (const l of linhas) {
        const { de, para } = l.dataset;
        const acesa = id !== undefined && (de === id || para === id);
        l.classList.toggle("acesa", acesa);
        if (acesa) perto.add(de).add(para);
        if (acesa && l instanceof HTMLElement) {
          // Lê-se "discípula de" acima da vizinha, ou "braço direito de" abaixo do nome de quem aponta para cá.
          const vizinha = nos.find((n) => n.dataset.no === (de === id ? para : de))!;
          l.style.left = vizinha.style.left;
          l.style.top = `${vizinha.offsetTop - 44 + (de === id ? -4 : vizinha.offsetHeight + 3)}px`;
          l.style.translate = `-50% ${de === id ? "-100%" : "0"}`;
        }
      }
      for (const n of nos) n.classList.toggle("perto", perto.has(n.dataset.no));
      grafo.classList.toggle("focado", id !== undefined);
      const no = nos.find((n) => n.dataset.no === id);
      if (!no || !preencher(detalhe, no)) { detalhe.className = ""; detalhe.textContent = dica; }
    }

    function filtrar() {
      const ligados = (campo: "ato" | "cor") => [...grafo.querySelectorAll<HTMLElement>(`.filtro[data-${campo}][aria-pressed=true]`)].map((b) => b.dataset[campo]!);
      const atos = ligados("ato"), cores = ligados("cor");
      const fora = new Set<string>();
      for (const n of nos) {
        const some = !n.dataset.cores!.split(" ").some((c) => c === "" || cores.includes(c)) || !n.dataset.atos!.split(" ").some((a) => a === "" || atos.includes(a));
        n.classList.toggle("fora", some);
        if (some) fora.add(n.dataset.no!);
      }
      for (const l of linhas) l.classList.toggle("fora", fora.has(l.dataset.de!) || fora.has(l.dataset.para!));
    }

    const filtros = [...grafo.querySelectorAll<HTMLElement>(".filtro")];
    function trocarMapa(mapa: string) {
      for (const b of grafo.querySelectorAll<HTMLElement>("button[data-mapa]")) b.setAttribute("aria-pressed", String(b.dataset.mapa === mapa));
      for (const s of grafo.querySelectorAll<HTMLElement>(".mapa")) s.hidden = s.dataset.mapa !== mapa;
    }
    let zoom = 1;
    function ampliar(novo: number) {
      zoom = Math.min(1.6, Math.max(0.4, novo));
      for (const t of grafo.querySelectorAll<HTMLElement>(".tela")) t.style.zoom = String(zoom);
    }
    grafo.addEventListener("click", (e) => {
      const botao = (e.target as Element).closest<HTMLElement>("button");
      if (!botao) return;
      const { mapa, zoom: passo } = botao.dataset;
      if (mapa) trocarMapa(mapa);
      else if (passo) ampliar(zoom + Number(passo) * 0.2);
      else {
        // Com tudo ligado, o primeiro clique isola a opção; ao desligar a última, tudo volta.
        const irmaos = [...botao.parentElement!.querySelectorAll<HTMLElement>(".filtro")];
        const ligado = (b: HTMLElement) => b.getAttribute("aria-pressed") === "true";
        if (irmaos.every(ligado)) irmaos.forEach((b) => b.setAttribute("aria-pressed", String(b === botao)));
        else botao.setAttribute("aria-pressed", String(!ligado(botao)));
        if (!irmaos.some(ligado)) irmaos.forEach((b) => b.setAttribute("aria-pressed", "true"));
        filtrar();
      }
    });
    const noDe = (e: Event) => (e.target as Element).closest<HTMLElement>("[data-no]")?.dataset.no;
    grafo.addEventListener("focusin", (e) => destacar(noDe(e)));
    if (matchMedia("(hover: hover)").matches) grafo.addEventListener("mouseover", (e) => destacar(noDe(e)));
    // No toque não há mouse: o primeiro toque mostra as ligações e o segundo abre a página.
    else grafo.addEventListener("click", (e) => {
      const id = noDe(e);
      if (id && grafo.dataset.tocado !== id) e.preventDefault();
      grafo.dataset.tocado = id ?? "";
      destacar(id);
    });

    const janela = () => grafo.querySelector<HTMLElement>(".mapa:not([hidden]) .janela")!;
    lembrar("grafo", () => ({
      mapa: grafo.querySelector<HTMLElement>("button[data-mapa][aria-pressed=true]")!.dataset.mapa!,
      zoom, filtros: filtros.map((b) => b.getAttribute("aria-pressed")!), x: janela().scrollLeft, y: janela().scrollTop,
    }), (e) => {
      trocarMapa(e.mapa);
      ampliar(e.zoom);
      filtros.forEach((b, i) => b.setAttribute("aria-pressed", e.filtros[i]!));
      filtrar();
      janela().scrollTo(e.x, e.y);
    });
    // Quem chega por um link já cai nos filtros, ou direto no mapa em tela estreita, com o grafo inteiro à vista.
    if (!voltou) grafo.querySelector(innerWidth > 860 ? ".controles" : ".mapa:not([hidden])")!.scrollIntoView();
  }
  const grafo = document.getElementById("grafo");
  if (grafo) ligarGrafo(grafo);

  // --- Busca --------------------------------------------------------------------
  const busca = pegar<HTMLDialogElement>("busca");
  const campo = busca.querySelector("input")!;
  const lista = busca.querySelector<HTMLElement>("[role=list]")!;
  // Tira só os acentos, uma letra por vez, para a posição continuar valendo no texto original.
  const simples = (t: string) => Array.from(t, (c) => c.normalize("NFD")[0]!.toLowerCase()).join("");
  let textos: { id: string; titulo: string; texto: string; t: string; c: string }[] | undefined;

  async function carregar() {
    const corpos: Record<string, string> = await (await fetch("textos.json")).json();
    textos = Object.entries(corpos).map(([id, texto]) => {
      const titulo = dados[id]?.t ?? id;
      return { id, titulo, texto, t: simples(titulo), c: simples(texto) };
    });
    procurar();
  }

  function procurar() {
    if (!textos) return;
    const q = simples(campo.value.trim());
    const nota = (p: { t: string; c: string }) => (p.t.startsWith(q) ? 3 : p.t.includes(q) ? 2 : p.c.includes(q) ? 1 : 0);
    const achadas = q.length < 2 ? [] : textos.map((p) => ({ p, n: nota(p) })).filter((x) => x.n).sort((a, b) => b.n - a.n);
    lista.replaceChildren(...achadas.slice(0, 40).map(({ p, n }) => {
      const a = document.createElement("a");
      a.href = `${p.id}.html`;
      a.setAttribute("role", "listitem");
      const nome = document.createElement("b");
      nome.textContent = p.titulo;
      a.append(nome);
      const i = p.c.indexOf(q);
      if (n > 1 || i < 0) a.append(dados[p.id]?.r ?? "");
      else {
        const marca = document.createElement("mark");
        marca.textContent = p.texto.slice(i, i + q.length);
        a.append(`${i > 50 ? "…" : ""}${p.texto.slice(Math.max(0, i - 50), i)}`, marca, `${p.texto.slice(i + q.length, i + q.length + 90)}…`);
      }
      return a;
    }));
    if (q.length > 1 && !achadas.length) lista.textContent = "Nenhuma página fala disso.";
  }
  const abrirBusca = () => { previa.hidden = true; busca.showModal(); campo.select(); if (!textos) void carregar(); };
  campo.addEventListener("input", procurar);
  campo.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    lista.querySelector("a")?.click();
  });
  busca.addEventListener("click", (e) => { if (e.target === busca || (e.target as Element).closest("a")) busca.close(); });
  document.addEventListener("keydown", (e) => {
    const digitando = (e.target as Element).closest?.("input, textarea");
    if ((e.key === "/" && !digitando) || (e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey))) { e.preventDefault(); if (!busca.open) abrirBusca(); }
  });

  // --- Marcas da ficha (fadiga e condições), guardadas neste navegador -----------
  const CHAVE = "{{CHAVE}}/marcas";
  let marcas = new Set<string>();
  try { marcas = new Set(JSON.parse(localStorage.getItem(CHAVE) ?? "[]")); } catch { /* sem armazenamento */ }
  const pintar = () => {
    for (const b of document.querySelectorAll<HTMLElement>("[data-marca]")) {
      b.setAttribute("aria-pressed", String(marcas.has(b.dataset.marca!)));
    }
  };
  const guardar = () => {
    pintar();
    try { localStorage.setItem(CHAVE, JSON.stringify([...marcas])); } catch { /* sem armazenamento */ }
  };

  async function copiar(botao: HTMLElement) {
    const caixa = botao.closest(".prompt, .copiavel")!;
    const rotulo = (botao.dataset.rotulo ??= botao.textContent!);
    for (const pre of caixa.querySelectorAll("pre")) pre.hidden = !pre.classList.contains(botao.dataset.copiar!);
    const texto = caixa.querySelector("pre:not([hidden])")!;
    try {
      await navigator.clipboard.writeText(texto.textContent!);
      botao.textContent = "Copiado";
    } catch {
      getSelection()!.selectAllChildren(texto);
      botao.textContent = "Selecionado: use Ctrl+C";
    }
    setTimeout(() => { botao.textContent = rotulo; }, 2500);
  }

  document.addEventListener("click", (e) => {
    const alvo = e.target as Element;
    const marca = alvo.closest<HTMLElement>("[data-marca]")?.dataset.marca;
    const limpar = alvo.closest<HTMLElement>("[data-limpar]")?.dataset.limpar;
    const botao = alvo.closest<HTMLElement>("[data-copiar]");
    if (marca) { if (!marcas.delete(marca)) marcas.add(marca); guardar(); }
    if (limpar) { for (const m of marcas) if (m.startsWith(`${limpar}/`)) marcas.delete(m); guardar(); }
    if (botao) void copiar(botao);
    if (alvo.closest("[data-buscar]")) abrirBusca();
    clicada = alvo.closest("a[data-p]")?.querySelector("img") ?? null;
  });

  let espera: ReturnType<typeof setTimeout>;
  addEventListener("resize", () => {
    clearTimeout(espera);
    espera = setTimeout(() => particulas?.ligar(), 200);
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden) particulas?.desligar(); else particulas?.ligar(); });
  // De volta pelo cache do navegador, a ficha pode ter mudado em outra aba.
  addEventListener("pageshow", (e) => {
    if (!e.persisted) return;
    try { marcas = new Set(JSON.parse(localStorage.getItem(CHAVE) ?? "[]")); } catch { /* sem armazenamento */ }
    pintar();
  });
  pintar();
}
