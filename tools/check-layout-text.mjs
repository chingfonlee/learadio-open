// 文字版面量測（中英捷）：node tools/check-layout-text.mjs [web 根目錄，預設 ./web] [--lang zh|en|cs|both|all] [--verbose]
// 無頭 Chrome、本機伺服器、合成資料；寬 360／390／430 × 高 844（直式），打開各畫面量文字元素：
//   截斷／溢出（scrollWidth > clientWidth + 1、文字超出 overflow 非 visible 的祖先或視窗）、超出容器／視窗、
//   按鈕與標籤換行數比中文多、整列高度比中文高、同列元素重疊。
// --lang en／cs 仍會先跑中文當基準（換行與列高要和中文比），只是不列中文結果；both＝中文＋英文（預設）、all＝中文＋英文＋捷克語。
// --widths 320,375,390 改量測寬度（預設 360,390,430）；--fails 列出每一筆失敗（預設只列各項最差）。
// 環境：LR_PW_DIR=<含 node_modules/playwright-core 的資料夾>，LR_CHROME=<Chrome／Edge>（可省略）。
// 結束碼：0 全過；1 英文、捷克語或中文有 FAIL（中文另列）；2 環境不足或執行錯誤。
// 省略號截斷元素（ELLIPSIS）的截斷／溢出不判中文、只列 INFO；非中文（英文、捷克語）溢出不得大於中文同寬同狀態（中文 ≤ 容差時英文也須 ≤ 容差），其餘檢查照常嚴格。
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';

const args = process.argv.slice(2);
const verbose = args.includes('--verbose');
const li = args.indexOf('--lang'), langArg = li >= 0 ? args[li + 1] : 'both';
if (!['zh', 'en', 'cs', 'both', 'all'].includes(langArg)) { console.error('--lang 只接受 zh、en、cs、both、all'); process.exit(2); }
const webRoot = path.resolve(args.find((a, i) => !a.startsWith('--') && !(li >= 0 && i === li + 1) && !(args.indexOf('--widths') >= 0 && i === args.indexOf('--widths') + 1)) || './web');
const LANGS = langArg === 'zh' ? ['zh'] : langArg === 'cs' ? ['zh', 'cs'] : langArg === 'all' ? ['zh', 'en', 'cs'] : ['zh', 'en'];
const REPORT = langArg === 'both' ? ['zh', 'en'] : langArg === 'all' ? ['zh', 'en', 'cs'] : [langArg];
const LNAME = { zh: '中文', en: '英文', cs: '捷克語' }, HTML_LANG = { zh: 'zh-Hant', en: 'en', cs: 'cs' };
const wi = args.indexOf('--widths');
const WIDTHS = wi >= 0 ? String(args[wi + 1]).split(',').map(Number) : [360, 390, 430];
if (!WIDTHS.length || WIDTHS.some(w => !(w >= 280 && w <= 1000))) { console.error('--widths 格式：320,375,390'); process.exit(2); }
const showFails = args.includes('--fails');
const VH = 844, TOL = 1, T0 = Date.now();

function need(msg) {
  console.error('環境不足：' + msg + '\n安裝（裝在專案外）：mkdir <資料夾> && cd <資料夾> && npm init -y && npm i playwright-core\n執行：LR_PW_DIR=<資料夾> node tools/check-layout-text.mjs；瀏覽器可用 LR_CHROME 指定。');
  process.exit(2);
}
let chromium;
try { chromium = createRequire(path.join(path.resolve(process.env.LR_PW_DIR || '.'), 'x.js'))('playwright-core').chromium; } catch { need('找不到 playwright-core。'); }
const exe = [process.env.LR_CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find(p => p && fs.existsSync(p));
if (!exe) need('找不到 Chrome／Edge。');
if (!fs.existsSync(path.join(webRoot, 'index.html'))) need('web 根目錄沒有 index.html：' + webRoot);

const MIME = { '.html': 'text/html;charset=utf-8', '.js': 'text/javascript;charset=utf-8', '.css': 'text/css;charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html';
  const f = path.join(webRoot, u);
  if (u === '/sw.js' || !f.startsWith(webRoot + path.sep)) { r.writeHead(404); return r.end(); }
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(d); });
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const origin = 'http://127.0.0.1:' + server.address().port;

const STATIONS = [
  { id: 's1', group: '自訂', name: 'FM 1', url: 'https://stream.invalid/one' },
  { id: 's2', group: '自訂', name: 'FM 2', url: 'https://stream.invalid/two' },
  { id: 's3', group: 'g_t1', name: 'FM 3', url: 'https://stream.invalid/three' },
];
const GROUPS = [{ id: 'g_t1', name: 'G1', icon: 'news' }];
const MANY = Array.from({ length: 7 }, (_, i) => ({ id: 'g_m' + i, name: 'G' + (i + 2), icon: ['news', 'note', 'globe', 'bolt'][i % 4] }));
const AI_PASTE = ['FM A | https://stream.invalid/a.mp3', 'FM B | https://stream.invalid/b.m3u8', 'FM C | https://stream.invalid/c.mp3', 'FM D | https://stream.invalid/d.mp3', 'FM E | https://stream.invalid/e.mp3', 'FM F | https://stream.invalid/f.mp3', 'FM G | http://stream.invalid/g.mp3', 'note line'].join('\n');
const LIST_JSON = JSON.stringify({ app: 'LeaRadio', type: 'station-list', version: 1, customStations: [{ id: 'x1', group: '自訂', name: 'FM X', url: 'https://stream.invalid/x' }, { id: 'x2', group: '自訂', name: 'FM Y', url: 'https://stream.invalid/y' }] });
const DONE = { tourDone: 1, aiTipDone: 1, settingsTipDone: 1 };

// 量測規格：items { n 名稱, s 選擇器, k 種類 btn|label|text|box|select, c 容器選擇器, vy 也檢查垂直超出視窗 }；rows { n, s 子元素選擇器 }
const BAR = { items: [{ n: '#nowGroup', s: '#nowGroup', k: 'text', c: '#bar' }, { n: '#nowStatus', s: '#nowStatus', k: 'text', c: '#bar' }, { n: '#nowName', s: '#nowName', k: 'text', c: '#bar' },
  { n: '#bar .controls button', s: '#bar .controls button', k: 'box', c: '#bar' }],
  rows: [{ n: '#bar 列', s: '#bar > *' }, { n: '#bar .metarow', s: '#bar .metarow > *' }, { n: '#bar .controls', s: '#bar .controls > *' }] };
const TABS = { items: [{ n: '#tabs .tab', s: '#tabs .tab', k: 'box', c: '.browse' }, { n: '#tabMore', s: '#tabMore', k: 'box' }, { n: '#tabHint', s: '#tabHint', k: 'text', c: 'main' }, { n: '#paneEmpty', s: '#paneEmpty', k: 'text', c: 'main' },
  { n: '#tabList .name', s: '#tabList .name', k: 'text' }, { n: '#tabList .tag', s: '#tabList .tag', k: 'text' }, { n: '#btnAdd', s: '#btnAdd', k: 'btn' }],
  rows: [{ n: '#tabs', s: '#tabs .tab' }, { n: '.topbar 按鈕', s: '#btnSleep,#btnTheme,#btnLayout,#btnSettings' }] };
const DLG = c => [{ n: c + ' h2', s: c + ' h2', k: 'text', c }, { n: c + ' .actions button', s: c + ' .actions button', k: 'btn', c }];
const ACT = c => ({ n: c + ' .actions', s: c + ' .actions > button' });
const SETTINGS = { items: [...DLG('#dlgSettings'), { n: '.sethead-btns button', s: '.sethead-btns button', k: 'box', c: '#dlgSettings' }, { n: '#palettes button', s: '#palettes button', k: 'btn', c: '#dlgSettings' },
  { n: '#setGrid .tile', s: '#setGrid .tile', k: 'btn', c: '#dlgSettings' }, { n: '#toolPair .tile', s: '#toolPair .tile', k: 'btn', c: '#dlgSettings' },
  { n: '#resetMenu .rrow', s: '#resetMenu .rrow', k: 'btn', c: '#dlgSettings' }, { n: '#backupMenu .rrow', s: '#backupMenu .rrow', k: 'btn', c: '#dlgSettings' }],
  rows: [{ n: '.sethead', s: '.sethead > *' }, { n: '#palettes', s: '#palettes > *' }, { n: '#setGrid', s: '#setGrid > *' }, { n: '#toolPair', s: '#toolPair > *' }, ACT('#dlgSettings')] };
const LANGDLG = { items: [...DLG('#dlgLang'), { n: '#langList button', s: '#langList .mvopt > span', k: 'label', c: '#dlgLang' }, { n: '#langList .mvopt', s: '#langList .mvopt', k: 'box', c: '#dlgLang' }],
  rows: [{ n: '#langList .mvopt', g: '#langList .mvopt', s: ':scope > *' }, ACT('#dlgLang')] };
const IMPORT = { items: [...DLG('#dlgImport'), { n: '#impSummary', s: '#impSummary', k: 'text', c: '#dlgImport' }, { n: '.impopt span', s: '#dlgImport .impopt span', k: 'label', c: '#dlgImport' },
  { n: '#impWarn', s: '#impWarn', k: 'text', c: '#dlgImport' }, { n: '#impAi .field span', s: '#impAi .field > span', k: 'label', c: '#dlgImport' }, { n: '#impCat', s: '#impCat', k: 'select', c: '#dlgImport' },
  { n: '#impAiNote', s: '#impAiNote', k: 'text', c: '#dlgImport' }, { n: '#impListWrap .field-title', s: '#impListWrap .field-title', k: 'label', c: '#dlgImport' },
{ n: '#impList .pvst', s: '#impList .pvst', k: 'text', c: '#impList li' }, { n: '#impList .pvbtn', s: '#impList .pvbtn', k: 'box', c: '#impList li' },
  { n: '#impMore', s: '#impMore', k: 'btn', c: '#dlgImport' }, { n: '#impListWrap .hint', s: '#impListWrap .hint', k: 'text', c: '#dlgImport' }, { n: '#impSkipSum', s: '#impSkipSum', k: 'label', c: '#dlgImport' }],
  rows: [{ n: '#impList li', g: '#impList li', s: ':scope > *' }, ACT('#dlgImport')] };
const TOAST = { items: [{ n: '#toastText', s: '#toastText', k: 'text', c: '#toast', vy: true }, { n: '#toast 按鈕', s: '#toast .toast-actions button', k: 'btn', c: '#toast', vy: true }, { n: '#toast', s: '#toast', k: 'box', vy: true }],
  rows: [{ n: '#toast 文字與按鈕', s: '#toastText,#toast .toast-actions', noH: true }, { n: '.toast-actions', s: '#toast .toast-actions > button' }] };
const UNDOBAR = { items: [{ n: '#undoText', s: '#undoText', k: 'text', c: '#undoBar' }, { n: '#btnUndo', s: '#btnUndo', k: 'btn', c: '#undoBar' }], rows: [{ n: '#undoBar', s: '#undoBar > *' }] };
const CONFIRM = { items: [{ n: '#cfTitle', s: '#cfTitle', k: 'text', c: '#dlgConfirm' }, { n: '#cfText', s: '#cfText', k: 'text', c: '#dlgConfirm' }, { n: '#dlgConfirm .actions button', s: '#dlgConfirm .actions button', k: 'btn', c: '#dlgConfirm' }], rows: [ACT('#dlgConfirm')] };
const EMPTY = { items: [{ n: '#emptyTitle', s: '#emptyTitle', k: 'text', c: '#emptyState' }, { n: '.empty-state button', s: '#emptyState button', k: 'btn', c: '#emptyState' }, { n: '#emptyState p', s: '#emptyState p', k: 'text', c: '#emptyState' }],
  rows: [{ n: '空白狀態按鈕', s: '#emptyState button:not(.textbtn)' }] };
const TOUR1 = { items: [{ n: '.lrt-note', s: '.lrt-root .lrt-note', k: 'box', vy: true }, { n: '.lrt-note b', s: '.lrt-root .lrt-note b', k: 'label', c: '.lrt-note' }, { n: '.lrt-note span', s: '.lrt-root .lrt-note span', k: 'text', c: '.lrt-note' },
  { n: '.lrt-hint', s: '.lrt-root .lrt-hint', k: 'text', c: '.lrt-foot' }, { n: '.lrt-ok', s: '.lrt-root .lrt-ok', k: 'btn', vy: true }],
  rows: [{ n: '便條互相', s: '.lrt-root .lrt-note', noH: true }, { n: '.lrt-foot', s: '.lrt-root .lrt-foot > *' }, { n: '便條與四顆按鈕', s: '.lrt-root .lrt-note,#btnSleep,#btnTheme,#btnLayout,#btnSettings', noH: true }] };
const TOUR2 = { items: [{ n: '.lrt-guide', s: '.lrt-root .lrt-guide', k: 'box', vy: true }, { n: '.lrt-guide h3', s: '.lrt-root .lrt-guide h3', k: 'label', c: '.lrt-guide' }, { n: '.lrt-guide li span', s: '.lrt-root .lrt-guide li span', k: 'text', c: '.lrt-guide' },
  { n: '.lrt-guide .tip/.body/.where', s: '.lrt-root .lrt-guide .tip,.lrt-root .lrt-guide .body,.lrt-root .lrt-guide .where', k: 'text', c: '.lrt-guide' }, { n: '.lrt-hint', s: '.lrt-root .lrt-hint', k: 'text', c: '.lrt-foot' }, { n: '.lrt-ok', s: '.lrt-root .lrt-ok', k: 'btn', vy: true }],
  rows: [{ n: '.lrt-foot', s: '.lrt-root .lrt-foot > *' }] };
const SETTOUR = { items: [{ n: '.lrt-sh .lrt-note', s: '.lrt-sh .lrt-note', k: 'box', c: '#dlgSettings' }, { n: '.lrt-sh h3', s: '.lrt-sh h3', k: 'label', c: '.lrt-note' }, { n: '.lrt-sh .body/.tip', s: '.lrt-sh .body,.lrt-sh .tip', k: 'text', c: '.lrt-note' },
  { n: '.lrt-sh li span', s: '.lrt-sh li span', k: 'text', c: '.lrt-note' }, { n: '.lrt-sh .cnt', s: '.lrt-sh .cnt', k: 'label', c: '.lrt-note' }, { n: '.lrt-sh .lrt-ok', s: '.lrt-sh .lrt-ok', k: 'btn', c: '.lrt-note' }],
  rows: [{ n: '.lrt-shfoot', s: '.lrt-sh .lrt-shfoot > *' }] };
const AI = { items: [...DLG('#dlgAI'), { n: '.aihead', s: '#dlgAI .aihead', k: 'label', c: '#dlgAI' }, { n: '#dlgAI .field span', s: '#dlgAI .field > span', k: 'label', c: '#dlgAI' },
  { n: '#aiLang/#aiRegion/#aiGenre', s: '#aiLang,#aiRegion,#aiGenre', k: 'select', c: '#dlgAI' }, { n: '#btnAiCopy', s: '#btnAiCopy', k: 'btn', c: '#dlgAI' }, { n: '#aiCopyMsg', s: '#aiCopyMsg', k: 'text', c: '#dlgAI' },
  { n: '#dlgAI summary', s: '#dlgAI summary', k: 'label', c: '#dlgAI' }, { n: '#dlgAI .hint', s: '#dlgAI .hint', k: 'text', c: '#dlgAI' }],
  rows: [{ n: '.aiopts', s: '#dlgAI .aiopts > *' }, ACT('#dlgAI')] };

// 在頁面內量測
const MEASURE = spec => {
  const vw = document.documentElement.clientWidth, vh = innerHeight;
  const shown = e => { if (e.closest('[hidden]')) return false; const r = e.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false; const cs = getComputedStyle(e); return cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const box = r => ({ l: r.left, t: r.top, r: r.right, b: r.bottom });
  const textRects = e => {
    const out = [], w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), rg = document.createRange();
    for (let n; (n = w.nextNode());) {
      if (!n.nodeValue.trim() || n.parentElement.closest('svg,[hidden],[aria-hidden="true"]') && !e.closest('[aria-hidden="true"]')) continue;
      rg.selectNodeContents(n); for (const r of rg.getClientRects()) if (r.width > 0.5) out.push(r);
    }
    return out;
  };
  const lineCount = rs => { const tops = rs.map(r => [r.top, r.height]).sort((a, b) => a[0] - b[0]); let n = 0, last = -1e9; for (const [t, h] of tops) if (t > last + h * 0.5) { n++; last = t; } return n; };
  const clipOf = e => {
    let c = { l: 0, r: vw, t: -1e9, b: 1e9 }, ys = false;
    for (let a = e; a && a !== document.documentElement; a = a.parentElement) {
      const cs = getComputedStyle(a);
      const ox = cs.overflowX, oy = cs.overflowY;
      if (ox !== 'visible' || oy !== 'visible') {
        const r = a.getBoundingClientRect(), bl = parseFloat(cs.borderLeftWidth) || 0, bt = parseFloat(cs.borderTopWidth) || 0;
        const L = r.left + bl, T = r.top + bt;
        if (ox !== 'visible') { c.l = Math.max(c.l, L); c.r = Math.min(c.r, L + a.clientWidth); }
        if (oy === 'auto' || oy === 'scroll') ys = true;
        else if (!ys && (oy === 'hidden' || oy === 'clip')) { c.t = Math.max(c.t, T); c.b = Math.min(c.b, T + a.clientHeight); }
      }
    }
    return c;
  };
  const items = [];
  for (const it of spec.items) {
    [...document.querySelectorAll(it.s)].forEach((e, i) => {
      if (!shown(e)) return;
      const r = e.getBoundingClientRect(), cs = getComputedStyle(e), inline = cs.display === 'inline';
      const rec = { n: it.n, i, k: it.k, w: +r.width.toFixed(1), h: +r.height.toFixed(1), text: '', ov: 0, ovWhy: '', out: 0, outWhy: '', lines: 0 };
      const setOv = (v, why) => { if (v > rec.ov) { rec.ov = +v.toFixed(1); rec.ovWhy = why; } };
      const setOut = (v, why) => { if (v > rec.out) { rec.out = +v.toFixed(1); rec.outWhy = why; } };
      if (it.k === 'select') {
        const o = e.options[e.selectedIndex]; rec.text = o ? o.text : '';
        const sp = document.createElement('span'); sp.textContent = rec.text; sp.style.cssText = `position:absolute;visibility:hidden;white-space:pre;font:${cs.font};letter-spacing:${cs.letterSpacing}`;
        document.body.appendChild(sp); const tw = sp.getBoundingClientRect().width; sp.remove();
        const avail = e.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
        setOv(tw - avail, `選取項文字寬 ${tw.toFixed(1)} > 可用 ${avail.toFixed(1)}`); rec.lines = 1;
      } else if (it.k !== 'box') {
        const rs = textRects(e); rec.text = e.textContent.trim().replace(/\s+/g, ' ');
        rec.lines = lineCount(rs);
        if (!inline) {
          setOv(e.scrollWidth - e.clientWidth, `scrollWidth ${e.scrollWidth} > clientWidth ${e.clientWidth}`);
          if (it.k === 'btn' || it.k === 'label') setOv(e.scrollHeight - e.clientHeight, `scrollHeight ${e.scrollHeight} > clientHeight ${e.clientHeight}`);
        }
        if (rs.length) {
          const tb = { l: Math.min(...rs.map(x => x.left)), r: Math.max(...rs.map(x => x.right)), t: Math.min(...rs.map(x => x.top)), b: Math.max(...rs.map(x => x.bottom)) }, c = clipOf(e);
          setOv(tb.r - c.r, `文字右緣超出裁切邊界 ${(tb.r - c.r).toFixed(1)}px`); setOv(c.l - tb.l, `文字左緣超出裁切邊界`);
          setOv(tb.b - c.b, `文字下緣被裁切 ${(tb.b - c.b).toFixed(1)}px`);
        }
      } else rec.text = (e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' ');
      setOut(r.right - vw, `右緣超出視窗 ${(r.right - vw).toFixed(1)}px`); setOut(-r.left, '左緣超出視窗');
      if (it.vy) { setOut(r.bottom - vh, '下緣超出視窗'); setOut(-r.top, '上緣超出視窗'); }
      const ce = it.c && e.parentElement && e.parentElement.closest(it.c);
      if (ce) { const p = ce.getBoundingClientRect(); setOut(r.right - p.right, `右緣超出容器 ${it.c} ${(r.right - p.right).toFixed(1)}px`); setOut(p.left - r.left, `左緣超出容器 ${it.c}`); }
      rec.text = rec.text.slice(0, 40); items.push(rec);
    });
  }
  const rows = [];
  for (const rw of spec.rows) {
    const groups = rw.g ? [...document.querySelectorAll(rw.g)].filter(shown).map(g => [...g.querySelectorAll(rw.s)]) : [[...document.querySelectorAll(rw.s)]];
    groups.forEach((all, gi) => {
      const els = all.filter(shown); if (!els.length) return;
      const bs = els.map(e => box(e.getBoundingClientRect()));
      let ov = 0, pair = '';
      for (let a = 0; a < bs.length; a++) for (let b = a + 1; b < bs.length; b++) {
        if (els[a].contains(els[b]) || els[b].contains(els[a])) continue;
        const w = Math.min(bs[a].r, bs[b].r) - Math.max(bs[a].l, bs[b].l), h = Math.min(bs[a].b, bs[b].b) - Math.max(bs[a].t, bs[b].t);
        if (w > TOL_ && h > TOL_ && Math.min(w, h) > ov) { ov = +Math.min(w, h).toFixed(1); const d = e => (e.id ? '#' + e.id : e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : '')) + (e.textContent.trim() ? '「' + e.textContent.trim().slice(0, 14) + '」' : ''); pair = d(els[a]) + ' × ' + d(els[b]); }
      }
      const H = Math.max(...bs.map(x => x.b)) - Math.min(...bs.map(x => x.t));
      rows.push({ n: rw.n + (rw.g ? '#' + gi : ''), count: els.length, h: +H.toFixed(1), ov, pair, noH: !!rw.noH });
    });
  }
  return { items, rows, lang: document.documentElement.lang };
};
const MEASURE_SRC = `(${MEASURE.toString().replace(/TOL_/g, String(TOL))})`;

async function settle(page) {
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => document.getAnimations().forEach(a => { try { a.finish(); } catch { /* 無限動畫 */ } }));
  await page.waitForTimeout(60);
}

async function openCtx(browser, W, lang, flags, stations, extra = {}) {
  const ctx = await browser.newContext({ locale: 'zh-TW', viewport: { width: W, height: VH }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await ctx.route(u => !u.href.startsWith(origin + '/'), r => r.abort());
  await ctx.route(u => u.hostname.endsWith('.invalid'), () => {});
  const seed = { 'lr.migratedB': '1', 'lr.stations': JSON.stringify(stations), 'lr.customGroups': JSON.stringify(extra.groups || GROUPS), 'lr.firstUse': String(Date.now()) };
  for (const k in flags) seed['lr.' + k] = JSON.stringify(flags[k]);
  if (lang !== 'zh') seed['lr.lang'] = JSON.stringify(lang);
  if (extra.layout) seed['lr.layout'] = JSON.stringify(extra.layout);
  await ctx.addInitScript(s => {
    HTMLMediaElement.prototype.play = function () { return Promise.resolve(); };
    HTMLMediaElement.prototype.canPlayType = () => '';
    if (sessionStorage.getItem('__seeded')) return; sessionStorage.setItem('__seeded', '1');
    localStorage.clear(); for (const k in s) localStorage.setItem(k, s[k]);
  }, seed);
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  return { ctx, page, errs };
}

// 每個情境：{ screen, flags, stations, extra, url, steps: [[state, async page => {...}, spec]] }
const SCEN = [
  { screen: '狀態列與播放列', flags: DONE, stations: STATIONS, steps: [
    ['未選電台', async () => {}, BAR],
    ['選台連線中', async p => { await p.click('#tabs .tab[data-key="自訂"]'); await p.click('#tabList li .info >> nth=0'); }, BAR],
    ['播放中', async p => { await p.evaluate(() => audio.dispatchEvent(new Event('playing'))); }, BAR],
    ['緩衝中', async p => { await p.evaluate(() => audio.dispatchEvent(new Event('waiting'))); }, BAR],
    ['離線', async p => { await p.evaluate(() => window.dispatchEvent(new Event('offline'))); }, BAR],
    ['重試倒數', async p => { await p.evaluate(() => { retryPending = false; retryDelay = 4000; scheduleRetry('test'); }); }, BAR],
  ] },
  { screen: '分頁標籤', flags: DONE, stations: STATIONS, extra: { groups: [...GROUPS, ...MANY] }, steps: [
    ['直排最愛', async () => {}, TABS],
    ['直排分類', async p => { await p.click('#tabs .tab[data-key="自訂"]'); }, TABS],
    ['直排最近', async p => { await p.click('#tabs .tab[data-key="recent"]'); }, TABS],
    ['橫排', async p => { await p.click('#btnLayout'); await p.click('#tabs .tab[data-key="自訂"]'); }, TABS],
  ] },
  { screen: '空白狀態', flags: DONE, stations: [], steps: [['空白', async () => {}, EMPTY]] },
  { screen: '設定視窗', flags: DONE, stations: STATIONS, steps: [
    ['主畫面', async p => { await p.click('#btnSettings'); await p.waitForSelector('#dlgSettings[open]'); }, SETTINGS],
    ['重設展開', async p => { await p.click('#btnReset'); }, SETTINGS],
    ['重設完成字樣', async p => { await p.click('#btnResetTabs'); await p.click('#btnResetOrder'); }, SETTINGS],
    ['備份展開', async p => { await p.click('#btnReset'); await p.click('#btnBackup'); }, SETTINGS],
    ['清空確認框', async p => { await p.click('#btnReset'); await p.click('#btnResetAll'); await p.waitForSelector('#dlgConfirm[open]'); }, CONFIRM],
  ] },
  { screen: '語言清單', flags: DONE, stations: STATIONS, steps: [
    ['開啟', async p => { await p.click('#btnSettings'); await p.waitForSelector('#dlgSettings[open]'); await p.click('#btnLang'); await p.waitForSelector('#dlgLang[open]'); }, LANGDLG],
  ] },
  { screen: 'AI 匯入選單', flags: DONE, stations: STATIONS, steps: [
    ['空白', async p => { await p.click('#btnSettings'); await p.click('#btnAiImport'); await p.waitForSelector('#dlgAI[open]'); }, AI],
    ['輸入後', async p => { await p.fill('#aiQuery', 'jazz'); await p.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => {} } })); await p.click('#btnAiCopy'); await p.evaluate(() => { document.getElementById('aiPromptBox').open = true; document.getElementById('aiNote').open = true; }); }, AI],
  ] },
  { screen: '匯入預覽', flags: DONE, stations: STATIONS, steps: [
    ['AI 預覽', async p => {
      await p.click('#btnSettings'); await p.click('#btnAiImport'); await p.waitForSelector('#dlgAI[open]');
      await p.evaluate(v => { document.getElementById('aiPaste').value = v; }, AI_PASTE); await p.click('#btnAiPreview'); await p.waitForSelector('#dlgImport[open]');
      await p.evaluate(() => { const d = document.getElementById('impSkip'); if (d) d.open = true; });
    }, IMPORT],
    ['AI 預覽新分類', async p => { await p.evaluate(() => { const s = document.getElementById('impCat'); if ([...s.options].some(x => x.value === '@new')) { s.value = '@new'; s.dispatchEvent(new Event('change')); } }); }, IMPORT],
  ] },
  { screen: '匯入預覽', flags: DONE, stations: STATIONS, steps: [
    ['清單預覽', async p => {
      await p.click('#btnSettings'); await p.click('#btnBackup'); await p.click('#btnImportText');
      await p.evaluate(v => { document.getElementById('listText').value = v; }, LIST_JSON); await p.click('#btnListTextGo'); await p.waitForSelector('#dlgImport[open]');
    }, IMPORT],
    ['取代模式', async p => { await p.check('#dlgImport input[value="replace"]'); }, IMPORT],
  ] },
  { screen: '提示框與 showUndo', flags: DONE, stations: STATIONS, steps: [
    ['移動電台（有復原）', async p => { await p.evaluate(() => showUndo(t('station.moved', { name: 'FM 1', group: groupLabel('g_t1') }), () => {})); }, TOAST],
    ['移除電台（有復原）', async p => { await p.evaluate(() => showUndo(t('station.removed', { name: 'FM 1' }), () => {})); }, TOAST],
    ['清空完成（有復原）', async p => { await p.evaluate(() => showUndo(t('settings.reset.all.doneTitle') + '\n' + t('settings.reset.all.doneBody', { n: 3, m: 1 }), () => {})); }, TOAST],
    ['複製清單（只有確定）', async p => { await p.evaluate(() => showUndo(t('backup.copyDone') + '\n' + exportNote() + skipNote(), null)); }, TOAST],
    ['匯入完成（實際流程）', async p => {
      await p.evaluate(() => hideUndo()); await p.click('#btnSettings'); await p.click('#btnBackup'); await p.click('#btnImportText');
      await p.evaluate(v => { document.getElementById('listText').value = v; }, LIST_JSON); await p.click('#btnListTextGo'); await p.waitForSelector('#dlgImport[open]');
      await p.click('#btnImpGo'); await p.waitForSelector('#toast:not([hidden])');
    }, TOAST],
    ['電台管理內 undoBar', async p => { await p.evaluate(() => hideUndo()); await p.click('#btnSettings'); await p.click('#btnManage'); await p.waitForSelector('#dlgManage[open]'); await p.evaluate(() => showUndo(t('station.removed', { name: 'FM 1' }), () => {})); }, UNDOBAR],
  ] },
  { screen: '右上導覽便條', flags: {}, stations: [], steps: [
    ['第 1 頁', async p => { await p.waitForSelector('.lrt-root[data-phase="done"]'); }, TOUR1],
    ['第 2 頁 AI 搜尋', async p => { await p.evaluate(() => LRTour.advance()); await p.waitForFunction(() => { const s = LRTour.state(); return s && s.stage === 'a2a' && s.phase === 'done'; }); }, TOUR2],
    ['第 3 頁手動新增', async p => { await p.evaluate(() => LRTour.advance()); await p.waitForFunction(() => { const s = LRTour.state(); return s && s.stage === 'a2b' && s.phase === 'done'; }); }, TOUR2],
  ] },
  { screen: '右上導覽便條（老使用者）', flags: { aiTipDone: 1, settingsTipDone: 1 }, stations: STATIONS, steps: [
    ['第 1 頁', async p => { await p.waitForSelector('.lrt-root[data-phase="done"]'); }, TOUR1],
  ] },
  { screen: '設定導覽', flags: { tourDone: 1, aiTipDone: 1 }, stations: STATIONS, steps: Array.from({ length: 7 }, (_, i) => [`第 ${i + 1} 頁`, async p => {
    if (i === 0) await p.click('#btnSettings');
    else if (await p.evaluate(n => { const s = document.querySelector('.lrt-sh'); return !s || +s.dataset.total < n; }, i + 1)) return 'skip';
    else await p.click('.lrt-sh .lrt-ok');
    await p.waitForSelector(`.lrt-sh[data-page="${i + 1}"][data-phase="done"]`);
  }, SETTOUR]) },
];

const data = new Map();   // key -> { zh, en }
const notes = [];
const browser = await chromium.launch({ executablePath: exe, headless: true });
let crashed = null;
try {
  for (const lang of LANGS) for (const W of WIDTHS) for (const sc of SCEN) {
    const { ctx, page, errs } = await openCtx(browser, W, lang, sc.flags, sc.stations, sc.extra);
    try {
      await page.goto(origin + '/index.html'); await page.waitForLoadState('load'); await page.waitForTimeout(400);
      const got = await page.evaluate(() => document.documentElement.lang);
      if (got !== HTML_LANG[lang]) throw new Error(`語言沒生效：html lang=${got}`);
      for (const [state, act, spec] of sc.steps) {
        let r; try { r = await act(page); } catch (e) { throw new Error(`${state}：${String(e.message || e).split('\n')[0]}`); } if (r === 'skip') { notes.push(`[${lang}] ${sc.screen}／${state}／${W}px：頁面不存在，略過`); continue; }
        await settle(page);
        const m = await page.evaluate(MEASURE_SRC + '(' + JSON.stringify(spec) + ')');
        const tag = `${sc.screen}｜${state}｜${W}px`;
        if (!m.items.length && !m.rows.length) notes.push(`[${lang}] ${tag}：沒有可量的元素`);
        for (const it of m.items) { const k = `I|${tag}|${it.n}#${it.i}`; const d = data.get(k) || { screen: sc.screen, state, W, n: it.n, i: it.i, kind: 'I' }; d[lang] = it; data.set(k, d); }
        for (const rw of m.rows) { const k = `R|${tag}|${rw.n}`; const d = data.get(k) || { screen: sc.screen, state, W, n: rw.n, kind: 'R' }; d[lang] = rw; data.set(k, d); }
      }
      if (errs.length) notes.push(`[${lang}] ${sc.screen}／${W}px 頁面錯誤：${errs.join('；').slice(0, 200)}`);
    } catch (e) { crashed = new Error(`[${lang}] ${sc.screen}／${W}px：${String(e.message || e).split('\n')[0]}`); throw crashed; }
    finally { await ctx.close(); }
  }
} catch (e) { crashed = crashed || e; }
await browser.close();
server.closeAllConnections?.(); await new Promise(ok => server.close(ok));
if (crashed) { console.error('執行失敗：' + (crashed.stack || crashed)); process.exit(2); }

// 判定
const CHECKS = ['截斷／溢出', '超出容器／視窗', '換行比中文多', '列高比中文高', '重疊'];
const ELLIPSIS = new Set(['#nowStatus', '#nowName']);
const res = [], info = [];   // res: { lang, screen, check, ok, dev, msg }
const q = s => `「${s}」`;
for (const d of data.values()) for (const lang of REPORT) {
  const m = d[lang], z = d.zh; if (!m) continue;
  const where = `${d.state}｜${d.W}px｜${d.n}${d.kind === 'I' ? '#' + d.i : ''}`;
  const zhv = (f, unit = 'px') => z && lang !== 'zh' ? `（中文 ${f(z)}${unit}）` : '';
  if (d.kind === 'I') {
    if (ELLIPSIS.has(d.n)) {
      if (lang !== 'zh' && z) res.push({ lang, screen: d.screen, check: '截斷／溢出', ok: m.ov <= Math.max(z.ov, TOL), dev: m.ov - z.ov, msg: `${where} ${q(m.text)} 溢出 ${m.ov}px 大於中文 ${z.ov}px` });
      else if (lang !== 'zh') res.push({ lang, screen: d.screen, check: '截斷／溢出', ok: m.ov <= TOL, dev: m.ov, msg: `${where} ${q(m.text)} 溢出 ${m.ov}px（無中文基準）` });
      if (m.ov > TOL || (z && z.ov > TOL)) info.push(`[${lang}] ${d.screen}｜${where} 省略號截斷 ${lang !== 'zh' && z ? `中文 ${q(z.text)} ${z.ov}px／${LNAME[lang]} ${q(m.text)} ${m.ov}px` : `${q(m.text)} ${m.ov}px`}`);
    } else res.push({ lang, screen: d.screen, check: '截斷／溢出', ok: m.ov <= TOL, dev: m.ov, msg: `${where} ${q(m.text)} 溢出 ${m.ov}px：${m.ovWhy}${zhv(x => x.ov)}` });
    res.push({ lang, screen: d.screen, check: '超出容器／視窗', ok: m.out <= TOL, dev: m.out, msg: `${where} ${q(m.text)} ${m.outWhy || '超出 0px'}${zhv(x => x.out)}` });
    if ((m.k === 'btn' || m.k === 'label') && lang !== 'zh' && z) res.push({ lang, screen: d.screen, check: '換行比中文多', ok: m.lines <= z.lines, dev: m.lines - z.lines, msg: `${where} ${q(m.text)} 換行由 ${z.lines} 變 ${m.lines}（高 ${z.h}→${m.h}px）` });
  } else {
    res.push({ lang, screen: d.screen, check: '重疊', ok: m.ov <= TOL, dev: m.ov, msg: `${where} 重疊 ${m.ov}px：${m.pair}${zhv(x => x.ov)}` });
    if (lang !== 'zh' && z && !m.noH) res.push({ lang, screen: d.screen, check: '列高比中文高', ok: m.h <= z.h + TOL, dev: m.h - z.h, msg: `${where} 列高 ${z.h}→${m.h}px（+${(m.h - z.h).toFixed(1)}）` });
  }
}

if (verbose) {
  for (const d of data.values()) for (const lang of REPORT) {
    const m = d[lang]; if (!m) continue;
    const s = d.kind === 'I' ? `text=${q(m.text)} w=${m.w} h=${m.h} lines=${m.lines} ov=${m.ov} out=${m.out}${m.ovWhy && m.ov > TOL ? ' ' + m.ovWhy : ''}${m.outWhy && m.out > TOL ? ' ' + m.outWhy : ''}`
      : `n=${m.count} h=${m.h} 重疊=${m.ov}${m.pair ? ' ' + m.pair : ''}`;
    console.log(`  [${lang}] ${d.screen}｜${d.state}｜${d.W}px｜${d.n}${d.kind === 'I' ? '#' + d.i : ''}  ${s}`);
  }
  console.log('');
}
const screens = [...new Set(SCEN.map(s => s.screen))];
const failed = { zh: 0, en: 0, cs: 0 };
for (const lang of REPORT) {
  console.log(`== ${LNAME[lang]} ==`);
  for (const sc of screens) for (const ck of CHECKS) {
    const rs = res.filter(r => r.lang === lang && r.screen === sc && r.check === ck); if (!rs.length) continue;
    const f = rs.filter(r => !r.ok);
    if (!f.length) { console.log(`PASS ${sc}｜${ck} (${rs.length} 筆)`); continue; }
    failed[lang]++;
    const w = f.reduce((a, r) => r.dev > a.dev ? r : a, f[0]);
    console.log(`FAIL ${sc}｜${ck} 最差：${w.msg} [${f.length}/${rs.length} 筆]`);
    if (showFails) for (const r of [...new Set(f.map(x => x.msg))]) console.log('  - ' + r);
  }
}
for (const n of info) console.log('INFO ' + n);
for (const n of notes) console.log('註：' + n);
console.log(`\n寬 ${WIDTHS.join('／')} × 高 ${VH}；失敗項目：${REPORT.map(l => `${LNAME[l]} ${failed[l]}`).join('，')}${langArg === 'en' || langArg === 'cs' ? '（中文只當基準）' : ''}；耗時 ${((Date.now() - T0) / 1000).toFixed(1)} 秒`);
if (failed.zh) console.log('中文有 FAIL：中文應全部通過，請當作工具誤判或既有問題另外處理，不要調門檻。');
process.exit(failed.zh || failed.en || failed.cs ? 1 : 0);
