// 匯入預覽「取消勾選＝不匯入」（含試聽失敗自動取消勾選）測試：node tools/tests/ai-import/pv-skip.test.mjs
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
const openAi = async page => { await page.click('#btnSettings'); await page.waitForSelector('#dlgSettings[open]'); await page.click('#btnAiImport'); await page.waitForSelector('#dlgAI[open]'); };
const previewAi = async (page, text) => { await openAi(page); await page.fill('#aiPaste', text); await page.click('#btnAiPreview'); await page.waitForSelector('#dlgImport[open]'); };
const waitStatus = (page, i, txt) => page.waitForFunction(([i, t]) => { const s = document.querySelectorAll('#impList li')[i]; return s && s.querySelector('.pvst').textContent.includes(t); }, [i, txt], { timeout: 8000 });
const cbs = page => page.evaluate(() => [...document.querySelectorAll('#impList .pvcb')].map(c => c.checked));
const urls = async page => (await ls(page, 'stations')).map(s => s.url.replace('https://stream.test', ''));
const AI = ['好電台 | https://stream.test/ok1.wav', '壞電台 | https://stream.test/e404', '手動排除 | https://stream.test/ok2.wav'].join('\n');

try {
  for (const [tag, vp] of [['desktop', { width: 1280, height: 900 }], ['mobile323', { width: 323, height: 700 }]]) {
    console.log(`\n== ${tag} ==`);
    const { ctx, page, errs } = await fresh(vp);
    await previewAi(page, AI);
    ok(JSON.stringify(await cbs(page)) === '[true,true,true]', '開啟預覽：每筆都有勾選框且預設勾選');
    const sum0 = await page.textContent('#impSummary');
    await page.locator('#impList li').nth(1).locator('.pvbtn').click();
    await waitStatus(page, 1, '失敗');
    ok(JSON.stringify(await cbs(page)) === '[true,false,true]', '試聽失敗：該筆自動取消勾選');
    ok(/已取消勾選 1 筆/.test(await page.textContent('#impSummary')) && sum0 !== await page.textContent('#impSummary'), '摘要顯示已取消勾選 1 筆');
    await page.locator('#impList li').nth(0).locator('.pvbtn').click();
    await waitStatus(page, 0, '播放中');
    ok(JSON.stringify(await cbs(page)) === '[true,false,true]', '試聽成功的不受影響');
    await page.locator('#impList li').nth(2).locator('.pvcb').uncheck();
    ok(/已取消勾選 2 筆/.test(await page.textContent('#impSummary')), '手動取消勾選：摘要變成 2 筆');
    const box = await page.locator('#impList li').nth(1).evaluate(li => { const r = li.getBoundingClientRect(); return { sw: li.scrollWidth, cw: li.clientWidth, w: r.width }; });
    ok(box.sw <= box.cw + 1, `${vp.width}px：列沒有橫向溢出（${box.sw}/${box.cw}）`);
    await page.click('#btnImpGo');
    await page.waitForSelector('#dlgImport:not([open])', { state: 'attached' });
    const u = await urls(page);
    ok(u.includes('/ok1.wav') && !u.includes('/e404') && !u.includes('/ok2.wav'), `匯入結果只含有勾選的（${u.join(',')}）`);

    // 重新勾選失敗的那筆 → 會匯入
    await previewAi(page, '壞電台 | https://stream.test/e404\n另一台 | https://stream.test/ok3.wav');
    await page.locator('#impList li').nth(0).locator('.pvbtn').click();
    await waitStatus(page, 0, '失敗');
    await page.locator('#impList li').nth(0).locator('.pvcb').check();
    ok(JSON.stringify(await cbs(page)) === '[true,true]' && !/已取消勾選/.test(await page.textContent('#impSummary')), '手動重新勾選失敗的那筆：恢復匯入、摘要不再顯示取消');
    await page.click('#btnImpGo');
    await page.waitForSelector('#dlgImport:not([open])', { state: 'attached' });
    ok((await urls(page)).includes('/e404'), '重新勾選的失敗項目有匯入');

    // 全部取消 → 沒有可匯入
    await previewAi(page, '甲 | https://stream.test/ok4.wav');
    await page.locator('#impList li').nth(0).locator('.pvcb').uncheck();
    const before = (await ls(page, 'stations')).length;
    await page.click('#btnImpGo'); await page.waitForTimeout(300);
    ok((await ls(page, 'stations')).length === before, '全部取消勾選後匯入：不新增任何電台');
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
