/* 導覽核心（原型）。只在 prototypes 的預覽伺服器注入，不屬於 web/。
   提供：目標按鈕量測、手繪線條（箭頭／圈／大括號）、畫線與淡入動畫、減少動態降級、完成旗標、跳過、重新導覽。 */
(() => {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const EASE_DRAW = 'cubic-bezier(.55,.05,.4,1)';   // 起筆慢、中段快、收筆緩：像一筆畫過去
  const EASE_OUT = 'cubic-bezier(.23,1,.32,1)';      // 進場一律減速（Emil：ease-out）
  const DONE_KEY = 'lr.tourDone';
  const AI_KEY = 'lr.aiTipDone';   // AI 搜尋教學看完（最後一頁按「知道了」，或在設定內的提示按「知道了」）
  const RM_K = .35;   // 降低動態效果時，延遲縮短為 35%（只剩淡入，不必等太久）
  const ITEMS = [
    { id: 'btnSleep', title: '定時停止', sub: '到時間自動停止' },
    { id: 'btnTheme', title: '深色／淺色', sub: '切換外觀' },
    { id: 'btnLayout', title: '分類版面', sub: '直排或橫排切換' },
    { id: 'btnSettings', title: '設定', sub: '匯入、配色、備份' },
  ];
  const variants = {};
  const P = window.__lrTourParams || {};
  let cur = null;

  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const f = n => Math.round(n * 10) / 10;
  const el = (tag, cls, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (parent) parent.appendChild(e); return e; };
  const sv = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const jit = (r, k) => (r() - .5) * 2 * k;

  // Catmull-Rom → 三次貝茲，讓一串點連成圓滑的手繪曲線
  function smooth(p) {
    let d = `M${f(p[0].x)} ${f(p[0].y)}`;
    for (let i = 0; i < p.length - 1; i++) {
      const p0 = p[i - 1] || p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] || p2;
      d += ` C${f(p1.x + (p2.x - p0.x) / 6)} ${f(p1.y + (p2.y - p0.y) / 6)} ${f(p2.x - (p3.x - p1.x) / 6)} ${f(p2.y - (p3.y - p1.y) / 6)} ${f(p2.x)} ${f(p2.y)}`;
    }
    return d;
  }
  // 手繪圈：從 a0 角度起繞一圈多一點，半徑慢慢外擴並帶些抖動，收筆略超過起筆
  function ring(cx, cy, r, rand, a0 = Math.PI / 2, turns = 1.06) {
    const pts = [], n = 14, grow = 2.2 + rand() * 1.2, sq = .94 + rand() * .1;
    for (let i = 0; i <= n; i++) {
      const t = i / n, a = a0 + t * turns * Math.PI * 2, rr = r + t * grow + jit(rand, .9);
      pts.push({ x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr * sq });
    }
    return smooth(pts);
  }
  // 手繪橢圓框：圈住一顆按鈕（rx、ry 為半徑），從 a0 角度起繞一圈多一點
  function oval(cx, cy, rx, ry, rand, a0 = -Math.PI / 2, turns = 1.05) {
    const pts = [], n = 18, grow = 2 + rand() * 1.5;
    for (let i = 0; i <= n; i++) {
      const t = i / n, a = a0 + t * turns * Math.PI * 2;
      pts.push({ x: cx + Math.cos(a) * (rx + t * grow) + jit(rand, .9), y: cy + Math.sin(a) * (ry + t * grow * .6) + jit(rand, .9) });
    }
    return smooth(pts);
  }
  // 手繪箭頭：a 起點、b 箭尖。回傳主線、淡的描邊第二筆、兩筆不對稱箭頭
  function arrow(a, b, rand, o = {}) {
    const side = o.mode === 'side', vert = o.mode === 'vert';   // side：先向上離開起點、再由左側橫向進入箭尖；vert：垂直方向離開與進入（上下皆可）
    const c1 = side ? { x: a.x + jit(rand, 2), y: a.y - (a.y - b.y) * .62 }
      : vert ? { x: a.x + (o.c1dx ?? 0) + jit(rand, 3), y: a.y + (b.y - a.y) * .45 }
      : { x: a.x + (b.x - a.x) * (o.c1k ?? .72) + jit(rand, 2), y: a.y + jit(rand, 2.5) };
    const c2 = side ? { x: b.x - (o.dx ?? 34), y: b.y + jit(rand, 3) }
      : vert ? { x: b.x + (o.c2dx ?? 0) + jit(rand, 3), y: b.y - (b.y - a.y) * .35 }
      : { x: b.x + (o.c2dx ?? 0) + jit(rand, 5), y: b.y + (a.y - b.y) * (o.c2k ?? .5) };
    const P = (A, B, C, D) => `M${f(A.x)} ${f(A.y)} C${f(B.x)} ${f(B.y)} ${f(C.x)} ${f(C.y)} ${f(D.x)} ${f(D.y)}`;
    const sh = P(a, c1, c2, b);
    const j = p => ({ x: p.x + jit(rand, 1.4), y: p.y + jit(rand, 1.4) });
    const sh2 = P(j(a), j(c1), j(c2), j(b));
    const ang = Math.atan2(b.y - c2.y, b.x - c2.x);
    const head = (da, len) => {
      const e = { x: b.x - Math.cos(ang + da) * len, y: b.y - Math.sin(ang + da) * len };
      const m = { x: (e.x + b.x) / 2 + jit(rand, 1), y: (e.y + b.y) / 2 + jit(rand, 1) };
      return `M${f(e.x)} ${f(e.y)} Q${f(m.x)} ${f(m.y)} ${f(b.x)} ${f(b.y)}`;
    };
    return { shaft: sh, shaft2: sh2, heads: [head(.52, 12.5), head(-.62, 10)] };
  }

  // ---- 動畫工具 ----
  function trackedAnim(ctx, a, onDone) { ctx.anims.push(a); a.finished.then(() => { onDone && onDone(); a.cancel(); }).catch(() => {}); return a; }
  function draw(ctx, p, { delay = 0, duration = 600, soft = false } = {}) {
    p.setAttribute('pathLength', '1');
    if (!ctx.anim) { p.style.strokeDasharray = 'none'; return; }
    if (ctx.reduce) {
      trackedAnim(ctx, p.animate([{ opacity: 0 }, { opacity: soft ? .45 : 1 }], { delay: delay * RM_K, duration: 200, easing: EASE_OUT, fill: 'both' }), () => { p.style.opacity = soft ? .45 : 1; p.style.strokeDasharray = 'none'; });
      p.style.strokeDasharray = 'none';
      return;
    }
    p.style.strokeDasharray = '1 1';
    const to = soft ? .45 : 1;
    trackedAnim(ctx, p.animate([
      { strokeDashoffset: 1, opacity: 0 },
      { strokeDashoffset: .97, opacity: to, offset: .02 },
      { strokeDashoffset: 0, opacity: to },
    ], { delay, duration, easing: EASE_DRAW, fill: 'both' }), () => { p.style.strokeDasharray = 'none'; p.style.strokeDashoffset = '0'; p.style.opacity = to; });
  }
  function fade(ctx, e, { delay = 0, duration = 280, y = 6, scale = .95 } = {}) {
    if (!ctx.anim) return;
    const kf = ctx.reduce
      ? [{ opacity: 0 }, { opacity: 1 }]
      : [{ opacity: 0, transform: `translateY(${y}px) scale(${scale})` }, { opacity: 1, transform: 'none' }];
    trackedAnim(ctx, e.animate(kf, { delay: ctx.reduce ? delay * RM_K : delay, duration: ctx.reduce ? 200 : duration, easing: EASE_OUT, fill: 'both' }));
  }

  // ---- 量測 ----
  function measure() {
    const T = ITEMS.map(it => {
      const b = document.getElementById(it.id);
      if (!b) return null;
      const r = b.getBoundingClientRect();
      const svg = b.querySelector('svg');
      return { ...it, btn: b, rect: r, cx: r.left + r.width / 2, cy: r.top + r.height / 2, icon: svg ? svg.outerHTML : '' };
    }).filter(Boolean).sort((a, b) => a.cx - b.cx);
    const top = document.querySelector('header.top').getBoundingClientRect();
    const brand = document.querySelector('.brand').getBoundingClientRect();
    const bar = document.getElementById('bar').getBoundingClientRect();
    return { T, bounds: { left: Math.max(16, brand.left), right: Math.max(...T.map(t => t.rect.right)), top: top.bottom, bottom: bar.top - 10 } };
  }

  function build(name, anim) {
    teardown(true);
    const m = measure();
    const root = el('div', 'lrt-root', document.body);
    root.dataset.variant = name; root.dataset.phase = 'playing';
    root.setAttribute('role', 'region'); root.setAttribute('aria-label', '功能導覽');
    const svg = sv('svg', { class: 'lrt-svg', 'aria-hidden': 'true' }, root);
    const ctx = {
      root, svg, anim, reduce: reduced(), anims: [], W: document.documentElement.clientWidth, H: innerHeight, targets: m.T, bounds: m.bounds,
      availH: m.bounds.bottom - m.bounds.top, rand: rng(20261201 + name.charCodeAt(0)),
      el, sv, smooth, ring, arrow, jit, f,
      draw: (p, o) => draw(ctx, p, o), fade: (e, o) => fade(ctx, e, o),
      stage: { i: cur.idx, n: cur.stages.length, last: cur.idx === cur.stages.length - 1, plain: !!cur.opts.replay },
      foot(minY, delay, alt) {   // 「知道了」與提示：貼在播放列上方的空白處，右緣對齊設定鈕；minY＝不得高於此（避開上方標註）
        const w = el('div', 'lrt-foot', root);
        const hint = el('span', 'lrt-hint', w);
        hint.textContent = ctx.stage.last ? '之後可在「設定」的「？」重新導覽' : `${ctx.stage.i + 1} / ${ctx.stage.n}`;
        const ok = el('button', 'lrt-ok', w); ok.type = 'button'; ok.textContent = ctx.stage.last ? '知道了' : '下一步';
        ok.addEventListener('click', () => advance()); ctx.okBtn = ok;
        let ww = w.offsetWidth, hh = w.offsetHeight, right = Math.min(m.bounds.right, ctx.W - 16);
        let y = Math.max(minY, m.bounds.bottom - hh - 6);
        if (alt && y + hh > m.bounds.bottom + 4) {   // 下方放不下（橫向）：改成直排，放在標註卡片左側、底部對齊卡片
          w.classList.add('col'); ww = w.offsetWidth; hh = w.offsetHeight; right = alt.right; y = alt.bottom - hh;
        }
        w.style.left = f(Math.max(16, right - ww)) + 'px'; w.style.top = f(y) + 'px';
        fade(ctx, w, { delay, duration: 260 });
        return { box: w, ok };
      },
    };
    cur.ctx = ctx;
    const total = variants[name](ctx) || 0;
    cur.total = total * (ctx.reduce ? RM_K : 1);
    clearTimeout(cur.doneT);
    if (!anim) root.dataset.phase = 'done';
    else cur.doneT = setTimeout(() => { if (cur) cur.root.dataset.phase = 'done'; }, cur.total + 50);
    cur.root = root;
  }

  function teardown(keepState) {
    if (!cur) return;
    clearTimeout(cur.doneT);
    if (cur.ctx) cur.ctx.anims.forEach(a => { try { a.cancel(); } catch { /* 已結束 */ } });
    if (cur.root) cur.root.remove();
    if (!keepState) cur = null;
  }

  const setFlag = k => { try { localStorage.setItem(k, JSON.stringify(Date.now())); } catch { /* 無痕模式 */ } };
  const getFlag = k => { try { return !!localStorage.getItem(k); } catch { return false; } };
  const markDone = () => setFlag(DONE_KEY);
  const isDone = () => getFlag(DONE_KEY);
  const hasStations = () => { try { const v = JSON.parse(localStorage.getItem('lr.stations') || '[]'); return Array.isArray(v) && v.length > 0; } catch { return false; } };

  // 「下一步／知道了」：還有下一頁就換頁；最後一頁才算看完（寫入旗標，AI 搜尋教學也算看過）
  function advance() {
    if (!cur || cur.closing) return;
    if (cur.idx < cur.stages.length - 1) {
      cur.idx++; build(cur.stages[cur.idx], true);
      try { cur.ctx.okBtn && cur.ctx.okBtn.focus({ preventScroll: true }); } catch { /* */ }
      return;
    }
    dismiss('ok');
  }

  function dismiss(reason) {
    if (!cur || cur.closing) return;
    cur.closing = true;
    const c = cur;
    document.removeEventListener('pointerdown', c.onPtr, true);
    document.removeEventListener('keydown', c.onKey, true);
    window.removeEventListener('resize', c.onResize);
    window.removeEventListener('orientationchange', c.onResize);
    if (!c.opts.force) {
      markDone();   // 跳過（Esc／點別處）也算看過第一段；AI 搜尋教學只有按到最後的「知道了」才算看過，否則之後進設定還會提示
      if (reason === 'ok' && c.stages.includes('a2a')) setFlag(AI_KEY);
    }
    const fin = () => { if (c.ctx) c.ctx.anims.forEach(a => { try { a.cancel(); } catch { /* */ } }); c.root.remove(); if (cur === c) cur = null; try { c.prevFocus && c.prevFocus.focus && c.prevFocus.focus({ preventScroll: true }); } catch { /* */ } };
    if (reduced()) fin();
    else { const a = c.root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: 'ease-out', fill: 'forwards' }); a.finished.then(fin, fin); }
    window.__lrTourLast = { reason };
  }

  function start(name, opts = {}) {
    if (!variants[name]) throw new Error('沒有這個方案：' + name);
    if (cur) teardown();
    if (!opts.force && isDone()) return false;
    // 頁面：沒有電台的新使用者（或從「？」重新導覽）看三頁：四按鈕 → AI 搜尋 → 手動新增；已有電台的老使用者只看第一頁
    const stages = (opts.replay || !hasStations()) ? [name, 'a2a', 'a2b'] : [name];
    cur = { name, opts, stages, idx: Math.min(opts.idx || 0, stages.length - 1), prevFocus: document.activeElement };
    cur.onPtr = e => { if (e.target.closest && e.target.closest('.lrt-ok')) return; dismiss('tap'); };   // 點任何地方就關閉；事件照常傳給頁面，不攔截
    cur.onKey = e => { if (e.key === 'Escape') dismiss('esc'); };
    let rt;
    cur.onResize = () => { clearTimeout(rt); rt = setTimeout(() => { if (cur && !cur.closing) build(cur.stages[cur.idx], false); }, 120); };   // 旋轉或縮放：直接重排成最終狀態
    document.addEventListener('pointerdown', cur.onPtr, true);
    document.addEventListener('keydown', cur.onKey, true);
    window.addEventListener('resize', cur.onResize);
    window.addEventListener('orientationchange', cur.onResize);
    build(cur.stages[cur.idx], true);
    try { cur.ctx.okBtn && cur.ctx.okBtn.focus({ preventScroll: true }); } catch { /* */ }   // 鍵盤使用者可直接按 Enter／空白鍵關閉
    return true;
  }

  // 設定裡「？」對話框內的「重新導覽」（原型用 DOM 注入；正式版是該對話框裡的一個項目）
  function injectRestart(name) {
    const dlg = document.getElementById('dlgAbout');
    if (!dlg || document.getElementById('btnTourRestart')) return;
    const b = el('button'); b.type = 'button'; b.id = 'btnTourRestart'; b.className = 'secondary lrt-restart'; b.textContent = '重新導覽';
    const actions = dlg.querySelector('.actions'); actions.parentNode.insertBefore(b, actions);
    b.addEventListener('click', () => { dlg.close(); setTimeout(() => start(name, { force: true, replay: true }), 260); });
  }

  function autoStart(name) {
    const go = () => {
      if (document.querySelector('dialog[open]')) return;
      if (P.stage === 'hint') { const b = document.getElementById('btnSettings'); if (b) b.click(); return; }
      start(name, { force: P.force, replay: P.replay, idx: P.stage ? Number(P.stage) - 1 : 0 });
    };
    const ready = () => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(go, 500)));
    (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(() => {
      if (document.readyState === 'complete') ready(); else addEventListener('load', ready, { once: true });
    });
  }

  window.LRTour = {
    register(n, fn) { variants[n] = fn; },
    start, dismiss, advance, injectRestart, autoStart, isDone,
    aiTipDone: () => getFlag(AI_KEY), setAiTipDone: () => setFlag(AI_KEY),
    state: () => ({ active: !!cur && !cur.closing, variant: cur && cur.name, stage: cur && cur.stages[cur.idx], stages: cur && cur.stages, phase: cur && cur.root && cur.root.dataset.phase, total: cur && cur.total }),
    clearDone() { try { localStorage.removeItem(DONE_KEY); localStorage.removeItem(AI_KEY); } catch { /* */ } },
    util: { el, sv, rng, jit, f, smooth, ring, oval, arrow, reduced, draw, fade, EASE_OUT },
  };
})();
