/* Biblioteca de exercícios (musculação) por grupo muscular. Dá para criar exercícios próprios no app. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Exercises = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const slug = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

  const BY_GROUP = {
    Peito: ["Supino reto (barra)", "Supino inclinado (barra)", "Supino declinado (barra)", "Supino reto (halteres)", "Supino inclinado (halteres)",
      "Supino reto (máquina)", "Crucifixo (halteres)", "Crucifixo (máquina)", "Crossover (polia)", "Flexão de braço"],
    Costas: ["Puxada frontal (polia)", "Puxada pegada neutra", "Barra fixa", "Remada curvada (barra)", "Remada baixa (polia)", "Remada unilateral (halter)",
      "Remada cavalinho", "Remada (máquina)", "Pulldown (corda)", "Levantamento terra"],
    Ombro: ["Desenvolvimento (halteres)", "Desenvolvimento (barra)", "Desenvolvimento (máquina)", "Elevação lateral (halteres)", "Elevação lateral (polia)",
      "Elevação frontal (halteres)", "Crucifixo inverso (máquina)", "Face pull (polia)", "Encolhimento (halteres)"],
    "Bíceps": ["Rosca direta (barra)", "Rosca alternada (halteres)", "Rosca martelo (halteres)", "Rosca Scott", "Rosca concentrada", "Rosca na polia", "Rosca inclinada (halteres)"],
    "Tríceps": ["Tríceps pulley (corda)", "Tríceps pulley (barra)", "Tríceps testa (barra)", "Tríceps francês (halter)", "Tríceps coice (halter)",
      "Mergulho (paralelas)", "Mergulho (banco)", "Supino fechado (barra)"],
    Perna: ["Agachamento livre", "Leg press 45°", "Hack squat", "Cadeira extensora", "Mesa flexora", "Cadeira flexora", "Stiff (barra)", "Afundo / passada",
      "Agachamento búlgaro", "Cadeira adutora", "Cadeira abdutora", "Elevação pélvica", "Panturrilha em pé", "Panturrilha sentado"],
    Core: ["Abdominal (máquina)", "Abdominal infra (paralelas)", "Abdominal na polia", "Prancha"],
  };

  const LIBRARY = [];
  for (const group of Object.keys(BY_GROUP)) for (const name of BY_GROUP[group]) LIBRARY.push({ id: "ex-" + slug(name), name, group });

  const GROUPS = [...Object.keys(BY_GROUP), "Outro"];
  const byName = (a, b) => a.name.localeCompare(b.name, "pt-BR");

  // Lista que o app usa: os que já vinham prontos (com as suas edições, menos os excluídos) + os que você criou
  function all(state) {
    const edits = state.exerciseEdits || {}, hidden = new Set(state.hiddenExercises || []);
    const base = LIBRARY.filter((e) => !hidden.has(e.id)).map((e) => (edits[e.id] ? { ...e, name: edits[e.id].name, group: edits[e.id].group, builtin: true, edited: true } : { ...e, builtin: true }));
    return base.concat((state.customExercises || []).map((e) => ({ ...e, builtin: false }))).sort(byName);
  }
  const find = (state, id) => all(state).find((e) => e.id === id) || null;
  const taken = (state, name, exceptId) => all(state).some((e) => e.id !== exceptId && e.name.toLowerCase() === name.toLowerCase());
  const clean = (n) => String(n || "").replace(/\s+/g, " ").trim().slice(0, 80);

  function create(state, rawName, group) {
    const name = clean(rawName);
    if (!name) return { ok: false, error: "Dê um nome ao exercício" };
    if (taken(state, name, null)) return { ok: false, error: "Já existe um exercício com esse nome" };
    const ex = { id: "ex-c-" + slug(name) + "-" + Date.now().toString(36), name, group: GROUPS.includes(group) ? group : "Outro" };
    (state.customExercises || (state.customExercises = [])).push(ex);
    return { ok: true, exercise: ex };
  }
  // Edita nome e grupo de qualquer exercício (os que já vinham prontos guardam só a sua edição; o original dá para restaurar)
  function save(state, id, rawName, group) {
    const cur = find(state, id), name = clean(rawName);
    if (!cur) return { ok: false, error: "Exercício não encontrado" };
    if (!name) return { ok: false, error: "Dê um nome ao exercício" };
    if (taken(state, name, id)) return { ok: false, error: "Já existe um exercício com esse nome" };
    const g = GROUPS.includes(group) ? group : cur.group;
    const orig = LIBRARY.find((e) => e.id === id);
    if (orig) {
      state.exerciseEdits = state.exerciseEdits || {};
      if (orig.name === name && orig.group === g) delete state.exerciseEdits[id]; else state.exerciseEdits[id] = { name, group: g };
    } else { const c = state.customExercises.find((e) => e.id === id); c.name = name; c.group = g; }
    for (const w of (state.workouts || []).concat(state.active ? [state.active] : [])) for (const e of w.exercises) if (e.id === id) e.name = name; // o histórico acompanha
    return { ok: true, name };
  }
  function remove(state, id) {
    if (!find(state, id)) return { ok: false, error: "Exercício não encontrado" };
    if (LIBRARY.some((e) => e.id === id)) { state.hiddenExercises = (state.hiddenExercises || []).concat(id); if (state.exerciseEdits) delete state.exerciseEdits[id]; }
    else state.customExercises = state.customExercises.filter((e) => e.id !== id);
    return { ok: true };
  }
  function original(state, id) {
    const orig = LIBRARY.find((e) => e.id === id);
    if (!orig || !state.exerciseEdits || !state.exerciseEdits[id]) return { ok: false, error: "Esse exercício não foi alterado" };
    if (taken(state, orig.name, id)) return { ok: false, error: "O nome original já está em uso por outro exercício" };
    delete state.exerciseEdits[id];
    for (const w of (state.workouts || []).concat(state.active ? [state.active] : [])) for (const e of w.exercises) if (e.id === id) e.name = orig.name;
    return { ok: true, name: orig.name };
  }
  function restoreHidden(state) { const n = (state.hiddenExercises || []).length; state.hiddenExercises = []; return { ok: true, count: n }; }

  return { LIBRARY, GROUPS, all, find, create, save, remove, original, restoreHidden };
});
