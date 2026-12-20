/* Service worker: deixa o app abrir mesmo com sinal ruim (academia). Rede primeiro, com cache de reserva. */
const CACHE = "treinos-v17";
const CORE = ["./", "index.html", "style.css", "logic.js", "goals.js", "holidays.js", "metas.js", "stats.js", "agenda.js", "diet.js", "foods.js", "calories.js", "exercises.js", "app.js", "treino.js", "dieta.js", "boot.js",
  "manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png", "apple-touch-icon.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(CORE.map((u) => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const key = req.mode === "navigate" ? "index.html" : req; // ?hoje= e #hash não criam entradas novas
    try {
      const net = await Promise.race([fetch(req), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 4000))]);
      if (net && net.ok) cache.put(key, net.clone());
      return net;
    } catch (err) {
      const hit = (await cache.match(key, { ignoreSearch: true })) || (await cache.match("index.html"));
      if (hit) return hit;
      throw err;
    }
  })());
});
