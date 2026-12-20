/* Agenda: tudo de um dia (treino, metas, compromissos) e programação da semana. Usado em Hoje e na aba Agenda. */
(function () {
  "use strict";
  const App = window.App, T = App.T, A = App.actions, esc = App.esc, G = window.Goals;
  const CHECK = App.CHECK;
  const $ = (id) => document.getElementById(id);
  const fmt = (n) => (n === null || n === undefined ? "—" : Number(n).toLocaleString("pt-BR", { maximumFractionDigits: 2 }));

  /* ---------- linhas padronizadas: tudo do dia tem o mesmo tamanho e o mesmo jeito ---------- */
  const PENCIL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/></svg>';
  const TRASH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12M10 11v5M14 11v5"/></svg>';
  const icon = (act, attrs, label, svg, extra) => `<button type="button" class="aicon${extra ? " " + extra : ""}" data-act="${act}" ${attrs} aria-label="${esc(label)}">${svg}</button>`;
  const row = (cls, check, main, acts) => `<div class="arow${cls ? " " + cls : ""}">${check}<div class="amain">${main}</div><div class="aacts">${acts || ""}</div></div>`;
  const title = (b, i) => `<b>${esc(b)}</b>${i ? `<i>${esc(i)}</i>` : ""}`;

  function holidayRow(date) {
    const h = App.holiday(date);
    return h ? row("hol", '<span class="acheck hol" aria-hidden="true"></span>', title(h.name, window.Holidays.KIND_NAME[h.kind])) : "";
  }

  function trainRows(date) {
    const st = App.state, t = App.today(), p = T.planned(date), e = st.days[date], future = date > t;
    const cs = st.cardio.filter((c) => c.date === date), lc = cs[cs.length - 1];
    const ws = st.workouts.filter((w) => w.date === date), lw = ws[ws.length - 1];
    const sub = e ? "Treino feito" : p.rest ? (p.custom ? "Descanso programado" : "Descanso · rotina da semana") : (p.custom ? "Treino programado" : "Rotina da semana") + (p.time ? " · " + p.time : "");
    const check = e ? `<button type="button" class="acheck on" data-act="toggle" data-date="${date}" aria-label="Desmarcar treino feito">${CHECK}</button>`
      : future ? '<span class="acheck off" aria-hidden="true"></span>'
      : `<button type="button" class="acheck" data-act="tp-open" data-date="${date}" aria-label="Marcar treino como feito"></button>`;
    const acts = icon(e ? "tp-open" : "tp-plan", `data-date="${date}"`, e ? "Alterar o treino feito" : "Programar ou mudar o treino", PENCIL)
      + (e ? icon("toggle", `data-date="${date}"`, "Excluir o treino feito", TRASH, "del") : p.custom ? icon("plan-clear", `data-date="${date}"`, "Excluir a programação", TRASH, "del") : "");
    let extra = "";
    if (lw) extra += `<button type="button" class="alink" data-act="wk-detail" data-id="${esc(lw.id)}">Treino registrado · ${T.workoutStats(lw).sets} séries ›</button>`;
    if (lc) extra += `<button type="button" class="alink" data-act="cd-detail" data-id="${esc(lc.id)}">Cardio registrado · ${esc(lc.kind === "Outro" && lc.name ? lc.name : App.label(lc.kind))}${lc.minutes ? " · " + lc.minutes + " min" : ""} ›</button>`;
    if (e && T.CARDIO_KINDS.includes(e.type) && !lc) extra += `<button type="button" class="alink" data-act="cd-new" data-kind="${esc(e.type)}" data-name="${esc(e.label || "")}" data-date="${date}">Registrar detalhes do cardio (tempo e distância) ›</button>`;
    if (e) extra += `<textarea data-input="day-note" data-date="${date}" maxlength="500" rows="2" placeholder="Anotação do treino (opcional)" aria-label="Anotação do treino" class="anote">${esc(e.note)}</textarea>`;
    return row(e ? "done" : "", check, title(e ? App.dayLabel(e) : p.name, sub), acts) + (extra ? `<div class="aextra">${extra}</div>` : "");
  }

  /* ---------- metas do dia ---------- */
  function goalLine(g, v, date) {
    const u = g.unit ? " " + g.unit : "";
    if (g.kind === "streak") return v.started ? `Dia ${v.days}${g.target ? " de " + g.target : ""} · melhor ${v.best}` : "Começa em " + App.brDate(g.start);
    if (g.kind === "count") {
      const r = v.range;
      const per = { day: App.shortDate(date), week: "semana de " + App.shortDate(r.start), month: App.MONTHS[T.parse(date).getMonth()], year: String(T.parse(date).getFullYear()), total: "total" }[g.period];
      return `${fmt(v.value)} / ${fmt(g.target)}${u} · ${per}${g.auto ? " · automática" : ""}`;
    }
    return v.current === null ? `Meta ${fmt(g.target)}${u} · sem registros` : `${fmt(v.current)}${u} · meta ${fmt(g.target)}${u}`;
  }
  function goalRows(date) {
    if (!App.shown("agenda.metas")) return "";
    const st = App.state, t = App.today();
    const list = st.goals.filter((g) => g.status === "active" && g.agenda !== false && g.start <= date && (!g.end || date <= g.end));
    const canLog = date <= t;
    return list.map((g) => {
      const v = G.view(st, g, g.kind === "count" ? date : date > t ? t : date);
      const ok = g.kind === "count" ? v.periodHit : v.done, id = esc(g.id);
      const btn = (act, label, text) => `<button type="button" class="abtn" data-act="${act}" data-id="${id}" data-date="${date}" aria-label="${esc(label)}">${text}</button>`;
      const acts = !canLog ? "" : g.kind === "streak" ? (date >= g.start ? btn("goal-log", "Registrar recaída", "Recaí") : "")
        : g.kind === "count" ? (g.auto ? "" : btn("goal-plus", "Somar 1", "+1") + btn("goal-log", "Registrar quantidade", "…")) : btn("goal-log", "Registrar valor", "Registrar");
      return row(ok ? "done" : "", `<span class="acheck${ok ? " on" : ""} static" aria-hidden="true">${ok ? CHECK : ""}</span>`,
        `<button type="button" class="alink-main" data-act="goal-open" data-id="${id}">${title(g.name, goalLine(g, v, date))}</button>`, acts);
    }).join("");
  }

  /* ---------- compromissos ---------- */
  const REPEAT_TXT = { none: "", daily: "todo dia", weekly: "toda semana", monthly: "todo mês" };
  function eventRows(date) {
    if (!App.shown("agenda.eventos")) return "";
    return T.eventsOn(App.state, date).map(({ event: e, done }) => {
      const id = esc(e.id), sub = [e.time, REPEAT_TXT[e.repeat], e.note].filter(Boolean).join(" · ");
      return row(done ? "done" : "", `<button type="button" class="acheck${done ? " on" : ""}" data-act="ev-toggle" data-id="${id}" data-date="${date}" aria-pressed="${done}" aria-label="Concluir ${esc(e.title)}">${done ? CHECK : ""}</button>`,
        `<button type="button" class="alink-main" data-act="ev-edit" data-id="${id}" data-date="${date}">${title(e.title, sub)}</button>`,
        icon("ev-edit", `data-id="${id}" data-date="${date}"`, "Editar " + e.title, PENCIL) + icon("ev-del", `data-id="${id}" data-date="${date}"`, "Excluir " + e.title, TRASH, "del"));
    }).join("");
  }

  /* ---------- o dia inteiro ---------- */
  App.dayAgenda = (S, date) => {
    const add = App.shown("agenda.eventos") ? `<button type="button" class="abtn" data-act="ev-new" data-date="${date}">+ Compromisso</button>` : "";
    return `<section class="card agenda"><div class="row"><p class="label" style="margin:0">Agenda do dia</p>${add}</div>
      <div class="alist">${holidayRow(date)}${trainRows(date)}${goalRows(date)}${eventRows(date)}</div></section>`;
  };

  App.openDay = (date) => App.openSheet(() => {
    const S = T.stats(App.state, App.today()), t = App.today();
    return `<p class="eyebrow">${esc(App.longDate(date))}${date === t ? " · hoje" : date < t ? " · passado" : " · futuro"}</p><h2>Agenda do dia</h2>
      <div style="margin-top:12px">${App.dayAgenda(S, date)}</div>
      <button type="button" class="btn secondary" data-act="day-in-hoje" data-date="${date}">Abrir este dia em Hoje</button>
      <button type="button" class="link" data-act="close">Fechar</button>`;
  }, { tall: true });
  A["day-in-hoje"] = (el) => { App.closeSheet(); const d = el.dataset.date; App.ui.sel = d === App.today() ? null : d; if (d === App.today()) { App.ui.strip = null; App.ui.stripOff = null; } else App.stripTo(d); A.tab({ dataset: { tab: "hoje" } }); };

  /* ---------- formulário de compromisso ---------- */
  let ef = null; // { id, title, date, time, repeat, until, note }
  const newId = () => "e" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  A["ev-new"] = (el) => { ef = { id: null, occ: null, title: "", date: el.dataset.date || App.today(), time: "", repeat: "none", until: "", note: "" }; App.openSheet(eventSheet, { tall: true }); };
  A["ev-edit"] = (el) => {
    const e = App.state.events.find((x) => x.id === el.dataset.id);
    if (!e) return;
    ef = { id: e.id, occ: el.dataset.date || e.date, title: e.title, date: e.date, time: e.time, repeat: e.repeat, until: e.until || "", note: e.note };
    App.openSheet(eventSheet, { tall: true });
  };
  function eventSheet() {
    return `<p class="eyebrow">Compromisso</p><h2>${ef.id ? "Editar compromisso" : "Novo compromisso"}</h2>
      <label class="field"><span>O que é?</span><input type="text" data-input="ef-title" value="${esc(ef.title)}" maxlength="80" placeholder="Ex.: Reunião importante, Consulta, Pagar conta" autocomplete="off"></label>
      <div class="two-col"><label class="field"><span>Data</span><input type="date" data-change="ef-date" value="${ef.date}" min="${T.MIN_DATE}"></label>
        <label class="field"><span>Hora (opcional)</span><input type="time" data-input="ef-time" value="${esc(ef.time)}"></label></div>
      <label class="field"><span>Repetir</span><select data-change="ef-repeat">${[["none", "Não repete"], ["daily", "Todo dia"], ["weekly", "Toda semana (mesmo dia)"], ["monthly", "Todo mês (mesmo dia)"]].map(([v, l]) => `<option value="${v}" ${ef.repeat === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      ${ef.repeat !== "none" ? `<label class="field"><span>Repetir até (opcional)</span><input type="date" data-change="ef-until" value="${ef.until}" min="${ef.date}"></label>` : ""}
      <label class="field"><span>Anotação (opcional)</span><input type="text" data-input="ef-note" value="${esc(ef.note)}" maxlength="300" placeholder="Local, pauta, lembrete…" autocomplete="off"></label>
      <button type="button" class="btn primary" data-act="ef-save">Salvar compromisso</button>
      ${ef.id ? `<button type="button" class="btn danger" data-act="ef-delete">${ef.repeat !== "none" ? "Excluir (todas as repetições)" : "Excluir compromisso"}</button>` : ""}
      <button type="button" class="link" data-act="close">Cancelar</button>`;
  }
  App.inputs["ef-title"] = (el) => { ef.title = el.value; };
  App.inputs["ef-time"] = (el) => { ef.time = el.value; };
  App.inputs["ef-note"] = (el) => { ef.note = el.value; };
  App.changes["ef-date"] = (el) => { ef.date = el.value; if (ef.until && ef.until < ef.date) ef.until = ""; };
  App.changes["ef-until"] = (el) => { ef.until = el.value; };
  App.changes["ef-repeat"] = (el) => { ef.repeat = el.value; App.refreshSheet(); };
  A["ef-save"] = () => {
    const title = ef.title.replace(/\s+/g, " ").trim();
    if (!title) { App.toast("Escreva o que é o compromisso"); return; }
    if (!T.isValidDate(ef.date)) { App.toast("Escolha a data"); return; }
    if (ef.until && (!T.isValidDate(ef.until) || ef.until < ef.date)) { App.toast("A repetição precisa terminar depois do início"); return; }
    const st = App.state, old = ef.id ? st.events.find((x) => x.id === ef.id) : null;
    if (!old && st.events.length >= 500) { App.toast("Limite de compromissos atingido"); return; }
    const raw = { id: ef.id || newId(), title, date: ef.date, time: ef.time, repeat: ef.repeat, until: ef.until || null, note: ef.note, done: old ? old.done : {} };
    const clean = T.normalizeState({ events: [raw] }).events[0];
    if (!clean) { App.toast("Confira os campos"); return; }
    if (old) st.events[st.events.indexOf(old)] = clean; else st.events.push(clean);
    App.save(); App.closeSheet(); App.render(); App.toast("Compromisso salvo");
  };
  // Excluir compromisso: um toque, com "Desfazer". Se ele se repete, pergunta se é só este dia ou todos.
  let evDel = null; // { id, date }
  function removeEvent(id) {
    const st = App.state, i = st.events.findIndex((x) => x.id === id);
    if (i < 0) return;
    const [e] = st.events.splice(i, 1);
    App.save(); App.render();
    App.toast("Compromisso excluído", { fn: () => { st.events.splice(Math.min(i, st.events.length), 0, e); App.save(); App.render(); } });
  }
  function askDelete(id, date, fromForm) {
    const e = App.state.events.find((x) => x.id === id);
    if (!e) return;
    if (e.repeat === "none") { if (fromForm && App.ui.sheet) App.closeSheet(); removeEvent(id); return; }
    evDel = { id, date };
    App.openSheet(() => `<p class="eyebrow">${esc(App.longDate(evDel.date))}</p><h2>Excluir compromisso repetido</h2><p class="muted small" style="margin-top:6px">“${esc(e.title)}” se repete (${esc(REPEAT_TXT[e.repeat])}).</p>
      <button type="button" class="btn secondary" data-act="ev-del-one">Só este dia (${esc(App.shortDate(evDel.date))})</button>
      <button type="button" class="btn danger" data-act="ev-del-all">Todas as repetições</button>
      <button type="button" class="link" data-act="close">Cancelar</button>`);
  }
  A["ev-del"] = (el) => askDelete(el.dataset.id, el.dataset.date);
  A["ef-delete"] = () => askDelete(ef.id, ef.occ || ef.date, true);
  A["ev-del-one"] = () => {
    const { id, date } = evDel, e = App.state.events.find((x) => x.id === id);
    if (!e || !T.skipEventDate(App.state, id, date)) return;
    App.closeSheet(); App.save(); App.render();
    App.toast("Compromisso excluído neste dia", { fn: () => { delete e.skip[date]; App.save(); App.render(); } });
  };
  A["ev-del-all"] = () => { const { id } = evDel; App.closeSheet(); removeEvent(id); };
  A["ev-toggle"] = (el) => { if (T.toggleEventDone(App.state, el.dataset.id, el.dataset.date)) App.vibrate(12); App.save(); App.render(); };

  /* ---------- programar a semana ---------- */
  let wp = null; // { start, vals: { date: tipo | "" | "@keep" } }
  const weekOf = (start) => [0, 1, 2, 3, 4, 5, 6].map((i) => T.addDays(start, i));
  function loadWeek(start) {
    wp = { start, vals: {} };
    for (const d of weekOf(start)) { const ov = App.state.plans[d]; wp.vals[d] = ov ? (ov.type === "Outro" ? "@keep" : ov.type) : ""; }
  }
  A["week-plan"] = (el) => { loadWeek(el.dataset.date); App.openSheet(weekSheet, { tall: true }); };
  function weekSheet() {
    const st = App.state, base = { ...st, plans: {} };
    const opt = (v, l, cur) => `<option value="${esc(v)}" ${cur === v ? "selected" : ""}>${esc(l)}</option>`;
    return `<p class="eyebrow">Programar</p><h2>Semana de ${esc(App.shortDate(wp.start))} a ${esc(App.shortDate(T.addDays(wp.start, 6)))}</h2>
      <p class="muted small" style="margin-top:6px">Escolha o que você vai fazer em cada dia. “Padrão” segue a rotina da semana. Depois você confirma o treino no dia.</p>
      <div class="two-col" style="margin-top:12px"><button type="button" class="btn-sm" data-act="wp-nav" data-dir="-1">‹ Semana anterior</button><button type="button" class="btn-sm" data-act="wp-nav" data-dir="1">Próxima semana ›</button></div>
      ${weekOf(wp.start).map((d) => { const cur = wp.vals[d], def = T.planned(d, base), ov = st.plans[d];
        return `<div class="sched"><b>${esc(App.WEEKDAYS[T.dow(d)].slice(0, 3))} ${esc(App.shortDate(d))}</b>
          <select data-change="wp-val" data-date="${d}" aria-label="Treino de ${esc(App.longDate(d))}">
            ${opt("", "Padrão: " + def.name, cur)}
            ${cur === "@keep" && ov ? opt("@keep", "Atividade: " + (ov.label || "Outro"), cur) : ""}
            <optgroup label="Academia">${T.gymTypes().map((g) => opt(g, App.label(g), cur)).join("")}</optgroup>
            <optgroup label="Cardio">${T.cardioKinds().filter((k) => k !== "Outro").map((k) => opt(k, App.label(k), cur)).join("")}</optgroup>${opt(T.REST, "Descanso", cur)}</select></div>`; }).join("")}
      <button type="button" class="btn primary" data-act="wp-save">Salvar programação</button>
      <button type="button" class="link" data-act="wp-clear">Limpar a programação desta semana</button>
      <button type="button" class="link" data-act="close">Cancelar</button>`;
  }
  App.changes["wp-val"] = (el) => { wp.vals[el.dataset.date] = el.value; };
  A["wp-nav"] = (el) => { loadWeek(T.addDays(wp.start, 7 * Number(el.dataset.dir))); App.refreshSheet(); };
  A["wp-clear"] = () => { for (const d of weekOf(wp.start)) if (wp.vals[d] !== "@keep") wp.vals[d] = ""; App.refreshSheet(); };
  A["wp-save"] = () => {
    const plans = App.state.plans;
    for (const d of weekOf(wp.start)) {
      const v = wp.vals[d];
      if (v === "@keep") continue;
      if (v === "") delete plans[d]; else plans[d] = { type: v, label: "" };
    }
    App.save(); App.closeSheet(); App.render(); App.toast("Semana programada");
  };
})();
