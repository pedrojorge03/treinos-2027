/* Aba Progresso > Estatísticas: resumo de todas as metas e, para cada meta, gráficos e números que você personaliza. */
(function () {
  "use strict";
  const App = window.App, T = App.T, A = App.actions, esc = App.esc, G = window.Goals;
  const fmt = (n) => (n === null || n === undefined || Number.isNaN(n) ? "—" : Number(n).toLocaleString("pt-BR", { maximumFractionDigits: 2 }));
  const goal = (id) => App.state.goals.find((g) => g.id === id);
  const cfgOf = (g) => G.statsCfg(g);
  const unitOf = (g) => (g.unit ? " " + g.unit : "");
  App.ui.statsSel = "all";

  /* ---------- gráficos ---------- */
  const multiYear = (bs) => bs.length > 0 && bs[0].start.slice(0, 4) !== bs[bs.length - 1].start.slice(0, 4);
  function label(b, gran, my) {
    if (gran === "month") return App.MONTHS[T.parse(b.start).getMonth()].slice(0, 3) + (my ? " " + b.start.slice(2, 4) : "");
    return App.shortDate(b.start);
  }
  function tipOf(g, b, gran) {
    const when = gran === "month" ? label(b, gran, true) : gran === "week" ? "semana de " + App.shortDate(b.start) : App.shortDate(b.start);
    if (g.kind === "streak") return `${when}: ${b.value} de ${b.played} dias sem recaída`;
    if (g.kind === "value") return `${when}: ${b.last === null ? "sem registro" : fmt(b.last) + unitOf(g)}`;
    if (b.target !== null) return `${when}: ${fmt(b.value)} de ${fmt(b.target)}${unitOf(g)}`;
    if (b.played) return `${when}: ${b.hits} de ${b.played} na meta · ${fmt(b.value)}${unitOf(g)}`;
    return `${when}: ${fmt(b.value)}${unitOf(g)}`;
  }

  function barChart(g, sr, cfg) {
    const bs = sr.buckets;
    if (!bs.length) return `<p class="muted small" style="margin-top:12px">Ainda não há dados: a meta começa em ${App.brDate(g.start)}.</p>`;
    const W = 320, left = 30, top = 8, h = 110, H = top + h + 22, my = multiYear(bs);
    const area = W - left - 2, step = area / bs.length, bw = Math.max(1.5, step - Math.min(4, step * 0.25));
    const abs = g.kind === "count" && sr.gran === g.period; // barras em valor real, com linha da meta
    const maxv = abs ? Math.max(g.target, ...bs.map((b) => b.value)) * 1.1 : 1;
    const y = (f) => top + h - Math.min(1, f) * h;
    let bars = "", ticks = "";
    const every = Math.max(1, Math.ceil(bs.length / 6));
    bs.forEach((b, i) => {
      const x = left + i * step, f = abs ? b.value / maxv : b.frac, hh = Math.max(2, top + h - y(f));
      const cls = b.hit ? "hit" : b.current ? "cur" : "b";
      bars += `<rect class="${cls}" x="${x.toFixed(1)}" y="${(top + h - hh).toFixed(1)}" width="${bw.toFixed(1)}" height="${hh.toFixed(1)}" rx="${bw > 6 ? 3 : 1}"><title>${esc(tipOf(g, b, sr.gran))}</title></rect>`;
      if ((bs.length - 1 - i) % every === 0) ticks += `<text x="${(x + bw / 2).toFixed(1)}" y="${H - 5}" text-anchor="middle">${esc(label(b, sr.gran, my))}</text>`;
    });
    const top1 = abs ? fmt(Math.round(maxv * 10) / 10) : "100%";
    const gl = abs && cfg.line ? `<line class="goal" x1="${left}" x2="${W}" y1="${y(g.target / maxv)}" y2="${y(g.target / maxv)}"/>` : "";
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico de ${esc(g.name)} por ${G.GRAN_NAME[sr.gran].toLowerCase()}">
      <text x="0" y="${top + 8}">${top1}</text><text x="0" y="${top + h}">0</text>${gl}${bars}${ticks}</svg>`;
  }

  function lineChart(g, sr, cfg) {
    const pts = sr.buckets.flatMap((b) => b.points);
    if (!pts.length) return `<p class="muted small" style="margin-top:12px">Sem registros neste período. Registre um valor para ver o gráfico.</p>`;
    const W = 320, left = 38, top = 10, h = 110, H = top + h + 22;
    const vals = pts.map((p) => p.value).concat(g.target !== null ? [g.target] : []);
    let lo = Math.min(...vals), hi = Math.max(...vals); if (hi === lo) { hi += 1; lo -= 1; }
    const pad = (hi - lo) * 0.1; lo -= pad; hi += pad;
    const t0 = T.parse(pts[0].date).getTime(), t1 = T.parse(pts[pts.length - 1].date).getTime();
    const x = (d) => left + (t1 === t0 ? (W - left - 6) / 2 : ((T.parse(d).getTime() - t0) / (t1 - t0)) * (W - left - 6));
    const y = (v) => top + h - ((v - lo) / (hi - lo)) * h;
    const line = pts.length > 1 ? `<polyline class="ln" points="${pts.map((p) => `${x(p.date).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ")}"/>` : "";
    const dots = pts.map((p) => `<circle cx="${x(p.date).toFixed(1)}" cy="${y(p.value).toFixed(1)}" r="${pts.length > 40 ? 1.8 : 3}"><title>${esc(App.shortDate(p.date) + "/" + p.date.slice(0, 4) + ": " + fmt(p.value) + unitOf(g))}</title></circle>`).join("");
    const gl = g.target !== null && cfg.line ? `<line class="goal" x1="${left}" x2="${W}" y1="${y(g.target)}" y2="${y(g.target)}"/><text x="${W}" y="${y(g.target) - 4}" text-anchor="end">alvo ${esc(fmt(g.target))}</text>` : "";
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolução de ${esc(g.name)}">
      <text x="0" y="${top + 8}">${esc(fmt(Math.round(hi * 10) / 10))}</text><text x="0" y="${top + h}">${esc(fmt(Math.round(lo * 10) / 10))}</text>${gl}${line}${dots}
      <text x="${left}" y="${H - 5}" text-anchor="start">${esc(App.shortDate(pts[0].date))}</text><text x="${W}" y="${H - 5}" text-anchor="end">${esc(App.shortDate(pts[pts.length - 1].date))}</text></svg>`;
  }

  function miniChart(g) {
    const cfg = cfgOf(g);
    if (g.kind === "value") {
      const pts = (App.goalView(g).points || []).slice(-14);
      if (pts.length < 2) return "";
      const vs = pts.map((p) => p.value), lo = Math.min(...vs), hi = Math.max(...vs), r = hi - lo || 1;
      return `<svg class="chart mini" viewBox="0 0 120 30" preserveAspectRatio="none" aria-hidden="true"><polyline class="ln" points="${pts.map((p, i) => `${(i / (pts.length - 1)) * 118 + 1},${27 - ((p.value - lo) / r) * 24}`).join(" ")}"/></svg>`;
    }
    const n = { day: 14, week: 12, month: 12 }[cfg.gran];
    const sr = G.series(App.state, g, App.today(), cfg.gran, n);
    if (!sr.buckets.length) return "";
    const abs = g.kind === "count" && sr.gran === g.period, maxv = abs ? Math.max(g.target, ...sr.buckets.map((b) => b.value)) * 1.1 : 1;
    const step = 120 / sr.buckets.length, bw = Math.max(1.5, step - 2);
    return `<svg class="chart mini" viewBox="0 0 120 30" preserveAspectRatio="none" aria-hidden="true">${sr.buckets.map((b, i) => {
      const f = abs ? b.value / maxv : b.frac, hh = Math.max(1.5, Math.min(1, f) * 28);
      return `<rect class="${b.hit ? "hit" : b.current ? "cur" : "b"}" x="${(i * step).toFixed(1)}" y="${(29 - hh).toFixed(1)}" width="${bw.toFixed(1)}" height="${hh.toFixed(1)}" rx="1"/>`;
    }).join("")}</svg>`;
  }

  /* ---------- blocos de uma meta ---------- */
  const tile = (b, s) => `<div class="tile"><b>${b}</b><span>${s}</span></div>`;
  function tilesFor(g, v) {
    const u = unitOf(g), today = App.today();
    if (g.kind === "streak") {
      const total = v.started ? T.diffDays(g.start, today) + 1 : 0;
      return `<div class="tiles sm">${tile(v.days, "dias seguidos")}${tile(v.best, "melhor sequência")}${tile(v.fails, v.fails === 1 ? "recaída" : "recaídas")}</div>
        <div class="tiles sm">${tile(total, "dias desde o início")}${tile(total ? Math.round(((total - v.fails) / total) * 100) + "%" : "—", "dias sem recaída")}${tile(v.lastFail ? App.shortDate(v.lastFail) : "—", "última recaída")}</div>`;
    }
    if (g.kind === "count") {
      const total = G.sumRange(App.state, g, g.start, today);
      if (g.period === "total" || g.period === "year") {
        return `<div class="tiles sm">${tile(fmt(v.value) + u, App.PER_NOW[g.period])}${tile(fmt(g.target) + u, "meta")}${tile(Math.round(v.pct * 100) + "%", "da meta")}</div>
          <div class="tiles two sm">${tile(fmt(total) + u, "total desde o início")}${tile(v.daysLeft !== null ? Math.max(0, v.daysLeft) : "—", "dias até o prazo")}</div>`;
      }
      const rate = v.played ? Math.round((v.hits / v.played) * 100) + "%" : "—";
      return `<div class="tiles sm">${tile(fmt(v.value) + u, App.PER_NOW[g.period])}${tile(`${v.hits}<small style="font-size:.7em;color:var(--muted)"> / ${v.played}</small>`, "períodos na meta")}${tile(rate, "taxa de acerto")}</div>
        <div class="tiles sm">${tile(v.streak, "períodos seguidos")}${tile(v.best, "melhor sequência")}${tile(fmt(total) + u, "total desde o início")}</div>`;
    }
    const vs = v.points.map((p) => p.value);
    return `<div class="tiles sm">${tile(v.current === null ? "—" : fmt(v.current) + u, "atual")}${tile(fmt(g.target) + u, "alvo")}${tile(v.delta === null ? "—" : (v.delta > 0 ? "+" : "") + fmt(v.delta) + u, "variação")}</div>
      <div class="tiles sm">${tile(vs.length ? fmt(Math.min(...vs)) + u : "—", "menor valor")}${tile(vs.length ? fmt(Math.max(...vs)) + u : "—", "maior valor")}${tile(vs.length, vs.length === 1 ? "registro" : "registros")}</div>`;
  }

  function legendFor(g, sr) {
    if (g.kind === "value") return `<div class="legend"><span><i style="background:var(--accent)"></i>seus registros</span>${g.target !== null ? '<span><i style="background:var(--good)"></i>linha = alvo</span>' : ""}</div>`;
    if (g.kind === "streak") return `<div class="legend"><span><i style="background:var(--accent)"></i>sem recaída</span><span><i style="background:#343944"></i>com recaída</span><span><i style="background:#7fb0ff"></i>em andamento</span></div>
      <p class="muted small" style="margin-top:6px">A altura da barra é a % de dias sem recaída.</p>`;
    if (sr.gran === g.period) return `<div class="legend"><span><i style="background:var(--accent)"></i>meta batida</span><span><i style="background:#343944"></i>abaixo</span><span><i style="background:#7fb0ff"></i>em andamento</span><span><i style="background:var(--good)"></i>linha = meta ${esc(fmt(g.target))}${esc(unitOf(g))}</span></div>`;
    if (g.period === "day" || g.period === "week") return `<div class="legend"><span><i style="background:var(--accent)"></i>tudo na meta</span><span><i style="background:#343944"></i>parcial</span><span><i style="background:#7fb0ff"></i>em andamento</span></div>
      <p class="muted small" style="margin-top:6px">A altura da barra é a % de ${G.GRAN_PL[g.period]} em que você bateu a meta (${esc(fmt(g.target))}${esc(unitOf(g))} por ${g.period === "day" ? "dia" : "semana"}).</p>`;
    return `<div class="legend"><span><i style="background:#343944"></i>total do período</span><span><i style="background:#7fb0ff"></i>em andamento</span></div>`;
  }

  function chartCard(g, cfg) {
    const sr = G.series(App.state, g, App.today(), cfg.gran, cfg.n);
    const al = G.allowedGrans(g), id = esc(g.id);
    const grans = al.length > 1 ? `<div class="chips" style="margin-top:0">${al.map((x) => `<button type="button" class="chip" data-act="st-gran" data-id="${id}" data-gran="${x}" aria-pressed="${cfg.gran === x}">Por ${G.GRAN_NAME[x].toLowerCase()}</button>`).join("")}</div>` : "";
    const wins = `<div class="chips scroll">${G.WINDOWS[cfg.gran].map((n) => `<button type="button" class="chip" data-act="st-win" data-id="${id}" data-n="${n}" aria-pressed="${cfg.n === n}">${n ? "Últimos " + n : "Tudo"}</button>`).join("")}</div>`;
    const title = g.kind === "value" ? "Evolução" : `Por ${G.GRAN_NAME[cfg.gran].toLowerCase()}`;
    return `<section class="card"><p class="label">${title}${cfg.n ? " · " + (g.kind === "value" ? "últimos " + cfg.n + " meses" : "últimos " + cfg.n + " " + G.GRAN_PL[cfg.gran]) : " · desde o início"}</p>
      ${grans}${wins}${g.kind === "value" ? lineChart(g, sr, cfg) : barChart(g, sr, cfg)}${legendFor(g, sr)}</section>`;
  }

  function monthsCard(g, cfg, v) {
    const n = cfg.gran === "month" ? cfg.n : 12;
    const sr = G.series(App.state, g, App.today(), "month", n);
    if (!sr.buckets.length) return "";
    const my = multiYear(sr.buckets), u = unitOf(g);
    const rows = sr.buckets.slice().reverse().map((b) => {
      let txt, w, good = b.hit;
      if (g.kind === "streak") { txt = `${b.value}<span class="muted"> / ${b.played}</span>`; w = b.frac * 100; }
      else if (g.kind === "value") { txt = b.last === null ? '<span class="muted">—</span>' : `${esc(fmt(b.last))}${esc(u)}${b.delta ? `<span class="muted"> (${b.delta > 0 ? "+" : ""}${esc(fmt(b.delta))})</span>` : ""}`;
        const first = v.first, pct = b.last === null || first === null || g.target === null || first === g.target ? 0 : Math.max(0, Math.min(1, (b.last - first) / (g.target - first)));
        w = pct * 100; good = g.target !== null && b.last !== null && (g.direction === "down" ? b.last <= g.target : b.last >= g.target); }
      else if (b.target !== null) { txt = `${esc(fmt(b.value))}<span class="muted"> / ${esc(fmt(b.target))}</span>`; w = b.frac * 100; }
      else if (b.played) { txt = `${b.hits}<span class="muted"> / ${b.played}</span>`; w = b.frac * 100; }
      else { txt = esc(fmt(b.value)) + esc(u); w = b.frac * 100; good = false; }
      return `<div class="mrow${my ? " y" : ""}"><span>${esc(label(b, "month", my))}</span><div class="bar${good ? " good" : ""}"><i style="width:${w}%"></i></div><b>${txt}</b></div>`;
    }).join("");
    const what = g.kind === "streak" ? "dias sem recaída" : g.kind === "value" ? "último valor do mês" : g.kind === "count" && g.period === "day" ? "dias na meta" : g.kind === "count" && g.period === "week" ? "semanas na meta" : g.kind === "count" && g.period === "month" ? "total do mês" : "total do mês";
    return `<section class="card"><p class="label">Por mês <span class="muted" style="text-transform:none;letter-spacing:0;font-weight:500">· ${what}</span></p>${rows}</section>`;
  }

  function goalDetail(g) {
    const cfg = cfgOf(g), v = App.goalView(g), s = App.goalSummary(g, v), id = esc(g.id);
    const quick = g.status !== "active" ? "" : g.kind === "streak" ? `<button type="button" class="btn-sm" data-act="goal-log" data-id="${id}">Registrar recaída</button>`
      : g.kind === "count" && !g.auto ? `<button type="button" class="btn-sm" data-act="goal-plus" data-id="${id}">+1</button><button type="button" class="btn-sm" data-act="goal-log" data-id="${id}">Registrar…</button>`
      : g.kind === "value" ? `<button type="button" class="btn-sm" data-act="goal-log" data-id="${id}">Registrar valor</button>` : "";
    const head = `<section class="card"><div class="row"><b>${esc(g.name)}</b>${App.goalBadge(g, v)}</div><p class="goal-big">${esc(s.main)}</p>
      <div class="bar${v.done || g.status === "done" ? " good" : ""}"><i style="width:${Math.round(s.pct * 100)}%"></i></div>${s.sub ? `<p class="muted small" style="margin-top:8px">${esc(s.sub)}</p>` : ""}
      <div class="goal-actions">${quick}<button type="button" class="btn-sm" data-act="goal-open" data-id="${id}">Abrir meta</button><button type="button" class="btn-sm" data-act="st-cfg" data-id="${id}">Personalizar</button></div></section>`;
    const parts = [head];
    if (cfg.resumo) parts.push(`<section class="card"><p class="label">Resumo</p>${tilesFor(g, v)}</section>`);
    if (cfg.grafico) parts.push(chartCard(g, cfg));
    if (cfg.meses) parts.push(monthsCard(g, cfg, v));
    if (parts.length === 1) parts.push('<section class="card"><p class="muted small">Todas as seções desta meta estão ocultas. Toque em Personalizar para mostrá-las.</p></section>');
    return parts.join("");
  }

  /* ---------- resumo geral ---------- */
  function goalCard(g) {
    const v = App.goalView(g), s = App.goalSummary(g, v);
    return `<section class="card goal"><button type="button" class="goal-main" data-act="st-sel" data-id="${esc(g.id)}" aria-label="Ver estatísticas de ${esc(g.name)}">
      <div class="row"><b>${esc(g.name)}</b>${App.goalBadge(g, v)}</div><p class="goal-big">${esc(s.main)}</p>
      <div class="bar${v.done || g.status === "done" ? " good" : ""}"><i style="width:${Math.round(s.pct * 100)}%"></i></div>
      ${s.sub ? `<p class="muted small" style="margin-top:8px">${esc(s.sub)}</p>` : ""}${miniChart(g)}</button></section>`;
  }
  function planCard(S) {
    const pct = S.targetTotal ? Math.round((S.done / S.targetTotal) * 100) : 0;
    const weeks = S.weeks.filter((w) => w.started).slice(-12);
    const mini = weeks.length ? `<svg class="chart mini" viewBox="0 0 120 30" preserveAspectRatio="none" aria-hidden="true">${weeks.map((w, i) => { const step = 120 / weeks.length, hh = Math.max(1.5, Math.min(1, w.count / 7) * 28);
      return `<rect class="${w.hit ? "hit" : w.complete ? "b" : "cur"}" x="${(i * step).toFixed(1)}" y="${(29 - hh).toFixed(1)}" width="${Math.max(1.5, step - 2).toFixed(1)}" height="${hh.toFixed(1)}" rx="1"/>`; }).join("")}</svg>` : "";
    return `<section class="card goal"><button type="button" class="goal-main" data-act="st-sel" data-id="plan" aria-label="Ver estatísticas dos treinos">
      <div class="row"><b>Treinar ${S.goal}x por semana</b><span class="badge b-ok">${esc(S.plan.name)}</span></div><p class="goal-big">${S.done} / ${S.targetTotal} treinos</p>
      <div class="bar"><i style="width:${Math.min(100, pct)}%"></i></div>
      <p class="muted small" style="margin-top:8px">${S.started ? (S.ended ? "plano encerrado" : "média de " + App.num1(S.avg) + " por semana") : "começa em " + App.brDate(S.plan.start)} · automática</p>${mini}</button></section>`;
  }
  function overview(S, planOn, goals) {
    const rest = App.state.goals.filter((g) => g.status === "archived");
    const body = (planOn ? planCard(S) : "") + goals.map(goalCard).join("");
    const empty = !App.state.goals.length ? `<section class="card"><p class="label">Suas metas aparecem aqui</p><p class="muted small">Crie uma meta (ex.: 2 L de água por dia, 100 dias sem beber, chegar a 75 kg) e ela ganha números, gráfico por dia, semana ou mês e uma lista por mês.</p></section>` : "";
    return `${body || ""}${empty}
      <button type="button" class="btn primary" data-act="goal-new" style="margin-top:4px">+ Nova meta</button>
      <button type="button" class="btn secondary" data-act="st-cfg-all">Escolher o que aparece aqui</button>
      ${rest.length ? `<details class="card sec"><summary><b>Arquivadas (${rest.length})</b></summary><div class="chips">${rest.map((g) => `<button type="button" class="chip" data-act="st-sel" data-id="${esc(g.id)}">${esc(g.name)}</button>`).join("")}</div></details>` : ""}`;
  }

  App.renderStats = (S) => {
    const planOn = App.shown("stats.plano"), goals = App.state.goals.filter((g) => g.status !== "archived" && cfgOf(g).on);
    let sel = App.ui.statsSel;
    if (sel === "plan" ? !planOn : sel !== "all" && !goal(sel)) sel = App.ui.statsSel = "all";
    const chip = (id, text) => `<button type="button" class="chip" data-act="st-sel" data-id="${esc(id)}" aria-pressed="${sel === id}">${esc(text)}</button>`;
    const extra = sel !== "all" && sel !== "plan" && !goals.some((g) => g.id === sel) ? [goal(sel)] : [];
    const chips = `<div class="chips scroll" role="group" aria-label="Escolher o que ver">${chip("all", "Resumo")}${planOn ? chip("plan", "Treinos") : ""}${goals.concat(extra).map((g) => chip(g.id, g.name)).join("")}</div>`;
    const body = sel === "all" ? overview(S, planOn, goals) : sel === "plan" ? App.planStats(S) : goalDetail(goal(sel));
    return chips + body;
  };

  /* ---------- ações ---------- */
  const go = () => { App.render(); };
  A["st-sel"] = (el) => { App.ui.statsSel = el.dataset.id; go(); window.scrollTo(0, 0); };
  A["st-goto"] = (el) => {
    if (!goal(el.dataset.id)) return;
    App.closeSheet(); App.ui.tab = "progresso"; App.ui.prog = "estatisticas"; App.ui.statsSel = el.dataset.id;
    history.replaceState(history.state, "", "#progresso"); go(); window.scrollTo(0, 0);
  };
  const mut = (id, fn) => { const g = goal(id); if (!g) return; fn(g.stats || (g.stats = {}), g); App.save(); go(); };
  A["st-gran"] = (el) => mut(el.dataset.id, (s) => { s.gran = el.dataset.gran; s.n = null; });
  A["st-win"] = (el) => mut(el.dataset.id, (s) => { s.n = Number(el.dataset.n); });
  A["st-tog"] = (el) => mut(el.dataset.id, (s, g) => { const k = el.dataset.key; s[k] = !cfgOf(g)[k]; });

  let cfgId = null;
  A["st-cfg"] = (el) => { if (!goal(el.dataset.id)) return; cfgId = el.dataset.id; App.openSheet(cfgSheet, { tall: true }); };
  function sw(id, key, title, sub, on) { return `<button type="button" class="switch-row" role="switch" aria-checked="${on}" data-act="st-tog" data-id="${esc(id)}" data-key="${key}"><span><b>${title}</b><i>${sub}</i></span><span class="sw"></span></button>`; }
  function cfgSheet() {
    const g = goal(cfgId); if (!g) return "";
    const c = cfgOf(g), al = G.allowedGrans(g), id = esc(g.id);
    return `<p class="eyebrow">Estatísticas</p><h2>${esc(g.name)}</h2>
      ${sw(g.id, "on", "Mostrar em Estatísticas", "Aparece no resumo e como aba. A meta continua existindo se você desligar.", c.on)}
      ${al.length > 1 ? `<p class="label" style="margin:16px 0 4px">Gráfico por…</p><div class="chips" style="margin-top:6px">${al.map((x) => `<button type="button" class="chip" data-act="st-gran" data-id="${id}" data-gran="${x}" aria-pressed="${c.gran === x}">${G.GRAN_NAME[x]}</button>`).join("")}</div>` : ""}
      <p class="label" style="margin:16px 0 4px">${g.kind === "value" ? "Meses no gráfico" : "Quanto tempo mostrar"}</p><div class="chips" style="margin-top:6px">${G.WINDOWS[c.gran].map((n) => `<button type="button" class="chip" data-act="st-win" data-id="${id}" data-n="${n}" aria-pressed="${c.n === n}">${n ? "Últimos " + n : "Desde o início"}</button>`).join("")}</div>
      <p class="label" style="margin:16px 0 0">Seções</p>
      ${sw(g.id, "resumo", "Resumo em números", "Sequência, taxa de acerto, totais…", c.resumo)}${sw(g.id, "grafico", "Gráfico", "Barras ou linha, com a meta de referência", c.grafico)}${sw(g.id, "meses", "Por mês", "Lista mês a mês", c.meses)}
      ${g.kind === "streak" ? "" : sw(g.id, "line", "Linha da meta no gráfico", "Mostra onde está o alvo", c.line)}
      <button type="button" class="btn primary" data-act="close">Pronto</button>`;
  }

  A["st-cfg-all"] = () => App.openSheet(cfgAllSheet, { tall: true });
  function cfgAllSheet() {
    const planOn = App.shown("stats.plano");
    return `<p class="eyebrow">Estatísticas</p><h2>O que aparece aqui</h2><p class="muted small" style="margin-top:6px">Nada é apagado: só fica escondido. Para ajustar gráficos e seções de uma meta, abra a meta e toque em Personalizar.</p>
      <button type="button" class="switch-row" role="switch" aria-checked="${planOn}" data-act="pref-show" data-key="stats.plano"><span><b>Treinos do plano</b><i>Meta de treinos por semana</i></span><span class="sw"></span></button>
      ${App.state.goals.filter((g) => g.status !== "archived").map((g) => sw(g.id, "on", esc(g.name), esc(App.GOAL_KIND[g.kind]), cfgOf(g).on)).join("")}
      <p class="muted small" style="margin-top:10px">As telas internas dos treinos (resumo, semanas, por tipo…) ficam em Ajustes › Telas.</p>
      <button type="button" class="btn primary" data-act="close">Pronto</button>`;
  }
})();
