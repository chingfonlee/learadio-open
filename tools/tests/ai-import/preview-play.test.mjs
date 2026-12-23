// 匯入預覽「▶ 試聽」測試：node tools/tests/ai-import/preview-play.test.mjs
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

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  通過', m); } else { fail++; console.log('  失敗', m); } };

// 合成 WAV：8 kHz、16-bit、單聲道、60 秒靜音
function wav(sec) {
  const n = 8000 * sec, d = Buffer.alloc(44 + n * 2);
  d.write('RIFF', 0); d.writeUInt32LE(36 + n * 2, 4); d.write('WAVEfmt ', 8); d.writeUInt32LE(16, 16); d.writeUInt16LE(1, 20); d.writeUInt16LE(1, 22);
  d.writeUInt32LE(8000, 24); d.writeUInt32LE(16000, 28); d.writeUInt16LE(2, 32); d.writeUInt16LE(16, 34); d.write('data', 36); d.writeUInt32LE(n * 2, 40);
  return d;
}
const WAV = wav(60);

const SEED_STATIONS = [{ id: 's1', group: 'g_a', name: '現有電台一', url: 'https://stream.test/main.wav' }, { id: 's2', group: '自訂', name: '現有電台二', url: 'https://existing.example.com/two.aac' }];
const SEED_GROUPS = [{ id: 'g_a', name: '現有', icon: 'note' }];

async function fresh(vp, init) {
  const ctx = await browser.newContext({ locale: 'zh-TW', viewport: vp, serviceWorkers: 'block' });
  if (init) await ctx.addInitScript(init);
  const hits = [], other = [], failed = [];
  await ctx.route(url => new URL(url).hostname !== '127.0.0.1', route => {
    const req = route.request(), u = new URL(req.url());
    if (u.hostname !== 'stream.test') { other.push(req.url()); route.abort(); return; }
    hits.push(u.pathname);
    if (/^\/hang/.test(u.pathname)) return;                          // 永遠不回應
    if (/^\/e404/.test(u.pathname)) { route.fulfill({ status: 404, body: 'no' }); return; }
    const m = /bytes=(\d+)-(\d*)/.exec(req.headers()['range'] || '');
    if (m) { const a = +m[1], b = m[2] ? Math.min(+m[2], WAV.length - 1) : WAV.length - 1; route.fulfill({ status: 206, headers: { 'content-type': 'audio/wav', 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${b}/${WAV.length}` }, body: WAV.subarray(a, b + 1) }); return; }
    route.fulfill({ status: 200, headers: { 'content-type': 'audio/wav', 'accept-ranges': 'bytes' }, body: WAV });
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
  page.on('requestfailed', r => failed.push(new URL(r.url()).pathname));
  await page.goto(base + '/');
  await page.evaluate(([s, g]) => { localStorage.clear(); localStorage.setItem('lr.migratedB', '1'); localStorage.setItem('lr.stations', JSON.stringify(s)); localStorage.setItem('lr.customGroups', JSON.stringify(g)); }, [SEED_STATIONS, SEED_GROUPS]);
  await page.reload();
  await page.clock.install();
  return { ctx, page, errs, hits, other, failed };
}
const shot = (page, name) => page.screenshot({ path: path.join(shotDir, name) });
const ls = (page, k) => page.evaluate(k => JSON.parse(localStorage.getItem('lr.' + k) || 'null'), k);
const openAi = async page => { await page.click('#btnSettings'); await page.waitForSelector('#dlgSettings[open]'); await page.click('#btnAiImport'); await page.waitForSelector('#dlgAI[open]'); };
const previewAi = async (page, text) => { await openAi(page); await page.fill('#aiPaste', text); await page.click('#btnAiPreview'); await page.waitForSelector('#dlgImport[open]'); };
const previewJson = async (page, stations) => {
  const json = JSON.stringify({ app: 'LeaRadio', type: 'station-list', version: 1, customGroups: [], customStations: stations });
  await openAi(page); await page.fill('#aiPaste', json); await page.click('#btnAiPreview'); await page.waitForSelector('#dlgImport[open]');
};
const row = (page, i) => page.locator('#impList li').nth(i);
const pvState = page => page.evaluate(() => { const a = document.getElementById('pvAudio'); return { src: a.getAttribute('src'), paused: a.paused, playing: [...document.querySelectorAll('#impList .pvbtn')].filter(b => b.textContent === '■').length }; });
// 關閉視窗的 close 事件是非同步的：輪詢等到預覽釋放（src 移除且已暫停），逾時才算失敗
const pvReleased = page => page.waitForFunction(() => { const a = document.getElementById('pvAudio'); return a.getAttribute('src') === null && a.paused; }, null, { timeout: 3000 }).then(() => true, () => false);
const mainState = page => page.evaluate(() => ({ want: wantPlay, paused: audio.paused, src: audio.getAttribute('src'), cur: currentId, recent: JSON.stringify(recent) }));
const logText = page => page.evaluate(() => logLines.join('\n'));
const waitStatus = (page, i, txt) => page.waitForFunction(([i, t]) => { const s = document.querySelectorAll('#impList li')[i]; return s && s.querySelector('.pvst').textContent.includes(t); }, [i, txt], { timeout: 8000 });

const AI = [
  '爵士一號 | https://stream.test/ok1.wav',
  '爵士二號 | https://stream.test/ok2.wav',
  '無回應電台 | https://stream.test/hang1',
  '失敗電台 | https://stream.test/e404',
  '串流電台 | https://stream.test/live/index.m3u8',
  '內網電台 | https://192.168.1.20/stream',
  '<img src=x onerror="window.__xss=1"> | https://stream.test/ok3.wav',
].join('\n');

async function suite(tag, vp) {
  console.log(`\n== ${tag}（${vp.width}x${vp.height}）==`);
  const { ctx, page, errs, hits, other, failed } = await fresh(vp);
  const cnt = p => hits.filter(h => h.startsWith(p)).length;

  // 1. 預覽名單：逐筆名稱＋主機名＋▶；點擊前沒有任何連線
  await previewAi(page, AI);
  await page.waitForTimeout(800);
  const lst = await page.evaluate(() => ({
    n: document.querySelectorAll('#impList li').length, names: [...document.querySelectorAll('#impList .pvname')].map(e => e.textContent),
    hosts: [...document.querySelectorAll('#impList .pvsub')].map(e => e.textContent), btns: [...document.querySelectorAll('#impList .pvbtn')].map(b => b.textContent),
    hint: document.querySelector('#impListWrap .hint').textContent, imgs: document.querySelectorAll('#dlgImport img').length, xss: window.__xss || 0,
    au: (a => ({ preload: a.getAttribute('preload'), co: a.getAttribute('crossorigin'), tag: a.tagName, main: a !== document.getElementById('audio') }))(document.getElementById('pvAudio')),
  }));
  ok(lst.n === 6 && lst.names[0] === '爵士一號' && lst.hosts.every(h => h === 'stream.test') && lst.btns.every(b => b === '▶'), `預覽名單：6 筆（內網那筆在略過區、不在名單）、每筆有名稱、主機名與 ▶（${lst.n}）`);
  ok(lst.hint === '點 ▶ 會停止目前播放，並從你的裝置連到該網址試聽；試聽失敗會取消勾選（可重新勾選）。不點也可以直接匯入。', '預覽：有小字說明');
  ok(lst.imgs === 0 && lst.xss === 0 && lst.names[5].startsWith('<img src=x'), '名單名稱以純文字顯示（含 HTML 的名稱不產生元素）');
  ok(lst.au.preload === 'none' && lst.au.co === null && lst.au.tag === 'AUDIO' && lst.au.main, '預覽用 <audio>：獨立元素、preload=none、未設 crossorigin');
  ok(hits.length === 0 && other.length === 0, `開啟預覽後、點 ▶ 之前：沒有任何對測試網址的請求（${hits.length}）`);
  ok(!lst.names.includes('內網電台') && !(await page.textContent('#impSkipList')).includes('stream.test'), '被擋掉的網址（內網）不在名單，只在略過區');
  await shot(page, `pv-list-${tag}.png`);

  // 2. HLS：原生不支援 → 不連線並提示；原生支援 → 可點
  const nativeHls = await page.evaluate(() => document.getElementById('pvAudio').canPlayType('application/vnd.apple.mpegurl') !== '');
  const hlsRow = row(page, 4);
  if (!nativeHls) {
    ok(await hlsRow.locator('.pvbtn').isDisabled() && (await hlsRow.locator('.pvst').textContent()).includes('此網址需要主播放器才能試聽，匯入後再試'), 'HLS（此瀏覽器無原生支援）：▶ 停用並提示「需要主播放器試聽，匯入後再試」');
    await hlsRow.locator('.pvbtn').click({ force: true, trial: false }).catch(() => {});
    ok(cnt('/live') === 0, 'HLS：不連線');
  } else console.log('  （此瀏覽器支援原生 HLS，略過 HLS 停用檢查）');

  // 3. 主播放器先播放中 → 點 ▶ 預覽會先停掉主播放器
  await page.evaluate(() => selectStation('s1'));
  await page.waitForFunction(() => wantPlay && !audio.paused && audio.currentTime > 0, null, { timeout: 8000 }).catch(() => {});
  const m0 = await mainState(page);
  ok(m0.want && !m0.paused && m0.cur === 's1', '前置：主播放器正在播放（合成 WAV）');
  const recentBefore = await ls(page, 'recent'), logBefore = (await logText(page)).split('\n').length;
  await row(page, 0).locator('.pvbtn').click();
  await waitStatus(page, 0, '播放中');
  const p1 = await pvState(page), m1 = await mainState(page), lg = await logText(page);
  ok(cnt('/ok1.wav') > 0 && /ok1\.wav$/.test(p1.src) && !p1.paused && p1.playing === 1, '點 ▶ 後才連線；狀態「播放中」、按鈕變 ■、預覽 <audio> 在播放');
  ok(!m1.want && m1.paused && m1.src === null && m1.cur === 's1', '預覽開始時主播放器已被停止（wantPlay=false、無 src），currentId 不變');
  ok(/使用者停止/.test(lg) && /預覽試聽：已先停止主播放器/.test(lg), '診斷記錄：留下「預覽試聽：已先停止主播放器」（主播放器以 userPause 停止，pauseSrc=預覽）');
  ok(JSON.stringify(await ls(page, 'recent')) === JSON.stringify(recentBefore) && m1.recent === m0.recent, '不寫「最近播放」');
  ok(!lg.includes('stream.test') || !lg.split('\n').slice(logBefore).join('\n').includes('ok1'), '診斷記錄不含預覽網址、無預覽專屬雜訊');
  await shot(page, `pv-playing-${tag}.png`);

  // 4. 一次只播一個
  await row(page, 1).locator('.pvbtn').click();
  await waitStatus(page, 1, '播放中');
  const p2 = await pvState(page);
  ok(/ok2\.wav$/.test(p2.src) && p2.playing === 1 && (await row(page, 0).locator('.pvst').textContent()) === '' && (await row(page, 0).locator('.pvbtn').textContent()) === '▶', '點第二筆：第一筆停止並釋放，只剩第二筆在播');
  // 5. 再點同一筆停止；結束後主播放器不自動恢復
  await row(page, 1).locator('.pvbtn').click();
  const p3 = await pvState(page);
  ok(p3.src === null && p3.playing === 0 && (await row(page, 1).locator('.pvst').textContent()) === '', '再點同一筆：停止、釋放（<audio> 無 src）、狀態清空');
  await page.waitForTimeout(600);
  const m2 = await mainState(page);
  ok(!m2.want && m2.paused && m2.src === null, '預覽結束後主播放器不自動恢復');

  // 6. 失敗（404）：只標記，釋放連線，不阻擋匯入
  await row(page, 3).locator('.pvbtn').click();
  await waitStatus(page, 3, '失敗');
  const f1 = await pvState(page);
  ok(f1.src === null && (await row(page, 3).locator('.pvst').textContent()).startsWith('試聽失敗：') && await page.isEnabled('#btnImpGo'), `404：標示「${await row(page, 3).locator('.pvst').textContent()}」、連線已釋放、匯入鈕仍可用`);
  await shot(page, `pv-fail-${tag}.png`);

  // 7. 逾時：無回應 → 10 秒判失敗並釋放（假時鐘）
  await row(page, 2).locator('.pvbtn').click();
  await waitStatus(page, 2, '連線中');
  await page.waitForTimeout(300);
  ok(cnt('/hang1') > 0 && (await pvState(page)).src !== null, '無回應網址：點擊後才連線，顯示「連線中…」');
  await page.clock.fastForward(9000);
  ok((await row(page, 2).locator('.pvst').textContent()).includes('連線中') && (await pvState(page)).src !== null, '9 秒時仍在等待（未提早判失敗）');
  await page.clock.fastForward(1500);
  await waitStatus(page, 2, '失敗');
  const t1 = await pvState(page);
  ok(t1.src === null && (await row(page, 2).locator('.pvst').textContent()).includes('逾時'), `10 秒逾時：判失敗（${await row(page, 2).locator('.pvst').textContent()}）並釋放（<audio> 無 src）`);
  await page.waitForTimeout(300);
  ok(failed.includes('/hang1'), '逾時釋放：該請求已被取消（連線真的放掉）');
  ok(await page.isEnabled('#btnImpGo'), '逾時失敗不阻擋匯入');

  // 8. 失敗後可再點重試；取消 → 預覽停止
  await row(page, 0).locator('.pvbtn').click(); await waitStatus(page, 0, '播放中');
  await page.click('#btnImpCancel');
  let s = await pvState(page);
  ok(s.src === null && s.paused, '取消：預覽播放已停止、<audio> 無 src');
  // 關閉 AI 視窗 → 停止
  await page.click('#btnAiPreview'); await page.waitForSelector('#dlgImport[open]');
  await row(page, 0).locator('.pvbtn').click(); await waitStatus(page, 0, '播放中');
  await page.evaluate(() => document.getElementById('dlgAI').close());
  await pvReleased(page);
  s = await pvState(page);
  ok(s.src === null && s.paused && await page.evaluate(() => !document.getElementById('dlgAI').open), '關閉 AI 視窗：預覽播放已停止並釋放');
  await page.keyboard.press('Escape');
  // 重新開：Esc 關閉預覽
  await openAi(page); await page.fill('#aiPaste', AI); await page.click('#btnAiPreview'); await page.waitForSelector('#dlgImport[open]');
  await row(page, 0).locator('.pvbtn').click(); await waitStatus(page, 0, '播放中');
  await page.keyboard.press('Escape');
  await pvReleased(page);
  s = await pvState(page);
  ok(s.src === null && s.paused, '關閉預覽視窗（Esc）：預覽播放已停止並釋放');
  // 頁面 hidden / pagehide
  await page.click('#btnAiPreview'); await page.waitForSelector('#dlgImport[open]');
  await row(page, 0).locator('.pvbtn').click(); await waitStatus(page, 0, '播放中');
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  s = await pvState(page);
  ok(s.src === null && s.paused, '頁面 hidden：預覽播放已停止並釋放');
  await page.evaluate(() => { delete document.visibilityState; });
  await row(page, 1).locator('.pvbtn').click(); await waitStatus(page, 1, '播放中');
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  s = await pvState(page);
  ok(s.src === null && s.paused, '頁面 pagehide：預覽播放已停止並釋放');

  // 9. 匯入成功 → 預覽停止；不保存「已測試」標記
  await row(page, 0).locator('.pvbtn').click(); await waitStatus(page, 0, '播放中');
  await page.click('#btnImpGo'); await page.waitForSelector('#toast:not([hidden])');
  s = await pvState(page);
  const st = await ls(page, 'stations');
  ok(s.src === null && s.paused && st.length === 8, `匯入成功：預覽播放已停止並釋放（共 ${st.length} 台）`);
  ok(st.every(x => Object.keys(x).every(k => ['id', 'group', 'name', 'url', 'desc'].includes(k))) && !JSON.stringify(Object.keys(await page.evaluate(() => ({ ...localStorage })))).match(/test|tested|verified/i), '匯入後沒有保存「已測試」標記');
  const finalMain = await mainState(page);
  ok(!finalMain.want && finalMain.cur === 's1', '整個流程中主播放器沒有被自動恢復');
  ok(!/fetch\(|XMLHttpRequest/.test(await page.evaluate(() => [pvToggle, pvRelease, pvFail, renderPreviewList].map(f => f.toString()).join())), '預覽程式沒有使用 fetch／XHR 探測網址');
  ok(other.length === 0, '沒有任何對 stream.test 以外網址的請求');
  ok(errs.length === 0, '沒有 JS 錯誤' + (errs.length ? '：' + errs.join(' / ') : ''));
  await ctx.close();
}

async function suiteJson(tag, vp) {
  console.log(`\n== JSON 匯入與大量名單（${tag} ${vp.width}x${vp.height}）==`);
  const { ctx, page, errs, hits } = await fresh(vp);
  const many = Array.from({ length: 300 }, (_, i) => ({ id: 'j' + i, group: '', name: `JSON電台 ${i + 1}`, url: `https://stream.test/ok${i + 100}.wav` }));
  many[1] = { id: 'jp', group: '', name: '私網電台', url: 'https://192.168.1.9/live' };
  many[2] = { id: 'jx', group: '', name: '<b>粗體</b>', url: 'https://stream.test/ok.wav?x=1' };
  const t0 = Date.now();
  await previewJson(page, many);
  const ms = Date.now() - t0;
  const r = await page.evaluate(() => ({ sum: document.getElementById('impSummary').textContent, n: document.querySelectorAll('#impList li').length, more: document.getElementById('impMore').textContent, moreHidden: document.getElementById('impMore').hidden,
    ai: document.getElementById('impAi').hidden, bold: document.querySelectorAll('#impList b').length, dom: document.getElementById('dlgImport').querySelectorAll('*').length }));
  ok(r.ai && r.sum.includes('300 台') && r.n === 50 && !r.moreHidden && r.more === '顯示更多（還有 250 筆）', `JSON 匯入共用預覽：300 筆只先建 50 列 DOM（共 ${r.dom} 個元素），「${r.more}」；耗時 ${ms}ms`);
  ok(r.bold === 0, 'JSON 名稱含 HTML 以純文字顯示');
  ok(hits.length === 0, 'JSON 預覽：點擊前沒有連線');
  const priv = await page.evaluate(() => { const b = [...document.querySelectorAll('#impList li')].find(l => l.textContent.includes('私網電台')); return b ? { dis: b.querySelector('.pvbtn').disabled } : null; });
  ok(priv && priv.dis, 'JSON 路徑若含私網位址：▶ 停用、不會連線');
  await page.locator('#impList li').nth(1).locator('.pvbtn').click({ force: true }).catch(() => {});
  ok(hits.length === 0, '點私網那筆的 ▶：沒有連線');
  await shot(page, `pv-json-${tag}.png`);
  // 名單捲動：標題與底部按鈕固定
  const sc = await page.evaluate(() => {
    const ul = document.getElementById('impList'), d = document.getElementById('dlgImport'), go = document.getElementById('btnImpGo');
    const rowH = ul.querySelector('li').getBoundingClientRect().height;
    const before = { goY: go.getBoundingClientRect().top, h2: document.querySelector('#dlgImport h2').getBoundingClientRect().top };
    ul.scrollTop = ul.scrollHeight;
    const after = { goY: go.getBoundingClientRect().top, h2: document.querySelector('#dlgImport h2').getBoundingClientRect().top };
    const dr = d.getBoundingClientRect(), gr = go.getBoundingClientRect();
    return { rowH, listH: ul.clientHeight, scrollable: ul.scrollHeight > ul.clientHeight, st: ul.scrollTop, fixed: before.goY === after.goY && before.h2 === after.h2, inView: dr.top >= -1 && dr.bottom <= innerHeight + 1 && gr.bottom <= innerHeight + 1, rowsVisible: ul.clientHeight / rowH };
  });
  ok(sc.scrollable && sc.st > 0 && sc.listH < 8.5 * sc.rowH + 2, `名單高度約 ${sc.rowsVisible.toFixed(1)} 列、超過就在名單內捲動`);
  ok(sc.fixed && sc.inView, '捲動名單時標題與底部按鈕位置不變，且在畫面內');
  await shot(page, `pv-scroll-${tag}.png`);
  await page.click('#impMore');
  ok(await page.locator('#impList li').count() === 100 && (await page.textContent('#impMore')) === '顯示更多（還有 200 筆）', '按「顯示更多」：再加 50 列');
  // JSON 路徑 ▶ 可播
  await page.locator('#impList li').nth(0).locator('.pvbtn').click();
  await waitStatus(page, 0, '播放中');
  ok((await pvState(page)).playing === 1 && hits.length > 0, 'JSON 路徑的 ▶ 可試聽（點擊後才連線）');
  await page.keyboard.press('Escape');
  await pvReleased(page);
  ok((await pvState(page)).src === null, 'JSON 預覽關閉：預覽播放已停止並釋放');
  ok(errs.length === 0, '沒有 JS 錯誤' + (errs.length ? '：' + errs.join(' / ') : ''));
  await ctx.close();
}

/* v163：預覽播放中，主播放開始連線（userPlay／耳機鍵／鎖屏鍵／選台最後都走 connectAndPlay）時，預覽必須先被釋放，不能兩個 audio 同時出聲 */
async function suiteMainPlay() {
  console.log('== 預覽播放中主播放開始 → 預覽被釋放 ==');
  const { ctx, page, errs } = await fresh({ width: 360, height: 740 });
  for (const how of ['userPlay()', "connectAndPlay('耳機鍵')"]) {
    await previewAi(page, AI);
    await row(page, 0).locator('.pvbtn').click();
    await waitStatus(page, 0, '播放中');
    const before = await pvState(page);
    await page.evaluate(h => { currentId = 's1'; wantPlay = true; eval(h); }, how);
    await page.waitForFunction(() => document.getElementById('pvAudio').getAttribute('src') === null, null, { timeout: 3000 }).catch(() => {});
    const after = await pvState(page), btn = await row(page, 0).locator('.pvbtn').textContent(), st = await row(page, 0).locator('.pvst').textContent();
    ok(before.playing === 1 && after.src === null && after.playing === 0 && btn === '▶' && st === '', how + '：預覽已被釋放（無 src、已暫停、按鈕回 ▶、狀態清空）');
    await page.evaluate(() => { userPause(); });
    await page.click('#btnImpCancel'); await page.evaluate(() => document.getElementById('dlgAI').close());
  }
  ok(errs.length === 0, '沒有 JS 錯誤' + errs.join(';'));
  await ctx.close();
}

async function suiteHls() {
  console.log('== HLS：瀏覽器不支援原生 HLS（以腳本讓 canPlayType 對 mpegurl 回空字串）==');
  const { ctx, page, errs, hits } = await fresh({ width: 360, height: 740 }, () => { const o = HTMLMediaElement.prototype.canPlayType; HTMLMediaElement.prototype.canPlayType = function (t) { return /mpegurl/i.test(t) ? '' : o.call(this, t); }; });
  await previewAi(page, AI);
  const r = row(page, 4);
  ok(await r.locator('.pvbtn').isDisabled() && (await r.locator('.pvst').textContent()) === '此網址需要主播放器才能試聽，匯入後再試', 'HLS（無原生支援）：▶ 停用並標示「此網址需要主播放器才能試聽，匯入後再試」');
  await r.locator('.pvbtn').click({ force: true }).catch(() => {});
  await page.waitForTimeout(300);
  ok(hits.length === 0 && (await pvState(page)).src === null, 'HLS（無原生支援）：點了也不連線');
  await shot(page, 'pv-hls-note-mobile360.png');
  ok(errs.length === 0, '沒有 JS 錯誤');
  await ctx.close();
}

try {
  await suite('desktop', { width: 1280, height: 900 });
  await suite('mobile360', { width: 360, height: 740 });
  await suiteJson('desktop', { width: 1280, height: 900 });
  await suiteJson('mobile360', { width: 360, height: 740 });
  await suiteHls();
  await suiteMainPlay();
} finally {
  await browser.close();
  server.closeAllConnections?.();
  await new Promise(r => server.close(r));
}
console.log(`\n共 ${pass + fail} 項：通過 ${pass}，失敗 ${fail}`);
process.exit(fail ? 1 : 0);
