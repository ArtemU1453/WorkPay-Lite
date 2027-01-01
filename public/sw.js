const CACHE_NAME = "workpay-lite-shell-v3";
const BASE_URL = self.registration.scope;
const APP_SHELL = [
  BASE_URL,
  new URL("index.html", BASE_URL).href,
  new URL("manifest.webmanifest", BASE_URL).href,
  new URL("icons/workpay-lite.svg", BASE_URL).href,
  new URL("icons/workpay-lite-180.png", BASE_URL).href,
  new URL("icons/workpay-lite-192.png", BASE_URL).href,
  new URL("icons/workpay-lite-512.png", BASE_URL).href,
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith("workpay-lite-") && key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request, { cache: "no-store" })
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => (await caches.match(request)) || (await caches.match(new URL("index.html", BASE_URL).href)))
    );
    return;
  }

  event.respondWith(
    fetch(request, { cache: "no-store" }).then((response) => {
      if (response.ok) {
        const copy = response.clone();
        void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
      }
      return response;
    }).catch(async () => (await caches.match(request)) || Response.error())
  );
});