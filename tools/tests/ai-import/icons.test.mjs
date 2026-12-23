// 分類圖示測試（數量、不重複、每個都能畫出來、選擇後存入、窄螢幕不溢出）：node tools/tests/ai-import/icons.test.mjs
// 需要環境變數 LR_PW_DIR（內含 node_modules/playwright-core 的資料夾，建議放暫存目錄，不要裝進專案）；可選 LR_CHROME。
// 本機靜態伺服器只提供 web/；https 假網域 stream.test 由 playwright route 攔截並回應合成資料
// （/ok*.wav = 以 Node 產生的短 WAV、/hang* = 永遠不回應、/e404 = 404）。產品的 https 規則完全沒有放寬。
// 逾時用 playwright 的假時鐘（page.clock）快轉，不改產品常數。截圖存到 tools/tests/ai-import/screenshots/。跑完關閉瀏覽器與伺服器。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..', '..', 'web');
const shotDir = path.join(here, 'screenshots');
fs.mkdirSync(shotDir, { recursive: true });
const PW = process.env.LR_PW_DIR;
if (!PW) { console.error('請設定 LR_PW_DIR'); process.exit(2); }
const { chromium } = createRequire(path.join(PW, 'x.js'))('playwright-core');

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const p = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname));
  if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' });
  res.end(fs.readFileSync(p));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'], ...(process.env.LR_CHROME ? { executablePath: process.env.LR_CHROME } : {}) });

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  通過', m); } else { fail++; console.log('  失敗', m); } };

// 合成 WAV：8 kHz、16-bit、單聲道、60 秒靜音
function wav(sec) {
  const n = 8000 * sec, d = Buffer.alloc(44 + n * 2);
  d.write('RIFF', 0); d.writeUInt32LE(36 + n * 2, 4); d.write('WAVEfmt ', 8); d.writeUInt32LE(16, 16); d.writeUInt16LE(1, 20); d.writeUInt16LE(1, 22);
  d.writeUInt32LE(8000, 24); d.writeUInt32LE(16000, 28); d.writeUInt16LE(2, 32); d.writeUInt16LE(16, 34); d.write('data', 36); d.writeUInt32LE(n * 2, 40);
  return d;
}
const WAV = wav(60);

const SEED_STATIONS = [{ id: 's1', group: 'g_a', name: '現有電台一', url: 'https://stream.test/main.wav' }, { id: 's2', group: '自訂', name: '現有電台二', url: 'https://existing.example.com/two.aac' }];
const SEED_GROUPS = [{ id: 'g_a', name: '現有', icon: 'note' }];

async function fresh(vp, init) {
  const ctx = await browser.newContext({ locale: 'zh-TW', viewport: vp, serviceWorkers: 'block' });
  if (init) await ctx.addInitScript(init);
  const hits = [], other = [], failed = [];
  await ctx.route(url => new URL(url).hostname !== '127.0.0.1', route => {
    const req = route.request(), u = new URL(req.url());
    if (u.hostname !== 'stream.test') { other.push(req.url()); route.abort(); return; }
    hits.push(u.pathname);
    if (/^\/hang/.test(u.pathname)) return;                          // 永遠不回應
    if (/^\/e404/.test(u.pathname)) { route.fulfill({ status: 404, body: 'no' }); return; }
    const m = /bytes=(\d+)-(\d*)/.exec(req.headers()['range'] || '');
    if (m) { const a = +m[1], b = m[2] ? Math.min(+m[2], WAV.length - 1) : WAV.length - 1; route.fulfill({ status: 206, headers: { 'content-type': 'audio/wav', 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${b}/${WAV.length}` }, body: WAV.subarray(a, b + 1) }); return; }
    route.fulfill({ status: 200, headers: { 'content-type': 'audio/wav', 'accept-ranges': 'bytes' }, body: WAV });
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
  page.on('requestfailed', r => failed.push(new URL(r.url()).pathname));
  await page.goto(base + '/');
  await page.evaluate(([s, g]) => { localStorage.clear(); localStorage.setItem('lr.migratedB', '1'); localStorage.setItem('lr.stations', JSON.stringify(s)); localStorage.setItem('lr.customGroups', JSON.stringify(g)); }, [SEED_STATIONS, SEED_GROUPS]);
  await page.reload();
  await page.clock.install();
  return { ctx, page, errs, hits, other, failed };
}
const ls = (page, k) => page.evaluate(k => JSON.parse(localStorage.getItem('lr.' + k) || 'null'), k);

try {
  for (const w of [323, 375, 430]) {
    console.log(`\n== ${w}px ==`);
    const { ctx, page, errs } = await fresh({ width: w, height: 760 });
    const info = await page.evaluate(() => {
      const keys = Object.keys(CG_ICONS), vals = keys.map(k => CG_ICONS[k]);
      return { n: keys.length, uniq: new Set(vals).size, empty: keys.filter(k => !CG_ICONS[k] || !CG_ICONS[k].trim()).length, has: ['note', 'music', 'wall', 'liberty', 'eiffel', 'bus', 'bike'].every(k => k in CG_ICONS) };
    });
    ok(info.n === 47 && info.uniq === 47 && info.empty === 0, `圖示 47 個、圖形互不相同、沒有空圖形（${info.n}/${info.uniq}/${info.empty}）`);
    ok(info.has, '含台灣（note）、音符（music）、長城、自由女神、艾菲爾鐵塔、公車、單車');
    await page.evaluate(() => openCG(null));
    const m = await page.evaluate(() => {
      const g = document.getElementById('cgIcons'), d = document.getElementById('dlgCG');
      const bs = [...g.children];
      return { n: bs.length, empty: bs.filter(b => !b.querySelector('svg path,svg circle,svg rect,svg ellipse')).length, ov: d.scrollWidth - d.clientWidth, small: bs.filter(b => b.getBoundingClientRect().width < 40).length };
    });
    ok(m.n === 47 && m.empty === 0, '選擇器顯示 47 顆，每顆都有圖形');
    ok(m.ov <= 0 && m.small === 0, `${w}px：不橫向溢出、按鈕寬度都 ≥ 40px`);
    await page.locator('#cgIcons button').nth(15).click();
    const picked = await page.evaluate(() => cgIcon);
    ok(picked === Object.keys(await page.evaluate(() => CG_ICONS))[15] && picked !== 'note', `點選後記錄選到的圖示（${picked}）`);
    await page.fill('#cgName', '測試分類');
    await page.click('#dlgCG button[type=submit]');
    await page.waitForTimeout(200);
    const saved = await ls(page, 'customGroups');
    ok(saved && saved.some(c => c.name === '測試分類' && c.icon === picked), '儲存分類後圖示存入 customGroups');
    ok(errs.length === 0, '無頁面錯誤 ' + errs.join(' | '));
    await ctx.close();
  }
} finally {
  await browser.close();
  server.closeAllConnections?.();
  await new Promise(r => server.close(r));
}
console.log(`\n共 ${pass + fail} 項：通過 ${pass}，失敗 ${fail}`);
process.exit(fail ? 1 : 0);
