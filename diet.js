/* Leitura de plano alimentar em PDF: texto do PDF -> refeições, opções e seções.
   Tudo acontece no navegador; o PDF nunca é enviado a nenhum servidor. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Diet = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const LIGATURES = { "ﬁ": "fi", "ﬂ": "fl", "ﬀ": "ff", "ﬃ": "ffi", "ﬄ": "ffl", "ﬅ": "st", "ﬆ": "st" };
  const clean = (s) => s.replace(/[ﬁﬂﬀﬃﬄﬅﬆ]/g, (c) => LIGATURES[c]).replace(/[\u00a0\u2007\u202f]/g, " ").replace(/\s+/g, " ").trim();

  /* ---------- PDF -> linhas de texto (por página) ---------- */
  function itemsToLines(items) {
    const rows = [];
    for (const it of items) {
      if (typeof it.str !== "string" || !it.transform) continue;
      const y = it.transform[5], x = it.transform[4];
      let row = rows.find((r) => Math.abs(r.y - y) < 2.5);
      if (!row) { row = { y, parts: [] }; rows.push(row); }
      row.parts.push({ x, str: it.str, w: it.width || 0 });
    }
    rows.sort((a, b) => b.y - a.y);
    return rows.map((r) => {
      r.parts.sort((a, b) => a.x - b.x);
      let s = "", endX = null;
      for (const p of r.parts) {
        if (endX !== null && p.x - endX > 1.5 && !s.endsWith(" ") && !p.str.startsWith(" ")) s += " ";
        s += p.str; endX = p.x + p.w;
      }
      return clean(s);
    }).filter(Boolean);
  }

  // lib = pdfjsLib (no navegador: window.pdfjsLib); data = ArrayBuffer ou Uint8Array
  async function pdfToPages(lib, data) {
    const doc = await lib.getDocument({ data: new Uint8Array(data) }).promise;
    const pages = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const tc = await page.getTextContent();
      pages.push(itemsToLines(tc.items));
    }
    return pages;
  }

  /* ---------- linhas -> plano ---------- */
  const slug = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const plain = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  const TIMED = /^(\d{1,2})\s*[:h]\s*(\d{2})\s*[-–—]\s*(.+)$/;
  const UNTIMED = /^(pre[- ]?treino|pos[- ]?treino|ceia|colacao|desjejum|lanche( da (manha|tarde|noite))?|cafe da manha|almoco|jantar|refeicao livre)\s*:?$/;
  const SECTIONS = [
    [/^orientacoes( gerais)?$/, "Orientações"],
    [/^lista de substituicao$/, "Lista de substituição"],
    [/^lojas e cupons$/, "Lojas e cupons"],
    [/^suplementacao$/, "Suplementação"],
    [/^receitas$/, "Receitas"],
  ];
  const OPTION = /^op[cç][aã]o\s*(\d+)\s*:?$/i;
  const BULLET = /^[#•▪●]\s*(.*)$/;
  const DASH_BULLET = /^[-–]\s+(.*)$/;

  function isoFromBr(d, m, y) { return `${y}-${m}-${d}`; }

  function parseDiet(pages, meta) {
    meta = meta || {};
    let prescribedAt = null;
    // Cabeçalho/rodapé repetido em cada página (dados da nutricionista, "Página 1/7 | ..."): sai fora,
    // não importa se vem no topo ou no pé da página.
    const norm = (l) => l.replace(/\d+/g, "#");
    const pageCount = {};
    for (const page of pages) for (const k of new Set(page.map(norm))) pageCount[k] = (pageCount[k] || 0) + 1;
    const repeated = (l) => pages.length >= 3 && pageCount[norm(l)] >= Math.ceil(pages.length * 0.6);
    const lines = [];
    for (const page of pages) {
      for (const l of page) {
        const m = l.match(/Prescrito em:\s*(\d{2})\/(\d{2})\/(\d{4})/i);
        if (m && !prescribedAt) prescribedAt = isoFromBr(m[1], m[2], m[3]);
        if (/^P[áa]gina\s+\d+\s*\/\s*\d+/i.test(l) || repeated(l)) continue;
        lines.push(l);
      }
    }

    const meals = [], sections = [];
    let cur = null; // { kind: "meal"|"section", ... }
    let opt = null, last = null; // opção atual e último item (para linhas quebradas)
    const closeMeal = () => { cur = null; opt = null; last = null; };

    for (const line of lines) {
      const p = plain(line);
      let m;

      const sec = SECTIONS.find(([re]) => re.test(p));
      if (sec) {
        cur = { kind: "section", title: sec[1], lines: [] };
        sections.push(cur); opt = null; last = null; continue;
      }
      if ((m = line.match(TIMED))) {
        cur = { kind: "meal", title: cap(m[3].trim()), time: `${m[1].padStart(2, "0")}:${m[2]}`, options: [], notes: [] };
        meals.push(cur); opt = null; last = null; continue;
      }
      if (UNTIMED.test(p)) {
        cur = { kind: "meal", title: cap(line.replace(/:$/, "").trim()), time: null, options: [], notes: [] };
        meals.push(cur); opt = null; last = null; continue;
      }
      if (!cur) continue; // título do documento antes da primeira seção

      if (cur.kind === "section") {
        const prev = cur.lines[cur.lines.length - 1];
        // linha que quebrou no meio da frase (ou pontuação solta) volta para a anterior
        if (prev && (/^[.,;:)]/.test(line) || (/^[a-zà-ú(]/.test(line) && !/[.!?:]$/.test(prev)))) cur.lines[cur.lines.length - 1] = prev + (/^[.,;:)]/.test(line) ? "" : " ") + line;
        else cur.lines.push(line);
        continue;
      }

      // dentro de uma refeição
      if ((m = line.match(OPTION))) { opt = { label: `Opção ${m[1]}`, items: [] }; cur.options.push(opt); last = null; continue; }
      const ensureOpt = () => { if (!opt) { opt = { label: "", items: [] }; cur.options.push(opt); } return opt; };
      if (line === "+") { ensureOpt().items.push({ text: "+", sep: true }); last = null; continue; }
      if ((m = line.match(BULLET)) || (m = line.match(DASH_BULLET))) {
        last = { text: m[1].trim(), sep: false }; ensureOpt().items.push(last); continue;
      }
      // continuação de um item que quebrou de linha
      if (last && /^[a-zà-ú(,;)]/.test(line)) { last.text += " " + line; continue; }
      cur.notes.push(line); last = null;
    }

    // refeições sem nenhum item nem nota provavelmente eram só um título solto
    const validMeals = meals.filter((x) => x.options.length || x.notes.length).map(({ kind, ...rest }) => rest);
    const outSections = sections.map(({ kind, ...rest }) => rest).filter((s) => s.lines.length);

    const all = outSections.map((s) => s.lines.join(" ")).join(" ");
    const fm = all.match(/at[ée]\s+(\d+)\s+refei[çc](?:[ãa]o|[õo]es)\s*livre/i);
    const vm = all.match(/validade de\s+(\d+)\s+dias/i);

    const warnings = [];
    if (!validMeals.length) warnings.push("Não encontrei refeições neste PDF. Confira se é um plano alimentar com horários ou nomes de refeição.");
    return {
      fileName: meta.fileName || "", importedAt: meta.importedAt || new Date().toISOString(),
      prescribedAt, validDays: vm ? Number(vm[1]) : null, freeMeals: fm ? Number(fm[1]) : null,
      meals: validMeals, sections: outSections, warnings,
    };
  }

  return { pdfToPages, itemsToLines, parseDiet, slug, clean };
});
