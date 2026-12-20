/* Aba Progresso > Metas: metas pessoais de qualquer tipo (sequência, contagem por período, valor com alvo). */
(function () {
  "use strict";
  const App = window.App, T = App.T, A = App.actions, esc = App.esc, G = window.Goals;
  const $ = (id) => document.getElementById(id);
  const CHECK = App.CHECK;

  const fmt = (n) => (n === null || n === undefined || Number.isNaN(n) ? "—" : Number(n).toLocaleString("pt-BR", { maximumFractionDigits: 2 }));
  const toNum = (v) => { const s = String(v).trim(); const n = Number(s.replace(",", ".")); return s === "" || !Number.isFinite(n) ? null : n; };
  const KIND = { streak: "Sequência", count: "Contagem", value: "Valor" };
  const PER_NOW = { day: "hoje", week: "nesta semana", month: "neste mês", year: "neste ano", total: "no total" };
  const PER_SEG = { day: "dias seguidos", week: "semanas seguidas", month: "meses seguidos", year: "anos seguidos" };
  const PER_PL = { day: "dias", week: "semanas", month: "meses", year: "anos" };
  const PER_BTN = { day: "Dia", week: "Semana", month: "Mês", year: "Ano", total: "Total" };
  const goal = (id) => App.state.goals.find((g) => g.id === id);
  const view = (g) => G.view(App.state, g, App.today());

  function summary(g, v) {
    const u = g.unit ? " " + g.unit : "";
    if (g.kind === "streak") {
      if (!v.started) return { main: "Começa em " + App.brDate(g.start), sub: "", pct: 0 };
      const sub = v.done ? "Meta de dias concluída!" : v.failedToday ? "Recaída registrada hoje. Amanhã recomeça." : `Melhor sequência: ${v.best} ${v.best === 1 ? "dia" : "dias"}${v.daysLeft !== null ? " · faltam " + v.daysLeft : ""}`;
      return { main: `${v.days} ${v.days === 1 ? "dia" : "dias"}${g.target ? " de " + g.target : ""}`, sub, pct: v.pct };
    }
    if (g.kind === "count") {
      let sub = PER_NOW[g.period] + (g.auto ? " · automática" : "");
      if (g.period !== "total" && v.played) sub += ` · ${v.hits} de ${v.played} ${PER_PL[g.period]} na meta`;
      if (g.period === "total" && v.daysLeft !== null) sub += v.daysLeft >= 0 ? ` · faltam ${v.daysLeft} dias${v.perDay ? " (≈ " + fmt(v.perDay) + u + " por dia)" : ""}` : " · prazo encerrado";
      return { main: `${fmt(v.value)} / ${fmt(g.target)}${u}`, sub, pct: v.pct };
    }
    return { main: v.current === null ? "Sem registros" : fmt(v.current) + u, sub: `Meta: ${fmt(g.target)}${u}` + (v.current !== null ? (v.done ? " · alcançada!" : " · faltam " + fmt(v.remaining) + u) : ""), pct: v.pct };
  }
  function badge(g, v) {
    if (g.status === "done") return '<span class="badge b-sim">Concluída</span>';
    if (g.status === "archived") return '<span class="badge">Arquivada</span>';
    if (v.done || (g.kind === "count" && v.periodHit && g.period !== "total")) return '<span class="badge b-sim">' + (v.done ? "Atingida" : "Meta do período") + "</span>";
    if (v.expired) return '<span class="badge b-bad">Prazo vencido</span>';
    return `<span class="badge">${KIND[g.kind]}</span>`;
  }

  function card(g) {
    const v = view(g), s = summary(g, v);
    const quick = g.status !== "active" ? "" : g.kind === "count" && !g.auto
      ? `<div class="goal-actions"><button type="button" class="btn-sm" data-act="goal-plus" data-id="${esc(g.id)}">+1</button><button type="button" class="btn-sm" data-act="goal-log" data-id="${esc(g.id)}">Registrar…</button></div>`
      : g.kind === "value" ? `<div class="goal-actions"><button type="button" class="btn-sm" data-act="goal-log" data-id="${esc(g.id)}">Registrar valor</button></div>` : "";
    return `<section class="card goal"><button type="button" class="goal-main" data-act="goal-open" data-id="${esc(g.id)}" aria-label="Abrir meta ${esc(g.name)}">
      <div class="row"><b>${esc(g.name)}</b>${badge(g, v)}</div><p class="goal-big">${esc(s.main)}</p>
      <div class="bar${v.done || g.status === "done" ? " good" : ""}"><i style="width:${Math.round(s.pct * 100)}%"></i></div>
      ${s.sub ? `<p class="muted small" style="margin-top:8px">${esc(s.sub)}</p>` : ""}</button>${quick}</section>`;
  }

  App.goalSummary = summary; App.goalBadge = badge; App.goalView = view; App.GOAL_KIND = KIND; App.PER_NOW = PER_NOW;
  App.renderMetas = (S) => {
    const goals = App.state.goals, active = goals.filter((g) => g.status === "active"), rest = goals.filter((g) => g.status !== "active");
    const planCard = `<section class="card goal"><button type="button" class="goal-main" data-act="plan-edit" aria-label="Editar o plano ${esc(S.plan.name)}"><div class="row"><b>Treinar ${S.goal}x por semana</b><span class="badge b-ok">${esc(S.plan.name)}</span></div>
      <p class="goal-big">${S.done} / ${S.targetTotal} treinos</p><div class="bar"><i style="width:${S.targetTotal ? Math.min(100, (S.done / S.targetTotal) * 100) : 0}%"></i></div>
      <p class="muted small" style="margin-top:8px">${S.started ? (S.ended ? "plano encerrado" : "média de " + App.num1(S.avg) + " por semana") : "começa em " + S.daysToStart + " dias (" + App.brDate(S.plan.start) + ")"} · automática · toque para editar</p></button></section>`;
    const ideas = `<section class="card"><p class="label">Ideias para começar</p><div class="chips">${G.TEMPLATES.map((t, i) => `<button type="button" class="chip" data-act="goal-tpl" data-i="${i}">${esc(t.label)}</button>`).join("")}</div></section>`;
    return `${planCard}
      ${active.map(card).join("")}
      ${goals.length ? "" : ideas}
      <button type="button" class="btn primary" data-act="goal-new" style="margin-top:4px">+ Nova meta</button>
      ${goals.length && active.length < 3 ? ideas : ""}
      ${rest.length ? `<details class="card sec"><summary><b>Concluídas e arquivadas (${rest.length})</b></summary><div style="margin-top:12px">${rest.map(card).join("")}</div></details>` : ""}`;
  };
  A["goal-plan"] = () => { App.closeSheet(); App.ui.prog = "estatisticas"; App.ui.statsSel = "plan"; App.render(); };

  /* ---------- resumo na aba Hoje ---------- */
  App.goalsCard = () => {
    const active = App.state.goals.filter((g) => g.status === "active").slice(0, 4);
    if (!active.length) return "";
    return `<section class="card"><div class="row"><p class="label" style="margin:0">Suas metas</p><button type="button" class="link-inline" data-act="goals-all">Ver todas</button></div>
      ${active.map((g) => { const v = view(g), s = summary(g, v); return `<button type="button" class="goal-row" data-act="goal-open" data-id="${esc(g.id)}"><span><b>${esc(g.name)}</b><i>${esc(s.main)}</i></span>
        <span class="mini"><i style="width:${Math.round(s.pct * 100)}%"></i></span></button>`; }).join("")}</section>`;
  };
  A["goals-all"] = () => { App.ui.tab = "progresso"; App.ui.prog = "metas"; history.replaceState(history.state, "", "#progresso"); App.render(); window.scrollTo(0, 0); };

  /* ---------- criar / editar ---------- */
  let gf = null;
  const blankForm = () => ({ id: null, agenda: true, name: "", kind: "streak", start: App.today(), end: "", target: "", unit: "", period: "week", auto: "", direction: "down", startValue: "", note: "", status: "active", createdAt: 0 });
  function openForm(init) { gf = { ...blankForm(), ...init }; App.openSheet(formSheet, { tall: true }); }
  A["goal-new"] = () => openForm({});
  A["goal-tpl"] = (el) => {
    const t = G.TEMPLATES[Number(el.dataset.i)].goal;
    openForm({ name: t.name, kind: t.kind, target: t.target !== undefined ? String(t.target) : "", unit: t.unit || "", period: t.period || "week", auto: t.auto || "", direction: t.direction || "down" });
  };
  A["goal-edit"] = (el) => {
    const g = goal(el.dataset.id); if (!g) return;
    openForm({ id: g.id, agenda: g.agenda !== false, name: g.name, kind: g.kind, start: g.start, end: g.end || "", target: g.target === null ? "" : String(g.target), unit: g.unit, period: g.period, auto: g.auto || "",
      direction: g.direction, startValue: g.startValue === null ? "" : String(g.startValue), note: g.note, status: g.status, createdAt: g.createdAt });
  };
  const KIND_HELP = {
    streak: "Conta os dias seguidos desde o início (ex.: 100 dias sem beber, sem redes sociais). Se falhar, você registra a recaída e a contagem recomeça.",
    count: "Quanto você fez por dia, semana, mês ou ano (ex.: 2 L de água por dia, 20 livros no ano). Pode ser manual ou calculada automaticamente a partir dos seus treinos e da dieta.",
    value: "Acompanha um número até um alvo (ex.: peso de 80 para 75 kg, medidas, percentual de gordura).",
  };
  function formSheet() {
    const k = gf.kind;
    const chips = (items, cur, act, attr) => `<div class="chips">${items.map(([v, l]) => `<button type="button" class="chip" data-act="${act}" data-${attr}="${v}" aria-pressed="${cur === v}">${l}</button>`).join("")}</div>`;
    return `<p class="eyebrow">${gf.id ? "Editar" : "Nova"} meta</p><h2>${gf.id ? esc(gf.name || "Meta") : "Criar meta"}</h2>
      ${!gf.id ? `<p class="label" style="margin:14px 0 6px">Começar de uma ideia</p><div class="chips scroll">${G.TEMPLATES.map((t, i) => `<button type="button" class="chip" data-act="gf-tpl" data-i="${i}">${esc(t.label)}</button>`).join("")}</div>` : ""}
      <label class="field"><span>Nome da meta</span><input type="text" data-input="gf-name" value="${esc(gf.name)}" maxlength="60" placeholder="Ex.: 100 dias sem beber" autocomplete="off"></label>
      <p class="label" style="margin:16px 0 6px">Tipo de meta</p>
      <div class="seg tight" role="group" aria-label="Tipo de meta">${["streak", "count", "value"].map((x) => `<button type="button" data-act="gf-kind" data-kind="${x}" aria-pressed="${k === x}">${KIND[x]}</button>`).join("")}</div>
      <p class="muted small">${KIND_HELP[k]}</p>
      ${k === "streak" ? `<label class="field"><span>Meta de dias (opcional)</span><input type="text" inputmode="numeric" data-input="gf-target" value="${esc(gf.target)}" placeholder="Ex.: 100" autocomplete="off"></label>` : ""}
      ${k === "count" ? `<div class="two-col"><label class="field"><span>Meta (quantidade)</span><input type="text" inputmode="decimal" data-input="gf-target" value="${esc(gf.target)}" placeholder="Ex.: 5" autocomplete="off"></label>
        <label class="field"><span>Unidade (opcional)</span><input type="text" data-input="gf-unit" value="${esc(gf.unit)}" maxlength="12" placeholder="Ex.: L, livros" autocomplete="off"></label></div>
        <p class="label" style="margin:16px 0 6px">A cada…</p>${chips(Object.keys(PER_BTN).map((p) => [p, PER_BTN[p]]), gf.period, "gf-period", "period")}
        <label class="field"><span>Como contar</span><select data-change="gf-auto"><option value="">Manual: eu registro</option>${Object.keys(G.AUTO_NAME).map((a) => `<option value="${a}" ${gf.auto === a ? "selected" : ""}>${esc(G.AUTO_NAME[a])}</option>`).join("")}</select></label>` : ""}
      ${k === "value" ? `<div class="two-col"><label class="field"><span>Valor inicial (opcional)</span><input type="text" inputmode="decimal" data-input="gf-startv" value="${esc(gf.startValue)}" placeholder="Ex.: 80" autocomplete="off"></label>
        <label class="field"><span>Valor alvo</span><input type="text" inputmode="decimal" data-input="gf-target" value="${esc(gf.target)}" placeholder="Ex.: 75" autocomplete="off"></label></div>
        <label class="field"><span>Unidade (opcional)</span><input type="text" data-input="gf-unit" value="${esc(gf.unit)}" maxlength="12" placeholder="Ex.: kg, cm, %" autocomplete="off"></label>
        <p class="label" style="margin:16px 0 6px">Quero…</p>${chips([["down", "Diminuir"], ["up", "Aumentar"]], gf.direction, "gf-dir", "dir")}` : ""}
      <div class="two-col"><label class="field"><span>Início</span><input type="date" data-change="gf-start" value="${gf.start}" min="${T.MIN_DATE}"></label>
        <label class="field"><span>Prazo (opcional)</span><input type="date" data-change="gf-end" value="${gf.end}" min="${gf.start}"></label></div>
      <button type="button" class="switch-row" role="switch" aria-checked="${gf.agenda}" data-act="gf-agenda" style="margin-top:10px"><span><b>Mostrar na agenda do dia</b><i>Aparece em Hoje e na Agenda para registrar e confirmar</i></span><span class="sw" aria-hidden="true"></span></button>
      <label class="field"><span>Anotação (opcional)</span><input type="text" data-input="gf-note" value="${esc(gf.note)}" maxlength="200" placeholder="Por que essa meta importa?" autocomplete="off"></label>
      <button type="button" class="btn primary" data-act="gf-save">${gf.id ? "Salvar alterações" : "Criar meta"}</button>
      <button type="button" class="link" data-act="close">Cancelar</button>`;
  }
  const FIELDS = { "gf-name": "name", "gf-target": "target", "gf-unit": "unit", "gf-startv": "startValue", "gf-note": "note" };
  for (const [name, key] of Object.entries(FIELDS)) App.inputs[name] = (el) => { gf[key] = el.value; };
  App.changes["gf-start"] = (el) => { gf.start = el.value; };
  App.changes["gf-end"] = (el) => { gf.end = el.value; };
  App.changes["gf-auto"] = (el) => { gf.auto = el.value; if (gf.auto && gf.period === "total") gf.period = "week"; };
  A["gf-agenda"] = () => { gf.agenda = !gf.agenda; App.refreshSheet(); };
  A["gf-kind"] = (el) => { gf.kind = el.dataset.kind; App.refreshSheet(); };
  A["gf-period"] = (el) => { gf.period = el.dataset.period; App.refreshSheet(); };
  A["gf-dir"] = (el) => { gf.direction = el.dataset.dir; App.refreshSheet(); };
  A["gf-tpl"] = (el) => { const t = G.TEMPLATES[Number(el.dataset.i)].goal; Object.assign(gf, { name: t.name, kind: t.kind, target: t.target !== undefined ? String(t.target) : "", unit: t.unit || "", period: t.period || "week", auto: t.auto || "", direction: t.direction || "down" }); App.refreshSheet(); };
  A["gf-save"] = () => {
    const name = gf.name.replace(/\s+/g, " ").trim();
    if (!name) { App.toast("Dê um nome à meta"); return; }
    if (!T.isValidDate(gf.start)) { App.toast("Escolha a data de início"); return; }
    if (gf.end && (!T.isValidDate(gf.end) || gf.end < gf.start)) { App.toast("O prazo precisa ser depois do início"); return; }
    const target = toNum(gf.target), sv = toNum(gf.startValue);
    if (gf.kind === "count" && !(target > 0)) { App.toast("Informe a meta (um número maior que zero)"); return; }
    if (gf.kind === "value" && target === null) { App.toast("Informe o valor alvo"); return; }
    if (gf.kind === "streak" && gf.target.trim() !== "" && !(target > 0)) { App.toast("A meta de dias precisa ser maior que zero"); return; }
    const direction = gf.kind === "value" && sv !== null ? (target < sv ? "down" : "up") : gf.direction;
    const raw = { id: gf.id || "g" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name, kind: gf.kind, start: gf.start, end: gf.end || null,
      target: gf.kind === "streak" && gf.target.trim() === "" ? null : target, unit: gf.unit.trim(), period: gf.kind === "count" ? gf.period : "week", auto: gf.kind === "count" ? gf.auto || null : null,
      direction, startValue: gf.kind === "value" ? sv : null, stats: (goal(gf.id) || {}).stats, agenda: gf.agenda, note: gf.note, status: gf.status, createdAt: gf.createdAt || Date.now() };
    const clean = T.normalizeState({ goals: [raw] }).goals[0];
    if (!clean) { App.toast("Confira os campos da meta"); return; }
    const list = App.state.goals, i = list.findIndex((g) => g.id === clean.id);
    if (i >= 0) list[i] = clean; else list.push(clean);
    App.save(); App.closeSheet(); App.ui.prog = "metas"; App.render(); App.toast(i >= 0 ? "Meta atualizada" : "Meta criada");
  };

  /* ---------- registrar ---------- */
  let lg = null; // { id, date, value }
  A["goal-plus"] = (el) => {
    const g = goal(el.dataset.id); if (!g) return;
    const day = T.isValidDate(el.dataset.date) && el.dataset.date <= App.today() && el.dataset.date >= g.start ? el.dataset.date : App.today();
    G.addLog(App.state, g.id, day, 1, "add"); App.save(); App.render(); App.toast("+1 registrado");
  };
  A["goal-log"] = (el) => {
    const g = goal(el.dataset.id); if (!g) return;
    lg = { id: g.id, date: T.isValidDate(el.dataset.date) && el.dataset.date <= App.today() && el.dataset.date >= g.start ? el.dataset.date : App.today(), value: g.kind === "count" ? "1" : "" };
    App.openSheet(logSheet);
  };
  function logSheet() {
    const g = goal(lg.id); if (!g) return "";
    const streak = g.kind === "streak", u = g.unit ? " (" + g.unit + ")" : "";
    return `<p class="eyebrow">${esc(g.name)}</p><h2>${streak ? "Registrar recaída" : g.kind === "count" ? "Registrar" + u : "Registrar valor" + u}</h2>
      ${streak ? '<p class="muted small" style="margin-top:6px">A sequência zera neste dia e recomeça no dia seguinte. A sua melhor sequência fica guardada.</p>' : ""}
      <label class="field"><span>Data</span><input type="date" data-change="lg-date" value="${lg.date}" min="${g.start}" max="${App.today()}"></label>
      ${streak ? "" : `<label class="field"><span>${g.kind === "count" ? "Quantidade (soma ao que já foi registrado no dia)" : "Valor medido"}</span><input type="text" inputmode="decimal" data-input="lg-value" value="${esc(lg.value)}" placeholder="Ex.: ${g.kind === "count" ? "1" : "78,4"}" autocomplete="off"></label>`}
      <button type="button" class="btn ${streak ? "danger" : "primary"}" data-act="lg-save">${streak ? "Registrar recaída" : "Salvar"}</button>
      <button type="button" class="link" data-act="close">Cancelar</button>`;
  }
  App.changes["lg-date"] = (el) => { lg.date = el.value; };
  App.inputs["lg-value"] = (el) => { lg.value = el.value; };
  A["lg-save"] = () => {
    const g = goal(lg.id); if (!g) return;
    if (!T.isValidDate(lg.date) || lg.date > App.today() || lg.date < g.start) { App.toast("Escolha uma data entre o início da meta e hoje"); return; }
    if (g.kind === "streak") G.addLog(App.state, g.id, lg.date, 1, "set");
    else {
      const v = toNum(lg.value);
      if (v === null || v < 0 || (g.kind === "count" && v === 0)) { App.toast("Informe um número válido"); return; }
      G.addLog(App.state, g.id, lg.date, v, g.kind === "count" ? "add" : "set");
    }
    App.save(); App.closeSheet(); App.render(); App.toast(g.kind === "streak" ? "Recaída registrada. A sequência recomeça." : "Registrado");
  };

  /* ---------- detalhes ---------- */
  let gd = null;
  A["goal-open"] = (el) => { if (!goal(el.dataset.id)) return; gd = el.dataset.id; App.openSheet(detailSheet, { tall: true }); };
  function detailSheet() {
    const g = goal(gd); if (!g) return "";
    const v = view(g), s = summary(g, v), u = g.unit ? " " + g.unit : "";
    const L = (App.state.goalLogs[g.id] || {});
    const dates = Object.keys(L).sort().reverse().slice(0, 14);
    const rows = dates.map((d) => `<div class="hx"><span>${esc(App.shortDate(d))}/${d.slice(0, 4)}</span><span>${g.kind === "streak" ? "Recaída" : g.kind === "count" ? "+" + fmt(L[d]) + u : fmt(L[d]) + u}
      <button type="button" class="icon-btn sm" data-act="goal-unlog" data-id="${esc(g.id)}" data-date="${d}" aria-label="Apagar registro de ${esc(d)}">×</button></span></div>`).join("");
    const tiles = g.kind === "streak"
      ? `<div class="tile"><b>${v.days}</b><span>dias seguidos</span></div><div class="tile"><b>${v.best}</b><span>melhor sequência</span></div><div class="tile"><b>${v.fails}</b><span>recaídas</span></div>`
      : g.kind === "count"
        ? `<div class="tile"><b>${fmt(v.value)}</b><span>${PER_NOW[g.period]}</span></div><div class="tile"><b>${fmt(g.target)}</b><span>meta${g.period === "total" ? "" : " por " + (g.period === "day" ? "dia" : g.period === "week" ? "semana" : g.period === "month" ? "mês" : "ano")}</span></div>${g.period !== "total" ? `<div class="tile"><b>${v.streak}</b><span>${PER_SEG[g.period]} na meta</span></div>` : `<div class="tile"><b>${v.daysLeft === null ? "—" : Math.max(0, v.daysLeft)}</b><span>dias até o prazo</span></div>`}`
        : `<div class="tile"><b>${v.current === null ? "—" : fmt(v.current)}</b><span>atual</span></div><div class="tile"><b>${fmt(g.target)}</b><span>alvo</span></div><div class="tile"><b>${v.delta === null ? "—" : (v.delta > 0 ? "+" : "") + fmt(v.delta)}</b><span>desde o início</span></div>`;
    const logBtn = g.status !== "active" ? "" : g.kind === "streak"
      ? '<button type="button" class="btn danger" data-act="goal-log" data-id="' + esc(g.id) + '">Registrar recaída</button>'
      : g.auto ? "" : `<button type="button" class="btn primary" data-act="goal-log" data-id="${esc(g.id)}">${g.kind === "count" ? "Registrar" : "Registrar valor"}</button>`;
    return `<p class="eyebrow">${KIND[g.kind]}${g.auto ? " · automática" : ""}</p><h2>${esc(g.name)}</h2>
      <p class="goal-big" style="margin-top:8px">${esc(s.main)}</p><div class="bar${v.done ? " good" : ""}"><i style="width:${Math.round(s.pct * 100)}%"></i></div>
      <p class="muted small" style="margin-top:8px">${esc(s.sub)}</p>
      <p class="muted small">Início: ${App.brDate(g.start)}${g.end ? " · Prazo: " + App.brDate(g.end) : ""}${g.auto ? " · " + esc(G.AUTO_NAME[g.auto]) : ""}</p>
      ${g.note ? `<p style="margin-top:8px">${esc(g.note)}</p>` : ""}
      <div class="tiles">${tiles}</div>
      ${g.kind === "value" && v.points.length > 1 ? `<svg class="spark" viewBox="0 0 280 56" role="img" aria-label="Evolução"><polyline points="${v.points.slice(-24).map((p, i, a) => { const vals = a.map((x) => x.value), mx = Math.max(...vals), mn = Math.min(...vals), sp = mx - mn || 1; return `${(i / (a.length - 1)) * 272 + 4},${50 - ((p.value - mn) / sp) * 42}`; }).join(" ")}"/></svg>` : ""}
      ${logBtn}
      <button type="button" class="btn secondary" data-act="st-goto" data-id="${esc(g.id)}">Ver estatísticas e gráficos</button>
      ${rows ? `<p class="label" style="margin-top:18px">Registros recentes</p>${rows}` : ""}
      <div class="two-col" style="margin-top:14px"><button type="button" class="btn secondary" style="margin:0" data-act="goal-edit" data-id="${esc(g.id)}">Editar</button>
        ${g.status === "active" ? `<button type="button" class="btn secondary" style="margin:0" data-act="goal-status" data-id="${esc(g.id)}" data-status="done">${CHECK} Concluir</button>` : `<button type="button" class="btn secondary" style="margin:0" data-act="goal-status" data-id="${esc(g.id)}" data-status="active">Reativar</button>`}</div>
      <div class="two-col" style="margin-top:10px">${g.status === "archived" ? "<span></span>" : `<button type="button" class="btn secondary" style="margin:0" data-act="goal-status" data-id="${esc(g.id)}" data-status="archived">Arquivar</button>`}
        <button type="button" class="btn danger" style="margin:0" data-act="goal-delete" data-id="${esc(g.id)}">Excluir</button></div>
      <button type="button" class="link" data-act="close">Fechar</button>`;
  }
  A["goal-unlog"] = (el) => { G.removeLog(App.state, el.dataset.id, el.dataset.date); App.save(); App.render(); };
  A["goal-status"] = (el) => {
    const g = goal(el.dataset.id); if (!g) return;
    g.status = el.dataset.status; App.save(); App.closeSheet(); App.render();
    App.toast(g.status === "done" ? "Meta concluída. Parabéns!" : g.status === "archived" ? "Meta arquivada" : "Meta reativada");
  };
  A["goal-delete"] = (el) => {
    const g = goal(el.dataset.id); if (!g) return;
    if (!confirm(`Excluir a meta "${g.name}" e todos os registros dela? Isso não pode ser desfeito.`)) return;
    G.deleteGoal(App.state, g.id); App.save(); App.closeSheet(); App.render(); App.toast("Meta excluída");
  };

  /* ---------- Plano de treinos (meta, período e rotina da semana) ---------- */
  const WEEKDAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
  let pe = null;
  A["plan-edit"] = () => {
    const st = App.state;
    pe = { name: st.plan.name, goal: st.goal, start: st.plan.start, end: st.plan.end, schedule: st.schedule.map((x) => ({ ...x })) };
    App.openSheet(planSheet, { tall: true });
  };
  function typeOptions(sel) {
    const opt = (t, l) => `<option value="${esc(t)}" ${sel === t ? "selected" : ""}>${esc(l)}</option>`;
    return `<optgroup label="Academia">${T.gymTypes().map((t) => opt(t, App.label(t))).join("")}</optgroup>
      <optgroup label="Cardio e outros">${T.cardioKinds().map((t) => opt(t, App.label(t))).join("")}</optgroup>${opt(T.REST, "Descanso")}`;
  }
  function planSheet() {
    return `<p class="eyebrow">Meta de treinos</p><h2>Editar plano</h2>
      <label class="field"><span>Nome do plano</span><input type="text" data-input="pe-name" value="${esc(pe.name)}" maxlength="40" placeholder="Ex.: Treinos 2028" autocomplete="off"></label>
      <div class="row" style="margin-top:16px"><div><b>Treinos por semana</b><p class="muted small">meta semanal</p></div>
        <div class="stepper"><button type="button" class="icon-btn" data-act="pe-goal" data-dir="-1" aria-label="Diminuir" ${pe.goal <= 1 ? "disabled" : ""}>−</button><b style="min-width:26px;text-align:center;font-size:1.4rem">${pe.goal}</b>
        <button type="button" class="icon-btn" data-act="pe-goal" data-dir="1" aria-label="Aumentar" ${pe.goal >= 7 ? "disabled" : ""}>+</button></div></div>
      <div class="two-col"><label class="field"><span>Início</span><input type="date" data-change="pe-start" value="${pe.start}" min="${T.MIN_DATE}"></label>
        <label class="field"><span>Fim</span><input type="date" data-change="pe-end" value="${pe.end}" min="${pe.start}"></label></div>
      <p class="muted small" style="margin-top:8px">Só os dias dentro desse período contam na meta. O que ficar fora continua no histórico e no calendário.</p>
      <p class="label" style="margin:20px 0 4px">Rotina da semana</p>
      ${WEEKDAYS.map((d, i) => { const x = pe.schedule[i], gym = T.gymTypes().includes(x.type), rest = x.type === T.REST; return `<div class="sched"><b>${d}</b>
        <select data-change="pe-type" data-i="${i}" aria-label="Treino de ${d}">${typeOptions(x.type)}</select>
        ${rest ? "" : `<input type="text" data-input="pe-time" data-i="${i}" value="${esc(x.time)}" maxlength="60" placeholder="Horário (opcional)" aria-label="Horário de ${d}">`}
        ${rest || gym ? "" : `<input type="text" data-input="pe-desc" data-i="${i}" value="${esc(x.desc)}" maxlength="40" placeholder="Detalhe (ex.: HYROX ou futebol)" aria-label="Detalhe de ${d}">`}</div>`; }).join("")}
      <button type="button" class="btn primary" data-act="pe-save">Salvar plano</button>
      <button type="button" class="btn secondary" data-act="goal-plan">Ver estatísticas do plano</button>
      <button type="button" class="link" data-act="pe-reset">Restaurar padrão (nome, datas e rotina)</button>
      <button type="button" class="link" data-act="close">Cancelar</button>`;
  }
  App.inputs["pe-name"] = (el) => { pe.name = el.value; };
  App.inputs["pe-time"] = (el) => { pe.schedule[Number(el.dataset.i)].time = el.value; };
  App.inputs["pe-desc"] = (el) => { pe.schedule[Number(el.dataset.i)].desc = el.value; };
  App.changes["pe-start"] = (el) => { pe.start = el.value; App.refreshSheet(); };
  App.changes["pe-end"] = (el) => { pe.end = el.value; };
  App.changes["pe-type"] = (el) => { pe.schedule[Number(el.dataset.i)].type = el.value; App.refreshSheet(); };
  A["pe-goal"] = (el) => { pe.goal = T.clampGoal(pe.goal + Number(el.dataset.dir)); App.refreshSheet(); };
  A["pe-reset"] = () => { pe.name = T.DEFAULT_PLAN.name; pe.start = T.DEFAULT_PLAN.start; pe.end = T.DEFAULT_PLAN.end; pe.goal = T.DEFAULT_GOAL; pe.schedule = T.DEFAULT_SCHEDULE.map((x) => ({ ...x })); App.refreshSheet(); };
  A["pe-save"] = () => {
    const name = pe.name.replace(/\s+/g, " ").trim();
    if (!name) { App.toast("Dê um nome ao plano"); return; }
    if (!T.isValidDate(pe.start) || !T.isValidDate(pe.end) || pe.end <= pe.start) { App.toast("Confira as datas: o fim precisa ser depois do início"); return; }
    if (T.diffDays(pe.start, pe.end) > 1500) { App.toast("O plano pode ter no máximo cerca de 4 anos"); return; }
    const tmp = T.normalizeState({ plan: { name, start: pe.start, end: pe.end }, schedule: pe.schedule, customRoutines: App.state.customRoutines });
    App.state.plan = tmp.plan; App.state.schedule = tmp.schedule; App.state.goal = T.clampGoal(pe.goal);
    App.save(); App.closeSheet(); App.render(); App.toast("Plano atualizado");
  };
})();
