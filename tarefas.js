// ── Painel de Demandas (quadro público do Trello) ─────────────
// Funciona como um mural: os cartões mudam de coluna no Trello
// (A fazer → Fazendo → Feito) e esta tela mostra igual.
// 1º lê o Trello direto (quadro público, sem chave); se não der, lê tarefas.json,
// a cópia que o GitHub atualiza sozinho a cada 30 minutos
// (.github/workflows/trello.yml). Não usa chave nem senha.
const TRELLO_QUADRO = '89pMYl6c';
const TRELLO_URL = 'https://trello.com/b/89pMYl6c/tarefas-do-bloco-i';
const TAREFAS_FEITO_MAX = 8; // em "Feito", mostra só os mais recentes; o resto fica em "ver mais"
let tarefasCarregadoEm = 0;

async function tarefasDoTrello() {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 6000);
  try {
    const url = `https://api.trello.com/1/boards/${TRELLO_QUADRO}/lists?cards=open&fields=name` +
      '&card_fields=name,desc,due,dueComplete,labels,shortUrl,dateLastActivity';
    const r = await fetch(url, { signal: ctrl.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const listas = await r.json();
    return {
      atualizado: new Date().toISOString(), aoVivo: true, quadro: TRELLO_URL,
      listas: listas.map(l => ({ nome: l.name, cartoes: (l.cards || []).map(c => ({
        titulo: c.name, descricao: (c.desc || '').slice(0, 400), prazo: c.due, concluido: !!c.dueComplete,
        etiquetas: (c.labels || []).map(e => ({ nome: e.name, cor: e.color })), mudou: c.dateLastActivity, link: c.shortUrl })) }))
    };
  } finally { clearTimeout(t); }
}

async function carregarTarefas() {
  const box = document.getElementById('tarefas-quadro');
  if (!box) return;
  let dados = null;
  try { dados = await tarefasDoTrello(); } catch (e) { /* sem problema: usa a cópia */ }
  if (!dados) {
    try {
      const r = await fetch('tarefas.json', { cache: 'no-cache' });
      if (r.ok) dados = await r.json();
    } catch (e) { /* offline */ }
  }
  if (!dados) {
    box.innerHTML = '<div class="card" style="text-align:center;color:var(--text-muted)">Não foi possível carregar as tarefas agora. Tente de novo mais tarde.</div>';
    return;
  }
  tarefasCarregadoEm = Date.now();
  renderTarefas(dados);
}

// Tira a marcação do Trello (negrito, links etc.) e deixa só o texto
function tarefaTextoSimples(s) {
  return String(s || '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_`#>~]+/g, '').replace(/\s+/g, ' ').trim();
}

const TAREFA_CORES = { green: '#38a169', yellow: '#d69e2e', orange: '#dd6b20', red: '#e53e3e', purple: '#805ad5',
  blue: '#3182ce', sky: '#0bc5ea', lime: '#68d391', pink: '#ed64a6', black: '#4a5568' };

function tarefaColunaInfo(nome) {
  const n = manutNorm(nome);
  if (n.startsWith('feit') || n.includes('conclu')) return { icone: '✅', classe: 'tf-feito' };
  if (n.startsWith('fazendo') || n.includes('andamento')) return { icone: '🔨', classe: 'tf-fazendo' };
  return { icone: '📝', classe: 'tf-afazer' };
}

function renderTarefas(dados) {
  const box = document.getElementById('tarefas-quadro');
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  const cartao = (c, feito) => {
    let prazo = '';
    if (c.prazo) {
      const d = new Date(c.prazo);
      if (!isNaN(d)) {
        const dia = new Date(d); dia.setHours(0, 0, 0, 0);
        const atrasado = !feito && !c.concluido && dia < hoje;
        prazo = `<div class="tf-prazo${atrasado ? ' tf-atrasado' : ''}">📅 Prazo: ${d.toLocaleDateString('pt-BR')}${atrasado ? ' (atrasado)' : ''}${c.concluido ? ' ✔' : ''}</div>`;
      }
    }
    const desc = tarefaTextoSimples(c.descricao);
    const descCurta = desc.length > 140 ? desc.slice(0, 140).trim() + '…' : desc;
    const etiquetas = (c.etiquetas || []).filter(e => e.nome || e.cor).map(e =>
      `<span class="tf-etiqueta" style="background:${TAREFA_CORES[(e.cor || '').replace(/_.*/, '')] || '#a0aec0'}">${escHtml(e.nome || ' ')}</span>`).join('');
    return `<div class="tf-cartao">
      ${etiquetas ? `<div class="tf-etiquetas">${etiquetas}</div>` : ''}
      <div class="tf-titulo">${escHtml(c.titulo)}</div>
      ${descCurta ? `<div class="tf-desc">${escHtml(descCurta)}</div>` : ''}
      ${prazo}</div>`;
  };
  box.innerHTML = (dados.listas || []).map(l => {
    const info = tarefaColunaInfo(l.nome);
    const feito = info.classe === 'tf-feito';
    let itens = l.cartoes || [];
    if (feito) itens = [...itens].sort((a, b) => String(b.mudou || '').localeCompare(String(a.mudou || '')));
    const vis = feito ? itens.slice(0, TAREFAS_FEITO_MAX) : itens;
    const resto = feito ? itens.slice(TAREFAS_FEITO_MAX) : [];
    return `<section class="tf-coluna ${info.classe}" aria-label="${escHtml(l.nome)}">
      <h3 class="tf-cabeca"><span>${info.icone} ${escHtml(l.nome)}</span><span class="tf-conta">${itens.length}</span></h3>
      ${vis.length ? vis.map(c => cartao(c, feito)).join('') : '<p class="tf-vazio">Nada aqui no momento.</p>'}
      ${resto.length ? `<details class="tf-mais"><summary>Ver mais ${resto.length}</summary>${resto.map(c => cartao(c, true)).join('')}</details>` : ''}
    </section>`;
  }).join('');
  const quando = dados.atualizado ? new Date(dados.atualizado) : null;
  const rodape = document.getElementById('tarefas-rodape');
  if (rodape) rodape.innerHTML = (dados.aoVivo ? 'Atualizado agora, direto do Trello' :
      quando && !isNaN(quando) ? `Atualizado em ${quando.toLocaleDateString('pt-BR')} às ${quando.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : '') +
    ` · <a href="${TRELLO_URL}" target="_blank" rel="noopener">Ver o quadro no Trello</a>`;
}

// Carrega ao abrir a tela (e de novo se passaram 5 minutos)
document.querySelectorAll('[data-tab="tarefas"]').forEach(b => b.addEventListener('click', () => {
  if (Date.now() - tarefasCarregadoEm > 5 * 60 * 1000) carregarTarefas();
}));
if (location.hash.replace('#', '') === 'tarefas') carregarTarefas();
