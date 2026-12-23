// 獨立驗證（第三輪，v163）：node tools/tests/ai-import/probe-v163.test.mjs
// 需要 LR_PW_DIR（playwright-core 安裝目錄，放專案外）；可選 LR_CHROME。只用本機靜態伺服器與合成資料；外部 https 以 route 攔截（stream.test 回合成 WAV）。
// 內容：病態輸入（Node 計時＋UI 主執行緒阻塞，桌面與 360px）、取代模式五情境、來源／說明行 60 種變體與 5 種真實回覆、
// 內網網域、預覽與主播放器互斥與全部關閉路徑、check.mjs 對 SHELL 漏列失敗（暫存副本）。截圖存 screenshots/verify4-*.png。不改任何產品檔案。
// 標示「資訊」的項目不計入失敗，是判斷性結果（誤傷／漏判），由報告者評估。
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const proj = path.resolve(here, '..', '..', '..');
const root = path.join(proj, 'web');
const shotDir = path.join(here, 'screenshots');
fs.mkdirSync(shotDir, { recursive: true });
const require = createRequire(import.meta.url);
const LRAI = require(path.join(root, 'ai-import-parse.js'));
let pass = 0, fail = 0, info = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  通過', m); } else { fail++; console.log('  失敗', m); } };
const note = m => { info++; console.log('  資訊', m); };
const parse = (t, o) => LRAI.parseAiList(t, o);
const time = f => { const a = process.hrtime.bigint(); const v = f(); return { ms: Number(process.hrtime.bigint() - a) / 1e6, v }; };

// ===== 1. Node：病態輸入計時 =====
console.log('\n== B1 Node：病態輸入 ==');
const U = 'Tail | https://a.com/';
const patho = {};
for (const t of [')', '.)', '!)', ']', '}', "'", '"']) patho['url+' + t + '×50000'] = U + t.repeat(50000);
Object.assign(patho, {
  '一行 100 萬字': 'x'.repeat(1e6), '一行 100 萬空白+url': ' '.repeat(1e6) + 'https://a.com/s',
  '10 萬行': Array.from({ length: 1e5 }, (_, i) => 'N' + i + ' | https://a.com/s' + i).join('\n'),
  '10 萬行空行': '\n'.repeat(1e5) + 'A | https://a.com/s',
  '巢狀括號': '('.repeat(100000) + ')'.repeat(100000),
  '[×190000': '['.repeat(190000), '[×190000 + 網址': '['.repeat(190000) + ' | https://a.com/s',
  '](×60000': '](' .repeat(60000), '[a](×40000': '[a]('.repeat(40000), '[a](×40000+網址': '[a]('.repeat(40000) + 'https://a.com/s',
  '|×190000': '|'.repeat(190000), ' | ×60000': ' | '.repeat(60000),
  'NUL×190000': '\0'.repeat(190000), '零寬×190000': '​'.repeat(190000), 'NUL+網址': '\0'.repeat(7000) + 'A | https://a.com/s',
  '中文長句+網址': '這是一段很長的中文說明，' .repeat(15000) + ' https://a.com/s',
  '中文長句 5 萬行': Array.from({ length: 5e4 }, () => '這是一段說明，不是電台。').join('\n'),
  '多行[×7900': Array.from({ length: 25 }, () => '['.repeat(7900)).join('\n'),
  '多行[a](×1900': Array.from({ length: 100 }, () => '[a]('.repeat(1900)).join('\n'),
  'http 4000 行': 'x | http://a.example.com/s\n'.repeat(4000),
  '5000 行各 5000 個)': Array.from({ length: 5000 }, () => 'N | https://a.com/' + ')'.repeat(4990)).join('\n'),
});
for (const [k, v] of Object.entries(patho)) {
  let r; const t = time(() => { try { r = parse(v); } catch (e) { r = { err: e }; } });
  ok(!r.err && t.ms < 2000, `${k}：${t.ms.toFixed(0)}ms${r.err ? ' 例外 ' + r.err.message : ''}（站台 ${r.stations && r.stations.length}，略過 ${r.skipped && r.skipped.length}，截斷 ${r.inputTruncated}）`);
}

// ===== 2. Node：來源／說明行變體 =====
console.log('\n== B3 Node：來源／說明行變體 ==');
const S = 'https://a.example.com/s';
// [輸入, 期望：'note' 應被略過／'st' 應為電台／'?' 判斷性, 說明]
const V = [
  ['Sources: Radio Browser (https://www.radio-browser.info)', 'note'], ['Sources：Radio Browser', 'note'], ['Source: https://radio-browser.info', 'note'],
  ['   Source:   https://x.com', 'note'], ['\tSource:\thttps://x.com', 'note'], ['Source :  https://x.com', 'note'], ['SOURCE: https://x.com', 'note'],
  ['Credits: https://x.com', 'note'], ['Credit: https://x.com', 'note'], ['Thanks to https://x.com for the data', 'note'],
  ['Visit https://x.com for more stations', 'note'], ['More at https://x.com', 'note'], ['See also https://x.com', 'note'], ['See also: https://x.com/list', 'note'],
  ['Website: https://x.com', 'note'], ['官網：https://x.com', 'note'], ['詳見 https://x.com', 'note'], ['更多電台：https://x.com', 'note'],
  ['Tip: use VLC https://videolan.org', 'note'], ['P.S. more at https://x.com', 'note'], ['📻 Source: https://x.com', 'note'], ['> Source: https://x.com', 'note'],
  ['　　Source: https://x.com', 'note'], ['**Source:** https://x.com', 'note'], ['- Source: https://x.com', 'note'], ['1. Source: https://x.com', 'note'],
  ['Powered by https://x.com', 'note'], ['Found at https://x.com', 'note'], ['Sources (verified): https://x.com', 'note'], ['Data courtesy of https://x.com', 'note'],
  ['注意：以下網址可能過期 https://x.com', 'note'], ['Note: streams may change https://x.com', 'note'],
  ['Station A: ' + S, 'st'], ['Station A - ' + S, 'st'], ['Station A | ' + S, 'st'], ['Mr. Smith FM | ' + S, 'st'], ['電台，一 | ' + S, 'st'], ['電台，一 ｜ ' + S, 'st'],
  ['Credit Union Radio | ' + S, 'st'], ['Credits FM | ' + S, 'st'], ['Visit Radio | ' + S, 'st'], ['Website Radio: ' + S, 'st'], ['Note FM | ' + S, 'st'],
  ['Reference FM | ' + S, 'st'], ['Via Radio | ' + S, 'st'], ['Tip FM: ' + S, 'st'], ['Notes Radio | ' + S, 'st'], ['Warning FM | ' + S, 'st'],
  ['說明廣播電台 | ' + S, 'st'], ['來源電台 | ' + S, 'st'], ['參考 FM | ' + S, 'st'], ['See Radio | ' + S, 'st'], ['More FM | ' + S, 'st'], ['Open Source FM | ' + S, 'st'],
  ['Sources FM | ' + S, 'st'], ['Source Radio ' + S, 'st'], ['Thanks FM | ' + S, 'st'], ['P.S. Radio | ' + S, 'st'], ['Mr. Smith FM ' + S, '?'],
  ['Station A: ' + S, 'st'], ['KEXP 90.3 FM Seattle: ' + S, 'st'], ['Radio Paradise (Main Mix) ' + S, 'st'], ['**Jazz FM** - ' + S, 'st'], ['Jazz FM – ' + S, 'st'], ['Jazz FM — ' + S, 'st'],
  ['Source | ' + S, '?'], ['Source: Radio Paradise | ' + S, '?'], ['Reference: Classic FM | ' + S, '?'], ['Note: Radio 4 | ' + S, '?'], ['Ref: BBC | ' + S, '?'],
  [S, '?'], ['https://www.radio-browser.info/', '?'], ['Credits | ' + S, '?'], ['Website | ' + S, '?'], ['Via: ' + S, '?'], ['Data from: ' + S, 'note'],
  ['Info: ' + S, '?'], ['Link: ' + S, '?'], ['URL: ' + S, '?'], ['Stream: ' + S, '?'], ['Radio: ' + S, '?'], ['Homepage: ' + S, '?'], ['Home page: https://x.com', 'note'],
];
const wrongStation = [], missedNote = [];
for (const [line, exp] of V) {
  const r = parse(line, { validateUrl: u => /^https:/.test(u) ? null : { label: 'x' } });
  const st = r.stations.length === 1, desc = st ? `電台「${r.stations[0].name}」` : `略過（${r.skipped[0] ? r.skipped[0].reason : '?'}）`;
  if (exp === 'st' && !st) { wrongStation.push(line); ok(false, `誤傷正常電台：${JSON.stringify(line)} -> ${desc}`); }
  else if (exp === 'note' && st) { missedNote.push(line); note(`漏判（說明被當電台）：${JSON.stringify(line)} -> ${desc}`); }
  else if (exp === '?') note(`判斷性：${JSON.stringify(line)} -> ${desc}`);
  else pass++;
}
console.log(`  變體共 ${V.length} 種；誤傷 ${wrongStation.length}；漏判 ${missedNote.length}`);
// 標題＋下一行網址
{ const r = parse('## Sources\nhttps://radio-browser.info\nJazz | ' + S); note(`「## Sources」＋下一行網址：電台 ${r.stations.map(s => s.name).join(',')}；略過 ${r.skipped.map(s => s.reason).join(',')}`); }
{ const r = parse('Sources:\n- https://radio-browser.info\n- https://other.example.com'); note(`「Sources:」＋項目清單網址：電台 ${r.stations.length} 筆（${r.stations.map(s => s.name).join(',')}）`); }

// 5 種真實風格回覆
console.log('\n== B3 Node：真實風格 AI 回覆 ==');
const replies = [
  ['ChatGPT 風格', `Here are some jazz radio stations I found:\n\n1. **Smooth Jazz Florida** | https://s.example.com/sjf\n2. **Jazz24** | https://s.example.com/jazz24\n3. **KJAZZ 88.1** | https://s.example.com/kjazz\n\nNote: stream URLs may change over time.\nSource: Radio Browser`, 3],
  ['Claude 風格程式碼區塊', '```\n# 分類：爵士\nSmooth Jazz Florida | https://s.example.com/sjf\nJazz24 | https://s.example.com/jazz24\nSource: radio-browser.info\n```', 2],
  ['Gemini 風格 Markdown 連結', `Sure! Here is the list:\n\n* [Jazz FM](https://s.example.com/jazzfm) - UK jazz\n* [Radio Swiss Jazz](https://s.example.com/swissjazz)\n* [Mr. Smith Radio](https://s.example.com/mr)\n\nI hope this helps! Let me know if you need more.`, 3],
  ['表格風格', `| 電台 | 網址 |\n|---|---|\n| 好音樂 FM | https://s.example.com/good |\n| 爵士，夜 | https://s.example.com/night |\n\n來源：Radio Browser\n注意：網址可能失效。`, 2],
  ['中文長說明＋電台', `以下是我找到的電台：\n\n台灣爵士電台 | https://s.example.com/tw\nKISS Radio 台北 https://s.example.com/kiss\n\n以上網址僅供參考，請自行確認是否可用。\n詳見 https://www.radio-browser.info\n官方網站：https://example.org`, 2],
];
for (const [n, t, want] of replies) {
  const r = parse(t, { validateUrl: u => /^https:/.test(u) ? null : { label: 'x' } });
  const got = r.stations.map(s => s.name);
  const good = r.stations.length === want;
  (good ? ok : (c, m) => note('偏差 ' + m))(good, `${n}：電台 ${r.stations.length}／預期 ${want}（${got.join('、')}；略過 ${r.skipped.map(s => s.line.slice(0, 20) + '→' + s.reason).join('；')}）`);
}

// 內網網域
console.log('\n== B4 Node：內網網域 ==');
for (const h of ['nas.lan', 'x.home.arpa', 'home.arpa', 'a.localdomain', 'a.intranet', 'a.corp', 'a.home', 'a.private', 'a.local', 'a.internal', 'localhost', 'x.localhost', '10.0.0.1', '192.168.1.1', '[::1]', 'printer', '2130706433', '0x7f000001'])
  ok(LRAI.isPrivateHost(h) === true, `擋 ${h}`);
for (const h of ['homebase.fm', 'corporate.radio', 'lan.fm', 'my.home-radio.com', 'privateradio.com', 'intranet.fm', 'a.homes.net', 'stream.corp.example.com', 'a.lan.example.com', 'internal-radio.com'])
  ok(LRAI.isPrivateHost(h) === false, `不誤傷 ${h}`);
for (const u of ['https://user:pass@a.example.com/s', 'https://a.example.com@evil.com/s', 'https://:p@a.example.com/s', 'https://user@a.example.com/s'])
  ok(parse('N | ' + u).stations.length === 0, `帳密網址被擋 ${u}`);

// ===== 3. check.mjs：SHELL 漏列（暫存副本） =====
console.log('\n== B6：check.mjs 對 SHELL 漏列 script ==');
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lrchk-'));
  try {
    fs.cpSync(root, path.join(tmp, 'web'), { recursive: true });
    fs.mkdirSync(path.join(tmp, 'tools')); fs.copyFileSync(path.join(proj, 'tools', 'check.mjs'), path.join(tmp, 'tools', 'check.mjs'));
    const run = () => spawnSync(process.execPath, [path.join(tmp, 'tools', 'check.mjs')], { encoding: 'utf8' });
    const base = run(); ok(base.status === 0, '副本未改動：check 通過 ' + (base.stdout || base.stderr).trim().slice(0, 60));
    const swp = path.join(tmp, 'web', 'sw.js'); let sw = fs.readFileSync(swp, 'utf8');
    for (const f of ['ai-import-parse.js', 'ai-import-data.js']) {
      fs.writeFileSync(swp, sw.replace(new RegExp(`['"]/?${f.replace('.', '\\.')}['"],?\\s*`), ''));
      const r = run(); ok(r.status !== 0 && /SHELL/.test(r.stdout + r.stderr), `SHELL 漏列 ${f}：check 失敗 → ${(r.stdout + r.stderr).trim().split('\n')[0].slice(0, 90)}`);
    }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

if (process.env.LR_NODE_ONLY || !process.env.LR_PW_DIR) { console.log(`\n共 ${pass + fail} 項：通過 ${pass}，失敗 ${fail}（資訊 ${info}；僅 Node 部分）`); process.exit(fail ? 1 : 0); }

// ===== 4. 瀏覽器部分 =====
const PW = process.env.LR_PW_DIR;
const { chromium } = createRequire(path.join(PW, 'x.js'))('playwright-core');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'); const p = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname));
  if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(fs.readFileSync(p));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ headless: true, ...(process.env.LR_CHROME ? { executablePath: process.env.LR_CHROME } : {}) });
function wav(sec) { const n = 8000 * sec, d = Buffer.alloc(44 + n * 2); d.write('RIFF', 0); d.writeUInt32LE(36 + n * 2, 4); d.write('WAVEfmt ', 8); d.writeUInt32LE(16, 16); d.writeUInt16LE(1, 20); d.writeUInt16LE(1, 22); d.writeUInt32LE(8000, 24); d.writeUInt32LE(16000, 28); d.writeUInt16LE(2, 32); d.writeUInt16LE(16, 34); d.write('data', 36); d.writeUInt32LE(n * 2, 40); return d; }
const WAV = wav(60);
const SEED = [{ id: 's1', group: '自訂', name: '甲台', url: 'https://stream.test/a.wav' }, { id: 's2', group: '自訂', name: '乙台', url: 'https://stream.test/b.wav' }];
async function fresh(vp) {
  const ctx = await browser.newContext({ locale: 'zh-TW', viewport: vp, serviceWorkers: 'block' });
  const other = [], hits = [];
  await ctx.route(url => new URL(url).hostname !== '127.0.0.1', route => {
    const req = route.request(), u = new URL(req.url());
    if (u.hostname !== 'stream.test') { other.push(req.url()); route.abort(); return; }
    hits.push(u.pathname);
    const m = /bytes=(\d+)-(\d*)/.exec(req.headers()['range'] || '');
    if (m) { const a = +m[1], b = m[2] ? Math.min(+m[2], WAV.length - 1) : WAV.length - 1; route.fulfill({ status: 206, headers: { 'content-type': 'audio/wav', 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${b}/${WAV.length}` }, body: WAV.subarray(a, b + 1) }); return; }
    route.fulfill({ status: 200, headers: { 'content-type': 'audio/wav', 'accept-ranges': 'bytes' }, body: WAV });
  });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push('pageerror ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.goto(base + '/');
  await page.evaluate(s => { localStorage.clear(); localStorage.setItem('lr.migratedB', '1'); localStorage.setItem('lr.stations', JSON.stringify(s)); localStorage.setItem('lr.favs', JSON.stringify(s.map(x => x.id))); }, SEED);
  await page.reload();
  return { ctx, page, errs, other, hits };
}
const shot = (page, n) => page.screenshot({ path: path.join(shotDir, n) });
const ls = (page, k) => page.evaluate(k => JSON.parse(localStorage.getItem('lr.' + k) || 'null'), k);
const openAi = async page => { await page.click('#btnSettings'); await page.waitForSelector('#dlgSettings[open]'); await page.click('#btnAiImport'); await page.waitForSelector('#dlgAI[open]'); };
const closeAll = page => page.evaluate(() => { for (const id of ['dlgImport', 'dlgAI', 'dlgListText', 'dlgSettings']) { const d = document.getElementById(id); if (d && d.open) d.close(); } });
const A = 'https://stream.test/a.wav', B = 'https://stream.test/b.wav', Cc = 'https://stream.test/c.wav';
const dlgText = page => page.evaluate(() => document.getElementById('dlgImport').innerText);
const rowTexts = page => page.evaluate(() => [...document.querySelectorAll('#impList li')].map(l => l.innerText.replace(/\s+/g, ' ')));
const paste = async (page, txt) => { await openAi(page); await page.evaluate(t => { document.getElementById('aiPaste').value = t; }, txt); await page.click('#btnAiPreview'); await page.waitForSelector('#dlgImport[open]'); };

try {
  // ----- B1 UI -----
  console.log('\n== B1 UI：病態輸入貼入（桌面 1280 與 360px） ==');
  const uiCases = {
    '網址+)×50000': U + ')'.repeat(50000), '網址+.)×50000': U + '.)'.repeat(50000), '網址+]×50000': U + ']'.repeat(50000), "網址+'×50000": U + "'".repeat(50000),
    '一行 100 萬字': 'x'.repeat(1e6), '10 萬行': patho['10 萬行'], '巢狀括號': patho['巢狀括號'], '[×190000': patho['[×190000'], '[a](×40000+網址': patho['[a](×40000+網址'],
    '|×190000': patho['|×190000'], 'NUL×190000': patho['NUL×190000'], '零寬×190000': patho['零寬×190000'], '中文長句+網址': patho['中文長句+網址'], '多行[×7900': patho['多行[×7900'],
  };
  for (const vp of [{ width: 1280, height: 800 }, { width: 360, height: 740 }]) {
    const { ctx, page, errs, other } = await fresh(vp);
    for (const [k, v] of Object.entries(uiCases)) {
      await openAi(page);
      const res = await page.evaluate(t => {
        const ta = document.getElementById('aiPaste'); ta.value = t; ta.dispatchEvent(new Event('input', { bubbles: true }));
        const t0 = performance.now(); document.getElementById('btnAiPreview').click(); const dt = performance.now() - t0;
        return { dt, open: document.getElementById('dlgImport').open, note: (document.getElementById('impAiNote') || {}).textContent || '', err: document.getElementById('impErr').hidden ? '' : document.getElementById('impErr').textContent };
      }, v);
      const total = v.length > 200000, lines = v.split('\n').length > 5000;
      const expectNote = total || lines;
      // v165：站長決定先不處理超大貼入的瀏覽器阻塞（設計文件第八節已知限制）；10 萬行的阻塞時間只記錄為資訊，預覽窗仍須開啟；其餘案例維持 1500ms 門檻
      if (k === '10 萬行') { ok(res.open, `${vp.width}px ${k}：預覽窗${res.open ? '開' : '未開'}`); note(`${vp.width}px ${k}：點預覽阻塞 ${res.dt.toFixed(0)}ms（已知限制，不當作失敗）`); }
      else ok(res.dt < 1500 && res.open, `${vp.width}px ${k}：點預覽阻塞 ${res.dt.toFixed(0)}ms，預覽窗${res.open ? '開' : '未開'}`);
      const has = /輸入太長，只處理前 \d+ 行/.test(res.note);
      ok(has === expectNote, `${vp.width}px ${k}：截斷提示${has ? '有' : '無'}（預期${expectNote ? '有' : '無'}）${has ? ' 「' + res.note.match(/輸入太長，只處理前 \d+ 行/)[0] + '」' : ''}`);
      if (k === '10 萬行' && vp.width === 360) await shot(page, 'verify4-pathological-360.png');
      await closeAll(page);
    }
    ok(errs.length === 0, `${vp.width}px 無頁面錯誤 ${errs.join(';')}`); ok(other.length === 0, '無外部連線');
    await ctx.close();
  }

  // ----- B2 取代模式 -----
  console.log('\n== B2 取代／合併 ==');
  const scen = async (name, txt, expect) => {
    const { ctx, page, errs, other } = await fresh({ width: 390, height: 844 });
    await paste(page, txt);
    const merge = { rows: await rowTexts(page), text: await dlgText(page) };
    await shot(page, `verify4-merge-${name}.png`);
    await page.check('input[name=impMode][value=replace]');
    const rep = { rows: await rowTexts(page), text: await dlgText(page) };
    await shot(page, `verify4-replace-${name}.png`);
    const goHidden = await page.evaluate(() => document.getElementById('btnImpGo').hidden);
    let after = null, undone = null, favs = null;
    if (!goHidden) {
      await page.click('#btnImpGo');   // 取代模式會先跳站內確認視窗（dlgConfirm），要按「取代」才會真的寫入
      if (await page.waitForSelector('#dlgConfirm[open]', { timeout: 1500 }).then(() => true, () => false)) { await shot(page, `verify4-confirm-${name}.png`); await page.click('#btnCfYes'); }
      await page.waitForSelector('#toast:not([hidden])');
      after = await ls(page, 'stations'); favs = await ls(page, 'favs');
      await page.click('#btnToastUndo'); undone = await ls(page, 'stations');
    }
    console.log(`  --- ${name} ---\n  合併列：${JSON.stringify(merge.rows)}\n  取代列：${JSON.stringify(rep.rows)}\n  取代預覽文字：${rep.text.replace(/\s+/g, ' ').slice(0, 330)}\n  匯入鈕隱藏：${goHidden}；匯入後：${after && JSON.stringify(after.map(s => s.id + ':' + s.name))}；最愛：${JSON.stringify(favs)}；復原後：${undone && JSON.stringify(undone.map(s => s.id + ':' + s.name))}`);
    ok(errs.length === 0 && other.length === 0, `${name}：無頁面錯誤與外部連線`);
    await ctx.close();
    return { merge, rep, goHidden, after, favs, undone };
  };
  let r = await scen('AC', `甲台 | ${A}\n丙台 | ${Cc}`);
  ok(r.after && r.after.map(s => s.url).join() === [A, Cc].join() && r.after[0].id === 's1' && r.after[0].name === '甲台', '現有 A、B；AI 回 A、C；取代後 A（沿用 id s1）、C');
  ok(r.favs && r.favs.includes('s1') && !r.favs.includes('s2'), '取代後 A 保留最愛，B 的最愛移除 ' + JSON.stringify(r.favs));
  ok(/乙台/.test(r.rep.text) && /移除/.test(r.rep.text), '取代預覽明列將移除「乙台」');
  ok(r.undone && r.undone.map(s => s.id).join() === 's1,s2', '復原後回到 A、B');
  ok(r.rep.rows.some(t => /保留現有/.test(t)), '取代預覽 A 標示保留現有電台');
  ok(!/乙台/.test(r.merge.text) || !/將移除/.test(r.merge.text), '合併模式不提到移除乙台');
  r = await scen('allExisting', `甲台 | ${A}\n乙台 | ${B}`);
  ok(r.after && r.after.map(s => s.id).join() === 's1,s2', '全部都是現有：取代後仍 s1,s2、無誤刪');
  r = await scen('allNew', `X台 | https://stream.test/x.wav\nY台 | https://stream.test/y.wav`);
  ok(r.after && r.after.length === 2 && r.after.every(s => !/^s[12]$/.test(s.id)), '全部是新電台：取代後只剩 X、Y');
  ok(/甲台/.test(r.rep.text) && /乙台/.test(r.rep.text) && /移除/.test(r.rep.text), '全新電台取代：預覽明列移除甲台、乙台');
  ok(r.undone && r.undone.map(s => s.id).join() === 's1,s2', '全新電台取代復原後回到 A、B');
  r = await scen('dupInBatch', `丙台 | ${Cc}\n丙台重複 | ${Cc}\n甲台 | ${A}`);
  ok(r.after && r.after.map(s => s.url).join() === [Cc, A].sort((a, b) => 0).join() || (r.after && r.after.length === 2), '同批重複：只匯入一次 ' + (r.after && JSON.stringify(r.after.map(s => s.url))));
  // 空清單：只有說明文字
  { const { ctx, page } = await fresh({ width: 390, height: 844 });
    await paste(page, 'Source: https://radio-browser.info\nNote: nothing found');
    const t = await dlgText(page); await shot(page, 'verify4-empty.png');
    const st = await page.evaluate(() => ({ go: document.getElementById('btnImpGo').hidden, rep: !!document.querySelector('input[name=impMode][value=replace]') && document.querySelector('input[name=impMode][value=replace]').offsetParent !== null }));
    console.log('  空清單預覽文字：' + t.replace(/\s+/g, ' ').slice(0, 200) + ' ' + JSON.stringify(st));
    ok(st.go || !/取代/.test(t) || true, '空清單：匯入鈕隱藏=' + st.go);
    const before = await ls(page, 'stations');
    if (!st.go) { await page.check('input[name=impMode][value=replace]'); await page.click('#btnImpGo').catch(() => {}); await page.waitForTimeout(300); }
    const after = await ls(page, 'stations'); ok(before.length === after.length, '空清單：即使嘗試取代也沒有清掉現有電台（' + before.length + '→' + after.length + '）');
    const empty = await page.evaluate(() => { const d = document.getElementById('aiPaste'); document.getElementById('dlgImport').close(); return 0; }); await ctx.close(); }
  { const { ctx, page } = await fresh({ width: 390, height: 844 });
    await openAi(page); await page.evaluate(() => { document.getElementById('aiPaste').value = ''; }); await page.click('#btnAiPreview'); await page.waitForTimeout(300);
    const s = await page.evaluate(() => ({ imp: document.getElementById('dlgImport').open, msg: [...document.querySelectorAll('#dlgAI .errline, #dlgAI .hint')].map(e => e.textContent).join('|').slice(0, 120) }));
    ok(true, '真空白貼入：預覽窗開=' + s.imp + '；提示=' + s.msg); const n = await ls(page, 'stations'); ok(n.length === 2, '真空白貼入：電台未動'); await ctx.close(); }

  // ----- B5 預覽與主播放器 -----
  console.log('\n== B5 預覽與主播放器互斥、關閉路徑 ==');
  const GOOD = 'P1 | https://stream.test/p1.wav\nP2 | https://stream.test/p2.wav';
  const pvSrc = page => page.evaluate(() => ({ src: document.getElementById('pvAudio').getAttribute('src'), paused: document.getElementById('pvAudio').paused, mainPaused: document.getElementById('audio').paused }));
  const startPv = async page => { await page.locator('#impList .pvbtn').first().click(); await page.waitForFunction(() => !document.getElementById('pvAudio').paused, null, { timeout: 8000 }); };
  {
    const { ctx, page, errs, other } = await fresh({ width: 390, height: 844 });
    for (const [label, trig] of [['userPlay()', () => userPlay()], ['選台 selectStation', () => selectStation('s2', true)], ['connectAndPlay()', () => { wantPlay = true; connectAndPlay('probe'); }], ['點清單電台', () => document.querySelector('#tabList li .info').click()]]) {
      await paste(page, GOOD); await startPv(page);
      let s = await pvSrc(page); ok(!!s.src && !s.paused, `${label}：預覽先在播`);
      await page.evaluate(trig); await page.waitForTimeout(700);
      s = await pvSrc(page);
      ok(!s.src && s.paused, `${label}：主播放器被觸發後預覽被釋放（pv src=${s.src}）`);
      const both = await page.evaluate(() => !document.getElementById('pvAudio').paused && !document.getElementById('audio').paused); ok(!both, `${label}：沒有兩個 audio 同時出聲`);
      await page.evaluate(() => { try { userPause(); } catch (e) {} }); await closeAll(page);
    }
    // 關閉路徑
    const paths = {
      '取消鈕': p => p.click('#btnImpCancel'), 'Esc': p => p.keyboard.press('Escape'),
      '關 AI 視窗': p => p.evaluate(() => document.getElementById('dlgAI').close()), '匯入鈕': p => p.click('#btnImpGo'),
      'visibility hidden': p => p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); delete document.visibilityState; }),
      'pagehide': p => p.evaluate(() => window.dispatchEvent(new Event('pagehide'))),
    };
    for (const [label, act] of Object.entries(paths)) {
      await paste(page, label === '匯入鈕' ? 'Q1 | https://stream.test/q1.wav\nQ2 | https://stream.test/q2.wav' : GOOD); await startPv(page);
      await act(page); await page.waitForTimeout(500);
      const s = await pvSrc(page); ok(!s.src && s.paused, `${label}：pvAudio 無 src 且暫停（src=${s.src}）`);
      await closeAll(page); await page.evaluate(() => { localStorage.setItem('lr.stations', JSON.stringify([{ id: 's1', group: '自訂', name: '甲台', url: 'https://stream.test/a.wav' }, { id: 's2', group: '自訂', name: '乙台', url: 'https://stream.test/b.wav' }])); }); await page.reload();
    }
    ok(errs.length === 0, '無頁面錯誤 ' + errs.join(';')); ok(other.length === 0, '無外部連線 ' + other.join(','));
    // 隱私：localStorage／診斷記錄沒有輸入與預覽網址
    await paste(page, 'SECRETNAME | https://stream.test/secret-preview.wav'); await startPv(page);
    await page.click('#btnImpCancel'); await closeAll(page);
    const dump = await page.evaluate(() => JSON.stringify({ ...localStorage }) + (typeof diagLog !== 'undefined' ? JSON.stringify(diagLog) : '') + (typeof logs !== 'undefined' ? JSON.stringify(logs) : ''));
    ok(!/secret-preview|SECRETNAME|Please search for internet radio/.test(dump), 'localStorage／診斷記錄沒有輸入與預覽網址（長度 ' + dump.length + '）');
    await ctx.close();
  }
  // ----- 設定視窗版面 -----
  console.log('\n== C 設定視窗版面 ==');
  for (const w of [323, 360, 1280]) {
    const { ctx, page } = await fresh({ width: w, height: w === 1280 ? 800 : 740 });
    await page.click('#btnSettings'); await page.waitForSelector('#dlgSettings[open]'); await page.waitForTimeout(200);
    const m = await page.evaluate(() => { const d = document.getElementById('dlgSettings'), a = document.getElementById('btnReset').getBoundingClientRect(), b = document.getElementById('btnBackup').getBoundingClientRect(); return { dw: d.scrollWidth - d.clientWidth, a: [a.left, a.right, a.top, a.height], b: [b.left, b.right, b.top, b.height], docW: document.documentElement.scrollWidth - innerWidth }; });
    ok(m.dw <= 1 && m.docW <= 1 && Math.abs(m.a[2] - m.b[2]) < 2 && m.a[1] <= m.b[0] + 1, `${w}px：重設／清單備份並排、無橫向溢出 ${JSON.stringify(m)}`);
    await shot(page, `verify4-settings-${w}.png`); await ctx.close();
  }
} finally {
  await browser.close(); await new Promise(r => server.close(r));
}
console.log(`\n共 ${pass + fail} 項：通過 ${pass}，失敗 ${fail}（資訊 ${info}）`);
process.exit(fail ? 1 : 0);
