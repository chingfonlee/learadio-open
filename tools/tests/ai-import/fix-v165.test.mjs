// v165 修正的瀏覽器端測試：LR_PW_DIR=<playwright-core 安裝目錄> [LR_CHROME=<chrome>] node tools/tests/ai-import/fix-v165.test.mjs
// 涵蓋：(1) 取代／合併 × AI 回 31 筆（第 31 筆是現有 B／現有 A／新電台）：結果、預覽警告、復原
//       (3) 同批重複獨立類別「N 筆重複」 (4) Gemini 風格 [Listen](url) 名稱。
// 外部 https 一律攔截並記錄（應為零）。合成資料。截圖存 screenshots/fix65-*.png。跑完關閉瀏覽器與伺服器。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = process.env.LR_WEB_ROOT ? path.resolve(process.env.LR_WEB_ROOT) : path.resolve(here, '..', '..', '..', 'web');   // LR_WEB_ROOT：驗證「修前失敗」時指向舊版 web 副本
const shotDir = path.join(here, 'screenshots');
fs.mkdirSync(shotDir, { recursive: true });
if (!process.env.LR_PW_DIR) { console.error('請設定 LR_PW_DIR'); process.exit(2); }
const { chromium } = createRequire(path.join(process.env.LR_PW_DIR, 'x.js'))('playwright-core');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  通過', m); } else { fail++; console.log('  失敗', m); } };
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'); const p = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname));
  if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(fs.readFileSync(p));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ headless: true, ...(process.env.LR_CHROME ? { executablePath: process.env.LR_CHROME } : {}) });
const external = [];
const SEED = [{ id: 's1', group: '自訂', name: '甲台', url: 'https://stream.test/a.wav' }, { id: 's2', group: '自訂', name: '乙台', url: 'https://stream.test/b.wav' }];
const A = 'https://stream.test/a.wav', B = 'https://stream.test/b.wav', C = 'https://stream.test/c.wav';
const N = n => Array.from({ length: n }, (_, i) => `N${i + 1} | https://stream.test/n${i + 1}.wav`);

async function fresh(vp, seed = SEED) {
  const ctx = await browser.newContext({ locale: 'zh-TW', viewport: vp, serviceWorkers: 'block' });
  await ctx.route(url => new URL(url).hostname !== '127.0.0.1', r => { external.push(r.request().url()); r.abort(); });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push('pageerror ' + e.message));
  await page.goto(base + '/');
  await page.evaluate(s => { localStorage.clear(); localStorage.setItem('lr.migratedB', '1'); localStorage.setItem('lr.stations', JSON.stringify(s)); localStorage.setItem('lr.favs', JSON.stringify(s.map(x => x.id))); }, seed);
  await page.reload();
  return { ctx, page, errs };
}
const shot = (page, n) => page.screenshot({ path: path.join(shotDir, 'fix65-' + n + '.png') });
const ls = (page, k) => page.evaluate(k => JSON.parse(localStorage.getItem('lr.' + k) || 'null'), k);
const paste = async (page, t) => {
  await page.click('#btnSettings'); await page.waitForSelector('#dlgSettings[open]'); await page.click('#btnAiImport'); await page.waitForSelector('#dlgAI[open]');
  await page.evaluate(t => { const ta = document.getElementById('aiPaste'); ta.value = t; ta.dispatchEvent(new Event('input', { bubbles: true })); }, t);
  await page.click('#btnAiPreview'); await page.waitForSelector('#dlgImport[open]');
};
const dlgText = page => page.evaluate(() => document.getElementById('dlgImport').innerText.replace(/\s+/g, ' '));
const field = (page, id) => page.evaluate(i => { const e = document.getElementById(i); return e && !e.hidden ? e.textContent.replace(/\s+/g, ' ') : ''; }, id);
const rowNames = page => page.evaluate(() => [...document.querySelectorAll('#impList .pvname')].map(x => x.textContent));
async function confirmReplace(page) { if (await page.waitForSelector('#dlgConfirm[open]', { timeout: 1500 }).then(() => true, () => false)) { await page.click('#btnCfYes'); return true; } return false; }
async function section(name, fn) { console.log('\n== ' + name + ' =='); try { await fn(); } catch (e) { fail++; console.log('  失敗 區段例外：' + (e && e.stack || e).toString().split('\n').slice(0, 4).join(' | ')); } }

// 一個情境：貼上、讀合併預覽、套用合併、復原；再貼上、讀取代預覽、套用取代、復原
async function run(tag, text, vp = { width: 390, height: 844 }) {
  const out = {};
  let { ctx, page, errs } = await fresh(vp);
  await paste(page, text);
  out.mText = await dlgText(page); out.mNote = await field(page, 'impAiNote'); out.mSkip = await field(page, 'impSkipSum'); out.mSum = await field(page, 'impSummary');
  await page.click('#btnImpGo'); await page.waitForSelector('#toast:not([hidden])');
  out.mAfter = await ls(page, 'stations');
  await page.click('#btnToastUndo'); out.mUndone = await ls(page, 'stations');
  await ctx.close();
  ({ ctx, page, errs } = await fresh(vp));
  await paste(page, text);
  await page.check('input[name=impMode][value=replace]');
  out.rText = await dlgText(page); out.rNote = await field(page, 'impAiNote'); out.rWarn = await field(page, 'impWarn'); out.rSkip = await field(page, 'impSkipSum'); out.rSum = await field(page, 'impSummary');
  out.rNames = await rowNames(page);
  await shot(page, `replace-${tag}`);
  await page.click('#btnImpGo'); await confirmReplace(page); await page.waitForSelector('#toast:not([hidden])');
  out.rAfter = await ls(page, 'stations'); out.rFavs = await ls(page, 'favs');
  await page.click('#btnToastUndo'); out.rUndone = await ls(page, 'stations'); out.rUndoneFavs = await ls(page, 'favs');
  out.errs = errs; await ctx.close();
  return out;
}
const ids = l => (l || []).map(s => s.id).join();
const OVERNOTE = /其餘[^。]*略過/;

await section('1a 現有 A、B；AI 回 31 筆，第 31 筆是現有 B', async () => {
  const o = await run('31stB', [...N(30), `乙台 | ${B}`].join('\n'));
  ok(o.rAfter.length === 31 && o.rAfter.some(s => s.id === 's2') && !o.rAfter.some(s => s.id === 's1'), `取代：保留 B（沿用 s2）、移除 A、共 31 台（${o.rAfter.length}）`);
  ok(/將移除 甲台/.test(o.rWarn) && !/乙台/.test(o.rWarn), `取代預覽「將移除」只列甲台：${o.rWarn.slice(0, 60)}`);
  ok(!OVERNOTE.test(o.rNote) && !/上限/.test(o.rNote), `取代預覽沒有誤報上限略過：${o.rNote.slice(0, 50)}`);
  ok(/保留 1 台/.test(o.rSum) && /新增 30 台/.test(o.rSum), `取代摘要：${o.rSum.slice(0, 80)}`);
  ok(o.rFavs.includes('s2') && !o.rFavs.includes('s1'), `取代：B 的最愛保留、A 的最愛移除（${o.rFavs.join()}）`);
  ok(ids(o.rUndone) === 's1,s2' && o.rUndoneFavs.join() === 's1,s2', '取代後復原回 A、B 與最愛');
  ok(o.mAfter.length === 32 && o.mAfter.filter(s => s.url === B).length === 1, `合併：新增 30、B 不重複，共 32 台（${o.mAfter.length}）`);
  ok(/已存在略過 1/.test(o.mSum) && !OVERNOTE.test(o.mNote), `合併摘要：${o.mSum.slice(0, 60)}`);
  ok(ids(o.mUndone) === 's1,s2', '合併後復原回 A、B');
  ok(o.errs.length === 0, '無頁面錯誤 ' + o.errs.join(';'));
});
await section('1b 第 31 筆是現有 A', async () => {
  const o = await run('31stA', [...N(30), `甲台 | ${A}`].join('\n'));
  ok(o.rAfter.length === 31 && o.rAfter.some(s => s.id === 's1') && !o.rAfter.some(s => s.id === 's2'), `取代：保留 A（s1）、移除 B、共 31 台（${o.rAfter.length}）`);
  ok(/將移除 乙台/.test(o.rWarn) && !/甲台/.test(o.rWarn), `將移除只列乙台：${o.rWarn.slice(0, 60)}`);
  ok(!OVERNOTE.test(o.rNote), '無上限略過提示');
  ok(ids(o.rUndone) === 's1,s2', '取代後復原');
  ok(o.mAfter.length === 32 && /已存在略過 1/.test(o.mSum), `合併：共 32 台（${o.mAfter.length}），${o.mSum.slice(0, 50)}`);
  ok(ids(o.mUndone) === 's1,s2', '合併後復原');
});
await section('1c 第 31 筆是新電台（仍受 30 筆上限）', async () => {
  const o = await run('31stNew', [...N(30), `X台 | ${C}`].join('\n'));
  ok(o.rAfter.length === 30 && !o.rAfter.some(s => s.url === C) && !o.rAfter.some(s => /^s[12]$/.test(s.id)), `取代：30 筆新電台，第 31 筆新電台被略過，A、B 被移除（${o.rAfter.length}）`);
  ok(/將移除 甲台、乙台/.test(o.rWarn), `將移除列出甲台、乙台：${o.rWarn.slice(0, 60)}`);
  ok(/最多匯入 30 筆新電台/.test(o.rNote) && /其餘 1 筆略過/.test(o.rNote), `上限略過提示：${o.rNote.slice(0, 80)}`);
  ok(ids(o.rUndone) === 's1,s2', '取代後復原');
  ok(o.mAfter.length === 32 && !o.mAfter.some(s => s.url === C) && /其餘 1 筆略過/.test(o.mNote), `合併：新增 30（共 32），第 31 筆被略過並提示（${o.mAfter.length}）`);
  ok(ids(o.mUndone) === 's1,s2', '合併後復原');
});
await section('1d 現有電台穿插在前 30 筆之中，第 31 筆新電台被略過；A、B 都在回覆內', async () => {
  const lines = [...N(14), `甲台 | ${A}`, ...N(30).slice(14, 29), `乙台 | ${B}`, N(30)[29], `X台 | ${C}`];   // 30 新 + A + B + 1 新（第 31 個新）
  const o = await run('mixed', lines.join('\n'));
  ok(o.rAfter.length === 32 && o.rAfter.some(s => s.id === 's1') && o.rAfter.some(s => s.id === 's2') && !o.rAfter.some(s => s.url === C), `取代：30 新 + A + B 共 32 台，第 31 個新電台略過（${o.rAfter.length}）`);
  ok(!o.rWarn || !/將移除/.test(o.rWarn), `沒有任何東西被移除：警告「${o.rWarn}」`);
  ok(/其餘 1 筆略過/.test(o.rNote), '提示 1 筆因上限略過');
  ok(ids(o.rUndone) === 's1,s2', '取代後復原');
});

await section('3 同批重複獨立類別', async () => {
  const { ctx, page, errs } = await fresh({ width: 390, height: 844 });
  await paste(page, `丙台 | ${C}\n丙台重複 | ${C}\n丙台再重複 | ${C}\n甲台 | ${A}\nbad | http://x.example.com/s`);
  const sk = await field(page, 'impSkipSum');
  await page.evaluate(() => { document.getElementById('impSkip').open = true; });
  const list = await page.evaluate(() => [...document.querySelectorAll('#impSkipList li')].map(l => l.textContent));
  await shot(page, 'skip-summary');
  ok(/2 筆重複/.test(sk), `摘要有「2 筆重複」：${sk}`);
  ok(/1 筆網址不合規/.test(sk), `http 那行仍是「網址不合規」：${sk}`);
  ok(/1 台已在清單中/.test(sk), `已在清單中獨立計：${sk}`);
  ok(!/3 筆網址不合規/.test(sk) && !/重複[^、]*不合規/.test(sk), '重複沒有被算進網址不合規');
  ok(list.some(x => /同批重複/.test(x) && /2/.test(x)), `清單有同批重複說明：${JSON.stringify(list)}`);
  ok(!list.some(x => /網址重複/.test(x) && /不合規/.test(x)), '不合規清單裡沒有重複行');
  ok(errs.length === 0, '無頁面錯誤');
  await ctx.close();
});

await section('4 Gemini 風格連結名稱', async () => {
  const { ctx, page, errs } = await fresh({ width: 390, height: 844 }, []);
  await paste(page, `* **Jazz FM** - [Listen](https://stream.test/jazz.wav)\n* [Listen Live FM](https://stream.test/live.wav)\n- Rock FM – [Play](https://stream.test/rock.wav)\n* [Radio Swiss Jazz](https://stream.test/swiss.wav)\n1. 台北爵士 - [收聽](https://stream.test/tp.wav)`);
  const names = await rowNames(page);
  await shot(page, 'gemini-names');
  ok(JSON.stringify(names.map(n => n.replace(/\s+/g, ' ').trim())) === JSON.stringify(['Jazz FM', 'Listen Live FM', 'Rock FM', 'Radio Swiss Jazz', '台北爵士']), `預覽名稱：${JSON.stringify(names)}`);
  ok(errs.length === 0, '無頁面錯誤');
  await ctx.close();
});

ok(external.length === 0, `沒有任何外部請求（${external.length}）`);
await browser.close(); await new Promise(r => server.close(r));
console.log(`\n共 ${pass + fail} 項：通過 ${pass}，失敗 ${fail}`);
process.exit(fail ? 1 : 0);
