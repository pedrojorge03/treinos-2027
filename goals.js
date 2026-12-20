/* Metas pessoais: sequência (dias sem...), contagem por período e valor com alvo. Contas puras, sem tela. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./logic.js"));
  else root.Goals = factory(root.Treinos);
})(typeof self !== "undefined" ? self : this, function (T) {
  "use strict";

  const maxStr = (a, b) => (a > b ? a : b);
  const minStr = (a, b) => (a < b ? a : b);
  const round2 = (n) => Math.round(n * 100) / 100;
  const logsOf = (state, g) => (state.goalLogs && state.goalLogs[g.id]) || {};

  const PERIOD_NAME = { day: "dia", week: "semana", month: "mês", year: "ano", total: "total" };
  const AUTO_NAME = { treinos: "Dias treinados (check-ins)", cardio: "Sessões de cardio", series: "Treinos com séries registradas", dieta: "Refeições seguidas (Segui ou Livre)" };

  function periodRange(period, date, g) {
    if (period === "day") return { start: date, end: date };
    if (period === "week") { const s = T.addDays(date, -T.dow(date)); return { start: s, end: T.addDays(s, 6) }; }
    if (period === "month") {
      const d = T.parse(date);
      return { start: T.fmt(new Date(d.getFullYear(), d.getMonth(), 1)), end: T.fmt(new Date(d.getFullYear(), d.getMonth() + 1, 0)) };
    }
    if (period === "year") return { start: date.slice(0, 4) + "-01-01", end: date.slice(0, 4) + "-12-31" };
    return { start: g.start, end: g.end || "2100-12-31" };
  }

  // quanto foi feito entre duas datas (manual: soma dos registros; automática: conta nos outros dados)
  function sumRange(state, g, start, end) {
    start = maxStr(start, g.start);
    if (start > end) return 0;
    if (g.auto === "treinos") return Object.keys(state.days).filter((k) => k >= start && k <= end).length;
    if (g.auto === "cardio") return state.cardio.filter((c) => c.date >= start && c.date <= end).length;
    if (g.auto === "series") return state.workouts.filter((w) => w.date >= start && w.date <= end).length;
    if (g.auto === "dieta") {
      let n = 0;
      for (const d of Object.keys(state.meals || {})) if (d >= start && d <= end) for (const k of Object.keys(state.meals[d])) if (["sim", "livre"].includes(state.meals[d][k].status)) n++;
      return n;
    }
    const L = logsOf(state, g);
    let t = 0;
    for (const d of Object.keys(L)) if (d >= start && d <= end) t += L[d];
    return round2(t);
  }

  function streakView(state, g, today) {
    const L = logsOf(state, g);
    const fails = Object.keys(L).filter((d) => L[d] > 0 && d >= g.start && d <= today).sort();
    let seg = g.start, best = 0;
    for (const f of fails) { best = Math.max(best, Math.max(0, T.diffDays(seg, f))); seg = T.addDays(f, 1); }
    const started = today >= g.start;
    const days = started && today >= seg ? T.diffDays(seg, today) + 1 : 0;
    best = Math.max(best, days);
    const lastFail = fails.length ? fails[fails.length - 1] : null;
    return { kind: "streak", started, days, best, lastFail, fails: fails.length, target: g.target, pct: g.target ? Math.min(1, days / g.target) : 0,
      done: !!(g.target && days >= g.target), daysLeft: g.target ? Math.max(0, g.target - days) : null, failedToday: lastFail === today };
  }

  function countView(state, g, today) {
    const cur = periodRange(g.period, today, g);
    const value = sumRange(state, g, cur.start, cur.end);
    const out = { kind: "count", period: g.period, range: cur, value, target: g.target, pct: g.target ? Math.min(1, value / g.target) : 0, periodHit: value >= g.target,
      started: today >= g.start, daysLeft: g.end ? T.diffDays(today, g.end) : null, hits: 0, played: 0, streak: 0 };
    if (g.period === "total") {
      out.done = value >= g.target;
      if (g.end && !out.done && out.daysLeft > 0) out.perDay = round2((g.target - value) / out.daysLeft);
      return out;
    }
    // períodos já encerrados desde o início (o primeiro só conta se começou inteiro depois do início)
    const results = [];
    let p = periodRange(g.period, g.start, g);
    if (p.start < g.start) p = periodRange(g.period, T.addDays(p.end, 1), g);
    for (let i = 0; i < 1500 && p.end < cur.start; i++) {
      results.push(sumRange(state, g, p.start, p.end) >= g.target);
      p = periodRange(g.period, T.addDays(p.end, 1), g);
    }
    out.played = results.length; out.hits = results.filter(Boolean).length;
    for (let i = results.length - 1; i >= 0 && results[i]; i--) out.streak++;
    out.done = false;
    return out;
  }

  function valueView(state, g, today) {
    const L = logsOf(state, g);
    const dates = Object.keys(L).filter((d) => d >= g.start && d <= today).sort();
    const points = dates.map((d) => ({ date: d, value: L[d] }));
    const current = points.length ? points[points.length - 1].value : null;
    const first = g.startValue !== null && g.startValue !== undefined ? g.startValue : points.length ? points[0].value : null;
    let pct = 0, done = false;
    if (current !== null && g.target !== null) {
      done = g.direction === "down" ? current <= g.target : current >= g.target;
      pct = done ? 1 : first === null || first === g.target ? 0 : Math.max(0, Math.min(1, (current - first) / (g.target - first)));
    }
    return { kind: "value", started: today >= g.start, points, current, first, target: g.target, direction: g.direction, pct, done,
      delta: current !== null && first !== null ? round2(current - first) : null, remaining: current !== null ? round2(Math.abs(g.target - current)) : null, daysLeft: g.end ? T.diffDays(today, g.end) : null };
  }

  function view(state, g, today) {
    const v = g.kind === "streak" ? streakView(state, g, today) : g.kind === "count" ? countView(state, g, today) : valueView(state, g, today);
    v.expired = !!(g.end && today > g.end && !v.done);
    return v;
  }

  // registros
  function addLog(state, id, date, value, mode) {
    if (!state.goalLogs) state.goalLogs = {};
    const L = state.goalLogs[id] || (state.goalLogs[id] = {});
    L[date] = mode === "add" ? round2((L[date] || 0) + value) : round2(value);
  }
  function removeLog(state, id, date) {
    const L = state.goalLogs && state.goalLogs[id];
    if (!L) return;
    delete L[date];
    if (!Object.keys(L).length) delete state.goalLogs[id];
  }
  function deleteGoal(state, id) {
    state.goals = state.goals.filter((g) => g.id !== id);
    if (state.goalLogs) delete state.goalLogs[id];
  }

  const TEMPLATES = [
    { label: "100 dias sem beber", goal: { name: "100 dias sem beber", kind: "streak", target: 100 } },
    { label: "100 dias sem redes sociais", goal: { name: "100 dias sem redes sociais", kind: "streak", target: 100 } },
    { label: "Treinar 5x por semana", goal: { name: "Treinar 5x por semana", kind: "count", target: 5, period: "week", auto: "treinos", unit: "treinos" } },
    { label: "Beber 2 L de água por dia", goal: { name: "Beber 2 L de água por dia", kind: "count", target: 2, period: "day", unit: "L" } },
    { label: "Ler 20 livros no ano", goal: { name: "Ler 20 livros no ano", kind: "count", target: 20, period: "year", unit: "livros" } },
    { label: "Seguir a dieta: 25 refeições por semana", goal: { name: "Seguir a dieta", kind: "count", target: 25, period: "week", auto: "dieta", unit: "refeições" } },
    { label: "Chegar a 75 kg", goal: { name: "Chegar a 75 kg", kind: "value", target: 75, unit: "kg", direction: "down" } },
  ];

  return { view, addLog, removeLog, deleteGoal, periodRange, sumRange, TEMPLATES, PERIOD_NAME, AUTO_NAME };
});
