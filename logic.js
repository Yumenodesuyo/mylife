/* 計算ロジック（画面に依存しない） */
(function (root) {
  'use strict';
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
  const addMonths = (ym, n) => { const [y, m] = ym.split('-').map(Number); return ymd(new Date(y, m - 1 + n, 1)).slice(0, 7); };
  const weekStart = s => addDays(s, -((parseYmd(s).getDay() + 6) % 7)); // 月曜始まり

  // 金額は最小単位の整数で保持（AUD=セント, JPY=円）
  const factor = c => (c === 'AUD' ? 100 : 1);
  function parseAmount(text, cur) {
    const s = String(text).normalize('NFKC').replace(/[,\s$¥円]/g, '');
    if (!/^-?(\d+(\.\d*)?|\.\d+)$/.test(s)) return null;
    const v = Math.round(Number(s) * factor(cur));
    return Number.isSafeInteger(v) ? v : null;
  }
  function format(minor, cur) {
    const abs = Math.abs(minor) / factor(cur);
    const dec = cur === 'AUD' ? (minor % 100 === 0 ? 0 : 2) : 0;
    return (minor < 0 ? '−' : '') + (cur === 'AUD' ? '$' : '¥') +
      abs.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  }
  // rate: 1 AUD = rate JPY
  const toJPY = (minor, cur, rate) => cur === 'JPY' ? minor : Math.round(minor * rate / 100);

  function balance(account, txs) {
    return txs.reduce((b, t) => {
      if (t.type === 'transfer') {
        if (t.accountId === account.id) b -= t.amount;
        if (t.toAccountId === account.id) b += t.toAmount;
      } else if (t.accountId === account.id) b += t.type === 'income' ? t.amount : -t.amount;
      return b;
    }, account.opening);
  }
  function totalsByCurrency(accounts, txs) {
    const r = { AUD: 0, JPY: 0 };
    accounts.forEach(a => { r[a.currency] += balance(a, txs); });
    return r;
  }
  const currencyOf = (t, accounts) => (accounts.find(a => a.id === t.accountId) || {}).currency;

  // 振替は収入・支出に含めない。通貨ごとに別々に集計する
  function monthSummary(accounts, txs, ym) {
    const r = { AUD: { income: 0, expense: 0, cats: {} }, JPY: { income: 0, expense: 0, cats: {} } };
    txs.forEach(t => {
      if (t.type === 'transfer' || !t.date.startsWith(ym)) return;
      const c = currencyOf(t, accounts);
      if (!c) return;
      r[c][t.type] += t.amount;
      if (t.type === 'expense') r[c].cats[t.category] = (r[c].cats[t.category] || 0) + t.amount;
    });
    return r;
  }
  // view: 'AUD' | 'JPY' | 'ALL'（円換算合計）
  function viewSummary(summary, view, rate) {
    if (view !== 'ALL') return summary[view];
    const r = { income: 0, expense: 0, cats: {} };
    ['AUD', 'JPY'].forEach(c => {
      r.income += toJPY(summary[c].income, c, rate);
      r.expense += toJPY(summary[c].expense, c, rate);
      Object.entries(summary[c].cats).forEach(([k, v]) => { r.cats[k] = (r.cats[k] || 0) + toJPY(v, c, rate); });
    });
    return r;
  }
  function taskBucket(t, today) {
    if (t.done) return 'done';
    if (t.term === 'long') return t.due && t.due <= today ? 'today' : 'long';
    if (t.due) {
      if (t.due <= today) return 'today';
      return t.due <= addDays(weekStart(today), 6) ? 'week' : 'long';
    }
    return t.term || 'today';
  }
  function goalPercent(g) {
    if (g.mode === 'number') return g.target > 0 ? Math.max(0, Math.min(100, Math.floor(g.current / g.target * 100))) : 0;
    return g.percent || 0;
  }
  // 今日が未チェックでも、昨日まで続いていれば連続記録は維持
  function streak(dates, today) {
    const set = new Set(dates);
    let d = set.has(today) ? today : addDays(today, -1), n = 0;
    while (set.has(d)) { n++; d = addDays(d, -1); }
    return n;
  }
  const api = { ymd, parseYmd, addDays, addMonths, weekStart, factor, parseAmount, format, toJPY, balance, totalsByCurrency, currencyOf, monthSummary, viewSummary, taskBucket, goalPercent, streak };
  if (typeof module !== 'undefined') module.exports = api; else root.L = api;
})(this);
