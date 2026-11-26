'use strict';
const KEY = 'mylife-data-v1';
const CATS = { expense: ['家賃', '食費', '交通費', '光熱費', '通信費', '日用品', '美容・服', '交際費', '娯楽', '医療', '学び', 'その他'], income: ['給料', '副収入', 'お小遣い', 'その他'] };
const NOTE_CATS = ['メモ', 'アイデア', '英語表現', '買い物'];
const COLORS = ['#b8455f', '#b8913f', '#e58ca0', '#7d5a8c', '#e3bd6c', '#8c4a4a', '#f3b9c6', '#6f8f86', '#c97b5a', '#9a8a90', '#5d3a47', '#d8cbb0'];

const blank = () => ({
  version: 1, rate: 110, setupDone: false, lastBackup: null,
  accounts: [{ id: 'aud', name: 'AUD口座', currency: 'AUD', opening: 0 }, { id: 'jpy', name: 'JPY口座', currency: 'JPY', opening: 0 }],
  txs: [], budgets: [], tasks: [], notes: [], goals: [], habits: []
});
const isData = d => d && d.version === 1 && Number.isFinite(d.rate) && d.rate > 0 &&
  ['accounts', 'txs', 'budgets', 'tasks', 'notes', 'goals', 'habits'].every(k => Array.isArray(d[k]) && d[k].every(x => x && typeof x === 'object')) &&
  d.accounts.every(a => ['AUD', 'JPY'].includes(a.currency) && Number.isSafeInteger(a.opening)) &&
  d.txs.every(t => ['income', 'expense', 'transfer'].includes(t.type) && Number.isSafeInteger(t.amount) && typeof t.date === 'string' && (t.type !== 'transfer' || Number.isSafeInteger(t.toAmount))) &&
  d.budgets.every(b => ['AUD', 'JPY'].includes(b.currency) && Number.isSafeInteger(b.amount)) &&
  d.habits.every(h => Array.isArray(h.dates));

let loadError = false;
function load() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch (e) { loadError = true; }
  if (!raw) return blank();
  try { const d = JSON.parse(raw); if (isData(d)) return d; } catch (e) { /* 下で扱う */ }
  loadError = true; // 壊れたデータは上書きしない
  return blank();
}
let db = load();
function save() {
  if (loadError) { toast('保存データを読めないため、保存を停止しています'); return false; }
  try { localStorage.setItem(KEY, JSON.stringify(db)); return true; }
  catch (e) { toast('保存できませんでした。空き容量を確認してください'); return false; }
}

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const today = () => L.ymd(new Date());
const fmt = L.format;
const byId = (list, id) => list.find(x => x.id === id);
const md = s => { const d = L.parseYmd(s); return `${d.getMonth() + 1}/${d.getDate()}（${'日月火水木金土'[d.getDay()]}）`; };
const opts = (arr, sel) => arr.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(t)}</option>`; }).join('');
const empty = t => `<div class="empty">✧<br>${t}</div>`;
const seg = (key, items) => `<div class="seg">${items.map(([v, t]) => `<button type="button" data-act="set" data-key="${key}" data-val="${v}" aria-pressed="${ui[key] === v}">${t}</button>`).join('')}</div>`;
const inputNum = (minor, cur) => minor == null ? '' : String(minor / L.factor(cur));

const ui = { page: 'home', fin: 'summary', month: today().slice(0, 7), view: 'AUD', task: 'today', day: null, noteCat: 'すべて', query: '', goal: 'active', histAcc: 'all' };

const icon = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const ICONS = {
  home: icon('<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>'),
  finance: icon('<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 10V7a3 3 0 013-3h10v2"/><path d="M21 11h-5a2 2 0 000 4h5"/>'),
  todo: icon('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8 12l3 3 5-6"/>'),
  notes: icon('<path d="M6 3h12a1 1 0 011 1v16a1 1 0 01-1 1H6a1 1 0 01-1-1V4a1 1 0 011-1z"/><path d="M9 8h6M9 12h6M9 16h3"/>'),
  goals: icon('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>')
};

/* ---------- 画面 ---------- */
function taskRow(t) {
  const over = !t.done && t.due && t.due < today();
  return `<div class="row"><button class="check p${t.priority}" data-act="toggleTask" data-id="${esc(t.id)}" aria-pressed="${!!t.done}" aria-label="完了を切り替え">${t.done ? '✓' : ''}</button>
  <button class="main" data-act="editTask" data-id="${esc(t.id)}"><span class="${t.done ? 'struck' : ''}">${esc(t.title)}</span><small><span class="tag">優先度 ${['', '低', '中', '高'][t.priority] || '中'}</span>${t.due ? `<span class="${over ? 'out' : ''}">${over ? '期限切れ ' : ''}${md(t.due)} ${esc(t.time)}</span>` : '期限なし'}</small></button></div>`;
}
const sortTasks = a => a.sort((x, y) => (x.due || '9999').localeCompare(y.due || '9999') || y.priority - x.priority);
const inBucket = b => sortTasks(db.tasks.filter(t => L.taskBucket(t, today()) === b));

function assetCard() {
  const t = L.totalsByCurrency(db.accounts, db.txs);
  const total = L.toJPY(t.AUD, 'AUD', db.rate) + t.JPY;
  return `<section class="card hero"><div class="eyebrow">TOTAL ASSETS</div><div class="big">${fmt(total, 'JPY')}</div>
  <div class="small">円換算の合計　<button class="link" data-act="rate">1 AUD = ${esc(db.rate)} JPY ✎</button></div>
  <div class="grid2" style="margin-top:10px"><div><div class="small">AUD 合計</div><b class="amt">${fmt(t.AUD, 'AUD')}</b><div class="small">≈ ${fmt(L.toJPY(t.AUD, 'AUD', db.rate), 'JPY')}</div></div>
  <div><div class="small">JPY 合計</div><b class="amt">${fmt(t.JPY, 'JPY')}</b></div></div></section>`;
}

function pageHome() {
  const h = new Date().getHours();
  const hello = h >= 5 && h < 11 ? 'おはよう' : h >= 11 && h < 18 ? 'こんにちは' : 'こんばんは';
  const todays = inBucket('today');
  const tiles = [['finance', 'Finance', '家計簿・収支管理', `${db.txs.length}件の記録`], ['todo', 'To-do', 'タスク・予定管理', `今日 ${todays.length}件`], ['notes', 'Notes', 'メモ・アイデア', `${db.notes.length}件`], ['goals', 'Goals', '目標・進捗管理', `進行中 ${db.goals.filter(g => !g.achievedAt).length}件`]];
  const habits = db.habits.length ? `<h2>今日の習慣</h2><div class="list">${db.habits.map(x => `<div class="row"><button class="check" data-act="habitDay" data-id="${esc(x.id)}" data-day="${today()}" aria-pressed="${x.dates.includes(today())}" aria-label="今日の分を切り替え">${x.dates.includes(today()) ? '✓' : ''}</button><div class="main">${esc(x.name)}<small>${L.streak(x.dates, today())}日連続</small></div></div>`).join('')}</div>` : '';
  const stale = db.txs.length + db.tasks.length + db.notes.length > 0 && (!db.lastBackup || db.lastBackup < L.addDays(today(), -14));
  return `<div class="head"><div><div class="eyebrow">YOUR PERSONAL MANAGEMENT SPACE</div><h1>My Life</h1><div class="small">${hello} ♡　${md(today())}</div></div><button class="pill" data-act="settings">⚙︎ 設定</button></div>
  ${db.setupDone ? '' : '<button class="btn" data-act="setup" style="margin-bottom:12px">はじめに：今の残高とレートを設定する</button>'}
  ${assetCard()}
  <div class="grid2" style="margin-top:14px">${tiles.map(([p, n, d, c]) => `<button class="tile" data-act="go" data-page="${p}">${ICONS[p]}<b>${n}</b><span>${d}</span><span>${c}</span></button>`).join('')}</div>
  <h2>今日やること<button class="link" data-act="newTask">＋ 追加</button></h2>
  <div class="list">${todays.length ? todays.map(taskRow).join('') : empty('今日のタスクはありません')}</div>${habits}
  ${stale ? '<h2>データを守る</h2><button class="btn ghost" data-act="backup">バックアップを保存する</button>' : ''}`;
}

function txRow(t) {
  const a = byId(db.accounts, t.accountId), b = byId(db.accounts, t.toAccountId);
  if (!a) return '';
  const tr = t.type === 'transfer';
  const conv = !tr && a.currency === 'AUD' ? `<div class="small">≈ ${fmt(L.toJPY(t.amount, 'AUD', db.rate), 'JPY')}</div>` : '';
  return `<button class="row" data-act="editTx" data-id="${esc(t.id)}"><span class="main">${tr ? '振替' : esc(t.category)}<small>${md(t.date)}・${esc(a.name)}${tr && b ? ' → ' + esc(b.name) : ''}${t.memo ? '・' + esc(t.memo) : ''}</small></span>
  <span class="amt ${tr ? '' : t.type === 'income' ? 'in' : 'out'}">${tr ? `${fmt(t.amount, a.currency)}<div class="small">→ ${b ? fmt(t.toAmount, b.currency) : ''}</div>` : (t.type === 'income' ? '+' : '−') + fmt(t.amount, a.currency) + conv}</span></button>`;
}
const monthNav = () => { const [y, m] = ui.month.split('-'); return `<div class="monthnav"><button data-act="month" data-step="-1" aria-label="前の月">‹</button><b class="serif">${y}年 ${+m}月</b><button data-act="month" data-step="1" aria-label="次の月">›</button></div>`; };

function finSummary() {
  const s = L.monthSummary(db.accounts, db.txs, ui.month);
  const all = L.viewSummary(s, 'ALL', db.rate);
  const line = c => `<div class="card"><div class="eyebrow">${c}</div><div class="small">収入</div><div class="amt in">${fmt(s[c].income, c)}</div><div class="small">支出</div><div class="amt out">${fmt(s[c].expense, c)}</div><div class="small">収支</div><div class="amt">${fmt(s[c].income - s[c].expense, c)}</div></div>`;
  const list = db.txs.filter(t => t.date.startsWith(ui.month) && (ui.histAcc === 'all' || t.accountId === ui.histAcc || t.toAccountId === ui.histAcc)).sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created);
  return `${assetCard()}<h2>口座<button class="link" data-act="newAccount">＋ 口座</button></h2>
  <div class="list">${db.accounts.map(a => `<button class="row" data-act="editAccount" data-id="${esc(a.id)}"><span class="main">${esc(a.name)}<small>${a.currency}</small></span><span class="amt">${fmt(L.balance(a, db.txs), a.currency)}</span></button>`).join('')}</div>
  ${monthNav()}<div class="grid2">${line('AUD')}${line('JPY')}</div>
  <div class="card small" style="margin-top:10px">円換算した今月の収支　<b class="amt">${fmt(all.income - all.expense, 'JPY')}</b><br>過去の月も、現在のレートで換算します。</div>
  <h2>履歴</h2><div class="chips">${[['all', 'すべて'], ...db.accounts.map(a => [a.id, a.name])].map(([v, t]) => `<button data-act="set" data-key="histAcc" data-val="${esc(v)}" aria-pressed="${ui.histAcc === v}">${esc(t)}</button>`).join('')}</div>
  <div class="list">${list.length ? list.map(txRow).join('') : empty('この月の記録はありません。<br>右下の ＋ から追加できます')}</div>`;
}

function finAnalysis() {
  const cur = ui.view === 'ALL' ? 'JPY' : ui.view;
  const get = ym => L.viewSummary(L.monthSummary(db.accounts, db.txs, ym), ui.view, db.rate);
  const now = get(ui.month), prev = get(L.addMonths(ui.month, -1));
  const cats = Object.entries(now.cats).sort((a, b) => b[1] - a[1]);
  let offset = 0;
  const rings = cats.map(([, v], i) => { const p = v / now.expense * 100; const c = `<circle r="15.9155" cx="21" cy="21" fill="none" stroke="${COLORS[i % COLORS.length]}" stroke-width="6" stroke-dasharray="${p} ${100 - p}" stroke-dashoffset="${25 - offset}"/>`; offset += p; return c; }).join('');
  const donut = cats.length ? `<svg class="donut" viewBox="0 0 42 42" role="img" aria-label="支出割合の円グラフ">${rings}<text x="21" y="19.5" text-anchor="middle" font-size="2.8" fill="#8c6b75">支出合計</text><text x="21" y="24.5" text-anchor="middle" font-size="3.6" font-weight="700" fill="#4a2f38">${fmt(now.expense, cur)}</text></svg>
    <div style="margin-top:12px">${cats.map(([k, v], i) => `<div class="legend"><i style="background:${COLORS[i % COLORS.length]}"></i><span>${esc(k)}</span><b>${fmt(v, cur)}</b><span style="flex:0 0 42px;text-align:right">${Math.round(v / now.expense * 100)}%</span></div>`).join('')}</div>` : empty('この月の支出はまだありません');
  const months = [-5, -4, -3, -2, -1, 0].map(n => L.addMonths(ui.month, n));
  const data = months.map(get);
  const max = Math.max(1, ...data.flatMap(d => [d.income, d.expense]));
  const bars = data.map((d, i) => { const x = i * 55 + 12, hi = d.income / max * 110, he = d.expense / max * 110; return `<rect x="${x}" y="${130 - hi}" width="14" height="${hi}" rx="3" fill="#b8913f"/><rect x="${x + 17}" y="${130 - he}" width="14" height="${he}" rx="3" fill="#b8455f"/><text x="${x + 15}" y="146" text-anchor="middle" font-size="11" fill="#8c6b75">${+months[i].slice(5)}月</text>`; }).join('');
  const diff = now.expense - prev.expense;
  return `${seg('view', [['AUD', 'AUD'], ['JPY', 'JPY'], ['ALL', '円換算合計']])}${ui.view === 'ALL' ? '<div class="small">現在のレートで換算しています。</div>' : ''}${monthNav()}
  <section class="card">${donut}</section>
  <div class="card small" style="margin-top:10px">前月の支出との差　<b class="amt ${diff > 0 ? 'out' : 'in'}">${diff > 0 ? '+' : ''}${fmt(diff, cur)}</b></div>
  <h2>収支の推移（6か月）</h2><section class="card"><svg class="chart" viewBox="0 0 340 152" role="img" aria-label="6か月の収入と支出の棒グラフ"><line x1="0" x2="340" y1="130" y2="130" stroke="#f3dde2"/>${bars}</svg>
  <div class="small"><span style="color:#b8913f">■</span> 収入　<span style="color:#b8455f">■</span> 支出</div>
  ${months.map((m, i) => `<div class="legend"><span>${+m.slice(5)}月</span><b class="in">${fmt(data[i].income, cur)}</b><b class="out">${fmt(data[i].expense, cur)}</b></div>`).join('')}</section>`;
}

function finBudget() {
  const s = L.monthSummary(db.accounts, db.txs, ui.month);
  const items = db.budgets.map(b => {
    const used = b.category === '全体' ? s[b.currency].expense : (s[b.currency].cats[b.category] || 0);
    const pct = b.amount ? Math.round(used / b.amount * 100) : 0, left = b.amount - used;
    return `<button class="card" style="text-align:left;width:100%" data-act="editBudget" data-id="${esc(b.id)}"><b>${esc(b.category)}</b> <span class="tag">${b.currency}</span><div class="bar ${left < 0 ? 'over' : ''}"><i style="width:${Math.min(100, pct)}%"></i></div><div class="small">${fmt(used, b.currency)} / ${fmt(b.amount, b.currency)}（${pct}%）　<b class="${left < 0 ? 'out' : 'in'}">${left < 0 ? fmt(-left, b.currency) + ' オーバー' : '残り ' + fmt(left, b.currency)}</b></div></button>`;
  }).join('');
  return `${monthNav()}<div class="list">${items || empty('予算はまだありません。<br>カテゴリごとに毎月の上限を決められます')}</div><div class="small" style="margin:10px 2px">予算は毎月共通です。通貨ごとに集計します。</div><button class="btn ghost" data-act="newBudget">＋ 予算を追加</button>`;
}

function pageFinance() {
  return `<div class="head"><div><div class="eyebrow">FINANCE</div><h1>家計簿</h1></div><button class="pill" data-act="rate">為替レート</button></div>
  ${seg('fin', [['summary', '収支・履歴'], ['analysis', '分析'], ['budget', '予算']])}${({ summary: finSummary, analysis: finAnalysis, budget: finBudget })[ui.fin]()}`;
}

function pageTodo() {
  const start = L.weekStart(today());
  const strip = Array.from({ length: 7 }, (_, i) => { const d = L.addDays(start, i); return `<button data-act="day" data-day="${d}" class="${d === today() ? 'today' : ''}" aria-pressed="${ui.day === d}">${'月火水木金土日'[i]}<b>${+d.slice(8)}</b><i class="${db.tasks.some(t => !t.done && t.due === d) ? 'on' : ''}"></i></button>`; }).join('');
  const list = ui.day ? sortTasks(db.tasks.filter(t => t.due === ui.day)) : ui.task === 'done' ? db.tasks.filter(t => t.done).sort((a, b) => (b.doneAt || '').localeCompare(a.doneAt || '')) : inBucket(ui.task);
  const label = (k, t) => [k, k === 'done' ? t : `${t} ${inBucket(k).length}`];
  return `<div class="head"><div><div class="eyebrow">TO-DO</div><h1>やること</h1></div></div><div class="week">${strip}</div>
  ${seg('task', [label('today', '今日'), label('week', '今週'), label('long', '長期'), label('done', '完了')])}
  ${ui.day ? `<h2>${md(ui.day)}の予定<button class="link" data-act="day" data-day="${ui.day}">解除</button></h2>` : ''}
  <div class="list">${list.length ? list.map(taskRow).join('') : empty('タスクはありません')}</div>`;
}

function noteList() {
  const q = ui.query.toLowerCase();
  const list = db.notes.filter(n => (ui.noteCat === 'すべて' || n.category === ui.noteCat) && (!q || `${n.title}\n${n.body}`.toLowerCase().includes(q))).sort((a, b) => b.updated - a.updated);
  if (!list.length) return empty(q ? '見つかりませんでした' : 'メモはまだありません');
  return `<div class="notes">${list.map(n => {
    const preview = n.category === '買い物' ? (n.items || []).map(i => (i.done ? '✓ ' : '□ ') + i.text).join('\n') : n.body;
    return `<button class="note" data-act="editNote" data-id="${esc(n.id)}"><span class="tag">${esc(n.category)}</span><b>${esc(n.title)}</b><p>${esc(preview)}</p></button>`;
  }).join('')}</div>`;
}
function pageNotes() {
  return `<div class="head"><div><div class="eyebrow">NOTES</div><h1>メモ</h1></div></div>
  <input id="search" type="search" placeholder="メモを検索" aria-label="メモを検索" value="${esc(ui.query)}" style="margin:0 0 12px">
  <div class="chips">${['すべて', ...NOTE_CATS].map(c => `<button data-act="set" data-key="noteCat" data-val="${c}" aria-pressed="${ui.noteCat === c}">${c} ${c === 'すべて' ? db.notes.length : db.notes.filter(n => n.category === c).length}</button>`).join('')}</div><div id="noteList">${noteList()}</div>`;
}

function pageGoals() {
  const list = db.goals.filter(g => ui.goal === 'done' ? g.achievedAt : !g.achievedAt).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
  const goalCards = list.map(g => {
    const p = L.goalPercent(g);
    let dueText = '期限なし';
    if (g.achievedAt) dueText = `${g.achievedAt.replace(/-/g, '/')} 達成 ♡`;
    else if (g.due) { const n = Math.round((L.parseYmd(g.due) - L.parseYmd(today())) / 86400000); dueText = `${g.due.replace(/-/g, '/')}（${n < 0 ? -n + '日超過' : n === 0 ? '今日まで' : 'あと' + n + '日'}）`; }
    return `<div class="card"><button class="main" style="width:100%;text-align:left" data-act="editGoal" data-id="${esc(g.id)}"><b class="serif">${esc(g.title)}</b><div class="small">${esc(dueText)}</div><div class="bar"><i style="width:${p}%"></i></div><div class="small">${p}%${g.mode === 'number' ? `　${esc(g.current)} / ${esc(g.target)} ${esc(g.unit)}` : ''}</div></button>
    <button class="link" data-act="achieve" data-id="${esc(g.id)}">${g.achievedAt ? '進行中に戻す' : '✧ 達成にする'}</button></div>`;
  }).join('');
  const week = Array.from({ length: 7 }, (_, i) => L.addDays(today(), i - 6));
  const habits = db.habits.map(h => `<div class="card"><div style="display:flex;justify-content:space-between;gap:8px"><button style="text-align:left" data-act="editHabit" data-id="${esc(h.id)}"><b>${esc(h.name)}</b> ✎</button><span class="tag">${L.streak(h.dates, today())}日連続</span></div><div class="days">${week.map(d => `<button data-act="habitDay" data-id="${esc(h.id)}" data-day="${d}" aria-pressed="${h.dates.includes(d)}" aria-label="${md(d)}">${+d.slice(8)}</button>`).join('')}</div></div>`).join('');
  return `<div class="head"><div><div class="eyebrow">GOALS</div><h1>目標</h1></div></div>${seg('goal', [['active', '進行中'], ['done', '達成済み'], ['habit', '習慣トラッカー']])}
  <div class="list">${ui.goal === 'habit' ? habits || empty('続けたい習慣を ＋ から追加しましょう') : goalCards || empty(ui.goal === 'done' ? '達成した目標はここに残ります' : '叶えたい目標を ＋ から追加しましょう')}</div>`;
}

const PAGES = { home: pageHome, finance: pageFinance, todo: pageTodo, notes: pageNotes, goals: pageGoals };
function render() {
  $('#view').innerHTML = (loadError ? '<div class="card out" style="margin-bottom:12px">保存データを読み込めませんでした。上書きを防ぐため保存を停止しています。設定からバックアップを復元できます。</div>' : '') + PAGES[ui.page]();
  $('#nav').innerHTML = [['home', 'ホーム'], ['finance', '家計簿'], ['todo', 'タスク'], ['notes', 'メモ'], ['goals', '目標']].map(([p, t]) => `<button data-act="go" data-page="${p}" ${ui.page === p ? 'aria-current="page"' : ''}>${ICONS[p]}${t}</button>`).join('');
  $('#fab').hidden = ui.page === 'home' || (ui.page === 'finance' && ui.fin !== 'summary');
}

/* ---------- 入力シート ---------- */
let toastTimer;
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 2600); }
const sheet = $('#sheet');
const field = (label, name, value = '', attrs = '') => `<label>${label}<input name="${name}" value="${esc(value)}" ${attrs}></label>`;
const select = (label, name, options, sel) => `<label>${label}<select name="${name}">${opts(options, sel)}</select></label>`;
const area = (label, name, value = '', attrs = '') => `<label>${label}<textarea name="${name}" ${attrs}>${esc(value)}</textarea></label>`;
const money = (label, name, value, attrs = 'required') => field(label, name, value, `inputmode="decimal" autocomplete="off" ${attrs}`);

// onSave は エラー文字列を返すと閉じない
function openSheet(title, body, onSave, onDelete) {
  sheet.innerHTML = `<div class="sheet-head"><h2>${title}</h2><button type="button" class="link" data-close>閉じる</button></div><form novalidate>${body}<div class="stack">${onSave ? '<button class="btn" type="submit">保存する</button>' : ''}${onDelete ? '<button class="btn danger" type="button" data-del>削除する</button>' : ''}</div></form>`;
  const form = sheet.querySelector('form');
  sheet.querySelector('[data-close]').onclick = () => sheet.close();
  form.onsubmit = e => {
    e.preventDefault();
    if (!onSave) return;
    const missing = [...form.querySelectorAll('[required]')].find(i => !i.value.trim());
    if (missing) { toast('未入力の項目があります'); missing.focus(); return; }
    const snapshot = JSON.stringify(db);
    const err = onSave(Object.fromEntries(new FormData(form)));
    if (err) { toast(err); return; }
    if (!save()) { db = JSON.parse(snapshot); return; }
    sheet.close(); render(); toast('保存しました ♡');
  };
  const del = sheet.querySelector('[data-del]');
  if (del) del.onclick = () => { if (!confirm('削除しますか？この操作は元に戻せません。')) return; const snapshot = JSON.stringify(db); if (onDelete() === false) return; if (!save()) { db = JSON.parse(snapshot); return; } sheet.close(); render(); };
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
  return form;
}
const upsert = (list, item) => { const i = list.findIndex(x => x.id === item.id); if (i < 0) list.push(item); else list[i] = item; };
const remove = (key, id) => { db[key] = db[key].filter(x => x.id !== id); };

function txForm(tx) {
  const t = tx || { type: 'expense', accountId: ui.histAcc !== 'all' ? ui.histAcc : db.accounts[0].id, date: today() };
  let type = t.type;
  const acc = id => byId(db.accounts, id);
  const accOpts = db.accounts.map(a => [a.id, `${a.name}（${a.currency}）`]);
  const other = id => (db.accounts.find(a => a.id !== id) || {}).id;
  function draw(v) {
    const from = acc(v.accountId) || db.accounts[0];
    const toId = v.toAccountId || other(from.id);
    const to = acc(toId);
    const body = `<div class="seg">${[['expense', '支出'], ['income', '収入'], ['transfer', '振替・両替']].map(([k, n]) => `<button type="button" data-type="${k}" aria-pressed="${type === k}">${n}</button>`).join('')}</div>
    ${select(type === 'transfer' ? '出金する口座' : '口座', 'accountId', accOpts, from.id)}
    ${money(`金額（${from.currency}）`, 'amount', v.amount)}
    ${type === 'transfer' ? select('入金する口座', 'toAccountId', accOpts, toId) + (to && to.currency !== from.currency ? money(`実際に受け取った金額（${to.currency}）`, 'toAmount', v.toAmount, `placeholder="空欄なら現在のレートで計算"`) : '') : select('カテゴリ', 'category', CATS[type], v.category)}
    ${field('日付', 'date', v.date, 'type="date" required')}${field('メモ', 'memo', v.memo || '')}`;
    const form = openSheet(tx ? '記録を編集' : '記録を追加', body, f => {
      const a = acc(f.accountId), amount = L.parseAmount(f.amount, a.currency);
      if (!(amount > 0)) return '金額は0より大きい数字で入力してください';
      const item = { id: tx ? tx.id : uid(), created: tx ? tx.created : Date.now(), type, accountId: a.id, amount, date: f.date, memo: f.memo.trim() };
      if (type === 'transfer') {
        const b = acc(f.toAccountId);
        if (!b || a.id === b.id) return '別の口座を選んでください';
        let got = amount;
        if (a.currency !== b.currency) got = (f.toAmount || '').trim() ? L.parseAmount(f.toAmount, b.currency)
          : a.currency === 'AUD' ? L.toJPY(amount, 'AUD', db.rate) : Math.round(amount / db.rate * 100);
        if (!(got > 0)) return '受け取った金額を確認してください';
        item.toAccountId = b.id; item.toAmount = got;
      } else item.category = f.category;
      upsert(db.txs, item); ui.month = f.date.slice(0, 7);
    }, tx && (() => remove('txs', tx.id)));
    const current = () => Object.fromEntries(new FormData(form));
    form.querySelectorAll('[data-type]').forEach(b => b.onclick = () => { const c = current(); type = b.dataset.type; delete c.category; draw(c); });
    form.querySelectorAll('select[name=accountId],select[name=toAccountId]').forEach(s => s.onchange = () => { const c = current(); c.toAmount = ''; if (s.name === 'accountId' && c.toAccountId === c.accountId) c.toAccountId = other(c.accountId); draw(c); });
  }
  const a = acc(t.accountId) || db.accounts[0], b = acc(t.toAccountId);
  draw({ ...t, accountId: a.id, amount: inputNum(t.amount, a.currency), toAmount: b ? inputNum(t.toAmount, b.currency) : '' });
}

function accountForm(a) {
  const used = a && db.txs.some(t => t.accountId === a.id || t.toAccountId === a.id);
  openSheet(a ? '口座を編集' : '口座を追加', field('口座名', 'name', a ? a.name : '', 'required placeholder="例：CommBank"') +
    (a ? `<p class="small" style="margin-bottom:12px">通貨：${a.currency}（変更できません）</p>` : select('通貨', 'currency', ['AUD', 'JPY'], 'AUD')) +
    money('開始残高（記録を始める前の残高）', 'opening', a ? inputNum(a.opening, a.currency) : '0'), f => {
    const currency = a ? a.currency : f.currency, opening = L.parseAmount(f.opening, currency);
    if (opening === null) return '残高は数字で入力してください';
    upsert(db.accounts, { id: a ? a.id : uid(), name: f.name.trim(), currency, opening });
  }, a && db.accounts.length > 1 && (() => { if (used) { toast('記録がある口座は削除できません'); return false; } remove('accounts', a.id); ui.histAcc = 'all'; }));
}
const parseRate = s => { const n = Number(String(s).normalize('NFKC').trim()); return Number.isFinite(n) && n > 0 && n < 100000 ? n : null; };
function rateForm() {
  openSheet('為替レート', money('1 AUD = 何円？', 'rate', db.rate) + '<p class="small" style="margin-bottom:14px">自分で入力するレートです（自動更新はしません）。変更しても、AUD・JPYの記録そのものは変わりません。</p>', f => { const r = parseRate(f.rate); if (!r) return 'レートを正しく入力してください'; db.rate = r; });
}
function setupForm() {
  const a = byId(db.accounts, 'aud') || db.accounts.find(x => x.currency === 'AUD'), j = byId(db.accounts, 'jpy') || db.accounts.find(x => x.currency === 'JPY');
  openSheet('はじめの設定', (a ? money('AUD口座の今の残高（$）', 'aud', '', 'required placeholder="例：2500"') : '') + (j ? money('JPY口座の今の残高（¥）', 'jpy', '', 'required placeholder="例：50000"') : '') + money('為替レート：1 AUD = 何円？', 'rate', db.rate), f => {
    const av = a ? L.parseAmount(f.aud, 'AUD') : 0, jv = j ? L.parseAmount(f.jpy, 'JPY') : 0, r = parseRate(f.rate);
    if (av === null || jv === null || !r) return '数字で入力してください';
    // 入力は「今の残高」なので、記録済みの分を差し引いて開始残高にする
    if (a) a.opening = av - (L.balance(a, db.txs) - a.opening);
    if (j) j.opening = jv - (L.balance(j, db.txs) - j.opening);
    db.rate = r; db.setupDone = true;
  });
}
function budgetForm(b) {
  openSheet(b ? '予算を編集' : '予算を追加', select('通貨', 'currency', ['AUD', 'JPY'], b ? b.currency : 'AUD') + select('カテゴリ', 'category', ['全体', ...CATS.expense], b ? b.category : '全体') + money('毎月の予算', 'amount', b ? inputNum(b.amount, b.currency) : ''), f => {
    const amount = L.parseAmount(f.amount, f.currency);
    if (!(amount > 0)) return '金額を正しく入力してください';
    if (db.budgets.some(x => x.currency === f.currency && x.category === f.category && (!b || x.id !== b.id))) return '同じ予算がすでにあります';
    upsert(db.budgets, { id: b ? b.id : uid(), currency: f.currency, category: f.category, amount });
  }, b && (() => remove('budgets', b.id)));
}
function taskForm(t) {
  const term = t ? t.term : ui.page === 'todo' && ['week', 'long'].includes(ui.task) ? ui.task : 'today';
  openSheet(t ? 'タスクを編集' : 'タスクを追加', field('やること', 'title', t ? t.title : '', 'required') +
    select('区分（期限がある場合は期限で自動分類）', 'term', [['today', '今日やること'], ['week', '今週やること'], ['long', '長期的にやること']], term) +
    `<div class="grid2">${field('期限', 'due', t ? t.due : (ui.page === 'todo' && ui.day) || '', 'type="date"')}${field('時間', 'time', t ? t.time : '', 'type="time"')}</div>` +
    select('優先順位', 'priority', [['3', '高'], ['2', '中'], ['1', '低']], String(t ? t.priority : 2)) + area('詳細', 'memo', t ? t.memo : '', 'style="min-height:80px"'), f => {
    // 期限なしの「今週」は週末を期限にして、翌週に持ち越されても残るようにする
    const due = f.due || (f.term === 'week' ? L.addDays(L.weekStart(today()), 6) : '');
    upsert(db.tasks, { id: t ? t.id : uid(), title: f.title.trim(), term: f.term, due, time: f.time, priority: +f.priority, memo: f.memo, done: t ? t.done : false, doneAt: t ? t.doneAt : null });
  }, t && (() => remove('tasks', t.id)));
}
function noteForm(n) {
  const start = n || { category: ui.noteCat !== 'すべて' ? ui.noteCat : 'メモ', title: '', body: '', items: [] };
  function draw(v) {
    const shop = v.category === '買い物', eng = v.category === '英語表現';
    const checks = shop && n && n.category === '買い物' && (n.items || []).length ? `<div class="list" style="margin-bottom:14px">${n.items.map((it, i) => `<div class="row"><button type="button" class="check" data-item="${i}" aria-pressed="${!!it.done}" aria-label="購入済みを切り替え">${it.done ? '✓' : ''}</button><div class="main ${it.done ? 'struck' : ''}">${esc(it.text)}</div></div>`).join('')}</div>` : '';
    const form = openSheet(n ? 'メモを編集' : 'メモを追加', select('カテゴリ', 'category', NOTE_CATS, v.category) + field(eng ? '英語表現' : 'タイトル', 'title', v.title, `required ${eng ? 'autocapitalize="off" placeholder="例：I’m looking forward to it."' : ''}`) + checks +
      area(shop ? '買うもの（1行に1つ）' : eng ? '意味・例文' : '本文', 'body', v.body), f => {
      const lines = f.body.split('\n').map(s => s.trim()).filter(Boolean);
      const pool = [...((n && n.items) || [])];
      const items = f.category === '買い物' ? lines.map(text => { const i = pool.findIndex(p => p.text === text); return { text, done: i >= 0 ? !!pool.splice(i, 1)[0].done : false }; }) : [];
      upsert(db.notes, { id: n ? n.id : uid(), category: f.category, title: f.title.trim(), body: f.body, items, updated: Date.now() });
    }, n && (() => remove('notes', n.id)));
    const current = () => Object.fromEntries(new FormData(form));
    form.querySelector('select').onchange = () => draw(current());
    form.querySelectorAll('[data-item]').forEach(b => b.onclick = () => {
      const it = n.items[+b.dataset.item]; it.done = !it.done;
      if (!save()) it.done = !it.done;
      const c = current(), y = sheet.scrollTop; draw(c); sheet.scrollTop = y; render();
    });
  }
  draw(start);
}
function goalForm(g) {
  const form = openSheet(g ? '目標を編集' : '目標を追加', field('目標', 'title', g ? g.title : '', 'required') + field('達成期限', 'due', g ? g.due : '', 'type="date"') +
    select('進み具合の測り方', 'mode', [['percent', 'パーセントで'], ['number', '数値で（貯金額・回数など）']], g ? g.mode : 'percent') +
    `<div data-m="percent"><label>進捗率 <b id="pv">${g ? g.percent || 0 : 0}</b>%<input type="range" name="percent" min="0" max="100" step="5" value="${g ? g.percent || 0 : 0}"></label></div>
    <div data-m="number">${money('現在の値', 'current', g ? g.current : 0, '')}${money('目標の値', 'target', g ? g.target : '', '')}${field('単位', 'unit', g ? g.unit : '', 'placeholder="例：円、冊、回"')}</div>`, f => {
    const num = s => Number(String(s).normalize('NFKC').replace(/,/g, ''));
    const current = num(f.current || 0), target = num(f.target || 0);
    if (f.mode === 'number' && !(Number.isFinite(current) && target > 0 && Number.isFinite(target))) return '現在の値と目標の値を数字で入力してください';
    upsert(db.goals, { id: g ? g.id : uid(), title: f.title.trim(), due: f.due, mode: f.mode, percent: +f.percent, current: current || 0, target: target || 0, unit: f.unit.trim(), achievedAt: g ? g.achievedAt : null });
  }, g && (() => remove('goals', g.id)));
  const mode = form.querySelector('[name=mode]');
  const sync = () => form.querySelectorAll('[data-m]').forEach(el => { el.hidden = el.dataset.m !== mode.value; });
  mode.onchange = sync; sync();
  form.querySelector('[name=percent]').oninput = e => { form.querySelector('#pv').textContent = e.target.value; };
}
function habitForm(h) {
  openSheet(h ? '習慣を編集' : '習慣を追加', field('続けたいこと', 'name', h ? h.name : '', 'required placeholder="例：英語を15分"'), f => { upsert(db.habits, { id: h ? h.id : uid(), name: f.name.trim(), dates: h ? h.dates : [] }); }, h && (() => remove('habits', h.id)));
}

/* ---------- バックアップ ---------- */
async function backup() {
  const name = `mylife-backup-${today()}.json`;
  const previous = db.lastBackup;
  const text = JSON.stringify({ ...db, lastBackup: today() });
  const file = new File([text], name, { type: 'application/json' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file] });
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); }
  } catch (e) { if (e.name !== 'AbortError') toast('書き出せませんでした'); db.lastBackup = previous; return; }
  db.lastBackup = today(); save(); render();
}
function settingsForm() {
  const form = openSheet('設定', `<div class="stack" style="margin-bottom:18px"><button type="button" class="btn ghost" data-s="setup">残高とレートを設定する</button><button type="button" class="btn ghost" data-s="backup">バックアップを保存する</button><label class="btn ghost" style="font-size:15px">バックアップから復元する<input type="file" id="restore" accept=".json,application/json" hidden></label></div>
  <p class="small">データはこの端末の中だけに保存され、外部へ送信しません。ホーム画面のアイコンやサイトデータを削除すると消えることがあるので、定期的にバックアップしてください。<br>バックアップは暗号化されません。他の人に渡さないでください。<br>最後の書き出し：${esc(db.lastBackup || 'まだありません')}</p>`);
  form.querySelector('[data-s=setup]').onclick = setupForm;
  form.querySelector('[data-s=backup]').onclick = backup;
  form.querySelector('#restore').onchange = async e => {
    const file = e.target.files[0]; if (!file) return;
    let data = null;
    try { data = JSON.parse(await file.text()); } catch (err) { /* 下で扱う */ }
    if (!isData(data) || !data.accounts.length) { toast('このファイルは復元できません'); e.target.value = ''; return; }
    if (!confirm('今のデータをすべて置き換えます。よろしいですか？')) { e.target.value = ''; return; }
    const old = db, oldError = loadError; db = data; loadError = false;
    if (!save()) { db = old; loadError = oldError; return; }
    ui.histAcc = 'all'; sheet.close(); render(); toast('復元しました');
  };
}

/* ---------- 操作 ---------- */
function commit(change) { const snapshot = JSON.stringify(db); change(); if (!save()) db = JSON.parse(snapshot); render(); }
const ACTIONS = {
  go: d => { ui.page = d.page; ui.day = null; render(); scrollTo(0, 0); },
  set: d => { ui[d.key] = d.val; if (d.key === 'task') ui.day = null; render(); },
  month: d => { ui.month = L.addMonths(ui.month, +d.step); render(); },
  day: d => { ui.day = ui.day === d.day ? null : d.day; render(); },
  settings: settingsForm, setup: setupForm, backup, rate: rateForm,
  newAccount: () => accountForm(), editAccount: d => accountForm(byId(db.accounts, d.id)),
  editTx: d => txForm(byId(db.txs, d.id)),
  newBudget: () => budgetForm(), editBudget: d => budgetForm(byId(db.budgets, d.id)),
  newTask: () => taskForm(), editTask: d => taskForm(byId(db.tasks, d.id)),
  toggleTask: d => commit(() => { const t = byId(db.tasks, d.id); t.done = !t.done; t.doneAt = t.done ? today() : null; }),
  editNote: d => noteForm(byId(db.notes, d.id)),
  editGoal: d => goalForm(byId(db.goals, d.id)),
  achieve: d => commit(() => { const g = byId(db.goals, d.id); g.achievedAt = g.achievedAt ? null : today(); }),
  editHabit: d => habitForm(byId(db.habits, d.id)),
  habitDay: d => commit(() => { const h = byId(db.habits, d.id); h.dates = h.dates.includes(d.day) ? h.dates.filter(x => x !== d.day) : [...h.dates, d.day]; })
};
document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (el) ACTIONS[el.dataset.act](el.dataset); });
document.addEventListener('input', e => { if (e.target.id === 'search') { ui.query = e.target.value; $('#noteList').innerHTML = noteList(); } });
$('#fab').onclick = () => ({ finance: () => txForm(), todo: () => taskForm(), notes: () => noteForm(), goals: () => (ui.goal === 'habit' ? habitForm() : goalForm()) })[ui.page]();
// 日付をまたいで開き直したときに表示を更新
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
render();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
