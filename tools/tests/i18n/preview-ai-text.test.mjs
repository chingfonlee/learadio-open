// 預覽試聽與 AI 匯入的文字實測（批 6）：node tools/tests/i18n/preview-ai-text.test.mjs
// 第 1 段：v181 原文逐字寫死，與字串表比對。第 2 段：本機頁面實際觸發，逐字比對畫面文字（試聽的 audio 用替身，不連線）。
// 第 2 段需 LR_PW_DIR（含 node_modules/playwright-core）與本機 Chrome／Edge（LR_CHROME 可指定）；沒設只跑第 1 段。
// LR_WEB_ROOT=<web 目錄> 或 LR_WEB_REF=<git 參照> 可改受測版本（此時只跑第 2 段）。
// 全部用合成資料與本機伺服器，外部網路一律攔截。結束碼：0 通過；1 有失敗；2 執行失敗。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..', '..');
const T0 = Date.now();
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; } else { fail++; console.log('  失敗', m); } };
const eq = (a, b, m) => ok(a === b, `${m}：期望「${b}」實際「${a}」`);
const otherWeb = !!(process.env.LR_WEB_REF || process.env.LR_WEB_ROOT);

// ---------- 第 1 段：字串表 ----------
const LIMIT_HEAD = '最多匯入 30 筆新電台（與現有電台相同的不占名額），其餘';
const CASES = [
  ['preview.playAria', { name: '甲台' }, '試聽 甲台'],
  ['preview.stopAria', { name: '甲台' }, '停止試聽 甲台'],
  ['preview.importAria', { name: '甲台' }, '匯入 甲台'],
  ['preview.failed', { why: '無法播放' }, '試聽失敗：無法播放'],
  ['preview.err.timeout', null, '逾時（10 秒沒有開始播放）'],
  ['preview.err.notAllowed', null, '瀏覽器不允許播放'],
  ['preview.err.play', null, '無法播放'],
  ['preview.err.connect', null, '無法連線或格式不支援'],
  ['preview.keep', null, ' · 保留現有電台'],
  ['preview.blocked', null, '不可試聽'],
  ['preview.hlsNote', null, '此網址需要主播放器才能試聽，匯入後再試'],
  ['preview.more', { n: 5 }, '顯示更多（還有 5 筆）'],
  ['aiImport.lang.any', null, '不限'],
  ['aiImport.copied', null, '已複製，請貼到 AI 對話中。'],
  ['aiImport.copyFailed', null, '無法自動複製，已選取提示詞，請長按後選「拷貝」。'],
  ['aiImport.pasteFirst', null, '請先貼上 AI 的回覆。'],
  ['aiImport.cat.none', null, '不指定（未分類）'],
  ['aiImport.cat.new', null, '新增分類…'],
  ['aiImport.info.inputTruncated', { n: 5000 }, '輸入太長，只處理前 5000 行。'],
  ['aiImport.info.limit', { max: 30 }, LIMIT_HEAD + '略過。'],
  ['aiImport.info.limitOver', { max: 30, n: 2 }, LIMIT_HEAD + ' 2 筆略過。'],
  ['aiImport.info.noName', { n: 1 }, '有 1 筆沒有名稱，新電台暫用網址的主機名稱，匯入後可在「電台管理」改名。'],
  ['aiImport.info.noTest', null, '不會自動測試網址；可按 ▶ 試聽，或匯入後再確認。'],
  ['aiImport.summary.replace', { total: 3, kept: 1, fresh: 2 }, '取代後共 3 台：保留 1 台（與現有電台相同，沿用名稱、說明、最愛與隱藏狀態）、新增 2 台。'],
  ['aiImport.summary.dup', { n: 1 }, '；已存在略過 1 台。'],
  ['aiImport.count.bad', { n: 2 }, '2 筆網址不合規'],
  ['aiImport.count.dupBatch', { n: 1 }, '1 筆重複'],
  ['aiImport.count.exists', { n: 1 }, '1 台已在清單中'],
  ['aiImport.count.notes', { n: 3 }, '3 行說明文字'],
  ['aiImport.skipped.summary', { list: '2 筆網址不合規、1 筆重複' }, '略過 2 筆網址不合規、1 筆重複（點開看原因）'],
  ['aiImport.skipped.line', { line: '甲', reason: '網址太長' }, '甲：網址太長'],
  ['aiImport.skipped.moreBad', { n: 1 }, '…另有 1 筆不合規未列出'],
  ['aiImport.skipped.dupBatch', { n: 1 }, '同批重複的網址：1 筆已略過（只匯入第一次出現的）'],
  ['aiImport.skipped.notes', { n: 3 }, '已略過 3 行說明文字'],
];
function sectionTable() {
  const I18N = createRequire(import.meta.url)(path.join(repo, 'web', 'i18n.js'));
  for (const [key, vars, want] of CASES) eq(I18N.t(key, vars || undefined), want, key);
}

// ---------- 受測 web/、本機伺服器 ----------
const tmps = [], servers = [];
let browser = null, newCtx = null, FAKE_STATIONS = null, base = '';
function extractWeb(ref) {
  const ar = spawnSync('git', ['archive', '--format=tar', ref, 'web'], { cwd: repo, maxBuffer: 512 * 1024 * 1024 });
  if (ar.status !== 0) throw new Error(`讀不到版本 ${ref}：${String(ar.stderr || ar.error).trim()}`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lr-i18n-pvai-'));
  tmps.push(dir);
  const tar = spawnSync('tar', ['-xf', '-'], { cwd: dir, input: ar.stdout });
  if (tar.status !== 0) throw new Error(`解壓 ${ref} 失敗：${String(tar.stderr || tar.error).trim()}`);
  return path.join(dir, 'web');
}
const MIME = { '.html': 'text/html;charset=utf-8', '.js': 'text/javascript;charset=utf-8', '.css': 'text/css;charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
async function startSite(webRoot) {
  const root = path.resolve(webRoot);
  const server = http.createServer((req, res) => {
    const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const p = path.join(root, u.endsWith('/') ? u + 'index.html' : u);
    if (u === '/sw.js' || !p.startsWith(root + path.sep) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(fs.readFileSync(p));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  servers.push(server);
  base = `http://127.0.0.1:${server.address().port}`;
}

// ---------- 頁面工具 ----------
async function open({ seed = {}, stations = FAKE_STATIONS } = {}) {
  const ctx = await newCtx({ browser, base }, { w: 390, h: 844 });
  await ctx.route(u => !u.href.startsWith(base + '/') && u.protocol.startsWith('http'), r => r.abort());
  await ctx.addInitScript(data => {
    HTMLMediaElement.prototype.canPlayType = () => '';
    if (localStorage.getItem('__seeded2')) return;
    localStorage.setItem('__seeded2', '1');
    for (const k in data) localStorage.setItem('lr.' + k, JSON.stringify(data[k]));
  }, { tourDone: 1, settingsTipDone: 1, aiTipDone: 1, stations, ...seed });
  const page = await ctx.newPage();
  page.setDefaultTimeout(5000);
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto(base + '/'); await page.waitForTimeout(400);
  const close = async () => {
    eq(errs.join('；'), '', '沒有頁面錯誤');
    eq(await page.evaluate(() => (typeof I18N === 'object' && I18N.missing ? I18N.missing.join(',') : '')), '', '沒有缺少的字串鍵');
    await ctx.close();
  };
  return { page, close };
}
const text = (page, sel) => page.evaluate(s => document.querySelector(s).textContent, sel);
const texts = (page, sel) => page.evaluate(s => [...document.querySelectorAll(s)].map(e => e.textContent), sel);
const attr = (page, sel, name) => page.evaluate(([s, n]) => document.querySelector(s).getAttribute(n), [sel, name]);
async function openAi(page) {
  await page.click('#btnSettings'); await page.click('#btnAiImport');
  await page.waitForSelector('#dlgAI[open]');
}
async function aiPreview(page, content) {
  await openAi(page);
  await page.evaluate(v => { document.getElementById('aiPaste').value = v; }, content);
  await page.click('#btnAiPreview'); await page.waitForSelector('#dlgImport[open]');
}
async function jsonPreview(page, stations) {
  await page.click('#btnSettings'); await page.click('#btnBackup'); await page.click('#btnImportText');
  await page.evaluate(v => { document.getElementById('listText').value = v; }, JSON.stringify({ app: 'LeaRadio', type: 'station-list', version: 1, customStations: stations }));
  await page.click('#btnListTextGo'); await page.waitForSelector('#dlgImport[open]');
}
const station = (i, url = `https://stream.invalid/n${i}`) => ({ id: 'n' + i, name: '新台' + i, url });
const stubPreviewAudio = page => page.evaluate(() => {
  const el = document.getElementById('pvAudio'), get = el.getAttribute.bind(el);
  let src = null;
  window.__playError = '';
  Object.defineProperty(el, 'src', { configurable: true, get: () => src || '', set: v => { src = v; } });
  el.getAttribute = n => (n === 'src' ? src : get(n));
  el.play = () => (window.__playError ? Promise.reject(new DOMException('x', window.__playError)) : new Promise(() => {}));
  el.load = () => {}; el.pause = () => {};
});

// ---------- 第 2 段 ----------
async function sectionPreview() {
  const o = await open(); const { page } = o;
  await stubPreviewAudio(page);
  await jsonPreview(page, [station(1), station(2, 'https://192.168.1.1/live'), station(3, 'https://stream.invalid/live.m3u8')]);
  const row = i => `#impList li:nth-child(${i})`;
  const st = () => text(page, row(1) + ' .pvst');
  const btn = row(1) + ' .pvbtn';
  const fire = type => page.evaluate(t => document.getElementById('pvAudio').dispatchEvent(new Event(t)), type);
  eq(await attr(page, row(1) + ' .pvcb', 'aria-label'), '匯入 新台1', '勾選框 aria-label');
  eq(await attr(page, btn, 'aria-label'), '試聽 新台1', '試聽鈕 aria-label');
  eq(await text(page, row(2) + ' .pvst'), '不可試聽', '內網位址不可試聽');
  eq(await text(page, row(3) + ' .pvst'), '此網址需要主播放器才能試聽，匯入後再試', 'HLS 提示');
  await page.click(btn);
  eq(await st(), '連線中…', '連線中');
  eq(await attr(page, btn, 'aria-label'), '停止試聽 新台1', '停止試聽 aria-label');
  await fire('playing');
  eq(await st(), '播放中', '播放中');
  await fire('error');
  eq(await st(), '試聽失敗：無法連線或格式不支援', '連線錯誤');
  for (const [name, want] of [['NotAllowedError', '試聽失敗：瀏覽器不允許播放'], ['NotSupportedError', '試聽失敗：無法播放']]) {
    await page.evaluate(n => { window.__playError = n; }, name);
    await page.click(btn);
    await page.waitForFunction(() => document.querySelector('#impList li .pvst').classList.contains('bad'));
    eq(await st(), want, name);
  }
  await page.evaluate(() => {
    window.__playError = '';
    const real = window.setTimeout;
    window.setTimeout = (f, ms, ...a) => real(f, ms === 10000 ? 50 : ms, ...a);
  });
  await page.click(btn);
  await page.waitForFunction(() => document.querySelector('#impList li .pvst').classList.contains('bad'));
  eq(await st(), '試聽失敗：逾時（10 秒沒有開始播放）', '逾時');
  await o.close();
}

async function sectionMore() {
  const o = await open(); const { page } = o;
  await jsonPreview(page, Array.from({ length: 55 }, (_, i) => station(i + 1)));
  eq(await text(page, '#impMore'), '顯示更多（還有 5 筆）', '顯示更多');
  await o.close();
}

async function sectionAiDialog() {
  const o = await open(); const { page } = o;
  await openAi(page);
  eq(await text(page, '#aiLang option'), '不限', '語言第一項');
  await page.click('#btnAiPreview');
  eq(await text(page, '#aiCopyMsg'), '請先貼上 AI 的回覆。', '沒有貼上內容');
  await page.fill('#aiQuery', '爵士');
  const clip = good => page.evaluate(g => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { if (!g) throw new Error('denied'); } } }), good);
  await clip(true); await page.click('#btnAiCopy');
  eq(await text(page, '#aiCopyMsg'), '已複製，請貼到 AI 對話中。', '複製成功');
  await clip(false); await page.click('#btnAiCopy');
  eq(await text(page, '#aiCopyMsg'), '無法自動複製，已選取提示詞，請長按後選「拷貝」。', '複製失敗');
  await o.close();
}

const NO_TEST = '不會自動測試網址；可按 ▶ 試聽，或匯入後再確認。';
async function sectionAiSkips() {
  const o = await open(); const { page } = o;
  await aiPreview(page, [
    '新台甲 | https://stream.invalid/a',
    'https://stream.invalid/noname',
    'H台 | http://stream.invalid/h',
    '內網台 | https://192.168.1.1/live',
    '重複台 | https://stream.invalid/a',
    `已有台 | ${FAKE_STATIONS[0].url}`,
    '這是一行說明',
  ].join('\n'));
  eq(await text(page, '#btnImpCancel'), '取消', '取消鈕');
  const opts = await texts(page, '#impCat option');
  eq(opts[0], '不指定（未分類）', '分類第一項');
  eq(opts[opts.length - 1], '新增分類…', '分類最後一項');
  eq(await text(page, '#impAiNote'), '有 1 筆沒有名稱，新電台暫用網址的主機名稱，匯入後可在「電台管理」改名。' + NO_TEST, '說明（沒有名稱）');
  eq(await text(page, '#impSummary'), '將新增 2 台電台；已存在略過 1 台。', '合併摘要');
  eq(await text(page, '#impSkipSum'), '略過 2 筆網址不合規、1 筆重複、1 台已在清單中、1 行說明文字（點開看原因）', '略過摘要');
  const li = await texts(page, '#impSkipList li');
  const want = [
    'H台 | http://stream.invalid/h：網址是 http://（只接受 https）',
    '內網台 | https://192.168.1.1/live：內網、本機或純 IP 位址不接受',
    '同批重複的網址：1 筆已略過（只匯入第一次出現的）',
    '已略過 1 行說明文字',
  ];
  for (const w of want) ok(li.includes(w), `略過清單缺「${w}」，實際：${li.join(' / ')}`);
  await page.check('input[name=impMode][value=replace]');
  eq(await text(page, '#impSummary'), '取代後共 3 台：保留 1 台（與現有電台相同，沿用名稱、說明、最愛與隱藏狀態）、新增 2 台。', '取代摘要');
  const subs = await texts(page, '#impList .pvsub');
  ok(subs.includes('stream.invalid · 保留現有電台'), '保留現有電台標記，實際：' + subs.join(' / '));
  await o.close();
}

async function sectionAiLimits() {
  let o = await open(); let page = o.page;
  await aiPreview(page, Array.from({ length: 32 }, (_, i) => `台${i} | https://stream.invalid/l${i}`).join('\n'));
  eq(await text(page, '#impAiNote'), LIMIT_HEAD + ' 2 筆略過。' + NO_TEST, '超過上限');
  await o.close();
  o = await open(); page = o.page;
  const bad = Array.from({ length: 101 }, (_, i) => `壞${i} | http://stream.invalid/b${i}`);
  await aiPreview(page, ['好台 | https://stream.invalid/ok', ...bad, ...Array(5000).fill('')].join('\n'));
  eq(await text(page, '#impAiNote'), '輸入太長，只處理前 5000 行。' + NO_TEST, '輸入太長');
  const li = await texts(page, '#impSkipList li');
  eq(li[li.length - 1], '…另有 1 筆不合規未列出', '超過 100 筆不合規');
  await o.close();
}

let exitCode = 2;
try {
  if (!otherWeb) { sectionTable(); console.log(`  字串表：通過 ${pass}，失敗 ${fail}`); }
  const PW = process.env.LR_PW_DIR;
  if (!PW) console.log('  未設定 LR_PW_DIR：跳過頁面實測');
  else {
    const { chromium } = createRequire(path.join(path.resolve(PW), 'x.js'))('playwright-core');
    ({ newCtx, FAKE_STATIONS } = await import(pathToFileURL(path.join(repo, 'tools', 'tests', 'visual-annotation', 'lib.mjs')).href));
    const webRoot = process.env.LR_WEB_REF ? extractWeb(process.env.LR_WEB_REF) : (process.env.LR_WEB_ROOT || path.join(repo, 'web'));
    const chrome = process.env.LR_CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find(p => fs.existsSync(p));
    browser = await chromium.launch({ headless: true, ...(chrome ? { executablePath: chrome } : {}) });
    await startSite(webRoot);
    console.log(`preview-ai-text：受測 ${process.env.LR_WEB_REF || webRoot}`);
    for (const [name, fn] of [['預覽試聽', sectionPreview], ['顯示更多', sectionMore], ['AI 視窗', sectionAiDialog], ['AI 匯入預覽與略過', sectionAiSkips], ['AI 上限', sectionAiLimits]]) {
      const p0 = pass, f0 = fail;
      try { await fn(); } catch (e) { fail++; console.log(`  失敗 ${name} 中斷：${String(e && e.message || e).split('\n').slice(0, 6).join('\n    ')}`); for (const c of browser.contexts()) await c.close(); }
      console.log(`  ${name}：通過 ${pass - p0}，失敗 ${fail - f0}`);
    }
  }
  if (pass + fail) exitCode = fail ? 1 : 0;
  else console.error('沒有執行任何檢查：設了 LR_WEB_REF／LR_WEB_ROOT 時只跑頁面實測，必須同時設定 LR_PW_DIR。');
} catch (e) {
  console.error('環境不足或執行失敗：' + String(e && e.message || e));
} finally {
  if (browser) await browser.close();
  for (const s of servers) { s.closeAllConnections?.(); await new Promise(r => s.close(r)); }
  for (const d of tmps) fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
console.log(`\npreview-ai-text：共 ${pass + fail} 項檢查：通過 ${pass}，失敗 ${fail}（${((Date.now() - T0) / 1000).toFixed(1)} 秒）`);
process.exit(exitCode);
