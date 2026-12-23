// service worker 轉址：node tools/tests/behavior/sw-redirect.test.mjs
// 伺服器把 /index.html 以 307 轉到 /（與線上相同）；Safari 主畫面 App 從 start_url 開啟時，SW 不可回傳帶轉址標記的回應。
// 需 LR_PW_DIR（含 node_modules/playwright-core）與本機 Chrome／Edge（LR_CHROME）。LR_WEB_ROOT=<web 目錄> 可改受測版本。只用合成資料與 127.0.0.1。
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const root = path.resolve(process.env.LR_WEB_ROOT || path.join(repo, 'web'));
const PW = process.env.LR_PW_DIR;
if (!PW) { console.error('環境不足：請設定 LR_PW_DIR'); process.exit(2); }
const { chromium } = createRequire(path.join(PW, 'x.js'))('playwright-core');
const chrome = process.env.LR_CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find(p => fs.existsSync(p));
const MIME = { '.html': 'text/html;charset=utf-8', '.js': 'text/javascript;charset=utf-8', '.css': 'text/css;charset=utf-8', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };

const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x').pathname;
  if (u === '/index.html') { res.writeHead(307, { location: '/' }); return res.end(); }
  const p = path.join(root, u.endsWith('/') ? u + 'index.html' : u);
  if (!p.startsWith(root + path.sep) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' });
  res.end(fs.readFileSync(p));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ headless: true, ...(chrome ? { executablePath: chrome } : {}) });
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(c ? '  通過' : '  失敗', m); };
try {
  const ctx = await browser.newContext({ serviceWorkers: 'allow' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  await page.goto(base + '/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  ok(true, 'service worker 已啟用');
  const cached = await page.evaluate(async () => {
    const out = {};
    for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) { const res = await (await caches.open(k)).match(r); out[new URL(r.url).pathname] = res.redirected; }
    return out;
  });
  ok(Object.keys(cached).length > 5 && Object.values(cached).every(v => v === false), '預快取裡沒有帶轉址標記的回應');
  for (const target of ['/index.html', '/']) {
    let err = null;
    try { await page.goto(base + target); await page.waitForSelector('#emptyState', { state: 'attached' }); } catch (e) { err = String(e.message).split('\n')[0]; }
    ok(!err, `SW 控制下開 ${target} 能載入${err ? '（' + err + '）' : ''}`);
  }
  const mf = JSON.parse(fs.readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8'));
  ok(mf.start_url === './', 'manifest start_url 是 ./（不經轉址）');
} catch (e) { fail++; console.log('  失敗 中斷：' + String(e.message).split('\n')[0]); }
await browser.close(); server.closeAllConnections?.(); await new Promise(r => server.close(r));
console.log(`\nsw-redirect：共 ${pass + fail} 項：通過 ${pass}，失敗 ${fail}`);
process.exit(fail ? 1 : 0);
