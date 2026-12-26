/* Service worker del taccuino: lo fa funzionare anche senza rete.
   - La pagina (e manifest, icone) si chiede prima alla rete, così arrivano gli
     aggiornamenti; senza rete si usa l'ultima copia salvata.
   - I file cifrati (.bin) e i font si prendono dalla copia salvata, se c'è: immagini e
     suoni hanno nel nome l'impronta del contenuto, i dati la versione nell'indirizzo,
     quindi una copia salvata non è mai vecchia.
   File pubblico: niente contenuti, solo meccanica. Generato da strumenti/pubblica_taccuino.py. */
"use strict";
const GUSCIO = "taccuino-guscio", MEDIA = "taccuino-media";
// La pagina, il manifest, le icone e i font: si salvano subito, così basta la prima visita
const FILE_GUSCIO = ["./", "manifest.json", "icona-192.png", "icona-512.png", "apple-touch-icon.png", "favicon.png", "font/eb-garamond-italic-latin-ext.woff2", "font/eb-garamond-italic-latin.woff2", "font/eb-garamond-normal-latin-ext.woff2", "font/eb-garamond-normal-latin.woff2", "font/geist-mono-normal-latin-ext.woff2", "font/geist-mono-normal-latin.woff2", "font/geist-normal-latin-ext.woff2", "font/geist-normal-latin.woff2", "font/im-fell-english-sc-normal-latin.woff2", "font/unifrakturmaguntia-normal-latin.woff2"];

self.addEventListener("install", ev => {
  self.skipWaiting();
  const font = FILE_GUSCIO.filter(f => f.startsWith("font/")), resto = FILE_GUSCIO.filter(f => !f.startsWith("font/"));
  ev.waitUntil(Promise.all([
    caches.open(GUSCIO).then(c => c.addAll(resto)),
    caches.open(MEDIA).then(c => c.addAll(font)),
  ]).catch(() => { /* senza rete o con un file mancante: si salveranno strada facendo */ }));
});
self.addEventListener("activate", ev => ev.waitUntil(self.clients.claim()));

self.addEventListener("fetch", ev => {
  const req = ev.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith(".bin") || url.pathname.includes("/font/")) ev.respondWith(dallaCopia(req, url));
  else ev.respondWith(dallaRete(req));
});

async function dallaCopia(req, url) {
  const cache = await caches.open(MEDIA);
  const salvata = await cache.match(req);
  if (salvata) return salvata;
  const r = await fetch(req);
  if (r.ok) {
    await cache.put(req, r.clone());
    // Dei dati basta l'ultima versione
    if (url.pathname.endsWith("/dati.bin")) {
      for (const k of await cache.keys()) {
        if (k.url !== req.url && new URL(k.url).pathname === url.pathname) cache.delete(k);
      }
    }
  }
  return r;
}

async function dallaRete(req) {
  const cache = await caches.open(GUSCIO);
  try {
    // no-cache: il browser chiede sempre a GitHub se la pagina è cambiata, invece di usare
    // per dieci minuti la copia che ha in memoria (così un aggiornamento arriva subito)
    const r = await fetch(req, { cache: "no-cache" });
    if (r.ok && !r.redirected) {
      cache.put(req, r.clone());
      if (req.mode === "navigate") cache.put(new URL("./", self.registration.scope).href, r.clone());
    }
    return r;
  } catch (e) {
    const salvata = await cache.match(req, { ignoreSearch: true })
      || (req.mode === "navigate" && await cache.match(new URL("./", self.registration.scope).href));
    if (salvata) return salvata;
    throw e;
  }
}
