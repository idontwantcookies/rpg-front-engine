/** Roda no navegador, logo depois do menu lateral e antes do conteúdo, para a página não piscar. */
{
  const menu = document.getElementById("menu")!;
  const grupos = [...menu.querySelectorAll("details")];
  const atual = menu.querySelector<HTMLElement>("[aria-current]");
  const CHAVE = "{{CHAVE}}/menu";

  // Endereços antigos, de quando a wiki era uma página só: #slug e #slug/secao.
  const RENOMEADAS: Record<string, string> = {/* renomeadas, de campanha.yml */};
  const seguirAntigo = () => {
    const alvo = decodeURIComponent(location.hash.slice(1));
    if (!alvo || document.getElementById(alvo)) return;
    const [slug, secao] = alvo.split("/");
    const link = menu.querySelector(`a[data-p="${CSS.escape(RENOMEADAS[slug!] ?? slug!)}"]`);
    if (link && link !== atual) location.replace(link.getAttribute("href")! + (secao ? `#${secao}` : ""));
  };
  addEventListener("hashchange", seguirAntigo);
  seguirAntigo();

  /** Põe a página atual à vista, sem mexer na rolagem da página. */
  const mostrarAtual = () => {
    if (!atual) return;
    const m = menu.getBoundingClientRect(), a = atual.getBoundingClientRect();
    if (a.top < m.top || a.bottom > m.bottom) menu.scrollTop += a.top - m.top - m.height / 2;
  };
  try {
    const { abertos, y } = JSON.parse(sessionStorage.getItem(CHAVE) ?? '{"abertos":[],"y":0}') as { abertos: number[]; y: number };
    grupos.forEach((g, i) => { g.open ||= abertos.includes(i); });
    menu.scrollTop = y;
  } catch { /* sem armazenamento */ }
  mostrarAtual();
  menu.addEventListener("toggle", (e) => { if (e.target === menu) mostrarAtual(); });
  addEventListener("pagehide", () => {
    try { sessionStorage.setItem(CHAVE, JSON.stringify({ abertos: grupos.flatMap((g, i) => (g.open ? i : [])), y: menu.scrollTop })); } catch { /* sem armazenamento */ }
    if (menu.matches(":popover-open")) menu.hidePopover();
  });
}
