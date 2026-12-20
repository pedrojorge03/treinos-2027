/* Núcleo do app: estado, abas, telas Hoje / Progresso / Ajustes e janelas (sheets). Treino e Dieta ficam em módulos próprios. */
(function () {
  "use strict";
  const T = window.Treinos;
  const App = (window.App = { T, actions: {}, inputs: {}, changes: {}, views: {}, ui: { tab: "hoje", prog: "calendario", workoutOpen: false, sheet: null }, state: null });

  const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const WEEKDAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
  const WD_LETTER = ["D", "S", "T", "Q", "Q", "S", "S"];
  const TABS = ["hoje", "treino", "dieta", "progresso", "ajustes"];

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
    put: (blob) => idb("readwrite", (s) => s.put(blob, App.keyName())),
    get: () => idb("readonly", (s) => s.get(App.keyName())),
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
  App.planName = (date) => { const p = T.planned(date); return p.gym ? "Academia · " + App.label(p.type) : p.name; };

  /* ---------- Atalhos de dados ---------- */
  App.canEdit = (date) => T.isValidDate(date) && date >= T.MIN_DATE && date <= App.today(); // fora do plano de 2027 também vale (só não conta na meta)
  function toggleDay(date) {
    const st = App.state;
    if (!App.canEdit(date)) return;
    if (st.days[date]) delete st.days[date];
    else {
      st.days[date] = { type: T.planned(date).type, label: "", note: "" };
      try { navigator.vibrate && navigator.vibrate(18); } catch (e) {}
    }
    save();
    if (!st.days[date] && App.ui.sheet) App.closeSheet();
    App.render();
  }
  // Marca o dia como treinado (usado quando um treino é finalizado). Só dentro do plano.
  App.autoCheckin = (date, hint, label) => {
    const st = App.state;
    if (!App.canEdit(date) || st.days[date]) return false;
    const type = T.TYPES.includes(hint) ? hint : T.planned(date).type;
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
  App.openTrainPicker = (date) => {
    if (!App.canEdit(date)) return;
    const e = App.state.days[date], p = T.planned(date);
    tp = { date, type: e ? e.type : p.type, label: e ? e.label || "" : "" };
    App.openSheet(trainPickerSheet);
  };
  function trainPickerSheet() {
    const p = T.planned(tp.date), e = App.state.days[tp.date];
    const row = (type) => `<button type="button" class="opt-row" data-act="tp-sel" data-type="${esc(type)}" aria-pressed="${tp.type === type}">
      <span>${esc(App.label(type))}${p.type === type ? " <em>planejado</em>" : ""}</span><i class="tick">${CHECK}</i></button>`;
    const recents = recentLabels();
    const needName = tp.type === OTHER && !tp.label.trim();
    return `<p class="eyebrow">${esc(longDate(tp.date))}</p><h2>Qual treino você fez?</h2>
      <p class="label" style="margin:16px 0 4px">Academia</p>${T.GYM_TYPES.map(row).join("")}
      <p class="label" style="margin:16px 0 4px">Cardio e outras atividades</p>${T.CARDIO_KINDS.filter((k) => k !== OTHER).map(row).join("")}${row(OTHER)}
      ${tp.type === OTHER ? `<label class="field"><span>Nome da atividade</span><input type="text" id="tpLabel" data-input="tp-label" value="${esc(tp.label)}" maxlength="40" placeholder="Ex.: Natação, Jiu-jitsu, Caminhada" autocomplete="off"></label>
        ${recents.length ? `<div class="chips" style="margin-top:10px">${recents.map((r) => `<button type="button" class="chip" data-act="tp-recent" data-label="${esc(r)}">${esc(r)}</button>`).join("")}</div>` : ""}` : ""}
      <button type="button" class="btn primary" id="tpDone" data-act="tp-done" ${needName ? "disabled" : ""}>${CHECK} ${e ? "Salvar alteração" : "Concluído"}</button>
      <button type="button" class="link" data-act="close">Cancelar</button>`;
  }

  /* ---------- Telas: Hoje ---------- */
  function workoutOf(date) { return App.state.workouts.filter((w) => w.date === date); }

  function todayCard(S, t) {
    const st = App.state, p = T.planned(t);
    let note = "";
    if (!S.started) {
      const n = S.daysToStart;
      note = `<section class="card note"><p><b>O plano de 2027 começa em ${n} ${n === 1 ? "dia" : "dias"}</b> (${brDate(T.PLAN_START)}). Até lá, tudo o que você registrar fica no histórico, mas <b>não conta na meta de 2027</b>.</p>
        ${App.isTest() ? "" : '<button type="button" class="link-inline" data-act="tab" data-tab="ajustes">Quer só experimentar? Use o modo teste em Ajustes</button>'}</section>`;
    } else if (S.ended) {
      note = `<section class="card note"><p><b>O plano de 2027 terminou</b> em ${brDate(T.PLAN_END)}: ${S.done} de ${S.targetTotal} treinos, média de ${num1(S.avg)} por semana. Novos registros ficam no histórico e nas suas metas.</p></section>`;
    }
    const e = st.days[t], ws = workoutOf(t), cs = st.cardio.filter((c) => c.date === t);
    const lw = ws[ws.length - 1], lc = cs[cs.length - 1];
    const logged = (lw ? `<button type="button" class="logged" data-act="wk-detail" data-id="${esc(lw.id)}">${CHECK}<span>Treino registrado · ${T.workoutStats(lw).sets} séries</span><i>ver</i></button>` : "")
      + (lc ? `<button type="button" class="logged" data-act="cd-detail" data-id="${esc(lc.id)}">${CHECK}<span>Cardio registrado · ${esc(lc.kind === "Outro" && lc.name ? lc.name : lc.kind)}${lc.minutes ? " · " + lc.minutes + " min" : ""}</span><i>ver</i></button>` : "");
    let action;
    if (e) {
      action = `<div class="done-state">${CHECK} Treino feito · ${esc(App.dayLabel(e))}</div>
        ${T.inPlan(t) ? "" : '<p class="muted small center" style="margin-top:8px">Fora do plano de 2027: fica no histórico e não conta na meta.</p>'}
        ${T.CARDIO_KINDS.includes(e.type) && !lc ? `<button type="button" class="btn secondary" data-act="cd-new" data-kind="${esc(e.type)}" data-name="${esc(e.label || "")}">Registrar detalhes do cardio (tempo, distância)</button>` : ""}
        <div class="link-row"><button type="button" class="link" data-act="tp-open" data-date="${t}">Alterar treino</button>
        <button type="button" class="link" data-act="toggle" data-date="${t}">Desfazer</button></div>`;
    } else {
      action = `<button type="button" class="btn primary" data-act="tp-open" data-date="${t}">${CHECK} Marcar treino de hoje</button>`;
    }
    return note + `<section class="card"><p class="label">${T.inPlan(t) ? "Treino planejado" : "Treino da semana"}</p>
      <h2>${esc(App.planName(t))}</h2><p class="muted small" style="margin-top:2px">${esc(p.time)}</p>
      ${logged}${action}
      </section>`;
  }

  function activeCard() {
    const a = App.state.active;
    if (!a) return "";
    return `<section class="card live"><p class="label">Treino em andamento</p>
      <div class="row"><div><h2>${esc(a.name)}</h2><p class="muted small"><span class="wk-time">${clock(Math.floor((Date.now() - a.startedAt) / 1000))}</span> · ${a.exercises.length} ${a.exercises.length === 1 ? "exercício" : "exercícios"}</p></div>
      <button type="button" class="btn-sm primary" data-act="wk-open">Continuar</button></div></section>`;
  }

  function weekCard(S, t) {
    const W = T.weekFor(App.state, t);
    const goal = S.goal;
    const hit = W.count >= goal;
    const msg = hit ? "Meta da semana batida" : `Faltam ${goal - W.count} para a meta da semana`;
    return `<section class="card"><div class="row"><p class="label" style="margin:0">Esta semana</p>
        <b>${W.count}<span class="muted">/${goal}</span></b></div>
      <div class="week">${W.days.map((d) => {
        const off = !App.canEdit(d.date);
        const dt = T.parse(d.date);
        return `<button type="button" class="day${d.done ? " done" : ""}${d.today ? " today" : ""}" data-act="open" data-date="${d.date}" ${off ? "disabled" : ""}
          aria-label="${esc(longDate(d.date))}${d.done ? ", treino feito" : ""}">
          <span>${WD_LETTER[dt.getDay()]}</span><span class="dot">${d.done ? CHECK : dt.getDate()}</span></button>`;
      }).join("")}</div>
      <div class="bar${hit ? " good" : ""}"><i style="width:${Math.min(100, (W.count / goal) * 100)}%"></i></div>
      <p class="muted small" style="margin-top:10px">${msg}</p></section>`;
  }

  function yearCard(S) {
    const pct = S.targetTotal ? Math.min(100, (S.done / S.targetTotal) * 100) : 0;
    const diffTxt = !S.started ? "—" : (S.diff > 0 ? "+" : "") + S.diff;
    const diffCls = !S.started ? "" : S.diff >= 0 ? "pos" : "neg";
    return `<section class="card"><p class="label">Ano de 2027</p>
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
      ${dk.counted ? `<p class="muted small" style="margin-top:4px">≈ ${num0(dk.total)} kcal registradas${App.state.kcalGoal ? " de " + num0(App.state.kcalGoal) : ""}</p>` : ""}
      ${hasPlan ? "" : '<p class="muted small" style="margin-top:4px">Envie o PDF do seu plano na aba Dieta.</p>'}</div>
      <button type="button" class="btn-sm" data-act="tab" data-tab="dieta">Abrir</button></div>
      <div class="bar"><i style="width:${m.total ? (m.logged / m.total) * 100 : 0}%"></i></div></section>`;
  }

  App.views.hoje = (S) => {
    const t = App.today();
    return `<header class="top"><p class="eyebrow">${esc(longDate(t))}</p><h1>Hoje</h1></header>${activeCard()}${todayCard(S, t)}${weekCard(S, t)}${dietCard(t)}${App.goalsCard ? App.goalsCard() : ""}${yearCard(S)}`;
  };

  /* ---------- Telas: Progresso (calendário + estatísticas) ---------- */
  const calMin = { y: 2026, m: 0 }, calMax = { y: 2030, m: 11 };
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
    let count = 0, cells = "";
    for (let i = 0; i < lead; i++) cells += '<span class="blank"></span>';
    for (let d = 1; d <= days; d++) {
      const date = `${cal.y}-${mm}-${String(d).padStart(2, "0")}`;
      const done = !!st.days[date] && date <= t;
      if (done) count++;
      const cls = ["cell", !T.inPlan(date) ? "outplan" : "", date > t ? "future" : "", done ? "done" : "", date === t ? "today" : ""].join(" ").replace(/\s+/g, " ").trim();
      cells += `<button type="button" class="${cls}" data-act="open" data-date="${date}" ${App.canEdit(date) ? "" : "disabled"}
        aria-label="${esc(longDate(date))}${done ? ", treino feito" : ""}${T.inPlan(date) ? "" : ", fora do plano de 2027"}">${d}</button>`;
    }
    return `<section class="card"><div class="cal-head">
        <button type="button" class="icon-btn" data-act="cal" data-dir="-1" aria-label="Mês anterior" ${calIdx(cal) <= calIdx(calMin) ? "disabled" : ""}><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg></button>
        <div style="text-align:center"><h2>${MONTHS[cal.m]} de ${cal.y}</h2><p class="muted small">${count} ${count === 1 ? "treino" : "treinos"} no mês</p></div>
        <button type="button" class="icon-btn" data-act="cal" data-dir="1" aria-label="Próximo mês" ${calIdx(cal) >= calIdx(calMax) ? "disabled" : ""}><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></button>
      </div>
      <div class="cal">${WD_LETTER.map((l) => `<span class="wd">${l}</span>`).join("")}${cells}</div>
      <div class="legend" style="margin-top:12px"><span><i style="background:var(--accent)"></i>dentro do plano (conta na meta)</span><span><i style="border:2px solid var(--accent);background:transparent"></i>fora do plano (só histórico)</span></div></section>
      <p class="muted small" style="padding:0 4px">Toque em um dia para registrar. O plano de 2027 vai de ${shortDate(T.PLAN_START)}/2027 a ${shortDate(T.PLAN_END)}/2027; só os dias dentro dele contam na meta. Dias futuros ficam bloqueados.</p>`;
  }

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
      return `<div class="mrow"><span>${MONTHS[m.m].slice(0, 3)}</span><div class="bar${m.count >= Math.round(m.target) && m.start <= S.asOf ? " good" : ""}"><i style="width:${p}%"></i></div><b>${m.count}<span class="muted"> / ${num0(m.target)}</span></b></div>`;
    }).join("");
    return `<section class="card"><p class="label">Total no ano · meta ${S.goal} por semana</p>
        <p class="big">${S.done} <small>/ ${S.targetTotal} · ${pct}%</small></p>
        <div class="bar"><i style="width:${Math.min(100, pct)}%"></i></div>
        ${outside ? `<p class="muted small" style="margin-top:8px">+ ${outside} ${outside === 1 ? "treino registrado" : "treinos registrados"} fora do plano de 2027 (não contam na meta).</p>` : ""}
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
  }

  App.views.progresso = (S) => `<header class="top"><p class="eyebrow">Meta: ${S.goal} treinos por semana</p><h1>Progresso</h1></header>
    <div class="seg" role="tablist" aria-label="Seção">
      <button type="button" role="tab" data-act="prog" data-prog="calendario" aria-selected="${App.ui.prog === "calendario"}">Calendário</button>
      <button type="button" role="tab" data-act="prog" data-prog="estatisticas" aria-selected="${App.ui.prog === "estatisticas"}">Estatísticas</button>
      <button type="button" role="tab" data-act="prog" data-prog="metas" aria-selected="${App.ui.prog === "metas"}">Metas</button></div>
    ${App.ui.prog === "calendario" ? viewCalendario(S) : App.ui.prog === "metas" ? (App.renderMetas ? App.renderMetas(S) : "") : viewEstatisticas(S)}`;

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
        <p class="label" style="margin:16px 0 6px">Dados de teste guardados</p>
        <p class="muted small">${peek ? esc(peekText(peek)) : "Nenhum."}</p>
        <button type="button" class="btn danger" data-act="test-wipe" ${peek || App.meta.teste ? "" : "disabled"} style="margin-top:10px">Apagar dados de teste</button></section>
      <section class="card"><p class="label">Backup dos ${test ? "dados de teste" : "dados reais"}</p>
        <p class="muted small">Os dados ficam salvos <b>neste aparelho e navegador</b>. Se limpar os dados do navegador ou trocar de celular, eles somem. Exporte um backup de vez em quando.</p>
        <button type="button" class="btn secondary" data-act="export">Exportar backup (${nCheck} check-ins · ${nw} treinos · ${st.goals.length} metas)</button>
        <button type="button" class="btn secondary" data-act="import">Importar backup</button></section>
      <section class="card"><p class="label">Preferências</p>
        <div class="row"><div><b>Meta semanal de treinos</b><p class="muted small">${S.goal} por semana · plano de 2027: ${S.targetTotal} treinos</p></div>
        <div class="stepper"><button type="button" class="icon-btn" data-act="goal" data-dir="-1" aria-label="Diminuir meta" ${S.goal <= 1 ? "disabled" : ""}>−</button>
        <button type="button" class="icon-btn" data-act="goal" data-dir="1" aria-label="Aumentar meta" ${S.goal >= 7 ? "disabled" : ""}>+</button></div></div>
        <div class="row" style="margin-top:16px"><div><b>Descanso entre séries</b><p class="muted small">${restTxt}</p></div>
        <div class="stepper"><button type="button" class="icon-btn" data-act="rest-step" data-dir="-1" aria-label="Diminuir descanso" ${st.restSec <= 15 ? "disabled" : ""}>−</button>
        <button type="button" class="icon-btn" data-act="rest-step" data-dir="1" aria-label="Aumentar descanso" ${st.restSec >= 600 ? "disabled" : ""}>+</button></div></div></section>
      <section class="card"><p class="label">Zona de perigo</p>
        <button type="button" class="btn danger" data-act="reset" style="margin-top:0">${test ? "Apagar tudo o que está no modo teste" : "Apagar todos os dados reais"}</button>
        <p class="muted small" style="margin-top:8px">${test ? "Só afeta o espaço de teste." : "Apaga treinos, refeições, plano alimentar e metas reais. Pede confirmação digitada."}</p></section>
      <p class="muted small" style="padding:0 4px">Plano de 2027: ${shortDate(T.PLAN_START)}/2027 a ${shortDate(T.PLAN_END)}/2027 · semana de domingo a sábado.</p>`;
  };

  /* ---------- Janela de um dia já marcado ---------- */
  function daySheet(date) {
    const e = App.state.days[date];
    if (!e) return "";
    return `<p class="eyebrow">${esc(longDate(date))}</p><h2>${esc(App.dayLabel(e))}</h2>
      <p class="muted small" style="margin-top:2px">Planejado: ${esc(App.planName(date))}</p>
      <div class="done-state">${CHECK} Treino feito</div>
      <textarea data-input="day-note" data-date="${date}" maxlength="500" placeholder="Anotação (opcional)" aria-label="Anotação do treino">${esc(e.note)}</textarea>
      <button type="button" class="btn secondary" data-act="tp-open" data-date="${date}">Alterar treino</button>
      <button type="button" class="btn secondary" data-act="toggle" data-date="${date}">Remover treino deste dia</button>
      <button type="button" class="link" data-act="close">Fechar</button>`;
  }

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
  const A = App.actions;
  A.tab = (el) => {
    App.ui.tab = TABS.includes(el.dataset.tab) ? el.dataset.tab : "hoje";
    history.replaceState(history.state, "", "#" + App.ui.tab);
    App.render(); window.scrollTo(0, 0);
  };
  A.prog = (el) => { App.ui.prog = el.dataset.prog; App.render(); };
  A.toggle = (el) => toggleDay(el.dataset.date);
  A.open = (el) => {
    const d = el.dataset.date;
    if (!App.canEdit(d)) return;
    if (App.state.days[d]) App.openSheet(() => daySheet(d)); else App.openTrainPicker(d);
  };
  A["tp-open"] = (el) => App.openTrainPicker(el.dataset.date);
  A["tp-sel"] = (el) => {
    if (!T.TYPES.includes(el.dataset.type)) return;
    tp.type = el.dataset.type; App.refreshSheet();
    const i = $("tpLabel"); if (i) i.focus();
  };
  App.inputs["tp-label"] = (el) => { tp.label = el.value.slice(0, 40); const b = $("tpDone"); if (b) b.disabled = tp.type === OTHER && !tp.label.trim(); };
  A["tp-recent"] = (el) => { tp.label = el.dataset.label; App.refreshSheet(); };
  A["tp-done"] = () => {
    if (!tp || !App.canEdit(tp.date)) return;
    const label = tp.type === OTHER ? tp.label.trim().slice(0, 40) : "";
    if (tp.type === OTHER && !label) { App.toast("Escreva o nome da atividade"); return; }
    const old = App.state.days[tp.date];
    App.state.days[tp.date] = { type: tp.type, label, note: old ? old.note : "" };
    try { navigator.vibrate && navigator.vibrate(18); } catch (e) {}
    save(); App.closeSheet(); App.render(); App.toast("Treino marcado como feito");
  };
  A.close = () => App.closeSheet();
  A.cal = (el) => { const i = calIdx(cal) + Number(el.dataset.dir); cal = calClamp({ y: Math.floor(i / 12), m: i % 12 }); App.render(); };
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
  A["test-on"] = () => switchMode({ teste: true, hoje: null });
  A["test-off"] = () => switchMode({ teste: false, hoje: null });
  A["test-real-date"] = () => { App.meta = { teste: true, hoje: null }; try { localStorage.setItem(META_KEY, JSON.stringify(App.meta)); } catch (e) {} cal = calClamp(ymOf(App.today())); App.render(); };
  A["test-sim-date"] = () => { App.meta = { teste: true, hoje: App.meta.hoje || T.PLAN_START }; try { localStorage.setItem(META_KEY, JSON.stringify(App.meta)); } catch (e) {} cal = calClamp(ymOf(App.today())); App.render(); };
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

  A.export = () => {
    const st = App.state;
    const data = JSON.stringify({ app: "treinos-2027", version: 2, exportedAt: new Date().toISOString(), ...st }, null, 2);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([data], { type: "application/json" }));
    a.download = `treinos-2027-backup-${T.fmt(new Date())}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  A.import = () => $("importFile").click();
  $("importFile").addEventListener("change", (ev) => {
    const file = ev.target.files && ev.target.files[0];
    ev.target.value = "";
    if (!file) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const next = T.normalizeState(JSON.parse(String(r.result)));
        const n = Object.keys(next.days).length, nw = next.workouts.length;
        if (confirm(`Substituir os dados atuais por ${n} check-ins e ${nw} treinos registrados deste arquivo?`)) { App.state = next; save(); App.render(); App.toast("Backup importado"); }
      } catch (e) { alert("Não consegui ler esse arquivo. Use um backup exportado por este site."); }
    };
    r.readAsText(file);
  });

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
    App.ui.tab = TABS.includes(h) ? h : h === "calendario" || h === "estatisticas" ? "progresso" : "hoje";
    if (h === "estatisticas") App.ui.prog = "estatisticas";
    App.render();
    if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register("sw.js").catch(() => {});
  };
})();
