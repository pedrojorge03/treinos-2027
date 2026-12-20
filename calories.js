/* Estimativa de calorias a partir de texto ("2 ovos, 1 fatia de pão, 100g de arroz") ou de itens do plano alimentar.
   Os números são médias aproximadas: sempre dá para corrigir na mão ou cadastrar um alimento próprio. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./foods.js"));
  else root.Calories = factory(root.Foods);
})(typeof self !== "undefined" ? self : this, function (Foods) {
  "use strict";

  const norm = (s) => String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const sing = (w) => {
    if (w.length > 3 && (w.endsWith("oes") || w.endsWith("aes"))) return w.slice(0, -3) + "ao";
    if (w.length > 3 && w.endsWith("s")) return w.slice(0, -1);
    return w;
  };
  const words = (s) => norm(s).split(/[^a-z0-9]+/).filter(Boolean).map(sing);
  const round5 = (n) => Math.round(n / 5) * 5;

  /* ---------- índice de alimentos ---------- */
  function toFood(entry) {
    const [aliases, kcal, p, u, liquid] = entry;
    return { name: aliases.split("|")[0], aliases: aliases.split("|"), kcal, p, u: u || {}, liquid: !!liquid };
  }
  const builtIn = Foods.DB.map(toFood);
  const indexOf = (foods) => foods.flatMap((f) => f.aliases.map((a) => ({ tokens: words(a), food: f }))).filter((x) => x.tokens.length);
  const builtInIndex = indexOf(builtIn);
  const customFood = (c) => ({ name: c.name, aliases: [c.name], kcal: c.kcal100, p: c.unitG || 100, u: c.unitG ? { unidade: c.unitG, porcao: c.unitG } : {}, liquid: false, custom: true });

  function findFood(tokens, customList) {
    const idx = indexOf((customList || []).map(customFood)).concat(builtInIndex);
    let best = null, bestScore = 0;
    for (const { tokens: a, food } of idx) {
      if (a.length > tokens.length) continue;
      for (let i = 0; i + a.length <= tokens.length; i++) {
        if (a.every((w, j) => tokens[i + j] === w)) {
          const score = a.length * 100 + a.join("").length;
          if (score > bestScore) { best = food; bestScore = score; }
          break;
        }
      }
    }
    return best;
  }

  /* ---------- quantidades ---------- */
  const NUMWORDS = { meio: 0.5, meia: 0.5, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10 };
  const UNIT_RE = "unidades?|unids?|un|u|fatias?|colheres?\\s+de\\s+sopa|colheres?\\s+de\\s+sobremesa|colheres?\\s+de\\s+cha|colheres?\\s+de\\s+servir|colheres?|cs|cc|conchas?|xicaras?|xic|copos?|pratos?|porcoes?|porcao|doses?|scoops?|pedacos?|pegadores?|latas?|potes?|barras?|bolas?|punhados?|files?|bifes?|tacas?|cachos?|espigas?|quadradinhos?|caixas?|garrafas?|tigelas?|casquinhas?";
  const COUNT_RE = new RegExp("(?:^|\\s)(\\d+(?:\\.\\d+)?|\\d+/\\d+|meio|meia|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez)\\s*(?:x\\s*)?(" + UNIT_RE + ")?(?=\\s|$|[.,)])");
  const GENERIC = { colher_sopa: 15, colher_sobremesa: 10, colher_cha: 5, colher_servir: 50, concha: 100, prato: 300, dose: 30, pegador: 50, pote: 150, barra: 25, bola: 60,
    punhado: 30, file: 120, bife: 100, taca: 150, cacho: 150, espiga: 100, quadradinho: 5, caixa: 200, garrafa: 500, tigela: 300, casquinha: 80, long_neck: 355 };

  function canonUnit(u) {
    if (!u) return null;
    u = u.replace(/\s+/g, " ");
    if (/^colher/.test(u) || u === "cs") return /sobremesa/.test(u) ? "colher_sobremesa" : /cha/.test(u) ? "colher_cha" : /servir/.test(u) ? "colher_servir" : "colher_sopa";
    if (u === "cc") return "colher_cha";
    if (/^(unidade|unid|un$|u$)/.test(u)) return "unidade";
    if (/^fatia/.test(u)) return "fatia";
    if (/^concha/.test(u)) return "concha";
    if (/^(xicara|xic)/.test(u)) return "xicara";
    if (/^porc/.test(u)) return "porcao";
    if (/^(dose|scoop)/.test(u)) return "dose";
    if (/^punhado/.test(u)) return "punhado";
    return u.replace(/s$/, "").replace(/oes$/, "ao");
  }
  function unitGrams(food, unit) {
    if (food.u[unit] !== undefined) return food.u[unit];
    if (unit === "unidade" || unit === "porcao" || unit === "pedaco" || unit === "fatia") return food.p;
    if (unit === "xicara") return food.liquid ? 240 : 150;
    if (unit === "copo") return food.liquid ? 200 : 150;
    if (unit === "lata") return food.liquid ? 350 : 150;
    return GENERIC[unit] !== undefined ? GENERIC[unit] : food.p;
  }
  const toNum = (s) => (s in NUMWORDS ? NUMWORDS[s] : s.includes("/") ? s.split("/")[0] / s.split("/")[1] : Number(s));

  // lê quantidade de um trecho; devolve o que sobrou (o nome do alimento)
  function readQuantity(str) {
    let rest = str, parenG = null, cada = false, weightG = null, count = null, unit = null;
    let m = rest.match(/\(\s*(\d+(?:\.\d+)?)\s*(g|gr|gramas?|ml)\s*(cada)?\s*\)/);
    if (m) { parenG = Number(m[1]); cada = !!m[3]; rest = rest.replace(m[0], " "); }
    m = rest.match(/(\d+(?:\.\d+)?)\s*(kg|g|gr|gramas?|ml|l|litros?)(?![a-z])/);
    if (m) { weightG = Number(m[1]) * (/^(kg|l|litro)/.test(m[2]) ? 1000 : 1); rest = rest.replace(m[0], " "); }
    m = rest.match(COUNT_RE);
    if (m) { count = toNum(m[1]); unit = canonUnit(m[2]); rest = rest.replace(m[0], " "); }
    return { parenG, cada, weightG, count, unit, rest: rest.replace(/\s+/g, " ").trim() };
  }

  // "A ou B - 1 porção (140g) ou C - 2 fatias" -> "A - 1 porção (140g)"
  function firstAlternative(text) {
    const frags = text.split(/\s+ou\s+/), acc = [];
    for (const f of frags) { acc.push(f); if (/\d/.test(f)) break; }
    const joined = acc.join(" ou ");
    const m = joined.match(/^(.*?)\s+-\s+(.+)$/);
    if (m) return m[1].split(/\s+ou\s+/)[0].split(",")[0].trim() + " - " + m[2];
    return acc[0];
  }

  const STOP = new Set(["de", "da", "do", "das", "dos", "com", "sem", "e", "a", "o", "um", "uma", "no", "na", "em", "ao", "para", "tipo"]);

  // Estima uma linha ("Ovo - 3 unidades", "2 fatias de pão", "arroz 100g")
  function estimateItem(raw, customList) {
    let text = norm(raw).replace(/(\d),(\d)/g, "$1.$2").replace(/\s+/g, " ").trim().replace(/^[#*•\-–\s]+/, "");
    if (!text) return null;
    if (/opcional/.test(text)) return { raw, skip: "opcional" };
    text = firstAlternative(text);
    let name = text, qpart = text;
    const sp = text.match(/^(.*?)\s+-\s+(.+)$/);
    if (sp) { name = sp[1]; qpart = sp[2]; }
    const free = /a vontade|a gosto|ate saciar|quanto quiser/.test(qpart);
    const q = readQuantity(sp ? qpart : text);
    if (!sp) name = q.rest;
    const tokens = words(name);
    const food = findFood(tokens, customList) || (sp ? null : findFood(words(text), customList));
    if (!food) {
      const guess = tokens.filter((w) => !STOP.has(w) && !/^\d/.test(w)).join(" ");
      return { raw, kcal: null, guess: guess || raw.trim() };
    }
    let grams, note = "";
    if (free) { grams = 0; note = "à vontade (não contado)"; }
    else if (q.parenG !== null) grams = q.cada && q.count ? q.parenG * q.count : q.parenG;
    else if (q.weightG !== null) grams = q.weightG;
    else if (q.count !== null) grams = q.count * unitGrams(food, q.unit || "unidade");
    else { grams = food.p; note = "porção padrão"; }
    return { raw, food: food.name, grams: Math.round(grams), kcal: (grams * food.kcal) / 100, note };
  }

  const PROTECTED = ["cafe com leite", "leite com cafe", "leite com achocolatado", "pao com ovo"];
  function splitFree(text) {
    let t = norm(text).replace(/(\d),(\d)/g, "$1.$2");
    for (const p of PROTECTED) t = t.split(p).join(p.replace(/ /g, "-"));
    return t.split(/\s*(?:\n|;|,|\+|\s+e\s+|\s+com\s+|\s+mais\s+)\s*/).map((s) => s.trim()).filter(Boolean);
  }

  function sumItems(items) {
    let total = 0, recognized = 0;
    const unknown = [];
    for (const it of items) {
      if (!it || it.skip) continue;
      if (it.kcal === null || it.kcal === undefined) { unknown.push(it); continue; }
      total += it.kcal; recognized++;
    }
    return { total, items: items.filter((i) => i && !i.skip), unknown, recognized };
  }

  // O que você escreveu ("2 ovos, 1 fatia de pão") -> calorias
  function estimateText(text, customList) {
    return sumItems(splitFree(text).map((s) => estimateItem(s, customList)));
  }

  /* ---------- plano alimentar ---------- */
  const mealRefs = (item) => { const m = norm(item).match(/^o mesmo d[oa]s?\s+(.+?)\.?$/); return m ? m[1].trim() : null; };
  function estimateOption(state, opt, depth) {
    const items = [];
    for (const it of opt.items) {
      if (it.sep) continue;
      const ref = mealRefs(it.text);
      if (ref && depth < 2 && state.diet) {
        const other = state.diet.meals.find((m) => norm(m.title).includes(ref) || ref.includes(norm(m.title)));
        if (other) { const r = estimatePlanMeal(state, other, null, depth + 1); if (r.total !== null) { items.push({ raw: it.text, food: "igual ao " + other.title.toLowerCase(), kcal: r.total, grams: null, note: r.avg ? "média das opções" : "" }); continue; } }
      }
      items.push(estimateItem(it.text, state.customFoods));
    }
    return sumItems(items);
  }
  // Calorias do plano para uma refeição (opção escolhida ou média das opções)
  function estimatePlanMeal(state, meal, optionLabel, depth) {
    depth = depth || 0;
    if (!meal || !meal.options.length) return { total: null, items: [], unknown: [], avg: false };
    const chosen = optionLabel ? meal.options.filter((o) => o.label === optionLabel) : meal.options;
    const list = chosen.length ? chosen : meal.options;
    const results = list.map((o) => estimateOption(state, o, depth));
    const total = results.reduce((a, r) => a + r.total, 0) / results.length;
    const best = results.reduce((a, r) => (r.recognized > a.recognized ? r : a), results[0]);
    return { total, items: results.length === 1 ? best.items : [], unknown: results.length === 1 ? best.unknown : [], avg: results.length > 1, options: results.length };
  }

  /* ---------- refeição e dia ---------- */
  // slot = { key, title, meal } vindo de Treinos.mealSlots; entry = registro do dia
  function mealKcal(state, slot, entry) {
    if (!entry) return { kcal: null };
    if (typeof entry.kcal === "number") return { kcal: entry.kcal, basis: "manual" };
    const custom = state.customFoods || [];
    if (entry.text && entry.text.trim()) {
      const r = estimateText(entry.text, custom);
      if (r.recognized) return { kcal: round5(r.total), basis: "texto", detail: r, incomplete: r.unknown.length };
      return { kcal: null, basis: "texto", detail: r, incomplete: r.unknown.length };
    }
    if (slot && slot.meal && (entry.status === "sim" || entry.status === "parcial")) {
      const r = estimatePlanMeal(state, slot.meal, entry.option);
      if (r.total !== null && r.total > 0) {
        const part = entry.status === "parcial";
        return { kcal: round5(part ? r.total * 0.5 : r.total), basis: part ? "plano-parcial" : "plano", detail: r, incomplete: r.unknown ? r.unknown.length : 0 };
      }
    }
    return { kcal: null };
  }

  function dayKcal(state, slots, log) {
    let total = 0, counted = 0, incomplete = false;
    const meals = [];
    for (const s of slots) {
      const r = mealKcal(state, s, log[s.key]);
      meals.push({ key: s.key, title: s.title, kcal: r.kcal, basis: r.basis });
      if (r.kcal !== null) { total += r.kcal; counted++; }
      if (r.incomplete) incomplete = true;
    }
    return { total, counted, incomplete, meals };
  }

  return { estimateText, estimateItem, estimatePlanMeal, mealKcal, dayKcal, findFood, norm, builtInCount: builtIn.length };
});
