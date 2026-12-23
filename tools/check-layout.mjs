// 版面一致性檢查：node tools/check-layout.mjs [web 根目錄，預設 ./web]
// 用無頭 Chrome 量測直排／橫排分類按鈕的實際像素。規格見 docs/LAYOUT-CHECK-PLAN.md。
// 不屬於專案相依：需要 playwright-core（裝在專案外），用環境變數指定位置：
//   LR_PW_DIR=<含 node_modules/playwright-core 的資料夾>   LR_CHROME=<chrome／msedge 執行檔>（可省略，會找系統 Chrome／Edge）
// 參數：[web 根目錄，預設 ./web] [--verbose 印出每一筆量測與失敗] [--lang zh|en|cs 介面語言，預設 zh]
// 結束碼：0 全部通過、1 有檢查失敗、2 環境缺少（套件或瀏覽器）或執行錯誤。
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';

const args = process.argv.slice(2);
const verbose = args.includes('--verbose');
const li = args.indexOf('--lang'), lang = li >= 0 ? args[li + 1] : 'zh';
if (!['zh', 'en', 'cs'].includes(lang)) { console.error('--lang 只接受 zh、en 或 cs'); process.exit(2); }
const webRoot = path.resolve(args.find((a, i) => !a.startsWith('--') && !(li >= 0 && i === li + 1)) || './web');
const TOL = 0.1, H = 35, T0 = Date.now();
// 情境：寬 320／430 × 分頁數 7／12／18（含固定的「最愛」「最近」），高 844；另加短視窗 360x640 × 13 分頁（many 開啟且內容溢出）
// over = 直排時內容預期會超出可視高度（需實際可捲動）
const COMBOS = [320, 430].flatMap(W => [7, 12, 18].map(N => ({ W, N, VH: 844, over: N === 18 })))
  .concat([{ W: 360, N: 13, VH: 640, over: true }]);
const ICONS = ['news', 'note', 'globe', 'bolt'];

function need(msg) {
  console.error('環境不足：' + msg + `
安裝方式（裝在專案外，不會進入 repo）：
  mkdir <某資料夾> && cd <某資料夾> && npm init -y && npm i playwright-core
  之後執行：LR_PW_DIR=<某資料夾> node tools/check-layout.mjs
  瀏覽器預設使用系統 Chrome／Edge，或用 LR_CHROME=<執行檔路徑> 指定。`);
  process.exit(2);
}

let chromium;
try {
  const base = path.resolve(process.env.LR_PW_DIR || '.') + path.sep;
  chromium = createRequire(path.join(base, 'x.js'))('playwright-core').chromium;
} catch { need('找不到 playwright-core。'); }

const exe = [process.env.LR_CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find(p => p && fs.existsSync(p));
if (!exe) need('找不到 Chrome／Edge。');
if (!fs.existsSync(path.join(webRoot, 'index.html'))) need('web 根目錄沒有 index.html：' + webRoot);

const MIME = { '.html': 'text/html;charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html';
  const f = path.join(webRoot, u);
  if (!f.startsWith(webRoot)) { r.writeHead(403); return r.end(); }
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(d); });
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const origin = 'http://127.0.0.1:' + server.address().port;

function seed(count, layout) {
  const groups = [], stations = [];
  for (let i = 0; i < count - 2; i++) {
    const id = 'g_t' + String(i).padStart(3, '0');
    groups.push({ id, name: '分類' + (i + 1), icon: ICONS[i % ICONS.length] });
    stations.push({ id: 's' + i, group: id, name: '電台' + (i + 1), url: 'https://example.com/' + i });
  }
  return { 'lr.migratedB': '1', ...(lang !== 'zh' ? { 'lr.lang': JSON.stringify(lang) } : {}), 'lr.customGroups': JSON.stringify(groups), 'lr.stations': JSON.stringify(stations), 'lr.layout': JSON.stringify(layout) };
}

// 在頁面內量測，回傳純數字
const measure = () => {
  const nav = document.getElementById('tabs');
  const tabs = [...nav.querySelectorAll('.tab')].map(b => { const r = b.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, w: r.width, h: r.height }; });
  const br = document.querySelector('.browse').getBoundingClientRect();
  return { tabs, tw: parseFloat(document.documentElement.style.getPropertyValue('--tw')), many: nav.classList.contains('many'), oy: getComputedStyle(nav).overflowY,
    sw: nav.scrollWidth, cw: nav.clientWidth, sh: nav.scrollHeight, ch: nav.clientHeight,
    browseW: document.querySelector('.browse').clientWidth, browseR: br.right };
};

const results = [];   // { inv, tag, ok, dev, msg }
const near = (a, b) => Math.abs(a - b) <= TOL;
const fmt = n => +n.toFixed(2);
const rec = (inv, tag, ok, dev, msg) => results.push({ inv, tag, ok, dev: ok ? 0 : dev, msg });
const INV = ['數量', '高度=35', '寬度=--tw', '--tw 算式', '橫排一排 6 顆', '橫排展開尺寸不變', '最愛 x 位置', '直排不橫向溢出', 'many 旗標', '直排可捲動'];
const expectW = m => Math.max(36, Math.min(54, Math.floor((m.browseW - 20) / 6 * 10) / 10));
// 對一批數值找出偏離預期最多的一筆
const worst = (vals, exp) => vals.reduce((a, x) => Math.abs(x - exp) > Math.abs(a - exp) ? x : a, vals[0]);

const browser = await chromium.launch({ executablePath: exe, headless: true });
let crashed = null;
try {
  for (const { W, N, VH, over } of COMBOS) {
    const ctx = await browser.newContext({ locale: 'zh-TW', viewport: { width: W, height: VH }, serviceWorkers: 'block' });
    await ctx.route(u => !u.href.startsWith(origin), r => r.abort());
    await ctx.addInitScript(s => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); for (const k in s) localStorage.setItem(k, s[k]); } }, seed(N, 'v'));
    const page = await ctx.newPage();
    await page.goto(origin + '/index.html');
    await page.waitForSelector('#tabs .tab');
    if (lang !== 'zh' && await page.evaluate(() => document.documentElement.lang) !== lang) throw new Error(`${lang} 模式沒有生效（html lang 不是 ${lang}）`);
    const base = `${W}px x ${N}分頁` + (VH !== 844 ? `（高 ${VH}）` : '');

    const v = await page.evaluate(measure);
    // 直排可捲動：many 開啟時驗證 overflow-y；內容確實溢出時驗證可捲動距離與實際捲動
    let sc = null;
    if (v.many) sc = await page.evaluate(() => { const n = document.getElementById('tabs'); n.scrollTop = 50; const r = n.scrollTop; n.scrollTop = 0; return r; });
    await page.click('#btnLayout'); await page.waitForTimeout(50);
    const h = await page.evaluate(measure);
    let hx = null;
    if (N > 6) { await page.click('#tabMore'); await page.waitForTimeout(50); hx = await page.evaluate(measure); }

    for (const [lay, m] of [['直排', v], ['橫排', h], ['橫排展開', hx]]) {
      if (!m) continue;
      const tag = `${base} ${lay}`;
      const hs = m.tabs.map(t => t.h), ws = m.tabs.map(t => t.w);
      const expN = lay === '橫排' ? Math.min(N, 6) : N;
      rec('數量', tag, m.tabs.length === expN, Math.abs(m.tabs.length - expN), `${m.tabs.length} 顆（預期 ${expN}）`);
      const wh = worst(hs, H);
      rec('高度=35', tag, hs.every(x => near(x, H)), Math.abs(wh - H), `${fmt(wh)}px（預期 ${H}）`);
      const ww = worst(ws, m.tw);
      rec('寬度=--tw', tag, ws.every(x => near(x, m.tw)), Math.abs(ww - m.tw), `${fmt(ww)}px（預期 --tw=${m.tw}）`);
      rec('--tw 算式', tag, near(m.tw, expectW(m)), Math.abs(m.tw - expectW(m)), `--tw=${m.tw}（預期 ${expectW(m)}，瀏覽區寬 ${m.browseW}）`);
    }
    {
      const tag = `${base} 橫排`, row = h.tabs.slice(0, 6);
      const spread = Math.max(...row.map(t => t.t)) - Math.min(...row.map(t => t.t));
      const over6 = Math.max(...row.map(t => t.r)) - h.browseR;
      rec('橫排一排 6 顆', tag, row.length === Math.min(N, 6) && spread <= TOL && over6 <= TOL, Math.max(spread, over6, Math.abs(row.length - Math.min(N, 6))),
        `${row.length} 顆，top 差 ${fmt(spread)}px，最右超出瀏覽區 ${fmt(over6)}px（預期 ≤ 0）`);
    }
    if (hx) {
      const tag = `${base} 橫排展開`;
      const dh = Math.max(...hx.tabs.map(t => Math.abs(t.h - H))), dw = Math.max(...hx.tabs.map(t => Math.abs(t.w - h.tw))), dt = Math.abs(hx.tw - h.tw);
      rec('橫排展開尺寸不變', tag, dh <= TOL && dw <= TOL && dt <= TOL, Math.max(dh, dw, dt), `高度差 ${fmt(dh)}px，寬度差 ${fmt(dw)}px，--tw ${hx.tw} vs 收合 ${h.tw}`);
    }
    if (W === 320 && N === 7) rec('最愛 x 位置', `${base} 直排 vs 橫排`, near(v.tabs[0].l, h.tabs[0].l), Math.abs(v.tabs[0].l - h.tabs[0].l), `直排 ${fmt(v.tabs[0].l)}，橫排 ${fmt(h.tabs[0].l)}`);
    rec('直排不橫向溢出', `${base} 直排`, v.sw <= v.cw, v.sw - v.cw, `scrollWidth ${v.sw} / clientWidth ${v.cw}（預期 scrollWidth ≤ clientWidth）`);
    rec('many 旗標', `${base} 直排`, v.many === (N > 10), 1, `many=${v.many}（預期 ${N > 10}）`);
    if (v.many) {
      const room = v.sh - v.ch, hs = v.tabs.map(t => t.h);
      const problems = [];
      if (v.oy !== 'auto') problems.push(`overflow-y=${v.oy}（預期 auto）`);
      if (over) {
        if (!(room > 4)) problems.push(`scrollHeight-clientHeight=${room}（預期 > 4）`);
        if (!(sc > 0)) problems.push(`scrollTop 設 50 後讀回 ${sc}（預期 > 0）`);
        if (!hs.every(x => near(x, H))) problems.push(`按鈕高度 ${fmt(worst(hs, H))}px（預期 ${H}）`);
      }
      rec('直排可捲動', `${base} 直排`, !problems.length, problems.length, problems.length ? problems.join('；') : `overflow-y=${v.oy}，scrollHeight-clientHeight=${room}，scrollTop 讀回 ${sc}`);
    }
    await ctx.close();
  }
} catch (e) { crashed = e; }
await browser.close();
await new Promise(ok => server.close(ok));
if (crashed) { console.error('執行失敗：' + (crashed.stack || crashed)); process.exit(2); }

if (verbose) for (const r of results) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.inv}  ${r.tag} -> ${r.msg}`);
let failedInv = 0;
for (const inv of INV) {
  const rs = results.filter(r => r.inv === inv); if (!rs.length) continue;
  const f = rs.filter(r => !r.ok);
  if (!f.length) { console.log(`PASS ${inv} (${rs.length} 組)`); continue; }
  failedInv++;
  const w = f.reduce((a, r) => r.dev > a.dev ? r : a, f[0]);
  console.log(`FAIL ${inv} 最差：${w.tag} -> ${w.msg} [${f.length}/${rs.length} 組失敗]`);
}
console.log(`
${lang === 'en' ? '[英文] ' : lang === 'cs' ? '[捷克語] ' : ''}共 ${COMBOS.length} 組情境，失敗不變量 ${failedInv}，耗時 ${((Date.now() - T0) / 1000).toFixed(1)} 秒`);
process.exit(failedInv ? 1 : 0);
