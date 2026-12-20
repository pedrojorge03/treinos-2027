/* Aba Dieta: registro das refeições do dia e plano alimentar lido de um PDF (tudo no próprio aparelho). */
(function () {
  "use strict";
  const App = window.App, T = App.T, A = App.actions, esc = App.esc, Diet = window.Diet, Cal = window.Calories;
  const num0 = (n) => Math.round(n).toLocaleString("pt-BR");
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
    if (!e) { if (!create) return null; e = day[key] = { title, option: null, status: null, text: "", kcal: null }; }
    return e;
  }
  function prune(date, key) {
    const day = App.state.meals[date];
    if (!day) return;
    const e = day[key];
    if (e && !e.status && !e.text && !e.option && (e.kcal === null || e.kcal === undefined)) delete day[key];
    if (!Object.keys(day).length) delete App.state.meals[date];
  }
  A["meal-status"] = (el) => {
    const { date, key, title, status } = el.dataset;
    const cur = entry(date, key, title, false);
    if (cur && cur.status === status) { cur.status = null; prune(date, key); }
    else { const e = entry(date, key, title, true); e.status = status; App.vibrate(12); }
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
    liveKcal(date, key, title);
  };
  // atualiza só o número de calorias e o resumo (sem refazer a tela, para não fechar o teclado)
  function liveKcal(date, key, title) {
    const slot = T.mealSlots(App.state, date).find((x) => x.key === key) || { key, title, meal: null };
    const e = (App.state.meals[date] || {})[key] || null;
    const data = `data-date="${date}" data-key="${esc(key)}" data-title="${esc(title)}"`;
    const btn = document.querySelector(`.kcal[data-key="${key}"]`);
    if (btn) btn.outerHTML = kcalLine(date, slot, e, data);
    const sm = document.getElementById("daySummary");
    if (sm) sm.innerHTML = summaryInner(date);
  }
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
  const BASIS = { manual: "valor informado por você", texto: "estimado pelo que você escreveu", plano: "estimado pelo plano", "plano-parcial": "metade do plano (parcial)" };
  const PENCIL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/></svg>';

  function kcalLine(date, slot, e, data) {
    if (!App.kcalOn()) return "";
    const k = Cal.mealKcal(App.state, slot, e);
    const hint = k.kcal !== null
      ? (BASIS[k.basis] || "") + (k.incomplete ? ` · ${k.incomplete} ${k.incomplete === 1 ? "item" : "itens"} sem estimativa` : "")
      : e && e.text && e.text.trim() ? "não reconheci os alimentos · toque para informar" : "escreva o que comeu ou marque que seguiu o plano";
    return `<button type="button" class="kcal${k.kcal === null ? " none" : ""}" data-act="kcal-open" ${data}><b>${k.kcal !== null ? "≈ " + num0(k.kcal) + " kcal" : "Calorias"}</b><i>${esc(hint)}</i></button>`;
  }

  function mealCard(date, slot, log) {
    const e = log[slot.key] || null, m = slot.meal, d = App.state.diet;
    const showLivre = !!(d && d.freeMeals !== null);
    const sel = e && e.option;
    const data = `data-date="${date}" data-key="${esc(slot.key)}" data-title="${esc(slot.title)}"`;
    return `<section class="card meal${e && e.status ? " s-" + e.status : ""}">
      <div class="row"><div>${slot.time ? `<p class="label" style="margin:0 0 2px">${esc(slot.time)}</p>` : ""}<h2>${esc(slot.title)}</h2></div>
        <div class="row" style="gap:6px">${e && e.status ? `<span class="badge b-${e.status}">${STATUS_FULL[e.status]}</span>` : ""}
        ${slot.old ? "" : `<button type="button" class="icon-btn sm" data-act="meal-edit" data-key="${esc(slot.key)}" aria-label="Editar ${esc(slot.title)}">${PENCIL}</button>`}</div></div>
      ${m && m.options.length > 1 ? `<div class="chips" role="group" aria-label="Opção do plano">${m.options.map((o) => `<button type="button" class="chip" data-act="meal-opt" ${data} data-option="${esc(o.label)}" aria-pressed="${sel === o.label}">${esc(o.label)}</button>`).join("")}</div>` : ""}
      ${m ? `<details class="plan"${sel ? " open" : ""}><summary>${sel ? esc(sel) + " · ver no plano" : "Ver no plano"}</summary>${planHtml(m, sel)}</details>` : ""}
      <div class="seg tight" role="group" aria-label="Como foi">${STATUS.filter(([k]) => k !== "livre" || showLivre || (e && e.status === "livre")).map(([k, l]) =>
        `<button type="button" data-act="meal-status" ${data} data-status="${k}" aria-pressed="${!!e && e.status === k}">${l}</button>`).join("")}</div>
      <textarea class="meal-text" data-input="meal-text" ${data} maxlength="500" rows="2" placeholder="O que você comeu (opcional). Ex.: 2 ovos, 1 fatia de pão, 100g de arroz" aria-label="O que você comeu em ${esc(slot.title)}">${e ? esc(e.text) : ""}</textarea>
      ${kcalLine(date, slot, e, data)}
    </section>`;
  }

  function summaryInner(date) {
    const st = App.state, t = App.today();
    const slots = T.mealSlots(st, date), log = st.meals[date] || {};
    const sum = T.mealsSummary(st, date), ad = T.dietAdherence(st, t, 7);
    const dk = Cal.dayKcal(st, slots, log);
    const goal = st.kcalGoal;
    const free = st.diet && st.diet.freeMeals !== null ? { n: T.freeMealsInWeek(st, date), max: st.diet.freeMeals } : null;
    const kon = App.kcalOn();
    return `<p class="label">Resumo do dia</p>
        ${App.kcalOn() ? `<p class="big">${dk.counted ? "≈ " + num0(dk.total) : "—"} <small>kcal${goal ? " de " + num0(goal) : ""}</small></p>
        ${goal ? `<div class="bar${dk.total > goal ? "" : ""}"><i style="width:${Math.min(100, (dk.total / goal) * 100)}%"></i></div><p class="muted small" style="margin-top:8px">${dk.total <= goal ? "Faltam ≈ " + num0(goal - dk.total) + " kcal para a meta do dia." : "Passou ≈ " + num0(dk.total - goal) + " kcal da meta do dia."}</p>` : ""}
        <p class="muted small" style="margin-top:8px">${dk.counted} de ${dk.meals.length} ${dk.meals.length === 1 ? "refeição" : "refeições"} com calorias estimadas${dk.incomplete ? " · alguns itens sem estimativa" : ""}. Valores aproximados.</p>
        ${dk.counted ? `<div class="kcal-list">${dk.meals.filter((m) => m.kcal !== null).map((m) => `<div><span>${esc(m.title)}</span><b>≈ ${num0(m.kcal)} kcal</b></div>`).join("")}</div>` : ""}
        <button type="button" class="link-inline" data-act="kcal-goal" style="margin-top:6px">${goal ? "Alterar meta diária" : "Definir meta diária de calorias"}</button>` : ""}
        <div class="bar${sum.total && sum.followed === sum.total ? " good" : ""}" style="margin-top:12px"><i style="width:${sum.total ? (sum.logged / sum.total) * 100 : 0}%"></i></div>
        <p class="muted small" style="margin-top:8px">${sum.logged} de ${sum.total} refeições registradas</p>
        <div class="tiles two"><div class="tile"><b>${ad.pct === null ? "—" : ad.pct + "%"}</b><span>no plano, últimos 7 dias</span></div>
        <div class="tile"><b>${free ? `${free.n}/${free.max}` : "—"}</b><span>${free ? "refeições livres na semana" : "refeições livres"}</span></div></div>`;
  }

  function refeicoesView() {
    const st = App.state, t = App.today(), date = ui.date && ui.date < t ? ui.date : t;
    const slots = T.mealSlots(st, date), log = st.meals[date] || {};
    const sum = T.mealsSummary(st, date), ad = T.dietAdherence(st, t, 7);
    const dk = Cal.dayKcal(st, slots, log);
    const goal = st.kcalGoal;
    const free = st.diet && st.diet.freeMeals !== null ? { n: T.freeMealsInWeek(st, date), max: st.diet.freeMeals } : null;
    const isToday = date === t;
    const exp = T.dietExpiry(st.diet);
    const expLeft = exp ? T.diffDays(t, exp) : null;
    return `<div class="date-nav"><button type="button" class="icon-btn" data-act="meal-day" data-dir="-1" aria-label="Dia anterior"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg></button>
        <div><b>${isToday ? "Hoje" : esc(App.longDate(date))}</b><span>${isToday ? esc(App.longDate(date)) : `<button type="button" class="link-inline" data-act="meal-today">voltar para hoje</button>`}</span></div>
        <button type="button" class="icon-btn" data-act="meal-day" data-dir="1" aria-label="Próximo dia" ${isToday ? "disabled" : ""}><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></button></div>
      ${!st.diet ? `<section class="card"><p class="label">Plano alimentar</p><p class="muted small">Envie o PDF do seu plano ou monte as refeições do seu jeito. Enquanto isso, você já pode registrar as refeições básicas do dia.</p>
        <button type="button" class="btn secondary" data-act="diet-sub" data-sub="plano">Enviar PDF ou montar plano</button></section>` : ""}
      ${expLeft !== null && expLeft <= 7 ? `<section class="card warnbox"><p><b>${expLeft < 0 ? `O plano venceu há ${-expLeft} ${expLeft === -1 ? "dia" : "dias"}.` : expLeft === 0 ? "O plano vence hoje." : `O plano vence em ${expLeft} ${expLeft === 1 ? "dia" : "dias"}.`}</b> Quando receber o novo, envie o PDF na aba Plano.</p></section>` : ""}
      <section class="card" id="daySummary">${summaryInner(date)}</section>
      ${slots.map((sl) => mealCard(date, sl, log)).join("")}
      <button type="button" class="btn secondary" data-act="meal-add">+ Adicionar refeição</button>`;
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
      return `<section class="card"><p class="label">Plano alimentar</p><h2>Nenhum plano ainda</h2>
        <p class="muted small" style="margin-top:6px">Envie o PDF do plano que você recebeu da nutricionista: o app lê as refeições, horários e opções. Ou monte tudo do seu jeito, escolhendo nomes, horários e alimentos. Quando o plano mudar, é só enviar o PDF novo (ele substitui o anterior e seus registros antigos continuam salvos) ou editar as refeições.</p>
        <p class="muted small" style="margin-top:8px">A leitura acontece no seu celular: o PDF não é enviado para nenhum servidor.</p>
        <button type="button" class="btn primary" data-act="diet-upload">Enviar PDF do plano</button>
        <button type="button" class="btn secondary" data-act="diet-manual">Montar plano manualmente</button>
        <button type="button" class="btn secondary" data-act="foods-open">Meus alimentos e calorias</button></section>`;
    }
    const manual = !d.fileName;
    return `<section class="card"><p class="label">${manual ? "Plano personalizado" : "Plano atual"}</p>
        <h2>${d.prescribedAt ? "Prescrito em " + App.brDate(d.prescribedAt) : manual ? "Montado por você" : "Plano alimentar"}</h2>
        ${expiryChip(d) ? `<div style="margin-top:8px">${expiryChip(d)}</div>` : ""}
        <p class="muted small" style="margin-top:8px">${manual ? "" : esc(d.fileName) + " · "}${d.meals.length} ${d.meals.length === 1 ? "refeição" : "refeições"}</p>
        <button type="button" class="btn primary" data-act="diet-upload">Enviar novo PDF do plano</button>
        ${ui.hasPdf ? '<button type="button" class="btn secondary" data-act="diet-view">Ver PDF original</button>' : ""}
        <button type="button" class="link" data-act="diet-remove">Remover plano</button></section>
      <section class="card"><p class="label">Ajustes da dieta</p>
        <div class="row"><div><b>Refeições livres por semana</b><p class="muted small">${d.freeMeals === null ? "sem limite definido" : d.freeMeals + (d.freeMeals === 1 ? " refeição" : " refeições")}</p></div>
          <div class="stepper"><button type="button" class="icon-btn" data-act="fm-step" data-dir="-1" aria-label="Diminuir" ${d.freeMeals === null ? "disabled" : ""}>−</button>
          <button type="button" class="icon-btn" data-act="fm-step" data-dir="1" aria-label="Aumentar" ${d.freeMeals !== null && d.freeMeals >= 14 ? "disabled" : ""}>+</button></div></div>
        <div class="row" style="margin-top:14px"><div><b>Meta diária de calorias</b><p class="muted small">${st.kcalGoal ? num0(st.kcalGoal) + " kcal" : "não definida"}</p></div>
          <button type="button" class="btn-sm" data-act="kcal-goal">${st.kcalGoal ? "Alterar" : "Definir"}</button></div>
        <button type="button" class="btn secondary" data-act="foods-open">Meus alimentos e calorias</button></section>
      ${d.meals.map((m, i) => `<section class="card"><div class="row"><div><p class="label" style="margin:0 0 2px">${m.time ? esc(m.time) : "&nbsp;"}</p><h2>${esc(m.title)}</h2></div>
        <button type="button" class="btn-sm" data-act="meal-edit" data-key="${esc(m.key)}">Editar</button></div>
        <div class="plan-body">${planHtml(m, null) || '<p class="muted small">Sem alimentos cadastrados. Toque em Editar para incluir.</p>'}</div></section>`).join("")}
      <button type="button" class="btn secondary" data-act="meal-add">+ Adicionar refeição</button>
      ${d.sections.map((sec, i) => `<details class="card sec"><summary><b>${esc(sec.title)}</b></summary><div class="sec-body">${sec.lines.map((l) => (/^[A-ZÁÂÃÉÊÍÓÔÕÚÇ ,/()-]{4,40}$/.test(l) ? `<p class="sec-h">${esc(l)}</p>` : `<p>${esc(l)}</p>`)).join("")}
        <button type="button" class="link-inline" data-act="sec-edit" data-i="${i}" style="margin-top:10px">Editar esta seção</button></div></details>`).join("")}
      <button type="button" class="btn secondary" data-act="sec-new">+ Adicionar seção (orientações, anotações…)</button>`;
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

  /* ---------- Plano montado/editado à mão ---------- */
  function ensureDiet() {
    const st = App.state;
    if (!st.diet) st.diet = T.normalizeDiet({ fileName: "", importedAt: new Date().toISOString(), meals: T.DEFAULT_MEALS.map((t) => ({ title: t, time: null, options: [], notes: [] })), sections: [] });
    return st.diet;
  }
  A["diet-manual"] = () => { ensureDiet(); App.save(); ui.sub = "plano"; App.render(); App.toast("Plano criado. Toque em Editar para ajustar cada refeição."); };
  A["fm-step"] = (el) => {
    const d = ensureDiet(), dir = Number(el.dataset.dir);
    d.freeMeals = dir < 0 ? (d.freeMeals === null || d.freeMeals <= 0 ? null : d.freeMeals - 1) : Math.min(14, (d.freeMeals === null ? -1 : d.freeMeals) + 1);
    if (d.freeMeals === -1) d.freeMeals = 0;
    App.state.diet = T.normalizeDiet(d); App.save(); App.render();
  };

  /* ---------- Editor de refeição ---------- */
  let ed = null; // { key, title, time, options: [{label,text}], notes }
  function openEditor(key) {
    let m = null;
    if (key) { const d = ensureDiet(); m = d.meals.find((x) => x.key === key) || null; }
    ed = m
      ? { key: m.key, title: m.title, time: m.time || "", options: m.options.length ? m.options.map((o) => ({ label: o.label, text: o.items.map((i) => (i.sep ? "+" : i.text)).join("\n") })) : [{ label: "", text: "" }], notes: m.notes.join("\n") }
      : { key: null, title: "", time: "", options: [{ label: "", text: "" }], notes: "" };
    App.openSheet(editorSheet, { tall: true });
  }
  A["meal-edit"] = (el) => openEditor(el.dataset.key);
  A["meal-add"] = () => openEditor(null);
  function editorSheet() {
    const d = App.state.diet, idx = ed.key && d ? d.meals.findIndex((m) => m.key === ed.key) : -1;
    return `<p class="eyebrow">${ed.key ? "Refeição" : "Nova refeição"}</p><h2>${ed.key ? "Editar refeição" : "Adicionar refeição"}</h2>
      <label class="field"><span>Nome da refeição</span><input type="text" data-input="ed-title" value="${esc(ed.title)}" maxlength="60" placeholder="Ex.: Café da manhã, Ceia, Lanche da manhã" autocomplete="off"></label>
      <label class="field"><span>Horário (opcional)</span><input type="time" data-input="ed-time" value="${esc(ed.time)}"></label>
      <p class="label" style="margin-top:18px">Opções e alimentos</p>
      ${ed.options.map((o, i) => `<div class="ed-opt"><div class="row" style="gap:8px"><input type="text" class="ed-label" data-input="ed-olabel" data-i="${i}" value="${esc(o.label)}" maxlength="30" placeholder="${ed.options.length > 1 ? "Nome da opção (ex.: Opção " + (i + 1) + ")" : "Nome da opção (opcional)"}" aria-label="Nome da opção ${i + 1}">
        ${ed.options.length > 1 ? `<button type="button" class="icon-btn sm" data-act="ed-orm" data-i="${i}" aria-label="Remover opção ${i + 1}">×</button>` : ""}</div>
        <textarea class="meal-text" rows="5" data-input="ed-otext" data-i="${i}" aria-label="Alimentos da opção ${i + 1}" placeholder="Um alimento por linha, por exemplo:&#10;Ovo - 3 unidades&#10;Pão de forma - 1 fatia (25g)&#10;Queijo mussarela - 20g">${esc(o.text)}</textarea></div>`).join("")}
      <button type="button" class="btn secondary" data-act="ed-oadd">+ Adicionar outra opção</button>
      <p class="muted small" style="margin-top:8px">Dica: com as quantidades (100g, 2 fatias, 1 unidade) o app consegue calcular as calorias. Uma linha só com + separa grupos.</p>
      <label class="field"><span>Observações (opcional)</span><textarea class="meal-text" rows="2" data-input="ed-notes" placeholder="Ex.: Se jantar logo depois, pode ser no pré-treino.">${esc(ed.notes)}</textarea></label>
      <button type="button" class="btn primary" data-act="ed-save">Salvar refeição</button>
      ${ed.key ? `<div class="two-col" style="margin-top:10px"><button type="button" class="btn secondary" style="margin:0" data-act="ed-move" data-dir="-1" ${idx <= 0 ? "disabled" : ""}>Mover para cima</button>
        <button type="button" class="btn secondary" style="margin:0" data-act="ed-move" data-dir="1" ${idx < 0 || idx >= d.meals.length - 1 ? "disabled" : ""}>Mover para baixo</button></div>
        <button type="button" class="btn danger" data-act="ed-del">Excluir esta refeição</button>` : ""}
      <button type="button" class="link" data-act="close">Cancelar</button>`;
  }
  App.inputs["ed-title"] = (el) => { ed.title = el.value; };
  App.inputs["ed-time"] = (el) => { ed.time = el.value; };
  App.inputs["ed-notes"] = (el) => { ed.notes = el.value; };
  App.inputs["ed-olabel"] = (el) => { ed.options[Number(el.dataset.i)].label = el.value; };
  App.inputs["ed-otext"] = (el) => { ed.options[Number(el.dataset.i)].text = el.value; };
  A["ed-oadd"] = () => { ed.options.push({ label: "", text: "" }); App.refreshSheet(); };
  A["ed-orm"] = (el) => { ed.options.splice(Number(el.dataset.i), 1); App.refreshSheet(); };
  A["ed-save"] = () => {
    const title = ed.title.trim();
    if (!title) { App.toast("Dê um nome à refeição"); return; }
    const options = ed.options.map((o) => ({
      label: o.label.trim(),
      items: o.text.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => (l === "+" ? { text: "+", sep: true } : { text: l.replace(/^[#•▪●*-]\s*/, ""), sep: false })),
    })).filter((o) => o.items.length);
    if (options.length > 1) options.forEach((o, i) => { if (!o.label) o.label = "Opção " + (i + 1); });
    const d = ensureDiet();
    const meal = { key: ed.key || undefined, title, time: ed.time || null, options, notes: ed.notes.split("\n").map((x) => x.trim()).filter(Boolean) };
    const i = ed.key ? d.meals.findIndex((m) => m.key === ed.key) : -1;
    if (i >= 0) d.meals[i] = meal; else d.meals.push(meal);
    App.state.diet = T.normalizeDiet(d);
    App.save(); App.closeSheet(); App.render(); App.toast("Refeição salva");
  };
  A["ed-move"] = (el) => {
    const d = ensureDiet(), i = d.meals.findIndex((m) => m.key === ed.key), k = i + Number(el.dataset.dir);
    if (i < 0 || k < 0 || k >= d.meals.length) return;
    [d.meals[i], d.meals[k]] = [d.meals[k], d.meals[i]];
    App.state.diet = T.normalizeDiet(d); App.save(); App.render(); App.refreshSheet();
  };
  A["ed-del"] = () => {
    if (!confirm("Excluir esta refeição do plano? Seus registros antigos dela continuam salvos.")) return;
    const d = ensureDiet();
    d.meals = d.meals.filter((m) => m.key !== ed.key);
    App.state.diet = T.normalizeDiet(d); App.save(); App.closeSheet(); App.render();
  };

  /* ---------- Calorias de uma refeição ---------- */
  let kc = null; // { date, key, title }
  A["kcal-open"] = (el) => { kc = { date: el.dataset.date, key: el.dataset.key, title: el.dataset.title }; App.openSheet(kcalSheet); };
  function kcalSheet() {
    const st = App.state;
    const slot = T.mealSlots(st, kc.date).find((x) => x.key === kc.key) || { key: kc.key, title: kc.title, meal: null };
    const e = (st.meals[kc.date] || {})[kc.key] || null;
    const k = Cal.mealKcal(st, slot, e);
    const det = k.detail;
    const rows = det && det.items ? det.items.map((i) => i.kcal === null || i.kcal === undefined ? "" : `<div class="hx"><span>${esc(i.raw.replace(/^[#\s]+/, ""))}<br><i class="muted small">${esc(i.food || "")}${i.grams ? " · " + i.grams + " g" : ""}${i.note ? " · " + esc(i.note) : ""}</i></span><b>≈ ${num0(i.kcal)}</b></div>`).join("") : "";
    const unk = det && det.unknown ? det.unknown.map((u) => `<div class="hx"><span>${esc(u.raw.replace(/^[#\s]+/, ""))}<br><i class="muted small">sem estimativa</i></span><button type="button" class="btn-sm" data-act="food-new" data-name="${esc(u.guess || "")}" data-from="kcal">Cadastrar</button></div>`).join("") : "";
    return `<p class="eyebrow">${esc(slot.title)} · ${esc(App.shortDate(kc.date))}</p>
      <h2>${k.kcal !== null ? "≈ " + num0(k.kcal) + " kcal" : "Sem estimativa ainda"}</h2>
      <p class="muted small" style="margin-top:4px">${k.kcal !== null ? esc(BASIS[k.basis] || "") : "Escreva o que comeu (com as quantidades) ou marque que seguiu o plano. Também dá para informar o valor abaixo."}</p>
      ${det && det.avg ? `<p class="muted small" style="margin-top:8px">Média entre as ${det.options} opções do plano. Escolha uma opção na refeição para ver os itens.</p>` : ""}
      ${rows ? `<p class="label" style="margin-top:16px">Itens considerados</p>${rows}` : ""}
      ${unk ? `<p class="label" style="margin-top:16px">Sem estimativa</p>${unk}` : ""}
      <p class="muted small" style="margin-top:14px">Valores médios aproximados. Se souber o número exato (rótulo, app, nutricionista), informe abaixo.</p>
      <label class="field"><span>Informar calorias desta refeição (kcal)</span><input type="text" inputmode="numeric" data-input="kcal-man" value="${e && typeof e.kcal === "number" ? e.kcal : ""}" placeholder="Ex.: 450" autocomplete="off"></label>
      <button type="button" class="btn primary" data-act="kcal-save">Salvar valor</button>
      ${e && typeof e.kcal === "number" ? '<button type="button" class="btn secondary" data-act="kcal-auto">Voltar à estimativa automática</button>' : ""}
      <button type="button" class="btn secondary" data-act="foods-open">Meus alimentos e calorias</button>
      <button type="button" class="link" data-act="close">Fechar</button>`;
  }
  let kman = "";
  App.inputs["kcal-man"] = (el) => { kman = el.value; };
  A["kcal-save"] = () => {
    const n = Number(String(kman).replace(",", ".").trim());
    if (kman.trim() === "" ) { App.toast("Digite o valor em kcal"); return; }
    if (!Number.isFinite(n) || n < 0 || n > 20000) { App.toast("Valor inválido"); return; }
    entry(kc.date, kc.key, kc.title, true).kcal = Math.round(n);
    kman = ""; App.save(); App.closeSheet(); App.render();
  };
  A["kcal-auto"] = () => {
    const e = entry(kc.date, kc.key, kc.title, false);
    if (e) { e.kcal = null; prune(kc.date, kc.key); }
    kman = ""; App.save(); App.closeSheet(); App.render();
  };
  const origOpen = A["kcal-open"];
  A["kcal-open"] = (el) => { kman = ""; origOpen(el); };

  /* ---------- Meta de calorias ---------- */
  let goalVal = "";
  A["kcal-goal"] = () => {
    goalVal = App.state.kcalGoal ? String(App.state.kcalGoal) : "";
    App.openSheet(() => `<h2>Meta diária de calorias</h2><p class="muted small" style="margin-top:6px">Usada para mostrar quanto falta (ou passou) no resumo do dia. Deixe em branco para remover.</p>
      <label class="field"><span>Calorias por dia (kcal)</span><input type="text" inputmode="numeric" data-input="goal-val" value="${esc(goalVal)}" placeholder="Ex.: 2200" autocomplete="off"></label>
      <button type="button" class="btn primary" data-act="goal-save">Salvar meta</button><button type="button" class="link" data-act="close">Cancelar</button>`);
  };
  App.inputs["goal-val"] = (el) => { goalVal = el.value; };
  A["goal-save"] = () => {
    const v = goalVal.trim();
    if (v === "") App.state.kcalGoal = null;
    else { const n = Math.round(Number(v.replace(",", "."))); if (!Number.isFinite(n) || n < 500 || n > 8000) { App.toast("Digite um valor entre 500 e 8000"); return; } App.state.kcalGoal = n; }
    App.save(); App.closeSheet(); App.render();
  };

  /* ---------- Meus alimentos ---------- */
  let fd = null, fdFrom = null; // { id, name, kcal, unit }
  A["foods-open"] = () => { fd = null; App.openSheet(foodsSheet); };
  function foodsSheet() {
    if (fd) return `<h2>${fd.id ? "Editar alimento" : "Novo alimento"}</h2>
      <p class="muted small" style="margin-top:6px">Valores do rótulo ou da tabela nutricional. O app usa este alimento sempre que o nome aparecer no que você escreve ou no plano.</p>
      <label class="field"><span>Nome do alimento</span><input type="text" data-input="fd-name" value="${esc(fd.name)}" maxlength="60" placeholder="Ex.: Bolo de pote" autocomplete="off"></label>
      <div class="two-col"><label class="field"><span>Calorias por 100 g</span><input type="text" inputmode="decimal" data-input="fd-kcal" value="${esc(fd.kcal)}" placeholder="Ex.: 300" autocomplete="off"></label>
      <label class="field"><span>Peso de 1 unidade (g)</span><input type="text" inputmode="decimal" data-input="fd-unit" value="${esc(fd.unit)}" placeholder="opcional" autocomplete="off"></label></div>
      <button type="button" class="btn primary" data-act="fd-save">Salvar alimento</button>
      ${fd.id ? `<button type="button" class="btn danger" data-act="fd-del" data-id="${esc(fd.id)}">Excluir alimento</button>` : ""}
      <button type="button" class="link" data-act="fd-back">Voltar</button>`;
    const list = App.state.customFoods;
    return `<h2>Meus alimentos</h2><p class="muted small" style="margin-top:6px">Alimentos que você cadastrou. Eles têm prioridade sobre a tabela do app.</p>
      ${list.length ? list.map((f) => `<button type="button" class="pick-row" data-act="fd-edit" data-id="${esc(f.id)}"><span><b>${esc(f.name)}</b><i>${num0(f.kcal100)} kcal por 100 g${f.unitG ? " · 1 unidade = " + f.unitG + " g" : ""}</i></span></button>`).join("") : '<p class="muted small" style="margin:14px 0">Nenhum alimento cadastrado.</p>'}
      <button type="button" class="btn primary" data-act="food-new" data-name="" data-from="list">+ Novo alimento</button>
      <button type="button" class="link" data-act="close">Fechar</button>`;
  }
  A["food-new"] = (el) => { fdFrom = el.dataset.from || "list"; fd = { id: null, name: el.dataset.name || "", kcal: "", unit: "" }; App.openSheet(foodsSheet); };
  A["fd-edit"] = (el) => { const f = App.state.customFoods.find((x) => x.id === el.dataset.id); if (f) { fdFrom = "list"; fd = { id: f.id, name: f.name, kcal: String(f.kcal100), unit: f.unitG ? String(f.unitG) : "" }; App.refreshSheet(); } };
  App.inputs["fd-name"] = (el) => { fd.name = el.value; };
  App.inputs["fd-kcal"] = (el) => { fd.kcal = el.value; };
  App.inputs["fd-unit"] = (el) => { fd.unit = el.value; };
  const back = () => { fd = null; if (fdFrom === "kcal" && kc) App.openSheet(kcalSheet); else { App.openSheet(foodsSheet); } };
  A["fd-back"] = back;
  A["fd-save"] = () => {
    const name = fd.name.replace(/\s+/g, " ").trim(), kcal = Number(String(fd.kcal).replace(",", ".")), unit = fd.unit.trim() === "" ? null : Number(String(fd.unit).replace(",", "."));
    if (!name) { App.toast("Dê um nome ao alimento"); return; }
    if (!Number.isFinite(kcal) || kcal < 0 || kcal > 1000 || fd.kcal.trim() === "") { App.toast("Informe as calorias por 100 g"); return; }
    if (unit !== null && (!Number.isFinite(unit) || unit <= 0 || unit > 5000)) { App.toast("Peso da unidade inválido"); return; }
    const list = App.state.customFoods, dup = list.find((f) => f.name.toLowerCase() === name.toLowerCase() && f.id !== fd.id);
    const rec = { id: fd.id || dup && dup.id || "f" + Date.now().toString(36), name, kcal100: Math.round(kcal * 100) / 100, unitG: unit };
    const i = list.findIndex((f) => f.id === rec.id);
    if (i >= 0) list[i] = rec; else list.push(rec);
    App.save(); App.render(); App.toast("Alimento salvo"); back();
  };
  A["fd-del"] = (el) => {
    if (!confirm("Excluir este alimento?")) return;
    App.state.customFoods = App.state.customFoods.filter((f) => f.id !== el.dataset.id);
    App.save(); App.render(); fd = null; App.openSheet(foodsSheet);
  };

  /* ---------- Seções de texto do plano (orientações, lista de substituição…) ---------- */
  let sx = null; // { i, title, text }
  A["sec-edit"] = (el) => { const d = ensureDiet(), i = Number(el.dataset.i), sec = d.sections[i]; if (!sec) return; sx = { i, title: sec.title, text: sec.lines.join("\n") }; App.openSheet(secSheet, { tall: true }); };
  A["sec-new"] = () => { ensureDiet(); sx = { i: null, title: "", text: "" }; App.openSheet(secSheet, { tall: true }); };
  function secSheet() {
    return `<p class="eyebrow">Plano alimentar</p><h2>${sx.i === null ? "Nova seção" : "Editar seção"}</h2>
      <label class="field"><span>Título</span><input type="text" data-input="sx-title" value="${esc(sx.title)}" maxlength="80" placeholder="Ex.: Orientações, Observações da consulta" autocomplete="off"></label>
      <label class="field"><span>Texto (um parágrafo por linha)</span><textarea class="meal-text" rows="9" data-input="sx-text" placeholder="Escreva ou cole o texto aqui">${esc(sx.text)}</textarea></label>
      <button type="button" class="btn primary" data-act="sx-save">Salvar seção</button>
      ${sx.i === null ? "" : '<button type="button" class="btn danger" data-act="sx-del">Excluir esta seção</button>'}
      <button type="button" class="link" data-act="close">Cancelar</button>`;
  }
  App.inputs["sx-title"] = (el) => { sx.title = el.value; };
  App.inputs["sx-text"] = (el) => { sx.text = el.value; };
  A["sx-save"] = () => {
    const title = sx.title.replace(/\s+/g, " ").trim(), lines = sx.text.split("\n").map((l) => l.trim()).filter(Boolean);
    if (!title) { App.toast("Dê um título à seção"); return; }
    if (!lines.length) { App.toast("Escreva o texto da seção"); return; }
    const d = ensureDiet();
    if (sx.i === null) { if (d.sections.length >= 10) { App.toast("Limite de 10 seções"); return; } d.sections.push({ title, lines }); } else d.sections[sx.i] = { title, lines };
    App.state.diet = T.normalizeDiet(d); App.save(); App.closeSheet(); App.render(); App.toast("Seção salva");
  };
  A["sx-del"] = () => {
    if (!confirm("Excluir esta seção do plano?")) return;
    const d = ensureDiet(); d.sections.splice(sx.i, 1);
    App.state.diet = T.normalizeDiet(d); App.save(); App.closeSheet(); App.render();
  };
})();
