// 第二段（AI 搜尋三步驟、手動新增）與設定內提示的驗收：node tools/tests/visual-annotation/stages.test.mjs
// 6 尺寸 × 兩種狀態（新使用者空白狀態＝箭頭模式；重新導覽且已有電台＝純文字模式）＋深色與配色；設定內提示 × 6 尺寸，另加手機寬 320～430 × 高 568～932 矩陣（逐頁不蓋住目標；語言頁不蓋住語言圖示、「AI 搜尋」中心點可點，蓋到的格子列為資訊）。
// 量測：不超出畫面、不重疊、不遮擋四顆按鈕／播放列／空白狀態四顆按鈕、箭尖落在目標按鈕旁、文字對比、觸控目標、觸控穿透。需要 LR_PW_DIR。
import path from 'node:path';
import { createRequire } from 'node:module';
import { startEnv, newCtx, seek, SIZES, makeReporter, LANG, repo } from './lib.mjs';

const R = makeReporter('stages');
const EN = LANG === 'en' && createRequire(import.meta.url)(path.join(repo, 'web', 'i18n.js')).STR.en;
const NEXT = EN ? EN['common.next'] : '下一步', GOT = EN ? EN['common.gotIt'] : '知道了';
const env = await startEnv();
const overlap = (a, b, pad = 0) => a.l < b.r + pad && b.l < a.r + pad && a.t < b.b + pad && b.t < a.b + pad;

const MEASURE = () => {
  const bx = e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
  const root = document.querySelector('.lrt-root');
  const note = root.querySelector('.lrt-note'), foot = root.querySelector('.lrt-foot'), ok = root.querySelector('.lrt-ok');
  const ids = ['btnSleep', 'btnTheme', 'btnLayout', 'btnSettings'], emp = ['btnEmptyAi', 'btnEmptyImport', 'btnEmptyAdd', 'btnEmptyPaste'];
  const vis = id => { const e = document.getElementById(id); return e && !e.closest('[hidden]') && e.getBoundingClientRect().width > 0 ? bx(e) : null; };
  const lines = [...root.querySelectorAll(':scope > svg path')].map(p => { const L = p.getTotalLength(), m = p.getScreenCTM(), pts = []; for (let i = 0; i <= 30; i++) { const q = p.getPointAtLength(L * i / 30); pts.push({ x: q.x * m.a + q.y * m.c + m.e, y: q.x * m.b + q.y * m.d + m.f }); } return { cls: p.getAttribute('class'), pts }; });
  const Lum = c => { const [r, g, b] = c.match(/[\d.]+/g).map(Number).slice(0, 3).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
  const bg = getComputedStyle(note).backgroundColor;
  const contrast = Math.min(...[...note.querySelectorAll('h3,li span,.body,.tip,.where')].map(e => { const a = Lum(getComputedStyle(e).color), b = Lum(bg); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); }));
  return {
    lang: document.documentElement.lang, stage: root.dataset.variant, mode: note.dataset.mode, W: document.documentElement.clientWidth, H: innerHeight,
    note: bx(note), foot: bx(foot), ok: bx(ok), okText: ok.textContent, footText: foot.textContent.replace(ok.textContent, '').trim(),
    btns: ids.map(vis), bar: bx(document.getElementById('bar')), emp: emp.map(vis), target: vis(note.dataset.stage === 'a2a' ? 'btnEmptyAi' : 'btnEmptyAdd'),
    rings: note.querySelectorAll('.lrt-cardsvg path.lrt-ring').length, under: note.querySelectorAll('.lrt-cardsvg path.lrt-line').length, lines,
    texts: [...root.querySelectorAll('h3,li span,.body,.tip,.where,.lrt-hint,.lrt-ok')].map(e => ({ t: e.textContent.slice(0, 10), fs: parseFloat(getComputedStyle(e).fontSize) })),
    hits: ids.map(id => { const b = vis(id); const e = document.elementFromPoint((b.l + b.r) / 2, (b.t + b.b) / 2); return e && e.closest('#' + id) ? 'button' : (e && e.className) || 'x'; }),
    pe: getComputedStyle(root).pointerEvents, contrast,
  };
};

function check(tag, m, expectEmpty) {
  const W = m.W, H = m.H, labels = [m.note, m.foot];
  R.ok(labels.every(b => b.l >= 7.5 && b.t >= 7.5 && b.r <= W - 7.5 && b.b <= H - 7.5), `${tag} 卡片與按鈕列距畫面邊緣 ≥ 8px（卡片 ${Math.round(m.note.l)},${Math.round(m.note.t)}–${Math.round(m.note.r)},${Math.round(m.note.b)}）`);
  R.ok(!overlap(m.note, m.foot, 2), `${tag} 卡片與按鈕列不重疊`);
  const hitB = m.btns.filter(b => b && labels.some(l => overlap(l, b))).length, hitBar = labels.some(l => overlap(l, m.bar));
  R.ok(hitB === 0 && !hitBar, `${tag} 不遮擋右上四顆按鈕與播放列`);
  const empHit = m.emp.filter(b => b && overlap(m.note, b, 0)).length;
  R.ok(empHit === 0, `${tag} 模式=${m.mode}；卡片沒有蓋住空白狀態的四顆按鈕（${empHit}）`);
  if (expectEmpty) R.ok(m.mode === 'arrow' || W >= 700, `${tag} 空白狀態下預期是箭頭模式（寬度 ≥ 700 的平板／桌面／橫向，空白狀態版面不同，允許純文字卡片放在空白狀態下方）：實際 ${m.mode}`);
  else R.ok(m.mode === 'plain', `${tag} 沒有目標按鈕時是純文字模式：${m.mode}`);
  R.ok(m.lines.every(l => l.pts.every(p => p.x >= -1 && p.y >= -1 && p.x <= W + 1 && p.y <= H + 1)), `${tag} 所有線條在畫面內`);
  if (m.mode === 'arrow' && m.target) {
    const arrows = m.lines.filter(l => l.cls === 'lrt-line' && Math.abs(l.pts[0].y - l.pts[30].y) > 12);
    const tip = arrows.length ? arrows[0].pts[30] : null, t = m.target;
    const d = tip ? Math.max(0, t.l - tip.x, tip.x - t.r, t.t - tip.y, tip.y - t.b) : 999;
    R.ok(d <= 40, `${tag} 箭尖落在目標按鈕 40px 內（${Math.round(d)}px）`);
  }
  R.ok(m.texts.every(t => t.fs >= 13), `${tag} 文字 ≥ 13px（最小 ${Math.min(...m.texts.map(t => t.fs))}）`);
  R.ok(m.contrast >= 4.5, `${tag} 卡片文字對比 ≥ 4.5:1（${m.contrast.toFixed(2)}）`);
  R.ok(m.ok.h >= 44, `${tag} 按鈕高 ${m.ok.h}px ≥ 44px`);
  R.ok(m.hits.every(h => h === 'button') && m.pe === 'none', `${tag} 右上四顆按鈕不被攔截、疊層 pointer-events:none`);
}

const innerHeightOf = m => m.H;
async function loadStage(page, st, replay) {
  await page.goto(env.base + `/?tour=${replay ? 'replay,' : 'force,'}${st}`);
  await page.waitForSelector('.lrt-root'); await seek(page, null); await page.waitForTimeout(150);
  return page.evaluate(MEASURE);
}

try {
  // ---- 第二段兩頁：6 尺寸 × 兩種狀態 ----
  for (const sz of Object.keys(SIZES)) {
    const [w, h] = SIZES[sz];
    for (const st of [2, 3]) for (const [state, stations, replay] of [['新使用者', false, false], ['重新導覽（已有電台）', true, true]]) {
      const ctx = await newCtx(env, { w, h, stations }); const page = await ctx.newPage();
      const m = await loadStage(page, st, replay);
      const tag = `[第${st}頁 ${state} ${sz}]`;
      check(tag, m, !stations);
      if (st === 2) R.ok(m.rings === 3 && m.under === 1, `${tag} 手繪數字圈 3 個＋標題底線 1 條（${m.rings}／${m.under}）`);
      if (EN) R.ok(m.lang === 'en', `${tag} 英文介面已生效（html lang=${m.lang}）`);
      R.ok(m.okText === (st === 3 ? GOT : NEXT), `${tag} 按鈕文字「${m.okText}」、提示「${m.footText}」`);
      await ctx.close();
    }
  }
  // ---- 深色與配色 ----
  for (const [theme, pal] of [['dark', 'a'], ['dark', 'd'], ['light', 'b'], ['light', 'c']]) for (const st of [2, 3]) {
    const ctx = await newCtx(env, { w: 390, h: 844, theme, palette: pal }); const page = await ctx.newPage();
    check(`[第${st}頁 ${theme}/${pal}]`, await loadStage(page, st, false), true); await ctx.close();
  }
  // ---- 設定導覽（7 頁：語言圖示＋6 格；「加入主畫面」不顯示時 6 頁）：6 尺寸 × 每頁 ----
  for (const sz of Object.keys(SIZES)) {
    const [w, h] = SIZES[sz];
    const ctx = await newCtx(env, { w, h, stations: true }); const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
    await page.goto(env.base + '/'); await page.evaluate(() => { localStorage.setItem('lr.tourDone', '1'); localStorage.removeItem('lr.settingsTipDone'); });
    await page.goto(env.base + '/?tour=hint'); await page.waitForSelector('.lrt-sh', { timeout: 8000 });
    const total = Number(await page.locator('.lrt-sh').getAttribute('data-total'));
    R.ok(total >= 6 && total <= 7, `[設定導覽 ${sz}] 共 ${total} 頁（${total === 7 ? '含「加入主畫面」' : '「加入主畫面」未顯示'}）`);
    for (let i = 1; i <= total; i++) {
      const tag = `[設定導覽 ${sz} 第${i}頁]`;
      await page.waitForSelector(`.lrt-sh[data-page="${i}"]`); await seek(page, null); await page.waitForTimeout(180);
      const m = await page.evaluate(() => {
        const bx = e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
        const dlg = document.getElementById('dlgSettings'), sh = document.querySelector('.lrt-sh'), card = sh.querySelector('.lrt-note'), ok = sh.querySelector('.lrt-ok'), tile = document.getElementById(sh.dataset.target);
        const c = bx(card), d = bx(dlg), t = bx(tile), o = bx(ok);
        const hit = e => { const x = document.elementFromPoint((e.l + e.r) / 2, (e.t + e.b) / 2); return x; };
        const tileHit = hit(t), okHit = hit(o), closeB = bx(document.getElementById('btnClose')), closeHit = hit(closeB);
        const lines = [...sh.querySelectorAll(':scope > svg path')].map(p => { const L = p.getTotalLength(), m = p.getScreenCTM(); const q = p.getPointAtLength(L); return { x: q.x * m.a + q.y * m.c + m.e, y: q.x * m.b + q.y * m.d + m.f, cls: p.getAttribute('class') }; });
        return { c, d, t, o, closeB, H: innerHeight, mode: card.dataset.mode, target: sh.dataset.target, tileHit: tileHit && tileHit.closest('#' + sh.dataset.target) ? 'tile' : (tileHit && tileHit.className) || 'x', okHit: okHit && okHit.className, closeHit: closeHit && closeHit.id, pe: getComputedStyle(sh).pointerEvents,
          fs: Math.min(...[...sh.querySelectorAll('h3,li span,.body,.tip,.cnt,.lrt-ok')].map(e => parseFloat(getComputedStyle(e).fontSize))), lines, btn: ok.textContent, cnt: sh.querySelector('.cnt').textContent };
      });
      R.ok(m.c.l >= m.d.l && m.c.r <= m.d.r + 1 && m.c.t >= m.d.t - 1 && m.c.b <= m.d.b + 1, `${tag} 說明卡在設定視窗內（卡 ${Math.round(m.c.l)},${Math.round(m.c.t)}–${Math.round(m.c.r)},${Math.round(m.c.b)}；視窗 ${Math.round(m.d.l)},${Math.round(m.d.t)}–${Math.round(m.d.r)},${Math.round(m.d.b)}）`);
      R.ok(!overlap(m.c, m.t), `${tag} 說明卡沒有蓋住被圈的「${m.target}」本身（模式 ${m.mode}）`);
      R.ok(m.mode === 'above' || m.mode === 'below', `${tag} 有箭頭（模式 ${m.mode}）`);
      const closeVisible = m.closeB.t >= 0 && m.closeB.b <= m.H;
      R.ok(m.tileHit === 'tile' && (!closeVisible || m.closeHit === 'btnClose') && m.pe === 'none' && /lrt-ok/.test(m.okHit || ''), `${tag} 被圈的格子與「關閉」可點、疊層不攔截，只有「${m.btn}」可點（${m.tileHit}／${m.closeHit}／${m.okHit}）`);
      R.ok(m.o.h >= 44, `${tag} 按鈕高 ${m.o.h}px ≥ 44`); R.ok(m.fs >= 13, `${tag} 文字 ≥ 13px（${m.fs}）`);
      R.ok(m.cnt === `${i} / ${total}` && m.btn === (i === total ? GOT : NEXT), `${tag} 頁碼「${m.cnt}」、按鈕「${m.btn}」`);
      const end = m.lines.filter(l => l.cls === 'lrt-line').pop();
      R.ok(!end || (end.x >= m.d.l - 2 && end.x <= m.d.r + 2 && end.y >= m.d.t - 2 && end.y <= m.d.b + 2), `${tag} 箭頭在設定視窗內`);
      if (i < total) await page.click('.lrt-sh .lrt-ok');
    }
    R.ok(errs.length === 0, `[設定導覽 ${sz}] 沒有 JS 錯誤`);
    await ctx.close();
  }
  // ---- 設定導覽：手機寬 × 高矩陣，逐頁說明卡不蓋住被圈目標；語言頁（最上排語言圖示，卡片只能放下方）不蓋住圖示、「AI 搜尋」中心點是它本身；蓋到哪些格子列為資訊 ----
  {
    const ctx = await newCtx(env, { w: 320, h: 568, stations: true, scale: 1 }); const page = await ctx.newPage(); const errs = [], langCov = []; page.on('pageerror', e => errs.push(String(e)));
    for (const w of [320, 360, 375, 390, 414, 430]) for (const h of [568, 667, 844, 932]) {
      const sz = `${w}x${h}`;
      await page.setViewportSize({ width: w, height: h });
      await page.goto(env.base + '/'); await page.evaluate(() => { localStorage.setItem('lr.tourDone', '1'); localStorage.removeItem('lr.settingsTipDone'); });
      await page.goto(env.base + '/?tour=hint'); await page.waitForSelector('.lrt-sh', { timeout: 8000 });
      const total = Number(await page.locator('.lrt-sh').getAttribute('data-total'));
      const bad = [];
      for (let i = 1; i <= total; i++) {
        await page.waitForSelector(`.lrt-sh[data-page="${i}"]`); await seek(page, null); await page.waitForTimeout(60);
        const m = await page.evaluate(() => {
          const bx = e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
          const sh = document.querySelector('.lrt-sh'), card = bx(sh.querySelector('.lrt-note')), id = sh.dataset.target;
          const tiles = ['btnLang', ...[...document.querySelectorAll('#setGrid .tile, #toolPair .tile')].filter(e => !e.closest('[hidden]') && e.offsetWidth > 0).map(e => e.id)];
          return { id, mode: sh.querySelector('.lrt-note').dataset.mode, card, target: bx(document.getElementById(id)), tiles: tiles.map(t => { const e = document.getElementById(t), r = bx(e), x = document.elementFromPoint((r.l + r.r) / 2, (r.t + r.b) / 2); return { t, r, hit: !!x && e.contains(x), at: x ? (x.id || x.className) : '' }; }) };
        });
        if (overlap(m.card, m.target) || m.mode === 'none') bad.push(`第${i}頁 ${m.id} 被蓋住或沒有箭頭（${m.mode}）`);
        if (m.id === 'btnLang') {
          const cov = m.tiles.filter(x => overlap(m.card, x.r)).map(x => x.t), ai = m.tiles.find(x => x.t === 'btnAiImport');
          R.ok(!cov.includes('btnLang') && m.mode === 'below' && ai && ai.hit, `[設定導覽 ${sz} 語言頁] 說明卡在下方（${m.mode}）、不蓋住語言圖示；「AI 搜尋」中心點是它本身（${ai ? ai.at : '無'}）`);
          langCov.push(`${sz}：${cov.length ? cov.join(',') : '無'}`);
        }
        if (i < total) await page.click('.lrt-sh .lrt-ok');
      }
      R.ok(!bad.length, `[設定導覽 ${sz}] ${total} 頁說明卡都不蓋住被圈目標、都有箭頭${bad.length ? '：' + bad.join('；') : ''}`);
    }
    R.info(`[設定導覽 寬高矩陣 ${LANG}] 語言頁說明卡蓋到的格子：${langCov.join('；')}`);
    R.ok(errs.length === 0, '[設定導覽 寬高矩陣] 沒有 JS 錯誤');
    await ctx.close();
  }
  R.info('設定提示在視窗需捲動的小螢幕（橫向）會隨內容一起捲動；實際手感需實機。');
} finally { await env.close(); }
process.exit(R.done() ? 1 : 0);
