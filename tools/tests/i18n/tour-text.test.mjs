// 導覽與表單 label 的文字實測（批 7）：node tools/tests/i18n/tour-text.test.mjs
// 第 1 段：v181 原文逐字寫死，與字串表比對。第 2 段：本機頁面實際打開首次導覽、重新導覽、橫向、設定導覽與表單 label，
// 逐字比對畫面文字，並確認字串表的值含標記時只當文字顯示（不會變成元素）。
// 第 2 段需 LR_PW_DIR（含 node_modules/playwright-core）與本機 Chrome／Edge（LR_CHROME 可指定）；沒設只跑第 1 段。
// LR_WEB_ROOT=<web 目錄> 或 LR_WEB_REF=<git 參照> 可改受測版本（此時只跑第 2 段的文字比對）。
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
const same = (a, b, m) => eq(JSON.stringify(a), JSON.stringify(b), m);
const otherWeb = !!(process.env.LR_WEB_REF || process.env.LR_WEB_ROOT);

const ITEMS = [['定時停止', '到時間自動停止'], ['深色／淺色', '切換外觀'], ['分類版面', '直排或橫排切換'], ['設定', '匯入、配色、備份']];
const STEPS = ['輸入主題', '複製提示詞，貼到其他對話 AI 進行搜尋', '複製貼上結果，完成匯入'];
const TIP = '提醒：分類可以自己新增';
const AI_WHERE = '設定 → AI 搜尋', ADD_WHERE = '「手動新增」或「＋ 新增電台」';
const ADD_BODY = '輸入電台名稱與 https:// 串流網址，就能手動新增電台。';
const REPLAY = '之後可在「設定」的「？」重新導覽';
const SET_PAGES = [
  ['lang', '語言', '切換語言會重新載入頁面，並停止播放。'],   // v194 新增
  ['groups', '顯示分類', '決定首頁要顯示哪些分類，也能新增、編輯或刪除分類。關掉的分類，電台不會被刪除。'],
  ['manage', '電台管理', '點名稱編輯電台，也能隱藏或移除。隱藏隨時能再打開，移除後可立即復原。'],
  ['install', '加入主畫面', '把 LeaRadio 放到手機主畫面，像 App 一樣開啟；點一下可安裝或查看教學。'],
  [null, 'AI 搜尋', null],
  ['reset', '重設', '恢復預設排序，或一次清空所有電台與分類。清空前會確認，也能復原。'],
  ['backup', '清單備份', '把電台清單匯出成檔案備份，或從檔案、文字匯入。換手機或重裝時用。'],
];
const LABELS = [
  ['selEngine', 'settings.engine.label', 'HLS 播放引擎'], ['ctName', 'feedback.name.label', '姓名'], ['ctMsg', 'feedback.message.label', '留言'],
  ['ctWeb', 'feedback.website.label', '網站'], ['cgName', 'group.name.label', '名稱（最多 10 字）'], ['addName', 'add.name.label', '名稱'],
  ['addUrl', 'add.url.label', '串流網址'], ['addDesc', 'add.desc.label', '說明（選填）'], ['addGroup', 'add.group.label', '分類'],
  ['aiLang', 'aiImport.lang.label', '語言'], ['aiRegion', 'aiImport.region.label', '地區'], ['aiGenre', 'aiImport.genre.label', '類型'],
  ['impCat', 'import.cat.label', '分類（選填）'], ['impCatName', 'import.catName.label', '新分類名稱（最多 10 字）'],
];

// ---------- 第 1 段：字串表 ----------
function sectionTable() {
  const I18N = createRequire(import.meta.url)(path.join(repo, 'web', 'i18n.js'));
  const cases = [
    ['tour.aria', null, '功能導覽'], ['common.next', null, '下一步'], ['common.gotIt', null, '知道了'], ['tour.replayHint', null, REPLAY],
    ...['sleep', 'theme', 'layout'].flatMap((k, i) => [[`tour.items.${k}.title`, null, ITEMS[i][0]], [`tour.items.${k}.sub`, null, ITEMS[i][1]]]),
    ['settings.title', null, '設定'], ['tour.items.settings.sub', null, ITEMS[3][1]],
    ['aiImport.search', null, 'AI 搜尋'], ['empty.add', null, '手動新增'],
    ...STEPS.map((s, i) => [`tour.ai.step${i + 1}`, null, s]),
    ['tour.ai.tip', null, TIP], ['tour.ai.where', null, AI_WHERE], ['tour.add.where', null, ADD_WHERE], ['tour.add.body', null, ADD_BODY],
    ['tour.where', { place: AI_WHERE }, '位置：' + AI_WHERE],
    ['tour.tipWhere', { tip: TIP, place: AI_WHERE }, TIP + '　·　位置：' + AI_WHERE],
    ['settingsTour.aria', null, '設定說明'],
    ...SET_PAGES.filter(p => p[0]).flatMap(([k, title, body]) => [[k === 'lang' ? 'settings.lang.aria' : `settings.${k}`, null, title], [`settingsTour.${k}.body`, null, body]]),
    ...LABELS.map(([, key, want]) => [key, null, want]),
  ];
  for (const [key, vars, want] of cases) eq(I18N.t(key, vars || undefined), want, key);
}

// ---------- 受測 web/、本機伺服器 ----------
const tmps = [], servers = [];
let browser = null, newCtx = null, base = '';
function extractWeb(ref) {
  const ar = spawnSync('git', ['archive', '--format=tar', ref, 'web'], { cwd: repo, maxBuffer: 512 * 1024 * 1024 });
  if (ar.status !== 0) throw new Error(`讀不到版本 ${ref}：${String(ar.stderr || ar.error).trim()}`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lr-i18n-tour-'));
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
async function open({ w = 390, h = 844, stations = false, flags = {}, patch } = {}) {
  const ctx = await newCtx({ browser, base }, { w, h, reduce: true, stations });
  await ctx.route(u => !u.href.startsWith(base + '/') && u.protocol.startsWith('http'), r => r.abort());
  if (patch) await ctx.route(base + '/i18n.js', async r => {
    const res = await r.fetch();
    await r.fulfill({ response: res, body: (await res.text()) + `\nObject.assign(window.LRI18N.STR['zh-Hant'], ${JSON.stringify(patch)});\n` });
  });
  await ctx.addInitScript(data => {
    if (localStorage.getItem('__seeded2')) return;
    localStorage.setItem('__seeded2', '1');
    for (const k in data) localStorage.setItem('lr.' + k, JSON.stringify(data[k]));
  }, flags);
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto(base + '/'); await page.waitForTimeout(300);
  const close = async () => {
    eq(errs.join('；'), '', '沒有頁面錯誤');
    eq(await page.evaluate(() => (typeof I18N === 'object' && I18N.missing ? I18N.missing.join(',') : '')), '', '沒有缺少的字串鍵');
    await ctx.close();
  };
  return { page, close };
}
const texts = (page, sel) => page.evaluate(s => [...document.querySelectorAll(s)].map(e => e.textContent), sel);
const attr = (page, sel, name) => page.evaluate(([s, n]) => document.querySelector(s).getAttribute(n), [sel, name]);
const stage = (page, name) => page.waitForFunction(n => { const s = window.LRTour && LRTour.state(); return s && s.active && s.stage === n && s.phase === 'done'; }, name);
const next = page => page.evaluate(() => LRTour.advance());
const replay = async (page, idx) => { await page.waitForTimeout(1200); await page.evaluate(i => LRTour.start({ force: true, replay: true, idx: i }), idx); };   // 等啟動時的自動 start() 跑完，否則會被它關掉
const foot = async (page, hint, button, m) => {
  same(await texts(page, '.lrt-foot .lrt-hint'), [hint], m + ' 頁碼或提示');
  same(await texts(page, '.lrt-foot .lrt-ok'), [button], m + ' 按鈕');
};
const returning = { tourDone: 1, settingsTipDone: 1, aiTipDone: 1 };

async function sectionFirstTour() {
  const o = await open(); const { page } = o;
  await stage(page, 'a');
  eq(await attr(page, '.lrt-root', 'aria-label'), '功能導覽', '導覽 aria-label');
  same((await texts(page, '.lrt-note b')).sort(), ITEMS.map(x => x[0]).sort(), '第 1 頁便條標題');
  same((await texts(page, '.lrt-note span')).sort(), ITEMS.map(x => x[1]).sort(), '第 1 頁便條說明');
  await foot(page, '1 / 3', '下一步', '第 1 頁');
  await next(page); await stage(page, 'a2a');
  same(await texts(page, '.lrt-guide h3'), ['AI 搜尋'], '第 2 頁標題');
  same(await texts(page, '.lrt-guide li span'), STEPS, '第 2 頁步驟');
  same(await texts(page, '.lrt-guide .tip'), [TIP], '第 2 頁提醒');
  await foot(page, '2 / 3', '下一步', '第 2 頁');
  await next(page); await stage(page, 'a2b');
  same(await texts(page, '.lrt-guide h3'), ['手動新增'], '第 3 頁標題');
  same(await texts(page, '.lrt-guide .body'), [ADD_BODY], '第 3 頁內文');
  await foot(page, REPLAY, '知道了', '第 3 頁');
  await o.close();
}

async function sectionReplay() {
  let o = await open({ stations: true, flags: returning }); let page = o.page;
  await replay(page, 1); await stage(page, 'a2a');
  same(await texts(page, '.lrt-guide .tip'), [TIP], '重新導覽第 2 頁提醒');
  same(await texts(page, '.lrt-guide .where'), ['位置：' + AI_WHERE], '重新導覽第 2 頁位置');
  await replay(page, 2); await stage(page, 'a2b');
  same(await texts(page, '.lrt-guide .where'), ['位置：' + ADD_WHERE], '重新導覽第 3 頁位置');
  await o.close();
  o = await open({ w: 844, h: 390, stations: true, flags: returning }); page = o.page;
  await replay(page, 1); await stage(page, 'a2a');
  same(await texts(page, '.lrt-guide .tip'), [TIP + '　·　位置：' + AI_WHERE], '橫向第 2 頁提醒與位置同一行');
  await o.close();
}

async function sectionSettingsTour() {
  const o = await open({ stations: true, flags: { tourDone: 1, aiTipDone: 1 } }); const { page } = o;
  await page.click('#btnSettings');
  await page.waitForSelector('.lrt-sh[data-phase="done"]');
  const total = Number(await attr(page, '.lrt-sh', 'data-total'));
  // 測舊版（LR_WEB_REF／LR_WEB_ROOT，例如 v181）時沒有語言圖示 #btnLang，跳過語言頁；測目前的 web/ 一定要有語言頁
  const hasLang = await page.evaluate(() => !!document.getElementById('btnLang'));
  if (!otherWeb) eq(hasLang, true, '設定最上排有語言圖示 #btnLang');
  const pages = hasLang ? SET_PAGES : SET_PAGES.filter(p => p[0] !== 'lang');
  eq(total, pages.length, '設定導覽頁數');
  for (let i = 0; i < total; i++) {
    await page.waitForSelector(`.lrt-sh[data-page="${i + 1}"][data-phase="done"]`);
    const [, title, body] = pages[i], m = `設定導覽 ${i + 1}`;
    eq(await attr(page, '.lrt-sh', 'aria-label'), '設定說明', m + ' aria-label');
    same(await texts(page, '.lrt-sh h3'), [title], m + ' 標題');
    if (body) same(await texts(page, '.lrt-sh .body'), [body], m + ' 內文');
    else { same(await texts(page, '.lrt-sh li span'), STEPS, m + ' 步驟'); same(await texts(page, '.lrt-sh .tip'), [TIP], m + ' 提醒'); }
    same(await texts(page, '.lrt-sh .lrt-ok'), [i === total - 1 ? '知道了' : '下一步'], m + ' 按鈕');
    await page.click('.lrt-sh .lrt-ok');
  }
  await o.close();
}

async function sectionLabels() {
  const o = await open({ stations: true, flags: returning }); const { page } = o;
  const got = await page.evaluate(ids => ids.map(id => document.getElementById(id).closest('label').childNodes[0].textContent.trim()), LABELS.map(l => l[0]));
  LABELS.forEach(([id, , want], i) => eq(got[i], want, '#' + id + ' 的 label'));
  await o.close();
}

async function sectionEscape() {
  const evil = s => `<img src=x onerror="window.__xss=1">&amp;'${s}`;
  const keys = ['tour.items.sleep.title', 'tour.items.sleep.sub', 'aiImport.search', 'tour.ai.step1', 'tour.ai.tip', 'tour.ai.where', 'tour.where', 'tour.tipWhere', 'tour.add.body', 'empty.add', 'tour.add.where', 'settings.groups', 'settingsTour.groups.body', 'common.next', 'settings.lang.aria', 'settingsTour.lang.body'];
  const I18N = createRequire(import.meta.url)(path.join(repo, 'web', 'i18n.js'));
  const patch = Object.fromEntries(keys.map(k => [k, evil(I18N.t(k))]));
  const clean = async (page, sel, m) => {
    eq(await page.evaluate(s => document.querySelectorAll(s + ' img').length, sel), 0, m + '：沒有插入元素');
    eq(await page.evaluate(() => window.__xss || 0), 0, m + '：沒有執行腳本');
  };
  let o = await open({ patch }); let page = o.page;
  await stage(page, 'a');
  ok((await texts(page, '.lrt-note b')).includes(patch['tour.items.sleep.title']), '便條標題照字面顯示');
  ok((await texts(page, '.lrt-note span')).includes(patch['tour.items.sleep.sub']), '便條說明照字面顯示');
  await clean(page, '.lrt-root', '第 1 頁');
  await next(page); await stage(page, 'a2a');
  eq((await texts(page, '.lrt-guide li span'))[0], patch['tour.ai.step1'], '步驟照字面顯示');
  same(await texts(page, '.lrt-guide .tip'), [patch['tour.ai.tip']], '提醒照字面顯示');
  await clean(page, '.lrt-root', '第 2 頁');
  await next(page); await stage(page, 'a2b');
  same(await texts(page, '.lrt-guide h3'), [patch['empty.add']], '第 3 頁標題照字面顯示');
  same(await texts(page, '.lrt-guide .body'), [patch['tour.add.body']], '第 3 頁內文照字面顯示');
  await clean(page, '.lrt-root', '第 3 頁');
  await replay(page, 1); await stage(page, 'a2a');
  ok((await texts(page, '.lrt-guide .where'))[0].startsWith('<img'), '位置列照字面顯示');
  await clean(page, '.lrt-root', '位置列');
  await o.close();
  o = await open({ w: 844, h: 390, stations: true, flags: returning, patch }); page = o.page;
  await replay(page, 1); await stage(page, 'a2a');
  ok((await texts(page, '.lrt-guide .tip'))[0].startsWith('<img'), '橫向提醒列照字面顯示');
  await clean(page, '.lrt-root', '橫向');
  await replay(page, 2); await stage(page, 'a2b');
  ok((await texts(page, '.lrt-guide .where'))[0].includes(patch['tour.add.where']), '第 3 頁位置列照字面顯示');
  await clean(page, '.lrt-root', '第 3 頁位置列');
  await o.close();
  o = await open({ stations: true, flags: { tourDone: 1, aiTipDone: 1 }, patch }); page = o.page;
  await page.click('#btnSettings'); await page.waitForSelector('.lrt-sh[data-phase="done"]');
  same(await texts(page, '.lrt-sh h3'), [patch['settings.lang.aria']], '設定導覽第 1 頁（語言）標題照字面顯示');
  same(await texts(page, '.lrt-sh .body'), [patch['settingsTour.lang.body']], '設定導覽第 1 頁（語言）內文照字面顯示');
  await clean(page, '.lrt-sh', '設定導覽第 1 頁');
  await page.click('.lrt-sh .lrt-ok'); await page.waitForSelector('.lrt-sh[data-page="2"][data-phase="done"]');
  same(await texts(page, '.lrt-sh h3'), [patch['settings.groups']], '設定導覽標題照字面顯示');
  same(await texts(page, '.lrt-sh .body'), [patch['settingsTour.groups.body']], '設定導覽內文照字面顯示');
  same(await texts(page, '.lrt-sh .lrt-ok'), [patch['common.next']], '設定導覽按鈕照字面顯示');
  await clean(page, '.lrt-sh', '設定導覽');
  for (let n = 3; n <= 5; n++) { await page.click('.lrt-sh .lrt-ok'); await page.waitForSelector(`.lrt-sh[data-page="${n}"][data-phase="done"]`); }
  eq((await texts(page, '.lrt-sh li span'))[0], patch['tour.ai.step1'], '設定導覽步驟照字面顯示');
  same(await texts(page, '.lrt-sh .tip'), [patch['tour.ai.tip']], '設定導覽提醒照字面顯示');
  await clean(page, '.lrt-sh', '設定導覽第 5 頁');
  await o.close();
}

let exitCode = 2;
try {
  if (!otherWeb) { sectionTable(); console.log(`  字串表：通過 ${pass}，失敗 ${fail}`); }
  const PW = process.env.LR_PW_DIR;
  if (!PW) console.log('  未設定 LR_PW_DIR：跳過頁面實測');
  else {
    const { chromium } = createRequire(path.join(path.resolve(PW), 'x.js'))('playwright-core');
    ({ newCtx } = await import(pathToFileURL(path.join(repo, 'tools', 'tests', 'visual-annotation', 'lib.mjs')).href));
    const webRoot = process.env.LR_WEB_REF ? extractWeb(process.env.LR_WEB_REF) : (process.env.LR_WEB_ROOT || path.join(repo, 'web'));
    const chrome = process.env.LR_CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find(p => fs.existsSync(p));
    browser = await chromium.launch({ headless: true, ...(chrome ? { executablePath: chrome } : {}) });
    await startSite(webRoot);
    console.log(`tour-text：受測 ${process.env.LR_WEB_REF || webRoot}`);
    const sections = [['首次導覽', sectionFirstTour], ['重新導覽與橫向', sectionReplay], ['設定導覽', sectionSettingsTour], ['表單 label', sectionLabels]];
    if (!otherWeb) sections.push(['值含標記時跳脫', sectionEscape]);
    for (const [name, fn] of sections) {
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
console.log(`\ntour-text：共 ${pass + fail} 項檢查：通過 ${pass}，失敗 ${fail}（${((Date.now() - T0) / 1000).toFixed(1)} 秒）`);
process.exit(exitCode);
