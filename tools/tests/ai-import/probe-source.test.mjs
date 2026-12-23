// 來源說明行／電台名稱變體探測：node tools/tests/ai-import/probe-source.test.mjs
// 需要 LR_PW_DIR（playwright-core 安裝目錄，放專案外）；可選 LR_CHROME。只用本機靜態伺服器與合成資料，外部網址一律攔截。
// 案例見 source-cases.mjs。結果只有通過與失敗：來源行被當成電台、正常電台被誤傷、回覆解析不符都算失敗（缺口須為 0，失敗時退出碼非零）。
// 先用解析器（Node）逐案例判斷，再用 UI 預覽實際貼上驗證兩者一致。截圖存 screenshots/verify2-source-*.png。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { BASE, SOURCE_LINES, STATION_LINES, REPLIES } from './source-cases.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..', '..', 'web');
const shotDir = path.join(here, 'screenshots'); fs.mkdirSync(shotDir, { recursive: true });
const P = createRequire(path.join(root, 'x.js'))('./ai-import-parse.js');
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
const browser = await chromium.launch({ headless: true, ...(process.env.LR_CHROME ? { executablePath: process.env.LR_CHROME } : {}) });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  通過', m); } else { fail++; console.log('  失敗', m); } };
const external = [];
try {
  const ctx = await browser.newContext({ locale: 'zh-TW', viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await ctx.route(url => new URL(url).hostname !== '127.0.0.1', r => { external.push(r.request().url()); r.abort(); });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(base + '/');
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('lr.migratedB', '1'); localStorage.setItem('lr.stations', '[]'); });
  await page.reload();
  // 在 UI 貼上並讀預覽的新增筆數與名單
  const ui = async text => {
    await page.evaluate(() => { document.getElementById('dlgSettings').open || document.getElementById('btnSettings').click(); });
    await page.waitForSelector('#dlgSettings[open]');
    await page.click('#btnAiImport'); await page.waitForSelector('#dlgAI[open]');
    await page.fill('#aiPaste', text); await page.click('#btnAiPreview'); await page.waitForSelector('#dlgImport[open]');
    const r = await page.evaluate(() => ({ n: document.querySelectorAll('#impList li').length, names: [...document.querySelectorAll('#impList .pvname')].map(x => x.textContent), sum: document.getElementById('impSummary').textContent, skip: document.getElementById('impSkipSum').textContent }));
    await page.click('#btnImpCancel');
    await page.evaluate(() => document.getElementById('dlgAI').close());
    return r;
  };

  console.log('\n== 來源說明行（前一行為正常電台；期望只出現 1 筆電台）==');
  let i = 0;
  for (const l of SOURCE_LINES) {
    const text = BASE + '\n' + l;
    const r = P.parseAiList(text);
    const inline = l.startsWith('Station X |');            // 行內夾註：這行本身是電台，夾註網址不該另成一筆
    const want = inline ? 2 : 1;
    const gapPlaceholder = r.stations.length !== want;   // 來源行被當成電台（假電台）
    const u = await ui(text);
    const same = u.n === r.stations.length;
    const m = `${JSON.stringify(l)} -> 解析器 ${r.stations.length} 筆／UI 預覽 ${u.n} 筆${r.stations.length > want ? '（多出：' + r.stations.slice(want).map(s => s.name).join(',') + '）' : ''}`;
    ok(same, 'UI 與解析器結果一致：' + JSON.stringify(l));
    ok(!gapPlaceholder, '來源行不成為電台 ' + m);
    if (++i % 15 === 0) await page.screenshot({ path: path.join(shotDir, `verify2-source-${i}.png`) });
  }

  console.log('\n== 正常電台名稱不被誤傷（單行貼上，期望 1 筆）==');
  for (const l of STATION_LINES) {
    const r = P.parseAiList(l); const u = await ui(l);
    ok(r.stations.length === 1 && u.n === 1, `電台保留 ${JSON.stringify(l)}（解析器 ${r.stations.length}／UI ${u.n}）`);
  }

  console.log('\n== 真實風格 AI 回覆整體解析 ==');
  for (const rp of REPLIES) {
    const r = P.parseAiList(rp.text); const u = await ui(rp.text);
    const names = r.stations.map(s => s.name);
    const exact = JSON.stringify(names) === JSON.stringify(rp.stations);
    ok(exact, `${rp.id}：期望 ${JSON.stringify(rp.stations)}，實際 ${JSON.stringify(names)}（UI ${JSON.stringify(u.names)}）`);
    ok(u.n === r.stations.length, `${rp.id}：UI 與解析器筆數一致`);
    if (rp.id.startsWith('R4') || rp.id.startsWith('R2')) { await ui(rp.text); }
  }
  // 截圖：表格回覆的預覽
  const t = REPLIES.find(x => x.id.startsWith('R4')).text;
  await page.click('#btnSettings'); await page.click('#btnAiImport'); await page.fill('#aiPaste', t); await page.click('#btnAiPreview'); await page.waitForSelector('#dlgImport[open]');
  await page.screenshot({ path: path.join(shotDir, 'verify2-source-table.png') });
  await page.click('#btnImpCancel'); await page.evaluate(() => document.getElementById('dlgAI').close());

  ok(external.length === 0, `沒有任何外部連線（${external.length}）`);
  ok(errs.length === 0, '沒有頁面錯誤 ' + errs.join(';'));
  await ctx.close();
} finally { await browser.close(); server.close(); }
console.log(`\n共 ${pass + fail} 項：通過 ${pass}，失敗 ${fail}（缺口一律算失敗，須為 0）`);
process.exit(fail ? 1 : 0);
