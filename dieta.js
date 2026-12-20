/* Aba Dieta: registro das refeições do dia e plano alimentar lido de um PDF (tudo no próprio aparelho). */
(function () {
  "use strict";
  const App = window.App, T = App.T, A = App.actions, esc = App.esc, Diet = window.Diet;
  const $ = (id) => document.getElementById(id);

  const ui = { sub: "refeicoes", date: null, imp: null, hasPdf: null };
  const STATUS = [["sim", "Segui"], ["parcial", "Parcial"], ["nao", "Fora"], ["livre", "Livre"]];
  const STATUS_FULL = { sim: "Segui o plano", parcial: "Parcial", nao: "Fora do plano", livre: "Refeição livre" };

  /* ---------- pdf.js sob demanda (só carrega quando você envia um PDF) ---------- */
  let libPromise = null;
  function loadPdfjs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (!libPromise) libPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "vendor/pdf.min.js";
      s.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = "vendor/pdf.worker.min.js"; resolve(window.pdfjsLib); };
      s.onerror = () => { libPromise = null; reject(new Error("lib")); };
      document.head.appendChild(s);
    });
    return libPromise;
  }
  App.pdfToPages = async (buf) => Diet.pdfToPages(await loadPdfjs(), buf);

  /* ---------- Registro ---------- */
  function entry(date, key, title, create) {
    const st = App.state;
    let day = st.meals[date];
    if (!day) { if (!create) return null; day = st.meals[date] = {}; }
    let e = day[key];
    if (!e) { if (!create) return null; e = day[key] = { title, option: null, status: null, text: "" }; }
    return e;
  }
  function prune(date, key) {
    const day = App.state.meals[date];
    if (!day) return;
    const e = day[key];
    if (e && !e.status && !e.text && !e.option) delete day[key];
    if (!Object.keys(day).length) delete App.state.meals[date];
  }
  A["meal-status"] = (el) => {
    const { date, key, title, status } = el.dataset;
    const cur = entry(date, key, title, false);
    if (cur && cur.status === status) { cur.status = null; prune(date, key); }
    else { const e = entry(date, key, title, true); e.status = status; try { navigator.vibrate && navigator.vibrate(12); } catch (x) {} }
    App.save(); App.render();
  };
  A["meal-opt"] = (el) => {
    const { date, key, title, option } = el.dataset;
    const cur = entry(date, key, title, false);
    if (cur && cur.option === option) { cur.option = null; prune(date, key); }
    else entry(date, key, title, true).option = option;
    App.save(); App.render();
  };
  App.inputs["meal-text"] = (el) => {
    const { date, key, title } = el.dataset;
    const v = el.value.slice(0, 500);
    if (!v && !entry(date, key, title, false)) return;
    entry(date, key, title, true).text = v;
    if (!v) prune(date, key);
    App.saveSoon();
  };
  A["meal-day"] = (el) => {
    const t = App.today(), cur = ui.date || t;
    const next = T.addDays(cur, Number(el.dataset.dir));
    ui.date = next >= t ? null : next < "2026-01-01" ? cur : next;
    App.render();
  };
  A["meal-today"] = () => { ui.date = null; App.render(); };
  A["diet-sub"] = (el) => { ui.sub = el.dataset.sub; App.render(); if (ui.sub === "plano") refreshPdfFlag(); };

  /* ---------- Plano (itens das refeições) ---------- */
  function planHtml(meal, selected) {
    if (!meal) return "";
    const opts = selected ? meal.options.filter((o) => o.label === selected) : meal.options;
    return opts.map((o) => `<div class="opt">${o.label ? `<p class="opt-l">${esc(o.label)}</p>` : ""}<ul>${o.items.map((it) => (it.sep ? '<li class="plus">+</li>' : `<li>${esc(it.text)}</li>`)).join("")}</ul></div>`).join("")
      + meal.notes.map((n) => `<p class="muted small note">${esc(n)}</p>`).join("");
  }

  /* ---------- Aba Dieta: refeições do dia ---------- */
  function mealCard(date, slot, log) {
    const e = log[slot.key] || null, m = slot.meal, d = App.state.diet;
    const showLivre = !!(d && d.freeMeals !== null);
    const sel = e && e.option;
    const data = `data-date="${date}" data-key="${esc(slot.key)}" data-title="${esc(slot.title)}"`;
    return `<section class="card meal${e && e.status ? " s-" + e.status : ""}">
      <div class="row"><div>${slot.time ? `<p class="label" style="margin:0 0 2px">${esc(slot.time)}</p>` : ""}<h2>${esc(slot.title)}</h2></div>
        ${e && e.status ? `<span class="badge b-${e.status}">${STATUS_FULL[e.status]}</span>` : ""}</div>
      ${m && m.options.length > 1 ? `<div class="chips" role="group" aria-label="Opção do plano">${m.options.map((o) => `<button type="button" class="chip" data-act="meal-opt" ${data} data-option="${esc(o.label)}" aria-pressed="${sel === o.label}">${esc(o.label)}</button>`).join("")}</div>` : ""}
      ${m ? `<details class="plan"${sel ? " open" : ""}><summary>${sel ? esc(sel) + " · ver no plano" : "Ver no plano"}</summary>${planHtml(m, sel)}</details>` : ""}
      <div class="seg tight" role="group" aria-label="Como foi">${STATUS.filter(([k]) => k !== "livre" || showLivre || (e && e.status === "livre")).map(([k, l]) =>
        `<button type="button" data-act="meal-status" ${data} data-status="${k}" aria-pressed="${!!e && e.status === k}">${l}</button>`).join("")}</div>
      <textarea class="meal-text" data-input="meal-text" ${data} maxlength="500" rows="2" placeholder="O que você comeu (opcional)" aria-label="O que você comeu em ${esc(slot.title)}">${e ? esc(e.text) : ""}</textarea>
    </section>`;
  }

  function refeicoesView() {
    const st = App.state, t = App.today(), date = ui.date && ui.date < t ? ui.date : t;
    const slots = T.mealSlots(st, date), log = st.meals[date] || {};
    const sum = T.mealsSummary(st, date), ad = T.dietAdherence(st, t, 7);
    const free = st.diet && st.diet.freeMeals !== null ? { n: T.freeMealsInWeek(st, date), max: st.diet.freeMeals } : null;
    const isToday = date === t;
    const exp = T.dietExpiry(st.diet);
    const expLeft = exp ? T.diffDays(t, exp) : null;
    return `<div class="date-nav"><button type="button" class="icon-btn" data-act="meal-day" data-dir="-1" aria-label="Dia anterior"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg></button>
        <div><b>${isToday ? "Hoje" : esc(App.longDate(date))}</b><span>${isToday ? esc(App.longDate(date)) : `<button type="button" class="link-inline" data-act="meal-today">voltar para hoje</button>`}</span></div>
        <button type="button" class="icon-btn" data-act="meal-day" data-dir="1" aria-label="Próximo dia" ${isToday ? "disabled" : ""}><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></button></div>
      ${!st.diet ? `<section class="card"><p class="label">Plano alimentar</p><p class="muted small">Envie o PDF do seu plano para ver as refeições, horários e opções aqui. Enquanto isso, você já pode registrar as refeições básicas do dia.</p>
        <button type="button" class="btn secondary" data-act="diet-sub" data-sub="plano">Enviar PDF do plano</button></section>` : ""}
      ${expLeft !== null && expLeft <= 7 ? `<section class="card warnbox"><p><b>${expLeft < 0 ? `O plano venceu há ${-expLeft} ${expLeft === -1 ? "dia" : "dias"}.` : expLeft === 0 ? "O plano vence hoje." : `O plano vence em ${expLeft} ${expLeft === 1 ? "dia" : "dias"}.`}</b> Quando receber o novo, envie o PDF na aba Plano.</p></section>` : ""}
      <section class="card"><p class="label">Resumo do dia</p>
        <h2>${sum.logged} de ${sum.total} <span class="muted" style="font-weight:600">refeições registradas</span></h2>
        <div class="bar${sum.total && sum.followed === sum.total ? " good" : ""}"><i style="width:${sum.total ? (sum.logged / sum.total) * 100 : 0}%"></i></div>
        <div class="tiles two"><div class="tile"><b>${ad.pct === null ? "—" : ad.pct + "%"}</b><span>no plano, últimos 7 dias</span></div>
        <div class="tile"><b>${free ? `${free.n}/${free.max}` : "—"}</b><span>${free ? "refeições livres na semana" : "refeições livres"}</span></div></div></section>
      ${slots.map((s) => mealCard(date, s, log)).join("")}`;
  }

  /* ---------- Aba Dieta: plano ---------- */
  function expiryChip(d) {
    const exp = T.dietExpiry(d);
    if (!exp) return "";
    const left = T.diffDays(App.today(), exp);
    const cls = left < 0 ? "bad" : left <= 7 ? "warn" : "ok";
    const txt = left < 0 ? `venceu há ${-left} ${left === -1 ? "dia" : "dias"}` : left === 0 ? "vence hoje" : `válido por mais ${left} ${left === 1 ? "dia" : "dias"} (até ${App.brDate(exp)})`;
    return `<span class="badge b-${cls}">${txt}</span>`;
  }
  function planoView() {
    const st = App.state, d = st.diet;
    if (!d) {
      return `<section class="card"><p class="label">Plano alimentar</p><h2>Nenhum plano enviado</h2>
        <p class="muted small" style="margin-top:6px">Escolha o PDF do plano que você recebeu da nutricionista. O app lê as refeições, horários e opções, e você passa a registrar o que comeu em cada uma. Quando o plano mudar, é só enviar o PDF novo: ele substitui o anterior e seus registros antigos continuam salvos.</p>
        <p class="muted small" style="margin-top:8px">A leitura acontece no seu celular: o PDF não é enviado para nenhum servidor.</p>
        <button type="button" class="btn primary" data-act="diet-upload">Enviar PDF do plano</button></section>`;
    }
    return `<section class="card"><p class="label">Plano atual</p>
        <h2>${d.prescribedAt ? "Prescrito em " + App.brDate(d.prescribedAt) : "Plano alimentar"}</h2>
        <div style="margin-top:8px">${expiryChip(d)}</div>
        <p class="muted small" style="margin-top:8px">${esc(d.fileName || "PDF")} · ${d.meals.length} ${d.meals.length === 1 ? "refeição" : "refeições"}${d.freeMeals !== null ? ` · até ${d.freeMeals} livres por semana` : ""}</p>
        <button type="button" class="btn primary" data-act="diet-upload">Enviar novo PDF do plano</button>
        ${ui.hasPdf ? '<button type="button" class="btn secondary" data-act="diet-view">Ver PDF original</button>' : ""}
        <button type="button" class="link" data-act="diet-remove">Remover plano</button></section>
      ${d.meals.map((m) => `<section class="card"><p class="label" style="margin:0 0 2px">${m.time ? esc(m.time) : "&nbsp;"}</p><h2>${esc(m.title)}</h2><div class="plan-body">${planHtml(m, null)}</div></section>`).join("")}
      ${d.sections.map((s) => `<details class="card sec"><summary><b>${esc(s.title)}</b></summary><div class="sec-body">${s.lines.map((l) => (/^[A-ZÁÂÃÉÊÍÓÔÕÚÇ ,/()-]{4,40}$/.test(l) ? `<p class="sec-h">${esc(l)}</p>` : `<p>${esc(l)}</p>`)).join("")}</div></details>`).join("")}`;
  }

  async function refreshPdfFlag() {
    const b = await App.pdfStore.get();
    const has = !!b;
    if (has !== ui.hasPdf) { ui.hasPdf = has; if (App.ui.tab === "dieta") App.render(); }
  }

  App.views.dieta = () => `<header class="top"><p class="eyebrow">Plano e refeições</p><h1>Dieta</h1></header>
    <div class="seg" role="tablist" aria-label="Seção">
      <button type="button" role="tab" data-act="diet-sub" data-sub="refeicoes" aria-selected="${ui.sub === "refeicoes"}">Refeições</button>
      <button type="button" role="tab" data-act="diet-sub" data-sub="plano" aria-selected="${ui.sub === "plano"}">Plano</button></div>
    ${ui.sub === "refeicoes" ? refeicoesView() : planoView()}`;

  /* ---------- Envio do PDF ---------- */
  A["diet-upload"] = () => $("dietFile").click();
  $("dietFile").addEventListener("change", (ev) => {
    const f = ev.target.files && ev.target.files[0];
    ev.target.value = "";
    if (f) handleFile(f);
  });
  App.handleDietFile = handleFile;

  async function handleFile(file) {
    if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") { App.toast("Escolha um arquivo PDF"); return; }
    if (file.size > 20 * 1024 * 1024) { App.toast("PDF grande demais (máx. 20 MB)"); return; }
    ui.imp = { state: "loading", fileName: file.name };
    App.openSheet(importSheet);
    try {
      const buf = await file.arrayBuffer();
      const pages = await App.pdfToPages(buf);
      if (!pages.some((p) => p.length)) throw new Error("scan");
      const plan = Diet.parseDiet(pages, { fileName: file.name, importedAt: new Date().toISOString() });
      ui.imp = { state: "ready", plan, blob: new Blob([buf], { type: "application/pdf" }), fileName: file.name };
    } catch (e) {
      ui.imp = { state: "error", fileName: file.name, msg: e && e.message === "scan"
        ? "Este PDF parece ser uma imagem (digitalizado) e não tem texto para eu ler. Peça à nutricionista o PDF original, gerado pelo sistema dela."
        : e && e.message === "lib" ? "Não consegui carregar o leitor de PDF. Confira a conexão com a internet e tente de novo."
        : "Não consegui ler esse PDF. Ele pode estar protegido ou danificado." };
    }
    if (App.ui.sheet) App.refreshSheet();
  }

  function importSheet() {
    const i = ui.imp;
    if (!i) return "";
    if (i.state === "loading") return `<p class="eyebrow">${esc(i.fileName)}</p><h2>Lendo o PDF…</h2><div class="spinner" aria-hidden="true"></div><p class="muted small center">Isso leva alguns segundos.</p>`;
    if (i.state === "error") return `<h2>Não deu certo</h2><p class="muted" style="margin-top:8px">${esc(i.msg)}</p><button type="button" class="btn primary" data-act="close">Fechar</button>`;
    const p = i.plan, old = App.state.diet;
    return `<p class="eyebrow">${esc(i.fileName)}</p><h2>Plano encontrado</h2>
      ${p.warnings.length ? `<p class="warnbox card" style="margin-top:12px">${p.warnings.map(esc).join(" ")}</p>` : ""}
      <p class="muted small" style="margin-top:6px">${p.prescribedAt ? "Prescrito em " + App.brDate(p.prescribedAt) + " · " : ""}${p.validDays ? "validade de " + p.validDays + " dias · " : ""}${p.freeMeals !== null ? "até " + p.freeMeals + " refeições livres por semana" : "sem limite de refeições livres informado"}</p>
      <div class="found">${p.meals.map((m) => { const n = m.options.reduce((a, o) => a + o.items.filter((x) => !x.sep).length, 0); return `<div class="hx"><b>${m.time ? esc(m.time) + " · " : ""}${esc(m.title)}</b><span>${m.options.length > 1 ? m.options.length + " opções · " : ""}${n} ${n === 1 ? "item" : "itens"}</span></div>`; }).join("")}</div>
      ${p.sections.length ? `<p class="muted small" style="margin-top:10px">Também encontrei: ${p.sections.map((s) => esc(s.title)).join(", ")}.</p>` : ""}
      ${old ? `<p class="muted small" style="margin-top:10px">Este plano vai <b>substituir</b> o atual${old.prescribedAt ? " (de " + App.brDate(old.prescribedAt) + ")" : ""}. Seus registros de refeições anteriores continuam salvos.</p>` : ""}
      <button type="button" class="btn primary" data-act="diet-confirm" ${p.meals.length ? "" : "disabled"}>Usar este plano</button>
      <button type="button" class="link" data-act="close">Cancelar</button>`;
  }
  A["diet-confirm"] = async () => {
    const i = ui.imp;
    if (!i || i.state !== "ready") return;
    const plan = T.normalizeDiet(i.plan);
    if (!plan || !plan.meals.length) { App.toast("Não encontrei refeições neste PDF"); return; }
    App.state.diet = plan;
    App.save();
    await App.pdfStore.put(i.blob);
    ui.imp = null; ui.hasPdf = true; ui.sub = "refeicoes"; ui.date = null;
    App.closeSheet(); App.render(); App.toast("Plano alimentar atualizado");
  };
  A["diet-view"] = async () => {
    const b = await App.pdfStore.get();
    if (!b) { App.toast("O PDF original não está guardado neste aparelho"); ui.hasPdf = false; App.render(); return; }
    const url = URL.createObjectURL(b);
    const w = window.open(url, "_blank");
    if (!w) { const a = document.createElement("a"); a.href = url; a.download = (App.state.diet && App.state.diet.fileName) || "plano-alimentar.pdf"; document.body.appendChild(a); a.click(); a.remove(); }
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };
  A["diet-remove"] = () => {
    if (!confirm("Remover o plano alimentar? Seus registros de refeições continuam salvos.")) return;
    App.state.diet = null; ui.hasPdf = false; App.pdfStore.del(); App.save(); App.render();
  };
})();
