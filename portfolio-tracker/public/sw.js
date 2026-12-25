// Service Worker: 快取靜態資源以支援離線使用。
// 業務資料仍存於 IndexedDB，SW 不快取業務資料。
const CACHE_NAME = "portfolio-tracker-v19";
const ASSETS = [
  "/",
  "/index.html",
  "/src/main.js",
  "/src/styles/base/base.css",
  "/src/styles/layout/layout.css",
  "/src/styles/components/components.css"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// 網路優先：有新版先取網路，失敗再回退快取，避免發布後一直讀到舊快取。
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE_NAME).then((c) => c.put(event.request, copy));
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
