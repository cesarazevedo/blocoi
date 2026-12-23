// ── 📤 Compartilhar / ⬇️ Baixar imagem em todos os quadros de dados ──
// Os quadros que já têm esses botões ficam como estão. Nos demais, a imagem é
// montada na hora, com o que está na tela, no mesmo molde das outras imagens.
(() => {
  const FORA = '#tab-analises, #tab-tarefas, #tab-faq, #tab-manual, #tab-regimento';
  const limpo = s => (s || '').replace(/\s+/g, ' ').trim();
  const visivel = el => !!el && el.getClientRects().length > 0;

  function quadros() {
    return [...document.querySelectorAll('#conteudo .card, #conteudo .kpi-row, #conteudo .manut-lista, #caixa-card')]
      .filter(q => !q.closest(FORA)
        && !q.matches('.manut-card')                            // entra junto com a lista
        && !(q.matches('.card') && q.closest('#tab-receitas'))  // já tem botão acima da tabela
        && !q.querySelector('input:not([type=range]), select, textarea')
        && !/Compartilhar/.test([...q.querySelectorAll('button:not(.cp-btn)')].map(b => b.textContent).join(' ')));
  }

  function injetar() {
    quadros().forEach(q => {
      // nos cartões de números os botões ficam logo abaixo da fileira
      const jaTem = q.matches('.kpi-row, .manut-lista')
        ? q.nextElementSibling?.classList.contains('cp-acoes')
        : !!q.querySelector('.cp-acoes');
      if (jaTem || !q.children.length) return;
      const barra = document.createElement('div');
      barra.className = 'cp-acoes';
      [['📤 Compartilhar', true], ['⬇️ Baixar imagem', false]].forEach(([rotulo, compartilhar]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn-icon resumo-btn cp-btn';
        b.textContent = rotulo;
        b.addEventListener('click', () => entregar(q, compartilhar));
        barra.appendChild(b);
      });
      if (q.matches('.kpi-row, .manut-lista')) q.after(barra);
      else (q.id === 'caixa-card' ? q.querySelector('.caixa-left') : q).appendChild(barra);
    });
  }

  // ── Título da imagem, a partir do quadro ──
  function titulos(q) {
    const tela = q.closest('.tab-pane');
    const nomeTela = limpo(tela?.querySelector('.page-title h2')?.textContent);
    const subTela = limpo(tela?.querySelector('.page-title p')?.textContent);
    if (q.id === 'caixa-card') return ['Saldo em Caixa', subTela];
    if (q.matches('.kpi-row')) return [nomeTela, subTela];
    if (q.matches('.manut-lista')) return [nomeTela, limpo(q.previousElementSibling?.textContent)];
    const el = q.querySelector('.card-title');
    if (!el) return [nomeTela, subTela];
    const copia = el.cloneNode(true);
    copia.querySelectorAll('button, a').forEach(x => x.remove());
    const spans = [...copia.children].filter(x => x.tagName === 'SPAN');
    // alguns títulos vêm dentro de um <span>; nesse caso o último é o complemento
    const extra = spans.length && (copia.firstChild?.nodeType !== 3 || !limpo(copia.firstChild.textContent))
      ? spans.slice(1) : spans;
    const sub = limpo(extra.map(x => x.textContent).join(' '));
    extra.forEach(x => x.remove());
    return [limpo(copia.textContent) || nomeTela, sub && sub !== '—' ? sub : subTela];
  }

  // ── Linhas "nome ........ valor" ──
  function linhas(q) {
    const itens = [];
    const add = (e, d = '', nota = '') => { if (limpo(e) || limpo(nota)) itens.push({ e: limpo(e), d: limpo(d), nota: limpo(nota) }); };
    if (q.id === 'caixa-card') {
      add('Saldo em Caixa', document.getElementById('kpi-caixa').textContent, document.getElementById('kpi-caixa-sub').textContent);
      q.querySelectorAll('.caixa-item').forEach(i => add(i.children[0].textContent, i.children[1].textContent));
    } else if (q.matches('.kpi-row')) {
      q.querySelectorAll('.kpi-card').forEach(k => add(k.querySelector('.kpi-label')?.textContent,
        k.querySelector('.kpi-value')?.textContent, k.querySelector('.kpi-sub')?.textContent));
    } else if (q.querySelector('#gauge-adimplencia')) {
      add('Pagamentos em dia', document.getElementById('gauge-pct-label').textContent,
        document.getElementById('gauge-units-label').textContent);
    } else if (q.querySelector('#semestral-cards')) {
      [...q.querySelector('#semestral-cards').children].forEach(c => {
        const [ico, nome, valor, ...resto] = c.innerText.split('\n').map(limpo).filter(Boolean);
        add(`${ico || ''} ${nome || ''}`, valor, resto.join(' '));
      });
    } else if (q.querySelector('.comm-list')) {
      q.querySelectorAll('.comm-card').forEach(c => add(c.querySelector('.comm-card-title')?.textContent, '',
        c.querySelector('.comm-card-meta')?.textContent));
    } else if (q.matches('.manut-lista')) {
      if (!q.querySelector('.manut-card')) q.innerText.split('\n').forEach(t => add('', '', t));
      q.querySelectorAll('.manut-card').forEach(c => {
        const [nome, status] = c.querySelector('.manut-topo')?.children || [];
        add(nome?.textContent, '', [status, ...[...c.children].slice(1)].map(x => limpo(x?.textContent)).filter(Boolean).join(' · '));
      });
    } else {
      q.querySelectorAll('.top-desp-item').forEach(i => {
        const [nome, valor] = i.querySelector('.top-desp-header').children;
        add(nome.textContent, valor.textContent, i.querySelector('.top-desp-pct')?.textContent);
      });
      if (!itens.length) [...q.children].filter(c => !c.matches('.card-title, .cp-acoes'))
        .forEach(c => c.innerText.split('\n').forEach(t => add('', '', t)));
    }
    return itens;
  }

  function tabela(q) {
    const tb = q.querySelector('table');
    if (!tb) return null;
    const trs = [...tb.querySelectorAll('tr')].filter(tr => tr.style.display !== 'none');
    // célula unida (colspan) vira o texto + casas vazias (null), para as colunas não saírem do lugar
    let grade = trs.map(tr => [...tr.cells].flatMap(c => [limpo(c.innerText), ...Array(c.colSpan - 1).fill(null)]));
    const fora = new Set((grade[0] || []).map((t, i) => (/^carta$/i.test(t) ? i : -1)));
    grade = grade.map(l => l.filter((_, i) => !fora.has(i)));
    return {
      linhas: grade,
      cab: trs.map(tr => !!tr.closest('thead')),
      total: trs.map(tr => !!tr.closest('tfoot') || /total/i.test(tr.className + ' ' + (tr.cells[0]?.textContent || '')))
    };
  }

  // ── Desenho ──
  function cabecalho(ctx, W, H, titulo, sub) {
    anFundo(ctx, W, H, 240);
    anTexto(ctx, 'CONTROLE CONDOMINIAL', 50, 80, { size: 26, peso: 700, cor: 'rgba(255,255,255,.8)' });
    anTexto(ctx, titulo, 50, 156, { size: 52, peso: 700, cor: '#fff', maxW: W - 100 });
    if (sub) anTexto(ctx, sub, 50, 206, { size: 26, cor: 'rgba(255,255,255,.85)', maxW: W - 100 });
  }

  function rodape(ctx, W, H) {
    anTexto(ctx, `Valores da planilha de transparência do condomínio · gerado em ${anDataHora()}`,
      W / 2, H - 30, { size: 20, cor: '#4a5568', alinh: 'center', maxW: W - 100 });
  }

  function quebrar(ctx, texto, larg, fonte) {
    ctx.font = fonte;
    const out = [''];
    texto.split(' ').forEach(p => {
      const t = out[out.length - 1] ? `${out[out.length - 1]} ${p}` : p;
      if (ctx.measureText(t).width > larg && out[out.length - 1]) out.push(p); else out[out.length - 1] = t;
    });
    return out.filter(Boolean);
  }

  function imagemLinhas(itens, titulo, sub) {
    const W = 1080, fam = "'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
    const cv = document.createElement('canvas');
    let ctx = cv.getContext('2d');
    const blocos = (itens.length ? itens : [{ e: 'Sem dados neste período', d: '', nota: '' }]).map(i => {
      const nome = i.e ? quebrar(ctx, i.e, i.d ? 520 : 900, `700 32px ${fam}`) : [];
      const nota = i.nota ? quebrar(ctx, i.nota, 900, `400 25px ${fam}`) : [];
      return { ...i, nome, nota, h: 44 + Math.max(nome.length, i.d ? 1 : 0) * 42 + nota.length * 34 };
    });
    cv.width = W; cv.height = 270 + blocos.reduce((s, b) => s + b.h + 18, 0) + 100;
    ctx = cv.getContext('2d');
    cabecalho(ctx, W, cv.height, titulo, sub);
    let y = 270;
    blocos.forEach(b => {
      anCartao(ctx, 30, y, W - 60, b.h, 24);
      b.nome.forEach((t, i) => anTexto(ctx, t, 70, y + 54 + i * 42, { size: 32, peso: 700 }));
      if (b.d) anTexto(ctx, b.d, W - 70, y + 56, { size: 38, peso: 700, cor: /-\s?\d|R\$ -/.test(b.d) ? '#c53053' : '#4338ca', alinh: 'right', maxW: 360 });
      const topoNota = y + 22 + Math.max(b.nome.length, b.d ? 1 : 0) * 42 + 34;
      b.nota.forEach((t, i) => anTexto(ctx, t, 70, topoNota + i * 34, { size: 25, cor: '#4a5568' }));
      y += b.h + 18;
    });
    rodape(ctx, W, cv.height);
    return cv;
  }

  function imagemTabela({ linhas: grade, cab, total }, titulo, sub) {
    const fam = "'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
    const cv = document.createElement('canvas');
    let ctx = cv.getContext('2d');
    ctx.font = `700 22px ${fam}`;
    const nCols = Math.max(...grade.map(l => l.length));
    const larg = Array.from({ length: nCols }, (_, c) => Math.min(430,
      Math.max(60, ...grade.map(l => (l[c] && l[c + 1] !== null ? ctx.measureText(l[c]).width : 0))) + 28));
    const soma = larg.reduce((a, b) => a + b, 0);
    const W = Math.max(1080, Math.ceil(soma) + 100), folga = (W - 100 - soma) / nCols;
    const linH = 56;
    cv.width = W; cv.height = 270 + grade.length * linH + 40 + 100;
    ctx = cv.getContext('2d');
    cabecalho(ctx, W, cv.height, titulo, sub);
    anCartao(ctx, 30, 270, W - 60, grade.length * linH + 40, 24);
    const numero = t => /^[-+−–=]?\s*(R\$|\d)/.test(t);
    const direita = Array.from({ length: nCols }, (_, c) => c > 0 &&
      grade.filter((l, i) => !cab[i] && numero(l[c] || '')).length > grade.length / 3);
    grade.forEach((l, i) => {
      const y = 290 + i * linH;
      if (cab[i] || total[i] || i % 2) { ctx.fillStyle = total[i] ? '#edf2f7' : '#f7fafc'; anRR(ctx, 42, y, W - 84, linH, 10); ctx.fill(); }
      let x = 50;
      l.forEach((t, c) => {
        if (t === null) return; // já coberta pela célula unida à esquerda
        let w = larg[c] + folga, n = c + 1;
        while (l[n] === null) w += larg[n++] + folga;
        const dir = n === c + 1 && direita[c];
        anTexto(ctx, cab[i] ? t.toUpperCase() : t, dir ? x + w - 12 : x + 12, y + 36, {
          size: cab[i] ? 19 : 22, peso: cab[i] || total[i] || c === 0 ? 700 : 400,
          cor: cab[i] ? '#4a5568' : /aberto/i.test(t) ? '#c53053' : t === '✓' ? '#1c7a4a' : '#1a202c',
          alinh: dir ? 'right' : 'left', maxW: w - 20 });
        x += w;
      });
    });
    rodape(ctx, W, cv.height);
    return cv;
  }

  function montar(q) {
    const [titulo, sub] = titulos(q);
    const grafico = [...q.querySelectorAll('canvas')]
      .find(c => !['gauge-adimplencia', 'sparkline-caixa'].includes(c.id) && visivel(c));
    if (grafico) return anImagemGrafico(grafico, titulo, sub);
    const t = tabela(q);
    if (t && t.linhas.length) return imagemTabela(t, titulo, sub);
    return imagemLinhas(linhas(q), titulo, sub);
  }

  async function entregar(q, compartilhar) {
    try {
      const [titulo] = titulos(q);
      const nome = (titulo.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
        .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'resumo') + '.png';
      const blob = await new Promise(res => montar(q).toBlob(res, 'image/png'));
      const file = new File([blob], nome, { type: 'image/png' });
      if (compartilhar && navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: titulo }); return; }
        catch (e) { if (e.name === 'AbortError') return; }
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = nome;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch (e) { alert('Não foi possível gerar a imagem: ' + e.message); }
  }

  // As telas são redesenhadas quando os dados mudam: recoloca os botões quando preciso
  let espera;
  new MutationObserver(() => { clearTimeout(espera); espera = setTimeout(injetar, 150); })
    .observe(document.getElementById('conteudo'), { childList: true, subtree: true });
  injetar();
})();
