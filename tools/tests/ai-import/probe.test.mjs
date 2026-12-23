// 獨立驗證探測：node tools/tests/ai-import/probe.test.mjs
// 需要 LR_PW_DIR（playwright-core 安裝目錄，放專案外）；可選 LR_CHROME。只用本機靜態伺服器與合成資料；
// 外部 https 一律以 route 攔截並記錄。截圖存 tools/tests/ai-import/screenshots/verify-*.png。不改任何產品檔案。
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
function wav(sec) { const n = 8000 * sec, d = Buffer.alloc(44 + n * 2); d.write('RIFF', 0); d.writeUInt32LE(36 + n * 2, 4); d.write('WAVEfmt ', 8); d.writeUInt32LE(16, 16); d.writeUInt16LE(1, 20); d.writeUInt16LE(1, 22); d.writeUInt32LE(8000, 24); d.writeUInt32LE(16000, 28); d.writeUInt16LE(2, 32); d.writeUInt16LE(16, 34); d.write('data', 36); d.writeUInt32LE(n * 2, 40); return d; }
const WAV = wav(60);
const SEED = [{ id: 's1', group: 'g_a', name: '現有一', url: 'https://stream.test/main.wav' }, { id: 's2', group: 'g_a', name: '現有二', url: 'https://exist.example.com/two.aac' }];

async function fresh(vp) {
  const ctx = await browser.newContext({ locale: 'zh-TW', viewport: vp, serviceWorkers: 'block' });
  const hits = [], other = [];
  await ctx.route(url => new URL(url).hostname !== '127.0.0.1', route => {
    const req = route.request(), u = new URL(req.url());
    if (u.hostname !== 'stream.test') { other.push(req.url()); route.abort(); return; }
    hits.push(u.pathname);
    if (/^\/hang/.test(u.pathname)) return;
    const m = /bytes=(\d+)-(\d*)/.exec(req.headers()['range'] || '');
    if (m) { const a = +m[1], b = m[2] ? Math.min(+m[2], WAV.length - 1) : WAV.length - 1; route.fulfill({ status: 206, headers: { 'content-type': 'audio/wav', 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${b}/${WAV.length}` }, body: WAV.subarray(a, b + 1) }); return; }
    route.fulfill({ status: 200, headers: { 'content-type': 'audio/wav', 'accept-ranges': 'bytes' }, body: WAV });
  });
  const page = await ctx.newPage();
  const errs = [], dialogs = [];
  page.on('pageerror', e => errs.push('pageerror ' + e.message));
  page.on('dialog', d => { dialogs.push(d.message()); d.dismiss(); });
  await page.goto(base + '/');
  await page.evaluate(s => { localStorage.clear(); localStorage.setItem('lr.migratedB', '1'); localStorage.setItem('lr.stations', JSON.stringify(s)); localStorage.setItem('lr.customGroups', JSON.stringify([{id:'g_a',name:'現有',icon:'note'}])); }, SEED);
  await page.reload();
  return { ctx, page, errs, hits, other, dialogs };
}
const openAi = async page => { await page.click('#btnSettings'); await page.waitForSelector('#dlgSettings[open]'); await page.click('#btnAiImport'); await page.waitForSelector('#dlgAI[open]'); };
const shot = (page, n) => page.screenshot({ path: path.join(shotDir, n) });
async function previewOf(page, text) {   // 回傳預覽快照；若彈出匯入錯誤也回傳
  await page.evaluate(() => { for (const d of document.querySelectorAll('dialog[open]')) if (d.id !== 'dlgAI') d.close(); });
  if (!await page.evaluate(() => document.getElementById('dlgAI').open)) await openAi(page);
  await page.fill('#aiPaste', text);
  await page.click('#btnAiPreview');
  await page.waitForTimeout(150);
  return page.evaluate(() => ({
    importOpen: document.getElementById('dlgImport').open,
    names: [...document.querySelectorAll('#impList .pvname')].map(e => e.textContent),
    hosts: [...document.querySelectorAll('#impList .pvsub')].map(e => e.textContent),
    skip: [...document.querySelectorAll('#impSkipList li')].map(e => e.textContent),
    summary: document.getElementById('impSummary').textContent,
    note: document.getElementById('impAiNote').textContent,
    err: document.getElementById('impErr').hidden ? '' : document.getElementById('impErr').textContent,
    goHidden: document.getElementById('btnImpGo').hidden,
    msg: document.getElementById('aiCopyMsg').textContent,
    imgs: document.querySelectorAll('dialog img').length, xss: window.__xss || 0,
  }));
}

console.log('== 一、貼入各種 AI 風格回覆（桌面）==');
{
  const { ctx, page, errs, hits, other, dialogs } = await fresh({ width: 1280, height: 800 });
  await page.evaluate(() => { window.__xss = 0; });
  const big = Array.from({ length: 45 }, (_, i) => `電台${i + 1} | https://big${i}.example.com/s`).join('\n');
  const cases = {
    codeblock: ['```\nJazz FM | https://jazz.example.com/live\nBlue | https://blue.example.org/stream.mp3\n```', r => r.names.length === 2],
    numbered: ['1. Jazz A | https://a.example.com/s\n2) Jazz B | https://b.example.com/s\n- Jazz C | https://c.example.com/s\n• Jazz D | https://d.example.com/s', r => r.names.length === 4 && r.names[0] === 'Jazz A'],
    fullwidth: ['爵士甲｜https://a.example.com/s\n爵士乙 ｜ https://b.example.com/s', r => r.names.length === 2 && r.names[0] === '爵士甲'],
    markdown: ['[Jazz MD](https://md.example.com/live)\n**Bold Name** - https://bold.example.com/x', r => r.names.length === 2 && r.names[0] === 'Jazz MD'],
    http: ['HttpOnly | http://plain.example.com/s', r => r.names.length === 0 && r.skip.length === 1],
    m3u8: ['HLS | https://hls.example.com/live/index.m3u8', r => r.names.length === 1],
    pls: ['PLS | https://pls.example.com/list.pls\nM3U | https://pls.example.com/list.m3u', r => r.names.length === 0 && r.skip.length >= 1],
    private: ['A | https://192.168.1.2/s\nB | https://10.0.0.1/s\nC | https://localhost/s\nD | https://127.0.0.1/s\nE | https://[::1]/s\nF | https://8.8.8.8/s\nG | https://printer.local/s\nH | https://x.internal/s\nI | https://intranet/s', r => r.names.length === 0 && r.skip.length === 9],
    dupBatch: ['A | https://dup.example.com/s\nB | https://dup.example.com/s', r => r.names.length === 1 && r.skip.length === 1],
    dupExisting: ['A | https://stream.test/main.wav\nB | https://exist.example.com/two.aac', r => r.names.length === 0],
    over30: [big, r => r.names.length === 30 && /最多匯入 30/.test(r.note)],
    proseOnly: ['Sorry, I could not find any verified stations. Please check radio-browser.', r => r.names.length === 0],
    empty: ['   \n  ', r => !r.importOpen && /請先貼上/.test(r.msg)],
    longName: ['N'.repeat(5000) + ' | https://long.example.com/s', r => r.names.length === 1 && r.names[0].length <= 80],
    xssName: ['<img src=x onerror="window.__xss=1"> | https://x1.example.com/s\nok | https://x2.example.com/s?a=<img src=x onerror=window.__xss=2>', r => r.imgs === 0 && r.xss === 0],
    weird: ['A\u0000B​C | https://w.example.com/s\r\nline two | https://w2.example.com/s\n\u0000\u0000', r => r.importOpen],
    sourceLine: ['A | https://s1.example.com/s\nSource: https://www.radio-browser.info/', r => r.names.length === 1],
    categoryLine: ['# 分類：爵士\nA | https://c1.example.com/s', r => r.names.length === 1 && true],
    jsonBad: ['{ not json', r => !r.importOpen || !!r.err],
  };
  const results = {};
  for (const [k, [txt, test]] of Object.entries(cases)) {
    let r; const t0 = Date.now();
    try { r = await previewOf(page, txt); } catch (e) { ok(false, k + ' 例外 ' + e.message); continue; }
    results[k] = r;
    ok(test(r) && Date.now() - t0 < 5000, `${k}：${r.names.length} 筆，略過 ${r.skip.length}${r.err ? '，錯誤「' + r.err + '」' : ''}${r.names.length ? '，首筆「' + r.names[0].slice(0, 30) + '」' : ''}`);
  }
  console.log('  參考 weird 名稱:', JSON.stringify(results.weird && results.weird.names), 'sourceLine:', JSON.stringify(results.sourceLine && results.sourceLine.names), results.sourceLine && results.sourceLine.skip);
  ok(errs.length === 0, '沒有未捕捉例外 ' + errs.join(';'));
  ok(dialogs.length === 0, '沒有 alert/confirm');
  ok(hits.length === 0 && other.length === 0, `整段貼入過程零外部請求（hits=${hits.length}, other=${other.length}）`);
  // 診斷記錄與 localStorage
  const leak = await page.evaluate(() => ({ log: typeof logLines !== 'undefined' ? logLines.join('\n') : '', ls: JSON.stringify({ ...localStorage }) }));
  ok(!/example\.com|stream\.test|https?:\/\//.test(leak.log), '診斷記錄不含預覽網址／https');
  ok(!/Source: https|radio-browser|Jazz FM/.test(leak.ls), 'localStorage 沒有存貼上的內容／提示詞');
  await ctx.close();
}

console.log('\n== 二、預覽 ▶：零請求、單一播放、停止 ==');
{
  const { ctx, page, errs, hits, other } = await fresh({ width: 1280, height: 800 });
  const r = await previewOf(page, 'A | https://stream.test/ok1.wav\nB | https://stream.test/ok2.wav\nC | https://stream.test/hang1');
  await page.waitForTimeout(500);
  ok(hits.length === 0, '點 ▶ 前零請求（預覽已開）');
  const btns = page.locator('#impList .pvbtn');
  await btns.nth(0).click(); await page.waitForFunction(() => document.querySelector('#impList li .pvst').textContent.includes('播放中'), null, { timeout: 8000 });
  await btns.nth(1).click(); await page.waitForTimeout(800);
  const st = await page.evaluate(() => ({ src: document.getElementById('pvAudio').getAttribute('src'), on: [...document.querySelectorAll('#impList .pvbtn')].map(b => b.textContent), st: [...document.querySelectorAll('.pvst')].map(e => e.textContent) }));
  ok(st.on.filter(x => x === '■').length === 1 && /ok2/.test(st.src), '切換第二筆後只有一個 ■，且 src 是第二筆 ' + JSON.stringify(st.st));
  await shot(page, 'verify-preview-playing-desktop.png');
  await page.click('#btnImpCancel');
  ok(await page.evaluate(() => document.getElementById('pvAudio').getAttribute('src') === null), '取消後 pvAudio 無 src');
  ok(other.length === 0, '無外部請求落到 stream.test 以外 ' + other.join(','));
  ok(errs.length === 0, '無例外 ' + errs.join(';'));
  await ctx.close();
}

console.log('\n== 三、匯入、分類、復原與既有功能 ==');
{
  const { ctx, page, errs } = await fresh({ width: 1280, height: 800 });
  await previewOf(page, '# 分類：爵士\nJ1 | https://j1.example.com/s\nJ2 | https://j2.example.com/s');
  const cat = await page.evaluate(() => ({ v: document.getElementById('impCat').value, nm: document.getElementById('impCatName').value }));
  console.log('  分類預設', JSON.stringify(cat));
  await page.selectOption('#impCat', '@new'); await page.fill('#impCatName', '我的爵士');
  await page.click('#btnImpGo'); await page.waitForTimeout(500);
  const after = await page.evaluate(() => ({ st: JSON.parse(localStorage.getItem('lr.stations')), g: JSON.parse(localStorage.getItem('lr.customGroups') || '[]'), aiOpen: document.getElementById('dlgAI').open, impOpen: document.getElementById('dlgImport').open }));
  ok(after.st.length === 4 && after.g.some(g => g.name === '我的爵士') && after.st.filter(s => s.group && /^g/.test(s.group) || s.group).length >= 2 && !after.aiOpen && !after.impOpen, `匯入後 4 台、分類「我的爵士」建立、兩視窗關閉（${JSON.stringify(after.g)}）`);
  await shot(page, 'verify-after-import-desktop.png');
  // 復原
  await page.click('#btnSettings'); await page.waitForSelector('#dlgSettings[open]');
  await page.click('#btnBackup'); await page.waitForTimeout(200);
  console.log('  undo visible:', await page.isVisible('#btnImportUndo'));
  await page.click('#btnImportUndo'); await page.waitForTimeout(500);
  const undone = await page.evaluate(() => ({ st: JSON.parse(localStorage.getItem('lr.stations')).length, g: JSON.parse(localStorage.getItem('lr.customGroups') || '[]').length }));
  ok(undone.st === 2 && undone.g === 1, '復原後回到 2 台、只剩原有分類 ' + JSON.stringify(undone));
  // JSON 匯入
  await page.evaluate(() => { for (const d of document.querySelectorAll('dialog[open]')) d.close(); });
  const json = JSON.stringify({ app: 'LeaRadio', type: 'station-list', version: 1, customGroups: [], customStations: [{ id: 'x1', group: '', name: 'JSON台', url: 'https://json.example.com/s' }] });
  const rj = await previewOf(page, json);
  ok(rj.importOpen && rj.names.includes('JSON台'), 'JSON 匯入仍可用，預覽含 JSON台');
  await page.click('#btnImpGo'); await page.waitForTimeout(400);
  ok((await page.evaluate(() => JSON.parse(localStorage.getItem('lr.stations')).some(s => s.name === 'JSON台'))), 'JSON 匯入成功寫入');
  // 清單備份匯出
  await page.evaluate(() => { for (const d of document.querySelectorAll('dialog[open]')) d.close(); });
  await page.click('#btnSettings'); await page.waitForSelector('#dlgSettings[open]');
  await page.click('#btnBackup'); await page.waitForTimeout(200);
  ok(await page.isVisible('#btnExport') && await page.isVisible('#btnImportFile') && await page.isVisible('#btnImportText'), '清單備份選單展開（匯出／檔案／貼上文字）');
  await page.click('#btnImportText'); await page.waitForTimeout(300);
  const lt = await page.evaluate(() => [...document.querySelectorAll('dialog[open]')].map(d => d.id));
  ok(lt.includes('dlgListText') || lt.length > 0, '貼上文字匯入視窗可開 ' + lt);
  ok(errs.length === 0, '無例外 ' + errs.join(';'));
  await ctx.close();
}

console.log('\n== 四、設定視窗兩顆按鈕版面 ==');
for (const w of [323, 360, 1280]) {
  const { ctx, page } = await fresh({ width: w, height: w > 500 ? 800 : 740 });
  await page.click('#btnSettings'); await page.waitForSelector('#dlgSettings[open]');
  const m = await page.evaluate(() => {
    const a = document.getElementById('btnReset'), b = document.getElementById('btnBackup'), d = document.getElementById('dlgSettings');
    const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(), rd = d.getBoundingClientRect();
    const sp = el => el.querySelector('span'); const over = el => sp(el).scrollWidth > sp(el).clientWidth + 1;
    return { aL: ra.left, aR: ra.right, bL: rb.left, bR: rb.right, aT: ra.top, bT: rb.top, aH: ra.height, bH: rb.height, dL: rd.left, dR: rd.right, vw: innerWidth, aTxt: sp(a).textContent, bTxt: sp(b).textContent, over: over(a) || over(b), wrap: sp(a).getClientRects().length };
  });
  ok(m.aR <= m.bL && Math.abs(m.aT - m.bT) < 1 && m.aL < m.bL && m.aL >= m.dL && m.bR <= m.dR && !m.over && m.aH > 30, `${w}px：並排、重設在左（${Math.round(m.aL)}-${Math.round(m.aR)} | ${Math.round(m.bL)}-${Math.round(m.bR)}），文字「${m.aTxt}」「${m.bTxt}」無截斷，高 ${Math.round(m.aH)}`);
  await shot(page, `verify-settings-${w}.png`);
  await openAiFromSettings(page, w);
  await ctx.close();
}
async function openAiFromSettings(page, w) {
  await page.click('#btnAiImport'); await page.waitForSelector('#dlgAI[open]');
  await page.fill('#aiQuery', 'Taiwan jazz'); await page.selectOption('#aiLang', 'Japanese'); await page.selectOption('#aiRegion', 'East Asia'); await page.selectOption('#aiGenre', 'Jazz');
  const info = await page.evaluate(() => ({
    langs: [...document.querySelectorAll('#aiLang option')].map(o => o.textContent), regions: [...document.querySelectorAll('#aiRegion option')].map(o => o.textContent),
    genres: [...document.querySelectorAll('#aiGenre option')].map(o => o.textContent), prompt: document.getElementById('aiPrompt').value,
    rv: [...document.querySelectorAll('#aiRegion option')].map(o => o.value), gv: [...document.querySelectorAll('#aiGenre option')].map(o => o.value),
    r: document.getElementById('dlgAI').getBoundingClientRect().toJSON(), vw: innerWidth, vh: innerHeight, sw: document.documentElement.scrollWidth,
  }));
  if (w === 1280) {
    ok(info.langs.length === 46 && info.langs[0] === '不限' && info.langs.includes('繁體中文') && info.langs.includes('English'), `語言 ${info.langs.length - 1} 種 + 不限，顯示自己的名稱`);
    ok(info.regions.length === 19 && info.rv[0] === 'Any' && info.regions[0] === '不限', `地區 ${info.regions.length - 1} + Any`);
    ok(info.genres.length === 41 && info.gv[0] === 'Any' && info.genres[0] === '不限', `類型 ${info.genres.length - 1} + Any`);
    const sorted = a => a.slice(1).join('|') === a.slice(1).slice().sort((x, y) => x < y ? -1 : 1).join('|');
    ok(sorted(info.rv) && sorted(info.gv), '地區與類型已字母排序（值為英文；顯示翻譯後順序不變）');
    ok(/at most 30/.test(info.prompt) && /language: Japanese/.test(info.prompt) && /\[prompt-v3\]/.test(info.prompt) && !/[一-鿿]/.test(info.prompt.replace(/Taiwan jazz/, '')), '提示詞：英文、30 筆、含條件與版本');
  }
  ok(info.r.left >= 0 && info.r.right <= info.vw && info.sw <= info.vw, `${w}px AI 視窗在視窗內且頁面不橫向溢出`);
  await shot(page, `verify-ai-dialog-${w}.png`);
}

console.log('\n== 五、主播放器回歸（合成音訊）==');
{
  const { ctx, page, errs, hits } = await fresh({ width: 1280, height: 800 });
  await page.evaluate(() => { for (const d of document.querySelectorAll('dialog[open]')) d.close(); });
  const play = async id => { await page.evaluate(i => selectStation(i), id); await page.waitForTimeout(1500); return page.evaluate(() => ({ want: wantPlay, paused: audio.paused, src: audio.getAttribute('src'), cur: currentId })); };
  const s1 = await play('s1');
  ok(s1.want && !s1.paused && /main\.wav/.test(s1.src || ''), '選台播放 ' + JSON.stringify(s1));
  // 預覽時停主播放器
  await page.click('#btnSettings'); await page.waitForSelector('#dlgSettings[open]'); await page.click('#btnAiImport');
  await page.fill('#aiPaste', 'P | https://stream.test/ok1.wav'); await page.click('#btnAiPreview'); await page.waitForSelector('#dlgImport[open]');
  await page.click('#impList .pvbtn'); await page.waitForTimeout(1200);
  const mid = await page.evaluate(() => ({ want: wantPlay, paused: audio.paused, recent: JSON.stringify(typeof recent !== 'undefined' ? recent : null), log: logLines.join('\n') }));
  ok(!mid.want && mid.paused, '預覽播放時主播放器已停止');
  ok(!/ok1\.wav|stream\.test\/ok1/.test(mid.log), '診斷記錄不含預覽網址');
  await page.click('#btnImpCancel'); await page.evaluate(() => { for (const d of document.querySelectorAll('dialog[open]')) d.close(); });
  const s2 = await play('s2');
  console.log('  換台後', JSON.stringify(s2));
  const stop = await page.evaluate(() => { userPause(); return { want: wantPlay, paused: audio.paused }; });
  ok(!stop.want && stop.paused, '停止（userPause）正常');
  ok(errs.length === 0, '無例外 ' + errs.join(';'));
  await ctx.close();
}

console.log(`\n共 ${pass + fail} 項：通過 ${pass}，失敗 ${fail}`);
await browser.close(); server.close();
process.exit(fail ? 1 : 0);
