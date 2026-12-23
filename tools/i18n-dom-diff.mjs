#!/usr/bin/env node
// 多國語言化畫面比對：node tools/i18n-dom-diff.mjs [--baseline <git 參照>] [--current <web 目錄>] [--only 狀態,...] [--widths 323,375] [--jobs N] [--list] [--verbose]
// 把基準版本的 web/（git archive）與目前的 web/ 各開一個本機靜態伺服器，用同一組合成資料打開各個畫面，
// 比對整頁 innerText、各元素的直屬文字、aria-label／placeholder／title，以及各寬度下元素的 getBoundingClientRect（取整數）。
// 需要 Chrome／Edge（LR_CHROME 可指定）與 playwright-core（LR_PW_DIR；沒設就暫時安裝到暫存目錄，結束時刪除）。
// 結束碼：0 完全相同；1 有差異；2 環境不足、用法錯誤或畫面打不開。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const T0 = Date.now();
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const isWin = process.platform === 'win32';
const argv = process.argv.slice(2);
const OPTS = ['--baseline', '--current', '--only', '--widths', '--jobs'];
const val = n => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const bad = m => { console.error('用法錯誤：' + m); process.exit(2); };
for (let i = 0; i < argv.length; i++) {
  if (OPTS.includes(argv[i])) { if (!argv[i + 1] || argv[i + 1].startsWith('--')) bad(argv[i] + ' 需要值'); i++; }
  else if (argv[i] !== '--list' && argv[i] !== '--verbose') bad('未知參數 ' + argv[i]);
}
const verbose = argv.includes('--verbose');
const baseline = val('--baseline') || '0aef558';
const curWeb = path.resolve(val('--current') || path.join(repo, 'web'));
const WIDTHS = (val('--widths') || '323,375,390,430').split(',').map(Number);
const JOBS = Number(val('--jobs') || 1);
if (WIDTHS.some(w => !Number.isInteger(w) || w < 200 || w > 2000)) bad('--widths 需為 200～2000 的整數，用逗號分隔');
if (!Number.isInteger(JOBS) || JOBS < 1 || JOBS > 8) bad('--jobs 需為 1～8 的整數');
const HEIGHT = 844;
const FIXED_TIME = Date.parse('2026-06-15T02:00:00Z');
const RANDOM_SEED = 20260615;
const EXCLUDED_TEXT = ['#diag', '#log'];
const MAX_PRINT = 200;

const ts = JSON.stringify(FIXED_TIME);
const GROUPS = [{ id: 'g_news', name: '新聞', icon: 'news' }, { id: 'g_music', name: '音樂', icon: 'note' }];
const STATIONS = [
  { id: 's1', group: 'g_news', name: '合成新聞台', url: 'https://radio.example.org/news.mp3', desc: '整點新聞' },
  { id: 's2', group: 'g_news', name: '合成談話台', url: 'https://radio.example.org/talk.aac' },
  { id: 's3', group: 'g_music', name: '合成爵士台', url: 'https://radio.example.org/jazz/index.m3u8' },
  { id: 's4', group: 'g_music', name: 'Synthetic Classic FM', url: 'https://radio.example.org/classic.mp3' },
  { id: 's5', group: '自訂', name: '未分類測試台', url: 'https://radio.example.org/misc.mp3' },
];
const IMPORT_JSON = JSON.stringify({ app: 'LeaRadio', type: 'station-list', version: 1,
  customGroups: [{ id: 'g_imp', name: '匯入分類', icon: 'globe' }],
  customStations: [{ id: 'j1', group: 'g_imp', name: '匯入測試台', url: 'https://import.example.org/a.mp3' }, { id: 'j2', group: '', name: '合成新聞台', url: 'https://radio.example.org/news.mp3' }] });
const AI_TEXT = ['以下是 AI 找到的電台：', '1. 合成一台 | https://ai1.example.org/live.mp3', '2. 合成二台｜https://ai2.example.org/hls/index.m3u8',
  'https://noname.example.org/s', '不安全台 | http://insecure.example.org/s', '內網台 | https://192.168.1.20/s', '以上僅供參考。'].join('\n');

function seedFor(o = {}) {
  const s = {
    'lr.migratedB': '1', 'lr.firstUse': ts, 'lr.lastActiveAt': ts,
    'lr.stations': JSON.stringify(o.stations || STATIONS), 'lr.customGroups': JSON.stringify(o.groups || GROUPS),
    'lr.favs': JSON.stringify(o.stations ? [] : ['s3']),
    'lr.tourDone': ts, 'lr.aiTipDone': ts, 'lr.settingsTipDone': ts,
  };
  if (o.advanced) s['lr.advanced'] = 'true';
  for (const k of o.unset || []) delete s['lr.' + k];
  return s;
}

const openSettings = async p => { await p.click('#btnSettings'); await p.waitForSelector('#dlgSettings[open]'); };
const viaSettings = (btn, dlg) => async p => { await openSettings(p); await p.click(btn); await p.waitForSelector(dlg + '[open]'); };
const openListText = async p => { await openSettings(p); await p.click('#btnBackup'); await p.click('#btnImportText'); await p.waitForSelector('#dlgListText[open]'); };
const tourAt = (stage, n) => async p => {
  await p.waitForFunction(() => window.LRTour && LRTour.state().active && LRTour.state().phase === 'done');
  for (let i = 0; i < n; i++) await p.evaluate(() => LRTour.advance());
  await p.waitForFunction(s => { const t = LRTour.state(); return t.active && t.stage === s && t.phase === 'done'; }, stage);
};
const hintAt = n => async p => {
  await openSettings(p);
  for (let i = 1; i <= n; i++) {
    await p.waitForSelector(`#dlgSettings .lrt-sh[data-page="${i}"][data-phase="done"]`);
    if (i < n) await p.click('#dlgSettings .lrt-sh .lrt-ok');
  }
};
const EMPTY = { stations: [], groups: [] };
const STATES = [
  { id: 'home', name: '首頁', run: p => p.waitForSelector('#tabList li') },
  { id: 'sleep', name: '定時停止選單', run: async p => { await p.click('#btnSleep'); await p.waitForSelector('#sleepPop:not([hidden])'); } },
  { id: 'empty', name: '空白狀態', seed: EMPTY, run: p => p.waitForSelector('#emptyState:not([hidden])') },
  { id: 'settings', name: '設定', run: openSettings },
  { id: 'settings-reset', name: '設定／重設', run: async p => { await openSettings(p); await p.click('#btnReset'); await p.waitForSelector('#resetMenu:not([hidden])'); } },
  { id: 'settings-backup', name: '設定／清單備份', run: async p => { await openSettings(p); await p.click('#btnBackup'); await p.waitForSelector('#backupMenu:not([hidden])'); } },
  { id: 'settings-diag', name: '設定／即時診斷（進階）', seed: { advanced: true }, run: async p => { await openSettings(p); await p.click('#segs [data-pane="diag"]'); await p.waitForSelector('#paneDiag:not([hidden])'); } },
  { id: 'settings-log', name: '設定／事件記錄（進階）', seed: { advanced: true }, run: async p => { await openSettings(p); await p.click('#segs [data-pane="log"]'); await p.waitForSelector('#paneLog:not([hidden])'); } },
  { id: 'add', name: '新增電台', run: async p => { await p.click('#btnAdd'); await p.waitForSelector('#dlgAdd[open]'); } },
  { id: 'manage', name: '電台管理', run: viaSettings('#btnManage', '#dlgManage') },
  { id: 'groups', name: '分類（顯示分類）', run: viaSettings('#btnGroupPick', '#dlgGroupPick') },
  { id: 'group-edit', name: '分類（編輯）', run: async p => { await viaSettings('#btnGroupPick', '#dlgGroupPick')(p); await p.click('#groupPickList .textbtn'); await p.waitForSelector('#dlgCG[open]'); } },
  { id: 'group-new', name: '分類（新增）', run: async p => { await viaSettings('#btnGroupPick', '#dlgGroupPick')(p); await p.click('#btnCgAdd'); await p.waitForSelector('#dlgCG[open]'); } },
  { id: 'list-text', name: '貼上文字匯入', run: openListText },
  { id: 'import-preview', name: '匯入預覽（清單文字）', run: async p => { await openListText(p); await p.fill('#listText', IMPORT_JSON); await p.click('#btnListTextGo'); await p.waitForSelector('#dlgImport[open]'); } },
  { id: 'ai', name: 'AI 搜尋', run: viaSettings('#btnAiImport', '#dlgAI') },
  { id: 'ai-query', name: 'AI 搜尋（已輸入需求）', run: async p => { await viaSettings('#btnAiImport', '#dlgAI')(p); await p.fill('#aiQuery', '台灣的爵士電台'); await p.selectOption('#aiLang', 'Japanese'); } },
  { id: 'ai-preview', name: '匯入預覽（AI）', run: async p => { await viaSettings('#btnAiImport', '#dlgAI')(p); await p.fill('#aiPaste', AI_TEXT); await p.click('#btnAiPreview'); await p.waitForSelector('#dlgImport[open]'); } },
  { id: 'ai-preview-newcat', name: '匯入預覽（AI，新增分類）', run: async p => { await viaSettings('#btnAiImport', '#dlgAI')(p); await p.fill('#aiPaste', AI_TEXT); await p.click('#btnAiPreview'); await p.waitForSelector('#dlgImport[open]'); await p.selectOption('#impCat', '@new'); await p.waitForSelector('#impCatNew:not([hidden])'); } },
  { id: 'tour-1', name: '首次導覽 1／3', seed: { ...EMPTY, unset: ['tourDone', 'aiTipDone'] }, run: tourAt('a', 0) },
  { id: 'tour-2', name: '首次導覽 2／3', seed: { ...EMPTY, unset: ['tourDone', 'aiTipDone'] }, run: tourAt('a2a', 1) },
  { id: 'tour-3', name: '首次導覽 3／3', seed: { ...EMPTY, unset: ['tourDone', 'aiTipDone'] }, run: tourAt('a2b', 2) },
  ...[2, 3].map(n => ({ id: 'tour-replay-' + n, name: `重新導覽 ${n}／3（已有電台，純文字卡片）`, run: async p => { await p.waitForTimeout(1200); await p.evaluate(i => LRTour.start({ force: true, replay: true, idx: i }), n - 1); await tourAt(n === 2 ? 'a2a' : 'a2b', 0)(p); } })),
  { id: 'tour-returning',name: '導覽（已有電台，1 頁）', seed: { unset: ['tourDone'] }, run: tourAt('a', 0) },
  ...[1, 2, 3, 4, 5, 6, 7].map(n => ({ id: 'settings-tour-' + n, name: `設定導覽 ${n}／7`, seed: { unset: ['settingsTipDone'] }, run: hintAt(n) })),
  { id: 'contact', name: '留言表單', run: viaSettings('#btnContact', '#dlgContact') },
  { id: 'about', name: '版權說明', run: viaSettings('#btnAbout', '#dlgAbout') },
  { id: 'install', name: '加入主畫面', run: viaSettings('#btnInstall', '#dlgInstall') },
  { id: 'intro', name: '關於 LeaRadio', run: viaSettings('#btnIntro', '#dlgIntro') },
];
if (argv.includes('--list')) { for (const s of STATES) console.log(s.id.padEnd(18) + s.name); process.exit(0); }
const only = val('--only') ? val('--only').split(',').map(s => s.trim()).filter(Boolean) : null;
const states = only ? STATES.filter(s => only.some(o => s.id === o || s.id.startsWith(o + '-'))) : STATES;
if (!states.length) bad('--only 沒有符合的狀態（用 --list 查看）');
if (!fs.existsSync(path.join(curWeb, 'index.html'))) bad('目前的 web 目錄沒有 index.html：' + curWeb);

function findChrome() {
  return [process.env.LR_CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe'),
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => p && fs.existsSync(p));
}

function untar(buf, dest) {
  let off = 0, longName = null, n = 0;
  while (off + 512 <= buf.length) {
    const h = buf.subarray(off, off + 512);
    if (h.every(b => b === 0)) break;
    const str = (s, l) => h.subarray(s, s + l).toString('utf8').replace(/\0[\s\S]*$/, '');
    const size = parseInt(str(124, 12).trim() || '0', 8);
    const type = h[156] ? String.fromCharCode(h[156]) : '0';
    const prefix = str(345, 155);
    const name = longName || (prefix ? prefix + '/' : '') + str(0, 100);
    const body = buf.subarray(off + 512, off + 512 + size);
    off += 512 + Math.ceil(size / 512) * 512;
    longName = null;
    if (type === 'x') { const m = /\d+ path=([^\n]*)\n/.exec(body.toString('utf8')); if (m) longName = m[1]; continue; }
    if (type === 'L') { longName = body.toString('utf8').replace(/\0[\s\S]*$/, ''); continue; }
    if (type !== '0' && type !== '5') continue;
    const out = path.resolve(dest, name);
    if (!out.startsWith(path.resolve(dest) + path.sep)) throw new Error('壓縮檔路徑不安全：' + name);
    if (type === '5') fs.mkdirSync(out, { recursive: true });
    else { fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, body); n++; }
  }
  return n;
}

const MIME = { '.html': 'text/html;charset=utf-8', '.js': 'text/javascript;charset=utf-8', '.css': 'text/css;charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain;charset=utf-8' };
async function serve(root) {
  const server = http.createServer((req, res) => {
    const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let p = path.join(root, u.endsWith('/') ? u + 'index.html' : u);
    if (!p.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
    if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
    if (!fs.existsSync(p)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(fs.readFileSync(p));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return { origin: `http://127.0.0.1:${server.address().port}`, close: () => new Promise(r => { server.closeAllConnections?.(); server.close(() => r()); }) };
}

const appVersion = dir => { try { return (/const APP_VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(dir, 'app.js'), 'utf8')) || [])[1] || null; } catch { return null; } };

function initPage({ seed, rnd }) {
  if (!sessionStorage.getItem('__lrSeeded')) { sessionStorage.setItem('__lrSeeded', '1'); localStorage.clear(); for (const k in seed) localStorage.setItem(k, seed[k]); }
  let a = rnd >>> 0;
  Math.random = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  addEventListener('beforeinstallprompt', e => e.stopImmediatePropagation(), true);
  document.addEventListener('DOMContentLoaded', () => {
    const s = document.createElement('style');
    s.textContent = '*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition-duration:0s!important;transition-delay:0s!important;caret-color:transparent!important}';
    document.head.appendChild(s);
  });
}

async function settle() {
  await document.fonts.ready;
  for (const a of document.getAnimations()) { try { a.finish(); } catch { a.cancel(); } }
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
}

function collect(excluded) {
  for (const sel of excluded) document.querySelectorAll(sel).forEach(e => { e.textContent = '〔已排除〕'; });
  const keyOf = el => {
    const parts = [];
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      if (e.id) { parts.unshift('#' + e.id); break; }
      const tag = e.tagName.toLowerCase();
      if (tag === 'body' || tag === 'html') { parts.unshift(tag); break; }
      const cls = (e.getAttribute('class') || '').trim();
      let k = 1;
      for (let s = e.previousElementSibling; s; s = s.previousElementSibling) if (s.tagName === e.tagName && (s.getAttribute('class') || '').trim() === cls) k++;
      parts.unshift(tag + (cls ? '.' + cls.split(/\s+/).join('.') : '') + (k > 1 ? `:nth(${k})` : ''));
    }
    return parts.join(' > ');
  };
  const attrs = {}, own = {}, rects = {};
  // 只包文字用的 <span data-i18n> 應與外層樣式相同，否則在它的文字後加記號（顏色、字型改動不一定反映在位置上）
  const isWrap = e => e.matches('label.field > span[data-i18n]:first-child, .trap > label > span[data-i18n]:first-child, #palettes > button > span[data-i18n], #ctDone > p.hint > span[data-i18n], #dlgInstall > form > p.hint > span[data-i18n]');
  const wrapMark = e => {
    const a = getComputedStyle(e), b = getComputedStyle(e.parentElement);
    const same = (a.display === 'inline' || (/flex|grid/.test(b.display) && a.display === 'block')) && a.margin === '0px' && a.padding === '0px' && ['font', 'color', 'letterSpacing', 'textTransform', 'visibility', 'opacity'].every(k => k === 'opacity' ? a[k] === '1' : a[k] === b[k]);
    return same ? '' : '〔span 樣式不同〕';
  };
  for (const e of document.querySelectorAll('*')) {
    const tag = e.tagName.toLowerCase();
    for (const a of ['aria-label', 'placeholder', 'title']) if (e.hasAttribute(a)) attrs[keyOf(e) + ' @' + a] = e.getAttribute(a);
    if (tag === 'script' || tag === 'style') continue;
    const t = [...e.childNodes].map(n => n.nodeType === 3 ? n.nodeValue : '').join('').replace(/\s+/g, ' ').trim();
    const mark = isWrap(e) ? wrapMark(e) : '';
    if (t || mark) own[keyOf(e) + ' 文字'] = t + mark;
  }
  const open = [...document.querySelectorAll('dialog[open]')];
  const roots = open.length ? [open[open.length - 1], ...document.querySelectorAll('.lrt-root, #toast')] : [document.body];
  for (const r of roots) for (const e of [r, ...r.querySelectorAll('*')]) {
    if (e.closest('svg') && e.tagName.toLowerCase() !== 'svg') continue;
    if (!e.getClientRects().length) continue;
    const b = e.getBoundingClientRect();
    rects[keyOf(e)] = [b.x, b.y, b.width, b.height].map(Math.round).join(',');
  }
  return { text: document.body.innerText, title: document.title, attrs, own, rects, scroll: Math.round(scrollY) };
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lr-domdiff-'));
process.env.TEMP = process.env.TMP = process.env.TMPDIR = tmp;
let browser = null, servers = [], cleaned = false;
function sweep() {
  if (isWin) {
    const ps = `Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and $_.CommandLine.Contains('${tmp.replace(/'/g, "''")}') -and $_.ProcessId -ne ${process.pid} } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`;
    spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', ps], { stdio: 'ignore' });
  } else spawnSync('pkill', ['-9', '-f', tmp], { stdio: 'ignore' });
}
async function cleanup() {
  if (cleaned) return; cleaned = true;
  try { if (browser) await browser.close(); } catch { /* 已關閉 */ }
  for (const s of servers) { try { await s.close(); } catch { /* 已關閉 */ } }
  sweep();
  try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch (e) { console.error('警告：無法刪除暫存目錄 ' + tmp + '：' + e.message); }
}
for (const sig of ['SIGINT', 'SIGTERM', 'SIGBREAK']) process.on(sig, () => { console.error(`收到 ${sig}，清理中…`); cleanup().finally(() => process.exit(130)); });

let exitCode = 2;
try {
  const chrome = findChrome();
  if (!chrome) throw new Error('環境不足：找不到 Chrome／Edge，請用 LR_CHROME=<執行檔路徑> 指定');
  let pwDir = process.env.LR_PW_DIR && path.resolve(process.env.LR_PW_DIR);
  if (pwDir) { if (!fs.existsSync(path.join(pwDir, 'node_modules', 'playwright-core'))) throw new Error('環境不足：LR_PW_DIR 內沒有 node_modules/playwright-core：' + pwDir); }
  else {
    pwDir = path.join(tmp, 'pw'); fs.mkdirSync(pwDir);
    fs.writeFileSync(path.join(pwDir, 'package.json'), '{"name":"lr-domdiff-pw","private":true}');
    console.log('playwright-core：暫時安裝到 ' + pwDir + '（結束時刪除；需要連到 npm registry）');
    const npm = isWin ? 'npm.cmd' : 'npm';
    const r = spawnSync(isWin ? 'cmd' : npm, [...(isWin ? ['/c', npm] : []), 'install', 'playwright-core', '--no-audit', '--no-fund', '--silent'], { cwd: pwDir, encoding: 'utf8', timeout: 180000, env: { ...process.env, npm_config_cache: path.join(tmp, 'npm-cache') } });
    if (r.status !== 0) throw new Error('環境不足：npm install playwright-core 失敗（或改設 LR_PW_DIR）：' + String(r.stderr || r.error || '').slice(0, 400));
  }
  const { chromium } = createRequire(path.join(pwDir, 'x.js'))('playwright-core');

  const ar = spawnSync('git', ['archive', '--format=tar', baseline, 'web'], { cwd: repo, maxBuffer: 512 * 1024 * 1024 });
  if (ar.status !== 0) throw new Error(`讀不到基準版本 ${baseline}：` + String(ar.stderr || ar.error).trim());
  const baseRoot = path.join(tmp, 'base');
  untar(ar.stdout, baseRoot);
  const baseWeb = path.join(baseRoot, 'web');
  if (!fs.existsSync(path.join(baseWeb, 'index.html'))) throw new Error(`基準版本 ${baseline} 沒有 web/index.html`);
  const ver = { base: appVersion(baseWeb), cur: appVersion(curWeb) };

  const sides = { base: await serve(baseWeb), cur: await serve(curWeb) };
  servers = Object.values(sides);
  browser = await chromium.launch({ executablePath: chrome, headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  console.log(`i18n-dom-diff：基準 ${baseline}（${ver.base}）對 目前 ${path.relative(repo, curWeb) || curWeb}（${ver.cur}）；${states.length} 個狀態 × 寬度 ${WIDTHS.join('/')}`);

  const capture = async (side, state, width) => {
    const ctx = await browser.newContext({ viewport: { width, height: HEIGHT }, serviceWorkers: 'block', reducedMotion: 'reduce', colorScheme: 'light', locale: 'zh-TW', timezoneId: 'Asia/Taipei' });
    try {
      const origin = sides[side].origin;
      await ctx.route(u => !u.href.startsWith(origin + '/'), r => r.abort());
      await ctx.clock.setFixedTime(FIXED_TIME);
      await ctx.addInitScript(initPage, { seed: seedFor(state.seed), rnd: RANDOM_SEED });
      const page = await ctx.newPage();
      page.setDefaultTimeout(15000);
      const errs = [];
      page.on('pageerror', e => errs.push(String(e.message || e)));
      await page.goto(origin + '/', { waitUntil: 'load' });
      await page.evaluate(settle);
      await state.run(page);
      await page.evaluate(settle);
      const snap = await page.evaluate(collect, EXCLUDED_TEXT);
      snap.errors = errs;
      return snap;
    } catch (e) { return { failed: String(e.message || e).split('\n')[0] }; }
    finally { await ctx.close().catch(() => {}); }
  };

  const norm = (v, side) => (ver[side] && typeof v === 'string') ? v.split(ver[side]).join('{APP_VERSION}') : v;
  const diffs = [], problems = [];
  let compared = { text: 0, attrs: 0, rects: 0 };
  const add = (state, width, kind, sel, b, c) => diffs.push({ state: state.name, width, kind, sel, base: b, cur: c });
  const cmpMap = (state, width, kind, a, b) => {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      compared[kind === '位置' ? 'rects' : 'attrs']++;
      if (a[k] !== b[k]) add(state, width, kind, k, a[k] ?? '（不存在）', b[k] ?? '（不存在）');
    }
  };
  const normMap = (m, side) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, norm(v, side)]));
  const tasks = states.flatMap(s => WIDTHS.map(w => ({ s, w })));
  let next = 0, done = 0;
  await Promise.all(Array.from({ length: Math.min(JOBS, tasks.length) }, async () => {
    while (next < tasks.length) {
      const { s, w } = tasks[next++];
      const t1 = Date.now();
      const [b, c] = await Promise.all([capture('base', s, w), capture('cur', s, w)]);
      done++;
      if (verbose) console.log(`  [${done}/${tasks.length}] ${s.id} ${w}px ${((Date.now() - t1) / 1000).toFixed(1)}s`);
      if (b.failed && c.failed) { problems.push(`${s.name} ${w}px：兩邊都打不開（${b.failed}）`); continue; }
      if (b.failed || c.failed) { add(s, w, '打不開', '（整個狀態）', b.failed || '可開啟', c.failed || '可開啟'); continue; }
      const bl = norm(b.text, 'base').split('\n'), cl = norm(c.text, 'cur').split('\n');
      compared.text++;
      let i = 0; while (i < bl.length && i < cl.length && bl[i] === cl[i]) i++;
      let jb = bl.length - 1, jc = cl.length - 1; while (jb >= i && jc >= i && bl[jb] === cl[jc]) { jb--; jc--; }
      for (let k = 0; i + k <= Math.max(jb, jc); k++) {
        const x = i + k <= jb ? bl[i + k] : '（無此行）', y = i + k <= jc ? cl[i + k] : '（無此行）';
        add(s, w, 'innerText', `第 ${i + k + 1} 行`, x, y);
      }
      if (norm(b.title, 'base') !== norm(c.title, 'cur')) add(s, w, '標題', 'document.title', b.title, c.title);
      cmpMap(s, w, '屬性', normMap(b.attrs, 'base'), normMap(c.attrs, 'cur'));
      cmpMap(s, w, '文字', normMap(b.own, 'base'), normMap(c.own, 'cur'));
      cmpMap(s, w, '位置', b.rects, c.rects);
      if (b.scroll !== c.scroll) add(s, w, '位置', 'window.scrollY', b.scroll, c.scroll);
      const be = b.errors.join(' | '), ce = c.errors.join(' | ');
      if (be !== ce) add(s, w, '頁面錯誤', 'pageerror', be || '（無）', ce || '（無）');
    }
  }));

  const groups = new Map();
  for (const d of diffs) {
    const key = JSON.stringify([d.kind, d.sel, d.base, d.cur]);
    if (!groups.has(key)) groups.set(key, { ...d, states: new Set(), widths: new Set() });
    const g = groups.get(key); g.states.add(d.state); g.widths.add(d.width);
  }
  const cut = v => { const s = String(v); return s.length > 300 ? s.slice(0, 300) + '…' : s; };
  let printed = 0;
  for (const g of groups.values()) {
    if (printed++ >= MAX_PRINT) break;
    console.log(`差異 [${[...g.states].join('、')}] 寬度 ${[...g.widths].sort((x, y) => x - y).join('/')}px ${g.kind} ${g.sel}\n    基準：${cut(g.base)}\n    目前：${cut(g.cur)}`);
  }
  if (groups.size > MAX_PRINT) console.log(`…另有 ${groups.size - MAX_PRINT} 筆差異未列出`);
  for (const p of problems) console.error('打不開：' + p);
  const secs = ((Date.now() - T0) / 1000).toFixed(1);
  const stat = `${states.length} 個狀態 × ${WIDTHS.length} 種寬度，比對 innerText ${compared.text} 頁、屬性與文字 ${compared.attrs} 項、位置 ${compared.rects} 項，耗時 ${secs} 秒`;
  if (problems.length) { console.error(`i18n-dom-diff 無法完成：${problems.length} 個畫面兩邊都打不開；${stat}`); exitCode = 2; }
  else if (groups.size) { console.log(`i18n-dom-diff 失敗：${groups.size} 筆差異（${diffs.length} 筆原始）；${stat}`); exitCode = 1; }
  else { console.log(`i18n-dom-diff 通過：畫面完全相同（${ver.base} 與 ${ver.cur} 的版本字串已正規化）；${stat}`); exitCode = 0; }
} catch (e) {
  console.error('執行錯誤：' + (e && e.message || e));
  exitCode = 2;
} finally {
  await cleanup();
}
process.exit(exitCode);
