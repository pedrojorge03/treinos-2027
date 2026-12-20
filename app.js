(function () {
  "use strict";
  const T = window.Treinos;

  const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const WEEKDAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
  const WD_LETTER = ["D", "S", "T", "Q", "Q", "S", "S"];

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num1 = (n) => n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const num0 = (n) => Math.round(n).toLocaleString("pt-BR");
  const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

  // Modo demonstração: ?hoje=2027-03-10 simula outra data, com dados separados (não mexe nos reais)
  const demoParam = new URLSearchParams(location.search).get("hoje");
  const demo = demoParam && T.isValidDate(demoParam) ? demoParam : null;
  const KEY = demo ? "treinos2027:demo" : "treinos2027:v1";
  const today = () => demo || T.fmt(new Date());

  let storageOk = true;
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return T.normalizeState(JSON.parse(raw));
    } catch (e) { storageOk = !(e && e.name === "SecurityError") && storageOk; }
    return T.normalizeState({});
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { storageOk = false; renderBanner(); }
  }

  let state = load();
  let tab = ["hoje", "calendario", "estatisticas", "ajustes"].includes(location.hash.slice(1)) ? location.hash.slice(1) : "hoje";
  let sheetDate = null;
  const anchor = () => { const t = today(); return t < T.PLAN_START ? T.PLAN_START : t > T.PLAN_END ? T.PLAN_END : t; };
  let cal = { y: 2027, m: T.parse(anchor()).getMonth() };

  const $ = (id) => document.getElementById(id);
  const view = $("view"), sheet = $("sheet"), banner = $("banner");

  const longDate = (s) => { const d = T.parse(s); return `${WEEKDAYS[d.getDay()]}, ${d.getDate()} de ${MONTHS[d.getMonth()]}`; };
  const shortDate = (s) => { const d = T.parse(s); return `${d.getDate()}/${String(d.getMonth() + 1).padStart(2, "0")}`; };
  const canEdit = (date) => T.inPlan(date) && date <= today();

  /* ---------- Ações sobre os dados ---------- */
  function toggleDay(date) {
    if (!canEdit(date)) return;
    if (state.days[date]) delete state.days[date];
    else {
      state.days[date] = { type: T.planned(date).type, note: "" };
      try { navigator.vibrate && navigator.vibrate(18); } catch (e) {}
    }
    save(); render();
  }
  function setType(date, type) {
    if (!state.days[date] || !T.TYPES.includes(type)) return;
    state.days[date].type = type; save(); render();
  }

  /* ---------- Telas ---------- */
  function chips(date, selected) {
    return `<div class="chips" role="group" aria-label="Tipo de treino">${T.TYPES.map((t) =>
      `<button type="button" class="chip" data-act="type" data-date="${date}" data-type="${esc(t)}" aria-pressed="${t === selected}">${esc(t)}</button>`).join("")}</div>`;
  }

  function todayCard(S, t) {
    if (!S.started) {
      const n = S.daysToStart;
      return `<section class="card"><p class="label">O plano começa em</p>
        <p class="big">${n} <small>${n === 1 ? "dia" : "dias"}</small></p>
        <p class="muted" style="margin-top:8px">${longDate(T.PLAN_START)} de 2027 · ${esc(T.planned(T.PLAN_START).name)}</p></section>`;
    }
    if (S.ended) {
      return `<section class="card"><p class="label">Plano encerrado</p>
        <p class="big">${S.done} <small>de ${S.targetTotal} treinos</small></p>
        <p class="muted" style="margin-top:8px">Média final de ${num1(S.avg)} treinos por semana.</p></section>`;
    }
    const p = T.planned(t), e = state.days[t];
    return `<section class="card"><p class="label">Treino planejado</p>
      <h2>${esc(p.name)}</h2><p class="muted small" style="margin-top:2px">${esc(p.time)}</p>
      ${e
        ? `<div class="done-state">${CHECK} Treino feito</div>${chips(t, e.type)}
           <button type="button" class="link" data-act="toggle" data-date="${t}">Desfazer</button>`
        : `<button type="button" class="btn primary" data-act="toggle" data-date="${t}">${CHECK} Marcar treino de hoje</button>`}
      </section>`;
  }

  function weekCard(S, t) {
    const W = T.weekFor(state, t);
    const goal = S.goal;
    const hit = W.count >= goal;
    const msg = !S.started ? "Primeira semana do plano" : hit ? "Meta da semana batida" : `Faltam ${goal - W.count} para a meta da semana`;
    return `<section class="card"><div class="row"><p class="label" style="margin:0">Esta semana</p>
        <b>${W.count}<span class="muted">/${goal}</span></b></div>
      <div class="week">${W.days.map((d) => {
        const off = !canEdit(d.date);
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

  function viewHoje(S) {
    const t = today();
    return `<header class="top"><p class="eyebrow">${esc(longDate(t))}</p><h1>Hoje</h1></header>${todayCard(S, t)}${weekCard(S, t)}${yearCard(S)}`;
  }

  function viewCalendario(S) {
    const t = today();
    const first = `${cal.y}-${String(cal.m + 1).padStart(2, "0")}-01`;
    const lead = T.dow(first);
    const days = new Date(cal.y, cal.m + 1, 0).getDate();
    let count = 0, cells = "";
    for (let i = 0; i < lead; i++) cells += '<span class="blank"></span>';
    for (let d = 1; d <= days; d++) {
      const date = `${cal.y}-${String(cal.m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const done = !!state.days[date] && date <= t && T.inPlan(date);
      if (done) count++;
      const out = !T.inPlan(date), future = date > t;
      const cls = ["cell", out ? "out" : "", !out && future ? "future" : "", done ? "done" : "", date === t ? "today" : ""].join(" ").replace(/\s+/g, " ").trim();
      cells += `<button type="button" class="${cls}" data-act="open" data-date="${date}" ${canEdit(date) ? "" : "disabled"}
        aria-label="${esc(longDate(date))}${done ? ", treino feito" : ""}">${d}</button>`;
    }
    const prevOff = cal.m === 0, nextOff = cal.m === 11;
    return `<header class="top"><p class="eyebrow">Toque em um dia para registrar</p><h1>Calendário</h1></header>
      <section class="card"><div class="cal-head">
        <button type="button" class="icon-btn" data-act="cal" data-dir="-1" aria-label="Mês anterior" ${prevOff ? "disabled" : ""}><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg></button>
        <div style="text-align:center"><h2>${MONTHS[cal.m]} de ${cal.y}</h2><p class="muted small">${count} ${count === 1 ? "treino" : "treinos"} no mês</p></div>
        <button type="button" class="icon-btn" data-act="cal" data-dir="1" aria-label="Próximo mês" ${nextOff ? "disabled" : ""}><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></button>
      </div>
      <div class="cal">${WD_LETTER.map((l) => `<span class="wd">${l}</span>`).join("")}${cells}</div></section>
      <p class="muted small" style="padding:0 4px">O plano vai de ${shortDate(T.PLAN_START)}/2027 a ${shortDate(T.PLAN_END)}/2027. Dias futuros ficam bloqueados.</p>`;
  }

  function chartSvg(S) {
    const bw = 12, gap = 4, left = 22, top = 8, h = 120;
    const W = left + S.weeks.length * (bw + gap), H = top + h + 20;
    const y = (v) => top + h - (v / 7) * h;
    let bars = "";
    S.weeks.forEach((w, i) => {
      const x = left + i * (bw + gap);
      const cur = w.started && !w.complete;
      const cls = !w.started ? "fut" : w.hit ? "hit" : cur ? "cur" : "b";
      const val = w.started ? w.count : 0;
      bars += `<rect class="${cls}" x="${x}" y="${y(Math.max(val, !w.started ? 0.35 : 0.12))}" width="${bw}" height="${top + h - y(Math.max(val, !w.started ? 0.35 : 0.12))}" rx="3"><title>Semana ${i + 1}: ${w.started ? w.count : 0} treinos</title></rect>`;
      if (i === 0 || (i + 1) % 10 === 0) bars += `<text x="${x + bw / 2}" y="${H - 4}" text-anchor="middle">${i + 1}</text>`;
    });
    const gy = y(S.goal);
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Treinos por semana">
      ${[0, 7].map((v) => `<text x="0" y="${y(v) + 4}">${v}</text>`).join("")}
      <line class="goal" x1="${left}" x2="${W}" y1="${gy}" y2="${gy}"/>${bars}</svg>`;
  }

  function viewEstatisticas(S) {
    const pct = S.targetTotal ? Math.round((S.done / S.targetTotal) * 100) : 0;
    const typeEntries = Object.entries(S.byType).sort((a, b) => b[1] - a[1]);
    const maxType = typeEntries.length ? typeEntries[0][1] : 1;
    const needTxt = !S.started ? "—" : S.ended ? "—" : num1(S.needPerWeek);
    const projCls = S.projection === null ? "" : S.projection >= S.targetTotal ? "pos" : "neg";
    const monthRows = S.months.map((m) => {
      if (!m) return "";
      const p = m.target ? Math.min(100, (m.count / m.target) * 100) : 0;
      const ahead = m.start <= S.asOf;
      return `<div class="mrow"><span>${MONTHS[m.m].slice(0, 3)}</span><div class="bar${m.count >= Math.round(m.target) && ahead ? " good" : ""}"><i style="width:${p}%"></i></div><b>${m.count}<span class="muted"> / ${num0(m.target)}</span></b></div>`;
    }).join("");
    return `<header class="top"><p class="eyebrow">Meta: ${S.goal} treinos por semana</p><h1>Estatísticas</h1></header>
      <section class="card"><p class="label">Total no ano</p>
        <p class="big">${S.done} <small>/ ${S.targetTotal} · ${pct}%</small></p>
        <div class="bar"><i style="width:${Math.min(100, pct)}%"></i></div>
        <div class="tiles">
          <div class="tile"><b>${S.started ? num1(S.avg) : "—"}</b><span>média por semana</span></div>
          <div class="tile"><b class="${projCls}">${S.projection === null ? "—" : S.projection}</b><span>projeção para o fim do plano</span></div>
          <div class="tile"><b>${needTxt}</b><span>por semana para fechar a meta</span></div>
        </div></section>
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
        ? typeEntries.map(([t, n]) => `<div class="mrow"><span style="text-transform:none">${esc(t)}</span><div class="bar"><i style="width:${(n / maxType) * 100}%"></i></div><b>${n}</b></div>`).join("")
        : '<p class="muted small">Registre treinos para ver a divisão por tipo.</p>'}</section>`;
  }

  function viewAjustes(S) {
    const total = Object.keys(state.days).length;
    return `<header class="top"><p class="eyebrow">Preferências e backup</p><h1>Ajustes</h1></header>
      <section class="card"><p class="label">Meta semanal</p>
        <div class="row"><div><h2>${S.goal} treinos por semana</h2><p class="muted small">Total do plano: ${S.targetTotal} treinos</p></div>
        <div class="stepper"><button type="button" class="icon-btn" data-act="goal" data-dir="-1" aria-label="Diminuir meta" ${S.goal <= 1 ? "disabled" : ""}>−</button>
        <button type="button" class="icon-btn" data-act="goal" data-dir="1" aria-label="Aumentar meta" ${S.goal >= 7 ? "disabled" : ""}>+</button></div></div></section>
      <section class="card"><p class="label">Backup dos dados</p>
        <p class="muted small">Seus treinos ficam salvos <b>neste aparelho e navegador</b>. Se limpar os dados do navegador ou trocar de celular, eles somem. Exporte um backup de vez em quando.</p>
        <button type="button" class="btn secondary" data-act="export">Exportar backup (${total} ${total === 1 ? "treino" : "treinos"})</button>
        <button type="button" class="btn secondary" data-act="import">Importar backup</button></section>
      <section class="card"><p class="label">Zona de perigo</p>
        <button type="button" class="btn danger" data-act="reset" style="margin-top:0">Apagar todos os treinos</button></section>
      <p class="muted small" style="padding:0 4px">Plano: ${shortDate(T.PLAN_START)}/2027 a ${shortDate(T.PLAN_END)}/2027 · semana de domingo a sábado.</p>`;
  }

  /* ---------- Folha de edição de um dia ---------- */
  function renderSheet() {
    if (!sheetDate) { sheet.hidden = true; sheet.innerHTML = ""; return; }
    const date = sheetDate, e = state.days[date], p = T.planned(date);
    sheet.hidden = false;
    sheet.innerHTML = `<div class="panel" role="dialog" aria-modal="true" aria-label="${esc(longDate(date))}">
      <div class="grab"></div>
      <p class="eyebrow">${esc(longDate(date))}</p><h2>${esc(p.name)}</h2><p class="muted small" style="margin-top:2px">${esc(p.time)}</p>
      ${e
        ? `<div class="done-state">${CHECK} Treino feito</div>${chips(date, e.type)}
           <textarea data-note="${date}" maxlength="500" placeholder="Anotação (opcional)" aria-label="Anotação do treino">${esc(e.note)}</textarea>
           <button type="button" class="btn secondary" data-act="toggle" data-date="${date}">Remover treino deste dia</button>`
        : `<button type="button" class="btn primary" data-act="toggle" data-date="${date}">${CHECK} Marcar treino neste dia</button>`}
      <button type="button" class="link" data-act="close">Fechar</button></div>`;
  }

  /* ---------- Render ---------- */
  function renderBanner() {
    const msgs = [];
    if (demo) msgs.push(`Modo demonstração: hoje = ${demo.split("-").reverse().join("/")}. Os dados daqui são separados dos reais.`);
    if (!storageOk) msgs.push("Não foi possível salvar neste navegador: os treinos não serão guardados.");
    banner.hidden = msgs.length === 0;
    banner.className = "banner" + (storageOk ? " info" : "");
    banner.textContent = msgs.join(" ");
  }

  function render() {
    const S = T.stats(state, today());
    view.innerHTML = { hoje: viewHoje, calendario: viewCalendario, estatisticas: viewEstatisticas, ajustes: viewAjustes }[tab](S);
    document.querySelectorAll("#tabs button").forEach((b) => {
      if (b.dataset.tab === tab) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    });
    renderBanner();
    renderSheet();
  }

  /* ---------- Eventos ---------- */
  document.addEventListener("click", (ev) => {
    if (ev.target === sheet) { sheetDate = null; renderSheet(); return; }
    const el = ev.target.closest("[data-act]");
    if (!el) return;
    const act = el.dataset.act, date = el.dataset.date;
    switch (act) {
      case "tab": tab = el.dataset.tab; history.replaceState(null, "", "#" + tab); render(); window.scrollTo(0, 0); break;
      case "toggle": toggleDay(date); break;
      case "type": setType(date, el.dataset.type); break;
      case "open": if (canEdit(date)) { sheetDate = date; renderSheet(); } break;
      case "close": sheetDate = null; renderSheet(); break;
      case "cal": cal.m = Math.min(11, Math.max(0, cal.m + Number(el.dataset.dir))); render(); break;
      case "goal": state.goal = T.clampGoal(state.goal + Number(el.dataset.dir)); save(); render(); break;
      case "export": exportBackup(); break;
      case "import": $("importFile").click(); break;
      case "reset":
        if (confirm("Apagar TODOS os treinos registrados? Isso não pode ser desfeito.")) { state = T.normalizeState({ goal: state.goal }); save(); render(); }
        break;
    }
  });
  document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && sheetDate) { sheetDate = null; renderSheet(); } });
  document.addEventListener("input", (ev) => {
    const ta = ev.target.closest("textarea[data-note]");
    if (ta && state.days[ta.dataset.note]) { state.days[ta.dataset.note].note = ta.value.slice(0, 500); save(); }
  });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && !sheetDate) render(); }); // virou o dia?

  function exportBackup() {
    const data = JSON.stringify({ app: "treinos-2027", version: 1, exportedAt: new Date().toISOString(), goal: state.goal, days: state.days }, null, 2);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([data], { type: "application/json" }));
    a.download = `treinos-2027-backup-${T.fmt(new Date())}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  $("importFile").addEventListener("change", (ev) => {
    const file = ev.target.files && ev.target.files[0];
    ev.target.value = "";
    if (!file) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const next = T.normalizeState(JSON.parse(String(r.result)));
        const n = Object.keys(next.days).length;
        if (confirm(`Substituir os dados atuais por ${n} ${n === 1 ? "treino" : "treinos"} deste arquivo?`)) { state = next; save(); render(); }
      } catch (e) { alert("Não consegui ler esse arquivo. Use um backup exportado por este site."); }
    };
    r.readAsText(file);
  });

  render();
})();
