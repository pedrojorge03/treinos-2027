/* Feriados do Brasil (nacionais e móveis) e, opcionalmente, do Distrito Federal. Contas puras, para qualquer ano. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Holidays = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const pad = (n) => String(n).padStart(2, "0");
  const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
  const fromDate = (x) => iso(x.getFullYear(), x.getMonth() + 1, x.getDate());

  // Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher)
  function easter(y) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(y, month - 1, day);
  }
  const plus = (dt, n) => fromDate(new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + n));

  // kind: "feriado" (feriado de fato), "facultativo" (ponto facultativo), "data" (data comemorativa)
  const cache = {};
  function year(y, df) {
    const key = y + (df ? "d" : "n");
    if (cache[key]) return cache[key];
    const list = {};
    const add = (date, name, kind) => {
      if (list[date]) { list[date].name += " · " + name; if (kind === "feriado") list[date].kind = "feriado"; }
      else list[date] = { name, kind };
    };
    const E = easter(y);
    add(iso(y, 1, 1), "Ano Novo", "feriado");
    add(plus(E, -48), "Carnaval", "facultativo");
    add(plus(E, -47), "Carnaval", "facultativo");
    add(plus(E, -46), "Quarta-feira de Cinzas", "facultativo");
    add(plus(E, -2), "Sexta-feira Santa", "feriado");
    add(plus(E, 0), "Páscoa", "data");
    add(iso(y, 4, 21), "Tiradentes", "feriado");
    if (df) add(iso(y, 4, 21), "Aniversário de Brasília", "feriado");
    add(iso(y, 5, 1), "Dia do Trabalho", "feriado");
    add(plus(E, 60), "Corpus Christi", "facultativo");
    add(iso(y, 9, 7), "Independência do Brasil", "feriado");
    add(iso(y, 10, 12), "Nossa Senhora Aparecida", "feriado");
    add(iso(y, 11, 2), "Finados", "feriado");
    add(iso(y, 11, 15), "Proclamação da República", "feriado");
    if (y >= 2024) add(iso(y, 11, 20), "Consciência Negra", "feriado");
    if (df) add(iso(y, 11, 30), "Dia do Evangélico", "feriado");
    add(iso(y, 12, 25), "Natal", "feriado");
    return (cache[key] = list);
  }

  // opts.df: inclui os feriados do Distrito Federal
  function on(date, opts) {
    if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    return year(Number(date.slice(0, 4)), !!(opts && opts.df))[date] || null;
  }
  const KIND_NAME = { feriado: "Feriado", facultativo: "Ponto facultativo", data: "Data comemorativa" };
  // Nome para mostrar: feriado de verdade só o nome; os outros levam o tipo entre parênteses
  const display = (h) => (h.kind === "feriado" ? h.name : `${h.name} (${KIND_NAME[h.kind].toLowerCase()})`);

  return { on, year, easter, KIND_NAME, display };
});
