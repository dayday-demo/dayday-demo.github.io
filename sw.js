/**
 * CheckCheck 離線層（Service Worker）。規則、為什麼、實測行為：docs/規劃/ServiceWorker_SW01_20261008.md（AP01-SW）
 *
 * 目標：連不上 CheckCheck（斷網、伺服器掛掉）時，App 打得開、看得到上次存的畫面，而且看得出那是舊的；
 *       連得上時一律照網路來，不拿存的東西頂替（頂替的舊 HTML 要的舊 JS 多半已隨新版下架，整頁會卡在「載入中」）。
 *
 * 每種請求怎麼處理（classify 的回傳）：
 *   page        整頁打開：一定等網路（不設逾時）；成功的 HTML 存一份（同一頁新的蓋舊的，最多 MAX_PAGES 頁）。
 *               抓失敗或瀏覽器說離線 → 上一次存的同一頁＋頁頂說明條（純 CSS，React 接手失敗也看得到）；
 *               打開「/」（App 啟動）沒存過 → 轉去最後看過的那頁；都沒有 → /offline 說明頁。
 *   launch      整頁打開「/」不帶參數：先端出等待頁 launch.html，它再換去 /?cc_boot=1（App 打開不黑畫面）。
 *   static      /_next/static/**：檔名帶 hash、內容永遠不變 → 有存就用、沒存才抓（最多 MAX_STATIC 個）。
 *   revalidate  沒帶 hash 的固定檔（launch.html、圖示、啟動圖）：有存先給，背景抓新的蓋掉，下次就是新版。
 *   image       圖片（/_next/image、LINE 圖、Supabase 公開／簽名檔）：有存就用；只存真的是圖、不超過 MAX_IMAGE_BYTES 的。
 *   thumb       Drive 縮圖：同 image，加上同時最多 THUMB_MAX_ACTIVE 張在路上。
 *   bypass      不接手（瀏覽器自己抓、什麼都不存）：API（/api/**、Supabase 讀資料）、RSC 換頁資料、非 GET、
 *               登入／auth／cron／webhook、manifest、第三方網域。
 *
 * 只存「200、沒被轉址、不是 opaque」的回應：4xx／5xx、被轉去登入頁的都不存。
 * 淘汰：超過上限從最前面刪；用到的檔一次醒著重存一次、排到最後，所以先刪的是最久沒用到的。
 * 快取名稱帶版本 CACHE_VERSION：改了這支的行為就加一號，新版啟用時把舊版本的整組刪掉。
 * 新版一裝好就接手（skipWaiting＋clients.claim），頁面右下角出現「有新版本 · 重新整理」（components/pwa/PwaRegister）。
 * 登出走到 /login → 頁面送 {type:'cc:clear-cache'} → 全部清掉（共用電腦不留上一個人的畫面）。
 * 這支自己出錯（快取壞掉、空間滿）一律改走網路：App 不能因為離線層壞掉打不開。
 * 測試：src/lib/pwa/sw.test.ts（把這支當文字讀進去、配假的 caches／fetch 跑）。
 */

const CACHE_VERSION = 'cc-v6';
const CACHE_PAGES = CACHE_VERSION + '-pages';
const CACHE_STATIC = CACHE_VERSION + '-static';
const CACHE_IMAGES = CACHE_VERSION + '-images';
/** App 殼：/offline 說明頁＋它要的 CSS/JS、等待頁。不淘汰；裝好時、登出時整份重存 */
const CACHE_SHELL = CACHE_VERSION + '-shell';
const ALL_CACHES = [CACHE_PAGES, CACHE_STATIC, CACHE_IMAGES, CACHE_SHELL];

const OFFLINE_URL = '/offline';
const LAUNCH_URL = '/launch.html';
const MAX_PAGES = 60;
/** 一版 build 約 160 個檔，留約三版的量 */
const MAX_STATIC = 500;
const MAX_IMAGES = 200;
/** 單張超過就不存：LINE 原圖、檔案動輒好幾 MB，存了只會吃掉手機空間（空間不夠時瀏覽器可能整個網站的資料一起清，連離線佇列） */
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
/** Drive 縮圖同時最多幾張在路上、一張最多佔位子多久（一頁十幾張照片框時，不讓縮圖把連線塞滿） */
const THUMB_MAX_ACTIVE = 4;
const THUMB_HOLD_MS = 12000;
/** 舊頁說明條 <style> 的 id；PwaRegister 換頁後用同一個 id 拿掉（src/lib/pwa/pwaState.ts 的 STALE_PAGE_MARK_ID） */
const STALE_MARK_ID = 'cc-stale-page';

/** 這些路徑永遠不接手（直接走網路） */
const BYPASS_PREFIXES = [
  '/api/auth', '/auth/', '/login', '/api/cron/', '/api/line-autofile', '/api/line-webhook',
  '/api/health', '/api/line-push', '/api/drive-upload-session', '/monitoring', '/demo',
];

const INLINE_OFFLINE_HTML =
  '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>CheckCheck 離線</title>' +
  '<body style="font-family:system-ui;padding:24px"><h1>目前連不上 CheckCheck</h1>' +
  '<p>請確認網路，或稍後再試。LINE 與 Google Drive 仍可正常使用。</p><p><a href="javascript:location.reload()">重試</a></p></body>';

/**
 * 判斷一個請求要用哪種做法（純函式；測試用 self.__cc.classify 呼叫）。
 * 回傳：'bypass' | 'launch' | 'page' | 'static' | 'revalidate' | 'image' | 'thumb'
 */
function classify(input) {
  const method = (input.method || 'GET').toUpperCase();
  if (method !== 'GET') return 'bypass';
  let url;
  try { url = new URL(input.url); } catch { return 'bypass'; }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return 'bypass';
  const path = url.pathname;

  if (url.origin === input.origin) {
    if (path === '/sw.js') return 'bypass';
    if (path === '/' && !url.search && input.mode === 'navigate') return 'launch';
    if (path === LAUNCH_URL) return 'revalidate';
    for (const p of BYPASS_PREFIXES) { if (path.startsWith(p)) return 'bypass'; }
    if (path.startsWith('/_next/static/')) return 'static';
    if (path.startsWith('/_next/image')) return 'image';
    if (path === '/api/drive-thumb') {
      // 小圖（帶 size）排隊＋存；原圖、下載不接手（整張原圖動輒幾 MB，瀏覽器自己的快取就夠）
      return url.searchParams.has('size') && url.searchParams.get('download') !== '1' ? 'thumb' : 'bypass';
    }
    if (path.startsWith('/api/line-image') || path.startsWith('/api/line-file-content')) return 'image';
    // API 一律不經過：回的是「這個人、這個案場、這一刻」的資料，用網址當鑰匙存起來，
    // 換人、換案場、伺服器有狀況時會端出別人的或舊的，頁面也分不出來
    if (path === '/api' || path.startsWith('/api/')) return 'bypass';
    // RSC 換頁資料不存：抓不到時 Next 自己改成整頁打開（整頁那條有存）；存了只會把 HTML 擠出頁面快取，還可能是上一版的
    if (url.searchParams.has('_rsc') || input.rsc) return 'bypass';
    if (/\.(?:png|jpg|jpeg|gif|webp|svg|ico|woff2?|ttf)$/i.test(path)) return 'revalidate';
    if (input.mode === 'navigate') return 'page';
    return 'bypass';
  }
  if (/\.supabase\.(?:co|in)$/.test(url.hostname)) {
    // 只收不用登入也拿得到的檔（公開、簽名網址）；讀資料（rest）、驗證、即時、要登入才拿得到的檔一律不碰
    if (path.startsWith('/storage/v1/object/public/') || path.startsWith('/storage/v1/object/sign/')) return 'image';
    return 'bypass';
  }
  return 'bypass';
}

// ---------------------------------------------------------------- lifecycle

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    await precacheShell();
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((n) => n.startsWith('cc-') && !ALL_CACHES.includes(n)).map((n) => caches.delete(n)));
    await self.clients.claim();
    const clients = await self.clients.matchAll({ type: 'window' });
    for (const c of clients) c.postMessage({ type: 'cc:sw-activated', version: CACHE_VERSION });
  })());
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'cc:clear-cache') {
    event.waitUntil((async () => {
      touched.clear();
      const names = await caches.keys();
      await Promise.all(names.filter((n) => n.startsWith('cc-')).map((n) => caches.delete(n)));
      await precacheShell();
    })());
  } else if (data.type === 'cc:skip-waiting') {
    self.skipWaiting();
  }
});

// ---------------------------------------------------------------- helpers

function abs(path) {
  return new URL(path, self.location.origin).href;
}

function fetchAbs(path, init) {
  return fetch(new Request(abs(path), init));
}

/** 只存「200、沒被轉址、不是 opaque」：4xx／5xx、轉去登入頁的、跨網域看不到內容的都不存 */
function cacheable(res) {
  return !!res && res.status === 200 && !res.redirected && res.type !== 'opaque' && res.type !== 'opaqueredirect';
}

function contentType(res) {
  return ((res.headers && res.headers.get('content-type')) || '').toLowerCase();
}

function isHtml(res) {
  return contentType(res).startsWith('text/html');
}

/** 圖片要存：成功、真的是圖、不超過 MAX_IMAGE_BYTES（沒寫大小的照收） */
function acceptImage(res) {
  if (!cacheable(res) || !contentType(res).startsWith('image/')) return false;
  return !(Number(res.headers.get('content-length')) > MAX_IMAGE_BYTES);
}

/** 存一份；存完超過上限就淘汰 */
async function save(cacheName, max, request, res) {
  const cache = await caches.open(cacheName);
  await cache.put(request, res);
  if (Number.isFinite(max)) await trim(cacheName, max);
}

/** 背景存（不讓頁面等存完） */
function saveLater(event, cacheName, max, request, res) {
  event.waitUntil(save(cacheName, max, request, res).catch(() => {}));
}

/** 超過上限就從最前面刪到剩 max 筆。最前面＝最久沒用到（用到的會重存一次排到最後，見 touch） */
async function trim(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i += 1) await cache.delete(keys[i]);
}

/** 這次醒著已經重存過（或剛存）的網址：同一個檔一次醒著只重存一次 */
const touched = new Set();

/** 有存、拿去用了：重存一次排到最後，淘汰時就先刪最久沒用到的，不會把每次都在用的舊檔刪掉 */
function touch(event, cache, request, hit) {
  if (touched.has(request.url)) return;
  touched.add(request.url);
  event.waitUntil(cache.put(request, hit.clone()).catch(() => {}));
}

/**
 * HTML 裡提到的同源靜態檔 .js／.css：<script>／<link> 的 /_next/static/…，
 * 加上 RSC 資料裡頁面接手時才載的那些（有的寫成不帶 /_next/ 的 static/chunks/…，補回前綴）。
 * 網址後面單一個參數（開發時的 ?v=、部署版本 ?dpl=）一起收：頁面要的就是帶參數的那個網址。
 */
function staticAssetsIn(html) {
  const out = new Set();
  const re = /(?:\/_next\/)?static\/(?:chunks|css|media)\/[\w\-./%~]+?\.(?:js|css)(?![\w.])(?:\?[\w=.%~-]*)?/g;
  let m;
  while ((m = re.exec(html))) out.add(abs(m[0].startsWith('/_next/') ? m[0] : '/_next/' + m[0]));
  return [...out];
}

/** 存 App 殼：等待頁、/offline 說明頁＋它要的 CSS/JS（離線時才排得出版面、按鈕按得動）。存不到就算了，下次再存 */
async function precacheShell() {
  try {
    const shell = await caches.open(CACHE_SHELL);
    try {
      const launch = await fetchAbs(LAUNCH_URL, { cache: 'reload' });
      // 被轉址（例如被導去登入頁）的不存：存到的一定要是等待頁本身
      if (cacheable(launch)) await shell.put(abs(LAUNCH_URL), launch);
    } catch { /* 下次再存；沒存到時打開「/」照一般頁面流程走 */ }
    const page = await fetchAbs(OFFLINE_URL, { credentials: 'same-origin', cache: 'reload' });
    if (!cacheable(page) || !isHtml(page)) return;
    const html = await page.clone().text();
    const saved = await Promise.all(staticAssetsIn(html).map(async (u) => {
      try {
        const res = await fetch(new Request(u));
        if (!cacheable(res)) return null;
        await shell.put(u, res);
        return u;
      } catch {
        return null; // 少一個檔＝離線時那個檔沒有，說明頁的字照樣出得來
      }
    }));
    await shell.put(abs(OFFLINE_URL), page);
    // 上一份說明頁的 CSS/JS 這份用不到了 → 刪掉（殼不淘汰，只靠這裡換新）
    const keep = new Set([abs(OFFLINE_URL), abs(LAUNCH_URL), ...saved.filter(Boolean)]);
    for (const k of await shell.keys()) { if (!keep.has(k.url)) await shell.delete(k); }
  } catch { /* 裝的時候離線＝這次存不到；離線退路會用內建的簡單說明 */ }
}

/** 台北時間「10/8 14:30」（台灣沒有夏令時間，固定 UTC+8；不用 Intl：各家 ICU 的空白字元不一樣） */
function taipeiLabel(ms) {
  const d = new Date(ms + 8 * 3600 * 1000);
  const p = (n) => String(n).padStart(2, '0');
  return (d.getUTCMonth() + 1) + '/' + d.getUTCDate() + ' ' + p(d.getUTCHours()) + ':' + p(d.getUTCMinutes());
}

/**
 * 給的是存起來的舊頁：在 </body> 前加一段 <style>，頁頂多一條「剛才連不上 CheckCheck，這是 X 存的畫面」。
 *   純 CSS（html::after）、不加任何元素：React 接手時不會對不起來，接手失敗也看得到。
 *   時間取伺服器當時回應的 Date 標頭＝上次連線看到這頁的時間。
 */
async function markStalePage(res) {
  try {
    const html = await res.clone().text();
    const savedAt = Date.parse(res.headers.get('date') || '');
    const known = Number.isFinite(savedAt);
    const text = '剛才連不上 CheckCheck，這是' + (known ? ' ' + taipeiLabel(savedAt) + ' ' : '上次') + '存的畫面';
    const style =
      '<style id="' + STALE_MARK_ID + '" data-saved-at="' + (known ? new Date(savedAt).toISOString() : '') + '">' +
      'html::after{content:"' + text + '";position:fixed;top:0;left:0;right:0;z-index:2147483647;' +
      'padding:calc(env(safe-area-inset-top, 0px) + 4px) 12px 4px;background:#B45309;color:#fff;' +
      'font:600 12px/1.5 -apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif;' +
      'text-align:center;pointer-events:none}</style>';
    const end = html.toLowerCase().lastIndexOf('</body>');
    const body = end >= 0 ? html.slice(0, end) + style + html.slice(end) : html + style;
    const headers = new Headers(res.headers);
    headers.delete('content-length');
    headers.delete('content-encoding');
    headers.set('x-cc-offline-cache', '1');
    return new Response(body, { status: res.status, statusText: res.statusText, headers });
  } catch {
    return res;
  }
}

/** 最後看過的那頁＝頁面快取最後放進去的那筆（每次連線打開都重存、排到最後）。「/」本身、說明頁不算（會繞回來） */
async function lastPage(cache) {
  const keys = await cache.keys();
  for (let i = keys.length - 1; i >= 0; i -= 1) {
    const u = new URL(keys[i].url);
    if (u.origin !== self.location.origin || u.pathname === '/' || u.pathname === OFFLINE_URL) continue;
    return u.href;
  }
  return null;
}

// ---------------------------------------------------------------- 各種請求

/** 整頁打開：連得上就一定等網路，成功的 HTML 存一份；連不上才用存的（並標明是舊的） */
async function handlePage(event) {
  const request = event.request;
  const cache = await caches.open(CACHE_PAGES);
  // 瀏覽器說離線就不用等網路（說連線則不一定真的連得上，所以下面抓失敗那條也要有）
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const hit = await cache.match(request, { ignoreVary: true });
    if (hit) return markStalePage(hit);
  }
  let res;
  try {
    // 不設逾時：慢就等。拿上一版存的 HTML 頂替，它要的 JS 多半已隨新版下架，整頁會卡在「載入中」
    res = await fetch(request);
  } catch {
    return pageFallback(request, cache);
  }
  if (cacheable(res) && isHtml(res)) saveLater(event, CACHE_PAGES, MAX_PAGES, request, res.clone());
  return res;
}

/** 連不上時：同一頁存的 → 打開 App（「/」）就轉去最後看過的那頁 → /offline 說明頁 → 內建的簡單說明 */
async function pageFallback(request, cache) {
  const hit = await cache.match(request, { ignoreVary: true });
  if (hit) return markStalePage(hit);
  if (new URL(request.url).pathname === '/') {
    // 「/?cc_boot=1」線上會被伺服器轉去落點、不會被存，所以離線打開 App 要自己帶過去
    const last = await lastPage(cache);
    if (last) return Response.redirect(last, 302);
  }
  const offline = await (await caches.open(CACHE_SHELL)).match(abs(OFFLINE_URL));
  if (offline) return offline;
  return inlineOffline();
}

function inlineOffline() {
  return new Response(INLINE_OFFLINE_HTML, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

function offline503() {
  return new Response('', { status: 503, statusText: 'offline' });
}

/** 整頁打開「/」：先端出等待頁（有存就給、背景換新）；連等待頁都拿不到 → 照一般頁面流程走（不會更糟） */
async function handleLaunch(event) {
  try {
    const shell = await caches.open(CACHE_SHELL);
    const hit = await shell.match(abs(LAUNCH_URL));
    if (hit) {
      event.waitUntil(fetchAbs(LAUNCH_URL, { cache: 'reload' })
        .then((res) => (cacheable(res) ? save(CACHE_SHELL, Infinity, abs(LAUNCH_URL), res) : null))
        .catch(() => {}));
      return hit;
    }
    const res = await fetchAbs(LAUNCH_URL, { cache: 'reload' });
    if (cacheable(res)) {
      saveLater(event, CACHE_SHELL, Infinity, abs(LAUNCH_URL), res.clone());
      return res;
    }
  } catch { /* 走下面一般頁面流程 */ }
  return handlePage(event);
}

/** 有存就用（排到最後）；沒存才抓，抓到合格的存起來 */
async function cacheFirst(event, cacheName, max, accept) {
  const request = event.request;
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request, { ignoreVary: true });
  if (hit) {
    touch(event, cache, request, hit);
    return hit;
  }
  if (cacheName === CACHE_STATIC) {
    // 離線說明頁要的 CSS/JS 存在 App 殼裡（不淘汰）：靜態快取淘汰掉了也還拿得到
    const kept = await (await caches.open(CACHE_SHELL)).match(request, { ignoreVary: true });
    if (kept) return kept;
  }
  const res = await fetch(request);
  if (accept(res)) {
    touched.add(request.url);
    saveLater(event, cacheName, max, request, res.clone());
  }
  return res;
}

/** 沒帶 hash 的固定檔：有存先給（快），背景抓新的蓋掉（下次就是新版）；沒存才等網路 */
async function staleWhileRevalidate(event, cacheName, max) {
  const request = event.request;
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request, { ignoreVary: true });
  if (hit) {
    event.waitUntil(fetch(request)
      .then((res) => (cacheable(res) ? save(cacheName, max, request, res) : null))
      .catch(() => {}));
    return hit;
  }
  const res = await fetch(request);
  if (cacheable(res)) saveLater(event, cacheName, max, request, res.clone());
  return res;
}

// ---------------------------------------------------------------- Drive 縮圖排隊

let thumbActive = 0;
const thumbWaiting = [];

function pumpThumbs() {
  while (thumbActive < THUMB_MAX_ACTIVE && thumbWaiting.length > 0) {
    thumbWaiting.shift().grant();
  }
}

/** 排一個位子；輪到時 resolve(release)。頁面已經不要了（signal abort）→ 從隊伍拿掉、reject */
function acquireThumbSlot(signal) {
  return new Promise((resolve, reject) => {
    const aborted = () => {
      const e = new Error('aborted');
      e.name = 'AbortError';
      return e;
    };
    if (signal && signal.aborted) { reject(aborted()); return; }
    let done = false;
    let timer = null;
    const release = () => {
      if (done) return;
      done = true;
      if (timer) clearTimeout(timer);
      thumbActive -= 1;
      pumpThumbs();
    };
    const onAbort = () => {
      const i = thumbWaiting.indexOf(entry);
      if (i >= 0) {
        thumbWaiting.splice(i, 1);
        reject(aborted());
      }
    };
    const entry = {
      grant: () => {
        if (signal) signal.removeEventListener('abort', onAbort);
        thumbActive += 1;
        timer = setTimeout(release, THUMB_HOLD_MS);
        resolve(release);
      },
    };
    if (signal) signal.addEventListener('abort', onAbort);
    thumbWaiting.push(entry);
    pumpThumbs();
  });
}

async function handleThumb(event) {
  const request = event.request;
  const cache = await caches.open(CACHE_IMAGES);
  const hit = await cache.match(request, { ignoreVary: true });
  if (hit) {
    touch(event, cache, request, hit);
    return hit;
  }
  const release = await acquireThumbSlot(request.signal);
  try {
    const res = await fetch(request);
    if (acceptImage(res)) {
      touched.add(request.url);
      saveLater(event, CACHE_IMAGES, MAX_IMAGES, request, res.clone());
    }
    return res;
  } finally {
    release();
  }
}

// ---------------------------------------------------------------- fetch

/** 離線層自己出錯（快取壞掉、空間滿）時改走網路；網路也不行才給 fallback() */
function respond(event, work, fallback) {
  event.respondWith(work.catch(() => fetch(event.request)).catch(fallback));
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const kind = classify({
    url: req.url, method: req.method, mode: req.mode, origin: self.location.origin,
    rsc: req.headers.get('RSC') === '1',
  });
  if (kind === 'bypass') return;
  if (kind === 'launch') { respond(event, handleLaunch(event), inlineOffline); return; }
  if (kind === 'page') { respond(event, handlePage(event), inlineOffline); return; }
  if (kind === 'static') { respond(event, cacheFirst(event, CACHE_STATIC, MAX_STATIC, cacheable), offline503); return; }
  if (kind === 'image') { respond(event, cacheFirst(event, CACHE_IMAGES, MAX_IMAGES, acceptImage), offline503); return; }
  if (kind === 'revalidate') {
    // 等待頁屬於 App 殼（不淘汰）；其他沒 hash 的檔跟靜態檔一起算上限
    const shellFile = new URL(req.url).pathname === LAUNCH_URL;
    respond(event, staleWhileRevalidate(event, shellFile ? CACHE_SHELL : CACHE_STATIC, shellFile ? Infinity : MAX_STATIC), offline503);
    return;
  }
  if (kind === 'thumb') {
    event.respondWith(handleThumb(event).catch((err) => {
      // 頁面已經不要了：照樣失敗（沒有人在等）；其他錯（斷線）給空的 503、畫面走破圖那條
      if (err && err.name === 'AbortError') throw err;
      return offline503();
    }));
  }
});

self.__cc = {
  classify, CACHE_VERSION, ALL_CACHES, CACHE_PAGES, CACHE_STATIC, CACHE_IMAGES, CACHE_SHELL, OFFLINE_URL, LAUNCH_URL,
  MAX_PAGES, MAX_STATIC, MAX_IMAGES, MAX_IMAGE_BYTES, THUMB_MAX_ACTIVE, THUMB_HOLD_MS, STALE_MARK_ID,
};

/* ============================================================
 * 推播通知
 *   伺服器送來 {title, body, url, tag} → 跳系統通知；點通知 → 回到已開著的 CheckCheck 視窗並切到那一頁，
 *   沒有開著的就開一個新的。電腦瀏覽器、裝到桌面的 App、Android、iPhone（加入主畫面後）都走這裡。
 * ============================================================ */
self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data ? event.data.text() : '' }; }
  const title = data.title || 'CheckCheck';
  event.waitUntil(self.registration.showNotification(title, {
    body: data.body || '',
    tag: data.tag || undefined,
    renotify: !!data.tag,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    data: { url: data.url || '/case' },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || '/case', self.location.origin).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if (new URL(w.url).origin === self.location.origin) {
        try { await w.focus(); } catch {}
        try { if ('navigate' in w) await w.navigate(target); } catch {}
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});
