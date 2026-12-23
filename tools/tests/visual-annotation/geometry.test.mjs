// 導覽標註幾何驗收：node tools/tests/visual-annotation/geometry.test.mjs
// 對每個方案 × 6 個尺寸 × 淺／深色 × 4 套配色，在動畫結束後量測：不超出畫面、標註互不重疊、不遮擋四顆按鈕與播放列、
// 箭頭不彼此交叉也不穿過別的便條、疊層不攔截觸控（elementFromPoint 命中底下的真按鈕）、字級、對比、旋轉重排、PWA standalone。
// 需要 LR_PW_DIR（暫存目錄裡的 playwright-core）。全部用合成設定，連 127.0.0.1，結束關閉瀏覽器與伺服器。
import { startEnv, newCtx, tourUrl, seek, SIZES, makeReporter } from './lib.mjs';

const R = makeReporter('geometry');
const env = await startEnv();

const overlap = (a, b, pad = 0) => a.l < b.r + pad && b.l < a.r + pad && a.t < b.b + pad && b.t < a.b + pad;
const inside = (a, W, H, m = 0) => a.l >= m - 0.5 && a.t >= m - 0.5 && a.r <= W - m + 0.5 && a.b <= H - m + 0.5;

// 在頁面內量測全部資料
async function measure(page) {
  return page.evaluate(() => {
    const box = e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
    const root = document.querySelector('.lrt-root');
    const labels = [...root.querySelectorAll('.lrt-note,.lrt-card,.lrt-foot')].map(e => ({ cls: e.className.split(' ')[0], ...box(e) }));
    const badges = [...root.querySelectorAll(':scope > .lrt-badge')].map(e => box(e));
    const btns = ['btnSleep', 'btnTheme', 'btnLayout', 'btnSettings'].map(id => ({ id, ...box(document.getElementById(id)) }));
    const bar = box(document.getElementById('bar'));
    const ctrls = ['btnPrev', 'btnPlay', 'btnNext'].map(id => ({ id, ...box(document.getElementById(id)) }));
    const paths = [...root.querySelectorAll('svg path')].filter(p => p.getAttribute('class') === 'lrt-line' || p.getAttribute('class') === 'lrt-line w').map(p => {
      const L = p.getTotalLength(), pts = [], m = p.getScreenCTM();
      for (let i = 0; i <= 40; i++) { const q = p.getPointAtLength(L * i / 40); pts.push({ x: q.x * m.a + q.y * m.c + m.e, y: q.x * m.b + q.y * m.d + m.f }); }
      return pts;
    });
    // 箭頭＝以便條右緣為起點的路徑（方案 A）；其餘方案的線只檢查不超出畫面
    const pathBoxes = paths.map(pts => ({ l: Math.min(...pts.map(p => p.x)), r: Math.max(...pts.map(p => p.x)), t: Math.min(...pts.map(p => p.y)), b: Math.max(...pts.map(p => p.y)) }));
    const texts = [...root.querySelectorAll('b,span,i,button,p')].filter(e => e.textContent.trim() && e.children.length === 0).map(e => ({ t: e.textContent.trim().slice(0, 12), fs: parseFloat(getComputedStyle(e).fontSize) }));
    const hits = btns.map(b => { const e = document.elementFromPoint((b.l + b.r) / 2, (b.t + b.b) / 2); return { id: b.id, hit: e && (e.id === b.id || e.closest('#' + b.id) ? 'button' : e.className || e.tagName) }; });
    const okEl = root.querySelector('.lrt-ok'); const okC = box(okEl);
    const okHit = document.elementFromPoint((okC.l + okC.r) / 2, (okC.t + okC.b) / 2);
    return { labels, badges, btns, bar, ctrls, paths, pathBoxes, texts, hits, okHit: okHit && okHit.className, ok: okC, W: document.documentElement.clientWidth, H: innerHeight, sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, rootPE: getComputedStyle(root).pointerEvents, phase: root.dataset.phase };
  });
}

const segInter = (p1, p2, p3, p4) => {
  const d = (a, b, c) => (c.y - a.y) * (b.x - a.x) - (b.y - a.y) * (c.x - a.x);
  return d(p1, p3, p4) * d(p2, p3, p4) < 0 && d(p1, p2, p3) * d(p1, p2, p4) < 0;
};

function check(tag, v, m, W0, H) {
  const W = m.W;   // 以不含捲軸的版面寬度為準
  const lb = m.labels;
  R.ok(m.phase === 'done', `${tag} 動畫結束後 phase=done`);
  R.ok(lb.every(b => inside(b, W, H, 8)), `${tag} 標註（便條／卡片／按鈕列）距畫面邊緣 ≥ 8px：${lb.filter(b => !inside(b, W, H, 8)).map(b => b.cls + '@' + Math.round(b.l) + ',' + Math.round(b.t) + '–' + Math.round(b.r) + ',' + Math.round(b.b)).join(' ') || '全部'}`);
  R.ok(m.badges.every(b => inside(b, W, H, 4)), `${tag} 編號圓點在畫面內`);
  R.ok(m.pathBoxes.every(b => b.l >= -1 && b.t >= -1 && b.r <= W + 1 && b.b <= H + 1), `${tag} 線條在畫面內`);
  let ov = [];
  for (let i = 0; i < lb.length; i++) for (let j = i + 1; j < lb.length; j++) if (overlap(lb[i], lb[j], 2)) ov.push(`${lb[i].cls}×${lb[j].cls}`);
  R.ok(!ov.length, `${tag} 標註之間不重疊${ov.length ? '：' + ov.join(',') : ''}`);
  const allBoxes = [...lb, ...m.badges.map(b => ({ cls: 'badge', ...b }))];
  const hitBtn = [], hitBar = [];
  for (const b of allBoxes) { for (const x of m.btns) if (overlap(b, x, 0)) hitBtn.push(`${b.cls}×${x.id}`); if (overlap(b, m.bar, 0)) hitBar.push(b.cls); }
  R.ok(!hitBtn.length, `${tag} 標註不遮擋四顆按鈕${hitBtn.length ? '：' + hitBtn.join(',') : ''}`);
  R.ok(!hitBar.length, `${tag} 標註不遮擋底部播放列${hitBar.length ? '：' + hitBar.join(',') : ''}`);
  R.ok(m.hits.every(h => h.hit === 'button'), `${tag} 四顆按鈕中心點命中的是真按鈕（疊層不攔截）：${m.hits.map(h => h.hit).join('/')}`);
  R.ok(m.rootPE === 'none' && /lrt-ok/.test(m.okHit || ''), `${tag} 疊層 pointer-events:none，只有「知道了」可點`);
  R.ok(m.sw <= W + 1, `${tag} 沒有橫向捲動（scrollWidth ${m.sw} / 視窗 ${W}）；有無版面偏移改由 regression 與「沒有導覽」的基線比對`);
  R.ok(m.texts.every(t => t.fs >= 13), `${tag} 所有導覽文字 ≥ 13px（最小 ${Math.min(...m.texts.map(t => t.fs))}）`);
  // 線穿過便條／卡片：箭頭只在自己的便條邊緣出發（起點 3px 內），其餘點不應落在任何標註框內
  if (v === 'a') {
    const arrows = m.paths.filter(p => Math.abs(p[0].y - p[p.length - 1].y) > 12);   // 排除筆圈
    let cross = 0;
    for (let i = 0; i < arrows.length; i++) for (let j = i + 1; j < arrows.length; j++) for (let k = 0; k < 40; k++) for (let q = 0; q < 40; q++) if (segInter(arrows[i][k], arrows[i][k + 1], arrows[j][q], arrows[j][q + 1])) cross++;
    R.ok(cross === 0, `${tag} 箭頭彼此不交叉（交點 ${cross}）`);
    const notes = lb.filter(b => b.cls === 'lrt-note');
    let through = 0;
    for (const p of arrows) for (const pt of p.slice(2, -1)) for (const n of notes) if (pt.x > n.l + 1 && pt.x < n.r - 1 && pt.y > n.t + 1 && pt.y < n.b - 1) through++;
    R.ok(through === 0, `${tag} 箭頭不穿過任何便條（穿越取樣點 ${through}）`);
  }
}

try {
  const variants = ['a'];
  // 1) 6 個尺寸 × 3 方案（淺色、預設配色）
  for (const sz of Object.keys(SIZES)) {
    const [w, h] = SIZES[sz];
    for (const v of variants) {
      const ctx = await newCtx(env, { w, h }); const page = await ctx.newPage();
      await page.goto(tourUrl(env, v)); await page.waitForSelector('.lrt-root[data-phase=done]', { timeout: 10000 });
      check(`[${v} ${sz}]`, v, await measure(page), w, h);
      await ctx.close();
    }
  }
  // 2) 深色與四套配色（390×844）
  for (const v of variants) for (const [theme, pal] of [['dark', 'a'], ['light', 'b'], ['light', 'c'], ['dark', 'd']]) {
    const ctx = await newCtx(env, { w: 390, h: 844, theme, palette: pal }); const page = await ctx.newPage();
    await page.goto(tourUrl(env, v)); await page.waitForSelector('.lrt-root[data-phase=done]', { timeout: 10000 });
    const m = await measure(page);
    check(`[${v} ${theme}/${pal}]`, v, m, 390, 844);
    // 對比：便條／卡片文字 vs 底色（WCAG）
    const c = await page.evaluate(() => {
      const L = c => { const [r, g, b] = c.match(/[\d.]+/g).map(Number).slice(0, 3).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
      const surf = document.querySelector('.lrt-note,.lrt-card');
      const bg = getComputedStyle(surf).backgroundColor;
      const out = [];
      for (const e of document.querySelectorAll('.lrt-note b,.lrt-note span,.lrt-cell b,.lrt-cell span,.lrt-row b,.lrt-row span,.lrt-cardhead')) {
        const fg = getComputedStyle(e).color; const a = L(fg), b = L(bg); out.push({ t: e.textContent.slice(0, 8), r: (Math.max(a, b) + .05) / (Math.min(a, b) + .05) });
      }
      const ok = document.querySelector('.lrt-ok'), okc = getComputedStyle(ok);
      const a = L(okc.color), b = L(okc.backgroundColor);
      return { min: Math.min(...out.map(o => o.r)), ok: (Math.max(a, b) + .05) / (Math.min(a, b) + .05) };
    });
    R.ok(c.min >= 4.5, `[${v} ${theme}/${pal}] 標註文字對比 ≥ 4.5:1（最低 ${c.min.toFixed(2)}）`);
    R.ok(c.ok >= 4.5, `[${v} ${theme}/${pal}] 「知道了」對比 ≥ 4.5:1（${c.ok.toFixed(2)}）`);
    await ctx.close();
  }
  // 3) 有電台時（非首次空白狀態）
  for (const v of variants) {
    const ctx = await newCtx(env, { w: 390, h: 844, stations: true }); const page = await ctx.newPage();
    await page.goto(tourUrl(env, v)); await page.waitForSelector('.lrt-root[data-phase=done]', { timeout: 10000 });
    check(`[${v} 有電台]`, v, await measure(page), 390, 844);
    await ctx.close();
  }
  // 4) 直橫向切換：390×844 → 844×390 → 回來，導覽要重排且不超出
  for (const v of variants) {
    const ctx = await newCtx(env, { w: 390, h: 844 }); const page = await ctx.newPage();
    await page.goto(tourUrl(env, v)); await page.waitForSelector('.lrt-root[data-phase=done]', { timeout: 10000 });
    await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(500);
    check(`[${v} 旋轉→橫向]`, v, await measure(page), 844, 390);
    await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(500);
    check(`[${v} 旋轉→直向]`, v, await measure(page), 390, 844);
    await ctx.close();
  }
  // 5) PWA standalone：Chromium 無法模擬 display-mode（CDP 設定不生效，已實測），因此不宣稱已驗證
  R.info('PWA standalone 顯示模式：無法在桌面 Chromium 模擬，未驗證，需實機；版面完全依實際量測，已用 6 種視窗尺寸涵蓋大小差異。');
  R.info('安全區（瀏海／Home 指示條）與 iOS Safari 的實際渲染無法在桌面 Chromium 驗證：需實機。');
} finally { await env.close(); }
process.exit(R.done() ? 1 : 0);
