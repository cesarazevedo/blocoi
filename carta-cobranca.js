// ── Carta de cobrança (PDF) ───────────────────────────────────
// Analogia: é como pedir ao sistema "me dê o extrato do devedor". Ele junta
// tudo que está em aberto, separa por ano (uma tabela por ano) e entrega em PDF.
//
// Regra (do Regimento): vencimento dia 10 do mês seguinte. Valores SEM multa e SEM juros.
// A planilha só guarda o que foi PAGO (0 = não pagou). Por isso o valor de cada
// mês em aberto é ESTIMADO pela taxa que as demais unidades pagaram naquele mês.

function cobrancaTaxaDoMes(rows, unidade, idx) {
  // Valor mais comum pago pelas outras unidades naquele mês
  const contagem = {};
  rows.forEach(x => {
    const v = x.valores[idx];
    if (x.unidade !== unidade && v > 0) contagem[v] = (contagem[v] || 0) + 1;
  });
  const top = Object.entries(contagem).sort((a, b) => b[1] - a[1])[0];
  if (top) return parseFloat(top[0]);
  // Plano B: último valor pago pela própria unidade naquele ano
  const proprio = rows.find(x => x.unidade === unidade);
  return (proprio && proprio.valores.filter(v => v > 0).slice(-1)[0]) || 0;
}

// Gestão anterior = 2024 até março/2026. Depois disso, gestão atual.
function cobrancaOrigem(ano, idx) {
  return (ano < 2026 || (ano === 2026 && idx <= 2)) ? 'Gestão anterior' : 'Gestão atual';
}

// Junta as DUAS fontes (planilha da gestão atual + dados fixos da gestão anterior).
// Regra anti-duplicidade: o mês só é débito se NENHUMA fonte registrou pagamento
// e pelo menos uma fonte marcou "não pagou" (0). Assim o mesmo mês nunca conta 2 vezes.
// Retorna { anos: [{ano, itens:[...]}], anteriores: {valor, descricao} | null }
function cobrancaDebitosDaUnidade(unidade, hoje = new Date()) {
  const ga = (typeof GESTAO_ANTERIOR !== 'undefined') ? GESTAO_ANTERIOR : null;
  const planilhas = {};
  Object.keys(dadosAnosAnteriores).forEach(y => { planilhas[y] = dadosAnosAnteriores[y]; });
  planilhas[anoSel] = dadosReceitas;

  const anosLista = [...new Set([...Object.keys(planilhas), ...(ga ? Object.keys(ga.anos) : [])].map(Number))].sort((a, b) => a - b);
  const anos = [];

  anosLista.forEach(ano => {
    const rows = planilhas[ano] || [];
    const r = rows.find(x => x.unidade === unidade);
    const gaRec = ga && ga.anos[ano] ? ga.anos[ano].receitas[unidade] : undefined;
    const ateMes = ano === anoSel ? mesSel : 11;
    const itens = [];

    for (let idx = 0; idx <= ateMes; idx++) {
      const gaV = gaRec === 'ISENTO' ? 'ISENTO' : (Array.isArray(gaRec) ? gaRec[idx] : undefined);
      const shV = r ? r.valores[idx] : undefined;
      const isento = gaV === 'ISENTO' || !!(r && r.isentos && r.isentos[idx]);
      const pago = (typeof gaV === 'number' && gaV > 0) || (typeof shV === 'number' && shV > 0) ||
        (typeof gaAjustePago === 'function' && gaAjustePago(unidade, ano, idx));
      const naoPagou = gaV === 0 || shV === 0;
      if (isento || pago || !naoPagou || !mesVencido(idx, ano)) continue;

      const vencimento = new Date(ano, idx + 1, 10);
      const dias = Math.max(0, Math.floor((hoje - vencimento) / 86400000));
      // Valor: taxa do mês na planilha atual; se não houver, mensalidade da gestão anterior
      const valor = (r && cobrancaTaxaDoMes(rows, unidade, idx)) || (typeof GA_MENSALIDADE !== 'undefined' ? GA_MENSALIDADE : 0);
      itens.push({ mes: MESES_FULL[idx], idx, origem: cobrancaOrigem(ano, idx), vencimento, dias, valor });
    }
    if (itens.length) anos.push({ ano, itens });
  });

  // Débito anterior a 2024 informado à parte pela gestão anterior (valor fechado)
  const anteriores = (ga && ga.debito103 && ga.debito103.unidade === unidade)
    ? { valor: ga.debito103.valor, descricao: ga.debito103.descricao } : null;
  return { anos, anteriores };
}

function cobrancaSoma(itens, campo) { return itens.reduce((s, i) => s + i[campo], 0); }
function cobrancaData(d) { return d.toLocaleDateString('pt-BR'); }

function gerarCartaCobranca(unidade) {
  if (!window.jspdf) { alert('Biblioteca PDF não carregada. Recarregue a página e tente novamente.'); return; }
  const { anos, anteriores } = cobrancaDebitosDaUnidade(unidade);
  if (anos.length === 0 && !anteriores) { alert(`A unidade ${unidade} não possui débitos em aberto.`); return; }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const PW = 210, PH = 297, mg = 18;
  const C = { primary: [102,126,234], dark: [26,32,44], gray: [113,128,150], lgray: [226,232,240],
              surf: [248,250,252], red: [197,48,48], white: [255,255,255] };
  const hoje = new Date();
  const todos = anos.flatMap(a => a.itens);
  const vAnt = anteriores ? anteriores.valor : 0;
  const tTotal = cobrancaSoma(todos, 'valor') + vAnt;

  // ── Cabeçalho ──
  doc.setFillColor(...C.primary); doc.rect(0, 0, PW, 28, 'F');
  doc.setTextColor(...C.white); doc.setFont('helvetica', 'bold'); doc.setFontSize(15);
  doc.text('Controle Condominial', mg, 12);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
  doc.text('Administração do Condomínio', mg, 19);
  doc.text(`Emitido em ${cobrancaData(hoje)}`, PW - mg, 19, { align: 'right' });

  doc.setTextColor(...C.dark); doc.setFont('helvetica', 'bold'); doc.setFontSize(14);
  doc.text('COMUNICADO DE COBRANÇA', mg, 40);
  doc.setDrawColor(...C.primary); doc.setLineWidth(0.6); doc.line(mg, 43, PW - mg, 43);

  doc.setFontSize(11); doc.text(`Unidade: ${unidade}`, mg, 52);
  doc.setFontSize(10);
  // Escreve parágrafos justificados, com trechos em negrito, quebrando linha na mão
  // (o jsPDF não mistura negrito e normal na mesma frase, nem justifica sozinho).
  // Analogia: primeiro "arruma as palavras nas prateleiras" (linhas); depois, em cada
  // prateleira cheia, reparte a folga igualmente entre os espaços para as pontas encostarem.
  const maxW = PW - mg * 2, lh = 5;
  let y = 60;
  const larguraDe = (t, neg) => { doc.setFont('helvetica', neg ? 'bold' : 'normal'); return doc.getTextWidth(t); };
  const paragrafo = (partes) => {
    // 1) Separa em "palavras" (pedaços colados, ex.: negrito + vírgula, ficam juntos)
    const palavras = [];
    let atual = null;
    partes.forEach(([txt, neg]) => txt.split(/(\s+)/).forEach(t => {
      if (!t) return;
      if (/^\s+$/.test(t)) { atual = null; return; }
      if (!atual) { atual = { pedacos: [], w: 0 }; palavras.push(atual); }
      const w = larguraDe(t, neg);
      atual.pedacos.push({ t, neg, w }); atual.w += w;
    }));
    // 2) Monta as linhas
    const espaco = larguraDe(' ', false);
    const linhas = [];
    let linha = [], usado = 0;
    palavras.forEach(p => {
      const novoUso = linha.length ? usado + espaco + p.w : p.w;
      if (linha.length && novoUso > maxW) { linhas.push(linha); linha = [p]; usado = p.w; }
      else { linha.push(p); usado = novoUso; }
    });
    if (linha.length) linhas.push(linha);
    // 3) Desenha; todas as linhas menos a última são esticadas até a margem direita
    linhas.forEach((l, i) => {
      const somaPalavras = l.reduce((t, p) => t + p.w, 0);
      const ultima = i === linhas.length - 1;
      const gap = (!ultima && l.length > 1) ? (maxW - somaPalavras) / (l.length - 1) : espaco;
      let x = mg;
      l.forEach(p => {
        p.pedacos.forEach(pc => { doc.setFont('helvetica', pc.neg ? 'bold' : 'normal'); doc.text(pc.t, x, y); x += pc.w; });
        x += gap;
      });
      y += lh;
    });
    y += 4;
  };

  const qtd = todos.length;
  const itemTxt = qtd === 0 ? 'débito anterior em aberto'
    : `${qtd} ${qtd === 1 ? 'taxa condominial' : 'taxas condominiais'} em aberto`;
  paragrafo([[`Prezado(a) proprietário(a) da unidade ${unidade},`, false]]);
  paragrafo([['Em consulta ao controle financeiro do condomínio, identificamos ', false], [itemTxt, true],
             [', totalizando ', false], [moeda(tTotal), true], [`, conforme posição de ${cobrancaData(hoje)}. `, false],
             ['Solicitamos sua colaboração para regularizar os débitos. Caso o pagamento já tenha sido realizado, pedimos que encaminhe os respectivos comprovantes para atualização do nosso controle financeiro. Agradecemos pela atenção e colaboração.', false]]);
  y += 2;

  // ── Resumo geral por ano ──
  // Se a tabela inteira (título + cabeçalho + linhas + subtotal) não cabe no que
  // sobrou da página, vai toda para a próxima — assim nunca fica cortada no meio.
  const ALTURA_LINHA = 10; // mm, folga para cada linha da tabela
  const secao = (titulo, linhas = 0) => {
    const precisa = linhas ? 6 + (linhas + 2) * ALTURA_LINHA : 50;
    const cabe = precisa <= PH - 30 - 20; // se nem numa página vazia cabe, deixa quebrar
    if (linhas && cabe ? y + precisa > PH - 30 : y > PH - 50) { doc.addPage(); y = 20; }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(...C.dark);
    doc.text(titulo, mg, y); y += 3;
  };
  const estiloTabela = {
    margin: { left: mg, right: mg, bottom: 30 },
    styles: { fontSize: 9, cellPadding: { top: 3, bottom: 3, left: 4, right: 4 }, textColor: C.dark },
    headStyles: { fillColor: C.primary, textColor: C.white, fontStyle: 'bold' },
    footStyles: { fillColor: C.lgray, textColor: C.dark, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: C.surf },
    showFoot: 'lastPage'
  };

  secao('Resumo por ano', anos.length + (anteriores ? 1 : 0));
  doc.autoTable({
    ...estiloTabela, startY: y,
    head: [['Ano', 'Parcelas em aberto', 'Valor']],
    body: anos.map(a => [String(a.ano), String(a.itens.length), moeda(cobrancaSoma(a.itens, 'valor'))])
      .concat(anteriores ? [['Até 2023', '—', moeda(vAnt)]] : []),
    foot: [['Total', String(todos.length) + (anteriores ? ' + débito anterior' : ''), moeda(tTotal)]],
    didParseCell(d) {
      if (d.column.index === 1) d.cell.styles.halign = 'center';
      if (d.column.index === 2) d.cell.styles.halign = 'right';
    }
  });
  y = doc.lastAutoTable.finalY + 10;

  // ── Uma tabela por ano (detalhada) ──
  anos.forEach(a => {
    secao(`Débitos de ${a.ano}`, a.itens.length);
    doc.autoTable({
      ...estiloTabela, startY: y,
      head: [['Mês de referência', 'Gestão', 'Vencimento', 'Dias em atraso', 'Valor']],
      body: a.itens.map(i => [i.mes, (i.origem === 'Gestão anterior' ? 'Anterior' : 'Atual'), cobrancaData(i.vencimento), String(i.dias), moeda(i.valor)]),
      foot: [[`Subtotal ${a.ano}`, '', '', '', moeda(cobrancaSoma(a.itens, 'valor'))]],
      didParseCell(d) {
        if (d.column.index === 3) d.cell.styles.halign = 'center';
        if (d.column.index === 4) { d.cell.styles.halign = 'right'; if (d.section !== 'head') d.cell.styles.fontStyle = 'bold'; }
      }
    });
    y = doc.lastAutoTable.finalY + 10;
  });

  if (anteriores) {
    secao('Débito anterior a 2024 (gestão anterior)');
    doc.autoTable({
      ...estiloTabela, startY: y,
      head: [['Descrição', 'Valor']],
      body: [[`Débito registrado pela gestão anterior: ${anteriores.descricao}`, moeda(anteriores.valor)]],
      didParseCell(d) { if (d.column.index === 1) d.cell.styles.halign = 'right'; }
    });
    y = doc.lastAutoTable.finalY + 10;
  }

  // ── Total geral em destaque ──
  // Total + assinatura andam juntos: se não cabem os dois, vão os dois para a próxima página.
  if (y + 56 > PH - 25) { doc.addPage(); y = 20; }
  doc.setFillColor(...C.surf); doc.setDrawColor(...C.red); doc.setLineWidth(0.5);
  doc.roundedRect(mg, y, PW - mg * 2, 16, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(...C.dark);
  doc.text('TOTAL GERAL EM ABERTO', mg + 5, y + 10);
  doc.setFontSize(14); doc.setTextColor(...C.red);
  doc.text(moeda(tTotal), PW - mg - 5, y + 10.5, { align: 'right' });
  y += 24;

  // ── Espaço para assinatura do síndico ──
  y += 22;
  doc.setDrawColor(...C.dark); doc.setLineWidth(0.3);
  doc.line(PW / 2 - 40, y, PW / 2 + 40, y);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(...C.dark);
  doc.text('Síndico(a)', PW / 2, y + 5.5, { align: 'center' });

  // ── Rodapé com paginação ──
  const total = doc.internal.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    doc.setPage(p); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...C.gray);
    doc.setDrawColor(...C.lgray); doc.setLineWidth(0.3); doc.line(mg, PH - 22, PW - mg, PH - 22);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(...C.dark);
    doc.text('Condomínio Parque dos Rios - Bloco I', PW / 2, PH - 17, { align: 'center' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...C.gray);
    doc.text('Rua Alice Azevedo, 133 - Capim Macio - Natal/RN - CEP 59080-015', PW / 2, PH - 12.5, { align: 'center' });
    doc.text(`Pág. ${p} de ${total}`, PW / 2, PH - 8, { align: 'center' });
  }

  // O nome do arquivo é a própria unidade (ex.: 101.pdf), sem caracteres perigosos
  doc.save(`${String(unidade).replace(/[^\w\-]+/g, '_')}.pdf`);
}

// Clique no botão "Gerar carta" da tabela de inadimplência
document.addEventListener('click', e => {
  const btn = e.target.closest('[data-carta]');
  if (btn) gerarCartaCobranca(btn.dataset.carta);
});
