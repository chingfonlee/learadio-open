// （比對設定時排除 lr.diagLog：那是 app 自己的診斷記錄，會隨時間自動追加，不是設定。）
// 導覽功能回歸驗收（方案 A 完整流程）：node tools/tests/visual-annotation/regression.test.mjs
// 流程：新使用者（清單空）= 四按鈕 → AI 搜尋 → 手動新增（3 頁）；老使用者 = 四按鈕 1 頁，AI 搜尋教學等第一次進設定才出現；「？」內可重新導覽。
// 導覽不得：中斷播放、改動定時／佈景／排列設定、造成版面偏移（含 layout-shift）、攔截觸控、完成或跳過後重複自動出現。
// 電台是合成假網域，由 playwright route 回應短 WAV；不連外網、不讀真實資料。需要 LR_PW_DIR。
import { startEnv, newCtx, seek, makeReporter } from './lib.mjs';

const R = makeReporter('regression');
const env = await startEnv();
const errs = [];

function wav(sec) {
  const n = 8000 * sec, d = Buffer.alloc(44 + n * 2);
  d.write('RIFF', 0); d.writeUInt32LE(36 + n * 2, 4); d.write('WAVEfmt ', 8); d.writeUInt32LE(16, 16); d.writeUInt16LE(1, 20); d.writeUInt16LE(1, 22);
  d.writeUInt32LE(8000, 24); d.writeUInt32LE(16000, 28); d.writeUInt16LE(2, 32); d.writeUInt16LE(16, 34); d.write('data', 36); d.writeUInt32LE(n * 2, 40);
  return d;
}
const WAV = wav(120);

// 開頁：force=false 時是「真正的首次」（沒有旗標）；doneFlags 可預先寫入旗標（模擬看過導覽的使用者）
async function open({ stations = false, force = false, tour = '', reduce = false, w = 390, h = 844, tourDone = false, aiDone = false, wait = true } = {}) {
  const ctx = await newCtx(env, { w, h, stations, reduce });
  await ctx.addInitScript(({ tourDone, aiDone }) => {
    window.__cls = 0;
    try { new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); } catch { /* */ }
    if (!localStorage.getItem('__flags')) { localStorage.setItem('__flags', '1'); if (tourDone) localStorage.setItem('lr.tourDone', '1'); if (aiDone) localStorage.setItem('lr.aiTipDone', '1'); }
  }, { tourDone, aiDone });
  await ctx.route('https://stream.invalid/**', r => r.fulfill({ status: 200, contentType: 'audio/wav', body: WAV }));
  const page = await ctx.newPage();
  page.on('pageerror', e => errs.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/stream\.invalid|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.goto(`${env.base}/${tour ? '?tour=' + tour : force ? '?tour=force' : ''}`);
  if (wait) await page.waitForSelector('.lrt-root', { timeout: 12000 });
  return { ctx, page };
}
const flags = page => page.evaluate(() => ({ done: localStorage.getItem('lr.tourDone'), ai: localStorage.getItem('lr.aiTipDone'), set: localStorage.getItem('lr.settingsTipDone') }));
// 設定導覽：逐頁按到最後的「知道了」（回傳頁數）
async function finishHint(page) { let n = 0; while (await page.locator('.lrt-sh').count()) { const tot = await page.locator('.lrt-sh').getAttribute('data-total'); n++; await page.click('.lrt-sh .lrt-ok'); await page.waitForTimeout(160); if (n > 12) break; if (n >= Number(tot)) break; } await page.waitForTimeout(200); return n; }
const stage = page => page.evaluate(() => LRTour.state().stage);
const settle = async page => { await seek(page, null); await page.waitForTimeout(120); };
async function waitStage(page, name) { await page.waitForSelector(`.lrt-root[data-variant=${name}]`, { timeout: 6000 }); await settle(page); }
const gone = async (page, ms = 700) => { await page.waitForTimeout(ms); return (await page.locator('.lrt-root').count()) === 0; };
async function openSettings(page) { await page.click('#btnSettings'); await page.waitForSelector('#dlgSettings[open]'); }
async function hintShown(page) { try { await page.waitForSelector('.lrt-sh', { timeout: 2500 }); await settle(page); return true; } catch { return false; } }
async function noHint(page, ms = 1600) { await page.waitForTimeout(ms); return (await page.locator('.lrt-sh').count()) === 0; }

try {
  // ---- 0) 沒有 ?tour 參數：完全不受影響 ----
  { const { ctx, page } = await open({ stations: true, tourDone: true, aiDone: true, wait: false }); await page.waitForTimeout(1800);
    R.ok(await page.locator('.lrt-root').count() === 0 && await page.locator('.lrt-sh').count() === 0, '已看過導覽與 AI 搜尋教學的使用者：載入時沒有任何導覽疊層'); await ctx.close(); }

  // ---- 1) 新使用者（清單空）：三頁；按完才算看完（一般與降低動態） ----
  for (const reduce of [false, true]) {
    const t = `[新使用者${reduce ? '·降低動態' : ''}]`;
    const { ctx, page } = await open({ reduce });
    let st = await page.evaluate(() => LRTour.state());
    R.ok(st.stage === 'a' && st.stages.join() === 'a,a2a,a2b', `${t} 首次自動出現，共 3 頁：${st.stages.join(' → ')}`);
    R.ok(await page.evaluate(() => document.activeElement.classList.contains('lrt-ok')) && await page.locator('.lrt-ok').textContent() === '下一步', `${t} 第 1 頁焦點在「下一步」`);
    R.ok((await flags(page)).done === null, `${t} 還沒看完前不寫旗標`);
    if (!reduce) await page.waitForSelector('.lrt-root[data-phase=done]', { timeout: 8000 });   // 一次真實時間走完第 1 頁
    await page.keyboard.press('Enter'); await waitStage(page, 'a2a');
    R.ok(/AI 搜尋/.test(await page.locator('.lrt-guide h3').textContent()) && await page.locator('.lrt-guide li').count() === 3 && /分類可以自己新增/.test(await page.locator('.lrt-guide').textContent()), `${t} 第 2 頁：AI 搜尋三步驟＋「分類可以自己新增」提醒`);
    const li = await page.locator('.lrt-guide li span').allTextContents();
    R.ok(li[0].includes('輸入主題') && li[1].includes('複製提示詞') && li[1].includes('其他對話 AI') && li[2].includes('完成匯入'), `${t} 三步驟文字：${li.join('｜')}`);
    R.ok(await page.locator('.lrt-ok').textContent() === '下一步' && (await flags(page)).done === null, `${t} 第 2 頁仍是「下一步」，旗標未寫`);
    await page.click('.lrt-ok'); await waitStage(page, 'a2b');
    R.ok(/手動新增/.test(await page.locator('.lrt-guide h3').textContent()) && /電台名稱與 https:\/\/ 串流網址/.test(await page.locator('.lrt-guide').textContent()), `${t} 第 3 頁：手動新增（輸入電台名稱與串流網址）`);
    R.ok(await page.locator('.lrt-ok').textContent() === '知道了', `${t} 最後一頁按鈕是「知道了」`);
    await page.click('.lrt-ok'); R.ok(await gone(page, 600), `${t}「知道了」→ 導覽關閉`);
    const f = await flags(page); R.ok(f.done !== null && f.ai !== null, `${t} 看完後寫入「導覽看過」與「AI 搜尋教學看過」旗標`);
    await page.reload(); R.ok(await gone(page, 2800), `${t} 重新整理不再自動出現`);
    await openSettings(page); R.ok(await hintShown(page) && Number(await page.locator('.lrt-sh').getAttribute('data-total')) >= 5, `${t} 第一次進設定 → 出現設定導覽（和主導覽各自獨立）`);
    await ctx.close();
  }

  // ---- 2) 老使用者（已有電台）：第 1 頁就結束；AI 搜尋教學等第一次進設定 ----
  for (const reduce of [false, true]) {
    const t = `[老使用者${reduce ? '·降低動態' : ''}]`;
    const { ctx, page } = await open({ stations: true, reduce });
    const st = await page.evaluate(() => LRTour.state());
    R.ok(st.stages.join() === 'a' && await page.locator('.lrt-ok').textContent() === '知道了', `${t} 只有 1 頁，按鈕是「知道了」`);
    await page.click('.lrt-ok'); R.ok(await gone(page, 600), `${t} 按「知道了」→ 關閉`);
    let f = await flags(page); R.ok(f.done !== null && f.ai === null, `${t} 寫入「導覽看過」，AI 搜尋教學尚未看過`);
    await page.reload(); R.ok(await gone(page, 2600), `${t} 重新整理不再自動出現導覽`);
    await openSettings(page);
    R.ok(await hintShown(page), `${t} 第一次進設定 → 出現設定導覽`);
    const tot = Number(await page.locator('.lrt-sh').getAttribute('data-total'));
    const titles = []; for (let i = 1; i <= tot; i++) { await page.waitForSelector(`.lrt-sh[data-page="${i}"]`); await settle(page); titles.push(await page.locator('.lrt-sh h3').textContent()); if (i === 5) { const txt = await page.locator('.lrt-sh').textContent(); R.ok(/AI 搜尋/.test(txt) && /輸入主題/.test(txt) && /複製提示詞/.test(txt) && /完成匯入/.test(txt) && /分類可以自己新增/.test(txt), `${t} 第 5 頁 AI 搜尋：三步驟＋類別提醒`); } if (i < tot) await page.click('.lrt-sh .lrt-ok'); }
    R.ok(titles.join('、') === '語言、顯示分類、電台管理、加入主畫面、AI 搜尋、重設、清單備份', `${t} 逐頁順序：${titles.join('、')}`);
    R.ok((await flags(page)).set === null, `${t} 還沒按到最後的「知道了」前不寫旗標`);
    await page.click('.lrt-sh .lrt-ok'); await page.waitForTimeout(300);
    R.ok(await page.locator('.lrt-sh').count() === 0 && (await flags(page)).set !== null, `${t} 最後一頁按「知道了」→ 導覽消失並寫入「設定導覽看過」旗標`);
    await page.click('#btnClose'); await openSettings(page); R.ok(await noHint(page), `${t} 再開設定不再出現`);
    await page.reload(); await openSettings(page); R.ok(await noHint(page), `${t} 重新整理後進設定也不再出現`);
    await ctx.close();
  }

  // ---- 3) 提示沒按「知道了」就離開設定 → 下次還會提示 ----
  { const { ctx, page } = await open({ stations: true, tourDone: true, wait: false }); await page.waitForTimeout(1200);
    await openSettings(page); await hintShown(page); await page.click('.lrt-sh .lrt-ok'); await page.waitForSelector('.lrt-sh[data-page="2"]');
    await page.click('#btnClose'); await page.waitForTimeout(300);
    R.ok(await page.locator('.lrt-sh').count() === 0 && (await flags(page)).set === null, '[設定導覽] 看到一半按設定的「關閉」離開：導覽移除，旗標沒寫');
    await openSettings(page); R.ok(await hintShown(page) && await page.locator('.lrt-sh').getAttribute('data-page') === '1', '[設定導覽] 再次進設定：從第 1 頁重看（因為沒按到最後的「知道了」）');
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    R.ok(await page.locator('.lrt-sh').count() === 0, '[設定導覽] 按 Esc 關設定也會移除導覽');
    await ctx.close(); }

  // ---- 4) 跳過：Esc／點別處 ----
  for (const [how, act, at] of [['第 1 頁按 Esc', p => p.keyboard.press('Escape'), 1], ['第 2 頁點畫面別處', p => p.mouse.click(200, 700), 2]]) {
    const { ctx, page } = await open();
    if (at === 2) { await page.click('.lrt-ok'); await waitStage(page, 'a2a'); }
    await act(page); R.ok(await gone(page), `[跳過] ${how} → 導覽關閉`);
    const f = await flags(page); R.ok(f.done !== null && f.ai === null, `[跳過] ${how}：寫「導覽看過」，AI 搜尋教學還沒看過`);
    await page.reload(); R.ok(await gone(page, 2600), `[跳過] ${how} 後重新整理不再自動出現導覽`);
    await openSettings(page); R.ok(await hintShown(page), `[跳過] ${how} 後第一次進設定 → 出現設定導覽`);
    await ctx.close();
  }

  // ---- 5) 展示用 force：整段走完也不寫旗標 ----
  { const { ctx, page } = await open({ force: true }); await page.click('.lrt-ok'); await waitStage(page, 'a2a'); await page.click('.lrt-ok'); await waitStage(page, 'a2b'); await page.click('.lrt-ok'); await gone(page, 500);
    const f = await flags(page); R.ok(f.done === null && f.ai === null, '[force] 整段走完也不寫任何旗標（展示頁可重播）'); await ctx.close(); }

  // ---- 6) 「？」內的重新導覽：已看過、已有電台的老使用者也能完整再看一次（含 AI 搜尋與手動新增） ----
  for (const reduce of [false, true]) {
    const t = `[重新導覽${reduce ? '·降低動態' : ''}]`;
    const { ctx, page } = await open({ stations: true, tourDone: true, aiDone: true, reduce, wait: false }); await page.waitForTimeout(1200);
    R.ok(await page.locator('.lrt-root').count() === 0, `${t} 已看過：不會自動出現`);
    await openSettings(page); await page.click('#btnIntro'); await page.waitForSelector('#dlgIntro[open]');
    R.ok(await page.locator('#btnTourRestart').isVisible(), `${t}「？」對話框內有「重新導覽」`);
    await page.evaluate(() => localStorage.setItem('lr.settingsTipDone', '1'));   // 假設設定導覽已看過
    await page.click('#btnTourRestart'); await page.waitForSelector('.lrt-root', { timeout: 5000 }); await settle(page);
    R.ok((await flags(page)).set === null, `${t}「重新導覽」也讓設定導覽重置：下次進設定會再看一次`);
    R.ok(await page.evaluate(() => !document.getElementById('dlgIntro').open && !document.getElementById('dlgSettings').open), `${t} 按下後兩個視窗都關閉、導覽出現`);
    R.ok((await page.evaluate(() => LRTour.state().stages)).join() === 'a,a2a,a2b', `${t} 即使已有電台，重新導覽也是完整 3 頁`);
    await page.click('.lrt-ok'); await waitStage(page, 'a2a');
    R.ok(await page.locator('.lrt-note').getAttribute('data-mode') === 'plain' && /位置：設定 → AI 搜尋/.test(await page.locator('.lrt-guide').textContent()), `${t} 沒有空白狀態按鈕可指時，第 2 頁是純文字卡並註明「設定 → AI 搜尋」`);
    await page.click('.lrt-ok'); await waitStage(page, 'a2b');
    R.ok(/位置：「手動新增」或「＋ 新增電台」/.test(await page.locator('.lrt-guide').textContent()), `${t} 第 3 頁註明兩種新增入口`);
    await page.click('.lrt-ok'); R.ok(await gone(page, 500), `${t} 走完後關閉`);
    const f = await flags(page); R.ok(f.done !== null && f.ai !== null, `${t} 旗標維持原狀（看過）`);
    await ctx.close();
  }

  // ---- 7) 不造成版面偏移（三頁各一次）、layout-shift 為 0 ----
  {
    const sel = ['.brand', '#btnSleep', '#btnTheme', '#btnLayout', '#btnSettings', '#emptyState', '#btnEmptyAi', '#btnEmptyImport', '#btnEmptyAdd', '#btnEmptyPaste', '#bar', '#btnPlay'];
    const snap = page => page.evaluate(s => ({ r: s.map(q => { const e = document.querySelector(q), b = e && e.getBoundingClientRect(); return b ? [q, b.x, b.y, b.width, b.height].map(x => typeof x === 'number' ? Math.round(x * 10) / 10 : x).join(',') : q + ':none'; }), sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, sy: scrollY }), sel);
    const base = await newCtx(env, { w: 390, h: 844 }); const bp = await base.newPage(); await bp.goto(env.base + '/'); await bp.waitForTimeout(1200); const s0 = JSON.stringify(await snap(bp)); await base.close();
    const { ctx, page } = await open({ force: true }); const cls0 = await page.evaluate(() => window.__cls);
    for (const [name, n] of [['第 1 頁', 'a'], ['第 2 頁', 'a2a'], ['第 3 頁', 'a2b']]) {
      if (n !== 'a') await waitStage(page, n); else await settle(page);
      R.ok(JSON.stringify(await snap(page)) === s0, `[版面] ${name}顯示期間，12 個關鍵元素位置與捲動尺寸和「沒有導覽」完全相同`);
      if (n !== 'a2b') await page.click('.lrt-ok');
    }
    await page.click('.lrt-ok'); await gone(page, 500);
    R.ok(JSON.stringify(await snap(page)) === s0, '[版面] 關閉後位置同樣沒有變');
    R.ok((await page.evaluate(() => window.__cls)) - cls0 === 0, '[版面] 三頁與關閉期間 layout-shift 增量為 0');
    await ctx.close();
    // 設定視窗內的提示：開關前後視窗內 12 個控制項位置不變
    const h = await open({ stations: true, tourDone: true, wait: false }); await h.page.waitForTimeout(1000);
    await openSettings(h.page); await h.page.waitForTimeout(600);
    const dsnap = () => h.page.evaluate(() => ['#palettes', '#setGrid', '#btnGroupPick', '#btnManage', '#btnInstall', '#btnAiImport', '#toolPair', '#btnClose'].map(q => { const b = document.querySelector(q).getBoundingClientRect(); return [q, b.x, b.y, b.width, b.height].map(x => typeof x === 'number' ? Math.round(x * 10) / 10 : x).join(','); }).join('|'));
    const before = await dsnap(); await hintShown(h.page); const during = await dsnap(); await finishHint(h.page); const after = await dsnap();
    R.ok(before === during && before === after, '[版面] 設定視窗：設定導覽出現與消失前後，8 個控制項位置完全相同（導覽是疊在上面，不推擠版面）');
    await h.ctx.close();
  }

  // ---- 8) 不改動設定（定時／佈景／配色／排列／電台）----
  {
    const { ctx, page } = await open({ stations: true, tour: 'replay' });
    const snap = () => page.evaluate(() => ({ ls: Object.fromEntries(Object.keys(localStorage).filter(k => !['lr.tourDone', 'lr.aiTipDone', 'lr.settingsTipDone', 'lr.diagLog', '__flags'].includes(k)).sort().map(k => [k, localStorage.getItem(k)])), theme: document.documentElement.dataset.theme || '', pal: document.documentElement.dataset.palette || '', armed: document.getElementById('btnSleep').classList.contains('armed'), layoutLabel: document.getElementById('btnLayout').getAttribute('aria-label') }));
    const a = await snap();
    await page.click('.lrt-ok'); await waitStage(page, 'a2a'); await page.click('.lrt-ok'); await waitStage(page, 'a2b'); await page.click('.lrt-ok'); await gone(page, 500);
    await page.evaluate(() => { localStorage.setItem('lr.tourDone', '1'); localStorage.removeItem('lr.aiTipDone'); localStorage.removeItem('lr.settingsTipDone'); }); await openSettings(page); await hintShown(page); await finishHint(page);
    const b = await snap();
    const dk = [...new Set([...Object.keys(a.ls), ...Object.keys(b.ls)])].filter(k => a.ls[k] !== b.ls[k]);
    R.ok(JSON.stringify(a) === JSON.stringify(b) && b.armed === false, `[設定不變] 走完三頁並走完設定導覽 7 頁後：所有 localStorage（定時、佈景、配色、排列、電台…）與按鈕狀態完全相同，定時沒被啟動${dk.length ? '；差異：' + dk.map(k => k + ' ' + String(a.ls[k]).slice(0, 50) + ' → ' + String(b.ls[k]).slice(0, 80)).join(' | ') : ''}`);
    await ctx.close();
  }

  // ---- 9) 不中斷播放（導覽三頁＋設定提示期間）----
  {
    const { ctx, page } = await open({ stations: true, tourDone: true, wait: false }); await page.waitForTimeout(1200);
    await page.evaluate(() => { window.__pauses = 0; document.getElementById('audio').addEventListener('pause', () => window.__pauses++); });
    await page.click('#tabs .tab[data-key="自訂"]'); await page.click('#tabList li >> nth=0');
    await page.waitForFunction(() => { const a = document.getElementById('audio'); return !a.paused && a.currentTime > .3; }, null, { timeout: 8000 });
    const t0 = await page.evaluate(() => document.getElementById('audio').currentTime);
    await page.evaluate(() => LRTour.start({ force: true, replay: true })); await settle(page);
    for (const n of ['a2a', 'a2b']) { await page.click('.lrt-ok'); await waitStage(page, n); }
    await page.waitForTimeout(600);
    const mid = await page.evaluate(() => { const a = document.getElementById('audio'); return { paused: a.paused, ct: a.currentTime, pauses: window.__pauses, playing: document.body.classList.contains('playing') }; });
    R.ok(!mid.paused && mid.ct > t0 && mid.pauses === 0 && mid.playing, `[播放] 導覽三頁期間持續播放（currentTime ${mid.ct.toFixed(2)} > ${t0.toFixed(2)}、pause 事件 ${mid.pauses} 次）`);
    await page.click('.lrt-ok'); await gone(page, 400);
    await openSettings(page); await hintShown(page); await page.waitForTimeout(500);
    const mid2 = await page.evaluate(() => { const a = document.getElementById('audio'); return { paused: a.paused, ct: a.currentTime, pauses: window.__pauses }; });
    R.ok(!mid2.paused && mid2.ct > mid.ct && mid2.pauses === 0, `[播放] 設定提示出現期間仍持續播放（pause 事件 ${mid2.pauses} 次）`);
    await ctx.close();
  }

  // ---- 10) 觸控穿透 ----
  {
    const center = (page, sel) => page.evaluate(s => { const b = document.querySelector(s).getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }, sel);
    let { ctx, page } = await open({ force: true });
    await page.touchscreen.tap(...await center(page, '#btnSettings')); await page.waitForSelector('#dlgSettings[open]', { timeout: 3000 });
    R.ok(await gone(page, 500), '[觸控] 第 1 頁：點「設定」→ 設定視窗直接打開，導覽同時關閉'); await ctx.close();
    ({ ctx, page } = await open({ force: true })); await page.click('.lrt-ok'); await waitStage(page, 'a2a');
    await page.touchscreen.tap(...await center(page, '#btnEmptyAi')); await page.waitForSelector('#dlgAI[open]', { timeout: 3000 });
    R.ok(await gone(page, 500), '[觸控] 第 2 頁：點被圈起來的「AI 搜尋」→ AI 視窗直接打開，導覽同時關閉'); await ctx.close();
    ({ ctx, page } = await open({ force: true })); await page.click('.lrt-ok'); await waitStage(page, 'a2a'); await page.click('.lrt-ok'); await waitStage(page, 'a2b');
    await page.touchscreen.tap(...await center(page, '#btnEmptyAdd')); await page.waitForSelector('dialog[open]', { timeout: 3000 });
    R.ok(await gone(page, 500), '[觸控] 第 3 頁：點被圈起來的「手動新增」→ 新增視窗直接打開，導覽同時關閉'); await ctx.close();
    ({ ctx, page } = await open({ stations: true, tourDone: true, wait: false })); await page.waitForTimeout(1200); await openSettings(page); await hintShown(page);
    await page.touchscreen.tap(...await center(page, '#btnAiImport')); await page.waitForSelector('#dlgAI[open]', { timeout: 3000 });
    R.ok(true, '[觸控] 設定提示顯示時，點被圈起來的「AI 搜尋」→ AI 視窗直接打開（提示不攔截）'); await ctx.close();
  }

  // ---- 11) 旋轉時不被關掉、不重複、停在原頁 ----
  { const { ctx, page } = await open(); await page.click('.lrt-ok'); await waitStage(page, 'a2a');
    await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(500); await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(500);
    R.ok(await page.locator('.lrt-root').count() === 1 && await stage(page) === 'a2a' && (await flags(page)).done === null, '[旋轉] 在第 2 頁直橫向來回切換：導覽仍是第 2 頁、只有 1 份、沒有被當成看過'); await ctx.close(); }

  // ---- 12) 無障礙語意 ----
  { const { ctx, page } = await open({ force: true }); await page.click('.lrt-ok'); await waitStage(page, 'a2a');
    const a = await page.evaluate(() => { const r = document.querySelector('.lrt-root'); return { role: r.getAttribute('role'), label: r.getAttribute('aria-label'), svgHidden: [...r.querySelectorAll('svg')].every(s => s.getAttribute('aria-hidden') === 'true'), h: document.querySelector('.lrt-ok').getBoundingClientRect().height, h3: !!r.querySelector('h3'), ol: r.querySelector('ol') && r.querySelector('ol').children.length }; });
    R.ok(a.role === 'region' && /導覽/.test(a.label) && a.svgHidden && a.h3 && a.ol === 3, `[a11y] region「${a.label}」、裝飾線 aria-hidden、標題＋有序 3 步`); R.ok(a.h >= 44, `[a11y] 按鈕高 ${a.h}px ≥ 44px`);
    await page.keyboard.press('Escape'); await ctx.close(); }

  R.ok(errs.length === 0, `全程沒有 JavaScript 錯誤或 console error${errs.length ? '：' + errs.slice(0, 3).join(' | ') : ''}`);
} finally { await env.close(); }
process.exit(R.done() ? 1 : 0);
