/**
 * عند تحديث أي أصل محلي:
 * 1. ارفع ?v=N في index.html (إن وُجد على الروابط)
 * 2. ارفع CACHE_NAME في هذا الملف
 * 3. ارفع CDN_CACHE عند تحديث أو إضافة مكتبات CDN
 */
const CACHE_NAME = "cloud-assistant-pwa-v1";
const CDN_CACHE = "cloud-assistant-cdn-v1";
const CDN_HOSTS = ["cdn.jsdelivr.net", "cdnjs.cloudflare.com"];

const STATIC_ASSETS = [
  "./",
  "./index.html",
  "./style.css?v=1",
  "./app.js?v=1",
  "./manifest.json?v=1",
  "./icon-192.png",
  "./icon-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.allSettled(STATIC_ASSETS.map((assetUrl) => cache.add(assetUrl)));
      await self.skipWaiting();
    })
  );
});

self.addEventListener("activate", (event) => {
  const keepCaches = new Set([CACHE_NAME, CDN_CACHE]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !keepCaches.has(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function fetchWithTimeout(request, timeoutMs = 2500) {
  return Promise.race([
    fetch(request),
    new Promise((_, reject) => {
      setTimeout(() => reject(new Error("Request timeout")), timeoutMs);
    })
  ]);
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // أصول CDN المعتمدة: cache-first مع تخزين تلقائي
  if (url.origin !== self.location.origin) {
    if (CDN_HOSTS.includes(url.hostname)) {
      event.respondWith(
        caches.open(CDN_CACHE).then(async (cache) => {
          const cached = await cache.match(req);
          if (cached) return cached;
          try {
            const res = await fetch(req);
            if (res && res.ok) {
              cache.put(req, res.clone());
            }
            return res;
          } catch {
            return new Response("", { status: 504, statusText: "CDN Offline" });
          }
        })
      );
    }
    return;
  }

  // network-first مع مهلة قصيرة لملف config.json لتجنب تعليق أول تحميل
  if (url.pathname.endsWith("/config.json") || url.pathname === "config.json") {
    event.respondWith(
      (async () => {
        try {
          const res = await fetchWithTimeout(req, 2500);
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          }
          return res;
        } catch {
          const cached = await caches.match(req);
          if (cached) return cached;
          return new Response(JSON.stringify({ apiUrl: "" }), {
            status: 200,
            headers: { "Content-Type": "application/json; charset=utf-8" }
          });
        }
      })()
    );
    return;
  }

  // cache-first للأصول الثابتة مع fallback واضح عند انقطاع الشبكة
  event.respondWith(
    (async () => {
      const cached = await caches.match(req);
      if (cached) return cached;

      try {
        const res = await fetch(req);
        if (res && res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
        }
        return res;
      } catch {
        if (req.mode === "navigate") {
          const fallbackPage = await caches.match("./index.html");
          if (fallbackPage) return fallbackPage;
        }
        return new Response("Offline", {
          status: 503,
          statusText: "Service Unavailable"
        });
      }
    })()
  );
});
