// v163 修正的介面測試：node tools/tests/ai-import/fix-v163.test.mjs
// 需要 LR_PW_DIR（playwright-core 安裝目錄，放專案外）；可選 LR_CHROME。只用本機靜態伺服器與合成資料，外部網址一律攔截。
// 可選 LR_PARSE_FILE：改用另一份 ai-import-parse.js 提供給頁面（用來證明「修前失敗」）。截圖存 screenshots/fix-*.png。
// 涵蓋：取代模式不誤刪（現有 A、B，AI 回 A、C）、略過區文案、超長輸入不卡。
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
  let p = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname));
  if (process.env.LR_PARSE_FILE && u.pathname === '/ai-import-parse.js') p = process.env.LR_PARSE_FILE;
  if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' });
  res.end(fs.readFileSync(p));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ headless: true, ...(process.env.LR_CHROME ? { executablePath: process.env.LR_CHROME } : {}) });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  通過', m); } else { fail++; console.log('  失敗', m); } };
const external = [];

const A = 'https://a.example.com/live.mp3', B = 'https://b.example.com/live.mp3', C = 'https://c.example.com/live.mp3';
const SEED = [{ id: 'a1', group: '', name: '電台A', url: A }, { id: 'b1', group: '', name: '電台B', url: B }];
async function fresh(vp, seed = SEED, favs = ['a1']) {
  const ctx = await browser.newContext({ locale: 'zh-TW', viewport: vp, serviceWorkers: 'block' });
  await ctx.route(url => new URL(url).hostname !== '127.0.0.1', r => { external.push(r.request().url()); r.abort(); });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(base + '/');
  await page.evaluate(([s, f]) => { localStorage.clear(); localStorage.setItem('lr.migratedB', '1'); localStorage.setItem('lr.stations', JSON.stringify(s)); localStorage.setItem('lr.favs', JSON.stringify(f)); }, [seed, favs]);
  await page.reload();
  return { ctx, page, errs };
}
const ls = (page, k) => page.evaluate(k => JSON.parse(localStorage.getItem('lr.' + k) || 'null'), k);
const shot = (page, n) => page.screenshot({ path: path.join(shotDir, n) });
const previewAi = async (page, text) => {
  await page.evaluate(() => { const d = document.getElementById('dlgSettings'); d.open || document.getElementById('btnSettings').click(); });
  await page.waitForSelector('#dlgSettings[open]');
  await page.click('#btnAiImport'); await page.waitForSelector('#dlgAI[open]');
  await page.fill('#aiPaste', text); await page.click('#btnAiPreview'); await page.waitForSelector('#dlgImport[open]');
};
const txt = (page, sel) => page.evaluate(s => document.querySelector(s).textContent, sel);
const names = page => page.evaluate(() => [...document.querySelectorAll('#impList .pvname')].map(x => x.textContent));
const stNames = async page => (await ls(page, 'stations')).map(s => s.name);

try {
  // ---- 4. 取代模式不誤刪：現有 A、B；AI 回 A、C ----
  console.log('\n== 取代／合併：現有 A、B，AI 回 A、C ==');
  const AI = `電台A | ${A}\n電台C | ${C}`;
  {
    const { ctx, page, errs } = await fresh({ width: 390, height: 844 });
    await previewAi(page, AI);
    ok(JSON.stringify(await names(page)) === JSON.stringify(['電台C']), '合併預覽：新增名單只有 C');
    const sumM = await txt(page, '#impSummary'), skM = await txt(page, '#impSkipSum');
    ok(/新增 1 台電台/.test(sumM) && /已在清單中/.test(skM) && !/略過 0/.test(skM), `合併預覽：摘要「${sumM}」；略過區「${skM}」`);
    await page.click('#btnImpGo'); await page.waitForSelector('#toast:not([hidden])');
    ok(JSON.stringify(await stNames(page)) === JSON.stringify(['電台A', '電台B', '電台C']), '合併結果：A、B、C');
    ok((await ls(page, 'stations')).find(s => s.name === '電台A').id === 'a1', '合併：A 保留原本 id');
    await page.click('#btnToastUndo');
    ok(JSON.stringify(await stNames(page)) === JSON.stringify(['電台A', '電台B']), '合併後復原：回到 A、B');

    await previewAi(page, AI);
    await page.check('input[name=impMode][value=replace]');
    const nm = await names(page), warn = await txt(page, '#impWarn'), sumR = await txt(page, '#impSummary');
    const subs = await page.evaluate(() => [...document.querySelectorAll('#impList li')].map(l => l.querySelector('.pvsub').textContent));
    ok(JSON.stringify(nm) === JSON.stringify(['電台A', '電台C']), '取代預覽：名單 A、C');
    ok(/將移除 電台B/.test(warn) && !/將移除[^。]*電台A/.test(warn), `取代預覽明確寫「將移除 電台B」（${warn}）`);
    ok(/保留/.test(subs[0]) && !/保留/.test(subs[1]) && /保留 1 台/.test(sumR) && /新增 1 台/.test(sumR), `取代預覽：A 標「保留」、摘要「${sumR}」`);
    await shot(page, 'fix-replace-preview.png');
    await page.click('#btnImpGo'); await page.waitForSelector('#dlgConfirm[open]');
    const cf = await txt(page, '#cfText');
    ok(/將移除 電台B/.test(cf), '取代確認視窗也寫明將移除 電台B：' + cf);
    await page.click('#btnCfYes'); await page.waitForSelector('#toast:not([hidden])');
    const st = await ls(page, 'stations'), fav = await ls(page, 'favs');
    ok(JSON.stringify(st.map(s => s.name)) === JSON.stringify(['電台A', '電台C']), '取代結果：只剩 A、C（A 沒被誤刪，B 被移除）');
    ok(st[0].id === 'a1' && fav.includes('a1'), '取代：A 保留原 id 與最愛');
    await shot(page, 'fix-replace-done.png');
    await page.click('#btnToastUndo');
    const back = await ls(page, 'stations');
    ok(JSON.stringify(back.map(s => s.id + ':' + s.name)) === JSON.stringify(['a1:電台A', 'b1:電台B']) && (await ls(page, 'favs')).includes('a1'), '取代後復原：回到 A、B（含 id 與最愛）');
    ok(errs.length === 0, '沒有 JS 錯誤' + errs.join(';'));
    await ctx.close();
  }
  {
    // 取代：全部相同 → 沒有任何要移除，不跳確認；AI 回覆全是新的 → 移除 A、B 且列名
    const { ctx, page } = await fresh({ width: 390, height: 844 });
    await previewAi(page, `x | https://x.example.com/1\ny | https://y.example.com/2`);
    await page.check('input[name=impMode][value=replace]');
    const warn = await txt(page, '#impWarn');
    ok(/將移除 電台A、電台B/.test(warn), '全新清單取代：列出將移除 電台A、電台B：' + warn);
    await ctx.close();
  }

  // ---- 6. 略過區文案 ----
  console.log('\n== 略過區文案 ==');
  {
    const { ctx, page } = await fresh({ width: 390, height: 844 });
    await previewAi(page, `電台A | ${A}\n電台C | ${C}`);   // 只有「已在清單」被略過
    let sk = await txt(page, '#impSkipSum'); const open1 = await page.evaluate(() => [...document.querySelectorAll('#impSkipList li')].map(l => l.textContent));
    ok(!/0 行說明文字/.test(sk) && /1 台已在清單中/.test(sk), `只有已存在略過：摘要「${sk}」`);
    ok(open1.length === 1 && /網址已在清單中/.test(open1[0]), '略過清單列出原因：' + open1.join('|'));
    await shot(page, 'fix-skip-existing.png');
    await page.click('#btnImpCancel'); await page.evaluate(() => document.getElementById('dlgAI').close());
    await previewAi(page, `電台C | ${C}\n以上為建議。\nSource: radio-browser.info`);
    sk = await txt(page, '#impSkipSum');
    ok(/2 行說明文字/.test(sk) && !/已在清單/.test(sk), `只有說明文字：摘要「${sk}」`);
    await page.click('#btnImpCancel'); await page.evaluate(() => document.getElementById('dlgAI').close());
    await previewAi(page, `電台C | ${C}\n壞的 | http://insecure.example.com/s\n電台A | ${A}\nNote: see https://x.example.org/\n`);
    sk = await txt(page, '#impSkipSum');
    ok(/1 筆網址不合規/.test(sk) && /1 台已在清單中/.test(sk) && /1 行說明文字/.test(sk) && !/略過 0/.test(sk), `三類都有：摘要「${sk}」`);
    await shot(page, 'fix-skip-mixed.png');
    await ctx.close();
  }

  // ---- 1. 超長輸入不卡 ----
  console.log('\n== 超長輸入 ==');
  var guard = setTimeout(() => { console.log('  失敗 超長輸入：頁面卡死超過 240 秒（看門狗）'); process.exit(1); }, 240000);
  {
    const { ctx, page, errs } = await fresh({ width: 390, height: 844 });
    const timed = async build => {
      const f = await fresh({ width: 390, height: 844 }), page = f.page;   // 每個情境用全新頁面，避免前一個大字串影響量測
      await page.evaluate(() => { const d = document.getElementById('dlgSettings'); d.open || document.getElementById('btnSettings').click(); });
      await page.click('#btnAiImport'); await page.waitForSelector('#dlgAI[open]');
      // 先貼入並等兩個畫面幀（textarea 本身的排版成本發生在貼上當下，不算「按預覽」的阻塞）
      await page.evaluate(async b => { document.getElementById('aiPaste').value = new Function('return ' + b)(); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }, build);
      const ms = await page.evaluate(() => { const t = performance.now(); document.getElementById('btnAiPreview').click(); return performance.now() - t; });
      await page.waitForSelector('#dlgImport[open]');
      const info = { note: await txt(page, '#impAiNote'), n: (await names(page)).length };
      await page.click('#btnImpCancel');
      await page.evaluate(() => document.getElementById('dlgAI').close());
      await f.ctx.close();
      return { ms, ...info };
    };
    for (const [label, tail] of [['`)`', ')'], ['`.)`', '.)'], ['`!)`', '!)'], ['`]`', ']']]) {
      const r = await timed(`'X | https://a.com/' + ${JSON.stringify(tail)}.repeat(500000)`);
      ok(r.ms < 500, `單行 ${label} x 50 萬：主執行緒阻塞 ${r.ms.toFixed(0)}ms（<500）`);
    }
    const lines = await timed(`Array.from({ length: 30000 }, (_, i) => 'S' + i + ' | https://x' + i + '.example.com/s').join('\\n')`);
    ok(lines.ms < 500, `3 萬行（約 1MB）：主執行緒阻塞 ${lines.ms.toFixed(0)}ms（<500）`);
    ok(/輸入太長，只處理前 5000 行/.test(lines.note), '3 萬行（約 1MB）：預覽提示「輸入太長，只處理前 5000 行」：' + lines.note);
    ok(lines.n === 30, '3 萬行（約 1MB）：仍只列出前 30 筆');
    const bad = await timed(`'http://a.example.com/s\\n'.repeat(4000)`);
    ok(bad.ms < 500, `4000 行 http：阻塞 ${bad.ms.toFixed(0)}ms（<500）`);
    // 截圖：超長提示
    await page.evaluate(() => { document.getElementById('btnSettings').click(); });
    await page.click('#btnAiImport'); await page.waitForSelector('#dlgAI[open]');
    await page.evaluate(() => { document.getElementById('aiPaste').value = Array.from({ length: 6000 }, (_, i) => 'S' + i + ' | https://x' + i + '.example.com/s').join('\n'); });
    await page.click('#btnAiPreview'); await page.waitForSelector('#dlgImport[open]');
    await shot(page, 'fix-input-too-long.png');
    ok(errs.length === 0, '沒有 JS 錯誤' + errs.join(';'));
    await ctx.close();
  }
  clearTimeout(guard);
  ok(external.length === 0, `沒有任何外部連線（${external.length}）`);
} finally { await browser.close(); server.close(); }
console.log(`\n共 ${pass + fail} 項：通過 ${pass}，失敗 ${fail}`);
process.exit(fail ? 1 : 0);
