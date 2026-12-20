/* Lógica do registro de treinos 2027 (sem acesso à tela, para poder ser testada). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Treinos = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const PLAN_START = "2027-01-10"; // domingo
  const PLAN_END = "2027-12-20"; // segunda-feira
  const DEFAULT_GOAL = 5; // treinos por semana

  const TYPES = ["Peito, tríceps e ombro", "Costas e bíceps", "Perna completo", "Peito, ombro e bíceps", "HYROX", "Futebol", "Corrida", "Bicicleta", "Outro"];
  const CARDIO_KINDS = ["HYROX", "Futebol", "Corrida", "Bicicleta", "Outro"]; // também são tipos de check-in
  // Nomes antigos (versão anterior) que continuam sendo aceitos em backups e dados salvos
  const LEGACY_TYPES = { "Superiores A": "Peito, tríceps e ombro", "Superiores B": "Costas e bíceps", "Superiores C": "Peito, ombro e bíceps" };

  // Semana fixa do plano (0 = domingo ... 6 = sábado)
  const SCHEDULE = [
    { name: "Academia · Peito, tríceps e ombro", type: "Peito, tríceps e ombro", time: "11h às 12h", gym: true },
    { name: "Cardio · HYROX", type: "HYROX", time: "7h30 às 8h30 · Riven Fitness", gym: false },
    { name: "Academia · Costas e bíceps", type: "Costas e bíceps", time: "20h às 21h", gym: true },
    { name: "Cardio · HYROX ou futebol", type: "HYROX", time: "HYROX 7h30 às 8h30 ou futebol à noite", gym: false },
    { name: "Academia · Perna completo", type: "Perna completo", time: "12h às 13h", gym: true },
    { name: "Academia · Peito, ombro e bíceps", type: "Peito, ombro e bíceps", time: "12h às 13h", gym: true },
    { name: "Cardio · HYROX", type: "HYROX", time: "10h · Riven Fitness ou Bodytech", gym: false },
  ];

  const GYM_TYPES = [...new Set(SCHEDULE.filter((x) => x.gym).map((x) => x.type))]; // os 4 treinos de academia (nome editável)
  const SET_TYPES = ["n", "w", "f", "d"]; // normal, aquecimento, falha, drop
  const MEAL_STATUS = ["sim", "parcial", "nao", "livre"];
  const EX_GROUPS = ["Peito", "Costas", "Ombro", "Bíceps", "Tríceps", "Perna", "Core", "Outro"];

  const MIN_DATE = "2020-01-01", MAX_DATE = "2100-12-31";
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

  /* ---------- Validação de dados vindos de fora (localStorage, backup importado) ---------- */
  const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
  const num = (v, min, max) => {
    if (v === null || v === undefined || v === "") return null;
    const n = Number(v);
    return Number.isFinite(n) && n >= min && n <= max ? Math.round(n * 100) / 100 : null;
  };
  const slug = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "item";

  function normalizeExercises(list) {
    const out = [];
    for (const e of Array.isArray(list) ? list.slice(0, 40) : []) {
      if (!e || typeof e !== "object") continue;
      const name = str(e.name, 80).trim();
      if (!name) continue;
      out.push({
        id: str(e.id, 60) || "ex-" + slug(name),
        name,
        note: str(e.note, 300),
        sets: (Array.isArray(e.sets) ? e.sets.slice(0, 40) : []).filter((s) => s && typeof s === "object").map((s) => ({
          kg: num(s.kg, 0, 2000), reps: num(s.reps, 0, 999),
          type: SET_TYPES.includes(s.type) ? s.type : "n", done: s.done === true,
        })),
      });
    }
    return out;
  }
  function normalizeWorkout(w) {
    if (!w || typeof w !== "object" || !isValidDate(w.date)) return null;
    const started = Number(w.startedAt);
    const ended = w.endedAt === null || w.endedAt === undefined ? null : Number(w.endedAt);
    return {
      id: str(w.id, 40) || "w" + Math.abs(Math.round(utc(w.date) / 1000)),
      date: w.date, name: str(w.name, 60).trim() || "Treino", routine: GYM_TYPES.includes(w.routine) ? w.routine : "",
      startedAt: Number.isFinite(started) ? started : 0,
      endedAt: Number.isFinite(ended) ? ended : null,
      exercises: normalizeExercises(w.exercises),
    };
  }

  const MAX_ITEMS = 60;
  function normalizeDiet(d) {
    if (!d || typeof d !== "object" || !Array.isArray(d.meals)) return null;
    const meals = [];
    const used = new Set();
    for (const m of d.meals.slice(0, 20)) {
      if (!m || typeof m !== "object") continue;
      const title = str(m.title, 60).trim();
      if (!title) continue;
      const wanted = typeof m.key === "string" && /^[a-z0-9-]{1,60}$/.test(m.key) ? m.key : slug(title);
      let key = wanted, n = 2;
      while (used.has(key)) key = wanted + "-" + n++;
      used.add(key);
      const options = (Array.isArray(m.options) ? m.options.slice(0, 8) : []).map((o) => ({
        label: str(o && o.label, 30),
        items: (Array.isArray(o && o.items) ? o.items.slice(0, MAX_ITEMS) : []).map((it) => ({ text: str(it && it.text, 240), sep: !!(it && it.sep) })).filter((it) => it.text),
      })).filter((o) => o.items.length);
      meals.push({ key, title, time: /^\d{1,2}:\d{2}$/.test(m.time) ? m.time : null, options, notes: (Array.isArray(m.notes) ? m.notes.slice(0, 10) : []).map((t) => str(t, 240)).filter(Boolean) });
    }
    return {
      fileName: str(d.fileName, 120), importedAt: str(d.importedAt, 40),
      prescribedAt: isValidDate(d.prescribedAt) ? d.prescribedAt : null,
      validDays: num(d.validDays, 1, 365), freeMeals: num(d.freeMeals, 0, 14), meals,
      sections: (Array.isArray(d.sections) ? d.sections.slice(0, 10) : []).map((s) => ({
        title: str(s && s.title, 80), lines: (Array.isArray(s && s.lines) ? s.lines.slice(0, 400) : []).map((l) => str(l, 300)).filter(Boolean),
      })).filter((s) => s.title && s.lines.length),
    };
  }

  function normalizeMeals(raw) {
    const out = {};
    if (!raw || typeof raw !== "object") return out;
    for (const date of Object.keys(raw)) {
      if (!isValidDate(date) || !raw[date] || typeof raw[date] !== "object") continue;
      const day = {};
      for (const key of Object.keys(raw[date]).slice(0, 30)) {
        const e = raw[date][key];
        if (!e || typeof e !== "object") continue;
        const status = MEAL_STATUS.includes(e.status) ? e.status : null;
        const text = str(e.text, 500), option = str(e.option, 30) || null;
        const kcal = typeof e.kcal === "number" && Number.isFinite(e.kcal) && e.kcal >= 0 && e.kcal <= 20000 ? Math.round(e.kcal) : null;
        if (!status && !text && !option && kcal === null) continue;
        day[slug(key)] = { title: str(e.title, 60) || key, option, status, text, kcal };
      }
      if (Object.keys(day).length) out[date] = day;
    }
    return out;
  }

  const NAME_MAX = 40;
  // Nome já usado por outro treino da academia, por um tipo de cardio ou por qualquer tipo fixo?
  function nameTaken(names, key, name) {
    const low = name.toLowerCase();
    if (TYPES.some((t) => !GYM_TYPES.includes(t) && t.toLowerCase() === low)) return true;
    return GYM_TYPES.some((g) => g !== key && (names[g] || g).toLowerCase() === low);
  }
  function normalizeRoutineNames(raw) {
    const out = {};
    if (!raw || typeof raw !== "object") return out;
    for (const key of GYM_TYPES) {
      const v = typeof raw[key] === "string" ? raw[key].replace(/\s+/g, " ").trim().slice(0, NAME_MAX) : "";
      if (v && v !== key && !nameTaken(out, key, v)) out[key] = v;
    }
    return out;
  }
  function normalizeFoods(list) {
    const out = [], seen = new Set();
    for (const f of Array.isArray(list) ? list.slice(0, 300) : []) {
      const name = str(f && f.name, 60).replace(/\s+/g, " ").trim();
      const kcal100 = num(f && f.kcal100, 0, 1000);
      if (!name || kcal100 === null || seen.has(name.toLowerCase())) continue;
      seen.add(name.toLowerCase());
      out.push({ id: str(f.id, 40) || "f" + out.length, name, kcal100, unitG: num(f.unitG, 1, 5000) });
    }
    return out;
  }
  function normalizeCardio(list) {
    const out = [], seen = new Set();
    for (const c of Array.isArray(list) ? list.slice(0, 3000) : []) {
      if (!c || typeof c !== "object" || !isValidDate(c.date) || !CARDIO_KINDS.includes(c.kind)) continue;
      const id = str(c.id, 40) || "c" + out.length + c.date;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({ id, date: c.date, kind: c.kind, name: c.kind === "Outro" ? str(c.name, 40).trim() : "", minutes: num(c.minutes, 1, 1440), km: num(c.km, 0, 1000), note: str(c.note, 300) });
    }
    out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    return out;
  }

  /* ---------- Metas (sequência, contagem, valor) ---------- */
  const GOAL_KINDS = ["streak", "count", "value"], PERIODS = ["day", "week", "month", "year", "total"], AUTOS = ["treinos", "cardio", "series", "dieta"], GOAL_STATUS = ["active", "done", "archived"];
  function normalizeGoals(list) {
    const out = [], ids = new Set();
    for (const g of Array.isArray(list) ? list.slice(0, 100) : []) {
      if (!g || typeof g !== "object") continue;
      const name = str(g.name, 60).replace(/\s+/g, " ").trim();
      if (!name || !GOAL_KINDS.includes(g.kind) || !isValidDate(g.start)) continue;
      const target = num(g.target, 0, 10000000);
      if (g.kind !== "streak" && (target === null || (g.kind === "count" && target <= 0))) continue;
      let id = str(g.id, 40) || "g" + out.length;
      while (ids.has(id)) id += "x";
      ids.add(id);
      out.push({
        id, name, kind: g.kind, start: g.start, end: isValidDate(g.end) && g.end >= g.start ? g.end : null,
        target: target !== null && target > 0 ? target : g.kind === "value" ? target : null, unit: str(g.unit, 12).trim(),
        period: PERIODS.includes(g.period) ? g.period : "week", auto: g.kind === "count" && AUTOS.includes(g.auto) ? g.auto : null,
        direction: g.direction === "down" ? "down" : "up", startValue: g.kind === "value" ? num(g.startValue, 0, 1000000) : null,
        note: str(g.note, 200), status: GOAL_STATUS.includes(g.status) ? g.status : "active", createdAt: Number.isFinite(Number(g.createdAt)) ? Number(g.createdAt) : 0,
      });
    }
    return out;
  }
  function normalizeGoalLogs(raw, goals) {
    const out = {};
    if (!raw || typeof raw !== "object") return out;
    for (const g of goals) {
      const src = raw[g.id];
      if (!src || typeof src !== "object") continue;
      const dates = {};
      for (const d of Object.keys(src).slice(0, 4000)) {
        const v = num(src[d], 0, 1000000);
        if (isValidDate(d) && d >= MIN_DATE && d <= MAX_DATE && v !== null) dates[d] = v;
      }
      if (Object.keys(dates).length) out[g.id] = dates;
    }
    return out;
  }

  // Aceita dados de fora (backup importado, localStorage) e devolve algo seguro.
  function normalizeState(raw) {
    const out = { goal: DEFAULT_GOAL, days: {}, workouts: [], active: null, customExercises: [], restSec: 90, meals: {}, diet: null, routineNames: {}, cardio: [], kcalGoal: null, customFoods: [], goals: [], goalLogs: {} };
    if (!raw || typeof raw !== "object") return out;
    out.goal = raw.goal === undefined ? DEFAULT_GOAL : clampGoal(raw.goal);
    const days = raw.days && typeof raw.days === "object" ? raw.days : {};
    for (const k of Object.keys(days)) {
      if (!isValidDate(k) || k < MIN_DATE || k > MAX_DATE) continue;
      const v = days[k];
      if (!v || typeof v !== "object") continue;
      const type = LEGACY_TYPES[v.type] || v.type;
      const t = TYPES.includes(type) ? type : "Outro";
      out.days[k] = { type: t, label: t === "Outro" ? str(v.label, 40).trim() : "", note: typeof v.note === "string" ? v.note.slice(0, 500) : "" };
    }
    const seen = new Set();
    for (const w of Array.isArray(raw.workouts) ? raw.workouts.slice(0, 5000) : []) {
      const nw = normalizeWorkout(w);
      if (!nw || nw.endedAt === null || seen.has(nw.id)) continue;
      seen.add(nw.id); out.workouts.push(nw);
    }
    out.workouts.sort((a, b) => (a.date === b.date ? a.startedAt - b.startedAt : a.date < b.date ? -1 : 1));
    const act = normalizeWorkout(raw.active);
    if (act && act.endedAt === null) out.active = act;
    const customSeen = new Set();
    for (const e of Array.isArray(raw.customExercises) ? raw.customExercises.slice(0, 200) : []) {
      const name = str(e && e.name, 80).trim();
      if (!name || customSeen.has(name.toLowerCase())) continue;
      customSeen.add(name.toLowerCase());
      out.customExercises.push({ id: str(e.id, 60) || "ex-c-" + slug(name), name, group: EX_GROUPS.includes(e.group) ? e.group : "Outro" });
    }
    out.restSec = raw.restSec === undefined ? 90 : Math.min(600, Math.max(15, Math.round(Number(raw.restSec)) || 90));
    out.meals = normalizeMeals(raw.meals);
    out.diet = normalizeDiet(raw.diet);
    out.routineNames = normalizeRoutineNames(raw.routineNames);
    out.cardio = normalizeCardio(raw.cardio);
    out.customFoods = normalizeFoods(raw.customFoods);
    out.kcalGoal = num(raw.kcalGoal, 500, 8000);
    out.goals = normalizeGoals(raw.goals);
    out.goalLogs = normalizeGoalLogs(raw.goalLogs, out.goals);
    return out;
  }

  /* ---------- Estatísticas do plano (check diário) ---------- */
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
      const e = state.days[k];
      const t = e.type === "Outro" && e.label ? e.label : e.type;
      byType[t] = (byType[t] || 0) + 1;
    }

    return { goal, total, targetTotal, started, ended, asOf, elapsed, remainingDays, done, targetToDate, diff, avg, projection,
      needPerWeek, weeks, hitWeeks, completedWeeks, streak, bestStreak: best, months, byType,
      daysToStart: started ? 0 : diffDays(today, PLAN_START) };
  }

  // A semana (dom–sáb) mostrada na tela "Hoje". Fora do plano, mostra a primeira/última semana.
  function weekFor(state, today) {
    const start = addDays(today, -dow(today));
    const days = [];
    let count = 0;
    for (let i = 0; i < 7; i++) {
      const date = addDays(start, i);
      const done = !!state.days[date] && date <= today;
      if (done) count++;
      days.push({ date, inPlan: inPlan(date), future: date > today, done, today: date === today });
    }
    return { start, days, count };
  }

  /* ---------- Treinos (registro de séries) ---------- */
  const isWork = (s) => s.done && s.type !== "w"; // aquecimento não entra nas contas
  const setVolume = (s) => (isWork(s) && s.kg > 0 && s.reps > 0 ? s.kg * s.reps : 0);
  function workoutStats(w) {
    let volume = 0, sets = 0, exercises = 0;
    for (const e of w.exercises) {
      let any = false;
      for (const s of e.sets) { if (isWork(s)) { sets++; any = true; } volume += setVolume(s); }
      if (any) exercises++;
    }
    const durationSec = w.endedAt && w.startedAt ? Math.max(0, Math.round((w.endedAt - w.startedAt) / 1000)) : 0;
    return { volume: Math.round(volume), sets, exercises, durationSec };
  }
  const byRecency = (a, b) => (a.date === b.date ? (b.endedAt || 0) - (a.endedAt || 0) : a.date < b.date ? 1 : -1);

  // Séries concluídas do mesmo exercício no treino anterior (para mostrar "Anterior" e sugerir valores)
  function previousSets(state, exId, exceptId) {
    for (const w of state.workouts.slice().sort(byRecency)) {
      if (w.id === exceptId) continue;
      const ex = w.exercises.find((e) => e.id === exId);
      if (ex) { const sets = ex.sets.filter((s) => s.done); if (sets.length) return sets; }
    }
    return [];
  }
  function exerciseHistory(state, exId) {
    const out = [];
    for (const w of state.workouts.slice().sort(byRecency)) {
      const ex = w.exercises.find((e) => e.id === exId);
      if (!ex) continue;
      const sets = ex.sets.filter((s) => s.done);
      if (!sets.length) continue;
      const work = sets.filter((s) => s.type !== "w");
      out.push({ date: w.date, workout: w.name, sets, maxKg: work.reduce((m, s) => Math.max(m, s.kg || 0), 0), volume: Math.round(work.reduce((v, s) => v + setVolume(s), 0)) });
    }
    return out;
  }
  const lastWorkoutNamed = (state, name) => state.workouts.slice().sort(byRecency).find((w) => w.name === name) || null;

  // Nome que aparece na tela para um dos 4 treinos da academia (ou o próprio texto, para os outros tipos)
  const label = (state, type) => (state.routineNames && state.routineNames[type]) || type;
  // Último treino daquele treino da academia, mesmo que o nome tenha sido trocado depois
  function lastWorkoutFor(state, key) {
    const lbl = label(state, key);
    return state.workouts.slice().sort(byRecency).find((w) => w.routine === key || w.name === lbl || w.name === key) || null;
  }
  // Renomeia um treino da academia. Devolve { ok, error }.
  function renameRoutine(state, key, rawName) {
    if (!GYM_TYPES.includes(key)) return { ok: false, error: "Treino desconhecido" };
    const name = String(rawName || "").replace(/\s+/g, " ").trim().slice(0, NAME_MAX);
    const names = state.routineNames || (state.routineNames = {});
    const old = label(state, key);
    if (!name || name === key) delete names[key];
    else {
      if (nameTaken(names, key, name)) return { ok: false, error: "Já existe um treino ou tipo com esse nome" };
      names[key] = name;
    }
    const now = label(state, key);
    // o histórico e o treino em andamento acompanham o novo nome
    for (const w of state.workouts.concat(state.active ? [state.active] : [])) if ((w.routine === key || w.name === old) && w.name === old) { w.name = now; w.routine = key; }
    return { ok: true, name: now };
  }
  // Nome de uma atividade: "Outro" com nome escrito mostra o nome escrito
  const activityName = (state, type, custom) => (type === "Outro" && custom ? custom : label(state, type));
  function cardioTotals(state) {
    let minutes = 0, km = 0;
    for (const c of state.cardio) { minutes += c.minutes || 0; km += c.km || 0; }
    return { count: state.cardio.length, minutes, km: Math.round(km * 10) / 10 };
  }

  // Fecha o treino em andamento: descarta séries não concluídas, calcula recordes e devolve o treino pronto
  function finishWorkout(state, active, nowMs) {
    const exercises = active.exercises
      .map((e) => ({ ...e, sets: e.sets.filter((s) => s.done).map((s) => ({ ...s })) }))
      .filter((e) => e.sets.length);
    const workout = { ...active, exercises, endedAt: nowMs };
    const prs = [];
    for (const e of exercises) {
      const now = e.sets.filter((s) => s.type !== "w").reduce((m, s) => Math.max(m, s.kg || 0), 0);
      const hist = exerciseHistory(state, e.id).reduce((m, h) => Math.max(m, h.maxKg), 0);
      if (hist > 0 && now > hist) prs.push({ name: e.name, kg: now, before: hist });
    }
    return { workout, prs, stats: workoutStats(workout) };
  }

  function workoutTotals(state) {
    let volume = 0, sets = 0, duration = 0;
    for (const w of state.workouts) { const s = workoutStats(w); volume += s.volume; sets += s.sets; duration += s.durationSec; }
    return { count: state.workouts.length, volume, sets, avgDurationSec: state.workouts.length ? Math.round(duration / state.workouts.length) : 0 };
  }

  /* ---------- Dieta ---------- */
  const DEFAULT_MEALS = ["Café da manhã", "Almoço", "Lanche da tarde", "Jantar"];
  // Refeições do dia: as do plano atual + as que já têm registro naquela data (de um plano antigo)
  function mealSlots(state, date) {
    const slots = [];
    const seen = new Set();
    const base = state.diet && state.diet.meals.length ? state.diet.meals : DEFAULT_MEALS.map((t) => ({ key: slug(t), title: t, time: null, options: [], notes: [] }));
    for (const m of base) { slots.push({ key: m.key, title: m.title, time: m.time, meal: m.options.length || m.notes.length ? m : null }); seen.add(m.key); }
    const logged = (state.meals && state.meals[date]) || {};
    for (const key of Object.keys(logged)) if (!seen.has(key)) slots.push({ key, title: logged[key].title, time: null, meal: null, old: true });
    return slots;
  }
  function mealsSummary(state, date) {
    const slots = mealSlots(state, date).filter((s) => !s.old);
    const log = (state.meals && state.meals[date]) || {};
    let logged = 0, followed = 0;
    for (const s of slots) {
      const e = log[s.key];
      if (e && (e.status || e.text)) logged++;
      if (e && (e.status === "sim" || e.status === "livre")) followed++;
    }
    return { total: slots.length, logged, followed };
  }
  function freeMealsInWeek(state, date) {
    const start = addDays(date, -dow(date));
    let n = 0;
    for (let i = 0; i < 7; i++) {
      const day = state.meals && state.meals[addDays(start, i)];
      if (day) for (const k of Object.keys(day)) if (day[k].status === "livre") n++;
    }
    return n;
  }
  // % das refeições registradas que seguiram o plano nos últimos N dias (parcial vale meio)
  function dietAdherence(state, today, days) {
    let score = 0, total = 0, daysLogged = 0;
    for (let i = 0; i < days; i++) {
      const day = state.meals && state.meals[addDays(today, -i)];
      if (!day) continue;
      let any = false;
      for (const k of Object.keys(day)) {
        const s = day[k].status;
        if (!s) continue;
        any = true; total++;
        if (s === "sim" || s === "livre") score += 1; else if (s === "parcial") score += 0.5;
      }
      if (any) daysLogged++;
    }
    return { pct: total ? Math.round((score / total) * 100) : null, daysLogged, total };
  }
  function dietExpiry(diet) {
    if (!diet || !diet.prescribedAt || !diet.validDays) return null;
    return addDays(diet.prescribedAt, diet.validDays);
  }

  return { MIN_DATE, GOAL_KINDS, PERIODS, AUTOS, PLAN_START, PLAN_END, DEFAULT_GOAL, TYPES, CARDIO_KINDS, GYM_TYPES, NAME_MAX, SCHEDULE, SET_TYPES, MEAL_STATUS, EX_GROUPS, DEFAULT_MEALS,
    parse, fmt, isValidDate, diffDays, addDays, dow, planned, inPlan, clampGoal, slug,
    normalizeState, normalizeDiet, normalizeWorkout, stats, weekFor,
    setVolume, workoutStats, previousSets, exerciseHistory, lastWorkoutNamed, lastWorkoutFor, label, renameRoutine, cardioTotals, activityName, finishWorkout, workoutTotals,
    mealSlots, mealsSummary, freeMealsInWeek, dietAdherence, dietExpiry };
});
