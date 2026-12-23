/* =========================================================
 * service-worker.js — PWA 離線快取（方案一）
 * ---------------------------------------------------------
 * 策略：
 *   1. 同源 HTML（navigate）：network-first，離線回退緩存
 *   2. 同源靜態資源（CSS/JS/圖示）：stale-while-revalidate
 *   3. 跨域 CDN（Chart.js 等）：cache-first，單獨緩存
 *   4. 只處理 GET；非 http(s) 請求直接放行
 *   5. activate 時清理舊版本緩存
 *
 * 重要：
 *   - 本檔必須放在網站根目錄，scope 才是整個站
 *   - 只能在 http://localhost 或 https:// 下運作
 *   - file:// 直接開 HTML 不會啟用 Service Worker
 *   - IndexedDB 資料不受 SW 影響，SW 只快取靜態檔案
 *   - 每次發佈新版本，請改 VERSION
 * ========================================================= */

'use strict';

/* ---------- 版本與快取名稱 ---------- */
const VERSION = 'v8';  // v8：交易頁 5 星產品評價、物價／比較頁評分顯示、CSV 加 rating 欄
const APP_CACHE = `app-shell-${VERSION}`;
const CDN_CACHE = `cdn-${VERSION}`;
const OFFLINE_FALLBACK = './index.html';

/* ---------- 預先快取清單（同源） ----------
 * 注意：
 *   - 目前各 HTML 是自包含（內聯 CSS/JS），所以主要列 HTML。
 *   - 若你已把 CSS/JS 拆到 assets/ 與 src/，請把那些檔案也加進來。
 *   - 清單中不存在的檔案不會讓安裝失敗（逐個 add 並容錯）。
 */
const PRECACHE_URLS = [
  './',
  './index.html',
  './transactions.html',
  './prices.html',
  './compare.html',
  './settings.html',
  './manifest.webmanifest',
  './assets/css/base.css',
  './assets/css/layout.css',
  './assets/css/components.css',
  './assets/css/charts.css',
  './assets/js/theme.js',
  './assets/icons/icon.svg',
];

/* ---------- 安裝 ---------- */
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(APP_CACHE);

    // 逐個加入，失敗不阻塞（檔案可能尚未建立）
    await Promise.all(PRECACHE_URLS.map(async (url) => {
      try {
        const req = new Request(url, { cache: 'reload' });
        const res = await fetch(req);
        if (res && res.ok) {
          await cache.put(url, res);
        }
      } catch (err) {
        // 忽略單一檔案失敗
        console.warn('[SW] precache 失敗:', url, err);
      }
    }));

    // 不在 install 階段搶先接管：等頁面按「重新載入」時再 skipWaiting，
    // 這樣才來得及跳「有新版本」提示，不會靜默換版。
  })());
});

/* ---------- 訊息：頁面要求立即套用新版本 ---------- */
self.addEventListener('message', (event) => {
  const data = event.data;
  const type = typeof data === 'string' ? data : (data && data.type);
  if (type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

/* ---------- 啟用 ---------- */
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // 清理非當前版本的緩存
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((key) => !key.endsWith(VERSION))
        .map((key) => caches.delete(key))
    );

    // 立即控制所有頁面
    await self.clients.claim();
  })());
});

/* ---------- 攔截請求 ---------- */
self.addEventListener('fetch', (event) => {
  const { request } = event;

  // 只處理 GET
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // 只處理 http / https
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // 跨域資源（CDN）：cache-first
  if (url.origin !== self.location.origin) {
    event.respondWith(cacheFirst(request, CDN_CACHE));
    return;
  }

  // 同源 HTML 導航：network-first
  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, APP_CACHE, OFFLINE_FALLBACK));
    return;
  }

  // 同源靜態資源：stale-while-revalidate
  event.respondWith(staleWhileRevalidate(event, APP_CACHE));
});

/* ---------- 策略實作 ---------- */

/**
 * cache-first：先讀緩存，沒有才上網
 * 適合版本固定的 CDN 資源
 */
async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (isCacheable(response)) {
      cache.put(request, response.clone()).catch(() => {});
    }
    return response;
  } catch (err) {
    return offlineResponse();
  }
}

/**
 * network-first：先上網，失敗才讀緩存
 * 適合 HTML 導航，確保拿到最新頁面
 */
async function networkFirst(request, cacheName, fallbackUrl) {
  const cache = await caches.open(cacheName);

  try {
    const response = await fetch(request);
    if (isCacheable(response)) {
      cache.put(request, response.clone()).catch(() => {});
    }
    return response;
  } catch (err) {
    const cached = await cache.match(request);
    if (cached) return cached;

    if (fallbackUrl) {
      const fallback = await cache.match(fallbackUrl);
      if (fallback) return fallback;
    }
    return offlineResponse();
  }
}

/**
 * stale-while-revalidate：立即回緩存，同時背景更新
 * 適合 CSS/JS/圖示
 */
function staleWhileRevalidate(event, cacheName) {
  const { request } = event;

  return caches.open(cacheName).then(async (cache) => {
    const cached = await cache.match(request);

    const networkPromise = fetch(request)
      .then((response) => {
        if (isCacheable(response)) {
          cache.put(request, response.clone()).catch(() => {});
        }
        return response;
      })
      .catch(() => cached || offlineResponse());

    // 有緩存就立即回，背景繼續更新
    if (cached) {
      event.waitUntil(networkPromise.catch(() => {}));
      return cached;
    }

    return networkPromise;
  });
}

/* ---------- 輔助 ---------- */

function isCacheable(response) {
  if (!response) return false;
  // 同源正常響應：status 200
  // 跨域 opaque 響應：status 0, type 'opaque'
  if (response.status === 200) return true;
  if (response.type === 'opaque' && response.status === 0) return true;
  return false;
}

function offlineResponse() {
  return new Response('離線中，且此資源尚未快取。', {
    status: 503,
    statusText: 'Offline',
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}

/* ---------- 訊息通道（可選） ---------- */
self.addEventListener('message', (event) => {
  const data = event.data || {};

  // 頁面可呼叫：sw.postMessage({ type: 'SKIP_WAITING' })
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  // 頁面可呼叫：sw.postMessage({ type: 'CLEAR_CACHE' })
  if (data.type === 'CLEAR_CACHE') {
    event.waitUntil((async () => {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
      if (event.ports && event.ports[0]) {
        event.ports[0].postMessage({ ok: true });
      }
    })());
  }
});
