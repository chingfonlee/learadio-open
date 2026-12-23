// 匯入匯出的頁面實測（批 5）：node tools/tests/i18n/import-text.test.mjs [--compare <git 參照,…>]
// 把 v181 的原文與匯出內容寫死在這裡，在本機頁面實際觸發匯入錯誤、略過原因、匯入預覽、匯出與貼上匯入，逐字比對。
// 字串表的值與原文比對在 manage-text.test.mjs 第 1 段，這裡不重複。
// 需 LR_PW_DIR（含 node_modules/playwright-core）與本機 Chrome／Edge（LR_CHROME 可指定）。
// 受測的 web/ 預設是本專案的；LR_WEB_ROOT=<web 目錄> 或 LR_WEB_REF=<git 參照>（git archive 取出到暫存目錄）可改。
// --compare：另外取出指定版本的 web/，跑同一組匯出種子，與受測版本比對匯出內容、建議檔名與複製文字。
// 全部用合成資料與本機伺服器，外部網路一律攔截。結束碼：0 通過；1 有失敗；2 環境不足。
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

const argv = process.argv.slice(2);
const ci = argv.indexOf('--compare');
const compareRefs = ci >= 0 ? String(argv[ci + 1] || '').split(',').filter(Boolean) : [];
if (ci >= 0 && !compareRefs.length) { console.error('--compare 需要值，例如 --compare 7db7f16,694472d'); process.exit(2); }

const PW = process.env.LR_PW_DIR;
if (!PW) { console.error('環境不足：請設定 LR_PW_DIR（含 node_modules/playwright-core 的資料夾）'); process.exit(2); }
const { chromium } = createRequire(path.join(path.resolve(PW), 'x.js'))('playwright-core');
const { newCtx, FAKE_STATIONS } = await import(pathToFileURL(path.join(repo, 'tools', 'tests', 'visual-annotation', 'lib.mjs')).href);

// ---------- 受測 web/、本機伺服器 ----------
const tmps = [];
function extractWeb(ref) {
  const ar = spawnSync('git', ['archive', '--format=tar', ref, 'web'], { cwd: repo, maxBuffer: 512 * 1024 * 1024 });
  if (ar.status !== 0) throw new Error(`讀不到版本 ${ref}：${String(ar.stderr || ar.error).trim()}`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lr-i18n-import-'));
  tmps.push(dir);
  const tar = spawnSync('tar', ['-xf', '-'], { cwd: dir, input: ar.stdout });
  if (tar.status !== 0) throw new Error(`解壓 ${ref} 失敗：${String(tar.stderr || tar.error).trim()}`);
  return path.join(dir, 'web');
}
const MIME = { '.html': 'text/html;charset=utf-8', '.js': 'text/javascript;charset=utf-8', '.css': 'text/css;charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const servers = [];
let browser = null;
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
  const version = (/const APP_VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(root, 'app.js'), 'utf8')) || [])[1];
  if (!version) throw new Error('讀不到 APP_VERSION：' + root);
  return { base: `http://127.0.0.1:${server.address().port}`, version };
}

// ---------- 頁面工具 ----------
const FIXED_TIME = new Date('2026-01-09T04:05:06.789Z');
const TIMEZONE = 'Asia/Taipei';   // 匯出檔名用本地日期，固定時區讓期望檔名不隨機器改變
async function open(site, { seed = {}, stations = FAKE_STATIONS } = {}) {
  const tzBrowser = { newContext: o => browser.newContext({ ...o, timezoneId: TIMEZONE }) };
  const ctx = await newCtx({ browser: tzBrowser, base: site.base }, { w: 390, h: 844 });
  await ctx.route(u => !u.href.startsWith(site.base + '/') && u.protocol.startsWith('http'), r => r.abort());
  await ctx.addInitScript(data => {
    if (localStorage.getItem('__seeded2')) return;
    localStorage.setItem('__seeded2', '1');
    for (const k in data) localStorage.setItem('lr.' + k, JSON.stringify(data[k]));
  }, { tourDone: 1, settingsTipDone: 1, aiTipDone: 1, stations, ...seed });
  const page = await ctx.newPage();
  page.setDefaultTimeout(5000);
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.clock.setFixedTime(FIXED_TIME);
  await page.goto(site.base + '/'); await page.waitForTimeout(400);
  const close = async () => {
    eq(errs.join('；'), '', '沒有頁面錯誤');
    eq(await page.evaluate(() => (typeof I18N === 'object' && I18N.missing ? I18N.missing.join(',') : '')), '', '沒有缺少的字串鍵');
    await ctx.close();
  };
  return { ctx, page, close };
}
const text = (page, sel) => page.evaluate(s => document.querySelector(s).textContent, sel);
const hidden = (page, sel) => page.evaluate(s => document.querySelector(s).hidden, sel);
const isOpen = (page, id) => page.evaluate(i => document.getElementById(i).open, id);
async function backup(page, btn) {
  await page.click('#btnSettings'); await page.click('#btnBackup'); await page.click(btn);
}
async function paste(page, content) {
  await backup(page, '#btnImportText');
  await page.evaluate(v => { document.getElementById('listText').value = v; }, content);
  await page.click('#btnListTextGo');
  await page.waitForSelector('#dlgImport[open]');
}
async function pickFile(page, buffer) {
  await page.setInputFiles('#fileImport', { name: 'list.json', mimeType: 'application/json', buffer });
  await page.waitForSelector('#dlgImport[open]');
}
const toast = async page => { await page.waitForSelector('#toast:not([hidden])'); return { all: await text(page, '#toastText'), title: await text(page, '#toastText b') }; };
const listJson = o => JSON.stringify({ app: 'LeaRadio', type: 'station-list', version: 1, ...o });

// ---------- 期望原文 ----------
const E = {
  empty: '內容是空的。',
  tooBig: '清單超過 4 MB，無法匯入。請縮小清單後再試。',
  notJson: '這不是有效的 JSON 內容。',
  format: '格式不正確，不是 LeaRadio 的電台清單。',
  notList: '這不是 LeaRadio 匯出的電台清單。',
  version: '版本資訊不正確。',
  newer: '這份清單來自較新的版本，請先更新 App 再匯入。',
  read: '讀取檔案失敗。',
  write: '寫入失敗（可能是瀏覽器儲存空間不足）。已全部回復，目前的清單沒有改變。',
};
const UNDO_NOTE = '匯入後可以復原一次（直到下次匯入或清空）。';
const NOTE = '備份含有你新增的串流網址，請妥善保管';
const SKIP_NOTE = '（有 1 台網址不符規則，未匯出）';
const COPY_HINT = '無法自動複製。請長按文字框全選後複製，再貼到備忘錄或訊息自行保存。' + NOTE + '。';
const PASTE_HINT = '把之前用「複製清單文字」取得的文字，或匯出檔的內容貼到下面。';
const FILE_NAME = 'learadio-清單-20260109.json';

// ---------- 匯出種子與寫死的匯出內容 ----------
const EXPORT_STATIONS = [
  { id: 'u1', group: 'g_jazz', name: '爵士一台', url: 'https://stream.invalid/jazz1', desc: '深夜爵士' },
  { id: 'u2', group: '自訂', name: '未分類台', url: 'https://stream.invalid/uncat' },
  { id: 'u3', group: 'g_news', name: '  新聞台  ', url: 'https://stream.invalid/news a' },
  { id: 'u4', group: 'g_jazz', name: '爵士二台', url: 'https://stream.invalid/jazz2' },
  { id: 'u5', group: 'g_news', name: '舊網址台', url: 'http://stream.invalid/old' },
];
const EXPORT_SEED = {
  customGroups: [{ id: 'g_news', name: '通勤', icon: 'news' }, { id: 'g_jazz', name: '爵士', icon: 'trumpet' }],
  order: { v: 1, g: { g_jazz: ['u4', 'u1'], 自訂: ['u2'], g_news: ['u5', 'u3'] } },
  favs: ['u4', 'u5', 'u2'], hidden: ['u3', 'u5'], hiddenGroups: ['g_news'], tabOrder: ['g_jazz', 'g_news'],
};
const EXPECTED_EXPORT = `{
  "app": "LeaRadio",
  "type": "station-list",
  "version": 1,
  "exportedAt": "2026-01-09T04:05:06.789Z",
  "appVersion": "__APP_VERSION__",
  "customGroups": [
    {
      "id": "g_news",
      "name": "通勤",
      "icon": "news"
    },
    {
      "id": "g_jazz",
      "name": "爵士",
      "icon": "trumpet"
    }
  ],
  "customStations": [
    {
      "id": "u1",
      "group": "g_jazz",
      "groupName": "爵士",
      "name": "爵士一台",
      "url": "https://stream.invalid/jazz1",
      "desc": "深夜爵士"
    },
    {
      "id": "u2",
      "group": "自訂",
      "groupName": "未分類",
      "name": "未分類台",
      "url": "https://stream.invalid/uncat"
    },
    {
      "id": "u3",
      "group": "g_news",
      "groupName": "通勤",
      "name": "新聞台",
      "url": "https://stream.invalid/news%20a"
    },
    {
      "id": "u4",
      "group": "g_jazz",
      "groupName": "爵士",
      "name": "爵士二台",
      "url": "https://stream.invalid/jazz2"
    }
  ],
  "groupOverrides": {},
  "hidden": [
    "u3"
  ],
  "hiddenGroups": [
    "g_news"
  ],
  "order": {
    "g_jazz": [
      "u4",
      "u1"
    ],
    "自訂": [
      "u2"
    ],
    "g_news": [
      "u3"
    ]
  },
  "tabOrder": [
    "g_jazz",
    "g_news"
  ],
  "favorites": [
    "u4",
    "u2"
  ]
}`;
const expectedExport = site => EXPECTED_EXPORT.replace('__APP_VERSION__', () => site.version);

/* 匯出的三條路徑各開一次乾淨頁面，回傳畫面文字與匯出內容 */
const stubShare = (page, mode) => page.evaluate(m => {
  window.__shared = [];
  const def = (k, value) => Object.defineProperty(navigator, k, { value, configurable: true });
  def('canShare', () => m !== 'none');
  def('share', async d => {
    if (m === 'abort') throw new DOMException('x', 'AbortError');
    const f = d.files[0]; window.__shared.push({ name: f.name, type: f.type, text: await f.text() });
  });
}, mode);
const stubClipboard = (page, good) => page.evaluate(g => {
  window.__clip = [];
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: async s => { if (!g) throw new Error('denied'); window.__clip.push(s); } }, configurable: true });
}, good);
const openExport = (site, stations = EXPORT_STATIONS) => open(site, { stations, seed: EXPORT_SEED });
async function exportByDownload(site) {
  const o = await openExport(site);
  await stubShare(o.page, 'none');
  await o.page.click('#btnSettings'); await o.page.click('#btnBackup');
  const [dl] = await Promise.all([o.page.waitForEvent('download'), o.page.click('#btnExport')]);
  const out = { bytes: fs.readFileSync(await dl.path()), name: dl.suggestedFilename(), toast: await toast(o.page) };
  await o.close();
  return out;
}
async function exportByClipboard(site) {
  const o = await openExport(site);
  await stubClipboard(o.page, true);
  await backup(o.page, '#btnCopyList');
  const t = await toast(o.page);
  const out = { clip: await o.page.evaluate(() => window.__clip), toast: t };
  await o.close();
  return out;
}

// ---------- 測試段落 ----------
async function sectionErrors(site) {
  const o = await open(site); const { page } = o;
  const check = async (label, want) => {
    eq(await text(page, '#impErr'), want, label);
    eq(await hidden(page, '#impErr'), false, label + '：錯誤列可見');
    eq(await hidden(page, '#impBody'), true, label + '：預覽內容隱藏');
    eq(await hidden(page, '#btnImpGo'), true, label + '：匯入鈕隱藏');
    eq(await text(page, '#btnImpCancel'), '關閉', label + '：取消鈕文字');
    await page.click('#btnImpCancel');
  };
  await pickFile(page, Buffer.alloc(0)); await check('空檔案', E.empty);
  await pickFile(page, Buffer.from('  \n\t ')); await check('只有空白的檔案', E.empty);
  await pickFile(page, Buffer.alloc(4 * 1024 * 1024 + 1, 0x20)); await check('超過 4 MB 的檔案', E.tooBig);
  await paste(page, ' '.repeat(4 * 1024 * 1024) + '{'); await check('貼上超過 4 MB', E.tooBig);
  await paste(page, '不是 json'); await check('非 JSON', E.notJson);
  await paste(page, '[1,2]'); await check('格式不對（陣列）', E.format);
  await paste(page, 'null'); await check('格式不對（null）', E.format);
  await paste(page, '{"app":"Other","type":"station-list","version":1}'); await check('非 LeaRadio', E.notList);
  await paste(page, listJson({ type: 'other' })); await check('type 不符', E.notList);
  await paste(page, listJson({ version: '1' })); await check('版本是字串', E.version);
  await paste(page, listJson({ version: 0 })); await check('版本是 0', E.version);
  await paste(page, listJson({ version: 2 })); await check('較新版本', E.newer);
  await page.evaluate(() => { File.prototype.text = () => Promise.reject(new Error('stub')); });
  await pickFile(page, Buffer.from(listJson({}))); await check('讀檔失敗', E.read);
  await o.close();
}

async function sectionSkips(site) {
  const o = await open(site); const { page } = o;
  const st = (id, name, url) => ({ id, name, url });
  const good = 'https://stream.invalid/good';
  await paste(page, listJson({
    customGroups: [5, { id: 'bad id', name: '壞分類' }, { id: 'g_a', name: '甲類' }, { id: 'g_a', name: '重複類' }, { id: 'g_b', name: '   ' }],
    customStations: [
      null,
      ...[1, 2, 3, 4, 5, 6, 7].map(i => st('!', '壞' + i, good + i)),
      st('t1', '好台', good), st('t1', '重複id台', good + 'x'),
      st('t2', '', good + 'y'), st('t3', 'A'.repeat(81), good + 'z'),
      st('t4', 'H台', 'http://stream.invalid/h'),
      ...[1, 2, 3, 4, 5].map(i => st('f' + i, 'f' + i, 'ftp://stream.invalid/' + i)),
      st('t7', '格式台', 'not a url'), st('t8', '長台', 'https://stream.invalid/' + 'a'.repeat(2050)), st('t9', '清單台', 'https://stream.invalid/a.m3u'),
      st('t5', '檔內重複台', good), st('t6', '已有台', FAKE_STATIONS[0].url),
    ],
    favorites: ['nope1', 't1'], hidden: ['nope2'],
  }));
  eq(await text(page, '#btnImpCancel'), '取消', '正常預覽：取消鈕文字');
  eq(await text(page, '#impSkipSum'), '略過 28 項（點開看原因）', '略過摘要');
  const got = await page.evaluate(() => [...document.querySelectorAll('#impSkipList li')].map(li => li.textContent));
  const want = [
    '分類資料格式不正確：1 項',
    '分類 id 格式不合：1 項（壞分類）',
    '分類 id 重複：1 項（重複類）',
    '分類名稱是空的：1 項',
    '電台資料格式不正確：1 項',
    '電台 id 格式不合：7 項（壞1、壞2、壞3、壞4、壞5…）',
    '電台 id 重複：1 項（重複id台）',
    '電台名稱是空的或超過 80 字：2 項（' + 'A'.repeat(20) + '…）',
    '網址是 http://（只接受 https）：1 項（H台）',
    '網址未以 https:// 開頭：5 項（f1、f2、f3、f4、f5）',
    '網址格式不正確：1 項（格式台）',
    '網址超過 2048 字：1 項（長台）',
    '網址是播放清單檔：1 項（清單台）',
    '網址在匯入清單中重複：1 項（檔內重複台）',
    '網址已在清單中：1 項（已有台）',
    '指向不存在電台的設定：2 項',
  ];
  eq(got.length, want.length, '略過原因列數');
  want.forEach((w, i) => eq(got[i], w, `略過原因第 ${i + 1} 列`));
  await o.close();
}

async function sectionPreview(site) {
  const incoming = listJson({
    customGroups: [{ id: 'g_new', name: '通勤', icon: 'news' }],
    customStations: [{ id: 'n1', group: 'g_new', name: '新台甲', url: 'https://stream.invalid/n1' }, { id: 'n2', group: 'g_new', name: '新台乙', url: 'https://stream.invalid/n2' }],
  });
  const keys = ['stations', 'customGroups', 'hidden', 'hiddenGroups', 'order', 'tabOrder', 'favs', 'importBackup'];
  const snapshot = page => page.evaluate(ks => JSON.stringify(ks.map(k => localStorage.getItem('lr.' + k))), keys);
  const o = await open(site); const { page } = o;
  await paste(page, incoming);
  eq(await text(page, '#impSummary'), '將新增 2 台電台、1 個分類。', '合併摘要');
  eq(await hidden(page, '#impWarn'), true, '合併沒有取代警告');
  await page.locator('#impList .pvcb').nth(1).click();
  eq(await text(page, '#impSummary'), '將新增 1 台電台、1 個分類；已取消勾選 1 筆，不匯入。', '取消勾選一筆的摘要');
  await page.locator('#impList .pvcb').nth(0).click();
  eq(await text(page, '#impSummary'), '將新增 1 個分類；已取消勾選 2 筆，不匯入。', '取消勾選兩筆的摘要');
  await page.locator('#impList .pvcb').nth(0).click();
  await page.locator('#impList .pvcb').nth(1).click();
  eq(await text(page, '#impSummary'), '將新增 2 台電台、1 個分類。', '重新勾選後沒有後綴');
  await page.check('input[name=impMode][value=replace]');
  const REMOVE = '將移除 2 台電台、0 個分類、0 個最愛。';
  eq(await text(page, '#impWarn'), REMOVE + UNDO_NOTE, '取代警告（只有數量）');
  eq(await hidden(page, '#impWarn'), false, '取代警告可見');
  await page.click('#btnImpGo'); await page.waitForSelector('#dlgConfirm[open]');
  eq(await text(page, '#cfTitle'), '取代現有清單？', '取代確認標題');
  eq(await text(page, '#cfText'), REMOVE + '匯入後可以復原一次（直到下次匯入或清空）。要繼續嗎？', '取代確認內文');
  eq(await text(page, '#btnCfYes'), '取代', '取代確認按鈕');
  eq(await text(page, '#btnCfNo'), '取消', '取代確認取消鈕');
  // 等 close 事件觸發後才能重開確認視窗，否則舊事件會讓新的確認直接回 false
  await page.evaluate(() => { window.__closed = false; document.getElementById('dlgConfirm').addEventListener('close', () => { window.__closed = true; }, { once: true }); });
  await page.click('#btnCfNo');
  await page.waitForFunction(() => window.__closed);
  // 寫入失敗：第 7 個鍵寫入時丟例外，應整體回復
  const before = await snapshot(page);
  await page.evaluate(() => { window.__set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'lr.favs') throw new DOMException('x', 'QuotaExceededError'); return window.__set.call(this, k, v); }; });
  await page.click('#btnImpGo'); await page.waitForSelector('#dlgConfirm[open]'); await page.click('#btnCfYes');
  await page.waitForSelector('#impErr2:not([hidden])');
  eq(await text(page, '#impErr2'), E.write, '寫入失敗訊息');
  eq(await isOpen(page, 'dlgImport'), true, '寫入失敗後預覽視窗仍開著');
  await page.evaluate(() => { Storage.prototype.setItem = window.__set; });
  eq(await snapshot(page), before, '寫入失敗後儲存內容不變');
  // 匯入成功與復原
  await page.check('input[name=impMode][value=merge]');
  await page.click('#btnImpGo');
  let t = await toast(page);
  eq(t.all, '匯入成功新增 2 台電台、1 個分類', '匯入成功提示');
  eq(t.title, '匯入成功', '匯入成功提示標題');
  eq(await text(page, '#btnToastUndo'), '復原', '匯入成功提示的復原鈕');
  eq(await page.evaluate(() => JSON.parse(localStorage.getItem('lr.stations')).length), 4, '匯入後電台數');
  await page.click('#btnToastClose');
  await backup(page, '#btnImportUndo');
  t = await toast(page);
  eq(t.all, '復原完成已還原到上次匯入或清空前的清單', '復原提示');
  eq(t.title, '復原完成', '復原提示標題');
  eq(await page.evaluate(() => JSON.parse(localStorage.getItem('lr.stations')).length), 2, '復原後電台數');
  await page.click('#btnToastClose');
  // 沒有新增項目
  await paste(page, listJson({ customStations: [FAKE_STATIONS[0]] }));
  eq(await text(page, '#impSummary'), '沒有需要新增的電台或分類（內容可能已經都在清單裡）；排序等設定仍可能變更。', '沒有新增項目的摘要');
  await page.click('#btnImpGo');
  t = await toast(page);
  eq(t.all, '匯入完成沒有新增項目', '沒有新增項目的完成提示');
  await o.close();
}

async function sectionRemoveList(site) {
  const num = i => String(i).padStart(2, '0');
  const ten = Array.from({ length: 10 }, (_, i) => ({ id: 'p' + num(i + 1), group: '自訂', name: '台' + num(i + 1), url: 'https://stream.invalid/p' + num(i + 1) }));
  const names = (a, b) => ten.slice(a, b).map(s => s.name).join('、');
  const line = s => `${s.name} | ${s.url}`;
  const aiReplace = async (lines, seed, stations = ten) => {
    const o = await open(site, { stations, seed }); const { page } = o;
    await page.click('#btnSettings'); await page.click('#btnAiImport');
    await page.fill('#aiPaste', lines.join('\n'));
    await page.click('#btnAiPreview'); await page.waitForSelector('#dlgImport[open]');
    await page.check('input[name=impMode][value=replace]');
    return o;
  };
  const confirmCheck = async (page, removeLine, label) => {
    eq(await text(page, '#impWarn'), removeLine + UNDO_NOTE, label + '：警告');
    await page.click('#btnImpGo'); await page.waitForSelector('#dlgConfirm[open]');
    eq(await text(page, '#cfText'), removeLine + '匯入後可以復原一次（直到下次匯入或清空）。要繼續嗎？', label + '：確認內文');
    await page.click('#btnCfNo');
  };
  const NEW = '新台甲 | https://stream.invalid/new1';
  let o = await aiReplace([NEW], { favs: ['p01', 'p02'] });
  await confirmCheck(o.page, `將移除 ${names(0, 8)} 等 10 台（共 10 台電台、0 個分類、2 個最愛）。`, 'AI 取代移除 10 台');
  await o.close();
  o = await aiReplace([line(ten[9])], {});
  await confirmCheck(o.page, `將移除 ${names(0, 8)} 等 9 台（共 9 台電台、0 個分類、0 個最愛）。`, 'AI 取代移除 9 台');
  await o.close();
  o = await aiReplace([line(ten[8]), line(ten[9])], {});
  await confirmCheck(o.page, `將移除 ${names(0, 8)}（共 8 台電台、0 個分類、0 個最愛）。`, 'AI 取代移除 8 台（不加「等」）');
  await o.close();
  o = await aiReplace(FAKE_STATIONS.map(line), { customGroups: [{ id: 'g_x', name: '空類', icon: 'note' }] }, FAKE_STATIONS);
  await confirmCheck(o.page, '將移除 0 台電台、1 個分類、0 個最愛。', 'AI 取代只移除分類（只有數量）');
  await o.close();
  o = await open(site, { stations: ten, seed: { favs: ['p01', 'p02'] } });
  await paste(o.page, listJson({ customStations: [{ id: 'n1', name: '新台', url: 'https://stream.invalid/n1' }] }));
  await o.page.check('input[name=impMode][value=replace]');
  await confirmCheck(o.page, '將移除 10 台電台、0 個分類、2 個最愛。', 'JSON 取代超過 8 台（只有數量）');
  await o.close();
}

async function sectionExport(site) {
  const want = expectedExport(site), wantBuf = Buffer.from(want, 'utf8');
  const bytesEq = (buf, label) => ok(buf.equals(wantBuf), `${label}：匯出內容逐位元組不同（期望 ${wantBuf.length} bytes，實際 ${buf.length} bytes）\n${buf.toString('utf8')}`);
  // 下載
  const d = await exportByDownload(site);
  bytesEq(d.bytes, '下載');
  eq(d.name, FILE_NAME, '下載建議檔名');
  eq(d.toast.all, '匯出完成' + NOTE + SKIP_NOTE, '下載完成提示');
  eq(d.toast.title, '匯出完成', '下載完成提示標題');
  // 剪貼簿成功
  const c = await exportByClipboard(site);
  eq(c.clip.length, 1, '剪貼簿寫入一次');
  eq(c.clip[0], want, '複製到剪貼簿的文字');
  eq(c.toast.all, '複製完成' + NOTE + SKIP_NOTE, '複製完成提示');
  eq(c.toast.title, '複製完成', '複製完成提示標題');
  // 分享面板
  let o = await openExport(site);
  await stubShare(o.page, 'ok');
  await backup(o.page, '#btnExport');
  let t = await toast(o.page);
  const sh = await o.page.evaluate(() => window.__shared);
  eq(sh.length, 1, '分享一次');
  eq(sh[0] && sh[0].name, FILE_NAME, '分享檔名');
  eq(sh[0] && sh[0].type, 'application/json', '分享檔案類型');
  eq(sh[0] && sh[0].text, want, '分享檔案內容');
  eq(t.all, '匯出完成' + NOTE + SKIP_NOTE, '分享完成提示');
  await o.close();
  // 分享面板取消：不顯示提示
  o = await openExport(site);
  await stubShare(o.page, 'abort');
  await backup(o.page, '#btnExport'); await o.page.waitForTimeout(200);
  eq(await hidden(o.page, '#toast'), true, '取消分享不顯示提示');
  eq(await isOpen(o.page, 'dlgListText'), false, '取消分享不開複製視窗');
  await o.close();
  // 全部合規：提示沒有「未匯出」註記
  o = await openExport(site, EXPORT_STATIONS.slice(0, 4));
  await stubShare(o.page, 'ok');
  await backup(o.page, '#btnExport');
  eq((await toast(o.page)).all, '匯出完成' + NOTE, '沒有不合規電台的匯出提示');
  await o.close();
  // 複製視窗：剪貼簿失敗、下載失敗兩條路徑；之後開貼上匯入視窗要換回貼上的文字
  const copyDialog = async (page, label, skip) => {
    await page.waitForSelector('#dlgListText[open]');
    eq(await text(page, '#listTextTitle'), '複製清單文字', label + '：標題');
    eq(await text(page, '#listTextHint'), COPY_HINT + skip, label + '：說明');
    eq(await text(page, '#btnListTextCancel'), '關閉', label + '：關閉鈕');
    eq(await hidden(page, '#btnListTextGo'), true, label + '：沒有下一步');
    eq(await page.evaluate(() => document.getElementById('listText').readOnly), true, label + '：文字框唯讀');
  };
  const pasteDialog = async (page, label) => {
    await backup(page, '#btnImportText'); await page.waitForSelector('#dlgListText[open]');
    eq(await text(page, '#listTextTitle'), '貼上文字匯入', label + '：標題');
    eq(await text(page, '#listTextHint'), PASTE_HINT, label + '：說明');
    eq(await text(page, '#btnListTextCancel'), '取消', label + '：取消鈕');
    eq(await text(page, '#btnListTextGo'), '下一步', label + '：下一步');
    eq(await hidden(page, '#btnListTextGo'), false, label + '：下一步可見');
    eq(await page.evaluate(() => document.getElementById('listText').value), '', label + '：文字框清空');
  };
  o = await openExport(site);
  await stubClipboard(o.page, false);
  await backup(o.page, '#btnCopyList');
  await copyDialog(o.page, '剪貼簿失敗', SKIP_NOTE);
  eq(await o.page.evaluate(() => document.getElementById('listText').value), want, '剪貼簿失敗：文字框內容');
  await o.page.click('#btnListTextCancel');
  await pasteDialog(o.page, '貼上匯入視窗');
  await o.close();
  o = await openExport(site);
  await stubShare(o.page, 'none');
  await o.page.evaluate(() => { URL.createObjectURL = () => { throw new Error('stub'); }; });
  await backup(o.page, '#btnExport');
  await copyDialog(o.page, '下載失敗', SKIP_NOTE);
  eq(await o.page.evaluate(() => document.getElementById('listText').value), want, '下載失敗：文字框內容');
  await o.close();
  o = await openExport(site, EXPORT_STATIONS.slice(0, 4));
  await stubClipboard(o.page, false);
  await backup(o.page, '#btnCopyList');
  await copyDialog(o.page, '沒有不合規電台的複製視窗', '');
  await o.close();
}

async function sectionCompare(site, ref) {
  const old = await startSite(extractWeb(ref));
  const norm = (s, v) => s.replace(`"appVersion": "${v}"`, '"appVersion": "<版本>"');
  const [a, b] = [await exportByDownload(old), await exportByDownload(site)];
  const [c, d] = [await exportByClipboard(old), await exportByClipboard(site)];
  eq(norm(b.bytes.toString('utf8'), site.version), norm(a.bytes.toString('utf8'), old.version), `與 ${ref}（${old.version}）比：下載內容`);
  eq(b.bytes.length, a.bytes.length + Buffer.byteLength(site.version) - Buffer.byteLength(old.version), `與 ${ref} 比：下載位元組數`);
  eq(b.name, a.name, `與 ${ref} 比：建議檔名`);
  eq(norm(d.clip[0], site.version), norm(c.clip[0], old.version), `與 ${ref} 比：複製文字`);
  eq(b.toast.all, a.toast.all, `與 ${ref} 比：匯出完成提示`);
  eq(d.toast.all, c.toast.all, `與 ${ref} 比：複製完成提示`);
}

let exitCode = 2;
try {
  const webRoot = process.env.LR_WEB_REF ? extractWeb(process.env.LR_WEB_REF) : (process.env.LR_WEB_ROOT || path.join(repo, 'web'));
  const chrome = process.env.LR_CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find(p => fs.existsSync(p));
  browser = await chromium.launch({ headless: true, ...(chrome ? { executablePath: chrome } : {}) });
  const site = await startSite(webRoot);
  console.log(`import-text：受測 ${process.env.LR_WEB_REF || webRoot}（${site.version}）`);
  const sections = [['匯入錯誤', sectionErrors], ['略過原因', sectionSkips], ['匯入預覽、寫入、復原', sectionPreview], ['移除清單', sectionRemoveList], ['匯出與貼上匯入', sectionExport],
    ...compareRefs.map(ref => [`舊版匯出比對 ${ref}`, s => sectionCompare(s, ref)])];
  for (const [name, fn] of sections) {
    const p0 = pass, f0 = fail;
    try { await fn(site); } catch (e) { fail++; console.log(`  失敗 ${name} 中斷：${String(e && e.message || e).split('\n').slice(0, 6).join('\n    ')}`); for (const c of browser.contexts()) await c.close(); }
    console.log(`  ${name}：通過 ${pass - p0}，失敗 ${fail - f0}`);
  }
  exitCode = fail ? 1 : 0;
} catch (e) {
  console.error('環境不足或執行失敗：' + String(e && e.message || e));
} finally {
  if (browser) await browser.close();
  for (const s of servers) { s.closeAllConnections?.(); await new Promise(r => s.close(r)); }
  for (const d of tmps) fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
console.log(`\nimport-text：共 ${pass + fail} 項檢查：通過 ${pass}，失敗 ${fail}（${((Date.now() - T0) / 1000).toFixed(1)} 秒）`);
process.exit(exitCode);
