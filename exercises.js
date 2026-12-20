/* Biblioteca de exercícios (musculação) por grupo muscular. Dá para criar exercícios próprios no app. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Exercises = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const slug = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

  const BY_GROUP = {
    Peito: ["Supino reto (barra)", "Supino inclinado (barra)", "Supino declinado (barra)", "Supino reto (halteres)", "Supino inclinado (halteres)",
      "Supino reto (máquina)", "Crucifixo (halteres)", "Crucifixo (máquina)", "Crossover (polia)", "Flexão de braço"],
    Costas: ["Puxada frontal (polia)", "Puxada pegada neutra", "Barra fixa", "Remada curvada (barra)", "Remada baixa (polia)", "Remada unilateral (halter)",
      "Remada cavalinho", "Remada (máquina)", "Pulldown (corda)", "Levantamento terra"],
    Ombro: ["Desenvolvimento (halteres)", "Desenvolvimento (barra)", "Desenvolvimento (máquina)", "Elevação lateral (halteres)", "Elevação lateral (polia)",
      "Elevação frontal (halteres)", "Crucifixo inverso (máquina)", "Face pull (polia)", "Encolhimento (halteres)"],
    "Bíceps": ["Rosca direta (barra)", "Rosca alternada (halteres)", "Rosca martelo (halteres)", "Rosca Scott", "Rosca concentrada", "Rosca na polia", "Rosca inclinada (halteres)"],
    "Tríceps": ["Tríceps pulley (corda)", "Tríceps pulley (barra)", "Tríceps testa (barra)", "Tríceps francês (halter)", "Tríceps coice (halter)",
      "Mergulho (paralelas)", "Mergulho (banco)", "Supino fechado (barra)"],
    Perna: ["Agachamento livre", "Leg press 45°", "Hack squat", "Cadeira extensora", "Mesa flexora", "Cadeira flexora", "Stiff (barra)", "Afundo / passada",
      "Agachamento búlgaro", "Cadeira adutora", "Cadeira abdutora", "Elevação pélvica", "Panturrilha em pé", "Panturrilha sentado"],
    Core: ["Abdominal (máquina)", "Abdominal infra (paralelas)", "Abdominal na polia", "Prancha"],
  };

  const LIBRARY = [];
  for (const group of Object.keys(BY_GROUP)) for (const name of BY_GROUP[group]) LIBRARY.push({ id: "ex-" + slug(name), name, group });

  return { LIBRARY, GROUPS: [...Object.keys(BY_GROUP), "Outro"] };
});
