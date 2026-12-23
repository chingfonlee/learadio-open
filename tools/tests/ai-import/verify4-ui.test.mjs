// 獨立驗證（第四輪，v164）：瀏覽器端。LR_PW_DIR=<playwright-core 安裝目錄> [LR_CHROME=<chrome>] node tools/tests/ai-import/verify4-ui.test.mjs
// 內容：A 取代／合併（桌面＋360）、上限 30 與取代互動、B UI 長行（量測阻塞）、C 預覽與主播放器互斥／逾時／零請求／關閉路徑、
// D 版面與回歸（1280／360／323）、E 隱私（全部請求與 localStorage／診斷記錄）。截圖存 screenshots/verify4-*.png。
// 外部 https 全部以 route 攔截（stream.test 回合成 WAV、hang.test 永不回應、其他一律中止並記錄）。不改任何產品檔案。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..', '..', 'web');
const shotDir = path.join(here, 'screenshots');
fs.mkdirSync(shotDir, { recursive: true });
if (!process.env.LR_PW_DIR) { console.log('缺少 LR_PW_DIR，略過'); process.exit(0); }
const { chromium } = createRequire(path.join(process.env.LR_PW_DIR, 'x.js'))('playwright-core');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  通過', m); } else { fail++; console.log('  失敗', m); } };
const info = m => console.log('  資訊', m);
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
const A = 'https://stream.test/a.wav', B = 'https://stream.test/b.wav', C = 'https://stream.test/c.wav';
const VPS = [['desktop', { width: 1280, height: 800 }], ['360', { width: 360, height: 740 }]];

async function fresh(vp, seed = SEED, o = {}) {
  const ctx = await browser.newContext({ locale: 'zh-TW', viewport: vp, serviceWorkers: 'block', acceptDownloads: true });
  const other = [], hits = [], hangs = [];
  await ctx.route(url => new URL(url).hostname !== '127.0.0.1', route => {
    const req = route.request(), u = new URL(req.url());
    if (u.hostname === 'hang.test') { hits.push(u.pathname); hangs.push(route); return; }          // 永不回應
    if (u.hostname !== 'stream.test') { other.push(req.url()); route.abort(); return; }
    hits.push(u.pathname);
    const m = /bytes=(\d+)-(\d*)/.exec(req.headers()['range'] || '');
    if (m) { const a = +m[1], b = m[2] ? Math.min(+m[2], WAV.length - 1) : WAV.length - 1; route.fulfill({ status: 206, headers: { 'content-type': 'audio/wav', 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${b}/${WAV.length}` }, body: WAV.subarray(a, b + 1) }); return; }
    route.fulfill({ status: 200, headers: { 'content-type': 'audio/wav', 'accept-ranges': 'bytes' }, body: WAV });
  });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push('pageerror ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.addInitScript(() => { window.__ms = {}; try { const o = navigator.mediaSession.setActionHandler.bind(navigator.mediaSession); navigator.mediaSession.setActionHandler = (a, f) => { window.__ms[a] = f; return o(a, f); }; } catch {} });
  if (o.clock) await page.clock.install();
  await page.goto(base + '/');
  await page.evaluate(s => { localStorage.clear(); localStorage.setItem('lr.migratedB', '1'); localStorage.setItem('lr.stations', JSON.stringify(s)); localStorage.setItem('lr.favs', JSON.stringify(s.map(x => x.id))); }, seed);
  await page.reload();
  return { ctx, page, errs, other, hits, hangs };
}
const shot = (page, n) => page.screenshot({ path: path.join(shotDir, 'verify4-' + n + '.png') });
const ls = (page, k) => page.evaluate(k => JSON.parse(localStorage.getItem('lr.' + k) || 'null'), k);
const openAi = async page => { await page.click('#btnSettings'); await page.waitForSelector('#dlgSettings[open]'); await page.click('#btnAiImport'); await page.waitForSelector('#dlgAI[open]'); };
const closeAll = page => page.evaluate(() => { for (const id of ['dlgConfirm', 'dlgImport', 'dlgAI', 'dlgListText', 'dlgSettings', 'dlgAdd']) { const d = document.getElementById(id); if (d && d.open) d.close(); } });
const dlgText = page => page.evaluate(() => document.getElementById('dlgImport').innerText.replace(/\s+/g, ' '));
const rowTexts = page => page.evaluate(() => [...document.querySelectorAll('#impList li')].map(l => l.innerText.replace(/\s+/g, ' ')));
const setPaste = (page, t) => page.evaluate(t => { const ta = document.getElementById('aiPaste'); ta.value = t; ta.dispatchEvent(new Event('input', { bubbles: true })); }, t);
const paste = async (page, t) => { await openAi(page); await setPaste(page, t); await page.click('#btnAiPreview'); await page.waitForSelector('#dlgImport[open]'); };
const overflow = (page, sel) => page.evaluate(s => { const d = document.querySelector(s); if (!d) return null; const r = d.getBoundingClientRect(); let worst = 0; d.querySelectorAll('*').forEach(e => { const b = e.getBoundingClientRect(); if (b.width && (b.right > innerWidth + 0.5 || b.left < -0.5)) worst = Math.max(worst, b.right - innerWidth, -b.left); }); return { sw: d.scrollWidth - d.clientWidth, docX: document.documentElement.scrollWidth - innerWidth, outside: Math.round(worst), w: Math.round(r.width) }; }, sel);

async function section(name, fn) { console.log('\n== ' + name + ' =='); try { await fn(); } catch (e) { fail++; console.log('  失敗 區段例外：' + (e && e.stack || e).toString().split('\n').slice(0, 4).join(' | ')); } }
async function confirmReplace(page, tag) { if (await page.waitForSelector('#dlgConfirm[open]', { timeout: 1500 }).then(() => true, () => false)) { if (tag) await shot(page, tag); await page.click('#btnCfYes'); return true; } return false; }

// ===================== A 取代／合併 =====================
await section('A1 取代／合併 A、B ← AI 回 A、C（桌面與 360px，含截圖）', async () => {
  for (const [vn, vp] of VPS) {
    const { ctx, page, errs, other } = await fresh(vp);
    await paste(page, `甲台 | ${A}\n丙台 | ${C}`);
    const mText = await dlgText(page), mRows = await rowTexts(page); await shot(page, `b2-merge-${vn}`);
    ok(/已存在略過 1/.test(mText) && mRows.length === 1 && /丙台/.test(mRows[0]), `${vn}：合併預覽「已存在略過 1」，名單只有丙台（${mText.slice(0, 60)}）`);
    await page.check('input[name=impMode][value=replace]');
    const rText = await dlgText(page), rRows = await rowTexts(page), warnVis = await page.evaluate(() => { const w = document.getElementById('impWarn'); return !w.hidden && w.offsetHeight > 0 ? w.textContent : ''; });
    await shot(page, `b2-replace-${vn}`);
    ok(/將移除 乙台/.test(warnVis), `${vn}：取代預覽明確標示「將移除 乙台」且警告可見（${warnVis.slice(0, 50)}）`);
    ok(rRows.length === 2 && /保留現有/.test(rRows[0]), `${vn}：取代名單 甲台標「保留現有電台」、丙台新增（${JSON.stringify(rRows)}）`);
    await page.click('#btnImpGo'); const asked = await confirmReplace(page, `b2-confirm-${vn}`); ok(asked, `${vn}：取代前跳出確認視窗`);
    await page.waitForSelector('#toast:not([hidden])'); await shot(page, `b2-done-${vn}`);
    const after = await ls(page, 'stations'), favs = await ls(page, 'favs');
    ok(after.length === 2 && after[0].id === 's1' && after[0].url === A && after[1].url === C, `${vn}：結果 A（沿用 id s1）、C：${JSON.stringify(after.map(s => s.id + ':' + s.name))}`);
    ok(favs.includes('s1') && !favs.includes('s2'), `${vn}：A 保留最愛、B 最愛移除 ${JSON.stringify(favs)}`);
    const names = await page.evaluate(() => stations.map(s => s.name).join('|'));
    ok(/甲台/.test(names) && /丙台/.test(names) && !/乙台/.test(names), `${vn}：App 內電台清單（stations）= ${names}`);
    await page.click('#btnToastUndo'); const undone = await ls(page, 'stations'), uf = await ls(page, 'favs');
    ok(undone.map(s => s.id).join() === 's1,s2' && uf.join() === 's1,s2', `${vn}：復原後回到 A、B 與兩個最愛（${JSON.stringify(undone.map(s => s.id))} ${JSON.stringify(uf)}）`);
    ok(errs.length === 0 && other.length === 0, `${vn}：無頁面錯誤／外部請求 ${errs.join(';')}${other.join(',')}`);
    await ctx.close();
  }
});

async function scen(name, txt, seed = SEED, vp = { width: 390, height: 844 }) {
  const { ctx, page, errs, other } = await fresh(vp, seed);
  await paste(page, txt);
  const merge = await dlgText(page); const goM = await page.evaluate(() => document.getElementById('btnImpGo').hidden);
  await page.check('input[name=impMode][value=replace]');
  const rep = await dlgText(page), rows = await rowTexts(page);
  await shot(page, `b2x-${name}`);
  const goR = await page.evaluate(() => document.getElementById('btnImpGo').hidden);
  let after = null, undone = null;
  if (!goR) { await page.click('#btnImpGo'); await confirmReplace(page); await page.waitForSelector('#toast:not([hidden])'); after = await ls(page, 'stations'); await page.click('#btnToastUndo'); undone = await ls(page, 'stations'); }
  const r = { merge, rep, rows, goM, goR, after, undone, errs, other }; await ctx.close(); return r;
}
await section('A2 其他取代情境', async () => {
  let r = await scen('allExisting', `甲台 | ${A}\n乙台 | ${B}`);
  ok(r.after && r.after.map(s => s.id).join() === 's1,s2', `全是現有電台：取代後仍 s1,s2（無誤刪）；預覽：${r.rep.slice(0, 110)}`);
  r = await scen('allNew', `X台 | https://stream.test/x.wav\nY台 | https://stream.test/y.wav`);
  ok(r.after && r.after.length === 2 && r.after.every(s => !/^s[12]$/.test(s.id)) && /將移除 甲台、乙台/.test(r.rep), `全是新電台：取代後只剩 X、Y，預覽明列移除甲台、乙台；復原 ${r.undone && r.undone.map(s => s.id)}`);
  ok(r.undone && r.undone.map(s => s.id).join() === 's1,s2', '全是新電台：復原回 A、B');
  r = await scen('emptyReply', 'Sources: https://radio-browser.info\nNote: nothing found');
  ok(r.goM && r.goR, `空清單（只有說明）：匯入鈕隱藏（無可匯入）：${r.merge.slice(0, 100)}`);
  r = await scen('dupInBatch', `丙台 | ${C}\n丙台重複 | ${C}\n甲台 | ${A}`);
  ok(r.after && r.after.map(s => s.url).join() === `${C},${A}`, `同批重複：只匯入一次 ${r.after && JSON.stringify(r.after.map(s => s.url))}`);
  info('同批重複的略過文字：' + (r.rep.match(/略過[^。]{0,40}/) || [''])[0]);
  r = await scen('existEmpty', `甲台 | ${A}\n丙台 | ${C}`, []);
  ok(r.after && r.after.length === 2 && r.goM === false, `現有清單為空：合併／取代都可匯入，取代後 ${r.after && r.after.length} 台；預覽：${r.rep.slice(0, 100)}`);
  ok(!/將移除/.test(r.rep), '現有清單為空：取代預覽不顯示「將移除」警告');
  ok(r.errs.length === 0 && r.other.length === 0, '無頁面錯誤與外部請求 ' + r.errs.join(';'));
});
await section('A3 上限 30 與取代的互動（v165：現有電台不占 30 筆額度，取代時被上限擠出的現有電台也保留）', async () => {
  const N = n => Array.from({ length: n }, (_, i) => `N${i + 1} | https://stream.test/n${i + 1}.wav`);
  // 31 筆：前 30 新、第 31 筆是現有的 B → B 不占額度，被保留；A 不在回覆內，被移除
  let r = await scen('limit31-existingLast', [...N(30), `乙台 | ${B}`].join('\n'));
  const afterNames = r.after && r.after.map(s => s.name);
  info(`31 筆（第 31 筆＝現有 B）取代：預覽 ${r.rep.slice(0, 260)}`);
  ok(r.after && r.after.length === 31 && afterNames.includes('乙台') && r.after.some(s => s.id === 's2') && !afterNames.includes('甲台'), `現有 B 保留（沿用 s2）、A 被移除、共 31 台（${r.after && r.after.length}）`);
  ok(!/其餘[^。]*略過/.test(r.rep),'沒有任何電台因上限被略過，預覽不顯示「其餘 N 筆略過」');
  ok(/將移除 甲台/.test(r.rep) && !/將移除[^。]*乙台/.test(r.rep), '「將移除」只列 甲台，不含被保留的 乙台');
  ok(r.undone && r.undone.map(s => s.id).join() === 's1,s2', '上限案例復原後回到 A、B');
  // 31 筆：第 1 筆是現有 B，後面 30 新 → 全部保留（31 台）
  r = await scen('limit31-existingFirst', [`乙台 | ${B}`, ...N(30)].join('\n'));
  info(`31 筆（第 1 筆＝現有 B）取代：結果 ${r.after && r.after.length} 台；預覽 ${r.rep.slice(0, 200)}`);
  ok(r.after && r.after.some(s => s.id === 's2') && r.after.length === 31, '現有 B 在前面：保留（沿用 s2），30 新 + B 共 31 台');
});

// ===================== B UI 長行 =====================
await section('B1 UI 長行阻塞量測（桌面與 360px）', async () => {
  const U = 'Tail | https://a.com/';
  const cases = [
    ['a-單行50萬字', 'x'.repeat(500000), true],
    ['b-網址後5萬個)', U + ')'.repeat(50000), false],
    ['c-3萬行', Array.from({ length: 30000 }, (_, i) => `N${i} | https://a.com/s${i}`).join('\n'), true],
    ['d1-超過200KB(400行x1000字)', Array.from({ length: 400 }, (_, i) => `N${i} | https://a.com/s${i}/` + 'p'.repeat(960)).join('\n'), true],
    ['d2-超過5000行(6000行)', Array.from({ length: 6000 }, (_, i) => `N${i} | https://a.com/s${i}`).join('\n'), true],
    ['d3-10萬行', Array.from({ length: 1e5 }, (_, i) => `N${i} | https://a.com/s${i}`).join('\n'), true],
  ];
  for (const [vn, vp] of VPS) {
    const { ctx, page, errs, other } = await fresh(vp);
    for (const [k, v, expectNote] of cases) {
      await openAi(page); const tp = Date.now(); await setPaste(page, v); const pasteMs = Date.now() - tp;
      await page.evaluate(() => {
        if (!window.__obs) { window.__obs = true; window.__lt = []; window.__gaps = [];
          new PerformanceObserver(l => l.getEntries().forEach(e => window.__lt.push({ s: e.startTime, d: Math.round(e.duration) }))).observe({ entryTypes: ['longtask'] });
          let last = performance.now(); const tick = () => { const n = performance.now(); window.__gaps.push({ t: n, g: n - last }); last = n; requestAnimationFrame(tick); }; requestAnimationFrame(tick); }
        document.getElementById('btnAiPreview').addEventListener('click', () => { window.__t0 = performance.now(); }, { capture: true, once: true });
      });
      await page.waitForTimeout(900);   // 讓貼入文字本身（瀏覽器排版大 textarea）造成的長任務先結束，與點擊後的任務分開量
      const tClick = Date.now();
      await page.click('#btnAiPreview'); await page.waitForSelector('#dlgImport[open]', { timeout: 20000 });
      const wall = Date.now() - tClick; await page.waitForTimeout(600);
      const m = await page.evaluate(() => ({ lt: window.__lt.filter(e => e.s >= window.__t0 - 1).map(e => e.d), gap: Math.round(Math.max(0, ...window.__gaps.filter(g => g.t >= window.__t0).map(g => g.g))), note: document.getElementById('impAiNote').textContent, err: document.getElementById('impErr').hidden ? '' : document.getElementById('impErr').textContent, rows: document.querySelectorAll('#impList li').length }));
      const maxLt = Math.max(0, ...m.lt), hasNote = /輸入太長，只處理前 \d+ 行/.test(m.note);
      const noteTxt = (m.note.match(/輸入太長，只處理前 \d+ 行[^。]*。?/) || [''])[0];
      ok(maxLt < 1000 && m.gap < 1500, `${vn} ${k}：貼入（textarea 賦值＋input）${pasteMs}ms；點擊到預覽開啟 ${wall}ms；最長 longtask ${maxLt}ms（${m.lt.join(',') || '無'}）；rAF 最大間隔 ${m.gap}ms；名單 ${m.rows} 筆`);
      ok(hasNote === expectNote, `${vn} ${k}：截斷提示${hasNote ? '有「' + noteTxt + '」' : '無'}（預期${expectNote ? '有' : '無'}）`);
      if (hasNote && /^(c|d3)/.test(k)) await shot(page, `b1-note-${k.split('-')[0]}-${vn}`);
      await closeAll(page);
    }
    ok(errs.length === 0, `${vn}：無未捕捉例外／console 錯誤 ${errs.join(';')}`); ok(other.length === 0, `${vn}：無外部請求`);
    await ctx.close();
  }
});
await section('B1b 長輸入時間分解（定位 10 萬行阻塞）', async () => {
  const { ctx, page } = await fresh({ width: 1280, height: 800 });
  const v = Array.from({ length: 1e5 }, (_, i) => `N${i} | https://a.com/s${i}`).join('\n');
  const r = await page.evaluate(v => {
    const t = [], tm = (n, f) => { const a = performance.now(); f(); t.push(n + ' ' + Math.round(performance.now() - a) + 'ms'); };
    tm('parseAiList', () => LRAI.parseAiList(v, { validateUrl: validateStreamUrl, max: 30 }));
    tm('startAiImport 全程', () => startAiImport(v));
    return t;
  }, v);
  info('10 萬行（約 2.3MB）時間分解：' + r.join('；'));
  await ctx.close();
});

// ===================== C 預覽與主播放器 =====================
await section('C 預覽／主播放器互斥、逾時、零請求、關閉路徑', async () => {
  const GOOD = 'P1 | https://stream.test/p1.wav\nP2 | https://stream.test/p2.wav';
  const st = page => page.evaluate(() => ({ src: document.getElementById('pvAudio').getAttribute('src'), pvPaused: document.getElementById('pvAudio').paused, mainPaused: document.getElementById('audio').paused, mainSrc: !!document.getElementById('audio').getAttribute('src') }));
  const startPv = async (page, i = 0) => { await page.locator('#impList .pvbtn').nth(i).click(); await page.waitForFunction(() => !document.getElementById('pvAudio').paused, null, { timeout: 8000 }); };
  const { ctx, page, errs, other, hits } = await fresh({ width: 390, height: 844 });
  await paste(page, GOOD); await page.waitForTimeout(800);
  ok(hits.length === 0 && other.length === 0, `貼入並開預覽後、未點 ▶：外部請求 0（stream.test ${hits.length}，其他 ${other.length}）`);
  await startPv(page, 0);
  // play() 一呼叫 paused 就變 false，串流請求可能還沒到 route 攔截器（CI 上曾因此 hits=[] 偶發失敗）；最多再等 5 秒讓請求進來
  for (let i = 0; i < 50 && !hits.length; i++) await page.waitForTimeout(100);
  let s = await st(page);
  ok(hits.length >= 1 && hits.every(h => h === '/p1.wav') && !!s.src && !s.pvPaused, `點 P1 ▶：只對 P1 發請求（${JSON.stringify([...new Set(hits)])}）且在播`);
  await page.locator('#impList .pvbtn').nth(1).click(); await page.waitForTimeout(1200); s = await st(page);
  const only2 = await page.evaluate(() => document.getElementById('pvAudio').getAttribute('src'));
  ok(/p2\.wav$/.test(only2 || '') && !s.pvPaused, `點 P2 ▶：切到 P2，一次只一個 pvAudio src（${only2}）`);
  const stBtn = await page.evaluate(() => [...document.querySelectorAll('#impList .pvbtn')].map(b => b.textContent));
  ok(stBtn[0] === '▶' && stBtn[1] === '■', `按鈕狀態：P1 ▶、P2 ■（${stBtn.join()}）`);
  await closeAll(page);
  // 互斥
  const triggers = [
    ['userPlay()', p => p.evaluate(() => userPlay())], ['選台 selectStation', p => p.evaluate(() => selectStation('s2', true))],
    ['鎖屏 play 動作', p => p.evaluate(() => { if (!window.__ms.play) throw new Error('沒有捕捉到 mediaSession play handler'); window.__ms.play(); })],
    ['點清單電台', p => p.evaluate(() => document.querySelector('#tabList li .info').click())],
  ];
  for (const [label, trig] of triggers) {
    await paste(page, GOOD); await startPv(page);
    s = await st(page); ok(!!s.src && !s.pvPaused, `${label}：預覽先在播`);
    await trig(page); await page.waitForTimeout(900); s = await st(page);
    ok(!s.src && s.pvPaused, `${label}：預覽被釋放（pv src=${s.src}、paused=${s.pvPaused}）`);
    const both = await page.evaluate(() => !document.getElementById('pvAudio').paused && !document.getElementById('audio').paused);
    ok(!both, `${label}：沒有兩個 audio 同時出聲（main paused=${s.mainPaused}）`);
    await page.evaluate(() => { try { userPause(); } catch {} }); await closeAll(page); await page.waitForTimeout(200);
  }
  // 主播放器在播時點預覽 ▶：主播放器被停
  await page.evaluate(() => selectStation('s1', true)); await page.waitForFunction(() => !document.getElementById('audio').paused, null, { timeout: 8000 });
  await paste(page, GOOD); await page.locator('#impList .pvbtn').first().click(); await page.waitForTimeout(1200); s = await st(page);
  ok(s.mainPaused && !s.pvPaused, `主播放器播放中點預覽 ▶：主播放器暫停、預覽在播（main paused=${s.mainPaused}, pv paused=${s.pvPaused}）`);
  await closeAll(page); await page.evaluate(() => { try { userPause(); } catch {} });
  // 關閉路徑
  const paths = {
    '取消鈕': p => p.click('#btnImpCancel'), 'Esc': p => p.keyboard.press('Escape'),
    '關 AI 視窗': p => p.evaluate(() => document.getElementById('dlgAI').close()), '匯入鈕（合併，無確認）': p => p.click('#btnImpGo'),
    'visibility hidden': p => p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); delete document.visibilityState; }),
    'pagehide': p => p.evaluate(() => window.dispatchEvent(new Event('pagehide'))),
  };
  for (const [label, act] of Object.entries(paths)) {
    await paste(page, label.startsWith('匯入') ? 'Q1 | https://stream.test/q1.wav\nQ2 | https://stream.test/q2.wav' : GOOD); await startPv(page);
    await act(page); await page.waitForTimeout(500); s = await st(page);
    ok(!s.src && s.pvPaused, `${label}：pvAudio 無 src 且已暫停（src=${s.src}）`);
    await closeAll(page); await page.evaluate(() => { localStorage.setItem('lr.stations', JSON.stringify([{ id: 's1', group: '自訂', name: '甲台', url: 'https://stream.test/a.wav' }, { id: 's2', group: '自訂', name: '乙台', url: 'https://stream.test/b.wav' }])); }); await page.reload();
  }
  ok(errs.length === 0, '無頁面錯誤 ' + errs.join(';')); ok(other.length === 0, '無外部請求 ' + other.join(','));
  await ctx.close();
  // 逾時：hang.test 永不回應；page.clock 快轉 10 秒
  { const { ctx, page, hangs, errs } = await fresh({ width: 390, height: 844 }, SEED, { clock: true });
    await paste(page, 'H1 | https://hang.test/h1.mp3\nP2 | https://stream.test/p2.wav'); await page.locator('#impList .pvbtn').first().click();
    await page.evaluate(() => 0); await page.clock.runFor(9000);
    let t = await page.evaluate(() => ({ st: document.querySelector('#impList .pvst').textContent, src: document.getElementById('pvAudio').getAttribute('src') }));
    ok(/連線中/.test(t.st) && !!t.src, `9 秒時仍在「連線中」（${t.st}）`);
    await page.clock.runFor(1500); t = await page.evaluate(() => ({ st: document.querySelector('#impList .pvst').textContent, src: document.getElementById('pvAudio').getAttribute('src'), paused: document.getElementById('pvAudio').paused, btn: document.querySelector('#impList .pvbtn').textContent }));
    await shot(page, 'c-timeout');
    ok(/失敗.*逾時/.test(t.st) && !t.src && t.paused && t.btn === '▶', `過 10 秒：判定失敗並釋放（${t.st}；src=${t.src}；btn=${t.btn}）`);
    ok(errs.length === 0, '逾時情境無頁面錯誤 ' + errs.join(';'));
    for (const r of hangs) await r.abort().catch(() => {}); await ctx.close(); }
});

// ===================== D 版面與回歸 =====================
await section('D 版面與回歸（1280、360、323）', async () => {
  for (const w of [1280, 360, 323]) {
    const vp = { width: w, height: w === 1280 ? 800 : 740 };
    const { ctx, page, errs, other } = await fresh(vp);
    const rep = [];
    const chk = async (sel, n) => { const o = await overflow(page, sel); rep.push(`${n}:${o ? `sw${o.sw}/out${o.outside}` : '無'}`); ok(o && o.sw <= 1 && o.docX <= 1 && o.outside <= 1, `${w}px ${n} 無橫向溢出 ${JSON.stringify(o)}`); };
    await page.click('#btnSettings'); await page.waitForSelector('#dlgSettings[open]'); await page.waitForTimeout(250);
    const pair = await page.evaluate(() => { const a = btnReset.getBoundingClientRect(), b = btnBackup.getBoundingClientRect(); return { aH: a.height, bH: b.height, sameTop: Math.abs(a.top - b.top) < 2, gap: b.left - a.right, aw: a.width, bw: b.width, aTxt: btnReset.innerText, bTxt: btnBackup.innerText }; });
    ok(pair.sameTop && pair.gap >= 0 && pair.aH >= 40 && Math.abs(pair.aw - pair.bw) < 40, `${w}px 設定視窗兩顆並排按鈕 ${JSON.stringify(pair)}`);
    await chk('#dlgSettings', '設定'); await shot(page, `d-settings-${w}`);
    await page.click('#btnBackup'); await page.waitForTimeout(150); await shot(page, `d-backup-menu-${w}`);
    await closeAll(page);
    await openAi(page); await page.fill('#aiQuery', '爵士電台 jazz'); await page.waitForTimeout(150); await chk('#dlgAI', 'AI 搜尋'); await shot(page, `d-ai-${w}`);
    await setPaste(page, `# 分類：爵士\n甲台 | ${A}\nNewOne | https://stream.test/p1.wav\nTwo | https://stream.test/p2.wav\nBad | http://insecure.example.com/x\nSource: radio-browser.info\nGarbage line`);
    await page.click('#btnAiPreview'); await page.waitForSelector('#dlgImport[open]'); await page.check('input[name=impMode][value=replace]'); await page.waitForTimeout(200);
    await chk('#dlgImport', '預覽(取代,含警告,略過)'); await page.evaluate(() => { document.getElementById('impSkip').open = true; }); await page.waitForTimeout(100);
    const pb = await page.evaluate(() => [...document.querySelectorAll('#impList .pvbtn')].map(b => { const r = b.getBoundingClientRect(); return Math.round(r.width) + 'x' + Math.round(r.height); }));
    ok(pb.length >= 3 && pb.every(x => parseInt(x) >= 32), `${w}px ▶ 按鈕尺寸 ${pb.join(',')}`); await shot(page, `d-preview-${w}`);
    await page.locator('#impList .pvbtn').nth(1).click(); await page.waitForFunction(() => !document.getElementById('pvAudio').paused, null, { timeout: 8000 }); await page.waitForTimeout(300);
    await chk('#dlgImport', '預覽(播放中)'); await shot(page, `d-preview-playing-${w}`);
    await closeAll(page); await page.waitForTimeout(200);
    // 主播放器
    await page.locator('#tabList li .info').first().click(); await page.waitForFunction(() => !document.getElementById('audio').paused, null, { timeout: 8000 }); await page.waitForTimeout(400);
    let np = await page.evaluate(() => ({ name: nowName.textContent, status: nowStatus.textContent, paused: audio.paused, btn: btnPlay.getAttribute('aria-label') || btnPlay.title || btnPlay.textContent }));
    ok(!np.paused && /甲台/.test(np.name), `${w}px 主播放器選台播放 ${JSON.stringify(np)}`); await shot(page, `d-player-playing-${w}`);
    await page.click('#btnPlay'); await page.waitForTimeout(500); np = await page.evaluate(() => ({ paused: audio.paused, status: nowStatus.textContent }));
    ok(np.paused, `${w}px 按停止後暫停 ${JSON.stringify(np)}`); await shot(page, `d-player-stopped-${w}`);
    await page.locator('#tabList li .info').nth(1).click(); await page.waitForFunction(() => !document.getElementById('audio').paused, null, { timeout: 8000 });
    np = await page.evaluate(() => nowName.textContent); ok(/乙台/.test(np), `${w}px 換台成功 ${np}`);
    ok(await overflow(page, 'body').then(o => o.docX <= 1), `${w}px 主畫面無橫向溢出`);
    await page.click('#btnPlay'); await page.waitForTimeout(300);
    // 新增電台
    const addCase = async (name, url, wantErr, tag) => {
      await page.click('#btnAdd'); await page.waitForSelector('#dlgAdd[open]'); await page.fill('#addName', name); await page.fill('#addUrl', url); await page.click('#formAdd button[type=submit], #formAdd .primary');
      await page.waitForTimeout(300); const e = await page.evaluate(() => ({ open: document.getElementById('dlgAdd').open, err: document.getElementById('addErr').hidden ? '' : document.getElementById('addErr').textContent }));
      if (wantErr) { ok(e.open && !!e.err, `${w}px 新增 ${tag}：被拒絕並顯示「${e.err.slice(0, 40)}」`); await chk('#dlgAdd', '新增(' + tag + ')'); if (w !== 1280 || tag === '重複') await shot(page, `d-add-${tag}-${w}`); await page.click('#btnAddCancel'); }
      else ok(!e.open, `${w}px 新增 ${tag}：成功並關閉視窗`);
    };
    await addCase('新台', 'https://stream.test/new.wav', false, '成功');
    await addCase('重複台', A, true, '重複'); await addCase('http台', 'http://x.example.com/s', true, 'http'); await addCase('清單檔', 'https://x.example.com/list.pls', true, '播放清單');
    // 備份匯出／匯入
    await page.click('#btnSettings'); await page.waitForSelector('#dlgSettings[open]'); await page.click('#btnBackup'); await page.waitForSelector('#btnExport', { state: 'visible' });
    const dl = page.waitForEvent('download', { timeout: 8000 }).catch(() => null); await page.click('#btnExport'); const d = await dl;
    let exported = null; if (d) { const p = await d.path(); exported = JSON.parse(fs.readFileSync(p, 'utf8')); }
    ok(exported && JSON.stringify(exported).includes('stream.test/new.wav'), `${w}px 匯出下載成功並含新電台（${d ? d.suggestedFilename() : '無下載'}）`);
    await closeAll(page); await page.waitForSelector('#toast:not([hidden])', { timeout: 3000 }).catch(() => {}); await page.evaluate(() => hideUndo());
    // 匯入：先刪除一台，再用檔案匯入（合併）
    await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('lr.stations')).filter(x => !/new\.wav/.test(x.url)); localStorage.setItem('lr.stations', JSON.stringify(s)); }); await page.reload();
    await page.click('#btnSettings'); await page.waitForSelector('#dlgSettings[open]'); await page.click('#btnBackup'); await page.waitForSelector('#btnImportFile', { state: 'visible' });
    const fc = page.waitForEvent('filechooser'); await page.click('#btnImportFile'); const f = await fc; if (d) await f.setFiles(await d.path());
    await page.waitForSelector('#dlgImport[open]'); await page.waitForTimeout(250); await chk('#dlgImport', '檔案匯入預覽'); await shot(page, `d-import-file-${w}`);
    await page.click('#btnImpGo'); await page.waitForSelector('#toast:not([hidden])'); const back = await ls(page, 'stations');
    ok(back.some(s => /new\.wav/.test(s.url)), `${w}px 檔案匯入後新電台回來（共 ${back.length} 台）`); await page.evaluate(() => hideUndo());
    // 貼上文字匯入
    await page.click('#btnSettings'); await page.waitForSelector('#dlgSettings[open]'); await page.click('#btnBackup'); await page.waitForSelector('#btnImportText', { state: 'visible' }); await page.click('#btnImportText');
    await page.waitForSelector('#dlgListText[open]'); const pj = JSON.parse(JSON.stringify(exported)); pj.customStations = (pj.customStations || []).filter(x => !/new.wav|a.wav|b.wav/.test(x.url)).concat([{ id: 'z1', group: '自訂', groupName: '自訂', name: '貼上台', url: 'https://stream.test/z.wav' }]); await page.fill('#listText', JSON.stringify(pj));
    await chk('#dlgListText', '貼上文字'); await shot(page, `d-listtext-${w}`); await page.click('#btnListTextGo'); await page.waitForSelector('#dlgImport[open]');
    const pvtxt = await dlgText(page); ok(/將新增 1 台電台/.test(pvtxt), `${w}px 貼上文字匯入預覽：${pvtxt.slice(0, 90)}`); await page.click('#btnImpCancel');
    ok(errs.length === 0, `${w}px 無頁面錯誤 ${errs.join(';')}`); ok(other.length === 0, `${w}px 無外部請求 ${other.join(',')}`);
    info(`${w}px 溢出量測：${rep.join(' ')}`);
    await ctx.close();
  }
});

// ===================== E 隱私 =====================
await section('E 隱私：全部請求、localStorage、診斷記錄', async () => {
  const { ctx, page, other, hits, errs } = await fresh({ width: 390, height: 844 });
  const TOK = ['SECRETQUERY', 'SECRETNAME', 'secret-preview', 'PROMPTCHK', 'Please search for internet radio'];
  await page.click('#btnSettings'); await page.click('#btnAiImport'); await page.fill('#aiQuery', 'SECRETQUERY PROMPTCHK jazz'); await page.waitForTimeout(200);
  const prompt = await page.inputValue('#aiPrompt'); ok(/SECRETQUERY/.test(prompt), '提示詞含使用者輸入（只在畫面，供使用者複製）');
  await setPaste(page, 'SECRETNAME | https://stream.test/secret-preview.wav\nOTHERNAME | https://stream.test/other.wav'); await page.click('#btnAiPreview'); await page.waitForSelector('#dlgImport[open]');
  ok(hits.length === 0 && other.length === 0, `預覽開啟、未點 ▶：零對外請求（${hits.length}/${other.length}）`);
  await page.locator('#impList .pvbtn').first().click(); await page.waitForFunction(() => !document.getElementById('pvAudio').paused, null, { timeout: 8000 }); await page.waitForTimeout(1200);
  ok(hits.length >= 1 && hits.every(h => h === '/secret-preview.wav') && other.length === 0, `點 ▶ 後只有該預覽網址的請求（${JSON.stringify([...new Set(hits)])}），其他 0`);
  await page.click('#btnImpGo'); await page.waitForSelector('#toast:not([hidden])'); await page.waitForTimeout(500);
  await page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('pagehide')); });
  const dump = await page.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) o[localStorage.key(i)] = localStorage.getItem(localStorage.key(i)); let lg = ''; try { lg = JSON.stringify(logLines); } catch {} return { o, lg, diag: document.getElementById('diag').textContent, log: document.getElementById('log').textContent }; });
  const keys = Object.keys(dump.o); info('localStorage 鍵：' + keys.join(', '));
  const lsAll = JSON.stringify(dump.o), diagTxt = dump.lg + dump.diag + dump.log + (dump.o['lr.diagLog'] || '');
  info(`診斷記錄長度 ${diagTxt.length}；事件記錄節錄：${(dump.log || '').slice(-220).replace(/\s+/g, ' ')}`);
  for (const t of ['SECRETQUERY', 'secret-preview', 'PROMPTCHK', 'Please search for internet radio']) { if (t !== 'secret-preview') ok(!lsAll.includes(t), `localStorage 不含「${t}」`); ok(!diagTxt.includes(t), `診斷記錄不含「${t}」`); }
  // 匯入成功後，匯入的電台名稱/網址本來就會存進清單（是使用者要的資料），這是預期；只確認預覽用途的痕跡（已測試標記）不存在
  info('匯入後清單含匯入的電台名稱／網址屬預期（使用者資料）：' + (lsAll.includes('SECRETNAME')));
  ok(!/已測試|pvState|tested/i.test(lsAll), 'localStorage 沒有「已測試」之類的預覽標記');
  ok(errs.length === 0, '無頁面錯誤 ' + errs.join(';'));
  await ctx.close();
});

await browser.close(); await new Promise(r => server.close(r));
console.log(`\n共 ${pass + fail} 項：通過 ${pass}，失敗 ${fail}`);
process.exit(fail ? 1 : 0);
