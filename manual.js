// ── Manual do sistema ─────────────────────────────────────────
// Texto fixo no index.html (#tab-manual). Aqui só tem a busca e o "Abrir todos".
(function () {
  // botão ? do topo: abre o manual
  const ajuda = document.getElementById('btn-ajuda');
  if (ajuda) ajuda.addEventListener('click', () => {
    const nav = document.querySelector('[data-tab="manual"]');
    if (nav) nav.click();
    document.getElementById('conteudo')?.scrollTo?.(0, 0);
    window.scrollTo(0, 0);
  });
  const lista = document.getElementById('manual-lista');
  if (!lista) return;
  const busca = document.getElementById('manual-busca');
  const btn = document.getElementById('manual-abrir-todos');
  const vazio = document.getElementById('manual-vazio');
  const cont = document.getElementById('manual-contagem');
  const itens = [...lista.querySelectorAll('details')];
  // busca sem diferenciar maiúsculas nem acentos ("agua" acha "água")
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  function filtrar() {
    const q = norm(busca.value).trim();
    let n = 0;
    itens.forEach(d => {
      const ok = !q || norm(d.textContent).includes(q);
      d.style.display = ok ? '' : 'none';
      if (ok) n++;
      if (q && ok) d.open = true;       // ao buscar, já abre o que combina
    });
    vazio.style.display = n ? 'none' : '';
    cont.textContent = q ? n + ' de ' + itens.length : '';
  }
  busca.addEventListener('input', filtrar);

  btn.addEventListener('click', () => {
    const abrir = itens.some(d => !d.open);
    itens.forEach(d => { if (d.style.display !== 'none') d.open = abrir; });
    btn.textContent = abrir ? 'Fechar todos' : 'Abrir todos';
  });
})();
