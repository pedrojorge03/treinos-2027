/* Agenda: tudo de um dia (treino, metas, compromissos) e programação da semana. Usado em Hoje e na aba Agenda. */
(function () {
  "use strict";
  const App = window.App, T = App.T, A = App.actions, esc = App.esc, G = window.Goals;
  const CHECK = App.CHECK;
  const fmt = (n) => (n === null || n === undefined ? "—" : Number(n).toLocaleString("pt-BR", { maximumFractionDigits: 2 }));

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
  function goalsSection(date) {
    if (!App.shown("agenda.metas")) return "";
    const st = App.state, t = App.today();
    const list = st.goals.filter((g) => g.status === "active" && g.agenda !== false && g.start <= date && (!g.end || date <= g.end));
    if (!list.length) return "";
    const canLog = date <= t;
    return `<section class="card"><p class="label">Metas do dia</p>${list.map((g) => {
      const v = G.view(st, g, g.kind === "count" ? date : date > t ? t : date);
      const ok = g.kind === "count" ? v.periodHit : v.done;
      const id = esc(g.id);
      const acts = !canLog || g.status !== "active" ? "" : g.kind === "streak"
        ? (date >= g.start ? `<button type="button" class="btn-sm" data-act="goal-log" data-id="${id}" data-date="${date}">Recaí</button>` : "")
        : g.kind === "count" ? (g.auto ? "" : `<button type="button" class="btn-sm" data-act="goal-plus" data-id="${id}" data-date="${date}">+1</button><button type="button" class="btn-sm" data-act="goal-log" data-id="${id}" data-date="${date}" aria-label="Registrar quantidade">…</button>`)
        : `<button type="button" class="btn-sm" data-act="goal-log" data-id="${id}" data-date="${date}">Registrar</button>`;
      return `<div class="grow${ok ? " ok" : ""}"><button type="button" class="grow-main" data-act="goal-open" data-id="${id}"><span class="gtick">${ok ? CHECK : ""}</span><span><b>${esc(g.name)}</b><i>${esc(goalLine(g, v, date))}</i></span></button><div class="grow-acts">${acts}</div></div>`;
    }).join("")}</section>`;
  }

  /* ---------- compromissos ---------- */
  const REPEAT_TXT = { none: "", daily: "todo dia", weekly: "toda semana", monthly: "todo mês" };
  function eventsSection(date) {
    if (!App.shown("agenda.eventos")) return "";
    const list = T.eventsOn(App.state, date);
    return `<section class="card"><div class="row"><p class="label" style="margin:0">Compromissos</p><button type="button" class="link-inline" data-act="ev-new" data-date="${date}">+ Adicionar</button></div>
      ${list.length ? list.map(({ event: e, done }) => `<div class="evrow${done ? " done" : ""}"><button type="button" class="ev-check" data-act="ev-toggle" data-id="${esc(e.id)}" data-date="${date}" aria-pressed="${done}" aria-label="Concluir ${esc(e.title)}">${CHECK}</button>
        <button type="button" class="ev-main" data-act="ev-edit" data-id="${esc(e.id)}" data-date="${date}"><b>${esc(e.title)}</b><i>${[e.time, REPEAT_TXT[e.repeat], e.note].filter(Boolean).map(esc).join(" · ")}</i></button></div>`).join("")
        : '<p class="muted small" style="margin-top:10px">Nenhum compromisso neste dia. Reunião, consulta, tarefa… Toque em Adicionar.</p>'}</section>`;
  }

  /* ---------- o dia inteiro ---------- */
  function holidayBanner(date) {
    const h = App.holiday(date);
    return h ? `<section class="card holiday"><p class="label" style="margin:0">${esc(window.Holidays.KIND_NAME[h.kind])}</p><h2 style="margin-top:2px">${esc(h.name)}</h2></section>` : "";
  }
  App.dayAgenda = (S, date) => holidayBanner(date) + App.trainCard(S, date) + goalsSection(date) + eventsSection(date);

  App.openDay = (date) => App.openSheet(() => {
    const S = T.stats(App.state, App.today());
    const t = App.today();
    return `<p class="eyebrow">${esc(App.longDate(date))}${date === t ? " · hoje" : date < t ? " · passado" : " · futuro"}</p><h2>Agenda do dia</h2>
      <div style="margin-top:12px">${App.dayAgenda(S, date)}</div>
      <button type="button" class="btn secondary" data-act="day-in-hoje" data-date="${date}">Abrir este dia em Hoje</button>
      <button type="button" class="link" data-act="close">Fechar</button>`;
  }, { tall: true });
  A["day-in-hoje"] = (el) => { App.closeSheet(); const d = el.dataset.date; App.ui.sel = d === App.today() ? null : d; App.ui.strip = d === App.today() ? null : T.addDays(d, -2); A.tab({ dataset: { tab: "hoje" } }); };

  /* ---------- formulário de compromisso ---------- */
  let ef = null; // { id, title, date, time, repeat, until, note }
  const newId = () => "e" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  A["ev-new"] = (el) => { ef = { id: null, title: "", date: el.dataset.date || App.today(), time: "", repeat: "none", until: "", note: "" }; App.openSheet(eventSheet, { tall: true }); };
  A["ev-edit"] = (el) => {
    const e = App.state.events.find((x) => x.id === el.dataset.id);
    if (!e) return;
    ef = { id: e.id, title: e.title, date: e.date, time: e.time, repeat: e.repeat, until: e.until || "", note: e.note };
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
  A["ef-delete"] = () => {
    if (!confirm("Excluir este compromisso?")) return;
    App.state.events = App.state.events.filter((x) => x.id !== ef.id);
    App.save(); App.closeSheet(); App.render(); App.toast("Compromisso excluído");
  };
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
