const VERSION = "v3";
const SHELL_CACHE = `lifetrack-shell-${VERSION}`;
const RUNTIME_CACHE = `lifetrack-runtime-${VERSION}`;

const APP_SHELL = [
  "/",
  "/index.html",
  "/index.css",
  "/index.js",
  "/auth.html",
  "/auth.css",
  "/auth.js",
  "/auth-guard.js",
  "/supabase.js",
  "/dashboard.html",
  "/dashboard.css",
  "/dashboard.js",
  "/manifest.json",
  "/icon-192.png",
  "/icon-512.png"
];

// Install: pre-cache shell. One missing file never breaks installation.
self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    await Promise.all(
      APP_SHELL.map((url) =>
        cache.add(new Request(url, { cache: "reload" })).catch((err) =>
          console.warn("[SW] skipped:", url, err)
        )
      )
    );
    await self.skipWaiting();
  })());
});

// Activate: remove old caches, take control of open pages.
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((k) => k.startsWith("lifetrack-") && k !== SHELL_CACHE && k !== RUNTIME_CACHE)
        .map((k) => caches.delete(k))
    );
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // Never touch Supabase, APIs, other origins, or non-GET requests.
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  // Never cache the service worker itself.
  if (url.pathname === "/sw.js") return;

  // Pages: network-first, fall back to cache when offline.
  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response && response.ok) {
          const cache = await caches.open(RUNTIME_CACHE);
          cache.put(request, response.clone());
        }
        return response;
      } catch {
        return (
          (await caches.match(request)) ||
          (await caches.match("/index.html")) ||
          new Response("You are offline. Please reconnect and try again.", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" }
          })
        );
      }
    })());
    return;
  }

  // Static files: serve cached copy fast, refresh it in the background.
  event.respondWith((async () => {
    const cached = await caches.match(request);
    const network = fetch(request)
      .then(async (response) => {
        if (response && response.ok) {
          const cache = await caches.open(RUNTIME_CACHE);
          cache.put(request, response.clone());
        }
        return response;
      })
      .catch(() => null);

    if (cached) {
      event.waitUntil(network);
      return cached;
    }
    return (await network) || new Response("", { status: 504, statusText: "Offline" });
  })());
});
