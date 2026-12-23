// AI 匯入介面測試：node tools/tests/ai-import/ui.test.mjs
// 需要環境變數 LR_PW_DIR（內含 node_modules/playwright-core 的資料夾，建議放暫存目錄，不要裝進專案）；
// 可選 LR_CHROME（Chromium 系可執行檔）。只用本機靜態伺服器與合成資料；外部網址一律攔截並記錄（驗證沒有連線測試）。
// 截圖存到 tools/tests/ai-import/screenshots/。跑完會關閉瀏覽器與伺服器。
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
const browser = await chromium.launch({ headless: true, ...(process.env.LR_CHROME ? { executablePath: process.env.LR_CHROME } : {}) });

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  通過', m); } else { fail++; console.log('  失敗', m); } };
const external = [];     // 所有非本機請求（應為空）

const SEED_STATIONS = [{ id: 's1', group: 'g_a', name: '現有電台一', url: 'https://existing.example.com/one.mp3' }, { id: 's2', group: '自訂', name: '現有電台二', url: 'https://existing.example.com/two.aac' }];
const SEED_GROUPS = [{ id: 'g_a', name: '現有', icon: 'note' }];

async function fresh(vp) {
  const ctx = await browser.newContext({ locale: 'zh-TW', viewport: vp, serviceWorkers: 'block', permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.route(url => new URL(url).hostname !== '127.0.0.1', r => { external.push(r.request().url()); r.abort(); });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.goto(base + '/');
  await page.evaluate(([s, g]) => { localStorage.clear(); localStorage.setItem('lr.migratedB', '1'); localStorage.setItem('lr.stations', JSON.stringify(s)); localStorage.setItem('lr.customGroups', JSON.stringify(g)); }, [SEED_STATIONS, SEED_GROUPS]);
  await page.reload();
  return { ctx, page, errs };
}
const shot = (page, name) => page.screenshot({ path: path.join(shotDir, name) });
const ls = (page, k) => page.evaluate(k => JSON.parse(localStorage.getItem('lr.' + k) || 'null'), k);
const openSettings = async page => { await page.click('#btnSettings'); await page.waitForSelector('#dlgSettings[open]'); };
const openAi = async page => { await openSettings(page); await page.click('#btnAiImport'); await page.waitForSelector('#dlgAI[open]'); };
const fillPaste = (page, t) => page.fill('#aiPaste', t);
const goodLines = n => Array.from({ length: n }, (_, i) => `合成電台 ${i + 1} | https://synthetic${i + 1}.example.org/live.mp3`).join('\n');
const MIXED = [
  '以下是 AI 找到的電台：',
  '1. 爵士一號 | https://jazz1.example.org/stream.mp3',
  '2. 爵士二號｜https://jazz2.example.org/hls/index.m3u8',
  '- [爵士三號](https://jazz3.example.org/live.aac)',
  '爵士四號 | https://jazz4.example.org/a',
  'https://noname.example.org/s',
  '不安全電台 | http://insecure.example.org/stream',
  '內網電台 | https://192.168.1.20/stream',
  '本機電台 | https://localhost:8000/stream',
  '清單檔電台 | https://pls.example.org/list.pls',
  '重複電台 | https://existing.example.com/one.mp3',
  '<img src=x onerror="window.__xss=1"> | http://evil.example.org/x',
  '以上網址來源：各電台官網。',
].join('\n');

async function suite(tag, vp) {
  console.log(`\n== ${tag}（${vp.width}x${vp.height}）==`);
  const { ctx, page, errs } = await fresh(vp);

  // 1. 設定視窗：兩顆並排
  await openSettings(page);
  const geo = await page.evaluate(() => {
    const r = id => { const b = document.getElementById(id).getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, r: b.right }; };
    const d = document.getElementById('dlgSettings');
    const spans = [...document.querySelectorAll('#toolPair span')].map(s => s.scrollWidth <= s.clientWidth + 1 && s.getBoundingClientRect().width > 0);
    const btns = [...document.querySelectorAll('#toolPair button')].map(b => b.scrollWidth <= b.clientWidth + 1);
    return { ai: r('btnReset'), bk: r('btnBackup'), dlg: d.getBoundingClientRect().right, dlgSW: d.scrollWidth, dlgCW: d.clientWidth, spans, btns,
      aiText: document.querySelector('#btnReset span').textContent, bkText: document.querySelector('#btnBackup span').textContent };
  });
  ok(geo.ai.x < geo.bk.x && Math.abs(geo.ai.y - geo.bk.y) < 1 && Math.abs(geo.ai.h - geo.bk.h) < 1 && Math.abs(geo.ai.w - geo.bk.w) < 1.5, '設定：重設在左、清單備份在右，同列同高同寬');
  ok(geo.aiText === '重設' && geo.bkText === '清單備份', '設定：按鈕文字正確');
  ok(geo.bk.r <= geo.dlg + 0.5 && geo.dlgSW <= geo.dlgCW + 1, '設定：沒有橫向溢出');
  ok(geo.spans.every(Boolean) && geo.btns.every(Boolean), '設定：兩顆按鈕文字沒被截斷');
  await shot(page, `settings-${tag}.png`);
  await page.click('#btnBackup');
  ok(await page.isVisible('#backupMenu') && await page.isVisible('#btnExport') && await page.isVisible('#btnImportText'), '清單備份：維持原功能（展開匯出／匯入選單）');
  await page.click('#btnBackup');
  ok(!(await page.isVisible('#backupMenu')), '清單備份：再按收合');

  // 2. 開 AI 匯入視窗
  await page.click('#btnAiImport');
  ok(await page.evaluate(() => document.getElementById('dlgAI').open && !document.getElementById('dlgSettings').open), 'AI 搜尋：開啟自己的視窗並關掉設定');
  ok(await page.evaluate(() => document.getElementById('aiTitle').textContent === 'AI 搜尋' && document.getElementById('aiBody').textContent.includes('ChatGPT、Claude、Gemini') && document.getElementById('aiBody').textContent.includes('請試聽確認') && document.querySelectorAll('#dlgAI .ainum').length === 3), 'AI 匯入：中文說明文字');

  // 3. 選單與提示詞
  const sel = await page.evaluate(() => {
    const o = id => [...document.getElementById(id).options].map(x => [x.value, x.textContent]);
    return { lang: o('aiLang'), region: o('aiRegion'), genre: o('aiGenre'), maxlen: document.getElementById('aiQuery').maxLength, ro: document.getElementById('aiPrompt').readOnly };
  });
  ok(sel.lang[0][1] === '不限' && sel.lang.some(x => x[0] === 'English' && x[1] === 'English') && sel.lang.some(x => x[0] === 'Chinese Traditional' && x[1] === '繁體中文') && sel.lang.length === 46, '語言選單：第一項不限、顯示 native、值為英文名（共 46 項）');
  ok(sel.region[0].join() === 'Any,不限' && sel.region.length === 19 && sel.genre[0].join() === 'Any,不限' && sel.genre.length === 41, '地區 19 項、類型 41 項，第一項值 Any、顯示不限');
  ok(sel.maxlen === 100 && sel.ro, '需求框 maxlength 100、提示詞框唯讀');
  ok(await page.inputValue('#aiPrompt') === '' && await page.getAttribute('#aiPrompt', 'placeholder') === '請先輸入想找的電台' && await page.isDisabled('#btnAiCopy'), '需求為空：顯示「請先輸入想找的電台」提示、複製鈕停用');
  await page.fill('#aiQuery', '台灣的爵士電台');
  let pr = await page.inputValue('#aiPrompt');
  ok(pr.includes('"台灣的爵士電台"') && !pr.includes('language:') && await page.isEnabled('#btnAiCopy'), '輸入需求後提示詞即時出現、複製鈕啟用');
  await page.selectOption('#aiLang', 'Japanese');
  ok((await page.inputValue('#aiPrompt')).includes('language: Japanese'), '選語言後提示詞即時更新');
  await page.selectOption('#aiRegion', 'East Asia'); await page.selectOption('#aiGenre', 'Jazz');
  pr = await page.inputValue('#aiPrompt');
  ok(pr.includes('region: East Asia') && pr.includes('genre: Jazz') && pr.includes('prompt-v3'), '選地區與類型後提示詞更新並含版本號');
  await page.fill('#aiQuery', '');
  ok(await page.inputValue('#aiPrompt') === '' && await page.isDisabled('#btnAiCopy'), '清空需求：提示詞清空、複製鈕再度停用');
  await page.fill('#aiQuery', 'Taiwan jazz');
  await page.selectOption('#aiLang', ''); await page.selectOption('#aiRegion', 'Any'); await page.selectOption('#aiGenre', 'Any');
  await page.fill('#aiQuery', '台灣的爵士電台'); await page.selectOption('#aiLang', 'Chinese Traditional'); await page.selectOption('#aiGenre', 'Jazz');

  await page.evaluate(() => { document.getElementById('aiBody').scrollTop = 0; });
  await shot(page, `ai-dialog-${tag}.png`);
  // 4. 複製
  await page.click('#btnAiCopy');
  await page.waitForFunction(() => document.getElementById('aiCopyMsg').textContent.includes('已複製'));
  const clip = await page.evaluate(async () => { try { return await navigator.clipboard.readText(); } catch (e) { return 'ERR ' + e.message; } });
  ok(clip.split('\r\n').join('\n') === await page.inputValue('#aiPrompt'), '複製鈕：剪貼簿內容等於提示詞' + (clip.startsWith('ERR') ? '（' + clip + '）' : ''));
  await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('denied')) }, configurable: true }); });
  await page.click('#btnAiCopy');
  await page.waitForFunction(() => document.getElementById('aiCopyMsg').textContent.includes('無法自動複製'));
  ok(await page.evaluate(() => { const t = document.getElementById('aiPrompt'); return t.selectionStart === 0 && t.selectionEnd === t.value.length && t.value.length > 0; }), '複製失敗：退回選取提示詞並提示');
  await shot(page, `ai-copy-fallback-${tag}.png`);

  // 5. 貼回標準格式 → 預覽
  const before = { st: await ls(page, 'stations'), cg: await ls(page, 'customGroups') };
  await page.click('#btnAiPreview');
  ok(await page.evaluate(() => document.getElementById('aiCopyMsg').textContent.includes('請先貼上')), '空白貼上：提示請先貼上');
  await fillPaste(page, MIXED);
  await page.click('#btnAiPreview');
  await page.waitForSelector('#dlgImport[open]');
  const pv = await page.evaluate(() => ({
    sum: document.getElementById('impSummary').textContent, skipSum: document.getElementById('impSkipSum').textContent,
    items: [...document.querySelectorAll('#impSkipList li')].map(l => l.textContent), skipOpen: document.getElementById('impSkip').open,
    note: document.getElementById('impAiNote').textContent, aiVisible: !document.getElementById('impAi').hidden, xssImg: document.querySelectorAll('#dlgImport img').length, xss: window.__xss || 0,
    goHidden: document.getElementById('btnImpGo').hidden,
  }));
  ok(pv.sum.includes('5 台電台'), `預覽：新增 5 台電台（實際：${pv.sum}）`);
  const has = re => pv.items.some(t => re.test(t));
  ok(has(/insecure.*http/) && has(/192\.168\.1\.20.*內網/) && has(/localhost.*內網/) && has(/list\.pls.*播放清單/) && has(/已在清單中/), '預覽：http／內網／本機／播放清單檔／已在清單 都被略過並寫明原因（v163：與現有電台相同改由預覽流程處理）');
  ok(pv.items.some(t => t === '已略過 2 行說明文字') && pv.items.length === 7, `預覽：純文字行折疊成「已略過 2 行說明文字」，其餘逐筆列出（共 ${pv.items.length} 列）`);
  ok(pv.skipOpen && pv.skipSum.includes('5 筆網址不合規') && pv.skipSum.includes('1 台已在清單中') && pv.skipSum.includes('2 行說明文字'), `預覽：略過區預設展開、摘要依類別寫數量（${pv.skipSum}）`);
  ok(pv.note.includes('沒有名稱') && pv.note.includes('1 筆') && pv.aiVisible && !pv.goHidden, '預覽：提示 1 筆沒名稱改用主機名、顯示分類區');
  ok(pv.xssImg === 0 && pv.xss === 0 && has(/<img src=x/), '預覽：名稱含 HTML 時以純文字顯示，不產生元素、不執行');
  await shot(page, `preview-skipped-${tag}.png`);
  const fit = await page.evaluate(() => { const d = document.getElementById('dlgImport'), r = d.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, vh: innerHeight, sh: d.scrollHeight, ch: d.clientHeight }; });
  ok(fit.top >= -1 && fit.bottom <= fit.vh + 1, `預覽視窗在畫面內（${Math.round(fit.top)}–${Math.round(fit.bottom)} / ${fit.vh}）`);

  // 6. 取消不改動
  await page.click('#btnImpCancel');
  ok(JSON.stringify(await ls(page, 'stations')) === JSON.stringify(before.st) && JSON.stringify(await ls(page, 'customGroups')) === JSON.stringify(before.cg), '取消：電台與分類資料沒有改動');
  ok(await page.evaluate(() => document.getElementById('dlgAI').open && document.getElementById('aiPaste').value.includes('爵士一號')), '取消：回到 AI 匯入視窗且貼上的文字還在');

  // 7. 新增分類 + 合併 + 復原
  await page.click('#btnAiPreview'); await page.waitForSelector('#dlgImport[open]');
  await page.selectOption('#impCat', '@new');
  ok(await page.isVisible('#impCatName') && await page.locator('#impCatIcons button').count() === Object.keys(await page.evaluate(() => CG_ICONS)).length, '預覽：選「新增分類」出現名稱輸入與圖示格');
  await page.fill('#impCatName', 'AI爵士');
  await page.locator('#impCatIcons button').nth(3).click();
  const iconName = await page.locator('#impCatIcons button.on').getAttribute('aria-label');
  await shot(page, `preview-category-${tag}.png`);
  await page.click('#btnImpGo');
  await page.waitForSelector('#toast:not([hidden])');
  let st = await ls(page, 'stations'), cg = await ls(page, 'customGroups');
  const g = cg.find(c => c.name === 'AI爵士');
  ok(st.length === 7 && cg.length === 2 && g && await page.evaluate(k => t('icon.' + k), g.icon) === iconName, `匯入後：電台 7 台、新增分類「AI爵士」圖示 ${iconName}`);
  const added = st.filter(s => /example\.org/.test(s.url));
  ok(added.length === 5 && added.every(s => s.group === g.id) && added.map(s => s.name).join('|') === '爵士一號|爵士二號|爵士三號|爵士四號|noname.example.org', '匯入後：5 台都在新分類、名稱與順序正確（無名稱者用主機名）');
  ok(st.filter(s => !/example\.org/.test(s.url)).map(s => s.id).join() === 's1,s2', '匯入後：原有電台保留');
  ok(await page.evaluate(() => !document.getElementById('dlgAI').open && !document.getElementById('dlgImport').open), '匯入後：AI 與預覽視窗都已關閉');
  ok(await page.evaluate(() => document.getElementById('toastText').textContent.includes('匯入成功')), '匯入後：顯示匯入成功提示');
  await page.click('#btnToastUndo');
  st = await ls(page, 'stations'); cg = await ls(page, 'customGroups');
  ok(JSON.stringify(st) === JSON.stringify(before.st) && JSON.stringify(cg) === JSON.stringify(before.cg), '復原：電台與分類回到匯入前');

  // 8. 既有分類
  await openAi(page); await fillPaste(page, MIXED); await page.click('#btnAiPreview'); await page.waitForSelector('#dlgImport[open]');
  ok(await page.evaluate(() => [...document.getElementById('impCat').options].map(o => o.textContent).join() === '不指定（未分類）,現有,新增分類…') && await page.inputValue('#impCat') === '', '預覽：分類預設「不指定」，選項含既有分類');
  await page.selectOption('#impCat', 'g_a');
  await page.click('#btnImpGo'); await page.waitForSelector('#toast:not([hidden])');
  st = await ls(page, 'stations'); cg = await ls(page, 'customGroups');
  ok(cg.length === 1 && st.filter(s => /example\.org/.test(s.url)).length === 5 && st.filter(s => /example\.org/.test(s.url)).every(s => s.group === 'g_a'), '選既有分類：5 台歸入該分類、不新增分類');
  await page.click('#btnToastUndo');

  // 9. 不指定分類 + 取代
  await openAi(page); await fillPaste(page, MIXED); await page.click('#btnAiPreview'); await page.waitForSelector('#dlgImport[open]');
  await page.check('input[name=impMode][value=replace]');
  ok(await page.isVisible('#impWarn'), '取代模式：顯示會移除現有內容的警告');
  await page.click('#btnImpGo'); await page.waitForSelector('#dlgConfirm[open]'); await page.click('#btnCfYes');
  await page.waitForSelector('#toast:not([hidden])');
  st = await ls(page, 'stations');
  ok(st.length === 6 && st.every(s => s.group === '自訂') && st.filter(s => /example\.org/.test(s.url)).length === 5 && st.some(s => s.id === 's1'), '取代（不指定分類）：5 台新的＋與現有相同的 1 台保留（原 id s1），都在未分類');
  await page.click('#btnToastUndo');
  ok(JSON.stringify(await ls(page, 'stations')) === JSON.stringify(before.st), '取代後復原：回到原狀');

  // 10. 30 筆上限
  await openAi(page); await fillPaste(page, goodLines(35)); await page.click('#btnAiPreview'); await page.waitForSelector('#dlgImport[open]');
  const lim = await page.evaluate(() => ({ sum: document.getElementById('impSummary').textContent, note: document.getElementById('impAiNote').textContent, lis: document.querySelectorAll('#impSkipList li').length }));
  ok(lim.sum.includes('30 台電台') && lim.note.includes('最多匯入 30 筆新電台（與現有電台相同的不占名額），其餘 5 筆略過'), `上限：預覽 30 台並提示（${lim.note.slice(0, 24)}…）`);
  await page.click('#btnImpGo'); await page.waitForSelector('#toast:not([hidden])');
  ok((await ls(page, 'stations')).length === 32, '上限：實際匯入 30 筆（共 32 台）');
  await page.click('#btnToastUndo');

  // 11. JSON 仍可匯入
  const json = JSON.stringify({ app: 'LeaRadio', type: 'station-list', version: 1, customGroups: [], customStations: [{ id: 'j1', group: '', name: 'JSON電台', url: 'https://json.example.org/a.mp3' }] });
  await openAi(page); await fillPaste(page, '  ' + json); await page.click('#btnAiPreview'); await page.waitForSelector('#dlgImport[open]');
  ok(await page.evaluate(() => document.getElementById('impAi').hidden) && (await page.textContent('#impSummary')).includes('1 台電台'), 'JSON：走既有匯入路徑（沒有 AI 分類區），預覽 1 台');
  await page.click('#btnImpGo'); await page.waitForSelector('#toast:not([hidden])');
  ok((await ls(page, 'stations')).some(s => s.name === 'JSON電台'), 'JSON：匯入成功');
  await page.click('#btnToastUndo');

  // 12. 沒有任何可用網址
  await openAi(page); await fillPaste(page, '抱歉，我找不到。\n請改用電台官網。'); await page.click('#btnAiPreview'); await page.waitForSelector('#dlgImport[open]');
  const none = await page.evaluate(() => ({ goHidden: document.getElementById('btnImpGo').hidden, sum: document.getElementById('impSkipSum').textContent, items: [...document.querySelectorAll('#impSkipList li')].map(l => l.textContent) }));
  ok(none.goHidden && none.items.length === 1 && none.items[0] === '已略過 2 行說明文字', '沒有可匯入的電台：隱藏匯入鈕，只顯示折疊說明');
  await page.click('#btnImpCancel');

  ok(errs.length === 0, '沒有 JS 錯誤' + (errs.length ? '：' + errs.join(' / ') : ''));
  await ctx.close();
}

try {
  await suite('desktop', { width: 1280, height: 900 });
  await suite('mobile360', { width: 360, height: 740 });
  // 323px 窄螢幕：只檢查設定視窗
  console.log('\n== 窄螢幕 323px：設定視窗 ==');
  const { ctx, page } = await fresh({ width: 323, height: 640 });
  await openSettings(page);
  const n = await page.evaluate(() => {
    const d = document.getElementById('dlgSettings'), a = document.getElementById('btnReset').getBoundingClientRect(), b = document.getElementById('btnBackup').getBoundingClientRect();
    return { same: Math.abs(a.y - b.y) < 1 && a.x < b.x, over: d.scrollWidth > d.clientWidth + 1 || b.right > d.getBoundingClientRect().right + 0.5, cut: [...document.querySelectorAll('#toolPair span')].some(s => s.scrollWidth > s.clientWidth + 1) };
  });
  ok(n.same && !n.over && !n.cut, '323px：兩顆並排、無溢出、文字未截斷');
  await shot(page, 'settings-323.png');
  await ctx.close();
  console.log('\n== 隱私 ==');
  ok(external.length === 0, '整個流程沒有任何對外連線（沒有連線測試網址）' + (external.length ? '：' + external.slice(0, 3).join(', ') : ''));
} finally {
  await browser.close();
  await new Promise(r => server.close(r));
}
console.log(`\n共 ${pass + fail} 項：通過 ${pass}，失敗 ${fail}`);
process.exit(fail ? 1 : 0);
