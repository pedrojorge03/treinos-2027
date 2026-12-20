/* Lógica do registro de treinos 2027 (sem acesso à tela, para poder ser testada). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Treinos = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const PLAN_START = "2027-01-10"; // domingo
  const PLAN_END = "2027-12-20"; // segunda-feira
  const DEFAULT_GOAL = 5; // treinos por semana

  const TYPES = ["Peito, tríceps e ombro", "Costas e bíceps", "Perna completo", "Peito, ombro e bíceps", "HYROX", "Futebol", "Outro"];
  // Nomes antigos (versão anterior) que continuam sendo aceitos em backups e dados salvos
  const LEGACY_TYPES = { "Superiores A": "Peito, tríceps e ombro", "Superiores B": "Costas e bíceps", "Superiores C": "Peito, ombro e bíceps" };

  // Semana fixa do plano (0 = domingo ... 6 = sábado)
  const SCHEDULE = [
    { name: "Academia · Peito, tríceps e ombro", type: "Peito, tríceps e ombro", time: "11h às 12h" },
    { name: "Cardio · HYROX", type: "HYROX", time: "7h30 às 8h30 · Riven Fitness" },
    { name: "Academia · Costas e bíceps", type: "Costas e bíceps", time: "20h às 21h" },
    { name: "Cardio · HYROX ou futebol", type: "HYROX", time: "HYROX 7h30 às 8h30 ou futebol à noite" },
    { name: "Academia · Perna completo", type: "Perna completo", time: "12h às 13h" },
    { name: "Academia · Peito, ombro e bíceps", type: "Peito, ombro e bíceps", time: "12h às 13h" },
    { name: "Cardio · HYROX", type: "HYROX", time: "10h · Riven Fitness ou Bodytech" },
  ];

  const pad = (n) => String(n).padStart(2, "0");
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

  function parse(s) {
    const [y, m, d] = s.split("-").map(Number);
    return new Date(y, m - 1, d);
  }
  function fmt(d) {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
  function isValidDate(s) {
    if (typeof s !== "string" || !DATE_RE.test(s)) return false;
    return fmt(parse(s)) === s;
  }
  const utc = (s) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d); };
  const diffDays = (a, b) => Math.round((utc(b) - utc(a)) / 86400000);
  function addDays(s, n) {
    const d = parse(s);
    d.setDate(d.getDate() + n);
    return fmt(d);
  }
  const dow = (s) => parse(s).getDay();
  const minStr = (a, b) => (a < b ? a : b);
  const maxStr = (a, b) => (a > b ? a : b);
  const planned = (s) => SCHEDULE[dow(s)];
  const inPlan = (s) => s >= PLAN_START && s <= PLAN_END;
  const clampGoal = (g) => {
    const n = Math.round(Number(g));
    return Number.isFinite(n) ? Math.min(7, Math.max(1, n)) : DEFAULT_GOAL;
  };

  // Aceita dados de fora (backup importado, localStorage) e devolve algo seguro.
  function normalizeState(raw) {
    const out = { goal: DEFAULT_GOAL, days: {} };
    if (!raw || typeof raw !== "object") return out;
    out.goal = raw.goal === undefined ? DEFAULT_GOAL : clampGoal(raw.goal);
    const days = raw.days && typeof raw.days === "object" ? raw.days : {};
    for (const k of Object.keys(days)) {
      if (!isValidDate(k) || !inPlan(k)) continue;
      const v = days[k];
      if (!v || typeof v !== "object") continue;
      out.days[k] = {
        type: TYPES.includes(LEGACY_TYPES[v.type] || v.type) ? (LEGACY_TYPES[v.type] || v.type) : "Outro",
        note: typeof v.note === "string" ? v.note.slice(0, 500) : "",
      };
    }
    return out;
  }

  function stats(state, today) {
    const goal = clampGoal(state.goal);
    const total = diffDays(PLAN_START, PLAN_END) + 1;
    const started = today >= PLAN_START;
    const ended = today > PLAN_END;
    const asOf = !started ? addDays(PLAN_START, -1) : ended ? PLAN_END : today;
    const elapsed = started ? diffDays(PLAN_START, asOf) + 1 : 0;
    const remainingDays = total - elapsed;
    const targetTotal = Math.round((goal * total) / 7);

    const doneDates = Object.keys(state.days).filter((k) => inPlan(k) && k <= asOf).sort();
    const done = doneDates.length;
    const targetToDate = (goal * elapsed) / 7;
    const diff = done - Math.round(targetToDate);
    const avg = elapsed > 0 ? done / (elapsed / 7) : 0;
    const projection = elapsed >= 7 ? Math.round((done / elapsed) * total) : null;
    const needPerWeek = remainingDays > 0 ? Math.max(0, (targetTotal - done) / (remainingDays / 7)) : 0;

    // Semanas (domingo a sábado) do plano
    const weeks = [];
    for (let i = 0, start = PLAN_START; start <= PLAN_END; i++, start = addDays(start, 7)) {
      const end = minStr(addDays(start, 6), PLAN_END);
      const days = diffDays(start, end) + 1;
      const target = (goal * days) / 7;
      const need = Math.max(1, Math.round(target));
      let count = 0;
      for (let d = start; d <= end; d = addDays(d, 1)) if (state.days[d] && d <= asOf) count++;
      weeks.push({ i, start, end, days, target, need, count, hit: count >= need, started: start <= asOf, complete: end < today });
    }
    const played = weeks.filter((w) => w.started);
    const hitWeeks = played.filter((w) => w.hit).length;
    const completedWeeks = played.filter((w) => w.complete).length;
    let streak = 0;
    for (let k = played.length - 1; k >= 0; k--) {
      const w = played[k];
      if (!w.complete && !w.hit) continue; // semana em andamento ainda pode bater a meta
      if (w.hit) streak++; else break;
    }
    let best = 0, run = 0;
    for (const w of played) {
      if (w.hit) { run++; best = Math.max(best, run); }
      else if (w.complete) run = 0;
    }

    // Meses
    const months = [];
    for (let m = 0; m < 12; m++) {
      const first = `2027-${pad(m + 1)}-01`;
      const last = fmt(new Date(2027, m + 1, 0));
      const start = maxStr(first, PLAN_START), end = minStr(last, PLAN_END);
      if (start > end) { months.push(null); continue; }
      const days = diffDays(start, end) + 1;
      let count = 0;
      for (const k of doneDates) if (k >= start && k <= end) count++;
      months.push({ m, start, end, days, target: (goal * days) / 7, count });
    }

    const byType = {};
    for (const k of doneDates) {
      const t = state.days[k].type;
      byType[t] = (byType[t] || 0) + 1;
    }

    return { goal, total, targetTotal, started, ended, asOf, elapsed, remainingDays, done, targetToDate, diff, avg, projection,
      needPerWeek, weeks, hitWeeks, completedWeeks, streak, bestStreak: best, months, byType,
      daysToStart: started ? 0 : diffDays(today, PLAN_START) };
  }

  // A semana (dom–sáb) mostrada na tela "Hoje". Fora do plano, mostra a primeira/última semana.
  function weekFor(state, today) {
    const anchor = today < PLAN_START ? PLAN_START : today > PLAN_END ? PLAN_END : today;
    const start = addDays(anchor, -dow(anchor));
    const days = [];
    let count = 0;
    for (let i = 0; i < 7; i++) {
      const date = addDays(start, i);
      const ok = inPlan(date);
      const done = ok && !!state.days[date] && date <= today;
      if (done) count++;
      days.push({ date, inPlan: ok, future: date > today, done, today: date === today });
    }
    return { start, days, count };
  }

  return { PLAN_START, PLAN_END, DEFAULT_GOAL, TYPES, SCHEDULE, parse, fmt, isValidDate, diffDays, addDays, dow, planned, inPlan,
    clampGoal, normalizeState, stats, weekFor };
});
