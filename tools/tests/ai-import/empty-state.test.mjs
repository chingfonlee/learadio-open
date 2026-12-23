// 空白狀態四顆按鈕（AI 匯入／清單匯入／新增電台／文字匯入）：位置、可點、開對的視窗：node tools/tests/ai-import/empty-state.test.mjs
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
try {
  for (const w of [360, 390, 1280]) {
    const ctx = await browser.newContext({ locale: 'zh-TW', viewport: { width: w, height: 800 }, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', e => errs.push(String(e)));
    await page.goto(base + '/');
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem('lr.migratedB', '1'); localStorage.setItem('lr.stations', '[]'); });
    await page.reload();
    await page.waitForSelector('#emptyState:not([hidden])');
    const g = await page.evaluate(() => {
      const r = id => { const b = document.getElementById(id).getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; };
      const t = id => document.getElementById(id).textContent.trim();
      return { ai: r('btnEmptyAi'), im: r('btnEmptyImport'), ad: r('btnEmptyAdd'), pa: r('btnEmptyPaste'),
        txt: [t('btnEmptyAi'), t('btnEmptyImport'), t('btnEmptyAdd'), t('btnEmptyPaste')], docOvf: document.documentElement.scrollWidth > innerWidth,
        oldLink: !!document.querySelector('.empty-paste') };
    });
    ok(g.txt.join('|') === 'AI 搜尋|清單匯入|手動新增|文字匯入', `${w}px：文字 ${g.txt.join('/')}`);
    ok(g.ai[0] < g.im[0] && Math.abs(g.ai[1] - g.im[1]) < 1, `${w}px：AI 搜尋左上、清單匯入右上同列`);
    ok(g.ad[0] < g.pa[0] && Math.abs(g.ad[1] - g.pa[1]) < 1 && g.ad[1] > g.ai[1] + 20, `${w}px：新增電台左下、文字匯入右下`);
    ok(Math.abs(g.ai[0] - g.ad[0]) < 1 && Math.abs(g.im[0] - g.pa[0]) < 1 && Math.abs(g.ai[2] - g.pa[2]) < 1, `${w}px：兩欄對齊同寬`);
    ok(!g.docOvf && !g.oldLink, `${w}px：無橫向溢出，舊的文字連結已移除`);
    await page.click('#btnEmptyAi'); await page.waitForSelector('#dlgAI[open]');
    ok(true, `${w}px：AI 搜尋開啟 AI 視窗`); await page.keyboard.press('Escape');
    await page.click('#btnEmptyAdd'); await page.waitForSelector('#dlgAdd[open], dialog[open]');
    ok(await page.evaluate(() => !document.getElementById('dlgAI').open && !!document.querySelector('dialog[open]')), `${w}px：新增電台開啟新增視窗`); await page.keyboard.press('Escape');
    await page.click('#btnEmptyPaste'); await page.waitForSelector('dialog[open]');
    ok(await page.evaluate(() => !!document.getElementById('listText') && document.querySelector('dialog[open]').contains(document.getElementById('listText'))), `${w}px：文字匯入開啟貼上文字視窗`); await page.keyboard.press('Escape');
    if (w === 390) await page.screenshot({ path: path.join(shotDir, 'empty-state-390.png') });
    ok(errs.length === 0, `${w}px：無頁面錯誤 ${errs.join(';')}`);
    await ctx.close();
  }
} finally {
  await browser.close();
  server.closeAllConnections?.();
  await new Promise(r => server.close(r));
}
console.log(`共 ${pass + fail} 項：通過 ${pass}，失敗 ${fail}`);
process.exit(fail ? 1 : 0);
