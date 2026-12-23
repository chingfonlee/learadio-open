// 只快取 App 外殼；串流（跨網域）一律不攔截，避免干擾播放。
// 外殼檔在安裝時整組預快取（略過瀏覽器 HTTP 快取，確保是新檔），之後快取優先，版本號遞增才會換整組。
const CACHE = 'learadio-shell-v206';
const SHELL = ['./', 'index.html', 'styles.css', 'i18n.js', 'app.js', 'tour.js', 'ai-import-data.js', 'ai-import-parse.js', 'manifest.webmanifest',
  'fonts/nunito-800-learadio.woff2', 'fonts/nunito-400-latin.woff2', 'fonts/nunito-700-latin.woff2', 'fonts/nunito-latin-ext.woff2', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];

// 伺服器會把 /index.html 轉址到 /；Safari 不接受 service worker 回傳帶轉址標記的導覽回應，所以存入與回傳前都先複製成乾淨的回應。
const clean = async r => r.redirected ? new Response(await r.blob(), { status: r.status, statusText: r.statusText, headers: r.headers }) : r;
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(async u => {
    const r = await fetch(new Request(u, { cache: 'reload' }));
    if (!r.ok) throw new Error('precache ' + u + ' ' + r.status);
    await c.put(u, await clean(r));
  }))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, u = new URL(req.url);
  if (req.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname.startsWith('/api/')) return;   // API：不攔截、不快取
  if (req.headers.has('range')) return;                                              // Range 請求交給瀏覽器
  e.respondWith((async () => {
    const hit = await caches.match(req, { ignoreSearch: true });
    if (hit) return clean(hit);
    try {
      const r = await clean(await fetch(req));
      if (r.ok && r.status === 200) {
        const copy = r.clone();
        e.waitUntil(caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}));
      }
      return r;
    } catch (err) {
      if (req.mode === 'navigate') { const idx = await caches.match('index.html'); if (idx) return clean(idx); }
      throw err;
    }
  })());
});
