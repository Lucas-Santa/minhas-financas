/* Minhas Finanças — app 100% local (dados no localStorage do navegador). */
'use strict';

// ---------- Estado ----------
const STORE_KEY = 'mf.data.v1';
const PREF_KEY = 'mf.prefs.v1';
const PALETTE = ['#2f7de1', '#e0523c', '#11a36a', '#f2b705', '#8b5cf6', '#ec4899', '#0ea5b7', '#f97316', '#64748b', '#84cc16', '#a16207', '#be123c'];

const DEFAULT_TAGS = [
  ['Moradia', '#8b5cf6'], ['Alimentação', '#f2b705'], ['Transporte', '#0ea5b7'], ['Saúde', '#11a36a'],
  ['Lazer', '#e0523c'], ['Assinaturas', '#ec4899'], ['Contas fixas', '#64748b'], ['Investimentos', '#2f7de1'],
  ['Renda', '#11804a'], ['Negócios', '#f97316'], ['Compras', '#a16207'],
];
const DEFAULT_RULES = [
  ['aluguel', 'Moradia'], ['pjbank', 'Moradia'], ['condom', 'Moradia'],
  ['ifood', 'Alimentação'], ['mercado', 'Alimentação'], ['supermerc', 'Alimentação'], ['padaria', 'Alimentação'],
  ['99', 'Transporte'], ['uber', 'Transporte'], ['posto', 'Transporte'], ['pedagio', 'Transporte'], ['sem parar', 'Transporte'],
  ['farmac', 'Saúde'], ['drogaria', 'Saúde'], ['trasmontano', 'Saúde'],
  ['netflix', 'Assinaturas'], ['spotify', 'Assinaturas'], ['google', 'Assinaturas'], ['adobe', 'Assinaturas'], ['playstation', 'Assinaturas'], ['claude', 'Assinaturas'],
  ['claro', 'Contas fixas'], ['piratininga', 'Contas fixas'], ['cpfl', 'Contas fixas'], ['sabesp', 'Contas fixas'], ['simples nacional', 'Negócios'], ['kiwify', 'Negócios'],
];

function uid() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); }

function emptyData() {
  const tags = DEFAULT_TAGS.map(([name, color]) => ({ id: uid(), name, color }));
  const byName = Object.fromEntries(tags.map(t => [t.name, t.id]));
  return {
    version: 1,
    profile: { name: '' },
    accounts: [],
    transactions: [],
    tags,
    rules: DEFAULT_RULES.map(([match, tag]) => ({ id: uid(), match, tagId: byName[tag] })),
    budgets: {},
    goals: [],
    billsPaid: {},
  };
}

let data = load();
let prefs = loadPrefs();
const ui = {
  month: monthKey(new Date()),
  donutMode: 'out',
  histRange: 6,
  tx: { q: '', account: '', tag: '', type: '', month: monthKey(new Date()), day: '', untagged: false },
};

function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return Object.assign(emptyData(), JSON.parse(raw));
  } catch (e) { /* armazenamento indisponível */ }
  return emptyData();
}
function touch() { /* a sincronização detecta as mudanças sozinha */ }
function fresh(list, obj) { return list.find(x => x.id === obj.id) || (list.push(obj), obj); }
function loadPrefs() {
  try { return JSON.parse(localStorage.getItem(PREF_KEY)) || {}; } catch (e) { return {}; }
}
function savePrefs() { try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch (e) { /* ignora */ } }

// ---------- Utilidades ----------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const fmt = v => BRL.format(Math.round((v || 0) * 100) / 100 + 0);
const money = (v, cls = '') => `<span class="money num ${cls}">${fmt(v)}</span>`;
function short(v) {
  const a = Math.abs(v);
  if (a >= 1e6) return 'R$ ' + (v / 1e6).toFixed(1).replace('.', ',') + 'mi';
  if (a >= 1e3) return 'R$ ' + (v / 1e3).toFixed(1).replace('.', ',') + 'mil';
  return 'R$ ' + Math.round(v);
}
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MONTHS_S = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
function pad(n) { return String(n).padStart(2, '0'); }
function monthKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1); }
function todayISO() { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function addMonths(key, n) { const [y, m] = key.split('-').map(Number); return monthKey(new Date(y, m - 1 + n, 1)); }
function monthLabel(key) { const [y, m] = key.split('-').map(Number); return MONTHS[m - 1] + ' ' + y; }
function fmtDate(iso) { const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; }
function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

function tagById(id) { return data.tags.find(t => t.id === id); }
function accById(id) { return data.accounts.find(a => a.id === id); }
function signed(t) { return t.type === 'in' ? t.amount : -t.amount; }
function isExpense(t) { return t.type === 'out' && !t.transfer; }
function isIncome(t) { return t.type === 'in' && !t.transfer; }
function isInvest(t) { return t.type === 'out' && t.transfer && (t.tags || []).some(id => (tagById(id) || {}).name === 'Investimentos'); }
const pctStr = (v, total) => total ? (v / total * 100).toFixed(1).replace('.', ',') + '%' : '–';
function txInMonth(key) { return data.transactions.filter(t => t.date.startsWith(key)); }

function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => { el.hidden = true; }, 2600);
}

// ---------- Cálculos ----------
function accountBalance(acc) {
  return (Number(acc.initial) || 0) + data.transactions.filter(t => t.accountId === acc.id).reduce((s, t) => s + signed(t), 0);
}
function cashBalance() {
  return data.accounts.filter(a => a.kind !== 'cartao').reduce((s, a) => s + accountBalance(a), 0);
}
function monthTotals(key) {
  const txs = txInMonth(key);
  const income = txs.filter(isIncome).reduce((s, t) => s + t.amount, 0);
  const expense = txs.filter(isExpense).reduce((s, t) => s + t.amount, 0);
  return { income, expense, result: income - expense, txs };
}
function billKeyFor(acc, iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const closing = Number(acc.closingDay) || 1;
  let key = y + '-' + pad(m);
  if (d >= closing) key = addMonths(key, 1);
  return key;
}
function bills(acc) {
  const map = {};
  data.transactions.filter(t => t.accountId === acc.id).forEach(t => {
    const k = billKeyFor(acc, t.date);
    map[k] = map[k] || { key: k, total: 0, payments: 0, count: 0 };
    if (t.type === 'out') { map[k].total += t.amount; map[k].count++; }
    else if (t.transfer) map[k].payments += t.amount;
    else map[k].total -= t.amount;
  });
  return Object.values(map).sort((a, b) => a.key.localeCompare(b.key));
}
function dueOf(a, key) { return `${key}-${pad(Math.min(Number(a.dueDay) || 10, 28))}`; }
function nextBill(a) { const t = todayISO(); return bills(a).find(b => !data.billsPaid[a.id + ':' + b.key] && dueOf(a, b.key) >= t); }
function applyRules(t) {
  if (t.tags && t.tags.length) return t;
  const d = (t.description || '').toLowerCase();
  const hits = [];
  data.rules.forEach(r => {
    if (!r.match || !r.tagId || !tagById(r.tagId)) return;
    const m = r.match.toLowerCase();
    const re = new RegExp('(^|[^a-z0-9])' + m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z0-9]|$)');
    if (re.test(d) && !hits.includes(r.tagId)) hits.push(r.tagId);
  });
  t.tags = hits.slice(0, 1);
  if (/pagamento.*fatura|pagamento recebido|pgto.*cart|transfer[eê]ncia entre contas|aplica[cç][aã]o|resgate/i.test(t.description || '')) t.transfer = true;
  return t;
}

// ---------- SVG ----------
function donutSVG(parts, total, centerTop, centerBottom, fv = fmt) {
  const r = 70, c = 2 * Math.PI * r; let off = 0;
  const segs = parts.filter(p => p.value > 0).map(p => {
    const len = total ? (p.value / total) * c : 0;
    const s = `<circle r="${r}" cx="100" cy="100" fill="none" stroke="${p.color}" stroke-width="26" stroke-dasharray="${Math.max(len - 1.5, 0)} ${c}" stroke-dashoffset="${-off}" transform="rotate(-90 100 100)"><title>${esc(p.name)}: ${fv(p.value)}</title></circle>`;
    off += len; return s;
  }).join('');
  return `<svg viewBox="0 0 200 200" width="210" height="210" role="img" aria-label="Gráfico de rosca">
    <circle r="${r}" cx="100" cy="100" fill="none" stroke="var(--surface-2)" stroke-width="26"/>${segs}
    <text x="100" y="98" text-anchor="middle" font-size="15" font-weight="700" fill="var(--text)" class="money">${esc(centerTop)}</text>
    <text x="100" y="118" text-anchor="middle" font-size="11" fill="var(--muted)">${esc(centerBottom)}</text></svg>`;
}
function historySVG(rows) {
  const W = Math.max(340, Math.min(760, window.innerWidth - 90)), H = 240, P = { l: 56, r: 12, t: 14, b: 30 };
  const max = Math.max(1, ...rows.flatMap(r => [r.income, r.expense]));
  const step = (W - P.l - P.r) / rows.length;
  const bw = Math.min(26, step / 3);
  const y = v => P.t + (H - P.t - P.b) * (1 - v / max);
  let g = '';
  for (let i = 0; i <= 4; i++) {
    const v = (max / 4) * i, yy = y(v);
    g += `<line x1="${P.l}" x2="${W - P.r}" y1="${yy}" y2="${yy}" stroke="var(--border)"/><text x="${P.l - 6}" y="${yy + 4}" text-anchor="end" font-size="11" fill="var(--muted)" class="money">${short(v)}</text>`;
  }
  let pts = [];
  rows.forEach((r, i) => {
    const cx = P.l + step * i + step / 2;
    g += `<rect x="${cx - bw - 2}" y="${y(r.income)}" width="${bw}" height="${H - P.b - y(r.income)}" rx="4" fill="var(--green)"><title>Receitas ${r.label}: ${fmt(r.income)}</title></rect>`;
    g += `<rect x="${cx + 2}" y="${y(r.expense)}" width="${bw}" height="${H - P.b - y(r.expense)}" rx="4" fill="var(--red)"><title>Despesas ${r.label}: ${fmt(r.expense)}</title></rect>`;
    g += `<text x="${cx}" y="${H - 10}" text-anchor="middle" font-size="11" fill="var(--muted)">${r.label}</text>`;
    pts.push(cx);
  });
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Histórico de receitas e despesas">${g}</svg>`;
}

// ---------- Páginas ----------
const routes = { inicio, transacoes, orcamento, contas, faturas, tags: tagsPage, metas, progresso, dados, ia, ajuda };

function render() {
  if (sync.locked) { $('#app').innerHTML = lockScreen(); bindLock(); return; }
  const route = (location.hash.replace('#/', '').split('?')[0]) || 'inicio';
  const fn = routes[route] || inicio;
  $$('.sidebar nav a').forEach(a => a.classList.toggle('active', a.dataset.route === (routes[route] ? route : 'inicio')));
  $('#app').innerHTML = fn();
  document.body.classList.remove('menu-open');
  bindPage(route);
}

function monthNav() {
  return `<div class="month-nav"><button class="btn sm" data-act="prevMonth" aria-label="Mês anterior">‹</button><strong>${cap(monthLabel(ui.month))}</strong><button class="btn sm" data-act="nextMonth" aria-label="Próximo mês">›</button></div>`;
}

function inicio() {
  if (!data.accounts.length && !data.transactions.length) return onboarding();
  const { income, expense, result, txs } = monthTotals(ui.month);
  const greet = data.profile.name ? `Olá, ${esc(data.profile.name)}.` : 'Olá.';
  return `
  <div class="page-head"><div><h1>${greet}</h1><div class="muted">O que está acontecendo no mês?</div></div><span class="spacer"></span>${monthNav()}
    <button class="btn primary" data-act="newTx">+ Transação</button></div>
  <div class="grid kpis">
    <div class="card"><div class="kpi-label">Resultado do período</div><div class="kpi-value ${result >= 0 ? 'pos' : 'neg'}">${money(result)}</div><div class="kpi-foot">receitas − despesas</div></div>
    <div class="card"><div class="kpi-label">Receitas</div><div class="kpi-value pos">${money(income)}</div><div class="kpi-foot">${txs.filter(isIncome).length} entradas</div></div>
    <div class="card"><div class="kpi-label">Despesas</div><div class="kpi-value neg">${money(expense)}</div><div class="kpi-foot">${txs.filter(isExpense).length} saídas</div></div>
    <div class="card"><div class="kpi-label">Saldo em conta</div><div class="kpi-value">${money(cashBalance())}</div><div class="kpi-foot">contas + investimentos (sem cartões)</div></div>
  </div>
  <div class="grid two">
    <div class="card">${calendarCard(txs)}</div>
    <div class="card">${tagsCard(txs)}</div>
  </div>
  <div class="card">${incomeCard(txs)}</div>
  <div class="card">${historyCard()}</div>`;
}

function incomeCard(txs) {
  const income = txs.filter(isIncome).reduce((s, t) => s + t.amount, 0);
  const parts = tagBreakdown(txs.filter(t => isExpense(t) || isInvest(t)));
  const used = parts.reduce((s, p) => s + p.value, 0);
  const left = income - used;
  const head = `<h2>Para onde foi sua renda</h2><p class="sub">Quanto da renda de ${monthLabel(ui.month)} foi para cada tag (investimentos incluídos)</p>`;
  if (!income) return head + '<p class="muted">Sem receitas neste mês.</p>';
  const rows = left > 0 ? parts.concat([{ id: '_left', name: 'Sobrou', color: 'var(--green)', value: left }]) : parts;
  const scale = Math.max(income, used);
  return head + `
    <div class="stack">${rows.map(p => `<i style="width:${(p.value / scale * 100).toFixed(2)}%;background:${p.color}" title="${esc(p.name)}: ${pctStr(p.value, income)}"></i>`).join('')}</div>
    <div class="legend" style="margin-top:14px">${rows.map(p => `
      <div class="legend-row"><span class="dot" style="background:${p.color}"></span><span>${p.id === '_left' ? '<b>Sobrou</b>' : esc(p.name)}</span>
      <span class="bar"><i style="width:${Math.min(100, p.value / income * 100).toFixed(1)}%;background:${p.color}"></i></span>
      <span class="num money">${fmt(p.value)}</span><span class="pct">${pctStr(p.value, income)}</span></div>`).join('')}</div>
    <p style="margin-top:12px;font-size:14px">${left >= 0
      ? `Renda <b class="money">${fmt(income)}</b> · usou <b class="money">${fmt(used)}</b> (${pctStr(used, income)}) · sobrou <b class="pos money">${fmt(left)}</b> (${pctStr(left, income)})`
      : `Renda <b class="money">${fmt(income)}</b> · usou <b class="neg money">${fmt(used)}</b> (${pctStr(used, income)}). Passou <b class="neg money">${fmt(-left)}</b> da renda.`}</p>`;
}

function onboarding() {
  return `<div class="card empty-state">
    <h3>Bem-vindo ao seu controle financeiro</h3>
    <p>Comece cadastrando suas contas (Nubank, Santander, Inter…) e depois importe o extrato (CSV ou OFX) ou lance as transações.</p>
    <p class="muted">🔒 Seus dados ficam criptografados e iguais em todos os seus aparelhos.</p>
    <div class="modal-actions" style="justify-content:center">
      <button class="btn primary" data-act="newAccount">+ Cadastrar conta</button>
      <a class="btn" href="#/dados">Importar extrato / backup</a>
      <button class="btn" data-act="demo">Ver com dados de exemplo</button>
    </div></div>`;
}

function calendarCard(txs) {
  const [y, m] = ui.month.split('-').map(Number);
  const first = new Date(y, m - 1, 1).getDay();
  const days = new Date(y, m, 0).getDate();
  const perDay = {};
  txs.filter(isExpense).forEach(t => { const d = Number(t.date.slice(8, 10)); perDay[d] = (perDay[d] || 0) + t.amount; });
  const vals = Object.values(perDay); const max = Math.max(1, ...vals);
  const total = vals.reduce((a, b) => a + b, 0);
  const withOut = vals.length;
  let maxDay = 0, maxVal = 0; Object.entries(perDay).forEach(([d, v]) => { if (v > maxVal) { maxVal = v; maxDay = d; } });
  const today = todayISO();
  const pastDays = today.startsWith(ui.month) ? Number(today.slice(8)) : (ui.month < today.slice(0, 7) ? days : 0);
  let cells = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'].map(d => `<div class="dow">${d}</div>`).join('');
  for (let i = 0; i < first; i++) cells += '<div class="day blank"></div>';
  for (let d = 1; d <= days; d++) {
    const v = perDay[d] || 0;
    const iso = `${ui.month}-${pad(d)}`;
    const intensity = v ? 0.12 + 0.88 * Math.sqrt(v / max) : 0;
    const style = v ? `style="background: rgba(var(--heat-rgb), ${intensity.toFixed(2)})"` : '';
    const cls = ['day', v ? '' : 'empty', intensity > 0.6 ? 'hot' : '', iso === today ? 'today' : ''].join(' ');
    cells += `<div class="${cls}" ${style} data-day="${iso}" title="${fmtDate(iso)}: ${fmt(v)}"><span class="d">${d}</span><span class="v money">${v ? (v < 1000 ? '<span class="cur">R$ </span>' : '') + short(v).replace('R$ ', '') : '–'}</span></div>`;
  }
  return `<h2>Saídas por dia</h2><p class="sub">${monthLabel(ui.month)} · quanto saiu em cada dia</p>
    <div style="display:flex;align-items:baseline;gap:10px;margin-bottom:12px;flex-wrap:wrap"><span class="kpi-value money" style="margin:0">${fmt(total)}</span><span class="muted" style="font-size:13px">em ${withOut} dias com saída</span></div>
    <div class="cal">${cells}</div>
    <div class="cal-foot">
      <div>MÉDIA POR DIA<strong class="money">${fmt(pastDays ? total / pastDays : 0)}</strong></div>
      <div>MAIOR DIA<strong class="money">${maxDay ? pad(maxDay) + '/' + pad(m) + ' · ' + short(maxVal) : '–'}</strong></div>
      <div>DIAS SEM SAÍDA<strong>${Math.max(0, pastDays - Object.keys(perDay).filter(d => d <= pastDays).length)}</strong></div>
      <div class="muted" style="align-self:end">Toque num dia para ver as transações</div>
    </div>`;
}

function tagBreakdown(list) {
  const map = {}; let untagged = 0;
  list.forEach(t => {
    const tid = t.tags && t.tags[0];
    if (tid && tagById(tid)) map[tid] = (map[tid] || 0) + t.amount; else untagged += t.amount;
  });
  const parts = Object.entries(map).map(([id, value]) => ({ id, name: tagById(id).name, color: tagById(id).color, value }));
  if (untagged) parts.push({ id: '', name: 'Sem tag', color: '#3a3a40', value: untagged });
  return parts.sort((a, b) => b.value - a.value);
}

function tagsCard(txs) {
  const list = txs.filter(ui.donutMode === 'out' ? isExpense : isIncome);
  const parts = tagBreakdown(list);
  const total = parts.reduce((s, p) => s + p.value, 0);
  const untaggedCount = data.transactions.filter(t => !t.transfer && !(t.tags && t.tags.length)).length;
  const top = parts;
  return `<div class="card-head"><div><h2>Por tags</h2><p class="sub">% de cada tag sobre o total de ${ui.donutMode === 'out' ? 'despesas' : 'receitas'} do mês</p></div><span class="spacer"></span>
      <div class="seg"><button class="${ui.donutMode === 'out' ? 'on' : ''}" data-donut="out">Despesas</button><button class="${ui.donutMode === 'in' ? 'on' : ''}" data-donut="in">Receitas</button></div></div>
    <div class="donut-wrap">${donutSVG(parts, total, short(total), 'total no mês')}</div>
    <div class="legend">${top.length ? top.map(p => `
      <div class="legend-row"><span class="dot" style="background:${p.color}"></span><span>${esc(p.name)}</span>
      <span class="bar"><i style="width:${total ? (p.value / total * 100).toFixed(1) : 0}%;background:${p.color}"></i></span>
      <span class="num money">${fmt(p.value)}</span><span class="pct">${total ? (p.value / total * 100).toFixed(1).replace('.', ',') : 0}%</span></div>`).join('') : '<p class="muted">Sem lançamentos neste mês.</p>'}
    </div>
    <div style="display:flex;flex-direction:column;gap:8px;margin-top:16px">
      <a class="link" href="#/tags">Ver todas as tags <span class="pill">${data.tags.length}</span></a>
      <button class="link" style="text-align:left" data-act="goUntagged">Dar tag às transações sem tag <span class="pill">${untaggedCount}</span></button>
    </div>`;
}

function historyCard() {
  const n = ui.histRange;
  const rows = [];
  for (let i = n - 1; i >= 0; i--) {
    const k = addMonths(ui.month, -i);
    const t = monthTotals(k);
    rows.push({ label: MONTHS_S[Number(k.slice(5)) - 1] + '/' + k.slice(2, 4), income: t.income, expense: t.expense });
  }
  const ti = rows.reduce((s, r) => s + r.income, 0), te = rows.reduce((s, r) => s + r.expense, 0);
  return `<div class="card-head"><div><h2>Histórico financeiro</h2><p class="sub">Receitas <span class="pos">■</span> e despesas <span class="neg">■</span> por mês</p></div><span class="spacer"></span>
    <div class="seg">${[3, 6, 12].map(v => `<button class="${n === v ? 'on' : ''}" data-hist="${v}">${v === 12 ? '1A' : v + 'M'}</button>`).join('')}</div></div>
    ${historySVG(rows)}
    <div class="cal-foot"><div>RECEITAS NO PERÍODO<strong class="pos money">${fmt(ti)}</strong></div><div>DESPESAS NO PERÍODO<strong class="neg money">${fmt(te)}</strong></div><div>RESULTADO<strong class="money ${ti - te >= 0 ? 'pos' : 'neg'}">${fmt(ti - te)}</strong></div><div>MÉDIA DE SOBRA/MÊS<strong class="money">${fmt((ti - te) / n)}</strong></div></div>`;
}

function filteredTx() {
  const f = ui.tx; const q = f.q.trim().toLowerCase();
  return data.transactions.filter(t => {
    if (f.month && !t.date.startsWith(f.month)) return false;
    if (f.day && t.date !== f.day) return false;
    if (f.account && t.accountId !== f.account) return false;
    if (f.tag && !(t.tags || []).includes(f.tag)) return false;
    if (f.type === 'in' && !isIncome(t)) return false;
    if (f.type === 'out' && !isExpense(t)) return false;
    if (f.type === 'transfer' && !t.transfer) return false;
    if (f.untagged && ((t.tags && t.tags.length) || t.transfer)) return false;
    if (q && !(t.description || '').toLowerCase().includes(q) && !(t.notes || '').toLowerCase().includes(q)) return false;
    return true;
  }).sort((a, b) => b.date.localeCompare(a.date));
}

function monthOptions(selected) {
  const set = new Set(data.transactions.map(t => t.date.slice(0, 7))); set.add(monthKey(new Date()));
  return [...set].sort().reverse().map(k => `<option value="${k}" ${k === selected ? 'selected' : ''}>${cap(monthLabel(k))}</option>`).join('');
}

function transacoes() {
  const f = ui.tx; const list = filteredTx();
  const inc = list.filter(isIncome).reduce((s, t) => s + t.amount, 0);
  const exp = list.filter(isExpense).reduce((s, t) => s + t.amount, 0);
  return `<div class="page-head"><h1>Transações</h1><span class="spacer"></span>
    <button class="btn" data-act="bulkTag">Dar tag aos filtrados</button><button class="btn primary" data-act="newTx">+ Transação</button></div>
  <div class="card">
    <div class="filters">
      <input class="search" type="search" id="fq" placeholder="Buscar descrição…" value="${esc(f.q)}">
      <select id="fmonth"><option value="">Todos os meses</option>${monthOptions(f.month)}</select>
      <select id="facc"><option value="">Todas as contas</option>${data.accounts.map(a => `<option value="${a.id}" ${a.id === f.account ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select>
      <select id="ftag"><option value="">Todas as tags</option>${data.tags.map(t => `<option value="${t.id}" ${t.id === f.tag ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>
      <select id="ftype"><option value="">Todos os tipos</option><option value="in" ${f.type === 'in' ? 'selected' : ''}>Receitas</option><option value="out" ${f.type === 'out' ? 'selected' : ''}>Despesas</option><option value="transfer" ${f.type === 'transfer' ? 'selected' : ''}>Transferências</option></select>
    </div>
    <div style="display:flex;gap:16px;flex-wrap:wrap;align-items:center;margin-bottom:10px">
      <label class="check"><input type="checkbox" id="funtag" ${f.untagged ? 'checked' : ''}> Só sem tag</label>
      ${f.day ? `<span class="pill">Dia ${fmtDate(f.day)} <button class="link" data-act="clearDay">✕</button></span>` : ''}
      <span class="spacer" style="flex:1"></span>
      <span class="muted">${list.length} lançamentos · <span class="pos money">${fmt(inc)}</span> · <span class="neg money">${fmt(exp)}</span></span>
    </div>
    ${list.length ? `<div class="table-wrap"><table><thead><tr><th>Data</th><th>Descrição</th><th class="hide-sm">Conta</th><th class="hide-sm">Tag</th><th class="amt">Valor</th></tr></thead><tbody>
      ${list.slice(0, 500).map(t => {
        const tag = tagById((t.tags || [])[0]); const acc = accById(t.accountId);
        return `<tr data-tx="${t.id}" style="cursor:pointer"><td class="num"><span class="lg-only">${fmtDate(t.date)}</span><span class="sm-only">${t.date.slice(8)}/${t.date.slice(5, 7)}</span></td><td class="desc-cell" title="${esc(t.description)}">${esc(t.description)}${t.transfer ? ' <span class="pill">transferência</span>' : ''}
        <div class="sm-only sub-line">${tag ? `<span class="dot" style="background:${tag.color}"></span>${esc(tag.name)}` : (t.transfer ? '' : 'sem tag')}${acc ? ' · ' + esc(acc.name) : ''}</div></td>
        <td class="hide-sm">${acc ? esc(acc.name) : '<span class="muted">—</span>'}</td>
        <td class="hide-sm">${tag ? `<span class="pill"><span class="dot" style="background:${tag.color}"></span>${esc(tag.name)}</span>` : (t.transfer ? '' : '<span class="muted">—</span>')}</td>
        <td class="amt ${t.type === 'in' ? 'pos' : 'neg'}">${money(signed(t))}</td></tr>`;
      }).join('')}</tbody></table></div>${list.length > 500 ? '<p class="muted">Mostrando 500. Use os filtros.</p>' : ''}`
      : '<div class="empty-state">Nenhuma transação com esses filtros.</div>'}
  </div>`;
}

// ---------- Divisão do orçamento (6 partes) ----------
const BUCKETS = [
  { id: 'liberdade', name: 'Liberdade Financeira', color: '#7c6cf0', def: 25, hint: 'Investir: reserva de emergência e os R$100 mil.' },
  { id: 'fixos', name: 'Custos Fixos', color: '#1e8fff', def: 30, hint: 'O que não dá para cortar de uma hora para outra: aluguel, contas, mercado, transporte, saúde, dívidas.' },
  { id: 'conforto', name: 'Conforto', color: '#f472b6', def: 15, hint: 'Deixa a vida mais fácil: Uber/99, delivery, assinaturas, compras.' },
  { id: 'metas', name: 'Metas', color: '#a21caf', def: 15, hint: 'Guardar para gastos previstos: mudança, carro, viagem, presentes.' },
  { id: 'prazeres', name: 'Prazeres', color: '#fb8c00', def: 10, hint: 'Lazer: bar, cinema, eventos, jogos.' },
  { id: 'conhecimento', name: 'Conhecimento', color: '#facc15', def: 5, hint: 'Cursos, mentorias, livros.' },
];
const TAG_BUCKET = { 'Moradia': 'fixos', 'Alimentação': 'fixos', 'Transporte': 'fixos', 'Saúde': 'fixos', 'Contas fixas': 'fixos', 'Dívidas': 'fixos', 'Assinaturas': 'conforto', 'Compras': 'conforto', 'Cuidados pessoais': 'conforto', 'Lazer': 'prazeres', 'Investimentos': 'liberdade' };
const NO_BUCKET_TAGS = ['Renda', 'Reembolsos'];
function allocDefaults() { const o = {}; BUCKETS.forEach(b => { o[b.id] = b.def; }); return o; }
function allocSaved() { return Object.assign(allocDefaults(), (data.profile || {}).alloc || {}); }
function allocTotal(a) { return BUCKETS.reduce((s, b) => s + (Number(a[b.id]) || 0), 0); }
function tagBucket(t) { if (!t) return ''; if (t.bucket !== undefined) return t.bucket; return TAG_BUCKET[t.name] || ''; }
function bucketSpent(txs) {
  const by = {}; BUCKETS.forEach(b => { by[b.id] = 0; }); let out = 0;
  txs.forEach(t => {
    if (isInvest(t)) { by.liberdade += t.amount; return; }
    if (!isExpense(t)) return;
    const b = tagBucket(tagById((t.tags || [])[0]));
    if (b && by[b] !== undefined) by[b] += t.amount; else out += t.amount;
  });
  return { by, out };
}
function allocDonut(a) {
  const total = allocTotal(a);
  return donutSVG(BUCKETS.map(b => ({ name: b.name, value: Number(a[b.id]) || 0, color: b.color })), Math.max(total, 100), total + '%', 'Total', v => v + '%');
}
function divisaoCards(txs) {
  const a = ui.allocDraft || allocSaved(), saved = allocSaved(), total = allocTotal(a);
  const incMonth = txs.filter(isIncome).reduce((s, t) => s + t.amount, 0);
  const base = incMonth || avgIncome().value; const baseLabel = incMonth ? 'renda do mês' : 'média de renda';
  ui.allocBase = base;
  const { by, out } = bucketSpent(txs);
  const saveBucket = id => id === 'liberdade' || id === 'metas';
  return `<div class="grid alloc-grid">
    <div class="card"><h2>Visualização de uso</h2><p class="sub">Como a sua renda deve ser dividida.</p>
      <div class="donut-wrap" id="allocDonut">${allocDonut(a)}</div>
      <div class="alloc-legend">${BUCKETS.map(b => `<span><i class="dot" style="background:${b.color}"></i>${b.name}</span>`).join('')}</div>
      <button class="btn block" id="allocReset">Resetar valores</button></div>
    <div class="card"><div class="card-head"><h2>Controle de orçamento</h2><span class="spacer"></span><span class="pill ${total === 100 ? '' : 'pill-warn'}" id="allocTotal">Total ${total}%</span></div>
      <p class="sub">Defina quanto da ${baseLabel} (${fmt(base)}) vai para cada parte. O total precisa dar 100%.</p>
      ${BUCKETS.map(b => { const p = Number(a[b.id]) || 0; return `<div class="alloc-row"><div class="row"><strong>${b.name}</strong><span class="spacer"></span><b id="alP-${b.id}">${p}%</b></div>
        <input type="range" min="0" max="100" step="1" value="${p}" data-alloc="${b.id}" style="accent-color:${b.color}" aria-label="${b.name}">
        <div class="muted" style="font-size:12px"><span id="alV-${b.id}" class="money">${fmt(base * p / 100)}</span> por mês · ${esc(b.hint)}</div></div>`; }).join('')}
      <button class="btn primary block" id="allocSave" ${total === 100 ? '' : 'disabled'}>Salvar</button></div>
  </div>
  <div class="card" style="margin-bottom:16px"><h2>Planejado x real · ${monthLabel(ui.month)}</h2>
    <p class="sub">Liberdade Financeira conta as transferências com a tag Investimentos. Para mudar a parte de uma tag, use a lista "Limite por tag" abaixo.</p>
    <div class="list">${BUCKETS.map(b => {
      const plan = base * (Number(saved[b.id]) || 0) / 100, real = by[b.id], pct = plan ? real / plan * 100 : 0, sv = saveBucket(b.id);
      const cls = sv ? (pct >= 100 ? '' : 'warn') : (pct > 100 ? 'over' : pct > 80 ? 'warn' : '');
      const msg = sv ? (real >= plan ? 'meta do mês batida' : 'faltam ' + fmt(plan - real)) : (real > plan ? 'passou ' + fmt(real - plan) : 'resta ' + fmt(plan - real));
      return `<div class="list-item"><div class="row"><span class="dot" style="background:${b.color}"></span><strong>${b.name}</strong><span class="spacer"></span>
        <span class="money">${fmt(real)}</span><span class="muted">de ${fmt(plan)}</span></div>
        <div class="progress ${cls}"><i style="width:${Math.min(pct, 100)}%"></i></div>
        <div class="muted" style="font-size:12px">${pct.toFixed(0)}% · ${pctStr(real, base)} da renda · ${msg}</div></div>`;
    }).join('')}
    ${out ? `<div class="muted" style="font-size:13px">Fora da divisão (tags sem parte ou sem tag): <b class="money">${fmt(out)}</b> · ${pctStr(out, base)} da renda</div>` : ''}</div></div>`;
}
function bucketSelect(t) {
  const cur = tagBucket(t);
  return `<select data-bucket="${t.id}" aria-label="Parte de ${esc(t.name)}" style="width:150px"><option value="">Fora da divisão</option>${BUCKETS.map(b => `<option value="${b.id}" ${cur === b.id ? 'selected' : ''}>${b.name}</option>`).join('')}</select>`;
}

function orcamento() {
  const { txs } = monthTotals(ui.month);
  const spent = {}; txs.filter(isExpense).forEach(t => { const id = (t.tags || [])[0]; if (id) spent[id] = (spent[id] || 0) + t.amount; });
  const totalBudget = Object.values(data.budgets).reduce((s, v) => s + (Number(v) || 0), 0);
  const totalSpentBud = data.tags.filter(t => data.budgets[t.id]).reduce((s, t) => s + (spent[t.id] || 0), 0);
  const totalExp = txs.filter(isExpense).reduce((s, t) => s + t.amount, 0);
  const totalInc = txs.filter(isIncome).reduce((s, t) => s + t.amount, 0);
  return `<div class="page-head"><h1>Orçamento</h1><span class="spacer"></span>${monthNav()}</div>
  ${divisaoCards(txs)}
  <div class="grid kpis" style="grid-template-columns:repeat(3,minmax(0,1fr))">
    <div class="card"><div class="kpi-label">Orçado no mês</div><div class="kpi-value">${money(totalBudget)}</div></div>
    <div class="card"><div class="kpi-label">Gasto nas tags orçadas</div><div class="kpi-value neg">${money(totalSpentBud)}</div></div>
    <div class="card"><div class="kpi-label">Disponível</div><div class="kpi-value ${totalBudget - totalSpentBud >= 0 ? 'pos' : 'neg'}">${money(totalBudget - totalSpentBud)}</div></div>
  </div>
  <div class="card"><h2>Limite por tag</h2><p class="sub">Escolha a parte da divisão de cada tag e, se quiser, um limite mensal em reais. Vale para todos os meses.</p>
  <div class="list">${data.tags.filter(t => t.name !== 'Renda').map(t => {
    const b = Number(data.budgets[t.id]) || 0; const s = spent[t.id] || 0; const pct = b ? s / b * 100 : 0;
    return `<div class="list-item"><div class="row"><span class="dot" style="background:${t.color}"></span><strong>${esc(t.name)}</strong><span class="spacer"></span>
      <span class="tag-ctrls">${NO_BUCKET_TAGS.includes(t.name) ? '' : bucketSelect(t)}
      <input type="number" min="0" step="10" data-budget="${t.id}" value="${b || ''}" placeholder="sem limite" aria-label="Limite ${esc(t.name)}" style="width:120px"></span></div>
      <div class="muted" style="font-size:13px">Gasto <b class="money">${fmt(s)}</b> · ${pctStr(s, totalExp)} das despesas${totalInc ? ' · ' + pctStr(s, totalInc) + ' da renda' : ''}</div>
      ${b ? `<div class="progress ${pct > 100 ? 'over' : pct > 80 ? 'warn' : ''}"><i style="width:${Math.min(pct, 100)}%"></i></div><div class="muted" style="font-size:12px">${pct.toFixed(0)}% usado · ${pct > 100 ? 'passou ' + fmt(s - b) : 'resta ' + fmt(b - s)}</div>` : ''}</div>`;
  }).join('')}</div></div>`;
}

const KIND_LABEL = { corrente: 'Conta corrente', pj: 'Conta PJ', cartao: 'Cartão de crédito', investimento: 'Investimento', dinheiro: 'Dinheiro' };

function contas() {
  return `<div class="page-head"><h1>Contas</h1><span class="spacer"></span><button class="btn primary" data-act="newAccount">+ Conta</button></div>
  ${data.accounts.length ? `<div class="grid acc-grid">${data.accounts.map(a => {
    const bal = accountBalance(a);
    if (a.kind === 'cartao') {
      const open = nextBill(a);
      const used = bills(a).filter(b => !data.billsPaid[a.id + ':' + b.key]).reduce((s, b) => s + b.total - b.payments, 0);
      const lim = Number(a.limit) || 0;
      return `<div class="card acc-card" style="--c:${a.color}"><div class="type">${KIND_LABEL[a.kind]}</div><h2>${esc(a.name)}</h2>
        <div class="bal neg">${money(used)}</div><div class="muted" style="font-size:13px">em aberto${lim ? ' de ' + fmt(lim) + ' de limite' : ''}</div>
        ${lim ? `<div class="progress ${used / lim > .3 ? (used / lim > .8 ? 'over' : 'warn') : ''}" style="margin-top:8px"><i style="width:${Math.max(0, Math.min(100, used / lim * 100))}%"></i></div><div class="muted" style="font-size:12px;margin-top:4px">${Math.max(0, used / lim * 100).toFixed(0)}% do limite (ideal: abaixo de 30%)</div>` : ''}
        <div class="muted" style="font-size:12px;margin-top:6px">Fecha dia ${a.closingDay || '—'} · vence dia ${a.dueDay || '—'}${open ? `<br>Próxima a pagar: <b>${monthLabel(open.key)}</b> (vence ${fmtDate(dueOf(a, open.key)).slice(0, 5)}) · <span class="money">${fmt(open.total - open.payments)}</span>` : ''}</div>
        <div class="modal-actions"><button class="btn sm" data-edit-acc="${a.id}">Editar</button><button class="btn sm" data-acc-tx="${a.id}">Transações</button></div></div>`;
    }
    return `<div class="card acc-card" style="--c:${a.color}"><div class="type">${KIND_LABEL[a.kind] || a.kind}</div><h2>${esc(a.name)}</h2>
      <div class="bal ${bal < 0 ? 'neg' : ''}">${money(bal)}</div>
      <div class="modal-actions"><button class="btn sm" data-edit-acc="${a.id}">Editar</button><button class="btn sm" data-acc-tx="${a.id}">Transações</button></div></div>`;
  }).join('')}</div>` : '<div class="card empty-state"><h3>Nenhuma conta</h3><p>Cadastre Nubank, Santander, Inter, cartões e investimentos.</p></div>'}`;
}

function faturas() {
  const cards = data.accounts.filter(a => a.kind === 'cartao');
  if (!cards.length) return `<div class="page-head"><h1>Faturas</h1></div><div class="card empty-state"><h3>Nenhum cartão cadastrado</h3><p>Cadastre um cartão em Contas (com dia de fechamento e vencimento).</p><button class="btn primary" data-act="newAccount">+ Cartão</button></div>`;
  return `<div class="page-head"><h1>Faturas</h1></div>
  <div class="grid">${cards.map(a => {
    const bs = bills(a); const nb = nextBill(a);
    return `<div class="card"><div class="card-head"><div><h2>${esc(a.name)}</h2><p class="sub">Fecha dia ${a.closingDay || '—'} · vence dia ${a.dueDay || '—'}</p></div></div>
    ${bs.length ? `<div class="table-wrap"><table><thead><tr><th>Fatura</th><th class="hide-sm">Vencimento</th><th class="hide-sm">Compras</th><th class="amt">Total</th><th>Status</th></tr></thead><tbody>
    ${bs.map(b => {
      const paid = !!data.billsPaid[a.id + ':' + b.key];
      const due = dueOf(a, b.key);
      const late = !paid && due < todayISO();
      const cur = nb && b.key === nb.key;
      return `<tr${cur ? ' class="cur-bill"' : ''}><td>${cap(monthLabel(b.key))}${cur ? ' <span class="pill">próxima a pagar</span>' : ''}<div class="sm-only sub-line">vence ${fmtDate(due).slice(0, 5)}</div></td><td class="num hide-sm">${fmtDate(due)}</td><td class="hide-sm">${b.count}</td><td class="amt neg">${money(b.total)}</td>
      <td><button class="btn sm ${paid ? '' : late ? 'danger' : ''}" data-bill="${a.id}:${b.key}">${paid ? '✓ Paga' : late ? 'Vencida' : 'Aberta'}</button></td></tr>`;
    }).join('')}</tbody></table></div>` : '<p class="muted">Sem lançamentos neste cartão.</p>'}</div>`;
  }).join('')}</div>`;
}

function tagsPage() {
  const totals = {}; const counts = {};
  data.transactions.filter(t => !t.transfer || isInvest(t)).forEach(t => (t.tags || []).forEach(id => { totals[id] = (totals[id] || 0) + signed(t); counts[id] = (counts[id] || 0) + 1; }));
  const allOut = data.transactions.filter(t => isExpense(t) || isInvest(t)).reduce((s, t) => s + t.amount, 0);
  const allIn = data.transactions.filter(isIncome).reduce((s, t) => s + t.amount, 0);
  const share = id => { const v = totals[id] || 0; return v ? pctStr(Math.abs(v), v < 0 ? allOut : allIn) : '–'; };
  return `<div class="page-head"><h1>Tags</h1><span class="spacer"></span><button class="btn primary" data-act="newTag">+ Tag</button></div>
  <div class="grid two">
    <div class="card"><h2>Suas tags</h2><p class="sub">Total de todos os meses · % sobre o total de despesas (ou de receitas)</p>
      <div class="table-wrap"><table><thead><tr><th>Tag</th><th class="hide-sm">Lanç.</th><th class="amt">Total</th><th class="amt">%</th><th></th></tr></thead><tbody>
      ${data.tags.map(t => `<tr><td><span class="pill"><span class="dot" style="background:${t.color}"></span>${esc(t.name)}</span></td><td class="hide-sm">${counts[t.id] || 0}</td><td class="amt ${(totals[t.id] || 0) >= 0 ? 'pos' : 'neg'}">${money(totals[t.id] || 0)}</td><td class="amt muted">${share(t.id)}</td>
        <td style="text-align:right;white-space:nowrap"><button class="btn sm" data-tag-tx="${t.id}">Ver</button> <button class="btn sm" data-edit-tag="${t.id}">Editar</button></td></tr>`).join('')}
      </tbody></table></div></div>
    <div class="card"><h2>Regras automáticas</h2><p class="sub">Se a descrição contém o texto, a transação recebe a tag ao importar ou lançar.</p>
      <div class="list">${data.rules.map(r => `<div class="rule-row">
        <input type="text" data-rule-match="${r.id}" value="${esc(r.match)}" placeholder="texto na descrição">
        <span>→</span><select data-rule-tag="${r.id}">${data.tags.map(t => `<option value="${t.id}" ${t.id === r.tagId ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>
        <button class="icon-btn" data-del-rule="${r.id}" aria-label="Remover regra">✕</button></div>`).join('')}</div>
      <div class="modal-actions"><button class="btn" data-act="newRule">+ Regra</button><button class="btn primary" data-act="applyRules">Aplicar às transações sem tag</button></div></div>
  </div>`;
}

function avgIncome() {
  const cur = monthKey(new Date());
  const months = [...new Set(data.transactions.filter(isIncome).map(t => t.date.slice(0, 7)))].filter(k => k < cur).sort().slice(-3);
  if (!months.length) return { value: monthTotals(cur).income, months: [cur] };
  return { value: months.reduce((s, k) => s + monthTotals(k).income, 0) / months.length, months };
}
function ageAt(iso) {
  const b = data.profile.birth; if (!b || !iso) return null;
  const [by, bm, bd] = b.split('-').map(Number); const [y, m, d] = iso.split('-').map(Number);
  return y - by - ((m < bm || (m === bm && d < bd)) ? 1 : 0);
}
function yearsUntil(iso) { return (new Date(iso + 'T00:00:00') - new Date()) / (365.25 * 864e5); }

function metas() {
  const inc = avgIncome(); const age = ageAt(todayISO());
  const rend = data.goals.filter(g => g.kind === 'renda').sort((a, b) => a.target - b.target);
  const others = data.goals.filter(g => g.kind !== 'renda').sort((a, b) => byPrio(a, b) || (a.deadline || '9999').localeCompare(b.deadline || '9999'));
  const saved = data.goals.filter(g => !g.kind || g.kind === 'valor').reduce((s, g) => s + (Number(g.current) || 0), 0);
  return `<div class="page-head"><h1>Perfil e Metas</h1><span class="spacer"></span><button class="btn primary" data-act="newGoal">+ Meta</button></div>
  <div class="grid two">
    <div class="card"><h2>Perfil</h2>
      <label class="field">Seu nome (aparece no início)<input type="text" id="profName" value="${esc(data.profile.name)}"></label>
      <label class="field" style="margin-top:10px">Data de nascimento<input type="date" id="profBirth" value="${esc(data.profile.birth || '')}"></label>
      ${age != null ? `<p class="muted" style="margin-top:8px">Você tem <b>${age} anos</b>.</p>` : ''}</div>
    <div class="card"><h2>Resumo</h2>
      <p>Renda média: <strong>${money(inc.value)}</strong>/mês <span class="muted" style="font-size:13px">(${inc.months.map(k => MONTHS_S[Number(k.slice(5)) - 1] + '/' + k.slice(2, 4)).join(', ')})</span></p>
      <p>Saldo em conta: <strong>${money(cashBalance())}</strong></p>
      <p>Guardado nas metas: <strong>${money(saved)}</strong></p></div>
  </div>
  ${rend.length ? `<div class="card" style="margin-bottom:16px"><h2>Escada de renda mensal</h2><p class="sub">Trabalho + negócios + rendimentos. O progresso usa sua renda média real e se atualiza sozinho.</p>
    <div class="ladder">${rend.map(g => ladderRow(g, inc.value)).join('')}</div></div>` : ''}
  <div class="grid acc-grid">${others.length ? others.map(goalCard).join('') : '<div class="card empty-state"><h3>Nenhuma meta</h3><p>Ex.: Entrada do apartamento — R$90.000 até 01/07/2027.</p></div>'}</div>`;
}
function ladderRow(g, cur) {
  const pct = g.target ? Math.min(100, cur / g.target * 100) : 0; const reached = cur >= g.target;
  let info = 'sem prazo';
  if (g.deadline) {
    const yrs = Math.max(0.1, yearsUntil(g.deadline)); const age = ageAt(g.deadline);
    const growth = cur > 0 ? (Math.pow(g.target / cur, 1 / yrs) - 1) * 100 : null;
    info = `até ${fmtDate(g.deadline)}${age != null ? ` (${age} anos)` : ''}${reached ? ' · <b class="pos">alcançada ✓</b>' : growth != null ? ` · renda precisa crescer <b>${Math.round(growth).toLocaleString('pt-BR')}% ao ano</b>` : ''}`;
  } else if (reached) info = '<b class="pos">alcançada ✓</b>';
  return `<div class="ladder-row${reached ? ' done' : ''}"><div class="row"><strong>${esc(g.name)}</strong><span class="spacer"></span><span class="money num" style="white-space:nowrap">${fmt(g.target)}/mês</span><button class="btn sm" data-edit-goal="${g.id}">Editar</button></div>
    <div class="progress"><i style="width:${pct.toFixed(2)}%;min-width:${pct > 0 ? 3 : 0}px"></i></div>
    <div class="muted" style="font-size:13px">${pct.toFixed(1).replace('.', ',')}% · ${info}${g.notes ? '<br>' + esc(g.notes) : ''}</div></div>`;
}
const prioRank = g => g.priority ? (Number(g.prioRank) || 50) : 99;
const byPrio = (a, b) => prioRank(a) - prioRank(b);
function goalCard(g) {
  const age = g.deadline ? ageAt(g.deadline) : null;
  const when = g.deadline ? `até ${fmtDate(g.deadline)}${age != null ? ` (${age} anos)` : ''}` : 'sem prazo';
  const head = `<div class="card-head"><h2>${esc(g.name)}</h2>${g.priority ? '<span class="st st-prio">★ Prioridade</span>' : ''}<span class="spacer"></span><button class="btn sm" data-edit-goal="${g.id}">Editar</button></div>`;
  const notes = g.notes ? `<p class="muted" style="font-size:13px;margin-top:8px">${esc(g.notes)}</p>` : '';
  if (g.kind === 'conquista') return `<div class="card">${head}
    <div class="kpi-value ${g.done ? 'pos' : ''}">${g.done ? '✓ Conquistado' : 'A conquistar'}</div>
    <div class="muted" style="font-size:13px;margin-top:6px">${g.target ? 'Valor estimado <span class="money">' + fmt(g.target) + '</span> · ' : ''}${when}</div>${notes}</div>`;
  const pct = g.target ? (g.current / g.target) * 100 : 0;
  let pace = when;
  if (g.deadline) {
    const now = new Date(); const dl = new Date(g.deadline + 'T00:00:00');
    const months = Math.max(1, (dl.getFullYear() - now.getFullYear()) * 12 + dl.getMonth() - now.getMonth());
    pace = `Faltam ${fmt(Math.max(0, g.target - g.current))} ${when} → <strong class="money">${fmt(Math.max(0, g.target - g.current) / months)}/mês</strong>`;
  }
  return `<div class="card">${head}
    <div class="kpi-value">${money(g.current)} <span class="muted" style="font-size:14px">de <span class="money">${fmt(g.target)}</span></span></div>
    <div class="progress" style="margin:10px 0"><i style="width:${Math.min(100, pct)}%"></i></div>
    <div class="muted" style="font-size:13px">${pct.toFixed(1).replace('.', ',')}% · ${pace}</div>${notes}</div>`;
}

// ---------- Meu progresso ----------
const KIND_NAME = { valor: 'Juntar dinheiro', renda: 'Renda mensal', conquista: 'Conquista' };
function goalCur(g, inc) { return g.kind === 'renda' ? inc : g.kind === 'conquista' ? (g.done ? 1 : 0) : (Number(g.current) || 0); }
function goalPct(g, inc) { if (g.kind === 'conquista') return g.done ? 100 : 0; return g.target ? Math.min(100, goalCur(g, inc) / g.target * 100) : 0; }
function goalStatus(g, inc) {
  const today = todayISO();
  if (g.kind === 'conquista') return g.done ? ['done', 'Conquistada'] : (g.deadline && g.deadline < today ? ['late', 'Atrasada'] : ['todo', 'A conquistar']);
  if (goalCur(g, inc) >= g.target) return ['done', 'Concluída'];
  if (g.deadline && g.deadline < today) return ['late', 'Atrasada'];
  if (g.kind === 'valor' && g.deadline) {
    const start = new Date((g.start || '2026-12-01') + 'T00:00:00'), end = new Date(g.deadline + 'T00:00:00'), now = new Date();
    const expected = g.target * Math.min(1, Math.max(0, (now - start) / Math.max(1, end - start)));
    return goalCur(g, inc) + 0.01 >= expected ? ['ok', 'No ritmo'] : ['behind', 'Abaixo do ritmo'];
  }
  return ['todo', 'Em andamento'];
}
function goalDetail(g, inc) {
  const age = g.deadline ? ageAt(g.deadline) : null;
  const when = g.deadline ? `até ${fmtDate(g.deadline)}${age != null ? ` (${age} anos)` : ''}` : 'sem prazo';
  if (g.kind === 'conquista') return (g.target ? `Valor estimado <span class="money">${fmt(g.target)}</span> · ` : '') + (g.done ? `conquistada em ${g.doneAt ? fmtDate(g.doneAt) : '—'}` : when);
  if (g.kind === 'renda') {
    let extra = '';
    if (g.deadline && inc < g.target) { const yrs = Math.max(0.1, yearsUntil(g.deadline)); extra = ` · renda precisa crescer <b>${Math.round((Math.pow(g.target / Math.max(inc, 1), 1 / yrs) - 1) * 100).toLocaleString('pt-BR')}% ao ano</b>`; }
    return `Renda média <span class="money">${fmt(inc)}</span> de <span class="money">${fmt(g.target)}</span>/mês · ${when}${extra}`;
  }
  const left = Math.max(0, g.target - (Number(g.current) || 0));
  let per = '';
  if (g.deadline && left) { const now = new Date(), dl = new Date(g.deadline + 'T00:00:00'); const m = Math.max(1, (dl.getFullYear() - now.getFullYear()) * 12 + dl.getMonth() - now.getMonth()); per = ` → <b class="money">${fmt(left / m)}/mês</b>`; }
  return `<span class="money">${fmt(g.current)}</span> de <span class="money">${fmt(g.target)}</span> · faltam <span class="money">${fmt(left)}</span> ${when}${per}`;
}
function incomeChart(nextTarget) {
  const cur = monthKey(new Date());
  const first = data.transactions.filter(isIncome).map(t => t.date.slice(0, 7)).sort()[0] || cur;
  const keys = []; for (let k = first; k <= cur && keys.length < 24; k = addMonths(k, 1)) keys.push(k);
  const rows = keys.slice(-12).map(k => ({ k, v: monthTotals(k).income }));
  const W = Math.max(320, Math.min(760, window.innerWidth - 90)), H = 220, P = { l: 70, r: 12, t: 14, b: 28 };
  const max = Math.max(1, nextTarget || 0, ...rows.map(r => r.v)) * 1.08;
  const y = v => P.t + (H - P.t - P.b) * (1 - v / max);
  const step = (W - P.l - P.r) / rows.length, bw = Math.min(38, step * 0.6);
  let g = '';
  for (let i = 0; i <= 4; i++) { const v = max / 4 * i; g += `<line x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}" stroke="var(--border)"/><text x="${P.l - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="var(--muted)" class="money">${short(v)}</text>`; }
  rows.forEach((r, i) => {
    const cx = P.l + step * i + step / 2;
    g += `<rect x="${cx - bw / 2}" y="${y(r.v)}" width="${bw}" height="${H - P.b - y(r.v)}" rx="4" fill="var(--green)" opacity="${r.k === cur ? 0.55 : 1}"><title>${cap(monthLabel(r.k))}: ${fmt(r.v)}</title></rect>`;
    g += `<text x="${cx}" y="${H - 9}" text-anchor="middle" font-size="11" fill="var(--muted)">${MONTHS_S[Number(r.k.slice(5)) - 1]}/${r.k.slice(2, 4)}</text>`;
  });
  if (nextTarget) g += `<line x1="${P.l}" x2="${W - P.r}" y1="${y(nextTarget)}" y2="${y(nextTarget)}" stroke="var(--accent)" stroke-width="2" stroke-dasharray="6 5"/><text x="${W - P.r}" y="${y(nextTarget) - 6}" text-anchor="end" font-size="12" font-weight="700" fill="var(--accent)">próximo degrau ${short(nextTarget)}</text>`;
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Renda por mês">${g}</svg>`;
}
function progresso() {
  const head = `<div class="page-head"><h1>Meu progresso</h1><span class="spacer"></span><a class="btn" href="#/metas">Editar metas</a></div>`;
  const goals = data.goals;
  if (!goals.length) return head + '<div class="card empty-state"><h3>Nenhuma meta ainda</h3><p>Cadastre suas metas em Perfil e Metas.</p></div>';
  const inc = avgIncome().value;
  const done = goals.filter(g => goalStatus(g, inc)[0] === 'done').length;
  const avgPct = goals.reduce((s, g) => s + goalPct(g, inc), 0) / goals.length;
  const saved = goals.filter(g => g.kind === 'valor' || !g.kind).reduce((s, g) => s + (Number(g.current) || 0), 0);
  const next = goals.filter(g => g.kind === 'renda' && inc < g.target).sort((a, b) => a.target - b.target)[0];
  const order = { late: 0, behind: 1, ok: 2, todo: 3, done: 4 };
  const sorted = [...goals].sort((a, b) => byPrio(a, b) || (a.deadline || '9999').localeCompare(b.deadline || '9999') || a.target - b.target);
  const hist = [];
  goals.forEach(g => {
    (g.history || []).forEach(h => { if (h.delta) hist.push({ date: h.date, text: `${esc(g.name)}: ${h.delta > 0 ? '+' : ''}<span class="money">${fmt(h.delta)}</span> → <span class="money">${fmt(h.value)}</span>` }); });
    if (g.done && g.doneAt) hist.push({ date: g.doneAt, text: `🏆 ${esc(g.name)} conquistada` });
  });
  hist.sort((a, b) => b.date.localeCompare(a.date));
  return head + `
  <div class="grid kpis">
    <div class="card"><div class="kpi-label">Metas concluídas</div><div class="kpi-value">${done} <span class="muted" style="font-size:15px">de ${goals.length}</span></div><div class="kpi-foot">${goals.length - done} em andamento</div></div>
    <div class="card"><div class="kpi-label">Progresso médio</div><div class="kpi-value">${avgPct.toFixed(1).replace('.', ',')}%</div><div class="kpi-foot">média de todas as metas</div></div>
    <div class="card"><div class="kpi-label">Renda média</div><div class="kpi-value pos">${money(inc)}</div><div class="kpi-foot">${next ? 'próximo degrau: ' + short(next.target) + '/mês' : 'todos os degraus alcançados'}</div></div>
    <div class="card"><div class="kpi-label">Guardado nas metas</div><div class="kpi-value">${money(saved)}</div><div class="kpi-foot">soma das metas de juntar dinheiro</div></div>
  </div>
  <div class="card" style="margin-bottom:16px"><h2>Renda mês a mês</h2><p class="sub">Quanto entrou em cada mês (trabalho + negócios + rendimentos). A linha tracejada é o próximo degrau da escada.</p>${incomeChart(next && next.target)}</div>
  <div class="card" style="margin-bottom:16px"><h2>Todas as metas</h2><p class="sub">Prioridades primeiro, depois pelo prazo. Use "Registrar valor" sempre que guardar dinheiro para uma meta.</p>
    <div class="ladder">${sorted.map(g => {
      const [st, label] = goalStatus(g, inc); const pct = goalPct(g, inc);
      const action = g.kind === 'valor' || !g.kind ? `<button class="btn sm primary" data-goal-add="${g.id}">+ Registrar valor</button>`
        : g.kind === 'conquista' ? `<button class="btn sm${g.done ? '' : ' primary'}" data-goal-done="${g.id}">${g.done ? 'Desmarcar' : '✓ Conquistei'}</button>` : '';
      return `<div class="ladder-row"><div class="row"><strong>${esc(g.name)}</strong>${g.priority ? '<span class="st st-prio">★ Prioridade</span>' : ''}<span class="st st-${st}">${label}</span><span class="spacer"></span><span class="muted" style="font-size:12px">${KIND_NAME[g.kind || 'valor']}</span></div>
        <div class="progress ${st === 'late' ? 'over' : st === 'behind' ? 'warn' : ''}"><i style="width:${pct.toFixed(2)}%;min-width:${pct > 0 ? 3 : 0}px"></i></div>
        <div class="row" style="align-items:flex-start"><div class="muted" style="font-size:13px;flex:1"><b>${pct.toFixed(1).replace('.', ',')}%</b> · ${goalDetail(g, inc)}</div>${action}</div></div>`;
    }).join('')}</div></div>
  <div class="grid two">
    <div class="card"><h2>Linha do tempo</h2><p class="sub">Seus marcos por data e idade</p>
      <div class="timeline">${sorted.filter(g => g.deadline).map(g => { const st = goalStatus(g, inc)[0]; return `<div class="tl-item tl-${st}"><span class="tl-dot"></span><div><b>${fmtDate(g.deadline)}</b>${ageAt(g.deadline) != null ? ` · ${ageAt(g.deadline)} anos` : ''}<br>${esc(g.name)}</div></div>`; }).join('')}
      ${sorted.some(g => !g.deadline) ? `<p class="muted" style="font-size:13px;margin-top:10px">Sem prazo: ${sorted.filter(g => !g.deadline).map(g => esc(g.name)).join(', ')}</p>` : ''}</div></div>
    <div class="card"><h2>Histórico registrado</h2><p class="sub">Cada valor guardado e cada conquista</p>
      ${hist.length ? `<div class="list">${hist.slice(0, 50).map(h => `<div style="font-size:14px"><span class="muted num">${fmtDate(h.date)}</span> · ${h.text}</div>`).join('')}</div>` : '<p class="muted">Nada registrado ainda. Quando guardar dinheiro, toque em "+ Registrar valor" na meta.</p>'}</div>
  </div>`;
}
function goalAddForm(g) {
  openModal('Registrar valor', `
    <p class="sub">${esc(g.name)} · hoje: <b class="money">${fmt(g.current)}</b> de <span class="money">${fmt(g.target)}</span></p>
    <div class="form-grid">
      <label class="field">Valor (R$)<input type="number" step="0.01" id="gaVal" placeholder="Ex.: 500"></label>
      <label class="field">Data<input type="date" id="gaDate" value="${todayISO()}"></label>
      <label class="check full"><input type="checkbox" id="gaOut"> É uma retirada (tirei dinheiro da meta)</label>
    </div>
    <div class="modal-actions"><button class="btn" id="gaCancel">Cancelar</button><button class="btn primary" id="gaSave">Registrar</button></div>`, body => {
    $('#gaCancel', body).onclick = closeModal;
    $('#gaSave', body).onclick = () => {
      let v = Math.abs(parseFloat($('#gaVal', body).value)); if (!v) return toast('Informe o valor.');
      if ($('#gaOut', body).checked) v = -v;
      const cur = fresh(data.goals, g); const value = Math.round(((Number(cur.current) || 0) + v) * 100) / 100;
      cur.current = value; cur.history = (cur.history || []).concat([{ date: $('#gaDate', body).value || todayISO(), value, delta: v }]);
      save(); closeModal(); render(); toast(value >= cur.target ? 'Meta concluída! 🎉' : 'Registrado.');
    };
  });
}

function dados() {
  return `<div class="page-head"><h1>Importar / Backup</h1></div>
  <div class="grid two">
    <div class="card"><h2>Importar extrato</h2><p class="sub">CSV do Nubank (conta ou cartão), OFX do Santander/Inter/qualquer banco, ou CSV genérico (data, descrição, valor).</p>
      <div class="form-grid">
        <label class="field full">Conta de destino<select id="impAcc">${data.accounts.map(a => `<option value="${a.id}">${esc(a.name)}</option>`).join('')}</select></label>
        <label class="field full">Sinal dos valores no arquivo<select id="impSign"><option value="auto">Automático (cartão: positivo = gasto; conta: negativo = gasto)</option><option value="neg">Negativo = saída</option><option value="pos">Positivo = saída</option></select></label>
        <label class="field full">Arquivo (.csv ou .ofx)<input type="file" id="impFile" accept=".csv,.ofx,.txt,text/csv"></label>
      </div>
      ${data.accounts.length ? '' : '<p class="neg">Cadastre uma conta antes de importar.</p>'}
      <p class="muted" style="font-size:13px">Duplicadas (mesma data, valor e descrição na mesma conta) são ignoradas. As regras de tag são aplicadas automaticamente.</p>
      <div class="modal-actions"><button class="btn primary" data-act="import">Importar</button></div></div>
    ${syncCard()}
    <div class="card"><h2>Backup</h2><p class="sub">Cópia de segurança de tudo, para guardar com você.</p>
      <div class="modal-actions" style="justify-content:flex-start">
        <button class="btn primary" data-act="exportJSON">Baixar backup (.json)</button>
        <button class="btn" data-act="exportCSV">Exportar transações (.csv)</button>
      </div>
      <label class="field" style="margin-top:14px">Restaurar backup (.json)<input type="file" id="restoreFile" accept=".json,application/json"></label>
      <div class="modal-actions" style="justify-content:flex-start"><button class="btn" data-act="restore">Restaurar (substitui tudo)</button><button class="btn" data-act="merge">Mesclar com os atuais</button></div>
      <hr style="border:0;border-top:1px solid var(--border);margin:18px 0">
      ${sync.status === 'synced' ? '<button class="btn" data-act="forget">Sair deste aparelho (esquecer senha)</button>' : '<button class="btn danger" data-act="wipe">Apagar todos os dados deste navegador</button>'}</div>
  </div>`;
}

const TOKEN_URL = 'https://github.com/settings/personal-access-tokens/new?name=Minhas%20Finan%C3%A7as&description=Sincroniza%C3%A7%C3%A3o%20do%20site&target_name=Lucas-Santa&expires_in=none&contents=write';
function syncCard() {
  if (sync.status !== 'synced') return '';
  if (sync.token) return `<div class="card"><h2>Sincronização</h2>
    <p>✅ <b>Ativa.</b> Tudo que você muda aqui aparece nos outros aparelhos em segundos, e vice-versa.</p>
    <p class="muted" style="font-size:13px">Última gravação: ${fmtStamp(sync.updatedAt)}${sync.error ? '<br><span class="neg">' + esc(sync.error) + '</span>' : ''}</p>
    <div class="modal-actions" style="justify-content:flex-start"><button class="btn" data-act="syncNow">Sincronizar agora</button><button class="btn" data-act="changeToken">Trocar token</button></div>
    <div id="tokBox" hidden>${tokenForm()}</div></div>`;
  return `<div class="card"><h2>Ativar sincronização</h2>
    <p class="sub">Faça uma vez, em um aparelho só. Depois disso, qualquer alteração vale para todos.</p>
    ${sync.error ? `<p class="neg">${esc(sync.error)}</p>` : ''}
    <ol style="padding-left:18px;line-height:1.6;font-size:14px">
      <li>Abra <a class="link" href="${TOKEN_URL}" target="_blank" rel="noopener">este link do GitHub</a> (entre na sua conta se pedir).</li>
      <li><b>Expiration:</b> escolha <i>No expiration</i> (ou a maior opção).</li>
      <li><b>Repository access:</b> <i>Only select repositories</i> → <b>minhas-financas</b>.</li>
      <li><b>Permissions → Repository permissions → Contents:</b> <i>Read and write</i>.</li>
      <li>Clique em <b>Generate token</b>, copie o código (começa com <code>github_pat_</code>) e cole abaixo.</li>
    </ol>${tokenForm()}</div>`;
}
function tokenForm() {
  return `<form id="tokForm" style="display:flex;gap:8px;flex-wrap:wrap"><input type="password" id="tokIn" placeholder="github_pat_…" autocomplete="off" style="flex:1;min-width:180px"><button class="btn primary" type="submit">Ativar</button></form>
    <p class="muted" style="font-size:12px;margin-top:8px">O token é guardado criptografado com a sua senha. Ele só consegue mexer neste repositório.</p>`;
}

function aiSummary() {
  const lines = [];
  lines.push(`Resumo financeiro gerado em ${fmtDate(todayISO())}`);
  lines.push(`Saldo em conta: ${fmt(cashBalance())}`);
  data.accounts.forEach(a => lines.push(`- ${a.name} (${KIND_LABEL[a.kind]}): ${a.kind === 'cartao' ? 'fatura em aberto ' + fmt(bills(a).filter(b => !data.billsPaid[a.id + ':' + b.key]).reduce((s, b) => s + b.total - b.payments, 0)) + (a.limit ? ' de limite ' + fmt(a.limit) : '') : fmt(accountBalance(a))}`));
  for (let i = 2; i >= 0; i--) {
    const k = addMonths(monthKey(new Date()), -i); const t = monthTotals(k);
    lines.push(`\n${cap(monthLabel(k))}: receitas ${fmt(t.income)}, despesas ${fmt(t.expense)}, resultado ${fmt(t.result)}`);
    tagBreakdown(t.txs.filter(isExpense)).forEach(p => lines.push(`  · ${p.name}: ${fmt(p.value)}`));
  }
  if (data.goals.length) { lines.push('\nMetas:'); data.goals.forEach(g => lines.push(`- ${g.name}: ${fmt(g.current)} de ${fmt(g.target)}${g.deadline ? ' até ' + fmtDate(g.deadline) : ''}`)); }
  const al = allocSaved(); lines.push('\nDivisão da renda: ' + BUCKETS.map(b => `${b.name} ${al[b.id]}%`).join(', '));
  const budgets = data.tags.filter(t => data.budgets[t.id]);
  if (budgets.length) { lines.push('\nOrçamentos mensais:'); budgets.forEach(t => lines.push(`- ${t.name}: ${fmt(data.budgets[t.id])}`)); }
  return lines.join('\n');
}

function ia() {
  return `<div class="page-head"><h1>Conectar IA</h1></div>
  <div class="card prose"><h2>Analisar com o Claude</h2>
    <p class="sub">Copie o resumo abaixo (sem números de conta nem documentos) e cole numa conversa com o Claude para pedir análise, cortes ou um plano.</p>
    <pre class="code money" id="aiText">${esc(aiSummary())}</pre>
    <div class="modal-actions" style="justify-content:flex-start"><button class="btn primary" data-act="copyAI">Copiar resumo</button><button class="btn" data-act="exportJSON">Baixar backup completo (.json)</button></div>
    <p class="muted" style="font-size:13px">Para uma análise completa, envie o backup .json numa conversa privada. Não publique esse arquivo.</p></div>`;
}

function ajuda() {
  return `<div class="page-head"><h1>Ajuda</h1></div>
  <div class="card prose">
    <h2>Como usar</h2>
    <ol>
      <li><b>Contas:</b> cadastre cada conta (corrente, PJ, investimento) com o saldo inicial, e cada cartão com limite, dia de fechamento e vencimento.</li>
      <li><b>Importar:</b> baixe o extrato no app do banco e importe.
        <ul><li><b>Nubank:</b> app → conta ou cartão → "Exportar extrato" (CSV), enviado por e-mail.</li>
        <li><b>Santander / Inter:</b> internet banking → extrato → exportar em OFX.</li></ul></li>
      <li><b>Tags:</b> crie regras (ex.: "ifood" → Alimentação). Lançamentos sem tag aparecem em "Dar tag às transações sem tag".</li>
      <li><b>Transferências</b> (pagamento de fatura, Pix entre suas contas, aplicação/resgate) não contam como receita nem despesa. Marque "É transferência" no lançamento.</li>
      <li><b>Orçamento:</b> defina limite mensal por tag e acompanhe a barra.</li>
      <li><b>Metas:</b> cadastre a meta (ex.: entrada do apartamento) e veja quanto precisa guardar por mês.</li>
    </ol>
    <h2>Privacidade</h2>
    <ul><li>Seus dados ficam no repositório <b>criptografados</b> (AES-256). Sem a senha, ninguém consegue ler, nem quem abrir o GitHub.</li>
    <li>Cada dispositivo pede a senha uma vez e depois lembra. Para esquecer, use "Sair" em Importar / Backup.</li>
    <li>Com a sincronização ativa, qualquer alteração (tag, lançamento, meta, orçamento) aparece em todos os aparelhos em segundos. Sem internet, fica guardada no aparelho e sobe quando a conexão voltar.</li>
    <li>Use o botão 👁 no topo para borrar os valores em público.</li></ul>
  </div>`;
}

// ---------- Modais ----------
function openModal(title, body, onMount) {
  $('#modalTitle').textContent = title; $('#modalBody').innerHTML = body; $('#modal').hidden = false;
  if (onMount) onMount($('#modalBody'));
  const first = $('#modalBody input, #modalBody select'); if (first) first.focus();
}
function closeModal() { $('#modal').hidden = true; $('#modalBody').innerHTML = ''; if (sync.renderPending) setTimeout(softRender, 0); }

function txForm(t) {
  const isNew = !t;
  t = t || { date: todayISO(), description: '', amount: '', type: 'out', accountId: (data.accounts[0] || {}).id, tags: [], transfer: false, notes: '' };
  openModal(isNew ? 'Nova transação' : 'Editar transação', `
    <div class="form-grid">
      <label class="field">Tipo<select id="tType"><option value="out" ${t.type === 'out' ? 'selected' : ''}>Despesa / saída</option><option value="in" ${t.type === 'in' ? 'selected' : ''}>Receita / entrada</option></select></label>
      <label class="field">Data<input type="date" id="tDate" value="${t.date}"></label>
      <label class="field full">Descrição<input type="text" id="tDesc" value="${esc(t.description)}" placeholder="Ex.: Aluguel dezembro"></label>
      <label class="field">Valor (R$)<input type="number" id="tAmt" step="0.01" min="0" value="${t.amount}"></label>
      <label class="field">Conta<select id="tAcc"><option value="">—</option>${data.accounts.map(a => `<option value="${a.id}" ${a.id === t.accountId ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>
      <label class="field">Tag<select id="tTag"><option value="">Sem tag</option>${data.tags.map(g => `<option value="${g.id}" ${(t.tags || [])[0] === g.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select></label>
      <label class="field">Parcelas (só nova)<input type="number" id="tInst" min="1" max="48" value="1" ${isNew ? '' : 'disabled'}></label>
      <label class="check full"><input type="checkbox" id="tTransfer" ${t.transfer ? 'checked' : ''}> É transferência entre minhas contas / pagamento de fatura (não conta como receita nem despesa)</label>
      <label class="field full">Observação<textarea id="tNotes" rows="2">${esc(t.notes || '')}</textarea></label>
    </div>
    <div class="modal-actions">${isNew ? '' : '<button class="btn danger" id="tDel">Excluir</button>'}<button class="btn" id="tCancel">Cancelar</button><button class="btn primary" id="tSave">Salvar</button></div>`, body => {
    $('#tCancel', body).onclick = closeModal;
    if (!isNew) $('#tDel', body).onclick = () => { if (confirm('Excluir esta transação?')) { data.transactions = data.transactions.filter(x => x.id !== t.id); save(); closeModal(); render(); } };
    $('#tSave', body).onclick = () => {
      const amount = Math.abs(parseFloat($('#tAmt', body).value));
      const desc = $('#tDesc', body).value.trim();
      if (!amount || !desc) return toast('Preencha descrição e valor.');
      const base = { date: $('#tDate', body).value || todayISO(), description: desc, amount, type: $('#tType', body).value, accountId: $('#tAcc', body).value, tags: $('#tTag', body).value ? [$('#tTag', body).value] : [], transfer: $('#tTransfer', body).checked, notes: $('#tNotes', body).value };
      if (isNew) {
        const n = Math.max(1, parseInt($('#tInst', body).value, 10) || 1);
        const per = Math.round(amount / n * 100) / 100;
        for (let i = 0; i < n; i++) {
          const [y, m, d] = base.date.split('-').map(Number);
          const dt = new Date(y, m - 1 + i, Math.min(d, 28));
          const tx = Object.assign({}, base, { id: uid(), amount: per, date: n > 1 ? `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}` : base.date, description: n > 1 ? `${desc} (${i + 1}/${n})` : desc });
          if (!tx.tags.length) applyRules(tx);
          data.transactions.push(tx);
        }
      } else Object.assign(fresh(data.transactions, t), base);
      save(); closeModal(); render(); toast('Salvo.');
    };
  });
}

function accountForm(a) {
  const isNew = !a;
  a = a || { name: '', kind: 'corrente', initial: 0, limit: '', closingDay: '', dueDay: '', color: PALETTE[data.accounts.length % PALETTE.length] };
  openModal(isNew ? 'Nova conta' : 'Editar conta', `
    <div class="form-grid">
      <label class="field full">Nome<input type="text" id="aName" value="${esc(a.name)}" placeholder="Ex.: Nubank PF, Cartão Santander"></label>
      <label class="field">Tipo<select id="aKind">${Object.entries(KIND_LABEL).map(([k, v]) => `<option value="${k}" ${a.kind === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <label class="field">Cor<input type="color" id="aColor" value="${a.color}" style="height:40px;padding:2px"></label>
      <label class="field full acc-cash">Saldo inicial (antes do primeiro lançamento importado)<input type="number" step="0.01" id="aInit" value="${a.initial || 0}"></label>
      <label class="field acc-card-f">Limite<input type="number" step="0.01" id="aLimit" value="${a.limit || ''}"></label>
      <label class="field acc-card-f">Dia de fechamento<input type="number" min="1" max="31" id="aClose" value="${a.closingDay || ''}"></label>
      <label class="field acc-card-f">Dia de vencimento<input type="number" min="1" max="31" id="aDue" value="${a.dueDay || ''}"></label>
    </div>
    <div class="modal-actions">${isNew ? '' : '<button class="btn danger" id="aDel">Excluir</button>'}<button class="btn" id="aCancel">Cancelar</button><button class="btn primary" id="aSave">Salvar</button></div>`, body => {
    const sync = () => { const card = $('#aKind', body).value === 'cartao'; $$('.acc-card-f', body).forEach(e => e.style.display = card ? '' : 'none'); $('.acc-cash', body).style.display = card ? 'none' : ''; };
    $('#aKind', body).onchange = sync; sync();
    $('#aCancel', body).onclick = closeModal;
    if (!isNew) $('#aDel', body).onclick = () => {
      const n = data.transactions.filter(t => t.accountId === a.id).length;
      if (confirm(`Excluir a conta "${a.name}" e ${n} transações dela?`)) { data.accounts = data.accounts.filter(x => x.id !== a.id); data.transactions = data.transactions.filter(t => t.accountId !== a.id); save(); closeModal(); render(); }
    };
    $('#aSave', body).onclick = () => {
      const name = $('#aName', body).value.trim(); if (!name) return toast('Dê um nome à conta.');
      const v = { name, kind: $('#aKind', body).value, color: $('#aColor', body).value, initial: parseFloat($('#aInit', body).value) || 0, limit: parseFloat($('#aLimit', body).value) || 0, closingDay: parseInt($('#aClose', body).value, 10) || '', dueDay: parseInt($('#aDue', body).value, 10) || '' };
      if (isNew) data.accounts.push(Object.assign({ id: uid() }, v)); else Object.assign(fresh(data.accounts, a), v);
      touch('accounts');
      save(); closeModal(); render(); toast('Conta salva.');
    };
  });
}

function tagForm(t) {
  const isNew = !t;
  t = t || { name: '', color: PALETTE[data.tags.length % PALETTE.length] };
  openModal(isNew ? 'Nova tag' : 'Editar tag', `
    <div class="form-grid"><label class="field">Nome<input type="text" id="gName" value="${esc(t.name)}"></label><label class="field">Cor<input type="color" id="gColor" value="${t.color}" style="height:40px;padding:2px"></label></div>
    <div class="modal-actions">${isNew ? '' : '<button class="btn danger" id="gDel">Excluir</button>'}<button class="btn" id="gCancel">Cancelar</button><button class="btn primary" id="gSave">Salvar</button></div>`, body => {
    $('#gCancel', body).onclick = closeModal;
    if (!isNew) $('#gDel', body).onclick = () => {
      if (!confirm(`Excluir a tag "${t.name}"? As transações ficam sem tag.`)) return;
      data.tags = data.tags.filter(x => x.id !== t.id); data.rules = data.rules.filter(r => r.tagId !== t.id); delete data.budgets[t.id];
      data.transactions.forEach(x => { x.tags = (x.tags || []).filter(id => id !== t.id); }); save(); closeModal(); render();
    };
    $('#gSave', body).onclick = () => {
      const name = $('#gName', body).value.trim(); if (!name) return toast('Dê um nome à tag.');
      if (isNew) data.tags.push({ id: uid(), name, color: $('#gColor', body).value }); else Object.assign(fresh(data.tags, t), { name, color: $('#gColor', body).value });
      touch('tags');
      save(); closeModal(); render();
    };
  });
}

function goalForm(g) {
  const isNew = !g;
  g = g || { name: '', target: '', current: 0, deadline: '', kind: 'valor', done: false, notes: '' };
  const kind = g.kind || 'valor';
  openModal(isNew ? 'Nova meta' : 'Editar meta', `
    <div class="form-grid">
      <label class="field full">Tipo<select id="mKind"><option value="valor" ${kind === 'valor' ? 'selected' : ''}>Juntar dinheiro</option><option value="renda" ${kind === 'renda' ? 'selected' : ''}>Renda mensal</option><option value="conquista" ${kind === 'conquista' ? 'selected' : ''}>Conquista (apartamento, carro…)</option></select></label>
      <label class="field full">Nome<input type="text" id="mName" value="${esc(g.name)}" placeholder="Ex.: Entrada do apartamento"></label>
      <label class="field"><span id="mTargetLbl">Valor alvo (R$)</span><input type="number" step="0.01" id="mTarget" value="${g.target || ''}"></label>
      <label class="field k-valor">Já guardado (R$)<input type="number" step="0.01" id="mCurrent" value="${g.current || 0}"></label>
      <label class="field full">Prazo<input type="date" id="mDeadline" value="${g.deadline || ''}"></label>
      <label class="check full k-conquista"><input type="checkbox" id="mDone" ${g.done ? 'checked' : ''}> Já conquistei</label>
      <label class="check full"><input type="checkbox" id="mPrio" ${g.priority ? 'checked' : ''}> Meta prioritária</label>
      <label class="field full">Observação<textarea id="mNotes" rows="2">${esc(g.notes || '')}</textarea></label>
    </div>
    <div class="modal-actions">${isNew ? '' : '<button class="btn danger" id="mDel">Excluir</button>'}<button class="btn" id="mCancel">Cancelar</button><button class="btn primary" id="mSave">Salvar</button></div>`, body => {
    const sync = () => {
      const k = $('#mKind', body).value;
      $$('.k-valor', body).forEach(e => e.style.display = k === 'valor' ? '' : 'none');
      $$('.k-conquista', body).forEach(e => e.style.display = k === 'conquista' ? '' : 'none');
      $('#mTargetLbl', body).textContent = k === 'renda' ? 'Renda mensal alvo (R$)' : k === 'conquista' ? 'Valor estimado (R$, opcional)' : 'Valor alvo (R$)';
    };
    $('#mKind', body).onchange = sync; sync();
    $('#mCancel', body).onclick = closeModal;
    if (!isNew) $('#mDel', body).onclick = () => { if (confirm('Excluir meta?')) { data.goals = data.goals.filter(x => x.id !== g.id); save(); closeModal(); render(); } };
    $('#mSave', body).onclick = () => {
      const k = $('#mKind', body).value;
      const v = { kind: k, name: $('#mName', body).value.trim(), target: parseFloat($('#mTarget', body).value) || 0, current: k === 'valor' ? parseFloat($('#mCurrent', body).value) || 0 : 0, deadline: $('#mDeadline', body).value, done: k === 'conquista' && $('#mDone', body).checked, notes: $('#mNotes', body).value.trim(), priority: $('#mPrio', body).checked };
      if (!v.name || (!v.target && k !== 'conquista')) return toast('Preencha nome e valor.');
      if (k === 'conquista' && v.done && !g.done) v.doneAt = todayISO();
      if (isNew) data.goals.push(Object.assign({ id: uid(), start: todayISO(), history: k === 'valor' ? [{ date: todayISO(), value: v.current, delta: v.current }] : [] }, v));
      else {
        const cur = fresh(data.goals, g);
        if (k === 'valor' && v.current !== (Number(cur.current) || 0)) cur.history = (cur.history || []).concat([{ date: todayISO(), value: v.current, delta: Math.round((v.current - (Number(cur.current) || 0)) * 100) / 100 }]);
        Object.assign(cur, v);
      }
      save(); closeModal(); render();
    };
  });
}

function bulkTagForm() {
  const list = filteredTx().filter(t => !t.transfer);
  if (!list.length) return toast('Nenhuma transação filtrada.');
  openModal(`Dar tag a ${list.length} transações`, `
    <label class="field">Tag<select id="bTag">${data.tags.map(g => `<option value="${g.id}">${esc(g.name)}</option>`).join('')}</select></label>
    <div class="modal-actions"><button class="btn" id="bCancel">Cancelar</button><button class="btn primary" id="bSave">Aplicar</button></div>`, body => {
    $('#bCancel', body).onclick = closeModal;
    $('#bSave', body).onclick = () => { const id = $('#bTag', body).value; list.forEach(t => { const c = data.transactions.find(x => x.id === t.id); if (c) c.tags = [id]; }); save(); closeModal(); render(); toast('Tags aplicadas.'); };
  });
}

// ---------- Importação ----------
function parseNumberBR(s) {
  s = String(s).trim().replace(/[R$\s]/g, '');
  if (!s) return NaN;
  if (s.includes(',') && s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(/,/g, '');
  return parseFloat(s);
}
function parseDateAny(s) {
  s = String(s).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/); if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  m = s.match(/^(\d{4})(\d{2})(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return null;
}
function splitCSVLine(line, delim) {
  const out = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
    else if (c === delim && !q) { out.push(cur); cur = ''; }
    else cur += c;
  }
  out.push(cur); return out.map(x => x.trim());
}
function parseCSV(text) {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter(l => l.trim());
  if (!lines.length) return [];
  const delim = (lines[0].match(/;/g) || []).length > (lines[0].match(/,/g) || []).length ? ';' : ',';
  const head = splitCSVLine(lines[0], delim).map(h => h.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''));
  const find = re => head.findIndex(h => re.test(h));
  let iDate = find(/^(data|date)/), iVal = find(/^(valor|amount|value|quantia)/), iDesc = find(/(descri|title|titulo|historico|estabelecimento|memo)/);
  let start = 1;
  if (iDate < 0 || iVal < 0) { iDate = 0; iDesc = 1; iVal = 2; start = 0; }
  const rows = [];
  for (let i = start; i < lines.length; i++) {
    const c = splitCSVLine(lines[i], delim);
    const date = parseDateAny(c[iDate] || ''); const val = parseNumberBR(c[iVal] || '');
    if (!date || isNaN(val)) continue;
    rows.push({ date, value: val, description: (iDesc >= 0 ? c[iDesc] : '') || 'Sem descrição' });
  }
  return rows;
}
function parseOFX(text) {
  const rows = [];
  const blocks = text.split(/<STMTTRN>/i).slice(1);
  blocks.forEach(b => {
    const get = tag => { const m = b.match(new RegExp('<' + tag + '>([^<\\r\\n]*)', 'i')); return m ? m[1].trim() : ''; };
    const date = parseDateAny(get('DTPOSTED')); const value = parseNumberBR(get('TRNAMT').replace(',', '.'));
    const description = get('MEMO') || get('NAME') || 'Sem descrição';
    if (date && !isNaN(value)) rows.push({ date, value, description });
  });
  return rows;
}
function txFingerprint(t) { return [t.accountId, t.date, t.type, t.amount.toFixed(2), (t.description || '').toLowerCase().trim()].join('|'); }

function doImport() {
  const file = $('#impFile').files[0]; const accId = $('#impAcc').value;
  if (!accId) return toast('Cadastre uma conta antes.');
  if (!file) return toast('Escolha um arquivo.');
  const acc = accById(accId); const signMode = $('#impSign').value;
  const reader = new FileReader();
  reader.onload = () => {
    let text = reader.result;
    const isOFX = /<OFX>|OFXHEADER/i.test(text);
    const rows = isOFX ? parseOFX(text) : parseCSV(text);
    if (!rows.length) return toast('Não reconheci lançamentos nesse arquivo.');
    const posIsOut = signMode === 'pos' || (signMode === 'auto' && acc.kind === 'cartao' && !isOFX);
    const existing = new Set(data.transactions.map(txFingerprint));
    let added = 0, dup = 0;
    rows.forEach(r => {
      if (!r.value) return;
      const out = posIsOut ? r.value > 0 : r.value < 0;
      const t = { id: uid(), date: r.date, description: r.description, amount: Math.abs(r.value), type: out ? 'out' : 'in', accountId: accId, tags: [], transfer: false, notes: '' };
      applyRules(t);
      if (acc.kind === 'cartao' && t.type === 'in' && /pagamento/i.test(t.description)) t.transfer = true;
      const fp = txFingerprint(t);
      if (existing.has(fp)) { dup++; return; }
      existing.add(fp); data.transactions.push(t); added++;
    });
    save(); toast(`${added} importadas${dup ? `, ${dup} duplicadas ignoradas` : ''}.`);
    const months = rows.map(r => r.date.slice(0, 7)).sort(); ui.month = months[months.length - 1];
    location.hash = '#/inicio'; render();
  };
  reader.readAsText(file, /\.ofx$/i.test(file.name) ? 'latin1' : 'utf-8');
}

function download(name, content, type) {
  const blob = new Blob([content], { type }); const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function exportCSV() {
  const rows = [['data', 'descricao', 'valor', 'tipo', 'conta', 'tag', 'transferencia', 'observacao']];
  [...data.transactions].sort((a, b) => a.date.localeCompare(b.date)).forEach(t => rows.push([t.date, t.description, signed(t).toFixed(2).replace('.', ','), t.type === 'in' ? 'receita' : 'despesa', (accById(t.accountId) || {}).name || '', (tagById((t.tags || [])[0]) || {}).name || '', t.transfer ? 'sim' : 'nao', t.notes || '']));
  download(`transacoes-${todayISO()}.csv`, '﻿' + rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n'), 'text/csv');
}
function readJSONFile(cb) {
  const f = $('#restoreFile').files[0]; if (!f) return toast('Escolha o arquivo de backup.');
  const r = new FileReader(); r.onload = () => { try { cb(JSON.parse(r.result)); } catch (e) { toast('Arquivo inválido.'); } }; r.readAsText(f);
}

function loadDemo() {
  const d = emptyData(); const tag = n => d.tags.find(t => t.name === n).id;
  const nub = { id: uid(), name: 'Conta corrente (exemplo)', kind: 'corrente', initial: 1200, color: '#8b5cf6' };
  const card = { id: uid(), name: 'Cartão (exemplo)', kind: 'cartao', limit: 5000, closingDay: 3, dueDay: 10, color: '#e0523c' };
  const inv = { id: uid(), name: 'Reserva CDB (exemplo)', kind: 'investimento', initial: 0, color: '#2f7de1' };
  d.accounts = [nub, card, inv];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const base = new Date(now.getFullYear(), now.getMonth() - i, 1); const k = monthKey(base);
    const add = (day, desc, amount, type, acc, tg, transfer) => d.transactions.push({ id: uid(), date: `${k}-${pad(day)}`, description: desc, amount, type, accountId: acc.id, tags: tg ? [tag(tg)] : [], transfer: !!transfer, notes: '' });
    add(5, 'Salário / cliente A', 5000, 'in', nub, 'Renda');
    add(10, 'Cliente B', 1200 + Math.round(Math.random() * 400), 'in', nub, 'Renda');
    add(12, 'Aluguel', 1450, 'out', nub, 'Moradia');
    add(14, 'Plano de saúde', 420, 'out', nub, 'Saúde');
    add(10, 'Pagamento de fatura', 900 + Math.round(Math.random() * 300), 'out', nub, null, true);
    add(10, 'Pagamento recebido', 900, 'in', card, null, true);
    add(15, 'Aplicação CDB', 800, 'out', nub, null, true);
    add(15, 'Aplicação CDB', 800, 'in', inv, null, true);
    [['Mercado', 'Alimentação', 180], ['iFood', 'Alimentação', 65], ['Posto', 'Transporte', 150], ['Streaming', 'Assinaturas', 40], ['Cinema', 'Lazer', 90], ['Farmácia', 'Saúde', 55], ['Loja online', 'Compras', 130]].forEach(([n, t, v], j) => {
      add(2 + j * 3, n, Math.round(v * (0.6 + Math.random())), 'out', card, t);
      if (j % 2 === 0) add(3 + j * 3, n, Math.round(v * (0.4 + Math.random() * 0.6)), 'out', card, Math.random() > .3 ? t : null);
    });
  }
  d.goals = [{ id: uid(), name: 'Entrada do apartamento (exemplo)', target: 90000, current: 12000, deadline: `${now.getFullYear() + 1}-07-01` }];
  d.budgets[tag('Alimentação')] = 600; d.budgets[tag('Lazer')] = 200; d.budgets[tag('Transporte')] = 300;
  d.demo = true;
  data = d; save(); render(); toast('Dados de exemplo carregados. Apague em Importar / Backup.');
}

// ---------- Eventos ----------
function bindPage(route) {
  const app = $('#app');
  app.onclick = e => {
    const el = e.target.closest('[data-act],[data-day],[data-donut],[data-hist],[data-tx],[data-edit-acc],[data-acc-tx],[data-bill],[data-edit-tag],[data-tag-tx],[data-del-rule],[data-edit-goal],[data-goal-add],[data-goal-done]');
    if (!el) return;
    const ds = el.dataset;
    if (ds.day) { if (el.classList.contains('blank')) return; ui.tx = Object.assign(blankFilter(), { day: ds.day }); location.hash = '#/transacoes'; return; }
    if (ds.donut) { ui.donutMode = ds.donut; return render(); }
    if (ds.hist) { ui.histRange = Number(ds.hist); return render(); }
    if (ds.tx) return txForm(data.transactions.find(t => t.id === ds.tx));
    if (ds.editAcc) return accountForm(accById(ds.editAcc));
    if (ds.accTx) { ui.tx = Object.assign(blankFilter(), { account: ds.accTx }); location.hash = '#/transacoes'; return; }
    if (ds.bill) { data.billsPaid[ds.bill] = !data.billsPaid[ds.bill]; if (!data.billsPaid[ds.bill]) delete data.billsPaid[ds.bill]; touch('billsPaid'); save(); return render(); }
    if (ds.editTag) return tagForm(tagById(ds.editTag));
    if (ds.tagTx) { ui.tx = Object.assign(blankFilter(), { tag: ds.tagTx }); location.hash = '#/transacoes'; return; }
    if (ds.delRule) { data.rules = data.rules.filter(r => r.id !== ds.delRule); save(); return render(); }
    if (ds.editGoal) return goalForm(data.goals.find(g => g.id === ds.editGoal));
    if (ds.goalAdd) return goalAddForm(data.goals.find(g => g.id === ds.goalAdd));
    if (ds.goalDone) { const g = data.goals.find(x => x.id === ds.goalDone); g.done = !g.done; g.doneAt = g.done ? todayISO() : ''; save(); render(); return toast(g.done ? 'Parabéns! Conquista registrada.' : 'Conquista desmarcada.'); }
    switch (ds.act) {
      case 'prevMonth': ui.month = addMonths(ui.month, -1); return render();
      case 'nextMonth': ui.month = addMonths(ui.month, 1); return render();
      case 'newTx': if (!data.accounts.length) { toast('Cadastre uma conta primeiro.'); return accountForm(); } return txForm();
      case 'newAccount': return accountForm();
      case 'newTag': return tagForm();
      case 'newGoal': return goalForm();
      case 'bulkTag': return bulkTagForm();
      case 'goUntagged': ui.tx = Object.assign(blankFilter(), { untagged: true }); location.hash = '#/transacoes'; return;
      case 'clearDay': ui.tx.day = ''; return render();
      case 'newRule': data.rules.push({ id: uid(), match: '', tagId: (data.tags[0] || {}).id }); save(); return render();
      case 'applyRules': { let n = 0; data.transactions.forEach(t => { if (!(t.tags && t.tags.length) && !t.transfer) { applyRules(t); if (t.tags.length) n++; } }); save(); render(); return toast(`${n} transações receberam tag.`); }
      case 'import': return doImport();
      case 'exportJSON': return download(`financas-backup-${todayISO()}.json`, JSON.stringify(data, null, 1), 'application/json');
      case 'exportCSV': return exportCSV();
      case 'restore': return readJSONFile(obj => { if (!obj.transactions) return toast('Backup inválido.'); if (!confirm('Substituir todos os dados atuais pelo backup?')) return; data = Object.assign(emptyData(), obj); save(); toast('Backup restaurado.'); location.hash = '#/inicio'; render(); });
      case 'merge': return readJSONFile(obj => {
        if (!obj.transactions) return toast('Backup inválido.');
        const ids = o => new Set(o.map(x => x.id));
        ['accounts', 'tags', 'rules', 'goals'].forEach(k => { const have = ids(data[k]); (obj[k] || []).forEach(x => { if (!have.has(x.id)) data[k].push(x); }); });
        const fps = new Set(data.transactions.map(txFingerprint)); let n = 0;
        obj.transactions.forEach(t => { if (!fps.has(txFingerprint(t))) { data.transactions.push(t); n++; } });
        save(); render(); toast(`${n} transações adicionadas.`);
      });
      case 'wipe': if (confirm('Apagar TODOS os dados deste navegador? Baixe um backup antes.')) { data = emptyData(); save(); render(); toast('Dados apagados.'); } return;
      case 'demo': return loadDemo();
      case 'syncNow': pull().then(() => push()); return toast('Sincronizando…');
      case 'changeToken': $('#tokBox').hidden = false; return $('#tokIn').focus();
      case 'forget': if (confirm('Esquecer a senha e os dados deste dispositivo?')) forgetKey(); return;
      case 'copyAI': navigator.clipboard.writeText(aiSummary()).then(() => toast('Resumo copiado.'), () => toast('Não consegui copiar; selecione o texto.')); return;
    }
  };

  if (route === 'transacoes') {
    const upd = () => { ui.tx.q = $('#fq').value; ui.tx.month = $('#fmonth').value; ui.tx.account = $('#facc').value; ui.tx.tag = $('#ftag').value; ui.tx.type = $('#ftype').value; ui.tx.untagged = $('#funtag').checked; };
    ['#fmonth', '#facc', '#ftag', '#ftype', '#funtag'].forEach(s => $(s).onchange = () => { upd(); render(); });
    let timer; $('#fq').oninput = () => { clearTimeout(timer); timer = setTimeout(() => { upd(); render(); const q = $('#fq'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }, 250); };
  }
  if (route === 'orcamento') {
    const upd = () => {
      const a = ui.allocDraft, total = allocTotal(a);
      BUCKETS.forEach(b => { $('#alP-' + b.id).textContent = (a[b.id] || 0) + '%'; $('#alV-' + b.id).textContent = fmt(ui.allocBase * (a[b.id] || 0) / 100); });
      $('#allocDonut').innerHTML = allocDonut(a);
      const tp = $('#allocTotal'); tp.textContent = 'Total ' + total + '%'; tp.classList.toggle('pill-warn', total !== 100);
      $('#allocSave').disabled = total !== 100;
    };
    $$('[data-alloc]').forEach(inp => inp.oninput = () => { ui.allocDraft = ui.allocDraft || allocSaved(); ui.allocDraft[inp.dataset.alloc] = Number(inp.value); upd(); });
    $('#allocReset').onclick = () => { ui.allocDraft = allocDefaults(); render(); toast('Valores padrão de volta. Toque em Salvar para manter.'); };
    $('#allocSave').onclick = () => {
      const a = ui.allocDraft || allocSaved(); if (allocTotal(a) !== 100) return toast('O total precisa dar 100%.');
      data.profile = data.profile || {}; data.profile.alloc = Object.assign({}, a); ui.allocDraft = null; touch('profile'); save(); render(); toast('Divisão salva.');
    };
    $$('[data-bucket]').forEach(sel => sel.onchange = () => { const t = tagById(sel.dataset.bucket); if (!t) return; fresh(data.tags, t).bucket = sel.value; touch('tags'); save(); render(); });
  }
  if (route === 'orcamento') $$('[data-budget]').forEach(inp => inp.onchange = () => { const v = parseFloat(inp.value); if (v > 0) data.budgets[inp.dataset.budget] = v; else delete data.budgets[inp.dataset.budget]; touch('budgets'); save(); render(); });
  if (route === 'tags') {
    $$('[data-rule-match]').forEach(inp => inp.onchange = () => { const r = data.rules.find(x => x.id === inp.dataset.ruleMatch); r.match = inp.value.trim(); touch('rules'); save(); });
    $$('[data-rule-tag]').forEach(sel => sel.onchange = () => { const r = data.rules.find(x => x.id === sel.dataset.ruleTag); r.tagId = sel.value; touch('rules'); save(); });
  }
  const tf = $('#tokForm');
  if (tf) tf.onsubmit = async e => {
    e.preventDefault(); const tok = $('#tokIn').value.trim(); const btn = $('#tokForm button');
    if (!/^(github_pat_|ghp_)/.test(tok)) return toast('Esse não parece um token do GitHub (começa com github_pat_).');
    btn.disabled = true; btn.textContent = 'Ativando…';
    try { await activateToken(tok); toast('Sincronização ativada em todos os aparelhos.'); render(); }
    catch (err) {
      toast(err.message === 'perm' ? 'O token não tem permissão de escrita. Confira o repositório e "Contents: Read and write".' : err.message === '401' ? 'Token inválido. Copie de novo.' : 'Sem conexão com o GitHub. Tente de novo.');
      btn.disabled = false; btn.textContent = 'Ativar';
    }
  };
  if (route === 'metas') { $('#profName').onchange = e => { data.profile.name = e.target.value.trim(); save(); }; $('#profBirth').onchange = e => { data.profile.birth = e.target.value; save(); render(); }; }
}
function blankFilter() { return { q: '', account: '', tag: '', type: '', month: '', day: '', untagged: false }; }

function applyPrefs() {
  if (prefs.theme) document.documentElement.dataset.theme = prefs.theme; else delete document.documentElement.dataset.theme;
  document.body.classList.toggle('hide-values', !!prefs.hide);
}
$('#toggleTheme').onclick = () => {
  const dark = document.documentElement.dataset.theme ? document.documentElement.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  prefs.theme = dark ? 'light' : 'dark'; savePrefs(); applyPrefs();
};
$('#toggleHide').onclick = () => { prefs.hide = !prefs.hide; savePrefs(); applyPrefs(); };
$('#menuToggle').onclick = () => document.body.classList.toggle('menu-open');
$('#backdrop').onclick = () => document.body.classList.remove('menu-open');
$('#modalClose').onclick = closeModal;
$('#modal').onclick = e => { if (e.target.id === 'modal') closeModal(); };
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); });
window.addEventListener('hashchange', render);
let rsz; window.addEventListener('resize', () => { clearTimeout(rsz); rsz = setTimeout(() => { if (!location.hash || location.hash === '#/inicio') render(); }, 200); });

// ---------- Sincronização entre dispositivos ----------
// data.enc (AES-256-GCM) fica no branch "dados" do repositório. Lido e gravado pela API do GitHub
// com um token que também fica criptografado (token.enc). Cada item tem _u (hora da última edição);
// a mescla fica com a versão mais recente de cada item, então edições em aparelhos diferentes não se perdem.
const REPO = 'Lucas-Santa/minhas-financas', BRANCH = 'dados';
const API = 'https://api.github.com/repos/' + REPO + '/contents/';
const RAW = 'https://raw.githubusercontent.com/' + REPO + '/' + BRANCH + '/';
const KEY_STORE = 'mf.key.v1', TOKEN_STORE = 'mf.tok.v1';
const POLL_MS = 15000;
const COLS = ['accounts', 'transactions', 'tags', 'rules', 'goals'];
const MAPS = ['budgets', 'billsPaid', 'profile'];
const SYNC_FIELDS = ['version', 'profile', 'accounts', 'transactions', 'tags', 'rules', 'budgets', 'goals', 'billsPaid', 'deleted', 'mapU'];
const sync = { locked: false, meta: null, key: null, token: null, tokenBad: null, sha: null, etag: null, updatedAt: null, status: 'local', net: 'ok', error: '', pushing: false, pending: false, dirty: false, rev: 0, timer: null, pushTimer: null, renderPending: false };
let base = structuredClone(data);

const b64d = s => Uint8Array.from(atob(String(s).replace(/\s/g, '')), c => c.charCodeAt(0));
function b64e(buf) { const a = new Uint8Array(buf); let s = ''; for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); }
async function pipeBytes(bytes, ts) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(ts)).arrayBuffer()); }

async function deriveKey(pass, salt, iter) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, k, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
}
async function openBox(box, key) {
  let bytes = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(box.iv) }, key, b64d(box.ct)));
  if (box.z === 'deflate-raw') bytes = await pipeBytes(bytes, new DecompressionStream('deflate-raw'));
  return JSON.parse(new TextDecoder().decode(bytes));
}
async function sealBox(obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = await pipeBytes(new TextEncoder().encode(JSON.stringify(obj)), new CompressionStream('deflate-raw'));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, sync.key, plain);
  return JSON.stringify({ v: 2, z: 'deflate-raw', kdf: 'PBKDF2-SHA256', iter: sync.meta.iter, salt: sync.meta.salt, iv: b64e(iv), ct: b64e(ct), updatedAt: new Date().toISOString() });
}
function lsGet(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
function lsSet(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignora */ } }

// --- GitHub ---
async function ghGet(path, useEtag) {
  if (!sync.token) {
    const r = await fetch(RAW + path + '?t=' + Date.now(), { cache: 'no-store' });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('net');
    return { text: await r.text(), sha: null };
  }
  const headers = { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + sync.token };
  if (useEtag && sync.etag) headers['If-None-Match'] = sync.etag;
  const r = await fetch(API + path + '?ref=' + BRANCH, { headers, cache: 'no-store' });
  if (r.status === 304) return { same: true };
  if (r.status === 404) return null;
  if (r.status === 401) { tokenInvalid(); throw new Error('401'); }
  if (!r.ok) throw new Error('net');
  const j = await r.json();
  if (path === 'data.enc') sync.etag = r.headers.get('ETag');
  return { text: new TextDecoder().decode(b64d(j.content)), sha: j.sha };
}
async function ghPut(path, text, sha, message) {
  const body = { message, content: btoa(text), branch: BRANCH };
  if (sha) body.sha = sha;
  const json = JSON.stringify(body);
  const r = await fetch(API + path, { method: 'PUT', keepalive: json.length < 60000, headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + sync.token, 'Content-Type': 'application/json' }, body: json });
  if (r.status === 409 || r.status === 422) return { conflict: true };
  if (r.status === 401) { tokenInvalid(); throw new Error('401'); }
  if (r.status === 403 || r.status === 404) throw new Error('perm');
  if (!r.ok) throw new Error('net');
  return { sha: (await r.json()).content.sha };
}
function tokenInvalid() {
  sync.tokenBad = sync.token; sync.token = null; lsSet(TOKEN_STORE, null);
  sync.error = 'O token do GitHub expirou ou foi revogado. Cole um novo em Importar / Backup para voltar a sincronizar.';
}
async function fetchToken() {
  try {
    const r = await fetch(RAW + 'token.enc?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) return;
    const t = await openBox(await r.json(), sync.key);
    if (t && t.token && t.token !== sync.tokenBad) { sync.token = t.token; lsSet(TOKEN_STORE, t.token); }
  } catch (e) { /* sem token ainda */ }
}

// --- Mescla ---
function itemKey(x) { const c = Object.assign({}, x); delete c._u; return JSON.stringify(c); }
function stampDiff(cur, prev) {
  const now = Date.now(); let n = 0;
  cur.deleted = cur.deleted || {}; cur.mapU = cur.mapU || {};
  COLS.forEach(k => {
    const before = new Map((prev[k] || []).map(x => [x.id, x])); const seen = new Set();
    (cur[k] || []).forEach(x => { seen.add(x.id); const b = before.get(x.id); if (!b || itemKey(b) !== itemKey(x)) { x._u = now; n++; } });
    before.forEach((b, id) => { if (!seen.has(id)) { cur.deleted[id] = now; n++; } });
  });
  MAPS.forEach(k => {
    const a = cur[k] || {}, b = prev[k] || {};
    new Set([...Object.keys(a), ...Object.keys(b)]).forEach(key => { if (JSON.stringify(a[key]) !== JSON.stringify(b[key])) { cur.mapU[k + ':' + key] = now; n++; } });
  });
  return n;
}
function maxMerge(x, y) { const o = Object.assign({}, x); Object.entries(y || {}).forEach(([k, v]) => { if (!(o[k] >= v)) o[k] = v; }); return o; }
function mergeData(a, b) {
  const out = Object.assign(emptyData(), a);
  out.deleted = maxMerge(a.deleted, b.deleted); out.mapU = maxMerge(a.mapU, b.mapU);
  COLS.forEach(k => {
    const res = new Map(); (a[k] || []).forEach(x => res.set(x.id, x));
    (b[k] || []).forEach(x => {
      const y = res.get(x.id), ux = x._u || 0, uy = y ? (y._u || 0) : -1;
      if (!y || ux > uy || (ux === uy && itemKey(x) === itemKey(y))) res.set(x.id, x);
    });
    out[k] = [...res.values()].filter(x => !(out.deleted[x.id] > (x._u || 0)));
  });
  MAPS.forEach(k => {
    const A = a[k] || {}, B = b[k] || {}, o = {};
    new Set([...Object.keys(A), ...Object.keys(B)]).forEach(key => {
      const src = ((b.mapU || {})[k + ':' + key] || 0) > ((a.mapU || {})[k + ':' + key] || 0) ? B : A;
      if (key in src) o[key] = src[key];
    });
    out[k] = o;
  });
  return out;
}
function payloadOf(d) { const o = {}; SYNC_FIELDS.forEach(k => { o[k] = d[k] === undefined ? ((k === 'deleted' || k === 'mapU') ? {} : null) : d[k]; }); return o; }
function same(a, b) { return JSON.stringify(payloadOf(a)) === JSON.stringify(payloadOf(b)); }
function legacyMerge(remote) {
  // Dispositivo com dados da versão anterior: mantém o que foi editado aqui.
  const local = data, touched = local.touched || {};
  const out = Object.assign(emptyData(), remote);
  const byId = new Map(local.transactions.map(t => [t.id, t]));
  out.transactions = remote.transactions.map(t => { const l = byId.get(t.id); return l && l.localEdit ? l : t; });
  const ids = new Set(remote.transactions.map(t => t.id));
  local.transactions.forEach(t => { if (t.local && !ids.has(t.id)) out.transactions.push(t); });
  const tagIds = new Set(remote.tags.map(t => t.id));
  if (touched.tags) local.tags.forEach(t => { if (!tagIds.has(t.id)) out.tags.push(t); });
  ['rules', 'budgets', 'goals', 'billsPaid', 'profile', 'accounts'].forEach(k => { if (touched[k]) out[k] = local[k]; });
  out.transactions = out.transactions.map(t => { const c = Object.assign({}, t); delete c.local; delete c.localEdit; return c; });
  return out;
}
function integrate(remote) {
  remote = Object.assign(emptyData(), remote);
  let merged;
  if (data.sv === 2) merged = mergeData(remote, data);
  else if (data.remoteUpdatedAt && data.transactions.length) { merged = legacyMerge(structuredClone(remote)); stampDiff(merged, remote); }
  else merged = structuredClone(remote);
  ['touched', 'remoteUpdatedAt', 'demo', 'updatedAt'].forEach(k => delete merged[k]);
  merged.sv = 2;
  const changed = !same(merged, data), needPush = !same(merged, remote);
  data = merged; base = structuredClone(data); persist();
  return { changed, needPush };
}

// --- Fluxo ---
function persist() { try { localStorage.setItem(STORE_KEY, JSON.stringify(data)); } catch (e) { toast('Não foi possível salvar neste navegador (modo privado?).'); } }
function save() {
  if (sync.status === 'synced') { data.sv = 2; if (stampDiff(data, base)) { sync.dirty = true; sync.rev++; } }
  base = structuredClone(data); persist();
  if (sync.dirty) schedulePush();
}
function schedulePush(ms = 1200) { clearTimeout(sync.pushTimer); sync.pushTimer = setTimeout(push, ms); setNet(sync.token ? 'saving' : sync.net); }
async function push() {
  if (!sync.token || sync.status !== 'synced') { updateSyncNote(); return; }
  if (sync.pushing) { sync.pending = true; return; }
  sync.pushing = true; setNet('saving');
  try {
    for (let i = 0; i < 5; i++) {
      const rev = sync.rev;
      const r = await ghGet('data.enc');
      if (!r) throw new Error('net');
      const box = JSON.parse(r.text);
      const remote = Object.assign(emptyData(), await openBox(box, sync.key));
      const merged = mergeData(remote, data);
      let sha = r.sha, stamp = box.updatedAt;
      if (!same(merged, remote)) {
        const text = await sealBox(payloadOf(merged));
        const p = await ghPut('data.enc', text, r.sha, 'Atualização pelo site');
        if (p.conflict) continue;
        sha = p.sha; stamp = JSON.parse(text).updatedAt;
      }
      sync.sha = sha; sync.etag = null; sync.updatedAt = stamp;
      adopt(merged);
      if (sync.rev === rev) sync.dirty = false;
      sync.error = ''; setNet('ok');
      break;
    }
  } catch (e) {
    if (e.message === 'perm') sync.error = 'O token não tem permissão de escrita. Crie outro com "Contents: Read and write" neste repositório.';
    setNet(navigator.onLine === false || e.message === 'net' ? 'offline' : 'error');
    clearTimeout(sync.pushTimer); sync.pushTimer = setTimeout(push, 20000);
  } finally {
    sync.pushing = false;
    if (sync.pending) { sync.pending = false; schedulePush(300); }
  }
}
function adopt(merged) {
  merged.sv = 2;
  const next = mergeData(merged, data); next.sv = 2;
  const changed = !same(next, data);
  data = next; base = structuredClone(data); persist();
  if (changed) softRender();
}
async function pull() {
  if (sync.locked || !sync.key || sync.pushing || sync.status !== 'synced') return;
  if (!sync.token) await fetchToken();
  let r;
  try { r = await ghGet('data.enc', true); } catch (e) { return setNet(e.message === '401' ? 'error' : 'offline'); }
  if (!r) return setNet('offline');
  if (r.same) return setNet(sync.dirty ? sync.net : 'ok');
  const box = JSON.parse(r.text);
  if (box.salt !== sync.meta.salt) { sync.key = null; lsSet(KEY_STORE, null); sync.locked = true; return render(); }
  let remote;
  try { remote = await openBox(box, sync.key); } catch (e) { return; }
  if (sync.pushing) return;
  sync.meta = box; sync.sha = r.sha; sync.updatedAt = box.updatedAt;
  const res = integrate(remote);
  if (res.changed) softRender();
  if (res.needPush) { sync.dirty = true; schedulePush(); } else if (!sync.dirty) setNet('ok');
}
function softRender() {
  const a = document.activeElement;
  const typing = a && a.closest && a.closest('#app') && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName);
  if (!$('#modal').hidden || typing) { sync.renderPending = true; return; }
  sync.renderPending = false; render();
}
function setNet(s) { sync.net = s; updateSyncNote(); }
function fmtStamp(iso) { if (!iso) return '—'; const d = new Date(iso); return d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); }
function updateSyncNote() {
  const el = $('.privacy-note'); if (!el || sync.status !== 'synced') return;
  let msg;
  if (!sync.token) msg = '⚠️ Edições ficam só neste aparelho. <a href="#/dados">Ativar sincronização</a>';
  else if (sync.net === 'saving') msg = '⏳ Salvando…';
  else if (sync.net === 'offline') msg = '📴 Sem conexão. Suas alterações estão guardadas aqui e sobem quando a internet voltar.';
  else if (sync.net === 'error') msg = '⚠️ ' + esc(sync.error || 'Erro ao sincronizar.') + ' <a href="#/dados">Resolver</a>';
  else msg = '🔄 Sincronizado em todos os aparelhos · ' + fmtStamp(sync.updatedAt);
  el.innerHTML = msg;
}

// --- Senha ---
function lockScreen() {
  return `<div class="card" style="max-width:420px;margin:40px auto;text-align:center">
    <h2>🔒 Digite sua senha</h2><p class="sub">Seus dados estão criptografados. A senha fica lembrada neste dispositivo.</p>
    <form id="lockForm"><input type="password" id="lockPass" autocomplete="current-password" placeholder="Senha" style="margin:8px 0 12px">
    <button class="btn primary" style="width:100%" type="submit">Abrir</button></form><p class="neg" id="lockErr" style="min-height:1.4em">${esc(sync.error)}</p></div>`;
}
function bindLock() {
  $('#lockForm').onsubmit = async e => {
    e.preventDefault(); const btn = $('#lockForm button'); btn.disabled = true; btn.textContent = 'Abrindo…';
    try {
      if (!sync.meta) await loadBox();
      if (!sync.meta) throw new Error('net');
      const key = await deriveKey($('#lockPass').value.trim(), b64d(sync.meta.salt), sync.meta.iter);
      const remote = await openBox(sync.meta, key);
      sync.key = key; lsSet(KEY_STORE, { salt: sync.meta.salt, key: b64e(await crypto.subtle.exportKey('raw', key)) });
      await afterUnlock(remote); render();
      if (!sync.token) setTimeout(() => toast('Para editar em todos os aparelhos, ative a sincronização em Importar / Backup.'), 600);
    } catch (err) {
      $('#lockErr').textContent = err.message === 'net' ? 'Sem conexão. Tente de novo.' : 'Senha incorreta.';
      btn.disabled = false; btn.textContent = 'Abrir';
    }
  };
  $('#lockPass').focus();
}
async function loadBox() {
  let r = null;
  try { r = await ghGet('data.enc'); } catch (e) { if (e.message === '401') { try { r = await ghGet('data.enc'); } catch (e2) { /* offline */ } } }
  if (!r) return false;
  sync.meta = JSON.parse(r.text); sync.sha = r.sha; sync.updatedAt = sync.meta.updatedAt;
  return true;
}
async function afterUnlock(remote) {
  sync.locked = false; sync.status = 'synced'; sync.error = sync.error && sync.token ? sync.error : '';
  if (!sync.token) await fetchToken();
  const res = integrate(remote);
  if (res.needPush) { sync.dirty = true; schedulePush(); } else setNet('ok');
  if (!sync.timer) sync.timer = setInterval(() => { if (document.visibilityState === 'visible') pull(); }, POLL_MS);
  updateSyncNote();
}
function forgetKey() { lsSet(KEY_STORE, null); lsSet(TOKEN_STORE, null); try { localStorage.removeItem(STORE_KEY); } catch (e) { /* ignora */ } location.reload(); }

async function activateToken(tok) {
  const prev = sync.token; sync.token = tok; sync.tokenBad = null;
  try {
    for (let i = 0; i < 3; i++) {
      const cur = await ghGet('token.enc');
      const p = await ghPut('token.enc', await sealBox({ token: tok }), cur && cur.sha, 'Ativa sincronização');
      if (!p.conflict) break;
    }
    lsSet(TOKEN_STORE, tok); sync.error = ''; sync.dirty = true; schedulePush(100);
    return true;
  } catch (e) {
    sync.token = prev;
    throw e;
  }
}

async function boot() {
  const k = lsGet(KEY_STORE);
  sync.token = lsGet(TOKEN_STORE);
  if (k) { try { sync.key = await crypto.subtle.importKey('raw', b64d(k.key), 'AES-GCM', true, ['encrypt', 'decrypt']); } catch (e) { sync.key = null; } }
  const ok = await loadBox();
  if (!ok) {
    if (sync.key && data.sv === 2) { sync.status = 'synced'; sync.net = 'offline'; if (!sync.timer) sync.timer = setInterval(() => { if (document.visibilityState === 'visible') pull(); }, POLL_MS); return; }
    sync.locked = true; sync.error = 'Sem conexão. Verifique a internet e tente de novo.'; return;
  }
  if (sync.key && k.salt === sync.meta.salt) {
    try { await afterUnlock(await openBox(sync.meta, sync.key)); return; } catch (e) { /* senha mudou */ }
  }
  sync.key = null; sync.locked = true;
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') pull();
  else if (sync.dirty && sync.token) { clearTimeout(sync.pushTimer); push(); }
});
window.addEventListener('online', () => { if (sync.dirty) schedulePush(100); else pull(); });
window.addEventListener('beforeunload', e => { if (sync.dirty && sync.token) { e.preventDefault(); e.returnValue = ''; } });
window.mfSync = { pull, push, sync };

applyPrefs();
$('#app').innerHTML = '<div class="empty-state">Carregando…</div>';
boot().finally(() => { render(); updateSyncNote(); });
