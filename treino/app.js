// Meu Treino — app de musculação. Dados ficam só no celular (localStorage).
const KEY = 'treino-v1';
const BIBLIOTECA = {
  'Peito': ['Supino reto', 'Supino inclinado', 'Crucifixo', 'Crossover', 'Flexão de braço'],
  'Costas': ['Puxada frontal', 'Remada curvada', 'Remada baixa', 'Barra fixa', 'Levantamento terra'],
  'Ombros': ['Desenvolvimento', 'Elevação lateral', 'Elevação frontal', 'Remada alta', 'Encolhimento'],
  'Bíceps': ['Rosca direta', 'Rosca alternada', 'Rosca martelo', 'Rosca scott'],
  'Tríceps': ['Tríceps pulley', 'Tríceps testa', 'Tríceps francês', 'Mergulho'],
  'Pernas': ['Agachamento', 'Leg press', 'Cadeira extensora', 'Mesa flexora', 'Stiff', 'Panturrilha em pé', 'Afundo'],
  'Abdômen': ['Abdominal', 'Prancha', 'Elevação de pernas']
};
const PADRAO = {
  routines: [
    { id: 'a', name: 'Treino A — Peito e Tríceps', exercises: ['Supino reto', 'Supino inclinado', 'Crucifixo', 'Tríceps pulley', 'Tríceps testa'] },
    { id: 'b', name: 'Treino B — Costas e Bíceps', exercises: ['Puxada frontal', 'Remada curvada', 'Remada baixa', 'Rosca direta', 'Rosca martelo'] },
    { id: 'c', name: 'Treino C — Pernas e Ombros', exercises: ['Agachamento', 'Leg press', 'Mesa flexora', 'Desenvolvimento', 'Elevação lateral'] }
  ],
  history: [], current: null
};
let S;
try { S = JSON.parse(localStorage.getItem(KEY)) || structuredClone(PADRAO); } catch { S = structuredClone(PADRAO); }
const salvar = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = id => document.getElementById(id);
const num = v => parseFloat(String(v).replace(',', '.')) || 0;
const fmtData = ts => new Date(ts).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });
const volume = ex => ex.reduce((t, e) => t + e.sets.reduce((s, x) => s + num(x.kg) * num(x.reps), 0), 0);

let aba = 'treinos', editando = null, exEvolucao = null;

// ---------- última carga de cada exercício (pré-preenche as séries) ----------
function ultimaVez(nome) {
  for (let i = S.history.length - 1; i >= 0; i--) {
    const e = S.history[i].exercises.find(x => x.name === nome);
    if (e && e.sets.length) return e.sets;
  }
  return null;
}
function melhorCarga(nome, ate) {
  let m = 0;
  S.history.forEach(h => h.exercises.forEach(e => { if (e.name === nome) e.sets.forEach(s => { m = Math.max(m, num(s.kg)); }); }));
  return m;
}

// ---------- telas ----------
function render() {
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.aba === aba));
  const t = $('tela');
  if (S.current) t.innerHTML = telaTreinoAtivo();
  else if (editando) t.innerHTML = telaEditar();
  else if (aba === 'treinos') t.innerHTML = telaTreinos();
  else if (aba === 'historico') t.innerHTML = telaHistorico();
  else t.innerHTML = telaEvolucao();
}

function telaTreinos() {
  const lista = S.routines.map(r => `
    <div class="card">
      <div class="row"><b>${esc(r.name)}</b><button data-act="editar" data-id="${r.id}">✏️</button></div>
      <div class="mut" style="margin:6px 0">${r.exercises.map(esc).join(' · ') || 'Sem exercícios ainda'}</div>
      <button class="pri big" data-act="iniciar" data-id="${r.id}" ${r.exercises.length ? '' : 'disabled'}>▶ Começar treino</button>
    </div>`).join('');
  return `<h2>Escolha seu treino de hoje</h2>${lista}<button class="big" data-act="novo-treino">+ Criar novo treino</button>`;
}

function telaTreinoAtivo() {
  const c = S.current;
  const exs = c.exercises.map((e, i) => {
    const prev = ultimaVez(e.name);
    const dica = prev ? `Última vez: ${prev.map(s => s.kg + 'kg×' + s.reps).join(', ')}` : 'Primeira vez neste exercício';
    return `<div class="card"><div class="row"><b>${esc(e.name)}</b><button class="del" data-act="rem-ex" data-i="${i}">✕</button></div>
      <div class="mut">${esc(dica)}</div>
      <div class="serie cab"><span>#</span><span>kg</span><span>reps</span><span></span></div>
      ${e.sets.map((s, j) => `<div class="serie ${s.done ? 'feita' : ''}"><span class="mut">${j + 1}</span>
        <input inputmode="decimal" value="${esc(s.kg)}" data-i="${i}" data-j="${j}" data-f="kg">
        <input inputmode="numeric" value="${esc(s.reps)}" data-i="${i}" data-j="${j}" data-f="reps">
        <button class="${s.done ? 'ok' : ''}" data-act="check" data-i="${i}" data-j="${j}">✓</button></div>`).join('')}
      <div class="row" style="margin-top:8px"><button data-act="add-serie" data-i="${i}">+ Série</button>
      ${e.sets.length > 1 ? `<button class="del" data-act="rem-serie" data-i="${i}">− Série</button>` : ''}</div></div>`;
  }).join('');
  return `<div class="row"><h2 style="margin:0">${esc(c.name)}</h2><span class="mut" id="cron"></span></div>
    <div style="height:10px"></div>${exs}
    <button class="pri big" data-act="finalizar">🏁 Finalizar treino</button>
    <button class="del big" data-act="cancelar">Cancelar treino</button>`;
}

function telaEditar() {
  const r = S.routines.find(x => x.id === editando);
  const opts = Object.entries(BIBLIOTECA).map(([m, l]) => `<optgroup label="${m}">${l.map(n => `<option>${esc(n)}</option>`).join('')}</optgroup>`).join('');
  return `<h2>Editar treino</h2>
    <input class="txt" id="ed-nome" value="${esc(r.name)}" data-act="nome">
    <h2>Exercícios</h2>
    ${r.exercises.map((n, i) => `<div class="card row"><span>${esc(n)}</span><span>
      <button data-act="ex-sobe" data-i="${i}">↑</button> <button class="del" data-act="ex-tira" data-i="${i}">✕</button></span></div>`).join('')}
    <div class="card"><b>Adicionar exercício</b><div style="height:8px"></div>
      <select id="ed-sel">${opts}</select>
      <button class="big" data-act="ex-add">+ Adicionar da lista</button>
      <div style="height:8px"></div><input class="txt" id="ed-livre" placeholder="Ou digite um exercício seu">
      <button class="big" data-act="ex-add-livre">+ Adicionar o meu</button></div>
    <button class="pri big" data-act="editar-ok">Pronto</button>
    <button class="del big" data-act="apagar-treino">Apagar este treino</button>`;
}

function telaHistorico() {
  if (!S.history.length) return `<div class="card mut">Nenhum treino feito ainda. Quando você finalizar o primeiro, ele aparece aqui. 😉</div>`;
  return `<h2>Treinos feitos</h2>` + [...S.history].reverse().map(h => `
    <div class="card"><div class="row"><b>${esc(h.routineName)}</b><span class="mut">${fmtData(h.date)}</span></div>
    <div class="mut">${Math.round(h.duration / 60)} min · ${Math.round(volume(h.exercises))} kg de volume</div>
    <div style="margin-top:6px">${h.exercises.map(e => `<span class="tag">${esc(e.name)} · ${e.sets.length}×</span>`).join('')}</div>
    <button class="del" data-act="apagar-hist" data-id="${h.id}">Apagar</button></div>`).join('');
}

function telaEvolucao() {
  const nomes = [...new Set(S.history.flatMap(h => h.exercises.map(e => e.name)))];
  if (!nomes.length) return `<div class="card mut">Faça seu primeiro treino para ver a evolução das cargas aqui. 📈</div>`;
  if (!exEvolucao || !nomes.includes(exEvolucao)) exEvolucao = nomes[0];
  const pts = S.history.map(h => { const e = h.exercises.find(x => x.name === exEvolucao); return e && { d: h.date, kg: Math.max(0, ...e.sets.map(s => num(s.kg))) }; }).filter(Boolean);
  const total = S.history.length, vol = S.history.reduce((t, h) => t + volume(h.exercises), 0);
  const max = Math.max(...pts.map(p => p.kg)), min = Math.min(...pts.map(p => p.kg));
  const W = 320, H = 180, X = i => 20 + (pts.length < 2 ? 140 : i * (W - 40) / (pts.length - 1));
  const Y = v => H - 25 - (max === min ? 50 : (v - min) / (max - min) * (H - 60));
  const linha = pts.map((p, i) => `${X(i)},${Y(p.kg)}`).join(' ');
  const svg = `<svg viewBox="0 0 ${W} ${H}"><polyline points="${linha}" fill="none" stroke="#ff6b2c" stroke-width="3"/>
    ${pts.map((p, i) => `<circle cx="${X(i)}" cy="${Y(p.kg)}" r="4" fill="#ff6b2c"/><text x="${X(i)}" y="${Y(p.kg) - 9}" fill="#e8ecf1" font-size="11" text-anchor="middle">${p.kg}</text>`).join('')}</svg>`;
  return `<h2>Resumo</h2><div class="card grid"><div><b>${total}</b><span class="mut">treinos</span></div>
    <div><b>${Math.round(vol / 1000 * 10) / 10}t</b><span class="mut">levantadas</span></div><div><b>${max}kg</b><span class="mut">recorde aqui</span></div></div>
    <h2>Carga por treino</h2><select id="sel-ex" class="txt">${nomes.map(n => `<option ${n === exEvolucao ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
    <div style="height:10px"></div>${svg}<p class="mut">Mostra a maior carga (kg) que você usou em cada treino.</p>`;
}

// ---------- ações ----------
function iniciar(id) {
  const r = S.routines.find(x => x.id === id);
  S.current = { name: r.name, start: Date.now(), exercises: r.exercises.map(n => novoEx(n)) };
  salvar(); render();
}
function novoEx(n) {
  const prev = ultimaVez(n);
  const sets = (prev || [{ kg: '', reps: '' }, { kg: '', reps: '' }, { kg: '', reps: '' }]).map(s => ({ kg: s.kg, reps: s.reps, done: false }));
  return { name: n, sets };
}
function finalizar() {
  const c = S.current;
  const exs = c.exercises.map(e => ({ name: e.name, sets: e.sets.filter(s => s.done).map(s => ({ kg: num(s.kg), reps: num(s.reps) })) })).filter(e => e.sets.length);
  if (!exs.length && !confirm('Você não marcou nenhuma série como feita. Finalizar mesmo assim (sem salvar)?')) return;
  if (exs.length) {
    const recordes = exs.filter(e => Math.max(...e.sets.map(s => s.kg)) > melhorCarga(e.name)).map(e => e.name);
    S.history.push({ id: String(Date.now()), date: Date.now(), routineName: c.name, duration: (Date.now() - c.start) / 1000, exercises: exs });
    if (recordes.length) alert('🏆 Novo recorde de carga em: ' + recordes.join(', '));
  }
  S.current = null; aba = 'historico'; fimDescanso(); salvar(); render();
}

// ---------- descanso ----------
let tDesc = null, fimDesc = 0;
function descanso(seg) {
  fimDesc = Date.now() + seg * 1000; $('descanso').hidden = false; clearInterval(tDesc);
  tDesc = setInterval(tickDesc, 250); tickDesc();
}
function tickDesc() {
  const r = Math.ceil((fimDesc - Date.now()) / 1000);
  if (r <= 0) { fimDescanso(); try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch {} return; }
  $('desc-tempo').textContent = Math.floor(r / 60) + ':' + String(r % 60).padStart(2, '0');
}
function fimDescanso() { clearInterval(tDesc); $('descanso').hidden = true; }
setInterval(() => { const el = $('cron'); if (el && S.current) { const m = Math.floor((Date.now() - S.current.start) / 60000); el.textContent = '⏱ ' + m + ' min'; } }, 1000);

// ---------- eventos ----------
document.addEventListener('click', ev => {
  const nav = ev.target.closest('[data-aba]');
  if (nav) { aba = nav.dataset.aba; editando = null; render(); return; }
  const b = ev.target.closest('[data-act]'); if (!b) return;
  const { act, id } = b.dataset, i = +b.dataset.i, j = +b.dataset.j, c = S.current;
  const r = editando && S.routines.find(x => x.id === editando);
  switch (act) {
    case 'iniciar': iniciar(id); return;
    case 'editar': editando = id; break;
    case 'editar-ok': editando = null; break;
    case 'novo-treino': { const n = 't' + Date.now(); S.routines.push({ id: n, name: 'Novo treino', exercises: [] }); editando = n; break; }
    case 'apagar-treino': if (!confirm('Apagar este treino? (o histórico continua guardado)')) return; S.routines = S.routines.filter(x => x.id !== editando); editando = null; break;
    case 'ex-add': r.exercises.push($('ed-sel').value); break;
    case 'ex-add-livre': { const v = $('ed-livre').value.trim(); if (!v) return; r.exercises.push(v); break; }
    case 'ex-tira': r.exercises.splice(i, 1); break;
    case 'ex-sobe': if (i > 0) [r.exercises[i - 1], r.exercises[i]] = [r.exercises[i], r.exercises[i - 1]]; break;
    case 'check': { const s = c.exercises[i].sets[j]; s.done = !s.done; if (s.done) descanso(90); else fimDescanso(); break; }
    case 'add-serie': { const e = c.exercises[i], l = e.sets[e.sets.length - 1] || { kg: '', reps: '' }; e.sets.push({ kg: l.kg, reps: l.reps, done: false }); break; }
    case 'rem-serie': c.exercises[i].sets.pop(); break;
    case 'rem-ex': c.exercises.splice(i, 1); break;
    case 'finalizar': finalizar(); return;
    case 'cancelar': if (!confirm('Cancelar e perder este treino?')) return; S.current = null; fimDescanso(); break;
    case 'apagar-hist': if (!confirm('Apagar este treino do histórico?')) return; S.history = S.history.filter(h => h.id !== id); break;
    case 'desc-mais': fimDesc += 15000; tickDesc(); return;
    case 'desc-fim': fimDescanso(); return;
  }
  salvar(); render();
});
document.addEventListener('input', ev => {
  const t = ev.target;
  if (t.dataset.f && S.current) { S.current.exercises[+t.dataset.i].sets[+t.dataset.j][t.dataset.f] = t.value; salvar(); }
  if (t.id === 'ed-nome') { S.routines.find(x => x.id === editando).name = t.value; salvar(); }
});
document.addEventListener('change', ev => { if (ev.target.id === 'sel-ex') { exEvolucao = ev.target.value; render(); } });
render();
