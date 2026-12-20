/* Aba Treino: registro de séries (kg × reps), descanso, histórico e biblioteca de exercícios. */
(function () {
  "use strict";
  const App = window.App, T = App.T, A = App.actions, esc = App.esc, EX = window.Exercises;
  const $ = (id) => document.getElementById(id);
  const CHECK = App.CHECK;

  const ui = { view: "home", histLimit: 30, hf: "all", hq: "", libQ: "", libGroup: "Todos" };
  let pick = null; // estado do seletor de exercícios
  let rest = null; // descanso em andamento: { endsAt, total, over }
  let wake = null;

  const newId = () => "w" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const fmtKg = (n) => (Math.round(n * 100) / 100).toLocaleString("pt-BR");
  const parseNum = (v, max) => {
    const n = Number(String(v).replace(",", ".").trim());
    return v === "" || !Number.isFinite(n) || n < 0 || n > max ? null : Math.round(n * 100) / 100;
  };
  const allExercises = () => EX.all(App.state);
  const exById = (id) => EX.find(App.state, id);
  const active = () => App.state.active;

  /* ---------- Iniciar / cancelar / finalizar ---------- */
  function startWorkout(key, template) {
    const st = App.state;
    if (st.active) { App.toast("Já existe um treino em andamento"); App.setWorkoutOpen(true); return; }
    const routine = T.gymTypes().includes(key) ? key : (template && template.routine) || "";
    const base = template || (routine ? T.lastWorkoutFor(st, routine) : null);
    const exercises = base ? base.exercises.map((e) => ({ id: e.id, name: e.name, note: "", sets: e.sets.map((s) => ({ kg: null, reps: null, type: s.type === "w" ? "w" : "n", done: false })) })) : [];
    const name = template ? template.name : routine ? App.label(routine) : "Treino";
    st.active = { id: newId(), date: App.today(), name, routine, startedAt: Date.now(), endedAt: null, exercises };
    App.save();
    App.setWorkoutOpen(true);
  }
  A["wk-start"] = (el) => startWorkout(el.dataset.key || "");
  A["wk-open"] = () => App.setWorkoutOpen(true);
  A["wk-min"] = () => App.setWorkoutOpen(false);
  A["wk-cancel"] = () => {
    if (!confirm("Cancelar este treino? Tudo o que foi registrado nele será descartado.")) return;
    App.state.active = null; rest = null; App.save(); App.setWorkoutOpen(false);
  };
  A["wk-finish"] = () => {
    const st = App.state, a = st.active;
    if (!a) return;
    const done = a.exercises.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0);
    const pending = a.exercises.reduce((n, e) => n + e.sets.filter((s) => !s.done).length, 0);
    if (!done) {
      if (confirm("Nenhuma série foi concluída. Descartar este treino?")) { st.active = null; rest = null; App.save(); App.setWorkoutOpen(false); }
      return;
    }
    if (pending && !confirm(`${pending} ${pending === 1 ? "série não concluída será descartada" : "séries não concluídas serão descartadas"}. Finalizar o treino?`)) return;
    const res = T.finishWorkout(st, a, Date.now());
    st.workouts.push(res.workout);
    st.workouts.sort((x, y) => (x.date === y.date ? x.startedAt - y.startedAt : x.date < y.date ? -1 : 1));
    st.active = null; rest = null;
    const checked = App.autoCheckin(res.workout.date, res.workout.routine || res.workout.name);
    App.save();
    App.setWorkoutOpen(false);
    App.openSheet(() => summarySheet(res, checked));
  };

  function summarySheet(res, checked) {
    const s = res.stats;
    return `<p class="eyebrow">Treino concluído</p><h2>${esc(res.workout.name)}</h2>
      <div class="tiles"><div class="tile"><b>${App.fmtDur(s.durationSec)}</b><span>duração</span></div>
      <div class="tile"><b>${fmtKg(s.volume)} kg</b><span>volume</span></div><div class="tile"><b>${s.sets}</b><span>séries</span></div></div>
      ${res.prs.length ? `<div class="prs"><p class="label">Novos recordes de carga</p>${res.prs.map((p) => `<div class="pr"><b>${esc(p.name)}</b><span>${fmtKg(p.before)} → ${fmtKg(p.kg)} kg</span></div>`).join("")}</div>` : ""}
      ${checked ? `<p class="muted small" style="margin-top:14px">O dia ${App.shortDate(res.workout.date)} foi marcado como treinado automaticamente.</p>` : ""}
      <button type="button" class="btn primary" data-act="close">Fechar</button>`;
  }

  /* ---------- Tela do treino em andamento ---------- */
  function setLabel(a, ex, i) {
    const s = ex.sets[i];
    if (s.type === "w") return "A";
    if (s.type === "f") return "F";
    if (s.type === "d") return "D";
    return String(ex.sets.slice(0, i + 1).filter((x) => x.type === "n").length);
  }
  const prevText = (p) => (p ? `${p.kg ? fmtKg(p.kg) : "—"} × ${p.reps || "—"}` : "—");

  function liveStats(a) {
    const s = T.workoutStats({ exercises: a.exercises, startedAt: 0, endedAt: 0 });
    return s;
  }

  function exHtml(a, ex, i) {
    const prev = T.previousSets(App.state, ex.id, a.id);
    const rows = ex.sets.map((s, j) => {
      const p = prev[j] || prev[prev.length - 1] || null;
      const before = ex.sets[j - 1];
      const phKg = p && p.kg ? fmtKg(p.kg) : before && before.kg ? fmtKg(before.kg) : "";
      const phReps = p && p.reps ? String(p.reps) : before && before.reps ? String(before.reps) : "";
      return `<div class="set${s.done ? " done" : ""}">
        <button type="button" class="set-n t-${s.type}" data-act="set-menu" data-ex="${i}" data-set="${j}" aria-label="Série ${j + 1}, tipo">${setLabel(a, ex, j)}</button>
        <span class="prev">${prev[j] ? prevText(prev[j]) : "—"}</span>
        <input type="text" inputmode="decimal" autocomplete="off" data-input="kg" data-ex="${i}" data-set="${j}" value="${s.kg === null ? "" : fmtKg(s.kg)}" placeholder="${phKg}" aria-label="Carga em kg, série ${j + 1}">
        <input type="text" inputmode="numeric" autocomplete="off" data-input="reps" data-ex="${i}" data-set="${j}" value="${s.reps === null ? "" : s.reps}" placeholder="${phReps}" aria-label="Repetições, série ${j + 1}">
        <button type="button" class="chk${s.done ? " on" : ""}" data-act="set-done" data-ex="${i}" data-set="${j}" aria-pressed="${s.done}" aria-label="Concluir série ${j + 1}">${CHECK}</button></div>`;
    }).join("");
    return `<section class="ex">
      <div class="ex-head"><button type="button" class="ex-name" data-act="ex-detail" data-id="${esc(ex.id)}">${esc(ex.name)}</button>
        <button type="button" class="icon-btn sm" data-act="ex-menu" data-ex="${i}" aria-label="Opções do exercício"><svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/></svg></button></div>
      <input type="text" class="ex-note" data-input="ex-note" data-ex="${i}" value="${esc(ex.note)}" maxlength="300" placeholder="Anotação do exercício (opcional)" aria-label="Anotação do exercício">
      <div class="sets-head"><span>SÉRIE</span><span>ANTERIOR</span><span>KG</span><span>REPS</span><span></span></div>${rows}
      <button type="button" class="add-set" data-act="set-add" data-ex="${i}">+ Adicionar série</button></section>`;
  }

  function workoutHtml(a) {
    const s = liveStats(a);
    return `<div class="wk-top"><button type="button" class="icon-btn" data-act="wk-min" aria-label="Minimizar treino"><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button>
        <div class="wk-clock"><b class="wk-time">${App.clock(Math.floor((Date.now() - a.startedAt) / 1000))}</b><span>duração</span></div>
        <button type="button" class="btn-sm primary" data-act="wk-finish">Finalizar</button></div>
      <div class="wk-body">
        <input type="text" class="wk-title" data-input="wk-name" value="${esc(a.name)}" maxlength="60" placeholder="Nome do treino" aria-label="Nome do treino">
        <label class="wk-date">Data <input type="date" data-change="wk-date" value="${a.date}" max="${App.today()}" min="2020-01-01"></label>
        <div class="tiles wk-stats"><div class="tile"><b class="wk-vol">${fmtKg(s.volume)} kg</b><span>volume</span></div>
          <div class="tile"><b class="wk-sets">${s.sets}</b><span>séries</span></div>
          <div class="tile"><b>${a.exercises.length}</b><span>exercícios</span></div></div>
        ${a.exercises.length ? a.exercises.map((ex, i) => exHtml(a, ex, i)).join("") : '<p class="muted center">Nenhum exercício ainda. Adicione o primeiro abaixo.</p>'}
        <button type="button" class="btn primary" data-act="ex-add">+ Adicionar exercício</button>
        <button type="button" class="btn danger" data-act="wk-cancel">Cancelar treino</button>
      </div>
      <div class="rest" id="rest" hidden><div class="rest-bar"><i></i></div>
        <div class="rest-row"><span>Descanso <b class="rest-time">00:00</b></span>
          <span><button type="button" class="btn-sm" data-act="rest-adj" data-s="-15">−15</button><button type="button" class="btn-sm" data-act="rest-adj" data-s="15">+15</button><button type="button" class="btn-sm primary" data-act="rest-skip">Pular</button></span></div></div>`;
  }

  App.renderWorkout = function () {
    const el = $("workout"), a = active();
    if (!(a && App.ui.workoutOpen)) { el.hidden = true; el.innerHTML = ""; releaseWake(); return; }
    const top = el.scrollTop;
    el.hidden = false;
    el.innerHTML = workoutHtml(a);
    el.scrollTop = top;
    updateRest(); requestWake();
  };
  const redraw = () => { App.renderWorkout(); };

  function refreshLive() {
    const a = active(); if (!a) return;
    const s = liveStats(a);
    document.querySelectorAll(".wk-vol").forEach((n) => (n.textContent = fmtKg(s.volume) + " kg"));
    document.querySelectorAll(".wk-sets").forEach((n) => (n.textContent = s.sets));
  }

  /* ---------- Séries ---------- */
  const getSet = (el) => { const a = active(); const ex = a && a.exercises[Number(el.dataset.ex)]; return ex ? ex.sets[Number(el.dataset.set)] : null; };
  App.inputs.kg = (el) => { const s = getSet(el); if (s) { s.kg = parseNum(el.value, 2000); App.saveSoon(); refreshLive(); } };
  App.inputs.reps = (el) => { const s = getSet(el); if (s) { const n = parseNum(el.value, 999); s.reps = n === null ? null : Math.round(n); App.saveSoon(); refreshLive(); } };
  App.inputs["ex-note"] = (el) => { const a = active(); if (a && a.exercises[Number(el.dataset.ex)]) { a.exercises[Number(el.dataset.ex)].note = el.value.slice(0, 300); App.saveSoon(); } };
  App.inputs["wk-name"] = (el) => { const a = active(); if (a) { a.name = el.value.slice(0, 60); App.saveSoon(); } };
  App.changes["wk-date"] = (el) => { const a = active(); if (a && T.isValidDate(el.value) && el.value <= App.today()) { a.date = el.value; App.save(); } };

  A["set-add"] = (el) => { const ex = active().exercises[Number(el.dataset.ex)]; ex.sets.push({ kg: null, reps: null, type: "n", done: false }); App.save(); redraw(); };
  A["set-done"] = (el) => {
    const a = active(), ex = a.exercises[Number(el.dataset.ex)], j = Number(el.dataset.set), s = ex.sets[j];
    if (!s.done) {
      const prev = T.previousSets(App.state, ex.id, a.id);
      const p = prev[j] || prev[prev.length - 1] || null, before = ex.sets[j - 1];
      if (s.kg === null) s.kg = p ? p.kg : before ? before.kg : null; // sem digitar, usa a carga anterior
      if (s.reps === null) s.reps = p ? p.reps : before ? before.reps : null;
      if (!(s.reps > 0)) { App.toast("Informe as repetições"); return; }
      s.done = true;
      App.vibrate(15);
      if (App.state.prefs.autoRest) startRest(App.state.restSec);
    } else s.done = false;
    App.save(); redraw();
  };
  A["set-menu"] = (el) => {
    const i = Number(el.dataset.ex), j = Number(el.dataset.set);
    App.openSheet(() => {
      const s = active().exercises[i].sets[j];
      const names = { n: "Normal", w: "Aquecimento", f: "Falha", d: "Drop set" };
      return `<p class="eyebrow">${esc(active().exercises[i].name)}</p><h2>Série ${j + 1}</h2>
        <div class="chips" role="group" aria-label="Tipo de série">${T.SET_TYPES.map((t) => `<button type="button" class="chip" data-act="set-type" data-ex="${i}" data-set="${j}" data-type="${t}" aria-pressed="${s.type === t}">${names[t]}</button>`).join("")}</div>
        <button type="button" class="btn danger" data-act="set-del" data-ex="${i}" data-set="${j}">Remover série</button>
        <button type="button" class="link" data-act="close">Fechar</button>`;
    });
  };
  A["set-type"] = (el) => { const s = active().exercises[Number(el.dataset.ex)].sets[Number(el.dataset.set)]; if (T.SET_TYPES.includes(el.dataset.type)) s.type = el.dataset.type; App.save(); App.refreshSheet(); redraw(); };
  A["set-del"] = (el) => { const ex = active().exercises[Number(el.dataset.ex)]; ex.sets.splice(Number(el.dataset.set), 1); App.save(); App.closeSheet(); redraw(); };

  /* ---------- Exercícios do treino ---------- */
  A["ex-menu"] = (el) => {
    const i = Number(el.dataset.ex);
    App.openSheet(() => {
      const ex = active().exercises[i], n = active().exercises.length;
      return `<p class="eyebrow">Exercício</p><h2>${esc(ex.name)}</h2>
        <button type="button" class="btn secondary" data-act="ex-replace" data-ex="${i}">Substituir exercício</button>
        <button type="button" class="btn secondary" data-act="ex-move" data-ex="${i}" data-dir="-1" ${i === 0 ? "disabled" : ""}>Mover para cima</button>
        <button type="button" class="btn secondary" data-act="ex-move" data-ex="${i}" data-dir="1" ${i === n - 1 ? "disabled" : ""}>Mover para baixo</button>
        <button type="button" class="btn danger" data-act="ex-remove" data-ex="${i}">Remover exercício</button>
        <button type="button" class="link" data-act="close">Fechar</button>`;
    });
  };
  A["ex-move"] = (el) => {
    const list = active().exercises, i = Number(el.dataset.ex), k = i + Number(el.dataset.dir);
    if (k < 0 || k >= list.length) return;
    [list[i], list[k]] = [list[k], list[i]]; App.save(); App.closeSheet(); redraw();
  };
  A["ex-remove"] = (el) => {
    if (!confirm("Remover este exercício do treino?")) return;
    active().exercises.splice(Number(el.dataset.ex), 1); App.save(); App.closeSheet(); redraw();
  };
  A["ex-replace"] = (el) => { openPicker({ replace: Number(el.dataset.ex) }); };

  /* ---------- Seletor de exercícios ---------- */
  function openPicker(opts) {
    pick = { q: "", group: "Todos", sel: [], creating: false, newGroup: "Outro", replace: null, lib: false, ...opts };
    App.openSheet(pickerHtml, { tall: true });
  }
  A["ex-add"] = () => openPicker({});
  function pickList() {
    const q = pick.q.trim().toLowerCase();
    const list = allExercises().filter((e) => (pick.group === "Todos" || e.group === pick.group) && (!q || e.name.toLowerCase().includes(q)));
    if (!list.length) return '<p class="muted center" style="padding:24px 0">Nenhum exercício encontrado. Você pode criar um novo.</p>';
    return list.map((e) => `<button type="button" class="pick-row${pick.sel.includes(e.id) ? " sel" : ""}" data-act="pick-toggle" data-id="${esc(e.id)}" aria-pressed="${pick.sel.includes(e.id)}">
      <span><b>${esc(e.name)}</b><i>${esc(e.group)}</i></span><span class="tick">${CHECK}</span></button>`).join("");
  }
  function pickerHtml() {
    if (pick.creating) {
      return `<h2>${pick.editId ? "Editar exercício" : "Novo exercício"}</h2>
        <label class="field"><span>Nome</span><input type="text" data-input="new-name" value="${esc(pick.newName || "")}" maxlength="80" placeholder="Ex.: Supino na máquina Smith" autocomplete="off"></label>
        <p class="label" style="margin-top:16px">Grupo muscular</p>
        <div class="chips">${EX.GROUPS.map((g) => `<button type="button" class="chip" data-act="new-group" data-group="${g}" aria-pressed="${pick.newGroup === g}">${g}</button>`).join("")}</div>
        <button type="button" class="btn primary" data-act="new-save">Salvar exercício</button>
        <button type="button" class="link" data-act="new-cancel">Voltar</button>`;
    }
    return `<div class="pick-head"><h2>${pick.replace !== null ? "Substituir exercício" : pick.lib ? "Exercícios" : "Adicionar exercício"}</h2>
      <input class="search" type="search" data-input="pick-q" placeholder="Buscar exercício" value="${esc(pick.q)}" aria-label="Buscar exercício" autocomplete="off">
      <div class="chips scroll">${["Todos", ...EX.GROUPS].map((g) => `<button type="button" class="chip" data-act="pick-group" data-group="${g}" aria-pressed="${pick.group === g}">${g}</button>`).join("")}</div></div>
      <div id="pickList">${pickList()}</div>
      <div class="pick-foot"><button type="button" class="btn secondary" data-act="pick-new">Criar exercício</button>
      ${pick.lib ? "" : `<button type="button" class="btn primary" data-act="pick-ok" ${pick.sel.length ? "" : "disabled"}>${pick.replace !== null ? "Substituir" : "Adicionar"}${pick.sel.length ? ` (${pick.sel.length})` : ""}</button>`}</div>`;
  }
  App.inputs["pick-q"] = (el) => { pick.q = el.value; const l = $("pickList"); if (l) l.innerHTML = pickList(); };
  App.inputs["new-name"] = (el) => { pick.newName = el.value; };
  A["pick-group"] = (el) => { pick.group = el.dataset.group; App.refreshSheet(); };
  A["pick-toggle"] = (el) => {
    if (pick.lib) { A["ex-detail"](el); return; }
    const id = el.dataset.id, i = pick.sel.indexOf(id);
    if (pick.replace !== null) pick.sel = i >= 0 ? [] : [id];
    else if (i >= 0) pick.sel.splice(i, 1); else pick.sel.push(id);
    App.refreshSheet();
  };
  A["pick-new"] = () => { pick.creating = true; pick.newName = pick.q; App.refreshSheet(); };
  A["new-cancel"] = () => { pick.creating = false; App.refreshSheet(); };
  A["new-group"] = (el) => { pick.newGroup = el.dataset.group; App.refreshSheet(); };
  A["new-save"] = () => {
    if (pick.editId) {
      const r = EX.save(App.state, pick.editId, pick.newName || "", pick.newGroup);
      if (!r.ok) { App.toast(r.error); return; }
      App.save(); App.closeSheet(); App.render(); App.toast("Exercício atualizado");
      return;
    }
    const r = EX.create(App.state, pick.newName || "", pick.newGroup);
    if (!r.ok) { App.toast(r.error); return; }
    App.save();
    if (!pick.lib) { if (pick.replace !== null) pick.sel = [r.exercise.id]; else pick.sel.push(r.exercise.id); }
    pick.creating = false; pick.q = "";
    if (pick.lib) { App.closeSheet(); App.toast("Exercício criado"); } else App.refreshSheet();
    App.render();
  };
  A["pick-ok"] = () => {
    const a = active(); if (!a || !pick.sel.length) return;
    const blank = () => [{ kg: null, reps: null, type: "n", done: false }];
    if (pick.replace !== null) {
      const e = exById(pick.sel[0]);
      if (e) a.exercises[pick.replace] = { id: e.id, name: e.name, note: "", sets: blank() };
    } else for (const id of pick.sel) { const e = exById(id); if (e) a.exercises.push({ id: e.id, name: e.name, note: "", sets: blank() }); }
    App.save(); App.closeSheet(); redraw();
  };

  /* ---------- Descanso ---------- */
  function startRest(sec) { rest = { endsAt: Date.now() + sec * 1000, total: sec, over: false }; }
  function updateRest() {
    const box = $("rest");
    if (!box) return;
    if (!rest) { box.hidden = true; return; }
    const left = Math.max(0, Math.ceil((rest.endsAt - Date.now()) / 1000));
    box.hidden = false;
    box.classList.toggle("over", rest.over);
    box.querySelector(".rest-time").textContent = rest.over ? "pronto" : App.clock(left);
    box.querySelector(".rest-bar i").style.width = (rest.over ? 100 : Math.min(100, ((rest.total - left) / rest.total) * 100)) + "%";
  }
  A["rest-adj"] = (el) => { if (rest) { rest.endsAt += Number(el.dataset.s) * 1000; rest.total = Math.max(15, rest.total + Number(el.dataset.s)); rest.over = false; updateRest(); } };
  A["rest-skip"] = () => { rest = null; updateRest(); };

  setInterval(() => {
    const a = App.state && active();
    if (a) {
      const t = App.clock(Math.floor((Date.now() - a.startedAt) / 1000));
      document.querySelectorAll(".wk-time").forEach((n) => (n.textContent = t));
    }
    if (rest) {
      if (!rest.over && Date.now() >= rest.endsAt) {
        rest.over = true;
        App.vibrate([220, 100, 220]);
        const mine = rest;
        setTimeout(() => { if (rest === mine) { rest = null; updateRest(); } }, 5000);
      }
      updateRest();
    }
  }, 1000);

  /* ---------- Tela ligada durante o treino ---------- */
  async function requestWake() {
    try {
      if (!wake && App.state.prefs.wakeLock && "wakeLock" in navigator && !document.hidden) {
        wake = await navigator.wakeLock.request("screen");
        wake.addEventListener("release", () => { wake = null; });
      }
    } catch (e) { wake = null; }
  }
  function releaseWake() { try { wake && wake.release(); } catch (e) {} wake = null; }
  document.addEventListener("visibilitychange", () => { if (!document.hidden && App.ui.workoutOpen) requestWake(); });

  /* ---------- Detalhe de exercício ---------- */
  function sparkline(vals) {
    if (vals.length < 2) return "";
    const w = 280, h = 56, max = Math.max(...vals), min = Math.min(...vals), span = max - min || 1;
    const pts = vals.map((v, i) => `${(i / (vals.length - 1)) * (w - 8) + 4},${h - 6 - ((v - min) / span) * (h - 14)}`);
    return `<svg class="spark" viewBox="0 0 ${w} ${h}" role="img" aria-label="Evolução da carga máxima"><polyline points="${pts.join(" ")}"/>${pts.map((p) => `<circle cx="${p.split(",")[0]}" cy="${p.split(",")[1]}" r="3"/>`).join("")}</svg>`;
  }
  A["ex-detail"] = (el) => {
    const id = el.dataset.id;
    App.openSheet(() => {
      const e = exById(id) || { id, name: id, group: "" };
      const h = T.exerciseHistory(App.state, id);
      const best = h.reduce((m, x) => Math.max(m, x.maxKg), 0);
      const chrono = h.slice(0, 12).reverse().map((x) => x.maxKg);
      return `<p class="eyebrow">${esc(e.group)}${e.edited ? " · editado" : e.builtin === false ? " · criado por você" : ""}</p><h2>${esc(e.name)}</h2>
        ${h.length ? `<div class="tiles two"><div class="tile"><b>${best ? fmtKg(best) + " kg" : "—"}</b><span>maior carga</span></div><div class="tile"><b>${h.length}</b><span>${h.length === 1 ? "treino" : "treinos"}</span></div></div>
          ${sparkline(chrono)}
          <p class="label" style="margin-top:16px">Últimos treinos</p>
          ${h.slice(0, 6).map((x) => `<div class="hx"><b>${App.shortDate(x.date)}</b><span>${x.sets.map((s) => `${s.kg ? fmtKg(s.kg) : "—"}×${s.reps || "—"}`).join(" · ")}</span></div>`).join("")}`
          : '<p class="muted" style="margin-top:10px">Ainda não há treinos registrados com este exercício.</p>'}
        <button type="button" class="btn secondary" data-act="ex-edit" data-id="${esc(id)}">Editar nome e grupo</button>
        ${e.edited ? `<button type="button" class="btn secondary" data-act="ex-original" data-id="${esc(id)}">Voltar ao original</button>` : ""}
        <button type="button" class="btn danger" data-act="ex-delete" data-id="${esc(id)}">Excluir exercício</button>
        <button type="button" class="link" data-act="close">Fechar</button>`;
    });
  };
  A["ex-edit"] = (el) => {
    const e = exById(el.dataset.id);
    if (!e) return;
    pick = { q: "", group: "Todos", sel: [], creating: true, newName: e.name, newGroup: e.group, replace: null, lib: true, editId: e.id };
    App.openSheet(pickerHtml, { tall: true });
  };
  A["ex-original"] = (el) => {
    const r = EX.original(App.state, el.dataset.id);
    if (!r.ok) { App.toast(r.error); return; }
    App.save(); App.closeSheet(); App.render(); App.toast("Voltou ao original");
  };
  A["ex-delete"] = (el) => {
    const e = exById(el.dataset.id);
    if (!e || !confirm(`Excluir "${e.name}" da sua lista de exercícios? ${e.builtin ? "Dá para restaurar depois. " : ""}O histórico de treinos continua salvo.`)) return;
    EX.remove(App.state, el.dataset.id); App.save(); App.closeSheet(); App.render(); App.toast("Exercício excluído");
  };
  A["ex-restore"] = () => { const n = EX.restoreHidden(App.state).count; App.save(); App.render(); App.toast(n === 1 ? "1 exercício restaurado" : n + " exercícios restaurados"); };

  /* ---------- Histórico ---------- */
  function workoutDetail(w) {
    const s = T.workoutStats(w);
    const names = { n: "", w: "Aquecimento", f: "Falha", d: "Drop" };
    return `<p class="eyebrow">${esc(App.longDate(w.date))}</p><h2>${esc(w.name)}</h2>
      <div class="tiles"><div class="tile"><b>${s.durationSec ? App.fmtDur(s.durationSec) : "—"}</b><span>duração</span></div><div class="tile"><b>${fmtKg(s.volume)} kg</b><span>volume</span></div><div class="tile"><b>${s.sets}</b><span>séries</span></div></div>
      ${w.exercises.map((e) => `<div class="hx-ex"><b>${esc(e.name)}</b>${e.note ? `<p class="muted small">${esc(e.note)}</p>` : ""}
        ${e.sets.map((x, i) => `<div class="hx"><span class="muted">${i + 1}${names[x.type] ? " · " + names[x.type] : ""}</span><span>${x.kg ? fmtKg(x.kg) + " kg" : "—"} × ${x.reps || "—"}</span></div>`).join("")}</div>`).join("")}
      <button type="button" class="btn secondary" data-act="wk-repeat" data-id="${esc(w.id)}">Repetir este treino</button>
      <button type="button" class="btn danger" data-act="wk-delete" data-id="${esc(w.id)}">Excluir treino</button>
      <button type="button" class="link" data-act="close">Fechar</button>`;
  }
  A["wk-detail"] = (el) => {
    const id = el.dataset.id;
    if (!App.state.workouts.some((w) => w.id === id)) return;
    App.openSheet(() => { const w = App.state.workouts.find((x) => x.id === id); return w ? workoutDetail(w) : ""; });
  };
  A["wk-repeat"] = (el) => {
    const w = App.state.workouts.find((x) => x.id === el.dataset.id);
    if (!w) return;
    if (App.state.active) { App.toast("Já existe um treino em andamento"); return; }
    App.closeSheet(); startWorkout(w.routine, w);
  };
  A["wk-delete"] = (el) => {
    if (!confirm("Excluir este treino do histórico? O check-in do dia não é alterado.")) return;
    App.state.workouts = App.state.workouts.filter((w) => w.id !== el.dataset.id); App.save(); App.closeSheet(); App.render();
  };
  A["hist-more"] = () => { ui.histLimit += 30; App.render(); };

  /* ---------- Renomear treino ---------- */
  let rt = null;
  A["rt-edit"] = (el) => { rt = { key: el.dataset.key, value: App.label(el.dataset.key) }; App.openSheet(rtSheet); const i = document.querySelector('[data-input="rt-name"]'); if (i) { i.focus(); i.select(); } };
  function rtSheet() {
    const own = (App.state.customRoutines || []).some((r) => r.key === rt.key);
    const renamed = !own && !!App.state.routineNames[rt.key];
    return `<p class="eyebrow">${own ? "Treino criado por você" : "Treino que já vinha pronto"}</p><h2>Editar treino</h2>
      <label class="field"><span>Nome do treino</span><input type="text" data-input="rt-name" value="${esc(rt.value)}" maxlength="${T.NAME_MAX}" autocomplete="off" aria-label="Nome do treino"></label>
      <p class="muted small" style="margin-top:8px">${own ? "" : "Nome original: " + esc(rt.key) + ". "}O novo nome vale em todo o site, inclusive nos treinos que você já registrou.</p>
      <button type="button" class="btn primary" data-act="rt-save">Salvar nome</button>
      ${renamed ? '<button type="button" class="btn secondary" data-act="rt-reset">Voltar ao nome original</button>' : ""}
      <button type="button" class="btn danger" data-act="rt-delete">Excluir este treino</button>
      <button type="button" class="link" data-act="close">Cancelar</button>`;
  }
  App.inputs["rt-name"] = (el) => { rt.value = el.value; };
  A["rt-save"] = () => {
    const r = T.renameRoutine(App.state, rt.key, rt.value);
    if (!r.ok) { App.toast(r.error); return; }
    App.save(); App.closeSheet(); App.render(); App.toast("Nome atualizado");
  };
  A["rt-reset"] = () => { T.renameRoutine(App.state, rt.key, ""); App.save(); App.closeSheet(); App.render(); App.toast("Nome original restaurado"); };

  A["rt-restore"] = () => {
    const n = T.restoreDefaultRoutines(App.state).count;
    App.save(); App.render(); App.toast(n === 1 ? "1 treino padrão restaurado" : n + " treinos padrão restaurados");
  };
  A["rt-delete"] = () => {
    if (!confirm("Excluir este treino? O histórico continua salvo e os dias já marcados viram \"Outro\" com o nome dele. Se ele estava na rotina semanal, o dia vira descanso. Dá para criar de novo ou restaurar os treinos padrão depois.")) return;
    const r = T.deleteRoutine(App.state, rt.key);
    if (!r.ok) { App.toast(r.error); return; }
    App.save(); App.closeSheet(); App.render(); App.toast("Treino excluído");
  };

  /* ---------- Criar treino próprio ---------- */
  const WD_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  let nr = null; // { name, days: [bool × 7] }
  A["rt-new"] = () => { nr = { name: "", days: [false, false, false, false, false, false, false] }; App.openSheet(nrSheet); };
  function nrSheet() {
    return `<p class="eyebrow">Meus treinos</p><h2>Novo treino</h2>
      <p class="muted small" style="margin-top:6px">Ele fica fixo na lista, aparece na escolha do treino de Hoje e começa já com a opção de registrar séries.</p>
      <label class="field"><span>Nome do treino</span><input type="text" data-input="nr-name" value="${esc(nr.name)}" maxlength="${T.NAME_MAX}" placeholder="Ex.: Ombro e core, Full body" autocomplete="off"></label>
      <p class="label" style="margin:18px 0 6px">Encaixar na rotina da semana (opcional)</p>
      <div class="chips" role="group" aria-label="Dias da semana">${WD_SHORT.map((l, i) => `<button type="button" class="chip" data-act="nr-day" data-i="${i}" aria-pressed="${nr.days[i]}">${l}</button>`).join("")}</div>
      <p class="muted small" style="margin-top:8px">Os dias marcados passam a ter este treino como o planejado (no lugar do que estava). Dá para mudar depois em Progresso › Metas › plano.</p>
      <button type="button" class="btn primary" data-act="nr-save">Criar treino</button>
      <button type="button" class="link" data-act="close">Cancelar</button>`;
  }
  App.inputs["nr-name"] = (el) => { nr.name = el.value; };
  A["nr-day"] = (el) => { const i = Number(el.dataset.i); nr.days[i] = !nr.days[i]; App.refreshSheet(); };
  A["nr-save"] = () => {
    const r = T.addRoutine(App.state, nr.name);
    if (!r.ok) { App.toast(r.error); return; }
    nr.days.forEach((on, i) => { if (on) App.state.schedule[i] = { type: r.key, time: App.state.schedule[i].time, desc: "" }; });
    App.save(); App.closeSheet(); App.render(); App.toast("Treino criado");
  };

  /* ---------- Meus cardios (mesmo layout de "Meus treinos") ---------- */
  function cardioOptions() {
    const kinds = T.cardioKinds();
    const opts = kinds.filter((k) => k !== "Outro").map((k) => ({ kind: k, name: "", key: k, label: App.label(k), own: false }));
    for (const n of App.state.savedActivities) opts.push({ kind: "Outro", name: n, key: "act:" + n, label: n, own: true });
    if (kinds.includes("Outro")) opts.push({ kind: "Outro", name: "", key: "Outro", label: App.label("Outro"), own: false });
    return opts;
  }
  const lastCardio = (o) => {
    const saved = App.state.savedActivities;
    const list = App.state.cardio.filter((c) => c.kind === o.kind && (o.own ? c.name === o.name : o.kind !== "Outro" || !saved.includes(c.name)));
    return list[list.length - 1] || null;
  };
  let ck = null; // { kind, name, value }
  A["ck-edit"] = (el) => { ck = { kind: el.dataset.kind, name: el.dataset.name || "", value: el.dataset.name || App.label(el.dataset.kind) }; App.openSheet(ckSheet); const i = document.querySelector('[data-input="ck-name"]'); if (i) { i.focus(); i.select(); } };
  function ckSheet() {
    const own = !!ck.name, renamed = !own && !!App.state.routineNames[ck.kind];
    return `<p class="eyebrow">${own ? "Cardio criado por você" : "Cardio que já vinha pronto"}</p><h2>Editar cardio</h2>
      <label class="field"><span>Nome do cardio</span><input type="text" data-input="ck-name" value="${esc(ck.value)}" maxlength="40" autocomplete="off" aria-label="Nome do cardio"></label>
      <p class="muted small" style="margin-top:8px">${own ? "" : "Nome original: " + esc(ck.kind) + ". "}O novo nome vale em todo o site, inclusive no que você já registrou.${!own && ck.kind === "Outro" ? " Neste cardio você escreve o nome da atividade na hora de registrar." : ""}</p>
      <button type="button" class="btn primary" data-act="ck-save">Salvar nome</button>
      ${renamed ? '<button type="button" class="btn secondary" data-act="ck-reset">Voltar ao nome original</button>' : ""}
      <button type="button" class="btn danger" data-act="ck-delete">Excluir este cardio</button>
      <button type="button" class="link" data-act="close">Cancelar</button>`;
  }
  App.inputs["ck-name"] = (el) => { ck.value = el.value; };
  A["ck-save"] = () => {
    const r = ck.name ? T.renameActivity(App.state, ck.name, ck.value) : T.renameRoutine(App.state, ck.kind, ck.value);
    if (!r.ok) { App.toast(r.error); return; }
    App.save(); App.closeSheet(); App.render(); App.toast("Nome atualizado");
  };
  A["ck-reset"] = () => { T.renameRoutine(App.state, ck.kind, ""); App.save(); App.closeSheet(); App.render(); App.toast("Nome original restaurado"); };
  A["ck-delete"] = () => {
    if (!confirm(ck.name ? "Excluir este cardio? O que você já registrou continua salvo." : "Excluir este cardio? O histórico continua salvo, e se ele estava na rotina da semana o dia vira descanso. Dá para restaurar depois.")) return;
    const r = ck.name ? T.deleteActivity(App.state, ck.name) : T.deleteCardioKind(App.state, ck.kind);
    if (!r.ok) { App.toast(r.error); return; }
    App.save(); App.closeSheet(); App.render(); App.toast("Cardio excluído");
  };
  A["ck-restore"] = () => { const n = T.restoreCardioKinds(App.state).count; App.save(); App.render(); App.toast(n === 1 ? "1 cardio restaurado" : n + " cardios restaurados"); };
  let ckn = "";
  A["ck-new"] = () => { ckn = ""; App.openSheet(() => `<p class="eyebrow">Meus cardios</p><h2>Novo cardio</h2>
    <p class="muted small" style="margin-top:6px">Natação, jiu-jitsu, caminhada… Ele fica fixo na lista e aparece na escolha do treino de Hoje.</p>
    <label class="field"><span>Nome do cardio</span><input type="text" data-input="ckn-name" value="${esc(ckn)}" maxlength="40" placeholder="Ex.: Natação" autocomplete="off"></label>
    <button type="button" class="btn primary" data-act="ckn-save">Criar cardio</button><button type="button" class="link" data-act="close">Cancelar</button>`); };
  App.inputs["ckn-name"] = (el) => { ckn = el.value; };
  A["ckn-save"] = () => { const r = T.addActivity(App.state, ckn); if (!r.ok) { App.toast(r.error); return; } App.save(); App.closeSheet(); App.render(); App.toast("Cardio criado"); };

  /* ---------- Cardio ---------- */
  let cd = null;
  function openCardio(init) {
    cd = { id: null, date: App.today(), kind: "HYROX", name: "", minutes: "", km: "", note: "", ...init };
    App.openSheet(cardioSheet);
  }
  A["cd-new"] = (el) => openCardio({ kind: T.CARDIO_KINDS.includes(el.dataset.kind) ? el.dataset.kind : "HYROX", name: el.dataset.name || "", date: T.isValidDate(el.dataset.date) && el.dataset.date <= App.today() ? el.dataset.date : App.today() });
  const cdSel = (o) => cd.kind === o.kind && (o.kind !== "Outro" || (o.own ? cd.name === o.name : !App.state.savedActivities.includes(cd.name)));
  function cardioChips() {
    const opts = cardioOptions();
    if (!opts.some(cdSel)) opts.unshift({ kind: cd.kind, name: cd.name, own: !!cd.name, label: cd.kind === "Outro" ? cd.name || App.label("Outro") : App.label(cd.kind) });
    return opts.map((o) => `<button type="button" class="chip" data-act="cd-kind" data-kind="${esc(o.kind)}" data-name="${esc(o.name)}" aria-pressed="${cdSel(o)}">${esc(o.label)}</button>`).join("");
  }
  function cardioSheet() {
    return `<p class="eyebrow">Cardio</p><h2>${cd.id ? "Editar cardio" : "Registrar cardio"}</h2>
      <div class="chips" role="group" aria-label="Tipo de cardio">${cardioChips()}</div>
      ${cd.kind === "Outro" && !App.state.savedActivities.includes(cd.name) ? `<label class="field"><span>Nome da atividade</span><input type="text" id="cdName" data-input="cd-name" value="${esc(cd.name)}" maxlength="40" placeholder="Ex.: Natação, Jiu-jitsu, Caminhada" autocomplete="off"></label>` : ""}
      <label class="field"><span>Data</span><input type="date" data-change="cd-date" value="${cd.date}" max="${App.today()}" min="2020-01-01"></label>
      <div class="two-col"><label class="field"><span>Duração (min)</span><input type="text" inputmode="numeric" autocomplete="off" data-input="cd-min" value="${esc(cd.minutes)}" placeholder="ex.: 55"></label>
      <label class="field"><span>Distância (km)</span><input type="text" inputmode="decimal" autocomplete="off" data-input="cd-km" value="${esc(cd.km)}" placeholder="opcional"></label></div>
      <label class="field"><span>Anotação</span><textarea class="meal-text" data-input="cd-note" maxlength="300" rows="2" placeholder="Como foi? (opcional)">${esc(cd.note)}</textarea></label>
      <button type="button" class="btn primary" data-act="cd-save">Salvar cardio</button>
      ${cd.id ? '<button type="button" class="btn danger" data-act="cd-delete" data-id="' + esc(cd.id) + '">Excluir este cardio</button>' : ""}
      <button type="button" class="link" data-act="close">Cancelar</button>`;
  }
  A["cd-kind"] = (el) => { const generic = cd.kind === "Outro" && !App.state.savedActivities.includes(cd.name); cd.kind = el.dataset.kind; cd.name = el.dataset.name || (el.dataset.kind === "Outro" && generic ? cd.name : ""); App.refreshSheet(); const i = $("cdName"); if (i) i.focus(); };
  App.inputs["cd-name"] = (el) => { cd.name = el.value.slice(0, 40); };
  App.changes["cd-date"] = (el) => { if (T.isValidDate(el.value) && el.value <= App.today()) cd.date = el.value; };
  App.inputs["cd-min"] = (el) => { cd.minutes = el.value; };
  App.inputs["cd-km"] = (el) => { cd.km = el.value; };
  App.inputs["cd-note"] = (el) => { cd.note = el.value; };
  A["cd-save"] = () => {
    if (!T.isValidDate(cd.date) || cd.date > App.today()) { App.toast("Escolha uma data válida"); return; }
    if (cd.kind === "Outro" && !cd.name.trim()) { App.toast("Escreva o nome da atividade"); return; }
    const m = parseNum(cd.minutes, 1440), k = parseNum(cd.km, 1000);
    const entry = { id: cd.id || "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), date: cd.date, kind: cd.kind, name: cd.kind === "Outro" ? cd.name.trim().slice(0, 40) : "",
      minutes: m ? Math.round(m) : null, km: k || null, note: String(cd.note || "").slice(0, 300) };
    const st = App.state, i = st.cardio.findIndex((c) => c.id === entry.id);
    if (i >= 0) st.cardio[i] = entry; else st.cardio.push(entry);
    st.cardio.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0));
    const checked = i < 0 && App.autoCheckin(entry.date, entry.kind, entry.name);
    App.save(); App.closeSheet(); App.render();
    App.toast(checked ? "Cardio registrado e dia marcado como treino feito" : "Cardio salvo");
  };
  const cardioName = (c) => (c.kind === "Outro" && c.name ? c.name : App.label(c.kind));
  function cardioText(c) { return [c.minutes ? c.minutes + " min" : "", c.km ? fmtKg(c.km) + " km" : ""].filter(Boolean).join(" · "); }
  A["cd-detail"] = (el) => {
    const id = el.dataset.id;
    if (!App.state.cardio.some((c) => c.id === id)) return;
    App.openSheet(() => {
      const c = App.state.cardio.find((x) => x.id === id);
      if (!c) return "";
      return `<p class="eyebrow">${esc(App.longDate(c.date))}</p><h2>Cardio · ${esc(cardioName(c))}</h2>
        <div class="tiles two"><div class="tile"><b>${c.minutes ? c.minutes + " min" : "—"}</b><span>duração</span></div><div class="tile"><b>${c.km ? fmtKg(c.km) + " km" : "—"}</b><span>distância</span></div></div>
        ${c.note ? `<p style="margin-top:14px">${esc(c.note)}</p>` : ""}
        <button type="button" class="btn secondary" data-act="cd-edit" data-id="${esc(c.id)}">Editar</button>
        <button type="button" class="btn danger" data-act="cd-delete" data-id="${esc(c.id)}">Excluir</button>
        <button type="button" class="link" data-act="close">Fechar</button>`;
    });
  };
  A["cd-edit"] = (el) => {
    const c = App.state.cardio.find((x) => x.id === el.dataset.id);
    if (c) openCardio({ id: c.id, date: c.date, kind: c.kind, name: c.name || "", minutes: c.minutes === null ? "" : String(c.minutes), km: c.km === null ? "" : fmtKg(c.km), note: c.note });
  };
  A["cd-delete"] = (el) => {
    if (!confirm("Excluir este cardio do histórico? O check-in do dia não é alterado.")) return;
    App.state.cardio = App.state.cardio.filter((c) => c.id !== el.dataset.id);
    App.save(); App.closeSheet(); App.render();
  };

  /* ---------- Aba Treino: Treinar | Histórico | Exercícios ---------- */
  const PENCIL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/></svg>';
  const SEG = [["home", "Treinar"], ["hist", "Histórico"], ["lib", "Exercícios"]];
  const segHtml = () => `<div class="seg" role="tablist" aria-label="Seção do treino">${SEG.map(([v, l]) => `<button type="button" role="tab" data-act="tr-view" data-view="${v}" aria-selected="${ui.view === v}">${l}</button>`).join("")}</div>`;
  A["tr-view"] = (el) => { ui.view = SEG.some(([v]) => v === el.dataset.view) ? el.dataset.view : "home"; App.render(); window.scrollTo(0, 0); };
  A["tr-lib"] = () => A["tr-view"]({ dataset: { view: "lib" } });
  A["tr-home"] = () => A["tr-view"]({ dataset: { view: "home" } });

  // treinos de academia + cardios, do mais recente para o mais antigo
  const histItemsAll = () => App.state.workouts.map((w) => ({ kind: "wk", date: w.date, order: w.startedAt, w }))
    .concat(App.state.cardio.map((c, i) => ({ kind: "cd", date: c.date, order: i, c })))
    .sort((x, y) => (x.date === y.date ? y.order - x.order : x.date < y.date ? 1 : -1));
  function histRow(it) {
    if (it.kind === "cd") { const c = it.c; return `<button type="button" class="hist" data-act="cd-detail" data-id="${esc(c.id)}">
      <span><b>${esc(cardioName(c))} <em class="tag">cardio</em></b><i>${esc(App.longDate(c.date))}</i></span><span class="hist-s">${esc(cardioText(c) || "sem detalhes")}</span></button>`; }
    const w = it.w, s2 = T.workoutStats(w);
    return `<button type="button" class="hist" data-act="wk-detail" data-id="${esc(w.id)}">
      <span><b>${esc(w.name)}</b><i>${esc(App.longDate(w.date))}</i></span><span class="hist-s">${s2.durationSec ? App.fmtDur(s2.durationSec) + " · " : ""}${fmtKg(s2.volume)} kg · ${s2.sets} séries</span></button>`;
  }

  function homeView() {
    const st = App.state, t = App.today(), a = st.active;
    const wkStart = T.addDays(t, -T.dow(t)), wkEnd = T.addDays(wkStart, 6);
    const inWeek = (x) => x.date >= wkStart && x.date <= wkEnd;
    const week = st.workouts.filter(inWeek), weekCardio = st.cardio.filter(inWeek);
    const wt = week.reduce((acc, w) => { const s2 = T.workoutStats(w); acc.v += s2.volume; acc.s += s2.sets; return acc; }, { v: 0, s: 0 });
    const planned = T.planned(t), items = histItemsAll();
    const routine = (type) => {
      const last = T.lastWorkoutFor(st, type);
      const isToday = planned.gym && planned.type === type;
      return `<div class="routine-row"><button type="button" class="routine${isToday ? " today" : ""}" data-act="wk-start" data-key="${esc(type)}">
        <span><b>${esc(App.label(type))}${isToday ? " <em>hoje</em>" : ""}</b><i>${last ? `último: ${App.shortDate(last.date)} · ${last.exercises.length} ${last.exercises.length === 1 ? "exercício" : "exercícios"}` : "ainda não registrado"}</i></span><u>Iniciar</u></button>
        <button type="button" class="icon-btn" data-act="rt-edit" data-key="${esc(type)}" aria-label="Editar nome de ${esc(App.label(type))}">${PENCIL}</button></div>`;
    };
    const cardioRow = (o) => {
      const last = lastCardio(o);
      const sub = last ? `último: ${App.shortDate(last.date)}${last.minutes ? " · " + last.minutes + " min" : ""}` : o.kind === "Outro" && !o.own ? "você escreve o nome ao registrar" : "ainda não registrado";
      return `<div class="routine-row"><button type="button" class="routine" data-act="cd-new" data-kind="${esc(o.kind)}" data-name="${esc(o.name)}">
        <span><b>${esc(o.label)}</b><i>${esc(sub)}</i></span><u>Registrar</u></button>
        <button type="button" class="icon-btn" data-act="ck-edit" data-kind="${esc(o.kind)}" data-name="${esc(o.name)}" aria-label="Editar ${esc(o.label)}">${PENCIL}</button></div>`;
    };
    const cardios = cardioOptions();
    return `${a ? `<section class="card live"><p class="label">Treino em andamento</p><div class="row"><div><h2>${esc(a.name)}</h2><p class="muted small"><span class="wk-time">${App.clock(Math.floor((Date.now() - a.startedAt) / 1000))}</span> · ${a.exercises.length} ${a.exercises.length === 1 ? "exercício" : "exercícios"}</p></div>
        <button type="button" class="btn-sm primary" data-act="wk-open">Continuar</button></div></section>` : `<section class="card"><p class="label">Iniciar treino</p>
        <button type="button" class="btn primary" style="margin-top:0" data-act="wk-start" data-key="">+ Treino vazio</button>
        <p class="label" style="margin-top:20px">Meus treinos</p><div class="routines">${T.gymTypes().map(routine).join("") || '<p class="muted small">Você não tem treinos na lista. Crie um novo abaixo.</p>'}</div>
        <button type="button" class="btn secondary" data-act="rt-new" style="margin-top:10px">+ Novo treino</button>
        ${st.removedRoutines.length ? '<button type="button" class="link-inline" data-act="rt-restore" style="margin-top:6px">Restaurar treinos padrão excluídos (' + st.removedRoutines.length + ")</button>" : ""}
        <p class="muted small" style="margin-top:10px">Toque no lápis para mudar o nome, excluir ou criar o seu. Ao iniciar, os exercícios da última vez já vêm preenchidos, com as cargas anteriores como referência.</p></section>`}
      <section class="card"><p class="label">Meus cardios</p>
        <div class="routines">${cardios.map(cardioRow).join("") || '<p class="muted small">Você não tem cardios na lista. Crie um novo abaixo.</p>'}</div>
        <button type="button" class="btn secondary" data-act="ck-new" style="margin-top:10px">+ Novo cardio</button>
        ${st.removedCardios.length ? '<button type="button" class="link-inline" data-act="ck-restore" style="margin-top:6px">Restaurar cardios padrão excluídos (' + st.removedCardios.length + ")</button>" : ""}
        <p class="muted small" style="margin-top:10px">Registre tempo e distância. O dia conta como treino feito. Toque no lápis para mudar o nome ou excluir.</p></section>
      <section class="card"><p class="label">Esta semana</p><div class="tiles">
        <div class="tile"><b>${week.length}</b><span>${week.length === 1 ? "treino de academia" : "treinos de academia"}</span></div>
        <div class="tile"><b>${weekCardio.length}</b><span>${weekCardio.length === 1 ? "cardio" : "cardios"}</span></div>
        <div class="tile"><b>${fmtKg(wt.v)}</b><span>kg de volume</span></div></div></section>
      <section class="card"><div class="row"><p class="label" style="margin:0">Últimos treinos</p><button type="button" class="link-inline" data-act="tr-view" data-view="hist">Ver histórico completo ›</button></div>
        ${items.length ? items.slice(0, 3).map(histRow).join("") : '<p class="muted small" style="margin-top:10px">Seus treinos e cardios aparecem aqui e ficam salvos no histórico.</p>'}</section>`;
  }

  /* ---------- Histórico completo ---------- */
  const haystack = (it) => (it.kind === "wk" ? [it.w.name, ...it.w.exercises.map((e) => e.name)] : [cardioName(it.c), it.c.note]).join(" ").toLowerCase();
  function histHtml() {
    const q = ui.hq.trim().toLowerCase();
    const items = histItemsAll().filter((it) => (ui.hf === "all" || (ui.hf === "gym" ? it.kind === "wk" : it.kind === "cd")) && (!q || haystack(it).includes(q)));
    if (!items.length) return '<p class="muted small" style="margin-top:14px">Nada encontrado.</p>';
    const groups = {};
    for (const it of items) {
      const g = groups[it.date.slice(0, 7)] || (groups[it.date.slice(0, 7)] = { w: 0, c: 0, v: 0 });
      if (it.kind === "wk") { g.w++; g.v += T.workoutStats(it.w).volume; } else g.c++;
    }
    let out = "", shown = 0, last = "";
    for (const it of items) {
      if (shown >= ui.histLimit) break;
      const ym = it.date.slice(0, 7);
      if (ym !== last) {
        const g = groups[ym], [y, m] = ym.split("-");
        out += `<div class="hist-month"><b>${App.MONTHS[Number(m) - 1]} de ${y}</b><span>${[g.w ? `${g.w} ${g.w === 1 ? "treino" : "treinos"} · ${fmtKg(g.v)} kg` : "", g.c ? `${g.c} ${g.c === 1 ? "cardio" : "cardios"}` : ""].filter(Boolean).join(" · ")}</span></div>`;
        last = ym;
      }
      out += histRow(it); shown++;
    }
    if (items.length > shown) out += `<button type="button" class="link" data-act="hist-more">Mostrar mais (${items.length - shown})</button>`;
    return out;
  }
  function histView() {
    const total = App.state.workouts.length + App.state.cardio.length;
    return `<section class="card"><div class="row"><p class="label" style="margin:0">Histórico</p><span class="muted small">${total} ${total === 1 ? "registro" : "registros"} salvos neste aparelho</span></div>
      <input class="search" type="search" data-input="hist-q" placeholder="Buscar por treino, exercício ou cardio" value="${esc(ui.hq)}" aria-label="Buscar no histórico" autocomplete="off" style="margin-top:12px">
      <div class="chips" role="group" aria-label="Filtro" style="margin-top:10px">${[["all", "Tudo"], ["gym", "Academia"], ["cardio", "Cardio"]].map(([v, l]) => `<button type="button" class="chip" data-act="hist-f" data-f="${v}" aria-pressed="${ui.hf === v}">${l}</button>`).join("")}</div>
      <div id="histList">${histHtml()}</div></section>`;
  }
  A["hist-f"] = (el) => { ui.hf = el.dataset.f; ui.histLimit = 30; App.render(); };
  App.inputs["hist-q"] = (el) => { ui.hq = el.value; ui.histLimit = 30; const l = $("histList"); if (l) l.innerHTML = histHtml(); };

  /* ---------- Exercícios (todos editáveis) ---------- */
  function libView() {
    const q = ui.libQ.trim().toLowerCase();
    const list = allExercises().filter((e) => (ui.libGroup === "Todos" || e.group === ui.libGroup) && (!q || e.name.toLowerCase().includes(q)));
    const hidden = App.state.hiddenExercises.length;
    return `<button type="button" class="btn primary" data-act="lib-new" style="margin-top:0">+ Novo exercício</button>
      <input class="search" type="search" data-input="lib-q" placeholder="Buscar exercício" value="${esc(ui.libQ)}" aria-label="Buscar exercício" autocomplete="off" style="margin-top:12px">
      <div class="chips scroll" style="margin:10px 0 12px">${["Todos", ...EX.GROUPS].map((g) => `<button type="button" class="chip" data-act="lib-group" data-group="${g}" aria-pressed="${ui.libGroup === g}">${g}</button>`).join("")}</div>
      <section class="card flush" id="libList">${libList(list)}</section>
      <p class="muted small" style="padding:0 4px">Toque em um exercício para ver o histórico, editar o nome e o grupo muscular, ou excluir. Isso vale também para os que já vinham prontos.</p>
      ${hidden ? `<button type="button" class="link-inline" data-act="ex-restore">Restaurar exercícios excluídos (${hidden})</button>` : ""}`;
  }
  function libList(list) {
    return list.length ? list.map((e) => `<button type="button" class="pick-row" data-act="ex-detail" data-id="${esc(e.id)}"><span><b>${esc(e.name)}</b><i>${esc(e.group)}${e.edited ? " · editado" : ""}${e.builtin === false ? " · criado por você" : ""}</i></span></button>`).join("")
      : '<p class="muted center" style="padding:24px 0">Nenhum exercício encontrado. Toque em “Novo exercício” para criar.</p>';
  }
  A["lib-group"] = (el) => { ui.libGroup = el.dataset.group; App.render(); };
  A["lib-new"] = () => openPicker({ creating: true, lib: true });
  App.inputs["lib-q"] = (el) => {
    ui.libQ = el.value;
    const q = ui.libQ.trim().toLowerCase();
    const l = $("libList");
    if (l) l.innerHTML = libList(allExercises().filter((e) => (ui.libGroup === "Todos" || e.group === ui.libGroup) && (!q || e.name.toLowerCase().includes(q))));
  };

  App.views.treino = () => `<header class="top"><p class="eyebrow">Séries, cargas, cardio e histórico</p><h1>Treino</h1></header>${segHtml()}${ui.view === "lib" ? libView() : ui.view === "hist" ? histView() : homeView()}`;
})();
