// ── Análises (big data) ───────────────────────────────────────
// Aba "Análises": cruza TODOS os anos da planilha pra achar padrões.
//
// REGRA DE OURO: tudo aqui é AGREGADO e ANÔNIMO.
// Nenhum número ou nome de unidade aparece em nenhum lugar desta aba
// (só percentuais do condomínio inteiro e categorias de despesa).
// Isso é proposital, pra não expor nem apontar ninguém.

let anToken = 0;

// Junta as receitas de todos os anos disponíveis: { 2024: [...], 2025: [...], ... }
async function anCarregarReceitas(forcar) {
  const anos = [...document.getElementById('sel-ano').options].map(o => parseInt(o.value));
  const out = {};
  await Promise.all(anos.map(async y => {
    if (y === anoSel) { out[y] = dadosReceitas; return; }
    if (dadosAnosAnteriores[y]) { out[y] = dadosAnosAnteriores[y]; return; }
    try {
      if (forcar) localStorage.removeItem(cacheKey(`Receitas ${y}`));
      out[y] = parseReceitas(await fetchSheetCached(`Receitas ${y}`));
    } catch (e) { /* ano sem dados: ignora */ }
  }));
  return out;
}

// % de pagamentos em dia de um mês (null = ainda não venceu / sem dados)
function anPctMes(unidades, mes, ano) {
  if (!unidades || !unidades.some(r => r.valores.some(v => v > 0))) return null; // ano sem lançamentos
  if (!mesVencido(mes, ano)) return null;
  const base = unidades.filter(r => !(r.isentos && r.isentos[mes]));
  if (!base.length) return null;
  return base.filter(r => unidadePaga(r, mes, ano)).length / base.length * 100;
}

const anMedia = arr => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null;
const anPct = v => Math.round(v) + '%';

function anDespesas(ano, ateMes = 11) {
  return dadosDespesas.filter(d =>
    d.dataParts && d.dataParts.length >= 3 &&
    parseInt(d.dataParts[2]) === ano && parseInt(d.dataParts[1]) - 1 <= ateMes);
}

function anPorCategoria(lista) {
  const m = {};
  lista.forEach(d => {
    const c = (d.categoria || '').trim() || 'Outros';
    m[c] = (m[c] || 0) + d.valor;
  });
  return m;
}

// ── Mapa de calor: meses × anos ───────────────────────────────
function anRenderHeatmap(anosData) {
  const anos = Object.keys(anosData).map(Number).sort((a, b) => b - a);
  const grade = {}; // grade[ano][mes] = pct|null
  anos.forEach(y => { grade[y] = MESES.map((_, m) => anPctMes(anosData[y], m, y)); });

  const cor = p => `hsl(${Math.round(p * 1.2)}, 58%, 36%)`; // 0% vermelho → 100% verde

  const cel = (p, y, m) => p === null
    ? `<td class="hm-cell hm-empty" title="${MESES_FULL[m]}/${y}: ainda sem dados">–</td>`
    : `<td class="hm-cell" style="background:${cor(p)}" title="${MESES_FULL[m]}/${y}: ${anPct(p)} dos pagamentos em dia">${anPct(p)}</td>`;

  const linhas = anos.map(y => {
    const m = anMedia(grade[y].filter(p => p !== null));
    return `<tr><th scope="row">${y}</th>${grade[y].map((p, i) => cel(p, y, i)).join('')}
      <td class="hm-cell hm-media">${m === null ? '–' : anPct(m)}</td></tr>`;
  });

  const medias = MESES.map((_, m) => anMedia(anos.map(y => grade[y][m]).filter(p => p !== null)));
  const mediaGeral = anMedia(medias.filter(p => p !== null));
  linhas.push(`<tr class="hm-total"><th scope="row">Média</th>${
    medias.map(p => p === null
      ? '<td class="hm-cell hm-empty">–</td>'
      : `<td class="hm-cell hm-media">${anPct(p)}</td>`).join('')
  }<td class="hm-cell hm-media">${mediaGeral === null ? '–' : anPct(mediaGeral)}</td></tr>`);

  document.getElementById('an-heatmap').innerHTML =
    `<table class="hm-table"><thead><tr><th></th>${MESES.map(m => `<th>${m}</th>`).join('')}<th>Ano</th></tr></thead>
     <tbody>${linhas.join('')}</tbody></table>`;

  anGradeAtual = grade;
  return grade;
}

// ── Mapa de calor em IMAGEM (mesmo jeito do resumo do mês) ────
let anGradeAtual = null;

function anHeatmapCanvas() {
  const grade = anGradeAtual;
  if (!grade) return null;
  const anos = Object.keys(grade).map(Number).sort((a, b) => b - a);
  if (!anos.length) return null;

  const W = 1080, P = 50, rotW = 90, gap = 6, cabH = 80, linH = 64;
  const colW = (W - 2 * P - rotW - 13 * gap) / 13; // 12 meses + coluna "Ano"
  const tabY = 300;
  const H = tabY + 50 + (anos.length + 1) * (linH + gap) + 200;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const cinza = '#4a5568';
  const cor = p => `hsl(${Math.round(p * 1.2)}, 58%, 36%)`;

  anFundo(ctx, W, H, 240);
  anTexto(ctx, 'CONTROLE CONDOMINIAL', P, 80, { size: 26, peso: 700, cor: 'rgba(255,255,255,.8)' });
  anTexto(ctx, 'Mapa de calor da adimplência', P, 156, { size: 56, peso: 700, cor: '#fff', maxW: W - 2 * P });
  anTexto(ctx, '% de pagamentos em dia, por mês e ano', P, 206, { size: 26, cor: 'rgba(255,255,255,.85)' });

  // fundo branco do cartão
  anCartao(ctx, 30, tabY - 20, W - 60, H - tabY - 160);

  const x0 = P + rotW;
  const xCol = i => x0 + i * (colW + gap);
  const rotulos = [...MESES, 'Ano'];
  rotulos.forEach((r, i) => anTexto(ctx, r, xCol(i) + colW / 2, tabY + 40, { size: 22, peso: 700, cor: cinza, alinh: 'center' }));

  const celula = (txt, x, y, fundo, corTxt, borda) => {
    ctx.fillStyle = fundo; anRR(ctx, x, y, colW, linH, 8); ctx.fill();
    if (borda) { ctx.strokeStyle = '#cbd5e0'; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); anRR(ctx, x, y, colW, linH, 8); ctx.stroke(); ctx.setLineDash([]); }
    anTexto(ctx, txt, x + colW / 2, y + linH / 2 + 8, { size: 22, peso: 700, cor: corTxt, alinh: 'center' });
  };
  const vazio = (x, y) => celula('–', x, y, '#f7fafc', '#a0aec0', true);
  const media = (p, x, y) => p === null ? vazio(x, y) : celula(anPct(p), x, y, '#edf2f7', '#1a202c', false);

  anos.forEach((ano, r) => {
    const y = tabY + 60 + r * (linH + gap);
    anTexto(ctx, String(ano), x0 - 14, y + linH / 2 + 8, { size: 24, peso: 700, cor: '#1a202c', alinh: 'right' });
    grade[ano].forEach((p, m) => p === null ? vazio(xCol(m), y) : celula(anPct(p), xCol(m), y, cor(p), '#fff', false));
    media(anMedia(grade[ano].filter(p => p !== null)), xCol(12), y);
  });

  const yMed = tabY + 60 + anos.length * (linH + gap) + 10;
  anTexto(ctx, 'Média', x0 - 14, yMed + linH / 2 + 8, { size: 24, peso: 700, cor: '#1a202c', alinh: 'right' });
  const medias = MESES.map((_, m) => anMedia(anos.map(y => grade[y][m]).filter(p => p !== null)));
  medias.forEach((p, m) => media(p, xCol(m), yMed));
  media(anMedia(medias.filter(p => p !== null)), xCol(12), yMed);

  // legenda
  const ly = yMed + linH + 50;
  const lg = ctx.createLinearGradient(P + 60, 0, P + 360, 0);
  for (let i = 0; i <= 10; i++) lg.addColorStop(i / 10, cor(i * 10));
  anTexto(ctx, '0%', P, ly + 16, { size: 22, cor: cinza });
  ctx.fillStyle = lg; anRR(ctx, P + 60, ly, 300, 20, 10); ctx.fill();
  anTexto(ctx, '100%', P + 376, ly + 16, { size: 22, cor: cinza });
  anTexto(ctx, 'Mais verde = mais gente pagou em dia · prazo: dia 10 do mês seguinte', P, ly + 64, { size: 22, cor: cinza, maxW: W - 2 * P });
  anTexto(ctx, `Valores da planilha de transparência do condomínio · gerado em ${anDataHora()}`,
    W / 2, H - 30, { size: 20, cor: cinza, alinh: 'center', maxW: W - 2 * P });
  return cv;
}

async function anHeatmapBlob() {
  const cv = anHeatmapCanvas();
  return cv ? new Promise(res => cv.toBlob(res, 'image/png')) : null;
}

async function anHeatmapBaixar() {
  const blob = await anHeatmapBlob();
  if (!blob) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'mapa-calor-adimplencia.png';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

async function anHeatmapCompartilhar() {
  const blob = await anHeatmapBlob();
  if (!blob) return;
  const file = new File([blob], 'mapa-calor-adimplencia.png', { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Mapa de calor da adimplência' }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  anHeatmapBaixar();
}

document.getElementById('btn-heatmap-baixar')?.addEventListener('click', anHeatmapBaixar);
document.getElementById('btn-heatmap-compartilhar')?.addEventListener('click', anHeatmapCompartilhar);

// ── Aba Receitas em IMAGEM (mesmo molde do mapa de calor) ─────
// Desenha o que está na tela: grade Unidade × Mês (todos os meses)
// ou lista (um mês só), respeitando os filtros escolhidos.
function recCompCanvas() {
  const filMes = parseInt(document.getElementById('fil-rec-mes').value);
  const visiveis = new Set((linhasReceitasCSV || []).map(r => r.unidade));
  const lista = dadosReceitas.filter(r => visiveis.has(r.unidade));
  if (!lista.length) return null;

  const grade = filMes === -1;
  const W = grade ? 1600 : 1080, P = 50, gap = 6, linH = grade ? 58 : 64, tabY = 300;
  const cinza = '#4a5568';
  const nCols = grade ? 14 : 4;                       // unid + 12 meses + total | unid, mês, valor, status
  const linhas = lista.length + (grade ? 1 : 0);      // grade tem linha de total
  const H = tabY + 70 + linhas * (linH + gap) + 150;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');

  const mesLabel = `${MESES_FULL[mesSel]}/${anoSel}`;
  const filStatus = document.getElementById('fil-rec-status').value;
  const nomeSt = { pago: 'pagos', aberto: 'em aberto', isento: 'isentos' };

  anFundo(ctx, W, H, 240);
  anTexto(ctx, 'CONTROLE CONDOMINIAL', P, 80, { size: 26, peso: 700, cor: 'rgba(255,255,255,.8)' });
  anTexto(ctx, `Receitas ${grade ? anoSel : MESES_FULL[filMes] + '/' + anoSel}`, P, 156, { size: 56, peso: 700, cor: '#fff', maxW: W - 2 * P });
  anTexto(ctx, grade ? `Arrecadação por unidade e mês${filStatus ? ' · só ' + nomeSt[filStatus] : ''} · valores em R$`
                     : `Arrecadação por unidade${filStatus ? ' · só ' + nomeSt[filStatus] : ''}`,
    P, 206, { size: 26, cor: 'rgba(255,255,255,.85)', maxW: W - 2 * P });

  anCartao(ctx, 30, tabY - 20, W - 60, H - tabY - 100);

  const sem = v => moeda(v).replace(/^R\$\s*/, '');
  const caixa = (txt, x, y, w, fundo, corTxt, opc = {}) => {
    if (fundo) { ctx.fillStyle = fundo; anRR(ctx, x, y, w, linH, 8); ctx.fill(); }
    anTexto(ctx, txt, opc.alinh === 'left' ? x + 12 : x + w / 2, y + linH / 2 + 8,
      { size: opc.size || 21, peso: opc.peso || 400, cor: corTxt, alinh: opc.alinh || 'center', maxW: w - 12, ...(opc.extra || {}) });
  };

  if (grade) {
    const unW = 110, colW = (W - 2 * P - unW - 13 * gap) / 13;
    const xCol = i => P + unW + gap + i * (colW + gap);
    caixa('Unid.', P, tabY, unW, null, cinza, { peso: 700, alinh: 'left' });
    [...MESES, 'Total'].forEach((m, i) => caixa(m.toUpperCase(), xCol(i), tabY, colW, null, i === mesSel ? '#667eea' : cinza, { peso: 700, size: 20 }));
    const totMes = MESES.map(() => 0);
    lista.forEach((r, ri) => {
      const y = tabY + 60 + ri * (linH + gap);
      caixa(nomUnidade(r.unidade), P, y, unW, null, '#1a202c', { peso: 700, alinh: 'left', size: 24 });
      MESES.forEach((_, mi) => {
        const v = r.valores[mi]; totMes[mi] += v;
        if (v > 0) caixa(sem(v), xCol(mi), y, colW, '#e6f4ec', '#1a202c');
        else if (r.isentos && r.isentos[mi]) caixa('isento', xCol(mi), y, colW, '#f1f3f6', '#718096', { extra: {} });
        else if (mesAjustado(r.unidade, anoSel, mi)) caixa('✓', xCol(mi), y, colW, '#e6f4ec', '#1a202c', { size: 26 });
        else caixa('', xCol(mi), y, colW, '#f7fafc', cinza);
      });
      caixa(sem(r.valores.reduce((a, b) => a + b, 0)), xCol(12), y, colW, '#edf2f7', '#1a202c', { peso: 700 });
    });
    const yT = tabY + 60 + lista.length * (linH + gap) + 6;
    caixa('Total', P, yT, unW, null, '#1a202c', { peso: 700, alinh: 'left', size: 24 });
    totMes.forEach((v, mi) => caixa(v > 0 ? sem(v) : '', xCol(mi), yT, colW, '#edf2f7', '#1a202c', { peso: 700 }));
    caixa(sem(totMes.reduce((a, b) => a + b, 0)), xCol(12), yT, colW, '#667eea', '#fff', { peso: 700 });
  } else {
    const cols = [P, P + 190, P + 450, P + 700];
    ['UNIDADE', 'MÊS', 'VALOR', 'STATUS'].forEach((t, i) => anTexto(ctx, t, cols[i] + 12, tabY + 40, { size: 22, peso: 700, cor: cinza }));
    const nomeS = { pago: 'Pago', isento: 'Isento', aberto: 'Em aberto' };
    const corS = { pago: ['#e6f4ec', '#1c7a4a'], isento: ['#f1f3f6', '#718096'], aberto: ['#fde8ec', '#c53053'] };
    lista.forEach((r, ri) => {
      const y = tabY + 60 + ri * (linH + gap);
      const v = r.valores[filMes];
      const isento = r.isentos && r.isentos[filMes];
      const ajuste = v === 0 && !isento && mesAjustado(r.unidade, anoSel, filMes);
      const st = v > 0 || ajuste ? 'pago' : isento ? 'isento' : 'aberto';
      ctx.fillStyle = ri % 2 ? '#fff' : '#f7fafc'; anRR(ctx, P, y, W - 2 * P, linH, 8); ctx.fill();
      anTexto(ctx, nomUnidade(r.unidade), cols[0] + 12, y + linH / 2 + 8, { size: 24, peso: 700 });
      anTexto(ctx, MESES[filMes], cols[1] + 12, y + linH / 2 + 8, { size: 24 });
      anTexto(ctx, v > 0 ? moeda(v) : '—', cols[2] + 12, y + linH / 2 + 8, { size: 24 });
      ctx.fillStyle = corS[st][0]; anRR(ctx, cols[3], y + 8, 250, linH - 16, 14); ctx.fill();
      anTexto(ctx, st === 'pago' && ajuste ? 'Pago (comprovante)' : nomeS[st], cols[3] + 125, y + linH / 2 + 8,
        { size: 21, peso: 700, cor: corS[st][1], alinh: 'center', maxW: 230 });
    });
  }

  anTexto(ctx, `Valores da planilha de transparência do condomínio · gerado em ${anDataHora()}`,
    W / 2, H - 30, { size: 20, cor: cinza, alinh: 'center', maxW: W - 2 * P });
  return cv;
}

async function recCompBlob() {
  const cv = recCompCanvas();
  return cv ? new Promise(res => cv.toBlob(res, 'image/png')) : null;
}

async function recCompBaixar(blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `receitas-${anoSel}.png`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

async function recCompartilhar() {
  const blob = await recCompBlob();
  if (!blob) { alert('Não há receitas para compartilhar com esses filtros.'); return; }
  const file = new File([blob], `receitas-${anoSel}.png`, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: `Receitas ${anoSel}` }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  recCompBaixar(blob);
}

document.getElementById('btn-rec-compartilhar')?.addEventListener('click', recCompartilhar);

// ── Insights automáticos (sempre sobre o condomínio inteiro) ──
function anGerarInsights(anosData, grade) {
  const out = [];
  const add = (tone, ico, html) => out.push({ tone, ico, html });
  const hoje = new Date();
  const anoAtual = hoje.getFullYear();
  const fimMes = hoje.getMonth() - 1; // último mês "fechado" do ano corrente

  // Linha do tempo de adimplência (só meses que já venceram e têm dados)
  const serie = [];
  Object.keys(grade).map(Number).sort((a, b) => a - b).forEach(y =>
    grade[y].forEach((p, m) => { if (p !== null) serie.push({ y, m, p }); }));

  if (serie.length) {
    const ult = serie[serie.length - 1];
    const antes = serie.slice(0, -1).map(s => s.p);
    const mediaHist = anMedia(antes);
    if (mediaHist !== null) {
      const dif = ult.p - mediaHist;
      const tom = dif >= 3 ? 'good' : dif <= -3 ? 'warn' : 'info';
      const cmp = dif >= 3 ? 'acima da' : dif <= -3 ? 'abaixo da' : 'em linha com a';
      add(tom, dif >= 3 ? '📈' : dif <= -3 ? '📉' : '➖',
        `Em <strong>${MESES_FULL[ult.m]}/${ult.y}</strong>, <strong>${anPct(ult.p)}</strong> dos pagamentos esperados foram feitos — ${cmp} média histórica (${anPct(mediaHist)}).`);
    }
  }

  if (serie.length >= 6) {
    const rec = anMedia(serie.slice(-3).map(s => s.p));
    const ant = anMedia(serie.slice(-6, -3).map(s => s.p));
    const dif = rec - ant;
    if (Math.abs(dif) >= 3) {
      add(dif > 0 ? 'good' : 'warn', dif > 0 ? '🌱' : '⚠️',
        `Nos <strong>últimos 3 meses</strong> a adimplência média foi <strong>${anPct(rec)}</strong>, ${dif > 0 ? 'melhor' : 'pior'} que nos 3 meses anteriores (${anPct(ant)}).`);
    }
  }

  // Sequência de meses 100% em dia
  let seq = 0;
  for (let i = serie.length - 1; i >= 0 && serie[i].p >= 99.99; i--) seq++;
  if (seq >= 3) add('good', '🎉', `<strong>${seq} meses seguidos</strong> com 100% dos pagamentos em dia. Parabéns, moradores!`);

  // Sazonalidade: qual mês costuma ser o mais difícil
  const porMes = MESES.map((_, m) => {
    const v = Object.keys(grade).map(y => grade[y][m]).filter(p => p !== null);
    return { m, n: v.length, media: anMedia(v) };
  }).filter(x => x.n >= 2);
  if (porMes.length >= 4) {
    const pior = porMes.reduce((a, b) => (b.media < a.media ? b : a));
    const melhor = porMes.reduce((a, b) => (b.media > a.media ? b : a));
    if (melhor.media - pior.media >= 5) {
      add('info', '🗓️',
        `Olhando todos os anos, <strong>${MESES_FULL[pior.m]}</strong> costuma ser o mês com mais atrasos (média ${anPct(pior.media)}) e <strong>${MESES_FULL[melhor.m]}</strong> o mais tranquilo (${anPct(melhor.media)}). Vale um lembrete antes de ${MESES_FULL[pior.m]}.`);
    }
  }

  // Despesas: ano corrente vs mesmo período do ano passado (só meses fechados)
  if (fimMes >= 0) {
    const cur = anDespesas(anoAtual, fimMes), prev = anDespesas(anoAtual - 1, fimMes);
    const tCur = cur.reduce((s, d) => s + d.valor, 0), tPrev = prev.reduce((s, d) => s + d.valor, 0);
    const periodo = fimMes === 0 ? MESES_FULL[0] : `${MESES[0]} a ${MESES[fimMes]}`;
    if (tCur > 0 && tPrev > 0) {
      const dif = (tCur - tPrev) / tPrev * 100;
      const tom = dif <= -3 ? 'good' : dif >= 10 ? 'warn' : 'info';
      const cmp = Math.abs(dif) < 3 ? 'praticamente o mesmo valor que' : `${Math.abs(dif).toFixed(0)}% ${dif < 0 ? 'a menos' : 'a mais'} que`;
      add(tom, dif <= -3 ? '💚' : dif >= 10 ? '💸' : '⚖️',
        `De <strong>${periodo}/${anoAtual}</strong> o condomínio gastou <strong>${moeda(tCur)}</strong>, ${cmp} no mesmo período de ${anoAtual - 1} (${moeda(tPrev)}).`);

      // Categorias que mais mudaram
      const cC = anPorCategoria(cur), cP = anPorCategoria(prev);
      const variacoes = Object.keys(cC).filter(c => cP[c] > 0)
        .map(c => ({ c, dif: cC[c] - cP[c], pct: (cC[c] - cP[c]) / cP[c] * 100 }));
      const sobe = variacoes.filter(v => v.dif > 0 && v.pct >= 10).sort((a, b) => b.dif - a.dif)[0];
      const cai = variacoes.filter(v => v.dif < 0 && v.pct <= -10).sort((a, b) => a.dif - b.dif)[0];
      if (sobe) add('warn', '🔺', `A categoria que mais subiu foi <strong>${escHtml(sobe.c)}</strong>: +${sobe.pct.toFixed(0)}% (${moeda(sobe.dif)} a mais) em relação ao mesmo período de ${anoAtual - 1}.`);
      if (cai) add('good', '🔻', `A categoria que mais caiu foi <strong>${escHtml(cai.c)}</strong>: ${cai.pct.toFixed(0)}% (${moeda(-cai.dif)} a menos) em relação ao mesmo período de ${anoAtual - 1}.`);
    }

    // Cobertura: quanto entrou pra cada R$ 1 que saiu
    const rec = (anosData[anoAtual] || []).reduce((s, r) => s + r.valores.slice(0, fimMes + 1).reduce((a, v) => a + (v > 0 ? v : 0), 0), 0);
    if (rec > 0 && tCur > 0) {
      const razao = rec / tCur;
      add(razao >= 1 ? 'good' : 'warn', razao >= 1 ? '🪙' : '🕳️',
        `Para cada <strong>R$ 1,00</strong> gasto em ${periodo}/${anoAtual}, entraram <strong>${moeda(razao)}</strong> de cotas. ${razao >= 1 ? 'As cotas cobrem as despesas.' : 'As cotas sozinhas não cobriram as despesas do período.'}`);
    }
  }

  // Despesas do ano corrente (até agora): maior fatia e mês mais caro
  const ano = anDespesas(anoAtual);
  const totalAno = ano.reduce((s, d) => s + d.valor, 0);
  if (totalAno > 0) {
    const cats = Object.entries(anPorCategoria(ano)).sort((a, b) => b[1] - a[1]);
    add('info', '🥧', `Em ${anoAtual}, a maior fatia dos gastos é <strong>${escHtml(cats[0][0])}</strong>: ${moeda(cats[0][1])} (<strong>${(cats[0][1] / totalAno * 100).toFixed(0)}%</strong> do total).`);

    const porMesDesp = MESES.map((_, m) => ano.filter(d => parseInt(d.dataParts[1]) - 1 === m));
    const totais = porMesDesp.map(l => l.reduce((s, d) => s + d.valor, 0));
    const mesesComGasto = totais.filter(t => t > 0).length;
    if (mesesComGasto >= 3) {
      const mx = totais.indexOf(Math.max(...totais));
      const topCat = Object.entries(anPorCategoria(porMesDesp[mx])).sort((a, b) => b[1] - a[1])[0];
      add('info', '🏷️', `O mês mais pesado de ${anoAtual} foi <strong>${MESES_FULL[mx]}</strong> (${moeda(totais[mx])}), principalmente por <strong>${escHtml(topCat[0])}</strong>.`);
    }
  }

  return out;
}

// ── Insights em IMAGEM (mesmo molde do mapa de calor) ─────────
let anInsightsAtuais = [];

function anInsightsCanvas(lista = anInsightsAtuais, titulo = 'Insights automáticos', sub = 'padrões encontrados nos dados do condomínio') {
  if (!lista || !lista.length) return null;
  const W = 1080, P = 50, tabY = 300, fonte = 26, linAlt = 36, padV = 24, gapI = 16;
  const txtX = P + 100, txtW = W - 2 * P - 100 - 24;
  const fam = 'system-ui, -apple-system, "Segoe UI", sans-serif';
  const medir = document.createElement('canvas').getContext('2d');

  // quebra o texto (sem as tags <strong>) em linhas; guarda pedaços em negrito
  const quebrar = html => {
    const partes = [];
    html.replace(/<em>|<\/em>/g, '').split(/(<strong>.*?<\/strong>)/g).forEach(p => {
      if (!p) return;
      const neg = p.startsWith('<strong>');
      const t = p.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
      t.split(/(\s+)/).forEach(w => { if (w) partes.push({ w, neg }); });
    });
    const linhas = [[]]; let x = 0;
    partes.forEach(p => {
      medir.font = `${p.neg ? 700 : 400} ${fonte}px ${fam}`;
      const lw = medir.measureText(p.w).width;
      if (x + lw > txtW && linhas[linhas.length - 1].length && p.w.trim()) { linhas.push([]); x = 0; }
      if (!x && !p.w.trim()) return; // não começa linha com espaço
      linhas[linhas.length - 1].push({ ...p, lw }); x += lw;
    });
    return linhas;
  };

  const itens = lista.map(i => {
    const linhas = quebrar(i.html);
    return { ...i, linhas, h: Math.max(linhas.length * linAlt + 2 * padV, 90) };
  });
  const cardH = 40 + itens.reduce((s, i) => s + i.h + gapI, 0);
  const H = tabY + cardH + 130;

  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const cinza = '#4a5568';
  const cores = { good: ['#f0fff4', '#38a169'], warn: ['#fffaf0', '#dd6b20'], info: ['#ebf4ff', '#667eea'] };

  anFundo(ctx, W, H, 240);
  anTexto(ctx, 'CONTROLE CONDOMINIAL', P, 80, { size: 26, peso: 700, cor: 'rgba(255,255,255,.8)' });
  anTexto(ctx, titulo, P, 156, { size: 56, peso: 700, cor: '#fff', maxW: W - 2 * P });
  anTexto(ctx, sub, P, 206, { size: 26, cor: 'rgba(255,255,255,.85)' });

  anCartao(ctx, 30, tabY - 20, W - 60, cardH + 20);

  let y = tabY + 10;
  itens.forEach(i => {
    const [fundo, borda] = cores[i.tone] || cores.info;
    ctx.fillStyle = fundo; anRR(ctx, P, y, W - 2 * P, i.h, 16); ctx.fill();
    ctx.fillStyle = borda; anRR(ctx, P, y, 8, i.h, 4); ctx.fill();
    ctx.font = `400 44px ${fam}`; ctx.textAlign = 'center'; ctx.fillStyle = '#1a202c';
    ctx.fillText(i.ico, P + 56, y + i.h / 2 + 15); ctx.textAlign = 'left';
    const ini = y + (i.h - i.linhas.length * linAlt) / 2 + 27;
    i.linhas.forEach((ln, li) => {
      let x = txtX;
      ln.forEach(p => {
        ctx.font = `${p.neg ? 700 : 400} ${fonte}px ${fam}`;
        ctx.fillStyle = '#1a202c'; ctx.fillText(p.w, x, ini + li * linAlt); x += p.lw;
      });
    });
    y += i.h + gapI;
  });

  anTexto(ctx, `Valores da planilha de transparência do condomínio · gerado em ${anDataHora()}`,
    W / 2, H - 30, { size: 20, cor: cinza, alinh: 'center', maxW: W - 2 * P });
  return cv;
}

async function anInsightsBlob() {
  const cv = anInsightsCanvas();
  return cv ? new Promise(res => cv.toBlob(res, 'image/png')) : null;
}

async function anInsightsBaixar() {
  const blob = await anInsightsBlob();
  if (!blob) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'insights-automaticos.png';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

async function anInsightsCompartilhar() {
  const blob = await anInsightsBlob();
  if (!blob) return;
  const file = new File([blob], 'insights-automaticos.png', { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Insights automáticos' }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  anInsightsBaixar();
}

document.getElementById('btn-insights-baixar')?.addEventListener('click', anInsightsBaixar);
document.getElementById('btn-insights-compartilhar')?.addEventListener('click', anInsightsCompartilhar);

function anRenderInsights(lista) {
  anInsightsAtuais = lista;
  const el = document.getElementById('an-insights');
  if (!lista.length) {
    el.innerHTML = '<div class="insight insight-info"><span class="insight-ico">🔍</span><p>Ainda não há dados suficientes para gerar insights. Eles aparecem conforme a planilha vai sendo preenchida.</p></div>';
    return;
  }
  el.innerHTML = lista.map(i =>
    `<div class="insight insight-${i.tone}"><span class="insight-ico" aria-hidden="true">${i.ico}</span><p>${i.html}</p></div>`).join('');
}

async function renderAnalises(forcar = false) {
  if (!document.getElementById('an-heatmap')) return;
  const token = ++anToken;
  const anosData = await anCarregarReceitas(forcar);
  if (token !== anToken) return; // chegou uma chamada mais nova, descarta esta
  const grade = anRenderHeatmap(anosData);
  anRenderInsights(anGerarInsights(anosData, grade));
  anRenderForaDoNormal();
  anRenderCategorias();
  renderResumoCompartilhar();
}

// ══════════════════════════════════════════════════════════════
// Despesas por categoria: evolução, gastos fora do normal, cartão
// (sempre só categorias e totais; nunca descrição nem fornecedor)
// ══════════════════════════════════════════════════════════════
const AN_CORES = ['#667eea', '#11998e', '#f7971e', '#ff758c', '#4facfe', '#a0aec0'];
const anYM = (y, m) => y * 12 + m;
const anNum1 = v => v.toFixed(1).replace('.', ',');

// { porCat: { categoria: { ym: total } }, totalMes: { ym: total }, primeiro: ym mais antigo }
function anAgregar() {
  const porCat = {}, totalMes = {};
  let primeiro = Infinity;
  dadosDespesas.forEach(d => {
    if (!d.dataParts || d.dataParts.length < 3) return;
    const y = parseInt(d.dataParts[2]), m = parseInt(d.dataParts[1]) - 1;
    if (isNaN(y) || isNaN(m)) return;
    const k = anYM(y, m), c = (d.categoria || '').trim() || 'Outros';
    (porCat[c] = porCat[c] || {})[k] = (porCat[c][k] || 0) + d.valor;
    totalMes[k] = (totalMes[k] || 0) + d.valor;
    if (k < primeiro) primeiro = k;
  });
  return { porCat, totalMes, primeiro };
}

// Últimos 12 meses, terminando no mês atual
function anJanela12() {
  const h = new Date(), out = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(h.getFullYear(), h.getMonth() - i, 1);
    out.push({ y: d.getFullYear(), m: d.getMonth(), k: anYM(d.getFullYear(), d.getMonth()) });
  }
  return out;
}

// ── 2) Evolução dos gastos por categoria ──────────────────────
let anCatChart = null;
let anCatDados = null; // { labels, series } usados também na imagem exportada
function anRenderCategorias() {
  const cv = document.getElementById('an-chart-cat');
  const vazio = document.getElementById('an-cat-vazio');
  if (!cv || typeof Chart === 'undefined') return;
  if (anCatChart) { anCatChart.destroy(); anCatChart = null; }
  anCatDados = null;

  const jan = anJanela12();
  const { porCat } = anAgregar();
  const soma = c => jan.reduce((s, j) => s + (porCat[c][j.k] || 0), 0);
  const cats = Object.keys(porCat).filter(c => soma(c) > 0).sort((a, b) => soma(b) - soma(a));
  cv.parentElement.style.display = cats.length ? '' : 'none';
  vazio.style.display = cats.length ? 'none' : '';
  if (!cats.length) return;

  const series = cats.slice(0, 5).map(c => ({ nome: c, vals: jan.map(j => porCat[c][j.k] || 0) }));
  const resto = cats.slice(5);
  if (resto.length) series.push({ nome: 'Outras', vals: jan.map(j => resto.reduce((s, c) => s + (porCat[c][j.k] || 0), 0)) });

  anCatDados = { labels: jan.map(j => `${MESES[j.m]}/${String(j.y).slice(2)}`), series };

  anCatChart = new Chart(cv, {
    type: 'line',
    data: {
      labels: jan.map(j => `${MESES[j.m]}/${String(j.y).slice(2)}`),
      datasets: series.map((s, i) => ({
        label: s.nome, data: s.vals, borderColor: AN_CORES[i], backgroundColor: AN_CORES[i],
        borderWidth: 2.5, pointRadius: 3, tension: 0,
        segment: { borderDash: c => (c.p1DataIndex === 11 ? [5, 5] : undefined) } // mês em andamento
      }))
    },
    options: {
      responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { position: 'bottom', labels: { color: tColor(), font: { size: 11 }, boxWidth: 12 } },
        tooltip: { callbacks: { label: c => ` ${c.dataset.label}: ${moeda(c.parsed.y)}` } }
      },
      scales: {
        x: { ticks: { color: tColor(), font: { size: 10 } }, grid: { display: false } },
        y: { beginAtZero: true, ticks: { color: tColor(), font: { size: 10 }, callback: v => 'R$ ' + v.toLocaleString('pt-BR') }, grid: { color: gColor() } }
      }
    }
  });
}

// ── Gráfico de categorias em IMAGEM (mesmo molde do mapa de calor) ──
function anCatCanvas() {
  const d = anCatDados;
  if (!d || !d.series.length) return null;
  const W = 1080, P = 50, tabY = 300, cardH = 700, H = tabY + cardH + 150;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const cinza = '#4a5568';

  anFundo(ctx, W, H, 240);
  anTexto(ctx, 'CONTROLE CONDOMINIAL', P, 80, { size: 26, peso: 700, cor: 'rgba(255,255,255,.8)' });
  anTexto(ctx, 'Gastos por categoria', P, 156, { size: 56, peso: 700, cor: '#fff', maxW: W - 2 * P });
  anTexto(ctx, 'ao longo dos últimos 12 meses', P, 206, { size: 26, cor: 'rgba(255,255,255,.85)' });

  anCartao(ctx, 30, tabY - 20, W - 60, cardH + 20);

  // área do gráfico
  const gx0 = P + 130, gx1 = W - P - 20, gy0 = tabY + 20, gy1 = tabY + 470;
  const max = Math.max(...d.series.flatMap(s => s.vals), 1);
  const passo = [50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000, 20000, 50000, 100000]
    .find(p => max / p <= 5) || Math.ceil(max / 5);
  const topo = Math.ceil(max / passo) * passo;
  const xi = i => gx0 + (gx1 - gx0) * i / (d.labels.length - 1);
  const yv = v => gy1 - (gy1 - gy0) * v / topo;

  ctx.lineWidth = 1; ctx.strokeStyle = '#e2e8f0';
  for (let v = 0; v <= topo; v += passo) {
    ctx.beginPath(); ctx.moveTo(gx0, yv(v)); ctx.lineTo(gx1, yv(v)); ctx.stroke();
    anTexto(ctx, 'R$ ' + v.toLocaleString('pt-BR'), gx0 - 14, yv(v) + 8, { size: 22, cor: cinza, alinh: 'right' });
  }
  d.labels.forEach((l, i) => anTexto(ctx, l, xi(i), gy1 + 40, { size: 20, cor: cinza, alinh: 'center' }));

  const ult = d.labels.length - 1;
  d.series.forEach((s, si) => {
    const cor = AN_CORES[si];
    ctx.strokeStyle = cor; ctx.fillStyle = cor; ctx.lineWidth = 5; ctx.lineJoin = 'round';
    for (let i = 1; i <= ult; i++) {
      ctx.setLineDash(i === ult ? [12, 10] : []); // mês em andamento tracejado
      ctx.beginPath(); ctx.moveTo(xi(i - 1), yv(s.vals[i - 1])); ctx.lineTo(xi(i), yv(s.vals[i])); ctx.stroke();
    }
    ctx.setLineDash([]);
    s.vals.forEach((v, i) => { ctx.beginPath(); ctx.arc(xi(i), yv(v), 7, 0, Math.PI * 2); ctx.fill(); });
  });

  // legenda (quebra em linhas se não couber)
  let lx = P + 10, ly = gy1 + 100;
  d.series.forEach((s, si) => {
    ctx.font = '600 24px system-ui, sans-serif';
    const w = 40 + ctx.measureText(s.nome).width + 30;
    if (lx + w > W - P) { lx = P + 10; ly += 44; }
    ctx.fillStyle = AN_CORES[si]; anRR(ctx, lx, ly - 18, 24, 24, 6); ctx.fill();
    anTexto(ctx, s.nome, lx + 34, ly + 2, { size: 24, cor: '#1a202c' });
    lx += w;
  });

  anTexto(ctx, 'A linha tracejada no final é o mês em andamento (ainda pode subir).', P, tabY + cardH - 40, { size: 22, cor: cinza, maxW: W - 2 * P });
  anTexto(ctx, `Valores da planilha de transparência do condomínio · gerado em ${anDataHora()}`,
    W / 2, H - 30, { size: 20, cor: cinza, alinh: 'center', maxW: W - 2 * P });
  return cv;
}

async function anCatBlob() {
  const cv = anCatCanvas();
  return cv ? new Promise(res => cv.toBlob(res, 'image/png')) : null;
}

async function anCatBaixar() {
  const blob = await anCatBlob();
  if (!blob) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'gastos-por-categoria.png';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

async function anCatCompartilhar() {
  const blob = await anCatBlob();
  if (!blob) return;
  const file = new File([blob], 'gastos-por-categoria.png', { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Gastos por categoria' }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  anCatBaixar();
}

document.getElementById('btn-cat-baixar')?.addEventListener('click', anCatBaixar);
document.getElementById('btn-cat-compartilhar')?.addEventListener('click', anCatCompartilhar);

// ── 3) Gastos fora do normal ──────────────────────────────────
// Regra: um gasto chama atenção quando é pelo menos 1,5× a média dos meses
// anteriores da própria categoria (até 12 meses, mínimo 4) E a diferença é
// relevante (≥ 10% do gasto mensal médio do condomínio). Evita alarme à toa.
function anForaDoNormal() {
  const { porCat, totalMes, primeiro } = anAgregar();
  const itens = [];
  let historicoCurto = true;

  anJanela12().forEach(j => {
    const ini = Math.max(primeiro, j.k - 12);
    const n = j.k - ini;
    if (!isFinite(primeiro) || n < 4) return;
    historicoCurto = false;
    let somaTot = 0;
    for (let k = ini; k < j.k; k++) somaTot += totalMes[k] || 0;
    const mediaTot = somaTot / n;
    if (mediaTot <= 0) return;

    Object.keys(porCat).forEach(c => {
      const v = porCat[c][j.k] || 0;
      if (v <= 0) return;
      let s = 0;
      for (let k = ini; k < j.k; k++) s += porCat[c][k] || 0;
      const base = s / n;
      if (base > 0 && v >= base * 1.5 && v - base >= mediaTot * 0.1)
        itens.push({ tipo: 'cat', y: j.y, m: j.m, c, v, base, ratio: v / base });
    });

    const vt = totalMes[j.k] || 0;
    if (vt >= mediaTot * 1.4 && vt - mediaTot >= mediaTot * 0.1)
      itens.push({ tipo: 'mes', y: j.y, m: j.m, v: vt, base: mediaTot, ratio: vt / mediaTot });
  });

  itens.sort((a, b) => (b.y * 12 + b.m) - (a.y * 12 + a.m) || b.ratio - a.ratio);
  return { itens: itens.slice(0, 8), historicoCurto };
}

// Lista no mesmo formato dos insights ({ tone, ico, html }): serve pra tela e pra imagem
let anForaAtuais = [];
function anRenderForaDoNormal() {
  const el = document.getElementById('an-anomalias');
  if (!el) return;
  const { itens, historicoCurto } = anForaDoNormal();
  const agora = new Date();
  const emAndamento = i => i.y === agora.getFullYear() && i.m === agora.getMonth() ? ' <em>(mês em andamento)</em>' : '';

  let lista;
  if (historicoCurto) {
    lista = [{ tone: 'info', ico: '🔍', html: 'Ainda há poucos meses de histórico para comparar. Esta análise começa a funcionar a partir do 5º mês de despesas lançadas.' }];
  } else if (!itens.length) {
    lista = [{ tone: 'good', ico: '✅', html: 'Nenhum gasto fora do padrão nos últimos 12 meses. Tudo dentro do esperado.' }];
  } else {
    lista = itens.map(i => i.tipo === 'cat'
      ? { tone: 'warn', ico: '🚨', html: `<strong>${escHtml(i.c)}</strong> em <strong>${MESES_FULL[i.m]}/${i.y}</strong>: ${moeda(i.v)}, cerca de <strong>${anNum1(i.ratio)}×</strong> a média dos meses anteriores (${moeda(i.base)})${emAndamento(i)}.` }
      : { tone: 'warn', ico: '📊', html: `<strong>${MESES_FULL[i.m]}/${i.y}</strong> como um todo: ${moeda(i.v)} em gastos, cerca de <strong>${anNum1(i.ratio)}×</strong> a média mensal (${moeda(i.base)})${emAndamento(i)}.` });
  }
  anForaAtuais = lista;
  el.innerHTML = lista.map(i =>
    `<div class="insight insight-${i.tone}"><span class="insight-ico" aria-hidden="true">${i.ico}</span><p>${i.html}</p></div>`).join('');
}

async function anForaBlob() {
  const cv = anInsightsCanvas(anForaAtuais, 'Gastos fora do normal', 'últimos 12 meses · comparação com a média dos meses anteriores');
  return cv ? new Promise(res => cv.toBlob(res, 'image/png')) : null;
}

async function anForaBaixar() {
  const blob = await anForaBlob();
  if (!blob) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'gastos-fora-do-normal.png';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

async function anForaCompartilhar() {
  const blob = await anForaBlob();
  if (!blob) return;
  const file = new File([blob], 'gastos-fora-do-normal.png', { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Gastos fora do normal' }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  anForaBaixar();
}

document.getElementById('btn-fora-baixar')?.addEventListener('click', anForaBaixar);
document.getElementById('btn-fora-compartilhar')?.addEventListener('click', anForaCompartilhar);

// ── Molde das imagens para compartilhar (mesmo visual do site) ──
function anFundo(ctx, W, H, topo = 240) {
  ctx.fillStyle = '#f0f4f8'; ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(W, 0); ctx.lineTo(W, topo - 36);
  ctx.arcTo(W, topo, W - 36, topo, 36); ctx.lineTo(36, topo);
  ctx.arcTo(0, topo, 0, topo - 36, 36); ctx.closePath(); ctx.clip();
  const g = ctx.createLinearGradient(0, 0, W, topo);
  g.addColorStop(0, '#1e1b4b'); g.addColorStop(.55, '#4338ca'); g.addColorStop(1, '#7c3aed');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, topo);
  const luz = ctx.createRadialGradient(W * .9, 0, 0, W * .9, 0, W * .5);
  luz.addColorStop(0, 'rgba(94,234,212,.35)'); luz.addColorStop(1, 'rgba(94,234,212,0)');
  ctx.fillStyle = luz; ctx.fillRect(0, 0, W, topo);
  ctx.strokeStyle = 'rgba(255,255,255,.07)'; ctx.lineWidth = 46;
  ctx.beginPath(); ctx.arc(W - 40, topo + 20, 150, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

// Cartão com sombra suave; com "cor", ganha o leve degradê dos cartões do site
function anCartao(ctx, x, y, w, h, r = 28, cor) {
  ctx.save();
  ctx.shadowColor = 'rgba(16,24,40,.12)'; ctx.shadowBlur = 28; ctx.shadowOffsetY = 10;
  ctx.fillStyle = '#fff'; anRR(ctx, x, y, w, h, r); ctx.fill();
  ctx.restore();
  if (cor) {
    const g = ctx.createLinearGradient(x, y, x + w * .5, y + h);
    g.addColorStop(0, cor + '26'); g.addColorStop(.8, cor + '00');
    ctx.fillStyle = g; anRR(ctx, x, y, w, h, r); ctx.fill();
  }
}

function anIcone(ctx, ico, x, y, cor, lado = 52) {
  ctx.fillStyle = cor + '30'; anRR(ctx, x, y, lado, lado, lado * .3); ctx.fill();
  anTexto(ctx, ico, x + lado / 2, y + lado * .68, { size: Math.round(lado * .5), alinh: 'center' });
}

// Imagem de um gráfico da tela, dentro do molde
function anImagemGrafico(src, titulo, selo) {
  const W = 1080, P = 50, topo = 240, escuro = isDark();
  const larg = W - 2 * P - 40, alt = Math.round(larg * src.height / src.width);
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = topo + 30 + alt + 40 + 90;
  const ctx = cv.getContext('2d');
  anFundo(ctx, W, cv.height, topo);
  anTexto(ctx, 'CONTROLE CONDOMINIAL', P, 80, { size: 26, peso: 700, cor: 'rgba(255,255,255,.8)' });
  anTexto(ctx, titulo, P, 156, { size: 52, peso: 700, cor: '#fff', maxW: W - 2 * P });
  if (selo) anTexto(ctx, selo, P, 206, { size: 26, cor: 'rgba(255,255,255,.85)' });
  anCartao(ctx, 30, topo + 30, W - 60, alt + 40);
  if (escuro) { ctx.fillStyle = '#1a1d27'; anRR(ctx, 30, topo + 30, W - 60, alt + 40, 28); ctx.fill(); }
  ctx.drawImage(src, P + 20, topo + 50, larg, alt);
  anTexto(ctx, `Valores da planilha de transparência do condomínio · gerado em ${anDataHora()}`,
    W / 2, cv.height - 30, { size: 20, cor: '#4a5568', alinh: 'center', maxW: W - 2 * P });
  return cv;
}

// ── 6) Cartão "Resumo do mês" para compartilhar ───────────────
function anRR(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function anTexto(ctx, txt, x, y, { size = 32, peso = 400, cor = '#1a202c', alinh = 'left', maxW } = {}) {
  let s = size;
  const fam = "'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
  ctx.font = `${peso} ${s}px ${fam}`;
  if (maxW) while (ctx.measureText(txt).width > maxW && s > 14) { s -= 1; ctx.font = `${peso} ${s}px ${fam}`; }
  ctx.fillStyle = cor; ctx.textAlign = alinh; ctx.textBaseline = 'alphabetic';
  ctx.fillText(txt, x, y);
}

// Mesmos cálculos do Resumo das Finanças, para os números baterem
// (usado pela imagem e pelo texto, que nunca divergem entre si)
function anDadosResumo() {
  const recMes = dadosReceitas.reduce((s, r) => s + r.valores[mesSel], 0);
  const pagas = dadosReceitas.filter(r => unidadePaga(r, mesSel)).length;
  const total = dadosReceitas.length;
  const despMes = despMesAtual(dadosDespesas, mesSel, anoSel);
  const totalDesp = despMes.reduce((s, d) => s + d.valor, 0);
  const venceu = mesVencido(mesSel, anoSel);
  const isentos = dadosReceitas.filter(r => r.isentos && r.isentos[mesSel]).length;
  const inadPct = total > 0 && venceu ? (total - pagas - isentos) / total * 100 : null;
  const recAcum = dadosReceitas.reduce((s, r) => s + r.valores.slice(0, mesSel + 1).reduce((a, b) => a + b, 0), 0);
  const despAcum = dadosDespesas
    .filter(d => d.dataParts && parseInt(d.dataParts[2]) === anoSel && parseInt(d.dataParts[1]) - 1 <= mesSel)
    .reduce((s, d) => s + d.valor, 0);
  const cats = {};
  despMes.forEach(d => { const c = (d.categoria || '').trim() || 'Outros'; cats[c] = (cats[c] || 0) + d.valor; });
  return {
    recMes, totalDesp, saldoMes: recMes - totalDesp,
    adPct: inadPct === null ? null : 100 - inadPct,
    caixa: recAcum - despAcum + saldoAnterior,
    mesLabel: `${MESES_FULL[mesSel]}/${anoSel}`,
    top: Object.entries(cats).sort((a, b) => b[1] - a[1]).slice(0, 3)
  };
}

// "14/11/2026 às 15:32" — usado na imagem e no texto
function anDataHora() {
  const d = new Date();
  return `${d.toLocaleDateString('pt-BR')} às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
}

function renderResumoCompartilhar() {
  const cv = document.getElementById('an-resumo-canvas');
  if (!cv) return;
  const ctx = cv.getContext('2d');
  const W = cv.width, H = cv.height, P = 60;
  const verde = '#11998e', verm = '#e53e5c', cinza = '#4a5568';
  const { recMes, totalDesp, saldoMes, adPct, caixa, mesLabel, top } = anDadosResumo();

  anRenderResumoTexto();

  // topo com o saldo em destaque
  anFundo(ctx, W, H, 560);
  anTexto(ctx, 'CONTROLE CONDOMINIAL', P, 90, { size: 28, peso: 700, cor: 'rgba(255,255,255,.8)' });
  anTexto(ctx, `Resumo de ${mesLabel}`, P, 170, { size: 66, peso: 700, cor: '#fff', maxW: W - 2 * P });
  anTexto(ctx, 'Prestação de contas para os moradores', P, 222, { size: 28, cor: 'rgba(255,255,255,.85)' });
  ctx.fillStyle = 'rgba(255,255,255,.12)'; anRR(ctx, P, 275, W - 2 * P, 245, 28); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 2; ctx.stroke();
  anTexto(ctx, 'SALDO EM CAIXA', P + 40, 337, { size: 26, peso: 700, cor: 'rgba(255,255,255,.85)' });
  anTexto(ctx, moeda(caixa), P + 40, 440, { size: 96, peso: 700, cor: caixa >= 0 ? '#fff' : '#fecaca', maxW: W - 2 * P - 80 });
  anTexto(ctx, `acumulado de Jan a ${MESES[mesSel]}/${anoSel}`, P + 40, 492, { size: 26, cor: 'rgba(255,255,255,.85)' });

  // três quadros
  const tw = (W - 2 * P - 2 * 24) / 3;
  [['⬆️', 'ARRECADADO', recMes, verde], ['⬇️', 'GASTOS', totalDesp, '#f7971e'], ['💰', 'SALDO DO MÊS', saldoMes, saldoMes >= 0 ? verde : verm]]
    .forEach(([ico, rot, val, cor], i) => {
      const x = P + i * (tw + 24);
      anCartao(ctx, x, 590, tw, 190, 28, cor);
      anIcone(ctx, ico, x + 24, 608, cor);
      anTexto(ctx, rot, x + 24, 694, { size: 21, peso: 700, cor: cinza, maxW: tw - 40 });
      anTexto(ctx, moeda(val), x + 24, 748, { size: 40, peso: 700, cor, maxW: tw - 40 });
    });

  // adimplência
  anCartao(ctx, P, 800, W - 2 * P, 190);
  anTexto(ctx, 'PAGAMENTOS EM DIA', P + 40, 860, { size: 26, peso: 700, cor: cinza });
  if (adPct === null) {
    anTexto(ctx, 'Prazo de pagamento ainda em andamento', P + 40, 935, { size: 34, cor: cinza, maxW: W - 2 * P - 80 });
  } else {
    const ad = adPct;
    anTexto(ctx, `${Math.round(ad)}%`, W - P - 40, 862, { size: 56, peso: 700, cor: ad >= 90 ? verde : ad >= 70 ? '#f7971e' : verm, alinh: 'right' });
    ctx.fillStyle = '#e2e8f0'; anRR(ctx, P + 40, 900, W - 2 * P - 80, 34, 17); ctx.fill();
    ctx.fillStyle = ad >= 90 ? verde : ad >= 70 ? '#f7971e' : verm;
    if (ad > 0) { anRR(ctx, P + 40, 900, Math.max(34, (W - 2 * P - 80) * ad / 100), 34, 17); ctx.fill(); }
  }

  // maiores gastos do mês (só categorias)
  anCartao(ctx, P, 1020, W - 2 * P, 220);
  anTexto(ctx, 'COMO O DINHEIRO FOI UTILIZADO ', P + 40, 1080, { size: 26, peso: 700, cor: cinza });
  if (!top.length) {
    anTexto(ctx, 'Sem gastos lançados neste mês', P + 40, 1160, { size: 32, cor: cinza });
  } else {
    top.forEach(([c, v], i) => {
      const y = 1130 + i * 38, bw = 330;
      anTexto(ctx, c, P + 40, y, { size: 24, cor: '#1a202c', maxW: 300 });
      ctx.fillStyle = '#e2e8f0'; anRR(ctx, P + 360, y - 20, bw, 20, 10); ctx.fill();
      ctx.fillStyle = AN_CORES[i]; anRR(ctx, P + 360, y - 20, Math.max(14, bw * v / totalDesp), 20, 10); ctx.fill();
      anTexto(ctx, `${moeda(v)}`, W - P - 40, y, { size: 24, peso: 700, alinh: 'right' });
    });
  }

  // rodapé
  anTexto(ctx, `Valores da planilha de transparência do condomínio · gerado em ${anDataHora()}`,
    W / 2, 1300, { size: 22, cor: cinza, alinh: 'center', maxW: W - 2 * P });
}

function anResumoBlob() {
  return new Promise(res => document.getElementById('an-resumo-canvas').toBlob(res, 'image/png'));
}

async function anResumoBaixar() {
  renderResumoCompartilhar();
  const blob = await anResumoBlob();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `resumo-condominio-${anoSel}-${String(mesSel + 1).padStart(2, '0')}.png`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

async function anResumoCompartilhar() {
  renderResumoCompartilhar();
  const blob = await anResumoBlob();
  const file = new File([blob], `resumo-condominio-${anoSel}-${String(mesSel + 1).padStart(2, '0')}.png`, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: `Resumo de ${MESES_FULL[mesSel]}/${anoSel}` }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  anResumoBaixar(); // sem compartilhamento nativo (ex.: computador): baixa a imagem
}

document.getElementById('btn-resumo-baixar')?.addEventListener('click', anResumoBaixar);
document.getElementById('btn-resumo-compartilhar')?.addEventListener('click', anResumoCompartilhar);

// ── 6b) Resumo do mês em TEXTO (pronto para colar no WhatsApp) ─
// Usa *asteriscos* para negrito, que é como o WhatsApp entende.
function anResumoTexto() {
  const { recMes, totalDesp, saldoMes, adPct, caixa, mesLabel, top } = anDadosResumo();
  const linhas = [
    `🏢 *Resumo de ${mesLabel}*`,
    'Prestação de contas · Controle Condominial',
    '',
    `💰 *Saldo em caixa:* ${moeda(caixa)}`,
    `(acumulado de Jan a ${MESES[mesSel]}/${anoSel})`,
    '',
    `📥 Arrecadado no mês: ${moeda(recMes)}`,
    `📤 Gastos no mês: ${moeda(totalDesp)}`,
    `📊 Saldo do mês: ${moeda(saldoMes)}`,
    '',
    adPct === null
      ? `⏳ Pagamentos: prazo ainda em andamento (vence dia 10/${MESES[(mesSel + 1) % 12]})`
      : `✅ Pagamentos em dia: ${Math.round(adPct)}%`
  ];
  if (top.length) {
    linhas.push('', '🧾 *Como o dinheiro foi utilizado*');
    top.forEach(([c, v]) => linhas.push(`• ${c}: ${moeda(v)} (${Math.round(v / totalDesp * 100)}%)`));
  } else {
    linhas.push('', '🧾 Sem gastos lançados neste mês.');
  }
  linhas.push('', '_Valores da planilha de transparência do condomínio._', `_Gerado em ${anDataHora()}_`);
  return linhas.join('\n');
}

function anRenderResumoTexto() {
  const el = document.getElementById('an-resumo-texto');
  if (el) el.value = anResumoTexto();
}

async function anCopiarTexto() {
  const btn = document.getElementById('btn-texto-copiar');
  anRenderResumoTexto(); // atualiza a hora de geração
  const txt = anResumoTexto();
  let ok = false;
  try { await navigator.clipboard.writeText(txt); ok = true; } catch (e) {
    // plano B para navegadores que bloqueiam a área de transferência
    const el = document.getElementById('an-resumo-texto');
    el.select();
    try { ok = document.execCommand('copy'); } catch (e2) { /* sem cópia automática */ }
    window.getSelection().removeAllRanges();
  }
  const antes = btn.textContent;
  btn.textContent = ok ? '✅ Copiado!' : '⚠️ Selecione e copie manualmente';
  setTimeout(() => { btn.textContent = antes; }, 2200);
}

async function anCompartilharTexto() {
  const txt = anResumoTexto();
  if (navigator.share) {
    try { await navigator.share({ text: txt }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  anCopiarTexto(); // sem compartilhamento nativo: copia
}

document.getElementById('btn-texto-copiar')?.addEventListener('click', anCopiarTexto);
document.getElementById('btn-texto-compartilhar')?.addEventListener('click', anCompartilharTexto);
