const CACHE = "fenix-pwa-v38-20260307";
const ASSETS = [
  "/",
  "/index.html",
  "/styles.css",
  "/unit-codes.js",
  "/app.js",
  "/manifest.webmanifest",
  "/assets/icon-192.png",
  "/assets/icon-512.png"
];

// Limpar todos os caches antigos na instalação
async function clearAllOldCaches() {
  const allCacheNames = await caches.keys();
  const oldCaches = allCacheNames.filter(name =>
    name.startsWith("fenix-") &&
    name !== CACHE
  );
  return Promise.all(oldCaches.map(name => caches.delete(name)));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    clearAllOldCaches()
      .then(() => caches.open(CACHE))
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("message", (event) => {
  if (event?.data?.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
  if (event?.data?.type === "CLEAR_ALL_CACHE") {
    clearAllOldCaches().then(() => {
      event.ports[0].postMessage({ cleared: true });
    });
  }
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    clearAllOldCaches()
      .then(() => self.clients.claim())
      .then(() => {
        // Notificar todos os clientes que cache foi limpo
        self.clients.matchAll().then((clients) => {
          clients.forEach((client) => {
            client.postMessage({ type: "CACHE_UPDATED", version: CACHE });
          });
        });
      })
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);

  // NUNCA cachear chamadas de API (cross-origin para o backend Vercel)
  if (url.origin !== self.location.origin) return;

  const isCore =
    url.pathname === "/" ||
    url.pathname.endsWith("/index.html") ||
    url.pathname.endsWith("/unit-codes.js") ||
    url.pathname.endsWith("/app.js") ||
    url.pathname.endsWith("/styles.css") ||
    url.pathname.endsWith("/manifest.webmanifest");

  if (isCore || event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy));
          return res;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        return res;
      });
    })
  );
});


