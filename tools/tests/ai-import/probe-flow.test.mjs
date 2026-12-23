// 流程與回歸探測：node tools/tests/ai-import/probe-flow.test.mjs
// 需要 LR_PW_DIR（playwright-core 安裝目錄，放專案外）；可選 LR_CHROME。合成資料；外部網址以 route 攔截，stream.test 回應合成 WAV。
// 內容：錯誤匯入後名單殘留、JSON／AI 匯入交替與重複開關的預覽釋放、主播放器選台／停止／換台、備份匯出與匯入、貼上文字匯入、
// 新增電台（成功、重複、http、播放清單檔）、設定視窗 323／360／1280 版面。截圖存 screenshots/verify2-flow-*.png。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..', '..', 'web');
const shotDir = path.join(here, 'screenshots'); fs.mkdirSync(shotDir, { recursive: true });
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

function wav(sec) {
  const n = 8000 * sec, d = Buffer.alloc(44 + n * 2);
  d.write('RIFF', 0); d.writeUInt32LE(36 + n * 2, 4); d.write('WAVEfmt ', 8); d.writeUInt32LE(16, 16); d.writeUInt16LE(1, 20); d.writeUInt16LE(1, 22);
  d.writeUInt32LE(8000, 24); d.writeUInt32LE(16000, 28); d.writeUInt16LE(2, 32); d.writeUInt16LE(16, 34); d.write('data', 36); d.writeUInt32LE(n * 2, 40);
  return d;
}
const WAV = wav(60);
const SEED = [{ id: 's1', group: '自訂', name: '主台甲', url: 'https://stream.test/m1.wav' }, { id: 's2', group: '自訂', name: '主台乙', url: 'https://stream.test/m2.wav' }];

async function fresh(vp) {
  const ctx = await browser.newContext({ locale: 'zh-TW', viewport: vp, serviceWorkers: 'block', acceptDownloads: true });
  const other = [], hits = [];
  await ctx.route(url => new URL(url).hostname !== '127.0.0.1', route => {
    const req = route.request(), u = new URL(req.url());
    if (u.hostname !== 'stream.test') { other.push(req.url()); route.abort(); return; }
    hits.push(u.pathname);
    const m = /bytes=(\d+)-(\d*)/.exec(req.headers()['range'] || '');
    if (m) { const a = +m[1], b = m[2] ? Math.min(+m[2], WAV.length - 1) : WAV.length - 1; route.fulfill({ status: 206, headers: { 'content-type': 'audio/wav', 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${b}/${WAV.length}` }, body: WAV.subarray(a, b + 1) }); return; }
    route.fulfill({ status: 200, headers: { 'content-type': 'audio/wav', 'accept-ranges': 'bytes' }, body: WAV });
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.goto(base + '/');
  await page.evaluate(s => { localStorage.clear(); localStorage.setItem('lr.migratedB', '1'); localStorage.setItem('lr.stations', JSON.stringify(s)); localStorage.setItem('lr.favs', JSON.stringify(s.map(x => x.id))); }, SEED);
  await page.reload();
  return { ctx, page, errs, other, hits };
}
const shot = (page, n) => page.screenshot({ path: path.join(shotDir, n) });
const ls = (page, k) => page.evaluate(k => JSON.parse(localStorage.getItem('lr.' + k) || 'null'), k);
const openAi = async page => { await page.click('#btnSettings'); await page.waitForSelector('#dlgSettings[open]'); await page.click('#btnAiImport'); await page.waitForSelector('#dlgAI[open]'); };
const GOOD = 'P1 | https://stream.test/p1.wav\nP2 | https://stream.test/p2.wav\nP3 | https://stream.test/p3.wav';
const pv = page => page.evaluate(() => ({ src: document.getElementById('pvAudio').getAttribute('src'), paused: document.getElementById('pvAudio').paused, rows: document.querySelectorAll('#impList li').length,
  listKids: document.getElementById('impList').children.length, wrapHidden: document.getElementById('impListWrap').hidden,
  err: document.getElementById('impErr').hidden ? '' : document.getElementById('impErr').textContent, impOpen: document.getElementById('dlgImport').open, pvUrl: typeof pvUrl !== 'undefined' ? pvUrl : 'n/a' }));
const BADJSON = '{ "stations": [ {"name": "x", ';
const waitPv = page => page.waitForFunction(() => document.getElementById('pvAudio').getAttribute('src'));

try {
  // ===== C：錯誤匯入後名單殘留與預覽釋放 =====
  console.log('\n== C：預覽名單殘留與釋放 ==');
  let { ctx, page, errs, other, hits } = await fresh({ width: 390, height: 844 });
  await openAi(page); await page.fill('#aiPaste', GOOD); await page.click('#btnAiPreview'); await page.waitForSelector('#dlgImport[open]');
  let s = await pv(page); ok(s.rows === 3 && !s.wrapHidden, `先成功預覽：名單 3 筆（${s.rows}）`);
  await page.locator('#impList .pvbtn').first().click(); await waitPv(page);
  s = await pv(page); ok(!!s.src, '點 ▶ 後預覽音訊有 src');
  await page.click('#btnImpCancel');
  s = await pv(page); ok(!s.src && s.paused && !s.impOpen, '取消後 pvAudio 無 src 且暫停、預覽窗關閉');
  await page.fill('#aiPaste', BADJSON); await page.click('#btnAiPreview'); await page.waitForSelector('#dlgImport[open]');
  s = await pv(page);
  ok(s.err.length > 0 && s.rows === 0 && s.listKids === 0 && s.wrapHidden, `壞 JSON：顯示錯誤、#impList 沒有殘留舊名單（rows ${s.rows}，錯誤：${s.err.slice(0, 30)}）`);
  ok(await page.evaluate(() => document.getElementById('impBody').hidden && document.getElementById('btnImpGo').hidden), '壞 JSON：內容區與匯入鈕隱藏');
  await shot(page, 'verify2-flow-badjson.png');
  await page.click('#btnImpCancel');
  // 預覽播放中直接進入錯誤匯入（呼叫 startImport）
  await page.fill('#aiPaste', GOOD); await page.click('#btnAiPreview'); await page.waitForSelector('#dlgImport[open]');
  await page.locator('#impList .pvbtn').nth(1).click(); await waitPv(page);
  const bad2 = await page.evaluate(t => { startImport(t); return { src: document.getElementById('pvAudio').getAttribute('src'), rows: document.querySelectorAll('#impList li').length, hidden: document.getElementById('impListWrap').hidden }; }, BADJSON);
  ok(!bad2.src && bad2.rows === 0 && bad2.hidden, `預覽播放中又進入錯誤匯入：播放被釋放、名單清空（src=${bad2.src}）`);
  await page.click('#btnImpCancel'); await page.evaluate(() => document.getElementById('dlgAI').close());
  // JSON 匯入 → AI 匯入交替 × 重複
  const JSONTXT = JSON.stringify({ app: 'LeaRadio', type: 'station-list', version: 1, customStations: [{ id: 'j1', name: 'J一', url: 'https://stream.test/j1.wav', group: '自訂' }, { id: 'j2', name: 'J二', url: 'https://stream.test/j2.wav', group: '自訂' }] });
  let allClean = true; const detail = [];
  for (let i = 0; i < 6; i++) {
    const useJson = i % 2 === 0;
    if (useJson) { await page.click('#btnSettings'); await page.click('#btnBackup'); await page.click('#btnImportText'); await page.fill('#listText', JSONTXT); await page.click('#btnListTextGo'); }
    else { await openAi(page); await page.fill('#aiPaste', GOOD); await page.click('#btnAiPreview'); }
    await page.waitForSelector('#dlgImport[open]');
    await page.locator('#impList .pvbtn').first().click();
    await waitPv(page);
    const mid = await pv(page);
    if (!mid.src || mid.rows < 2) { allClean = false; detail.push(`#${i} 播放未啟動`); }
    await (i % 3 === 0 ? page.keyboard.press('Escape') : page.click('#btnImpCancel'));
    await page.waitForFunction(() => !document.getElementById('dlgImport').open);
    await page.waitForFunction(() => !document.getElementById('pvAudio').getAttribute('src'), null, { timeout: 1000 }).catch(() => {});   // close 事件是排程的非同步工作，等它跑完再檢查
    const aft = await pv(page);
    if (aft.src || !aft.paused || aft.pvUrl) { allClean = false; detail.push(`#${i} 殘留 src=${aft.src} pvUrl=${aft.pvUrl}`); }
    await page.evaluate(() => { for (const id of ['dlgAI', 'dlgListText', 'dlgSettings']) { const d = document.getElementById(id); if (d.open) d.close(); } });
  }
  ok(allClean, 'JSON／AI 交替開關 6 輪（含 Esc 關閉）：每輪結束 pvAudio 無 src、已暫停、pvUrl 為空 ' + detail.join(';'));
  ok(errs.length === 0, '無頁面錯誤 ' + errs.join(';'));
  ok(other.length === 0, '無外部連線 ' + other.join(','));
  await ctx.close();

  // ===== D：主播放器 =====
  console.log('\n== D：主播放器回歸 ==');
  ({ ctx, page, errs, other, hits } = await fresh({ width: 390, height: 844 }));
  await page.waitForSelector('#tabList li');
  await page.locator('#tabList li .info').first().click();
  await page.waitForFunction(() => !document.getElementById('audio').paused, null, { timeout: 8000 }).catch(() => {});
  let m = await page.evaluate(() => ({ paused: audio.paused, src: audio.getAttribute('src'), cur: currentId, want: wantPlay }));
  ok(!m.paused && /m1\.wav/.test(m.src || '') && m.cur === 's1' && m.want, `選台播放：播放主台甲（${JSON.stringify(m)}）`);
  await page.click('#btnPlay'); await page.waitForTimeout(500);
  m = await page.evaluate(() => ({ paused: audio.paused, want: wantPlay, src: audio.getAttribute('src') }));
  ok(m.paused && !m.want, `按停止：暫停且 wantPlay=false（${JSON.stringify(m)}）`);
  await page.locator('#tabList li .info').nth(1).click();
  await page.waitForFunction(() => !document.getElementById('audio').paused, null, { timeout: 8000 }).catch(() => {});
  m = await page.evaluate(() => ({ paused: audio.paused, src: audio.getAttribute('src'), cur: currentId }));
  ok(!m.paused && /m2\.wav/.test(m.src || '') && m.cur === 's2', `換台：播放主台乙（${JSON.stringify(m)}）`);
  await shot(page, 'verify2-flow-player.png');
  await openAi(page); await page.fill('#aiPaste', GOOD); await page.click('#btnAiPreview'); await page.waitForSelector('#dlgImport[open]');
  await page.locator('#impList .pvbtn').first().click();
  await page.waitForFunction(() => !document.getElementById('pvAudio').paused, null, { timeout: 8000 }).catch(() => {});
  m = await page.evaluate(() => ({ mainPaused: audio.paused, pvPaused: document.getElementById('pvAudio').paused }));
  ok(m.mainPaused && !m.pvPaused, `預覽 ▶：主播放器已停、預覽播放（${JSON.stringify(m)}）`);
  await page.click('#btnImpCancel'); await page.evaluate(() => document.getElementById('dlgAI').close());
  m = await page.evaluate(() => ({ pvSrc: document.getElementById('pvAudio').getAttribute('src'), mainPaused: audio.paused }));
  ok(!m.pvSrc && m.mainPaused, '關閉預覽後：預覽釋放、主播放器維持停止（不自動恢復，設計如此）');
  await page.locator('#tabList li .info').first().click();
  await page.waitForFunction(() => !document.getElementById('audio').paused, null, { timeout: 8000 }).catch(() => {});
  ok(await page.evaluate(() => !audio.paused && currentId === 's1'), '預覽後再選台：主播放器可正常播放');
  ok(errs.length === 0, '無頁面錯誤 ' + errs.join(';'));
  await ctx.close();

  // ===== D：備份匯出／匯入、貼上文字匯入 =====
  console.log('\n== D：備份與貼上文字匯入 ==');
  ({ ctx, page, errs, other } = await fresh({ width: 390, height: 844 }));
  await page.click('#btnSettings'); await page.click('#btnBackup');
  const dl = page.waitForEvent('download', { timeout: 8000 }).catch(() => null);
  await page.click('#btnExport');
  const d = await dl; let exported = null;
  if (d) { const f = await d.path(); exported = JSON.parse(fs.readFileSync(f, 'utf8')); }
  ok(!!exported && Array.isArray(exported.customStations) && exported.customStations.length === 2, `匯出：下載 JSON 含 2 台（${exported ? (exported.customStations || []).length : '無下載'}）`);
  await page.evaluate(() => { localStorage.setItem('lr.stations', '[]'); localStorage.setItem('lr.favs', '[]'); }); await page.reload();
  await page.click('#btnSettings'); await page.click('#btnBackup'); await page.click('#btnImportText');
  await page.fill('#listText', JSON.stringify(exported)); await page.click('#btnListTextGo'); await page.waitForSelector('#dlgImport[open]');
  s = await pv(page);
  ok(s.rows === 2, `貼上文字匯入：預覽列出 2 台（${s.rows}）`);
  await page.click('#btnImpGo'); await page.waitForSelector('#toast:not([hidden])');
  ok((await ls(page, 'stations')).length === 2, '匯入後 localStorage 有 2 台');
  await page.click('#btnToastUndo');
  ok((await ls(page, 'stations')).length === 0, '復原：回到 0 台');
  const tmp = path.join(shotDir, '_tmp-import.json'); fs.writeFileSync(tmp, JSON.stringify(exported));
  await page.click('#btnSettings'); await page.click('#btnBackup');
  const fc = page.waitForEvent('filechooser'); await page.click('#btnImportFile'); (await fc).setFiles(tmp);
  await page.waitForSelector('#dlgImport[open]'); s = await pv(page);
  ok(s.rows === 2, '檔案匯入：預覽 2 台'); await page.click('#btnImpCancel'); fs.rmSync(tmp, { force: true });
  ok(errs.length === 0 && other.length === 0, '無頁面錯誤與外部連線 ' + errs.join(';'));
  await ctx.close();

  // ===== D：新增電台 =====
  console.log('\n== D：新增電台 ==');
  ({ ctx, page, errs, other } = await fresh({ width: 390, height: 844 }));
  const add = async (name, url) => {
    await page.click('#btnAdd'); await page.waitForSelector('#dlgAdd[open]'); await page.fill('#addName', name); await page.fill('#addUrl', url);
    await page.click('#formAdd button[type=submit]'); await page.waitForTimeout(150);
    return page.evaluate(() => ({ open: document.getElementById('dlgAdd').open, err: document.getElementById('addErr').hidden ? '' : document.getElementById('addErr').textContent }));
  };
  let r = await add('新增測試', 'https://stream.test/new1.wav');
  ok(!r.open && (await ls(page, 'stations')).some(x => x.url === 'https://stream.test/new1.wav' && x.name === '新增測試'), '新增：成功並關窗、已存入');
  r = await add('重複', 'https://stream.test/new1.wav');
  ok(r.open && r.err.length > 0, `重複網址：被拒絕且顯示錯誤（${r.err.slice(0, 40)}）`);
  await page.click('#btnAddCancel');
  r = await add('明文', 'http://stream.test/x.mp3');
  ok(r.open && /http/.test(r.err), `http：被拒絕（${r.err.slice(0, 40)}）`);
  await page.click('#btnAddCancel');
  r = await add('清單檔', 'https://stream.test/list.m3u');
  ok(r.open && /播放清單/.test(r.err), `播放清單檔：被拒絕（${r.err.slice(0, 40)}）`);
  await shot(page, 'verify2-flow-add-reject.png');
  await page.click('#btnAddCancel');
  ok((await ls(page, 'stations')).length === 3, '新增流程後共 3 台（2 原有 + 1 新增）');
  ok(errs.length === 0 && other.length === 0, '無頁面錯誤與外部連線 ' + errs.join(';'));
  await ctx.close();

  // ===== D：設定視窗版面 =====
  console.log('\n== D：設定視窗版面 ==');
  for (const w of [323, 360, 1280]) {
    ({ ctx, page, errs } = await fresh({ width: w, height: w === 1280 ? 900 : 700 }));
    await page.click('#btnSettings'); await page.waitForSelector('#dlgSettings[open]');
    const g = await page.evaluate(() => {
      const r = id => document.getElementById(id).getBoundingClientRect(); const dd = document.getElementById('dlgSettings'), dr = dd.getBoundingClientRect(); const a = r('btnReset'), b = r('btnBackup');
      return { a: [a.x, a.y, a.width, a.height].map(Math.round), b: [b.x, b.y, b.width, b.height].map(Math.round), dr: [dr.left, dr.right].map(Math.round), vw: innerWidth, ovf: dd.scrollWidth > dd.clientWidth + 1,
        clip: [...document.querySelectorAll('#toolPair button, #toolPair span')].some(e => e.scrollWidth > e.clientWidth + 1), docOvf: document.documentElement.scrollWidth > innerWidth };
    });
    ok(g.a[0] < g.b[0] && Math.abs(g.a[1] - g.b[1]) < 1 && Math.abs(g.a[3] - g.b[3]) < 1 && g.dr[0] >= 0 && g.dr[1] <= g.vw && !g.ovf && !g.clip && !g.docOvf, `${w}px：兩顆並排同列同高、無橫向溢出、文字未截斷（${JSON.stringify(g)}）`);
    await shot(page, `verify2-flow-settings-${w}.png`);
    ok(errs.length === 0, `${w}px 無頁面錯誤`);
    await ctx.close();
  }
} finally { await browser.close(); server.close(); }
console.log(`\n共 ${pass + fail} 項：通過 ${pass}，失敗 ${fail}`);
process.exit(fail ? 1 : 0);
