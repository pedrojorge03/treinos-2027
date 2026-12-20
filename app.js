/* Núcleo do app: estado, abas, telas Hoje / Progresso / Ajustes e janelas (sheets). Treino e Dieta ficam em módulos próprios. */
(function () {
  "use strict";
  const T = window.Treinos;
  const App = (window.App = { T, actions: {}, inputs: {}, changes: {}, views: {}, ui: { tab: "hoje", prog: "estatisticas", workoutOpen: false, sheet: null, sel: null, strip: null } });
  let currentState = null;
  const A = App.actions;
  Object.defineProperty(App, "state", { enumerable: true, get: () => currentState, set: (v) => { currentState = v; T.use(v); } });

  const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const WEEKDAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
  const WD_LETTER = ["D", "S", "T", "Q", "Q", "S", "S"];
  const TABS = ["hoje", "agenda", "treino", "dieta", "progresso", "ajustes"];

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num1 = (n) => n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const num0 = (n) => Math.round(n).toLocaleString("pt-BR");
  const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const longDate = (s) => { const d = T.parse(s); return `${WEEKDAYS[d.getDay()]}, ${d.getDate()} de ${MONTHS[d.getMonth()]}`; };
  const shortDate = (s) => { const d = T.parse(s); return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`; };
  const brDate = (s) => s.split("-").reverse().join("/");
  Object.assign(App, { MONTHS, WEEKDAYS, WD_LETTER, esc, num1, num0, CHECK, longDate, shortDate, brDate });

  const $ = (id) => document.getElementById(id);
  const view = $("view"), sheetEl = $("sheet"), banner = $("banner"), toastEl = $("toast");

  /* ---------- Modo (real / teste / demonstração por URL) ---------- */
  const META_KEY = "treinos2027:meta";
  const demoParam = (() => { const p = new URLSearchParams(location.search).get("hoje"); return p && T.isValidDate(p) ? p : null; })();
  function readMeta() {
    try {
      const m = JSON.parse(localStorage.getItem(META_KEY) || "null");
      return { teste: !!(m && m.teste), hoje: m && T.isValidDate(m.hoje) && m.hoje >= T.MIN_DATE ? m.hoje : null };
    } catch (e) { return { teste: false, hoje: null }; }
  }
  App.meta = readMeta();
  App.isTest = () => !!demoParam || App.meta.teste;
  App.keyName = () => (demoParam ? "treinos2027:demo" : App.meta.teste ? "treinos2027:teste" : "treinos2027:v1");
  App.realToday = () => T.fmt(new Date());
  App.today = () => demoParam || (App.meta.teste && App.meta.hoje ? App.meta.hoje : App.realToday());

  /* ---------- Armazenamento ---------- */
  let storageOk = true;
  function load() {
    try {
      const raw = localStorage.getItem(App.keyName());
      if (raw) return T.normalizeState(JSON.parse(raw));
    } catch (e) { if (e && e.name === "SecurityError") storageOk = false; }
    return T.normalizeState({});
  }
  let saveTimer = null;
  function save() {
    clearTimeout(saveTimer); saveTimer = null;
    try { localStorage.setItem(App.keyName(), JSON.stringify(App.state)); }
    catch (e) { storageOk = false; renderBanner(); }
  }
  App.save = save;
  App.saveSoon = () => { clearTimeout(saveTimer); saveTimer = setTimeout(save, 350); };
  const flush = () => { if (saveTimer) save(); };
  addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", () => { if (document.hidden) flush(); });

  // PDF original do plano alimentar (IndexedDB; um por modo)
  const idb = (mode, fn) => new Promise((resolve) => {
    try {
      const rq = indexedDB.open("treinos2027", 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore("pdf");
      rq.onerror = () => resolve(null);
      rq.onsuccess = () => {
        const tx = rq.result.transaction("pdf", mode);
        const r = fn(tx.objectStore("pdf"));
        tx.oncomplete = () => resolve(r && "result" in r ? r.result : null);
        tx.onerror = () => resolve(null);
      };
    } catch (e) { resolve(null); }
  });
  App.pdfStore = {
    put: (blob, key) => idb("readwrite", (s) => s.put(blob, key || App.keyName())),
    get: (key) => idb("readonly", (s) => s.get(key || App.keyName())),
    del: (key) => idb("readwrite", (s) => s.delete(key || App.keyName())),
  };

  /* ---------- Camadas (janelas) e botão voltar do celular ---------- */
  const H = { depth: 0, skip: 0 };
  function pushLayer() { try { history.pushState({ layer: true }, ""); H.depth++; } catch (e) {} }
  function popLayer() { if (H.depth > 0) { H.depth--; H.skip++; try { history.back(); } catch (e) { H.skip--; } } }
  addEventListener("popstate", () => {
    if (H.skip > 0) { H.skip--; return; }
    if (H.depth > 0) { H.depth--; App.closeTopLayer(true); }
  });
  App.closeTopLayer = (fromPop) => {
    if (App.ui.sheet) { App.ui.sheet = null; renderSheet(); if (!fromPop) popLayer(); }
    else if (App.ui.workoutOpen) { App.ui.workoutOpen = false; App.render(); if (!fromPop) popLayer(); }
  };
  App.setWorkoutOpen = (open) => {
    if (open === App.ui.workoutOpen) return;
    App.ui.workoutOpen = open;
    if (open) pushLayer(); else popLayer();
    App.render();
  };

  App.openSheet = (fn, opts) => {
    const wasOpen = !!App.ui.sheet;
    App.ui.sheet = { fn, tall: !!(opts && opts.tall) };
    if (!wasOpen) pushLayer();
    renderSheet();
  };
  App.closeSheet = () => { if (!App.ui.sheet) return; App.ui.sheet = null; renderSheet(); popLayer(); };
  App.refreshSheet = () => renderSheet();
  function renderSheet() {
    const s = App.ui.sheet;
    if (!s) { sheetEl.hidden = true; sheetEl.innerHTML = ""; return; }
    const prev = sheetEl.querySelector(".panel");
    const top = prev ? prev.scrollTop : 0;
    sheetEl.hidden = false;
    sheetEl.innerHTML = `<div class="panel${s.tall ? " tall" : ""}" role="dialog" aria-modal="true"><div class="grab"></div>${s.fn()}</div>`;
    const panel = sheetEl.querySelector(".panel");
    if (prev) panel.scrollTop = top;
  }

  let toastTimer = null;
  App.toast = (msg) => {
    toastEl.textContent = msg; toastEl.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2600);
  };

  /* ---------- Nomes editáveis dos treinos ---------- */
  App.label = (type) => T.label(App.state, type);
  App.planName = (date) => T.planned(date).name;
  const planName = () => esc(T.plan().name);

  /* ---------- Preferências ---------- */
  App.vibrate = (p) => { try { if (App.state.prefs.vibrate && navigator.vibrate) navigator.vibrate(p); } catch (e) {} };
  App.holiday = (date) => (App.state.prefs.showHolidays && window.Holidays ? window.Holidays.on(date, { df: App.state.prefs.holidaysDF }) : null);
  App.shown = (key) => !App.state.prefs.hide[key];
  App.kcalOn = () => App.state.prefs.showCalories;

  /* ---------- Atalhos de dados ---------- */
  App.canPlan = (date) => T.isValidDate(date) && date >= T.MIN_DATE && date <= "2100-12-31";
  App.canEdit = (date) => T.isValidDate(date) && date >= T.MIN_DATE && date <= App.today(); // fora do plano de 2027 também vale (só não conta na meta)
  function toggleDay(date) {
    const st = App.state;
    if (!App.canEdit(date)) return;
    if (st.days[date]) delete st.days[date];
    else {
      st.days[date] = { type: T.isType(T.planned(date).type) ? T.planned(date).type : "Outro", label: "", note: "" };
      App.vibrate(18);
    }
    save();
    if (!st.days[date] && App.ui.sheet) App.closeSheet();
    App.render();
  }
  // Marca o dia como treinado (usado quando um treino é finalizado). Só dentro do plano.
  App.autoCheckin = (date, hint, label) => {
    const st = App.state;
    if (!App.canEdit(date) || st.days[date]) return false;
    const pt = T.planned(date).type;
    const type = T.isType(hint) ? hint : T.isType(pt) ? pt : "Outro";
    st.days[date] = { type, label: type === "Outro" ? String(label || "").slice(0, 40) : "", note: "" };
    return true;
  };

  /* ---------- Escolher o treino do dia ---------- */
  const OTHER = "Outro";
  let tp = null; // { date, type, label }
  App.dayLabel = (e) => T.activityName(App.state, e.type, e.label);
  function recentLabels() {
    const st = App.state, seen = [];
    const add = (x) => { x = (x || "").trim(); if (x && !seen.includes(x)) seen.push(x); };
    Object.keys(st.days).sort().reverse().forEach((k) => add(st.days[k].label));
    st.cardio.slice().reverse().forEach((c) => add(c.name));
    return seen.slice(0, 6);
  }
  const canSaveActivity = () => !!tp.label.trim() && App.state.savedActivities.length < 20 && !App.state.savedActivities.some((n) => n.toLowerCase() === tp.label.trim().toLowerCase());
  App.openTrainPicker = (date, mode) => {
    mode = mode === "plan" ? "plan" : "done";
    if (mode === "done" ? !App.canEdit(date) : !App.canPlan(date)) return;
    const e = App.state.days[date], p = T.planned(date);
    if (mode === "plan") tp = { date, mode, type: p.type, label: p.type === OTHER ? p.desc : "" };
    else tp = { date, mode, type: e ? e.type : p.rest ? T.gymTypes()[0] : p.type, label: e ? e.label || "" : "" };
    App.openSheet(trainPickerSheet);
  };
  function trainPickerSheet() {
    const p = T.planned(tp.date), e = App.state.days[tp.date];
    const row = (type) => `<button type="button" class="opt-row" data-act="tp-sel" data-type="${esc(type)}" aria-pressed="${tp.type === type}">
      <span>${esc(App.label(type))}${p.type === type ? " <em>planejado</em>" : ""}</span><i class="tick">${CHECK}</i></button>`;
    const recents = recentLabels();
    const needName = tp.type === OTHER && !tp.label.trim();
    const plan = tp.mode === "plan", ov = App.state.plans[tp.date];
    return `<p class="eyebrow">${esc(longDate(tp.date))}</p><h2>${plan ? "O que você vai fazer?" : "Qual treino você fez?"}</h2>
      <p class="label" style="margin:16px 0 4px">Academia</p>${T.gymTypes().map(row).join("")}
      <p class="label" style="margin:16px 0 4px">Cardio e outras atividades</p>${T.CARDIO_KINDS.filter((k) => k !== OTHER).map(row).join("")}
      ${App.state.savedActivities.map((n) => `<button type="button" class="opt-row" data-act="tp-saved" data-label="${esc(n)}" aria-pressed="${tp.type === OTHER && tp.label === n}"><span>${esc(n)}</span><i class="tick">${CHECK}</i></button>`).join("")}${row(OTHER)}
      ${plan ? `<button type="button" class="opt-row" data-act="tp-sel" data-type="${T.REST}" aria-pressed="${tp.type === T.REST}"><span>Descanso</span><i class="tick">${CHECK}</i></button>` : ""}
      ${tp.type === OTHER ? `<label class="field"><span>Nome da atividade</span><input type="text" id="tpLabel" data-input="tp-label" value="${esc(tp.label)}" maxlength="40" placeholder="Ex.: Natação, Jiu-jitsu, Caminhada" autocomplete="off"></label>
        <button type="button" class="link-inline" id="tpSave" data-act="tp-save-activity" style="margin-top:8px" ${canSaveActivity() ? "" : "hidden"}>Salvar este nome nos meus tipos</button>
        ${recents.length ? `<div class="chips" style="margin-top:10px">${recents.map((r) => `<button type="button" class="chip" data-act="tp-recent" data-label="${esc(r)}">${esc(r)}</button>`).join("")}</div>` : ""}` : ""}
      <button type="button" class="btn primary" id="tpDone" data-act="tp-done" ${needName ? "disabled" : ""}>${CHECK} ${plan ? "Salvar plano" : e ? "Salvar alteração" : "Concluído"}</button>
      ${plan && ov ? '<button type="button" class="btn secondary" data-act="plan-clear" data-date="' + tp.date + '">Voltar ao padrão da semana</button>' : ""}
      <button type="button" class="link" data-act="close">Cancelar</button>`;
  }

  /* ---------- Telas: Hoje ---------- */
  function workoutOf(date) { return App.state.workouts.filter((w) => w.date === date); }

  function trainCard(S, date) {
    const st = App.state, t = App.today(), p = T.planned(date);
    const isToday = date === t, future = date > t;
    let note = "";
    if (isToday && !S.started) {
      const n = S.daysToStart;
      note = `<section class="card note"><p><b>O plano “${planName()}” começa em ${n} ${n === 1 ? "dia" : "dias"}</b> (${brDate(T.plan().start)}). Até lá, tudo o que você registrar fica no histórico, mas <b>não conta na meta do plano</b>.</p>
        ${App.isTest() ? "" : '<button type="button" class="link-inline" data-act="tab" data-tab="ajustes">Quer só experimentar? Use o modo teste em Ajustes</button>'}</section>`;
    } else if (isToday && S.ended) {
      note = `<section class="card note"><p><b>O plano “${planName()}” terminou</b> em ${brDate(T.plan().end)}: ${S.done} de ${S.targetTotal} treinos, média de ${num1(S.avg)} por semana. Novos registros ficam no histórico e nas suas metas.</p></section>`;
    }
    const e = st.days[date], ws = workoutOf(date), cs = st.cardio.filter((c) => c.date === date);
    const lw = ws[ws.length - 1], lc = cs[cs.length - 1];
    const logged = (lw ? `<button type="button" class="logged" data-act="wk-detail" data-id="${esc(lw.id)}">${CHECK}<span>Treino registrado · ${T.workoutStats(lw).sets} séries</span><i>ver</i></button>` : "")
      + (lc ? `<button type="button" class="logged" data-act="cd-detail" data-id="${esc(lc.id)}">${CHECK}<span>Cardio registrado · ${esc(lc.kind === "Outro" && lc.name ? lc.name : lc.kind)}${lc.minutes ? " · " + lc.minutes + " min" : ""}</span><i>ver</i></button>` : "");
    let action;
    if (e) {
      action = `<div class="done-state">${CHECK} Treino feito · ${esc(App.dayLabel(e))}</div>
        ${T.inPlan(date) ? "" : `<p class="muted small center" style="margin-top:8px">Fora do plano “${planName()}”: fica no histórico e não conta na meta.</p>`}
        ${T.CARDIO_KINDS.includes(e.type) && !lc ? `<button type="button" class="btn secondary" data-act="cd-new" data-kind="${esc(e.type)}" data-name="${esc(e.label || "")}" data-date="${date}">Registrar detalhes do cardio (tempo, distância)</button>` : ""}
        <textarea data-input="day-note" data-date="${date}" maxlength="500" rows="2" placeholder="Anotação do treino (opcional)" aria-label="Anotação do treino" class="meal-text" style="margin-top:12px">${esc(e.note)}</textarea>
        <div class="link-row"><button type="button" class="link" data-act="tp-open" data-date="${date}">Alterar treino</button>
        <button type="button" class="link" data-act="toggle" data-date="${date}">Desfazer</button></div>`;
    } else if (future) {
      action = `<button type="button" class="btn primary" data-act="tp-plan" data-date="${date}">${p.custom ? "Mudar o treino programado" : "Programar treino deste dia"}</button>
        ${p.custom ? `<button type="button" class="link" data-act="plan-clear" data-date="${date}">Voltar ao padrão da semana</button>` : ""}`;
    } else {
      action = `<button type="button" class="btn primary" data-act="tp-open" data-date="${date}">${CHECK} ${isToday ? "Marcar treino de hoje" : "Marcar treino deste dia"}</button>
        <div class="link-row"><button type="button" class="link" data-act="tp-plan" data-date="${date}">Mudar o planejado</button>${p.custom ? `<button type="button" class="link" data-act="plan-clear" data-date="${date}">Padrão da semana</button>` : ""}</div>`;
    }
    return note + `<section class="card"><p class="label">${p.custom ? "Treino programado" : T.inPlan(date) ? "Treino planejado" : "Treino da semana"}</p>
      <h2>${esc(p.name)}</h2>${p.time ? `<p class="muted small" style="margin-top:2px">${esc(p.time)}</p>` : ""}
      ${logged}${action}</section>`;
  }
  App.trainCard = trainCard;

  function activeCard() {
    const a = App.state.active;
    if (!a) return "";
    return `<section class="card live"><p class="label">Treino em andamento</p>
      <div class="row"><div><h2>${esc(a.name)}</h2><p class="muted small"><span class="wk-time">${clock(Math.floor((Date.now() - a.startedAt) / 1000))}</span> · ${a.exercises.length} ${a.exercises.length === 1 ? "exercício" : "exercícios"}</p></div>
      <button type="button" class="btn-sm primary" data-act="wk-open">Continuar</button></div></section>`;
  }

  // Faixa de 5 dias (cabe em qualquer celular); as setas andam de 5 em 5 dias
  const STRIP = 5;
  const stripStart = () => App.ui.strip || T.addDays(App.today(), -2);
  function weekCard(S, ref) {
    const t = App.today(), st = App.state, goal = S.goal;
    const start = stripStart(), last = T.addDays(start, STRIP - 1);
    const W = T.weekFor(st, t, ref), hit = W.count >= goal;
    const weekThis = W.days.some((d) => d.today);
    const weekLabel = weekThis ? "esta semana" : `semana de ${shortDate(W.days[0].date)} a ${shortDate(W.days[6].date)}`;
    const msg = !weekThis && W.days[6].date < t ? `${W.count} de ${goal} treinos nessa semana` : hit ? "Meta da semana batida" : `Faltam ${goal - W.count} para a meta da semana`;
    const atHome = !App.ui.strip && !App.ui.sel;
    return `<section class="card"><div class="week-head">
        <button type="button" class="icon-btn sm" data-act="week-nav" data-dir="-1" aria-label="5 dias antes"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg></button>
        <div><b>${shortDate(start)} a ${shortDate(last)}</b><span class="muted small">${weekLabel}: ${W.count}/${goal} treinos</span></div>
        <button type="button" class="icon-btn sm" data-act="week-nav" data-dir="1" aria-label="5 dias depois"><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></button></div>
      <div class="week">${Array.from({ length: STRIP }, (_, i) => {
        const date = T.addDays(start, i), dt = T.parse(date), p = T.planned(date), ev = T.eventsOn(st, date).length;
        const done = !!st.days[date] && date <= t;
        const cls = ["day", done ? "done" : "", date === t ? "today" : "", date === ref ? "sel" : "", !done && date >= t && !p.rest ? "plan" : "", ev ? "ev" : "", App.holiday(date) ? "hol" : ""].filter(Boolean).join(" ");
        return `<button type="button" class="${cls}" data-act="sel-day" data-date="${date}" aria-pressed="${date === ref}"
          aria-label="${esc(longDate(date))}${done ? ", treino feito" : ""}${ev ? ", com compromissos" : ""}${App.holiday(date) ? ", " + esc(App.holiday(date).name) : ""}">
          <span>${esc(WEEKDAYS[dt.getDay()].slice(0, 3))}</span><span class="dot">${done ? CHECK : dt.getDate()}</span></button>`;
      }).join("")}</div>
      <div class="bar${hit ? " good" : ""}"><i style="width:${Math.min(100, (W.count / goal) * 100)}%"></i></div>
      <p class="muted small" style="margin-top:10px">${msg}</p>
      <div class="link-row" style="margin-top:6px"><button type="button" class="link" data-act="week-plan" data-date="${W.days[0].date}">Programar a semana</button>${atHome ? "" : '<button type="button" class="link" data-act="week-today">Voltar para hoje</button>'}</div></section>`;
  }

  function yearCard(S) {
    const pct = S.targetTotal ? Math.min(100, (S.done / S.targetTotal) * 100) : 0;
    const diffTxt = !S.started ? "—" : (S.diff > 0 ? "+" : "") + S.diff;
    const diffCls = !S.started ? "" : S.diff >= 0 ? "pos" : "neg";
    return `<section class="card"><p class="label">${planName()}</p>
      <p class="big">${S.done} <small>de ${S.targetTotal} treinos</small></p>
      <div class="bar"><i style="width:${pct}%"></i></div>
      <div class="tiles">
        <div class="tile"><b>${S.started ? num1(S.avg) : "—"}</b><span>média por semana (meta ${S.goal})</span></div>
        <div class="tile"><b>${S.started ? num0(S.targetToDate) : "—"}</b><span>meta até hoje</span></div>
        <div class="tile"><b class="${diffCls}">${diffTxt}</b><span>${S.diff >= 0 ? "à frente da meta" : "atrás da meta"}</span></div>
      </div></section>`;
  }

  function dietCard(t) {
    const m = T.mealsSummary(App.state, t);
    const hasPlan = !!App.state.diet;
    const dk = window.Calories.dayKcal(App.state, T.mealSlots(App.state, t).filter((x) => !x.old), App.state.meals[t] || {});
    return `<section class="card"><div class="row"><div><p class="label">Dieta de hoje</p>
      <h2>${m.logged} de ${m.total} <span class="muted" style="font-weight:600">refeições registradas</span></h2>
      ${dk.counted && App.kcalOn() ? `<p class="muted small" style="margin-top:4px">≈ ${num0(dk.total)} kcal registradas${App.state.kcalGoal ? " de " + num0(App.state.kcalGoal) : ""}</p>` : ""}
      ${hasPlan ? "" : '<p class="muted small" style="margin-top:4px">Envie o PDF do seu plano na aba Dieta.</p>'}</div>
      <button type="button" class="btn-sm" data-act="tab" data-tab="dieta">Abrir</button></div>
      <div class="bar"><i style="width:${m.total ? (m.logged / m.total) * 100 : 0}%"></i></div></section>`;
  }

  App.views.hoje = (S) => {
    const t = App.today(), d = App.ui.sel && App.ui.sel !== t ? App.ui.sel : t;
    const isToday = d === t;
    return `<header class="top"><p class="eyebrow">${esc(longDate(d))}${isToday ? " · hoje" : ""}</p><h1>${isToday ? "Hoje" : d < t ? "Dia passado" : "Dia programado"}</h1></header>${activeCard()}${App.backupCard ? App.backupCard() : ""}${App.shown("hoje.semana") ? weekCard(S, d) : ""}${App.dayAgenda ? App.dayAgenda(S, d) : trainCard(S, d)}${isToday && App.shown("hoje.dieta") ? dietCard(t) : ""}${App.shown("hoje.metas") && App.goalsCard ? App.goalsCard() : ""}${App.shown("hoje.ano") ? yearCard(S) : ""}`;
  };
  A["sel-day"] = (el) => { App.ui.sel = el.dataset.date === App.today() ? null : el.dataset.date; App.render(); };
  A["week-nav"] = (el) => {
    const start = T.addDays(stripStart(), STRIP * Number(el.dataset.dir)), mid = T.addDays(start, 2);
    App.ui.strip = start; App.ui.sel = mid === App.today() ? null : mid; // o dia do meio fica selecionado
    App.render();
  };
  A["week-today"] = () => { App.ui.sel = null; App.ui.strip = null; App.render(); };

  /* ---------- Telas: Progresso (calendário + estatísticas) ---------- */
  const calMin = { y: 2020, m: 0 }, calMax = { y: 2100, m: 11 };
  const ymOf = (date) => { const d = T.parse(date); return { y: d.getFullYear(), m: d.getMonth() }; };
  let cal = ymOf(App.today());
  const calIdx = (c) => c.y * 12 + c.m;
  const calClamp = (c) => (calIdx(c) < calIdx(calMin) ? { ...calMin } : calIdx(c) > calIdx(calMax) ? { ...calMax } : c);
  cal = calClamp(cal);

  function viewCalendario(S) {
    const t = App.today(), st = App.state;
    const mm = String(cal.m + 1).padStart(2, "0");
    const lead = T.dow(`${cal.y}-${mm}-01`);
    const days = new Date(cal.y, cal.m + 1, 0).getDate();
    let count = 0, evCount = 0, holCount = 0, cells = "";
    for (let i = 0; i < lead; i++) cells += '<span class="blank"></span>';
    for (let d = 1; d <= days; d++) {
      const date = `${cal.y}-${mm}-${String(d).padStart(2, "0")}`;
      const done = !!st.days[date] && date <= t;
      const evs = T.eventsOn(st, date), hol = App.holiday(date), pl = st.plans[date];
      if (done) count++;
      if (hol && hol.kind === "feriado") holCount++;
      evCount += evs.length;
      const planned = !done && !!pl && pl.type !== T.REST; // só o que você programou de propósito
      const dots = (planned ? '<i class="d-plan"></i>' : "") + (evs.length ? '<i class="d-ev"></i>' : "") + (hol ? '<i class="d-hol"></i>' : "");
      const cls = ["cell", date < t ? "past" : "future", done ? "done" : "", date === t ? "today" : "", hol ? (hol.kind === "feriado" ? "hol" : "hol hol-soft") : ""].filter(Boolean).join(" ");
      cells += `<button type="button" class="${cls}" data-act="open" data-date="${date}"
        aria-label="${esc(longDate(date))}${hol ? ", " + esc(hol.name) : ""}${done ? ", treino feito" : ""}${planned ? ", treino programado" : ""}${evs.length ? ", " + evs.length + " compromissos" : ""}"><span class="n">${d}</span><span class="dots">${dots}</span></button>`;
    }
    const holList = [];
    for (let d = 1; d <= days; d++) { const date = `${cal.y}-${mm}-${String(d).padStart(2, "0")}`, h = App.holiday(date); if (h) holList.push(`${String(d).padStart(2, "0")} · ${esc(h.name)}`); }
    return `<div class="cal-tools"><button type="button" class="btn-sm primary" data-act="ev-new" data-date="${t}">+ Compromisso</button>
        <button type="button" class="btn-sm" data-act="week-plan" data-date="${T.addDays(t, -T.dow(t))}">Programar a semana</button>
        <button type="button" class="btn-sm" data-act="cal-today">Hoje</button></div>
      <section class="card"><div class="cal-head">
        <button type="button" class="icon-btn" data-act="cal" data-dir="-1" aria-label="Mês anterior" ${calIdx(cal) <= calIdx(calMin) ? "disabled" : ""}><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg></button>
        <button type="button" class="cal-title" data-act="cal-jump" aria-label="Ir para outro mês ou ano"><h2>${MONTHS[cal.m]} de ${cal.y}</h2><p class="muted small">${count} ${count === 1 ? "treino" : "treinos"} · ${evCount} ${evCount === 1 ? "compromisso" : "compromissos"}</p></button>
        <button type="button" class="icon-btn" data-act="cal" data-dir="1" aria-label="Próximo mês" ${calIdx(cal) >= calIdx(calMax) ? "disabled" : ""}><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></button>
      </div>
      <div class="cal big">${WD_LETTER.map((l) => `<span class="wd">${l}</span>`).join("")}${cells}</div>
      <div class="legend" style="margin-top:12px"><span><i style="background:var(--accent)"></i>treino feito</span><span><i class="d-plan lg"></i>treino programado</span><span><i class="d-ev lg"></i>compromisso</span>${App.state.prefs.showHolidays ? '<span><i class="d-hol lg"></i>feriado</span>' : ""}</div>
      ${holList.length ? `<div class="hol-list">${holList.map((h) => `<span>${h}</span>`).join("")}</div>` : ""}</section>
      <p class="muted small" style="padding:0 4px">Toque em um dia para ver tudo dele: treino (feito ou programado), metas e compromissos. Você pode registrar dias passados e programar dias futuros. Toque no nome do mês para pular para outro mês ou ano.</p>`;
  }
  App.views.agenda = (S) => `<header class="top"><p class="eyebrow">Treinos, metas e compromissos</p><h1>Agenda</h1></header>${viewCalendario(S)}`;
  A["cal-jump"] = () => App.openSheet(() => `<p class="eyebrow">Agenda</p><h2>Ir para…</h2>
      <label class="field"><span>Mês e ano</span><input type="month" data-change="cal-jump-val" value="${cal.y}-${String(cal.m + 1).padStart(2, "0")}" min="2020-01" max="2100-12"></label>
      <div class="two-col" style="margin-top:12px"><button type="button" class="btn secondary" style="margin:0" data-act="cal-year" data-dir="-1">‹ Ano anterior</button><button type="button" class="btn secondary" style="margin:0" data-act="cal-year" data-dir="1">Próximo ano ›</button></div>
      <button type="button" class="btn primary" data-act="cal-today-close">Voltar para hoje</button><button type="button" class="link" data-act="close">Fechar</button>`);
  App.changes["cal-jump-val"] = (el) => {
    const m = /^(\d{4})-(\d{2})$/.exec(el.value);
    if (m) { cal = calClamp({ y: Number(m[1]), m: Number(m[2]) - 1 }); App.closeSheet(); App.render(); }
  };
  A["cal-year"] = (el) => { cal = calClamp({ y: cal.y + Number(el.dataset.dir), m: cal.m }); App.closeSheet(); App.render(); };
  A["cal-today-close"] = () => { cal = calClamp(ymOf(App.today())); App.closeSheet(); App.render(); };
  A["cal-today"] = () => { cal = calClamp(ymOf(App.today())); App.render(); };

  function chartSvg(S) {
    const bw = 12, gap = 4, left = 22, top = 8, h = 120;
    const W = left + S.weeks.length * (bw + gap), H2 = top + h + 20;
    const y = (v) => top + h - (v / 7) * h;
    let bars = "";
    S.weeks.forEach((w, i) => {
      const x = left + i * (bw + gap);
      const cur = w.started && !w.complete;
      const cls = !w.started ? "fut" : w.hit ? "hit" : cur ? "cur" : "b";
      const val = Math.max(w.started ? w.count : 0, !w.started ? 0.35 : 0.12);
      bars += `<rect class="${cls}" x="${x}" y="${y(val)}" width="${bw}" height="${top + h - y(val)}" rx="3"><title>Semana ${i + 1}: ${w.started ? w.count : 0} treinos</title></rect>`;
      if (i === 0 || (i + 1) % 10 === 0) bars += `<text x="${x + bw / 2}" y="${H2 - 4}" text-anchor="middle">${i + 1}</text>`;
    });
    const gy = y(S.goal);
    return `<svg class="chart" viewBox="0 0 ${W} ${H2}" role="img" aria-label="Treinos por semana">
      ${[0, 7].map((v) => `<text x="0" y="${y(v) + 4}">${v}</text>`).join("")}
      <line class="goal" x1="${left}" x2="${W}" y1="${gy}" y2="${gy}"/>${bars}</svg>`;
  }

  function viewEstatisticas(S) {
    const pct = S.targetTotal ? Math.round((S.done / S.targetTotal) * 100) : 0;
    const typeEntries = Object.entries(S.byType).sort((a, b) => b[1] - a[1]);
    const maxType = typeEntries.length ? typeEntries[0][1] : 1;
    const needTxt = !S.started || S.ended ? "—" : num1(S.needPerWeek);
    const projCls = S.projection === null ? "" : S.projection >= S.targetTotal ? "pos" : "neg";
    const W = T.workoutTotals(App.state), C = T.cardioTotals(App.state);
    const outside = Object.keys(App.state.days).filter((k) => !T.inPlan(k) && k <= App.today()).length;
    const monthRows = S.months.map((m) => {
      if (!m) return "";
      const p = m.target ? Math.min(100, (m.count / m.target) * 100) : 0;
      return `<div class="mrow"><span>${MONTHS[m.m].slice(0, 3)}${S.plan.start.slice(0, 4) !== S.plan.end.slice(0, 4) ? " " + String(m.y).slice(2) : ""}</span><div class="bar${m.count >= Math.round(m.target) && m.start <= S.asOf ? " good" : ""}"><i style="width:${p}%"></i></div><b>${m.count}<span class="muted"> / ${num0(m.target)}</span></b></div>`;
    }).join("");
    const html = `<section class="card"><p class="label">${planName()} · meta ${S.goal} por semana</p>
        <p class="big">${S.done} <small>/ ${S.targetTotal} · ${pct}%</small></p>
        <div class="bar"><i style="width:${Math.min(100, pct)}%"></i></div>
        ${outside ? `<p class="muted small" style="margin-top:8px">+ ${outside} ${outside === 1 ? "treino registrado" : "treinos registrados"} fora do plano (não contam na meta).</p>` : ""}
        <div class="tiles">
          <div class="tile"><b>${S.started ? num1(S.avg) : "—"}</b><span>média por semana</span></div>
          <div class="tile"><b class="${projCls}">${S.projection === null ? "—" : S.projection}</b><span>projeção para o fim do plano</span></div>
          <div class="tile"><b>${needTxt}</b><span>por semana para fechar a meta</span></div>
        </div></section>
      <section class="card"><p class="label">Treinos com séries registradas</p>
        <div class="tiles"><div class="tile"><b>${W.count}</b><span>treinos</span></div>
        <div class="tile"><b>${W.volume >= 10000 ? num1(W.volume / 1000) + " t" : num0(W.volume) + " kg"}</b><span>volume total</span></div>
        <div class="tile"><b>${W.sets}</b><span>séries</span></div></div>
        <div class="tiles"><div class="tile"><b>${C.count}</b><span>cardios registrados</span></div>
        <div class="tile"><b>${num0(C.minutes)} min</b><span>de cardio</span></div>
        <div class="tile"><b>${num1(C.km)} km</b><span>percorridos</span></div></div></section>
      <section class="card"><p class="label">Semanas</p>
        <div class="tiles two" style="margin-top:0">
          <div class="tile"><b>${S.hitWeeks}</b><span>semanas com meta batida</span></div>
          <div class="tile"><b>${S.streak}</b><span>semanas seguidas na meta (melhor: ${S.bestStreak})</span></div>
        </div>
        ${chartSvg(S)}
        <div class="legend"><span><i style="background:var(--accent)"></i>meta batida</span><span><i style="background:#343944"></i>abaixo</span><span><i style="background:#7fb0ff"></i>em andamento</span><span><i style="background:var(--good)"></i>linha = meta ${S.goal}</span></div>
      </section>
      <section class="card"><p class="label">Por mês</p>${monthRows}</section>
      <section class="card"><p class="label">Por tipo de treino</p>${typeEntries.length
        ? typeEntries.map(([t, n]) => `<div class="mrow"><span style="text-transform:none">${esc(App.label(t))}</span><div class="bar"><i style="width:${(n / maxType) * 100}%"></i></div><b>${n}</b></div>`).join("")
        : '<p class="muted small">Registre treinos para ver a divisão por tipo.</p>'}</section>`;
    const keys = ["stats.total", "stats.treinos", "stats.semanas", "stats.meses", "stats.tipos"];
    const parts = html.split(/(?=<section class="card">)/).filter((_, i) => App.shown(keys[i]));
    return parts.length ? parts.join("") : '<section class="card"><p class="muted small">Todas as seções das estatísticas estão ocultas. Para mostrá-las de novo, vá em Ajustes › Telas.</p></section>';
  }

  App.views.progresso = (S) => `<header class="top"><p class="eyebrow">Meta: ${S.goal} treinos por semana</p><h1>Progresso</h1></header>
    <div class="seg" role="tablist" aria-label="Seção">
      <button type="button" role="tab" data-act="prog" data-prog="estatisticas" aria-selected="${App.ui.prog !== "metas"}">Estatísticas</button>
      <button type="button" role="tab" data-act="prog" data-prog="metas" aria-selected="${App.ui.prog === "metas"}">Metas</button></div>
    ${App.ui.prog === "metas" ? (App.renderMetas ? App.renderMetas(S) : "") : viewEstatisticas(S)}`;

  /* ---------- Telas: Ajustes ---------- */
  App.peekTest = () => {
    try {
      const raw = localStorage.getItem("treinos2027:teste");
      if (!raw) return null;
      const t = T.normalizeState(JSON.parse(raw));
      const n = { checkins: Object.keys(t.days).length, treinos: t.workouts.length, cardio: t.cardio.length, dias_de_dieta: Object.keys(t.meals).length, metas: t.goals.length, plano: t.diet ? 1 : 0 };
      return Object.values(n).some((v) => v) ? n : null;
    } catch (e) { return null; }
  };
  const peekText = (n) => [n.checkins && `${n.checkins} check-ins`, n.treinos && `${n.treinos} treinos`, n.cardio && `${n.cardio} cardios`, n.dias_de_dieta && `${n.dias_de_dieta} dias de dieta`, n.metas && `${n.metas} metas`, n.plano && "plano alimentar"].filter(Boolean).join(", ");

  const sw = (on, act, key, title, desc) => `<button type="button" class="switch-row" role="switch" aria-checked="${on}" data-act="${act}" data-key="${key}"><span><b>${title}</b>${desc ? `<i>${desc}</i>` : ""}</span><span class="sw" aria-hidden="true"></span></button>`;
  const prefRow = (key, title, desc) => sw(App.state.prefs[key], "pref", key, title, desc);
  const showRow = (key, title) => sw(App.shown(key), "pref-show", key, title, "");

  App.views.ajustes = (S) => {
    const st = App.state, test = App.isTest();
    const nCheck = Object.keys(st.days).length, nw = st.workouts.length;
    const peek = App.peekTest();
    const restTxt = st.restSec >= 60 ? Math.floor(st.restSec / 60) + "min" + (st.restSec % 60 ? " " + (st.restSec % 60) + "s" : "") : st.restSec + "s";
    return `<header class="top"><p class="eyebrow">Dados, modo teste e preferências</p><h1>Ajustes</h1></header>
      <section class="card ${test ? "mode-test" : "mode-real"}"><p class="label">Dados em uso agora</p>
        <div class="row"><div><h2>${test ? "Modo teste" : "Dados reais"}</h2>
        <p class="muted small" style="margin-top:4px">${demoParam ? `Aberto com ?hoje=${demoParam}: dados de demonstração, separados dos reais.`
          : test ? "Você está num espaço de teste. Nada do que registrar aqui entra nos seus dados reais." : "O que você registra é salvo neste aparelho e vale para as suas metas."}</p></div>
        <span class="badge ${test ? "b-warn" : "b-ok"}">${test ? "TESTE" : "REAL"}</span></div>
        ${demoParam ? "" : test ? '<button type="button" class="btn primary" data-act="test-off">Voltar aos dados reais</button>'
          : '<button type="button" class="btn secondary" data-act="test-on">Ligar modo teste</button>'}</section>
      <section class="card"><p class="label">Modo teste</p>
        <p class="muted small">Um espaço separado para experimentar o site sem sujar os dados reais: treinos, dieta, metas, tudo funciona igual. Ao desligar, você volta aos seus dados reais, que ficam intactos.</p>
        ${App.meta.teste && !demoParam ? `<p class="label" style="margin:16px 0 8px">Data do teste</p>
          <div class="seg tight" role="group" aria-label="Data do teste"><button type="button" data-act="test-real-date" aria-pressed="${!App.meta.hoje}">Hoje (${brDate(App.realToday())})</button>
          <button type="button" data-act="test-sim-date" aria-pressed="${!!App.meta.hoje}">Simular outra data</button></div>
          ${App.meta.hoje ? `<label class="field"><span>Data simulada</span><input type="date" data-change="test-date" value="${App.meta.hoje}" min="${T.MIN_DATE}" max="2100-12-31"></label>
          <p class="muted small" style="margin-top:6px">Dica: simule uma data de 2027 para ver como o plano se comporta.</p>` : ""}` : ""}
        ${App.meta.teste && !demoParam ? '<button type="button" class="btn secondary" data-act="test-recopy" style="margin-top:12px">Refazer o teste com uma cópia dos dados reais</button>' : ""}
        <p class="label" style="margin:16px 0 6px">Dados de teste guardados</p>
        <p class="muted small">${peek ? esc(peekText(peek)) : "Nenhum."}</p>
        <button type="button" class="btn danger" data-act="test-wipe" ${peek || App.meta.teste ? "" : "disabled"} style="margin-top:10px">Apagar dados de teste</button></section>
      <section class="card"><p class="label">Backup dos ${test ? "dados de teste" : "dados reais"}</p>
        <p class="muted small">Os dados ficam salvos <b>neste aparelho e navegador</b>. Se limpar os dados do navegador ou trocar de celular, eles somem. Escolha o que exportar ou importar.</p>
        <p class="muted small" style="margin-top:6px">Último backup completo: <b>${st.lastBackup ? brDate(st.lastBackup.slice(0, 10)) : "nunca"}</b></p>
        <button type="button" class="btn secondary" data-act="export">Exportar backup (${nCheck} check-ins · ${nw} treinos · ${st.goals.length} metas)</button>
        <button type="button" class="btn secondary" data-act="import">Importar backup</button>
        <div class="row" style="margin-top:16px"><div><b>Lembrete de backup</b><p class="muted small">${st.prefs.backupDays ? "a cada " + st.prefs.backupDays + " dias" : "desligado"}</p></div>
          <div class="stepper"><button type="button" class="icon-btn" data-act="backup-step" data-dir="-1" aria-label="Lembrar menos vezes" ${st.prefs.backupDays <= 0 ? "disabled" : ""}>−</button>
          <button type="button" class="icon-btn" data-act="backup-step" data-dir="1" aria-label="Lembrar com mais frequência" ${st.prefs.backupDays >= 90 ? "disabled" : ""}>+</button></div></div></section>
      <section class="card"><p class="label">Preferências</p>
        ${prefRow("vibrate", "Vibração", "Ao marcar séries, treinos e refeições e no fim do descanso")}
        ${prefRow("wakeLock", "Manter a tela ligada no treino", "Evita que o celular apague durante o treino")}
        ${prefRow("autoRest", "Descanso automático", "Inicia o cronômetro ao concluir uma série")}
        ${prefRow("showCalories", "Mostrar calorias", "Estimativas por refeição e no dia")}
        ${prefRow("showHolidays", "Mostrar feriados", "Nacionais e móveis (Carnaval, Páscoa…) na Agenda e em Hoje")}
        ${prefRow("holidaysDF", "Incluir feriados do Distrito Federal", "Aniversário de Brasília (21/04) e Dia do Evangélico (30/11)")}
        <div class="row" style="margin-top:16px"><div><b>Meta semanal de treinos</b><p class="muted small">${S.goal} por semana · ${esc(S.plan.name)}: ${S.targetTotal} treinos</p></div>
        <div class="stepper"><button type="button" class="icon-btn" data-act="goal" data-dir="-1" aria-label="Diminuir meta" ${S.goal <= 1 ? "disabled" : ""}>−</button>
        <button type="button" class="icon-btn" data-act="goal" data-dir="1" aria-label="Aumentar meta" ${S.goal >= 7 ? "disabled" : ""}>+</button></div></div>
        <div class="row" style="margin-top:16px"><div><b>Descanso entre séries</b><p class="muted small">${restTxt}</p></div>
        <div class="stepper"><button type="button" class="icon-btn" data-act="rest-step" data-dir="-1" aria-label="Diminuir descanso" ${st.restSec <= 15 ? "disabled" : ""}>−</button>
        <button type="button" class="icon-btn" data-act="rest-step" data-dir="1" aria-label="Aumentar descanso" ${st.restSec >= 600 ? "disabled" : ""}>+</button></div></div>
        <button type="button" class="link-inline" data-act="prefs-reset" style="margin-top:14px">Restaurar preferências padrão</button></section>
      <section class="card"><p class="label">Telas</p><p class="muted small">Escolha o que aparece em cada tela. Nada é apagado: só fica escondido.</p>
        <p class="label" style="margin:14px 0 2px">Hoje</p>
        ${showRow("hoje.semana", "Semana em bolinhas")}${showRow("hoje.dieta", "Dieta de hoje")}${showRow("hoje.metas", "Suas metas (resumo)")}${showRow("hoje.ano", "Resumo do plano")}
        <p class="label" style="margin:14px 0 2px">Agenda do dia (Hoje e Agenda)</p>
        ${showRow("agenda.metas", "Metas do dia")}${showRow("agenda.eventos", "Compromissos")}
        <p class="label" style="margin:14px 0 2px">Estatísticas</p>
        ${showRow("stats.total", "Resumo e projeção")}${showRow("stats.treinos", "Treinos com séries e cardio")}${showRow("stats.semanas", "Semanas e gráfico")}${showRow("stats.meses", "Por mês")}${showRow("stats.tipos", "Por tipo de treino")}</section>
      <section class="card"><p class="label">Zona de perigo</p>
        <button type="button" class="btn danger" data-act="reset" style="margin-top:0">${test ? "Apagar tudo o que está no modo teste" : "Apagar todos os dados reais"}</button>
        <p class="muted small" style="margin-top:8px">${test ? "Só afeta o espaço de teste." : "Apaga treinos, refeições, plano alimentar e metas reais. Pede confirmação digitada."}</p></section>
      <p class="muted small" style="padding:0 4px">Plano “${planName()}”: ${brDate(T.plan().start)} a ${brDate(T.plan().end)} · semana de domingo a sábado.</p>`;
  };

  /* ---------- Render ---------- */
  const pad2 = (n) => String(n).padStart(2, "0");
  function clock(sec) {
    sec = Math.max(0, sec);
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return h ? `${h}:${pad2(m)}:${pad2(s)}` : `${pad2(m)}:${pad2(s)}`;
  }
  App.clock = clock;
  App.fmtDur = (sec) => { const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60); return h ? `${h}h ${pad2(m)}min` : `${m} min`; };

  function renderBanner() {
    const parts = [];
    let btn = "";
    if (demoParam) parts.push(`Modo demonstração: hoje = ${brDate(demoParam)}. Dados separados dos reais.`);
    else if (App.meta.teste) { parts.push(`MODO TESTE${App.meta.hoje ? " · data simulada " + brDate(App.meta.hoje) : ""} · nada aqui é real.`); btn = ' <button type="button" class="link-inline" data-act="test-off">Voltar aos dados reais</button>'; }
    if (!storageOk) parts.push("Não foi possível salvar neste navegador: os dados não serão guardados.");
    banner.hidden = parts.length === 0;
    banner.className = "banner" + (storageOk ? " info" : "") + (App.isTest() ? " test" : "");
    banner.innerHTML = esc(parts.join(" ")) + btn;
  }

  function renderTabs() {
    document.querySelectorAll("#tabs button").forEach((b) => {
      if (b.dataset.tab === App.ui.tab) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    });
    const a = App.state.active;
    const bar = $("wbar");
    bar.hidden = !(a && !App.ui.workoutOpen);
    if (!bar.hidden) bar.innerHTML = `<button type="button" data-act="wk-open"><span class="pulse"></span><b>${esc(a.name)}</b><span class="wk-time">${clock(Math.floor((Date.now() - a.startedAt) / 1000))}</span><i>Retomar</i></button>`;
  }

  App.render = function () {
    const S = T.stats(App.state, App.today());
    const fn = App.views[App.ui.tab];
    view.innerHTML = fn ? fn(S) : "";
    renderTabs(); renderBanner(); renderSheet();
    if (App.renderWorkout) App.renderWorkout();
    document.body.classList.toggle("locked", App.ui.workoutOpen || !!App.ui.sheet);
  };

  /* ---------- Eventos ---------- */
  A.tab = (el) => {
    App.ui.tab = TABS.includes(el.dataset.tab) ? el.dataset.tab : "hoje";
    history.replaceState(history.state, "", "#" + App.ui.tab);
    App.render(); window.scrollTo(0, 0);
  };
  A.prog = (el) => { App.ui.prog = el.dataset.prog; App.render(); };
  A.toggle = (el) => toggleDay(el.dataset.date);
  A.open = (el) => { const d = el.dataset.date; if (App.canPlan(d)) App.openDay(d); };
  A["tp-open"] = (el) => App.openTrainPicker(el.dataset.date, "done");
  A["tp-plan"] = (el) => App.openTrainPicker(el.dataset.date, "plan");
  A["plan-clear"] = (el) => { delete App.state.plans[el.dataset.date]; save(); if (App.ui.sheet) App.closeSheet(); App.render(); App.toast("De volta ao padrão da semana"); };
  A["tp-sel"] = (el) => {
    if (!(T.isType(el.dataset.type) || (tp.mode === "plan" && el.dataset.type === T.REST))) return;
    tp.type = el.dataset.type; App.refreshSheet();
    const i = $("tpLabel"); if (i) i.focus();
  };
  App.inputs["tp-label"] = (el) => { tp.label = el.value.slice(0, 40); const b = $("tpDone"); if (b) b.disabled = tp.type === OTHER && !tp.label.trim(); const sv = $("tpSave"); if (sv) sv.hidden = !canSaveActivity(); };
  A["tp-saved"] = (el) => { tp.type = OTHER; tp.label = el.dataset.label; App.refreshSheet(); };
  A["tp-save-activity"] = () => {
    const n = tp.label.trim().slice(0, 40);
    if (n && App.state.savedActivities.length < 20 && !App.state.savedActivities.some((x) => x.toLowerCase() === n.toLowerCase())) { App.state.savedActivities.push(n); App.save(); App.toast("Salvo nos meus tipos"); }
    App.refreshSheet();
  };
  A["tp-recent"] = (el) => { tp.label = el.dataset.label; App.refreshSheet(); };
  A["tp-done"] = () => {
    if (!tp || !(tp.mode === "plan" ? App.canPlan(tp.date) : App.canEdit(tp.date))) return;
    const label = tp.type === OTHER ? tp.label.trim().slice(0, 40) : "";
    if (tp.type === OTHER && !label) { App.toast("Escreva o nome da atividade"); return; }
    if (tp.mode === "plan") { App.state.plans[tp.date] = { type: tp.type, label }; save(); App.closeSheet(); App.render(); App.toast("Treino programado"); return; }
    const old = App.state.days[tp.date];
    App.state.days[tp.date] = { type: tp.type, label, note: old ? old.note : "" };
    App.vibrate(18);
    save(); App.closeSheet(); App.render(); App.toast("Treino marcado como feito");
  };
  A.close = () => App.closeSheet();
  A.cal = (el) => { const i = calIdx(cal) + Number(el.dataset.dir); cal = calClamp({ y: Math.floor(i / 12), m: i % 12 }); App.render(); };
  A.pref = (el) => { const k = el.dataset.key; if (k in T.PREF_DEFAULTS && typeof App.state.prefs[k] === "boolean") { App.state.prefs[k] = !App.state.prefs[k]; save(); App.render(); } };
  A["pref-show"] = (el) => { const k = el.dataset.key; if (!T.HIDE_KEYS.includes(k)) return; const h = App.state.prefs.hide; if (h[k]) delete h[k]; else h[k] = true; save(); App.render(); };
  A["backup-step"] = (el) => {
    const L = [0, 7, 14, 30, 60, 90], cur = App.state.prefs.backupDays;
    let i = L.reduce((best, v, j) => (Math.abs(v - cur) < Math.abs(L[best] - cur) ? j : best), 0);
    i = Math.min(L.length - 1, Math.max(0, i + Number(el.dataset.dir)));
    App.state.prefs.backupDays = L[i]; save(); App.render();
  };
  A["prefs-reset"] = () => { if (!confirm("Restaurar as preferências e as telas para o padrão?")) return; const keepRest = App.state.restSec; App.state.prefs = T.normalizeState({}).prefs; App.state.restSec = 90; void keepRest; save(); App.render(); App.toast("Preferências restauradas"); };
  A.goal = (el) => { App.state.goal = T.clampGoal(App.state.goal + Number(el.dataset.dir)); save(); App.render(); };
  A["rest-step"] = (el) => { App.state.restSec = Math.min(600, Math.max(15, App.state.restSec + 15 * Number(el.dataset.dir))); save(); App.render(); };

  function switchMode(meta) {
    flush();
    App.meta = meta;
    try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch (e) { storageOk = false; }
    App.state = load();
    App.ui.workoutOpen = false; App.ui.sheet = null;
    cal = calClamp(ymOf(App.today()));
    App.ui.tab = "ajustes"; history.replaceState(history.state, "", "#ajustes");
    App.render(); window.scrollTo(0, 0);
    App.toast(meta.teste ? "Modo teste ligado: dados separados dos reais" : "De volta aos dados reais");
  }
  A["test-off"] = () => switchMode({ teste: false, hoje: null });
  A["test-real-date"] = () => { App.meta = { teste: true, hoje: null }; try { localStorage.setItem(META_KEY, JSON.stringify(App.meta)); } catch (e) {} cal = calClamp(ymOf(App.today())); App.render(); };
  A["test-sim-date"] = () => { App.meta = { teste: true, hoje: App.meta.hoje || T.plan().start }; try { localStorage.setItem(META_KEY, JSON.stringify(App.meta)); } catch (e) {} cal = calClamp(ymOf(App.today())); App.render(); };
  App.changes["test-date"] = (el) => {
    if (T.isValidDate(el.value) && el.value >= T.MIN_DATE && el.value <= "2100-12-31") {
      flush(); App.meta = { teste: true, hoje: el.value };
      try { localStorage.setItem(META_KEY, JSON.stringify(App.meta)); } catch (e) {}
      cal = calClamp(ymOf(App.today())); App.render();
    }
  };
  A["test-wipe"] = () => {
    const peek = App.peekTest();
    if (!confirm(peek ? `Apagar os dados de teste (${peekText(peek)})? Os dados reais não são tocados.` : "Apagar os dados de teste? Os dados reais não são tocados.")) return;
    try { localStorage.removeItem("treinos2027:teste"); } catch (e) {}
    App.pdfStore.del("treinos2027:teste");
    if (App.meta.teste && !demoParam) { App.state = T.normalizeState({}); }
    App.render(); App.toast("Dados de teste apagados");
  };
  A.reset = () => {
    const test = App.isTest();
    if (test) { if (!confirm("Apagar tudo o que está no modo teste?")) return; }
    else {
      const t = prompt("Isso apaga TODOS os seus dados reais (treinos, refeições, plano alimentar e metas) e não pode ser desfeito.\n\nPara confirmar, digite APAGAR:");
      if ((t || "").trim().toUpperCase() !== "APAGAR") { if (t !== null) App.toast("Nada foi apagado"); return; }
    }
    App.state = T.normalizeState({ goal: App.state.goal, restSec: App.state.restSec, customExercises: App.state.customExercises, routineNames: App.state.routineNames });
    App.pdfStore.del(); save(); App.render(); App.toast("Dados apagados");
  };

  /* ---------- Backup: escolher o que exportar/importar ---------- */
  const BK = [
    { id: "treino", label: "Treinos, cardio e plano", keys: ["days", "workouts", "active", "cardio", "customExercises", "routineNames", "customRoutines", "plan", "schedule", "goal", "savedActivities"],
      info: (x) => `${Object.keys(x.days || {}).length} check-ins · ${(x.workouts || []).length} treinos · ${(x.cardio || []).length} cardios` },
    { id: "dieta", label: "Dieta: plano, refeições, alimentos e meta de calorias", keys: ["diet", "meals", "kcalGoal", "customFoods"],
      info: (x) => `${x.diet ? "plano alimentar" : "sem plano"} · ${Object.keys(x.meals || {}).length} dias de registro` },
    { id: "metas", label: "Metas pessoais", keys: ["goals", "goalLogs"], info: (x) => `${(x.goals || []).length} metas` },
    { id: "prefs", label: "Preferências e telas", keys: ["prefs", "restSec"], info: () => "vibração, descanso, telas visíveis…" },
  ];
  let bk = null; // { mode: "export" | "import", sel: {id: bool}, raw }
  A.export = () => { bk = { mode: "export", sel: { treino: true, dieta: true, metas: true, prefs: true }, raw: null }; App.openSheet(backupSheet); };
  A.import = () => $("importFile").click();
  function backupSheet() {
    const imp = bk.mode === "import", src = imp ? bk.raw : App.state;
    return `<p class="eyebrow">${imp ? "Importar backup" : "Exportar backup"}</p><h2>${imp ? "O que importar?" : "O que incluir?"}</h2>
      <p class="muted small" style="margin-top:6px">${imp ? "As partes marcadas <b>substituem</b> as atuais. As desmarcadas ficam como estão." : "Marque as partes que vão para o arquivo."}</p>
      ${BK.map((g) => { const has = !imp || g.keys.some((k) => k in src); return `<button type="button" class="opt-row" data-act="bk-sel" data-id="${g.id}" aria-pressed="${!!bk.sel[g.id] && has}" ${has ? "" : "disabled"}>
        <span>${esc(g.label)}<i class="muted small" style="display:block;font-style:normal">${has ? esc(g.info(src)) : "não está neste arquivo"}</i></span><i class="tick">${CHECK}</i></button>`; }).join("")}
      <button type="button" class="btn primary" data-act="bk-go" ${BK.some((g) => bk.sel[g.id] && (!imp || g.keys.some((k) => k in src))) ? "" : "disabled"}>${imp ? "Importar partes marcadas" : "Baixar backup"}</button>
      <button type="button" class="link" data-act="close">Cancelar</button>`;
  }
  A["bk-sel"] = (el) => { bk.sel[el.dataset.id] = !bk.sel[el.dataset.id]; App.refreshSheet(); };
  A["bk-go"] = () => {
    const chosen = BK.filter((g) => bk.sel[g.id]);
    if (bk.mode === "export") {
      const out = { app: "treinos-2027", version: 3, exportedAt: new Date().toISOString(), parts: chosen.map((g) => g.id) };
      for (const g of chosen) for (const k of g.keys) out[k] = App.state[k];
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: "application/json" }));
      a.download = `treinos-2027-backup${chosen.length < BK.length ? "-parcial" : ""}-${T.fmt(new Date())}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      if (chosen.length === BK.length) { App.state.lastBackup = new Date().toISOString(); App.state.backupSnooze = null; save(); }
      App.closeSheet(); App.render(); App.toast("Backup baixado");
      return;
    }
    const merged = { ...App.state };
    for (const g of chosen) for (const k of g.keys) if (k in bk.raw) merged[k] = bk.raw[k];
    App.state = T.normalizeState(merged);
    save(); App.closeSheet(); App.render(); App.toast("Backup importado");
  };
  $("importFile").addEventListener("change", (ev) => {
    const file = ev.target.files && ev.target.files[0];
    ev.target.value = "";
    if (!file) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const raw = JSON.parse(String(r.result));
        if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("formato");
        if (!BK.some((g) => g.keys.some((k) => k in raw))) throw new Error("vazio");
        const norm = T.normalizeState(raw);
        // só vale o que realmente veio no arquivo, já validado
        bk = { mode: "import", sel: { treino: true, dieta: true, metas: true, prefs: true }, raw: Object.fromEntries(Object.keys(norm).filter((k) => k in raw).map((k) => [k, norm[k]])) };
        App.openSheet(backupSheet);
      } catch (e) { alert("Não consegui ler esse arquivo. Use um backup exportado por este site."); }
    };
    r.readAsText(file);
  });

  /* ---------- Lembrete de backup (só nos dados reais) ---------- */
  App.backupCard = () => {
    const st = App.state, n = st.prefs.backupDays;
    if (App.isTest() || !n) return "";
    const dates = Object.keys(st.days).concat(st.workouts.map((w) => w.date), st.cardio.map((c) => c.date), Object.keys(st.meals)).sort();
    if (!dates.length) return "";
    const real = App.realToday();
    if (st.backupSnooze && st.backupSnooze >= real) return "";
    const ref = st.lastBackup ? st.lastBackup.slice(0, 10) : dates[0];
    const since = T.diffDays(ref, real);
    if (since < n) return "";
    return `<section class="card note"><p><b>${st.lastBackup ? "Faz " + since + " dias do último backup." : "Você ainda não fez backup dos seus dados."}</b> Eles ficam só neste aparelho.</p>
      <div class="two-col" style="margin-top:10px"><button type="button" class="btn-sm primary" data-act="export">Fazer backup</button><button type="button" class="btn-sm" data-act="backup-snooze">Lembrar em 7 dias</button></div></section>`;
  };
  A["backup-snooze"] = () => { App.state.backupSnooze = T.addDays(App.realToday(), 7); save(); App.render(); };

  /* ---------- Modo teste: começar vazio ou com cópia dos dados reais ---------- */
  const REAL_KEY = "treinos2027:v1", TEST_KEY = "treinos2027:teste";
  async function copyRealToTest() {
    try {
      const raw = localStorage.getItem(REAL_KEY);
      if (raw) localStorage.setItem(TEST_KEY, raw); else localStorage.removeItem(TEST_KEY);
    } catch (e) { storageOk = false; }
    const blob = await App.pdfStore.get(REAL_KEY);
    if (blob) await App.pdfStore.put(blob, TEST_KEY); else await App.pdfStore.del(TEST_KEY);
  }
  A["test-on"] = () => App.openSheet(() => {
    const peek = App.peekTest();
    return `<p class="eyebrow">Modo teste</p><h2>Como começar o teste?</h2>
      <p class="muted small" style="margin-top:6px">${peek ? "Já existem dados de teste guardados (" + esc(peekText(peek)) + "). " : ""}O que você fizer no teste <b>nunca</b> altera os dados reais.</p>
      ${peek ? '<button type="button" class="btn primary" data-act="tm-keep">Continuar com os dados de teste que já tenho</button>' : ""}
      <button type="button" class="btn ${peek ? "secondary" : "primary"}" data-act="tm-empty">${peek ? "Apagar o teste e começar vazio" : "Começar vazio"}</button>
      <button type="button" class="btn secondary" data-act="tm-copy">${peek ? "Substituir o teste por uma cópia dos meus dados reais" : "Começar com uma cópia dos meus dados reais"}</button>
      <button type="button" class="link" data-act="close">Cancelar</button>`;
  });
  A["tm-keep"] = () => { App.closeSheet(); switchMode({ teste: true, hoje: null }); };
  A["tm-empty"] = async () => { try { localStorage.removeItem(TEST_KEY); } catch (e) {} await App.pdfStore.del(TEST_KEY); App.closeSheet(); switchMode({ teste: true, hoje: null }); };
  A["tm-copy"] = async () => { await copyRealToTest(); App.closeSheet(); switchMode({ teste: true, hoje: null }); };
  A["test-recopy"] = async () => {
    if (!confirm("Substituir os dados de teste por uma cópia dos seus dados reais de agora?")) return;
    await copyRealToTest(); App.state = load(); App.render(); App.toast("Teste refeito com uma cópia dos dados reais");
  };

  App.inputs["day-note"] = (el) => { const e = App.state.days[el.dataset.date]; if (e) { e.note = el.value.slice(0, 500); App.saveSoon(); } };

  document.addEventListener("click", (ev) => {
    if (ev.target === sheetEl) { App.closeSheet(); return; }
    const el = ev.target.closest("[data-act]");
    if (!el) return;
    const fn = A[el.dataset.act];
    if (fn) fn(el, ev);
  });
  document.addEventListener("input", (ev) => {
    const el = ev.target.closest("[data-input]");
    if (el && App.inputs[el.dataset.input]) App.inputs[el.dataset.input](el, ev);
  });
  document.addEventListener("change", (ev) => {
    const el = ev.target.closest("[data-change]");
    if (el && App.changes[el.dataset.change]) App.changes[el.dataset.change](el, ev);
  });
  document.addEventListener("keydown", (ev) => { if (ev.key === "Escape") App.closeTopLayer(false); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && !App.ui.sheet) App.render(); }); // virou o dia?

  App.start = function () {
    App.state = load();
    const h = location.hash.slice(1);
    App.ui.tab = TABS.includes(h) ? h : h === "calendario" ? "agenda" : h === "estatisticas" || h === "metas" ? "progresso" : "hoje";
    if (h === "metas") App.ui.prog = "metas";
    App.render();
    if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register("sw.js").catch(() => {});
  };
})();
