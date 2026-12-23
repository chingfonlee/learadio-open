// 提示框（復原／確定）與 AI 視窗按鈕：復原在左、確定在右；AI 視窗為「取消」：node tools/tests/ai-import/toast-actions.test.mjs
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


// 診斷：每個等待／點擊步驟失敗（含 playwright 預設 30 秒逾時）時，印出步驟名稱、各對話框與提示框狀態、
// 目標元素中心點實際接到事件的元素（被遮住時會看到遮罩）、最近的 pageerror，並存失敗截圖（CI 會上傳）。斷言與行為不變。
let P = null, ERRS = [], W = 0;
async function snap(sel) {
  if (!P) return '（無頁面）';
  return await P.evaluate(s => {
    const o = id => { const e = document.getElementById(id); return e ? (e.open !== undefined ? 'open=' + e.open : 'hidden=' + e.hidden) : '無此元素'; };
    let hit = null;
    const t = s && document.querySelector(s);
    if (t) { const b = t.getBoundingClientRect(), e = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); hit = { rect: [b.left, b.top, b.width, b.height].map(Math.round), top: e ? (e.id ? '#' + e.id : e.tagName + '.' + e.className) : null, same: e === t || !!(e && t.contains(e)) }; }
    return { readyState: document.readyState, toast: o('toast'), toastScrim: o('toastScrim'), dlgConfirm: o('dlgConfirm'), dlgAI: o('dlgAI'), dlgSettings: o('dlgSettings'), dlgManage: o('dlgManage'), openDialogs: [...document.querySelectorAll('dialog[open]')].map(d => d.id), tour: [...document.querySelectorAll('[class*=lrt]')].slice(0, 3).map(e => e.getAttribute('class')), active: document.activeElement && (document.activeElement.id || document.activeElement.tagName), target: s ? (t ? hit : '找不到 ' + s) : undefined };
  }, sel || null).then(x => JSON.stringify(x)).catch(e => '無法讀取狀態：' + e.message);
}
async function step(name, fn, sel) {
  try { return await fn(); } catch (e) {
    console.log(`  步驟失敗：${W}px「${name}」：${String(e.message).split(String.fromCharCode(10))[0]}`);
    console.log('    狀態：' + await snap(sel));
    console.log('    pageerror：' + (ERRS.slice(-5).join(' | ') || '（無）'));
    if (P) await P.screenshot({ path: path.join(shotDir, `toast-actions-fail-${W}.png`) }).catch(() => {});
    throw e;
  }
}
const click = (name, sel) => step(name, () => P.click(sel), sel);
const wait = (name, sel) => step(name, () => P.waitForSelector(sel), sel);
const waitFn = (name, fn) => step(name, () => P.waitForFunction(fn));

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  通過', m); } else { fail++; console.log('  失敗', m); } };
const ST = [{ id: 's1', group: 'g_a', name: '現有電台一', url: 'https://stream.test/main.wav' }, { id: 's2', group: '自訂', name: '現有電台二', url: 'https://existing.example.com/two.aac' }];
try {
  for (const w of [360, 390, 1280]) {
    const ctx = await browser.newContext({ locale: 'zh-TW', viewport: { width: w, height: 800 }, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', e => errs.push(String(e)));
    P = page; ERRS = errs; W = w;
    await step('開啟首頁', () => page.goto(base + '/'));
    await page.evaluate(s => { localStorage.clear(); localStorage.setItem('lr.migratedB', '1'); localStorage.setItem('lr.stations', JSON.stringify(s));
      // 已看過首次導覽與設定導覽：否則 tour.js 會在載入約 0.5 秒後、沒有對話框開著的瞬間出現，其「知道了」按鈕在 360px 會蓋住提示框的「確定」，CI 較慢時造成點擊逾時
      for (const k of ['lr.tourDone', 'lr.settingsTipDone', 'lr.aiTipDone']) localStorage.setItem(k, '1'); }, ST);
    await step('重新載入', () => page.reload()); await wait('等待 #btnSettings', '#btnSettings');
    // AI 視窗：取消
    await click('點 #btnSettings（AI）', '#btnSettings'); await click('點 #btnAiImport', '#btnAiImport'); await wait('等待 #dlgAI[open]', '#dlgAI[open]');
    ok((await page.textContent('#btnAiClose')).trim() === '取消', `${w}px：AI 視窗左下按鈕文字為「取消」`);
    await click('點 #btnAiClose', '#btnAiClose'); await waitFn('等待 #dlgAI 關閉', () => !document.getElementById('dlgAI').open);
    ok(true, `${w}px：按「取消」關閉 AI 視窗`);
    // 清空電台 → 提示框
    await click('點 #btnSettings（清空）', '#btnSettings'); await click('點 #btnReset', '#btnReset'); await click('點 #btnResetAll', '#btnResetAll');
    await wait('等待 #dlgConfirm[open]', '#dlgConfirm[open]'); await click('點 #btnCfYes', '#btnCfYes');
    await wait('等待 #toast 顯示', '#toast:not([hidden])');
    const g = await page.evaluate(() => {
      const r = id => { const b = document.getElementById(id).getBoundingClientRect(); return [b.left, b.right, b.top, b.bottom]; };
      const t = document.getElementById('toast').getBoundingClientRect();
      return { u: r('btnToastUndo'), c: r('btnToastClose'), t: [t.left, t.right], ut: document.getElementById('btnToastUndo').textContent.trim(), ct: document.getElementById('btnToastClose').textContent.trim(), x: !!document.querySelector('.toast-x') };
    });
    ok(g.ut === '復原' && g.ct === '確定' && !g.x, `${w}px：按鈕為「復原」「確定」，舊的 X 已移除`);
    ok(g.u[1] <= g.c[0] && Math.abs(g.u[2] - g.c[2]) < 2, `${w}px：復原在左、確定在右、同一列（${g.u.map(Math.round)} | ${g.c.map(Math.round)}）`);
    ok(g.u[0] >= g.t[0] && g.c[1] <= g.t[1] + 0.5, `${w}px：兩顆都在提示框內`);
    if (w === 390) await page.screenshot({ path: path.join(shotDir, 'toast-actions-390.png') });
    await click('點 #btnToastClose（1）', '#btnToastClose'); await waitFn('等待 #toast 隱藏', () => document.getElementById('toast').hidden);
    ok(true, `${w}px：按「確定」關閉提示框`);
    // 匯入成功提示（同一個 showUndo／同一個提示框）
    await page.evaluate(() => showUndo('匯入成功\\n新增 1 台電台', () => {}));
    const h = await page.evaluate(() => { const r = id => document.getElementById(id).getBoundingClientRect(); const u = r('btnToastUndo'), c = r('btnToastClose'); return { u: u.right, c: c.left, du: Math.abs(u.top - c.top), t: document.getElementById('toastText').textContent }; });
    ok(h.t.includes('匯入成功') && h.u <= h.c && h.du < 2, `${w}px：匯入成功提示也是復原在左、確定在右`);
    await click('點 #btnToastClose（2）', '#btnToastClose');
    // 沒有復原動作的提示：只剩右側「確定」
    await page.evaluate(() => showUndo('匯出完成\\n測試', null));
    const n = await page.evaluate(() => { const u = document.getElementById('btnToastUndo'), c = document.getElementById('btnToastClose').getBoundingClientRect(), t = document.getElementById('toast').getBoundingClientRect(); return { hid: u.hidden, right: t.right - c.right }; });
    ok(n.hid && n.right < 24, `${w}px：沒有復原時只顯示靠右的「確定」`);
    await click('點 #btnToastClose（3）', '#btnToastClose');
    // 復原仍可用
    await click('點 #btnSettings（最後）', '#btnSettings'); await click('點 #btnReset（最後）', '#btnReset'); await click('點 #btnResetAll（最後）', '#btnResetAll');
    await page.click('#btnCfYes').catch(() => {});
    ok(errs.length === 0, `${w}px：無頁面錯誤 ${errs.join(';')}`);
    await ctx.close();
  }
} finally {
  await browser.close();
  server.closeAllConnections?.();
  await new Promise(r => server.close(r));
}
console.log(`共 ${pass + fail} 項：通過 ${pass}，失敗 ${fail}`);
process.exit(fail ? 1 : 0);
