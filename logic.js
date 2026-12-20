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

  const GYM_TYPES = [...new Set(SCHEDULE.filter((x) => x.gym).map((x) => x.type))]; // os 4 treinos de academia que já vêm prontos (nome editável)
  const REST = "Descanso";
  const DEFAULT_PLAN = { name: "Treinos 2027", start: PLAN_START, end: PLAN_END };
  const DEFAULT_SCHEDULE = SCHEDULE.map((x) => ({ type: x.type, time: x.time, desc: x.name.includes("ou futebol") ? "HYROX ou futebol" : "" }));
  const PREF_DEFAULTS = { vibrate: true, wakeLock: true, autoRest: true, showCalories: true, showHolidays: true, holidaysDF: true, backupDays: 30 };
  const HIDE_KEYS = ["hoje.semana", "hoje.dieta", "hoje.metas", "hoje.ano", "stats.total", "stats.treinos", "stats.semanas", "stats.meses", "stats.tipos", "stats.plano", "agenda.metas", "agenda.eventos"];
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
  let CUR = null; // o app informa o estado atual com use(); nos testes o estado é passado explicitamente
  const use = (st) => { CUR = st; };
  const cur = (st) => st || CUR || { plan: DEFAULT_PLAN, schedule: DEFAULT_SCHEDULE, customRoutines: [], routineNames: {} };
  const planOf = (st) => cur(st).plan || DEFAULT_PLAN;
  const gymTypes = (st) => GYM_TYPES.filter((k) => !(cur(st).removedRoutines || []).includes(k)).concat((cur(st).customRoutines || []).map((r) => r.key));
  const cardioKinds = (st) => CARDIO_KINDS.filter((k) => !(cur(st).removedCardios || []).includes(k));
  const allTypes = (st) => gymTypes(st).concat(CARDIO_KINDS);
  const isType = (t, st) => allTypes(st).includes(t);
  const inPlan = (s, st) => { const p = planOf(st); return s >= p.start && s <= p.end; };
  // O que estava planejado para o dia: o plano daquela data (se você programou) ou a rotina da semana
  function planned(s, st) {
    const state = cur(st), ov = state.plans && state.plans[s];
    const d = ov ? { type: ov.type, time: "", desc: ov.label || "" } : (state.schedule || DEFAULT_SCHEDULE)[dow(s)] || DEFAULT_SCHEDULE[dow(s)];
    const gym = gymTypes(state).includes(d.type), rest = d.type === REST;
    return { type: d.type, gym, rest, custom: !!ov, time: d.time || "", desc: d.desc || "",
      name: rest ? "Descanso" : gym ? "Academia · " + label(state, d.type) : d.type === "Outro" ? (d.desc || "Atividade") : "Cardio · " + (d.desc || label(state, d.type)) };
  }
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
  function normalizeWorkout(w, gym) {
    gym = gym || GYM_TYPES;
    if (!w || typeof w !== "object" || !isValidDate(w.date)) return null;
    const started = Number(w.startedAt);
    const ended = w.endedAt === null || w.endedAt === undefined ? null : Number(w.endedAt);
    return {
      id: str(w.id, 40) || "w" + Math.abs(Math.round(utc(w.date) / 1000)),
      date: w.date, name: str(w.name, 60).trim() || "Treino", routine: gym.includes(w.routine) ? w.routine : "",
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
  // Nome já usado por outro treino da academia (embutido ou próprio) ou por um tipo de cardio?
  function nameTaken(names, key, name, customs, removed, removedCardios) {
    const low = name.toLowerCase();
    if (CARDIO_KINDS.some((k) => !(removedCardios || []).includes(k) && k !== key && k.toLowerCase() === low)) return true;
    if (GYM_TYPES.some((g) => g !== key && !(removed || []).includes(g) && ((names && names[g]) || g).toLowerCase() === low)) return true;
    return (customs || []).some((r) => r.key !== key && r.name.toLowerCase() === low);
  }
  function normalizeRoutineNames(raw, customs, removed, removedCardios) {
    const out = {};
    if (!raw || typeof raw !== "object") return out;
    for (const key of GYM_TYPES.concat(CARDIO_KINDS)) {
      if ((removed || []).includes(key)) continue;
      const v = typeof raw[key] === "string" ? raw[key].replace(/\s+/g, " ").trim().slice(0, NAME_MAX) : "";
      if (v && v !== key && !nameTaken(out, key, v, customs, removed, removedCardios)) out[key] = v;
    }
    return out;
  }
  function normalizeExerciseEdits(raw) {
    const out = {};
    if (!raw || typeof raw !== "object") return out;
    for (const id of Object.keys(raw).slice(0, 300)) {
      const v = raw[id], name = str(v && v.name, 80).replace(/\s+/g, " ").trim();
      if (id.length <= 80 && name && v && EX_GROUPS.includes(v.group)) out[id] = { name, group: v.group };
    }
    return out;
  }
  function normalizeRoutines(list, removed, removedCardios) {
    const out = [], seen = new Set();
    for (const r of Array.isArray(list) ? list.slice(0, 30) : []) {
      const key = str(r && r.key, 24), name = str(r && r.name, NAME_MAX).replace(/\s+/g, " ").trim();
      if (!/^r-[a-z0-9]{3,20}$/.test(key) || !name || seen.has(key) || nameTaken({}, key, name, out, removed, removedCardios)) continue;
      seen.add(key); out.push({ key, name });
    }
    return out;
  }
  function normalizeSchedule(raw, types) {
    return DEFAULT_SCHEDULE.map((d, i) => {
      const r = Array.isArray(raw) && raw[i] && typeof raw[i] === "object" ? raw[i] : null;
      if (!r || !(types.includes(r.type) || r.type === REST)) return types.includes(d.type) ? { ...d } : { type: REST, time: "", desc: "" };
      return { type: r.type, time: str(r.time, 60).trim(), desc: str(r.desc, 40).trim() };
    });
  }
  function normalizePlans(raw, types) {
    const out = {};
    if (!raw || typeof raw !== "object") return out;
    for (const d of Object.keys(raw).slice(0, 3000)) {
      const v = raw[d];
      if (!isValidDate(d) || d < MIN_DATE || d > MAX_DATE || !v || typeof v !== "object" || !(types.includes(v.type) || v.type === REST)) continue;
      out[d] = { type: v.type, label: v.type === "Outro" ? str(v.label, 40).trim() : "" };
    }
    return out;
  }
  const REPEATS = ["none", "daily", "weekly", "monthly"];
  function normalizeEvents(list) {
    const out = [], ids = new Set();
    for (const e of Array.isArray(list) ? list.slice(0, 500) : []) {
      if (!e || typeof e !== "object" || !isValidDate(e.date) || e.date < MIN_DATE || e.date > MAX_DATE) continue;
      const title = str(e.title, 80).replace(/\s+/g, " ").trim();
      if (!title) continue;
      let id = str(e.id, 40) || "e" + out.length;
      while (ids.has(id)) id += "x";
      ids.add(id);
      const done = {}, skip = {};
      if (e.done && typeof e.done === "object") for (const d of Object.keys(e.done).slice(0, 2000)) if (isValidDate(d) && e.done[d] === true) done[d] = true;
      if (e.skip && typeof e.skip === "object") for (const d of Object.keys(e.skip).slice(0, 2000)) if (isValidDate(d) && e.skip[d] === true) skip[d] = true;
      out.push({ id, title, date: e.date, time: /^([01]\d|2[0-3]):[0-5]\d$/.test(e.time) ? e.time : "", note: str(e.note, 300),
        repeat: REPEATS.includes(e.repeat) ? e.repeat : "none", until: isValidDate(e.until) && e.until >= e.date ? e.until : null, done, skip });
    }
    return out;
  }
  function occurs(ev, date) {
    if (date < ev.date || (ev.until && date > ev.until) || (ev.skip && ev.skip[date])) return false;
    if (ev.repeat === "none") return date === ev.date;
    if (ev.repeat === "daily") return true;
    if (ev.repeat === "weekly") return diffDays(ev.date, date) % 7 === 0;
    return date.slice(8) === ev.date.slice(8); // monthly: mesmo dia do mês (meses mais curtos pulam)
  }
  // Compromissos de um dia (com repetição), com hora primeiro
  function eventsOn(state, date) {
    return (state.events || []).filter((e) => occurs(e, date)).map((e) => ({ event: e, date, done: !!e.done[date] }))
      .sort((a, b) => (a.event.time && b.event.time ? (a.event.time < b.event.time ? -1 : a.event.time > b.event.time ? 1 : 0) : a.event.time ? -1 : b.event.time ? 1 : 0));
  }
  // Esconde só um dia de um compromisso que se repete (ou o dia inteiro se ele não repete)
  function skipEventDate(state, id, date) {
    const e = (state.events || []).find((x) => x.id === id);
    if (!e || !occurs(e, date)) return false;
    (e.skip || (e.skip = {}))[date] = true;
    return true;
  }
  function toggleEventDone(state, id, date) {
    const e = (state.events || []).find((x) => x.id === id);
    if (!e || !occurs(e, date)) return false;
    if (e.done[date]) delete e.done[date]; else e.done[date] = true;
    return !!e.done[date];
  }
  function normalizePlan(raw) {
    const name = str(raw && raw.name, 40).replace(/\s+/g, " ").trim();
    const ok = raw && isValidDate(raw.start) && isValidDate(raw.end) && raw.start >= MIN_DATE && raw.end <= MAX_DATE && raw.end > raw.start && diffDays(raw.start, raw.end) <= 1500;
    return { name: name || DEFAULT_PLAN.name, start: ok ? raw.start : DEFAULT_PLAN.start, end: ok ? raw.end : DEFAULT_PLAN.end };
  }
  function normalizePrefs(raw) {
    const r = raw && typeof raw === "object" ? raw : {};
    const out = { ...PREF_DEFAULTS, hide: {} };
    for (const k of ["vibrate", "wakeLock", "autoRest", "showCalories", "showHolidays", "holidaysDF"]) if (typeof r[k] === "boolean") out[k] = r[k];
    const b = num(r.backupDays, 0, 365);
    if (b !== null) out.backupDays = Math.round(b);
    for (const k of HIDE_KEYS) if (r.hide && r.hide[k] === true) out.hide[k] = true;
    return out;
  }
  function normalizeActivities(list) {
    const out = [];
    for (const a of Array.isArray(list) ? list.slice(0, 40) : []) {
      const name = str(a, 40).replace(/\s+/g, " ").trim();
      if (name && !out.some((x) => x.toLowerCase() === name.toLowerCase())) out.push(name);
    }
    return out.slice(0, 20);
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
  function normalizeGoalStats(raw) {
    const s = raw && typeof raw === "object" ? raw : {};
    return { on: s.on !== false, gran: ["day", "week", "month"].includes(s.gran) ? s.gran : null, n: Number.isInteger(s.n) && s.n >= 0 && s.n <= 400 ? s.n : null,
      resumo: s.resumo !== false, grafico: s.grafico !== false, meses: s.meses !== false, line: s.line !== false };
  }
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
        stats: normalizeGoalStats(g.stats),
        agenda: g.agenda !== false, note: str(g.note, 200), status: GOAL_STATUS.includes(g.status) ? g.status : "active", createdAt: Number.isFinite(Number(g.createdAt)) ? Number(g.createdAt) : 0,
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
    const out = { goal: DEFAULT_GOAL, days: {}, workouts: [], active: null, customExercises: [], restSec: 90, meals: {}, diet: null, routineNames: {}, cardio: [], kcalGoal: null, customFoods: [], goals: [], goalLogs: {},
      plan: { ...DEFAULT_PLAN }, schedule: DEFAULT_SCHEDULE.map((d) => ({ ...d })), customRoutines: [], removedRoutines: [], removedCardios: [], exerciseEdits: {}, hiddenExercises: [], plans: {}, events: [], savedActivities: [], prefs: normalizePrefs(null), lastBackup: null, backupSnooze: null };
    if (!raw || typeof raw !== "object") return out;
    out.removedRoutines = Array.isArray(raw.removedRoutines) ? [...new Set(raw.removedRoutines.filter((k) => GYM_TYPES.includes(k)))] : [];
    out.removedCardios = Array.isArray(raw.removedCardios) ? [...new Set(raw.removedCardios.filter((k) => CARDIO_KINDS.includes(k)))] : [];
    out.exerciseEdits = normalizeExerciseEdits(raw.exerciseEdits);
    out.hiddenExercises = Array.isArray(raw.hiddenExercises) ? [...new Set(raw.hiddenExercises.filter((x) => typeof x === "string" && x.length <= 80))].slice(0, 300) : [];
    out.customRoutines = normalizeRoutines(raw.customRoutines, out.removedRoutines, out.removedCardios);
    const gym = GYM_TYPES.filter((k) => !out.removedRoutines.includes(k)).concat(out.customRoutines.map((r) => r.key)), types = gym.concat(CARDIO_KINDS);
    out.plans = normalizePlans(raw.plans, types);
    out.events = normalizeEvents(raw.events);
    out.plan = normalizePlan(raw.plan);
    out.schedule = normalizeSchedule(raw.schedule, types);
    out.savedActivities = normalizeActivities(raw.savedActivities);
    out.prefs = normalizePrefs(raw.prefs);
    out.backupSnooze = isValidDate(raw.backupSnooze) ? raw.backupSnooze : null;
    out.lastBackup = typeof raw.lastBackup === "string" && !Number.isNaN(Date.parse(raw.lastBackup)) ? raw.lastBackup.slice(0, 40) : null;
    out.goal = raw.goal === undefined ? DEFAULT_GOAL : clampGoal(raw.goal);
    const days = raw.days && typeof raw.days === "object" ? raw.days : {};
    for (const k of Object.keys(days)) {
      if (!isValidDate(k) || k < MIN_DATE || k > MAX_DATE) continue;
      const v = days[k];
      if (!v || typeof v !== "object") continue;
      const type = LEGACY_TYPES[v.type] || v.type;
      const t = types.includes(type) ? type : "Outro";
      out.days[k] = { type: t, label: t === "Outro" ? str(v.label, 40).trim() : "", note: typeof v.note === "string" ? v.note.slice(0, 500) : "" };
    }
    const seen = new Set();
    for (const w of Array.isArray(raw.workouts) ? raw.workouts.slice(0, 5000) : []) {
      const nw = normalizeWorkout(w, gym);
      if (!nw || nw.endedAt === null || seen.has(nw.id)) continue;
      seen.add(nw.id); out.workouts.push(nw);
    }
    out.workouts.sort((a, b) => (a.date === b.date ? a.startedAt - b.startedAt : a.date < b.date ? -1 : 1));
    const act = normalizeWorkout(raw.active, gym);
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
    out.routineNames = normalizeRoutineNames(raw.routineNames, out.customRoutines, out.removedRoutines, out.removedCardios);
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
    const plan = planOf(state), PS = plan.start, PE = plan.end;
    const total = diffDays(PS, PE) + 1;
    const started = today >= PS;
    const ended = today > PE;
    const asOf = !started ? addDays(PS, -1) : ended ? PE : today;
    const elapsed = started ? diffDays(PS, asOf) + 1 : 0;
    const remainingDays = total - elapsed;
    const targetTotal = Math.round((goal * total) / 7);

    const doneDates = Object.keys(state.days).filter((k) => k >= PS && k <= PE && k <= asOf).sort();
    const done = doneDates.length;
    const targetToDate = (goal * elapsed) / 7;
    const diff = done - Math.round(targetToDate);
    const avg = elapsed > 0 ? done / (elapsed / 7) : 0;
    const projection = elapsed >= 7 ? Math.round((done / elapsed) * total) : null;
    const needPerWeek = remainingDays > 0 ? Math.max(0, (targetTotal - done) / (remainingDays / 7)) : 0;

    // Semanas (domingo a sábado) do plano; a primeira e a última podem ser parciais
    const weeks = [];
    for (let i = 0, sun = addDays(PS, -dow(PS)); sun <= PE; i++, sun = addDays(sun, 7)) {
      const start = maxStr(sun, PS), end = minStr(addDays(sun, 6), PE);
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

    // Meses que o plano atravessa
    const months = [];
    for (let y = Number(PS.slice(0, 4)), m = Number(PS.slice(5, 7)) - 1; ; m++) {
      if (m > 11) { m = 0; y++; }
      const first = `${y}-${pad(m + 1)}-01`;
      if (first > PE) break;
      const start = maxStr(first, PS), end = minStr(fmt(new Date(y, m + 1, 0)), PE);
      const days = diffDays(start, end) + 1;
      let count = 0;
      for (const k of doneDates) if (k >= start && k <= end) count++;
      months.push({ y, m, start, end, days, target: (goal * days) / 7, count });
    }

    const byType = {};
    for (const k of doneDates) {
      const e = state.days[k];
      const t = e.type === "Outro" && e.label ? e.label : e.type;
      byType[t] = (byType[t] || 0) + 1;
    }

    return { goal, total, targetTotal, started, ended, asOf, elapsed, remainingDays, done, targetToDate, diff, avg, projection,
      needPerWeek, weeks, hitWeeks, completedWeeks, streak, bestStreak: best, months, byType,
      daysToStart: started ? 0 : diffDays(today, PS), plan };
  }

  // A semana (dom–sáb) mostrada na tela "Hoje". Fora do plano, mostra a primeira/última semana.
  function weekFor(state, today, ref) {
    const start = addDays(ref || today, -dow(ref || today));
    const days = [];
    let count = 0;
    for (let i = 0; i < 7; i++) {
      const date = addDays(start, i);
      const done = !!state.days[date] && date <= today;
      if (done) count++;
      days.push({ date, inPlan: inPlan(date, state), future: date > today, done, today: date === today });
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
  const label = (state, type) => {
    if (state.routineNames && state.routineNames[type]) return state.routineNames[type];
    const c = (state.customRoutines || []).find((r) => r.key === type);
    return c ? c.name : type;
  };
  // Último treino daquele treino da academia, mesmo que o nome tenha sido trocado depois
  function lastWorkoutFor(state, key) {
    const lbl = label(state, key);
    return state.workouts.slice().sort(byRecency).find((w) => w.routine === key || w.name === lbl || w.name === key) || null;
  }
  // Todos os nomes que aparecem em "Meus treinos" e "Meus cardios" (para não repetir nome)
  function labelsInUse(state, exceptKey) {
    const set = new Set();
    for (const g of gymTypes(state)) if (g !== exceptKey) set.add(label(state, g).toLowerCase());
    for (const k of cardioKinds(state)) if (k !== exceptKey) set.add(label(state, k).toLowerCase());
    for (const a of state.savedActivities || []) if ("act:" + a !== exceptKey) set.add(a.toLowerCase());
    return set;
  }
  // Renomeia um treino da academia (embutido ou próprio). Devolve { ok, error }.
  function renameRoutine(state, key, rawName) {
    const custom = (state.customRoutines || []).find((r) => r.key === key);
    const cardio = cardioKinds(state).includes(key);
    if (!gymTypes(state).includes(key) && !cardio) return { ok: false, error: "Não encontrei esse item" };
    const name = String(rawName || "").replace(/\s+/g, " ").trim().slice(0, NAME_MAX);
    if (name && name !== key && labelsInUse(state, key).has(name.toLowerCase())) return { ok: false, error: "Já existe um treino ou cardio com esse nome" };
    const names = state.routineNames || (state.routineNames = {});
    const old = label(state, key);
    if (custom) {
      if (!name) return { ok: false, error: "Dê um nome ao treino" };
      if (nameTaken(names, key, name, state.customRoutines, state.removedRoutines, state.removedCardios)) return { ok: false, error: "Já existe um treino ou tipo com esse nome" };
      custom.name = name;
    } else if (!name || name === key) delete names[key];
    else {
      if (nameTaken(names, key, name, state.customRoutines, state.removedRoutines, state.removedCardios)) return { ok: false, error: "Já existe um treino ou tipo com esse nome" };
      names[key] = name;
    }
    const now = label(state, key);
    if (cardio) return { ok: true, name: now };
    // o histórico e o treino em andamento acompanham o novo nome
    for (const w of state.workouts.concat(state.active ? [state.active] : [])) if ((w.routine === key || w.name === old) && w.name === old) { w.name = now; w.routine = key; }
    return { ok: true, name: now };
  }
  // Cria um treino próprio (fica fixo na lista "Meus treinos")
  function addRoutine(state, rawName) {
    const name = String(rawName || "").replace(/\s+/g, " ").trim().slice(0, NAME_MAX);
    if (!name) return { ok: false, error: "Dê um nome ao treino" };
    const list = state.customRoutines || (state.customRoutines = []);
    if (list.length >= 30) return { ok: false, error: "Limite de treinos próprios atingido" };
    if (nameTaken(state.routineNames || {}, "", name, list, state.removedRoutines, state.removedCardios) || labelsInUse(state, "").has(name.toLowerCase())) return { ok: false, error: "Já existe um treino ou cardio com esse nome" };
    let key;
    do key = "r-" + Math.random().toString(36).slice(2, 8); while (list.some((r) => r.key === key) || key.length < 5);
    list.push({ key, name });
    return { ok: true, key, name };
  }
  // Exclui um treino (padrão ou próprio) sem perder histórico: os dias viram "Outro" com o nome do treino
  function deleteRoutine(state, key) {
    const custom = (state.customRoutines || []).find((r) => r.key === key);
    if (!gymTypes(state).includes(key)) return { ok: false, error: "Treino desconhecido" };
    const name = label(state, key);
    for (const d of Object.keys(state.days)) if (state.days[d].type === key) state.days[d] = { ...state.days[d], type: "Outro", label: name };
    for (const d of Object.keys(state.plans || {})) if (state.plans[d].type === key) state.plans[d] = { type: "Outro", label: name };
    for (const w of state.workouts.concat(state.active ? [state.active] : [])) if (w.routine === key) w.routine = "";
    if (state.schedule) state.schedule = state.schedule.map((x) => (x.type === key ? { type: REST, time: "", desc: "" } : x));
    if (custom) state.customRoutines = state.customRoutines.filter((r) => r.key !== key);
    else { state.removedRoutines = (state.removedRoutines || []).concat(key); if (state.routineNames) delete state.routineNames[key]; }
    return { ok: true, name };
  }
  // Traz de volta os treinos que já vinham prontos e foram excluídos
  function restoreDefaultRoutines(state) {
    const n = (state.removedRoutines || []).length;
    state.removedRoutines = [];
    return { ok: true, count: n };
  }
  // Exclui um tipo de cardio que já vinha pronto (o histórico fica); dias programados dele viram descanso
  function deleteCardioKind(state, kind) {
    if (!cardioKinds(state).includes(kind)) return { ok: false, error: "Cardio não encontrado" };
    const name = label(state, kind);
    state.removedCardios = (state.removedCardios || []).concat(kind);
    if (state.routineNames) delete state.routineNames[kind];
    if (state.schedule) state.schedule = state.schedule.map((x) => (x.type === kind ? { type: REST, time: "", desc: "" } : x));
    for (const d of Object.keys(state.plans || {})) if (state.plans[d].type === kind) delete state.plans[d];
    return { ok: true, name };
  }
  const restoreCardioKinds = (state) => { const n = (state.removedCardios || []).length; state.removedCardios = []; return { ok: true, count: n }; };
  // Cardios/atividades criados por você (viram "Outro" com o seu nome nos registros)
  function addActivity(state, rawName) {
    const name = String(rawName || "").replace(/\s+/g, " ").trim().slice(0, 40);
    if (!name) return { ok: false, error: "Dê um nome ao cardio" };
    const list = state.savedActivities || (state.savedActivities = []);
    if (list.length >= 20) return { ok: false, error: "Limite de 20 cardios próprios" };
    if (labelsInUse(state, "").has(name.toLowerCase())) return { ok: false, error: "Já existe um treino ou cardio com esse nome" };
    list.push(name);
    return { ok: true, name };
  }
  function renameActivity(state, oldName, rawName) {
    const list = state.savedActivities || [], i = list.indexOf(oldName);
    const name = String(rawName || "").replace(/\s+/g, " ").trim().slice(0, 40);
    if (i < 0) return { ok: false, error: "Cardio não encontrado" };
    if (!name) return { ok: false, error: "Dê um nome ao cardio" };
    if (name !== oldName && labelsInUse(state, "act:" + oldName).has(name.toLowerCase())) return { ok: false, error: "Já existe um treino ou cardio com esse nome" };
    list[i] = name;
    for (const d of Object.keys(state.days)) if (state.days[d].type === "Outro" && state.days[d].label === oldName) state.days[d].label = name;
    for (const c of state.cardio || []) if (c.kind === "Outro" && c.name === oldName) c.name = name;
    for (const d of Object.keys(state.plans || {})) if (state.plans[d].type === "Outro" && state.plans[d].label === oldName) state.plans[d].label = name;
    return { ok: true, name };
  }
  function deleteActivity(state, name) {
    const list = state.savedActivities || [], i = list.indexOf(name);
    if (i < 0) return { ok: false, error: "Cardio não encontrado" };
    list.splice(i, 1);
    return { ok: true, name }; // o histórico continua com o nome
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

  const plan = (st) => planOf(st);
  return { skipEventDate, cardioKinds, labelsInUse, deleteCardioKind, restoreCardioKinds, addActivity, renameActivity, deleteActivity, eventsOn, toggleEventDone, restoreDefaultRoutines, REPEATS, use, plan, gymTypes, allTypes, isType, REST, DEFAULT_PLAN, DEFAULT_SCHEDULE, PREF_DEFAULTS, HIDE_KEYS, addRoutine, deleteRoutine, MIN_DATE, GOAL_KINDS, PERIODS, AUTOS, PLAN_START, PLAN_END, DEFAULT_GOAL, TYPES, CARDIO_KINDS, GYM_TYPES, NAME_MAX, SCHEDULE, SET_TYPES, MEAL_STATUS, EX_GROUPS, DEFAULT_MEALS,
    parse, fmt, isValidDate, diffDays, addDays, dow, planned, inPlan, clampGoal, slug,
    normalizeState, normalizeDiet, normalizeWorkout, stats, weekFor,
    setVolume, workoutStats, previousSets, exerciseHistory, lastWorkoutNamed, lastWorkoutFor, label, renameRoutine, cardioTotals, activityName, finishWorkout, workoutTotals,
    mealSlots, mealsSummary, freeMealsInWeek, dietAdherence, dietExpiry };
});
