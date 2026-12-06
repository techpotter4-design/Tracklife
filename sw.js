const CACHE_NAME = "tracklife-shell-v1";
const APP_SHELL = [
  "./",
  "./index.html",
  "./index.css",
  "./index.js",
  "./lifetrack-icon.png",
  "./auth.html",
  "./auth.css",
  "./auth.js",
  "./supabase.js",
  "./auth-guard.js",
  "./dashboard.html",
  "./dashboard.css",
  "./dashboard.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(APP_SHELL);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith("tracklife-shell-") && name !== CACHE_NAME)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // Never cache Supabase requests, authentication calls, or other external services.
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  // HTML/navigation stays network-first so users receive current pages and auth redirects.
  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response && response.ok) {
          const cache = await caches.open(CACHE_NAME);
          cache.put(request, response.clone());
        }
        return response;
      } catch {
        return (await caches.match(request)) ||
          (await caches.match("./index.html")) ||
          new Response("You are offline. Please reconnect and try again.", {
            status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" }
          });
      }
    })());
    return;
  }

  // Static same-origin files use cache-first, then update the cache from the network.
  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response && response.ok) {
        const cache = await caches.open(CACHE_NAME);
        cache.put(request, response.clone());
      }
      return response;
    } catch {
      return new Response("", { status: 504, statusText: "Offline" });
    }
  })());
});
