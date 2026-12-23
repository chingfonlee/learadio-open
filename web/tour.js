/* 首次導覽：右上四顆按鈕（手繪便條）→ AI 搜尋三步驟 → 手動新增；已有電台的老使用者只看第 1 頁，AI 搜尋教學等第一次進設定才出現。
   旗標：lr.tourDone（導覽看過，跳過也算）、lr.aiTipDone（導覽第 2 頁 AI 搜尋教學看過）、lr.settingsTipDone（設定導覽 7 頁看完）。
   純疊層：全部 position:fixed／設定視窗內的絕對定位，不進文件流，不改任何設定、不碰播放；疊層 pointer-events:none，只有按鈕可點。
   診斷網址（類似 ?advanced=1，不寫旗標）：?tour=force｜replay｜2｜3｜hint，可用逗號組合（例如 ?tour=replay,2）。
   降低動態效果（prefers-reduced-motion）時只淡入，不畫線、不位移。設計與驗收：prototypes/visual-annotation、.claude/skills/visual-annotation。 */
(() => {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const EASE_DRAW = 'cubic-bezier(.55,.05,.4,1)';   // 起筆慢、中段快、收筆緩：像一筆畫過去
  const EASE_OUT = 'cubic-bezier(.23,1,.32,1)';      // 進場一律減速
  const DONE_KEY = 'lr.tourDone', AI_KEY = 'lr.aiTipDone', SET_KEY = 'lr.settingsTipDone';   // 導覽看過／AI 搜尋教學看過（導覽第 2 頁）／設定導覽看過
  const RM_K = .35;   // 降低動態效果時，延遲縮短為 35%
  function t(key, vars) { return window.LRI18N ? window.LRI18N.t(key, vars) : key; }
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const items = () => [
    { id: 'btnSleep', title: t('tour.items.sleep.title'), sub: t('tour.items.sleep.sub') },
    { id: 'btnTheme', title: t('tour.items.theme.title'), sub: t('tour.items.theme.sub') },
    { id: 'btnLayout', title: t('tour.items.layout.title'), sub: t('tour.items.layout.sub') },
    { id: 'btnSettings', title: t('settings.title'), sub: t('tour.items.settings.sub') },
  ];
  const aiSteps = () => [t('tour.ai.step1'), t('tour.ai.step2'), t('tour.ai.step3')];
  const stagesImpl = {};
  let cur = null;

  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const f = n => Math.round(n * 10) / 10;
  const el = (tag, cls, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (parent) parent.appendChild(e); return e; };
  const sv = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let v = Math.imul(a ^ (a >>> 15), 1 | a); v = (v + Math.imul(v ^ (v >>> 7), 61 | v)) ^ v; return ((v ^ (v >>> 14)) >>> 0) / 4294967296; }; }
  const jit = (r, k) => (r() - .5) * 2 * k;
  // 元素相對某個定位祖先左上角的位置（沿 offsetParent 累加；不受動畫中的 transform 影響）
  const rel = (e, top) => { let x = 0, y = 0; for (let p = e; p && p !== top; p = p.offsetParent) { x += p.offsetLeft; y += p.offsetTop; } return { x, y }; };

  // ---- 旗標（直接讀寫 localStorage，值為時間戳的 JSON，與 app 的 store 格式一致）----
  const setFlag = k => { try { localStorage.setItem(k, JSON.stringify(Date.now())); } catch { /* 無痕模式 */ } };
  const getFlag = k => { try { return !!localStorage.getItem(k); } catch { return false; } };
  const hasStations = () => { try { const v = JSON.parse(localStorage.getItem('lr.stations') || '[]'); return Array.isArray(v) && v.length > 0; } catch { return false; } };

  // ---- 手繪線條 ----
  function smooth(p) {   // Catmull-Rom → 三次貝茲
    let d = `M${f(p[0].x)} ${f(p[0].y)}`;
    for (let i = 0; i < p.length - 1; i++) {
      const p0 = p[i - 1] || p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] || p2;
      d += ` C${f(p1.x + (p2.x - p0.x) / 6)} ${f(p1.y + (p2.y - p0.y) / 6)} ${f(p2.x - (p3.x - p1.x) / 6)} ${f(p2.y - (p3.y - p1.y) / 6)} ${f(p2.x)} ${f(p2.y)}`;
    }
    return d;
  }
  function ring(cx, cy, r, rand, a0 = Math.PI / 2, turns = 1.06) {   // 手繪圈：繞一圈多一點，半徑慢慢外擴並帶抖動
    const pts = [], n = 14, grow = 2.2 + rand() * 1.2, sq = .94 + rand() * .1;
    for (let i = 0; i <= n; i++) { const u = i / n, a = a0 + u * turns * Math.PI * 2, rr = r + u * grow + jit(rand, .9); pts.push({ x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr * sq }); }
    return smooth(pts);
  }
  function oval(cx, cy, rx, ry, rand, a0 = -Math.PI / 2, turns = 1.05) {   // 手繪橢圓框，圈住一顆按鈕
    const pts = [], n = 18, grow = 2 + rand() * 1.5;
    for (let i = 0; i <= n; i++) { const u = i / n, a = a0 + u * turns * Math.PI * 2; pts.push({ x: cx + Math.cos(a) * (rx + u * grow) + jit(rand, .9), y: cy + Math.sin(a) * (ry + u * grow * .6) + jit(rand, .9) }); }
    return smooth(pts);
  }
  function arrow(a, b, rand, o = {}) {   // 手繪箭頭：a 起點、b 箭尖；主線＋淡的第二筆＋兩筆不對稱箭頭
    const side = o.mode === 'side', vert = o.mode === 'vert';   // side：離開後由左側橫向進入；vert：垂直離開與進入
    const c1 = side ? { x: a.x + jit(rand, 2), y: a.y - (a.y - b.y) * .62 }
      : vert ? { x: a.x + (o.c1dx ?? 0) + jit(rand, 3), y: a.y + (b.y - a.y) * .45 }
      : { x: a.x + (b.x - a.x) * (o.c1k ?? .72) + jit(rand, 2), y: a.y + jit(rand, 2.5) };
    const c2 = side ? { x: b.x - (o.dx ?? 34), y: b.y + jit(rand, 3) }
      : vert ? { x: b.x + (o.c2dx ?? 0) + jit(rand, 3), y: b.y - (b.y - a.y) * .35 }
      : { x: b.x + (o.c2dx ?? 0) + jit(rand, 5), y: b.y + (a.y - b.y) * (o.c2k ?? .5) };
    const P = (A, B, C, D) => `M${f(A.x)} ${f(A.y)} C${f(B.x)} ${f(B.y)} ${f(C.x)} ${f(C.y)} ${f(D.x)} ${f(D.y)}`;
    const j = p => ({ x: p.x + jit(rand, 1.4), y: p.y + jit(rand, 1.4) });
    const ang = Math.atan2(b.y - c2.y, b.x - c2.x);
    const head = (da, len) => {
      const e = { x: b.x - Math.cos(ang + da) * len, y: b.y - Math.sin(ang + da) * len };
      const m = { x: (e.x + b.x) / 2 + jit(rand, 1), y: (e.y + b.y) / 2 + jit(rand, 1) };
      return `M${f(e.x)} ${f(e.y)} Q${f(m.x)} ${f(m.y)} ${f(b.x)} ${f(b.y)}`;
    };
    return { shaft: P(a, c1, c2, b), shaft2: P(j(a), j(c1), j(c2), j(b)), heads: [head(.52, 12.5), head(-.62, 10)] };
  }

  // ---- 動畫工具（Web Animations；降低動態效果時只淡入）----
  function trackedAnim(ctx, a, onDone) { ctx.anims.push(a); a.finished.then(() => { onDone && onDone(); a.cancel(); }).catch(() => {}); return a; }
  function draw(ctx, p, { delay = 0, duration = 600, soft = false } = {}) {
    p.setAttribute('pathLength', '1');
    if (!ctx.anim) { p.style.strokeDasharray = 'none'; return; }
    const to = soft ? .45 : 1;
    if (ctx.reduce) {
      trackedAnim(ctx, p.animate([{ opacity: 0 }, { opacity: to }], { delay: delay * RM_K, duration: 200, easing: EASE_OUT, fill: 'both' }), () => { p.style.opacity = to; p.style.strokeDasharray = 'none'; });
      p.style.strokeDasharray = 'none';
      return;
    }
    p.style.strokeDasharray = '1 1';
    trackedAnim(ctx, p.animate([{ strokeDashoffset: 1, opacity: 0 }, { strokeDashoffset: .97, opacity: to, offset: .02 }, { strokeDashoffset: 0, opacity: to }], { delay, duration, easing: EASE_DRAW, fill: 'both' }),
      () => { p.style.strokeDasharray = 'none'; p.style.strokeDashoffset = '0'; p.style.opacity = to; });
  }
  function fade(ctx, e, { delay = 0, duration = 280, y = 6, scale = .95 } = {}) {
    if (!ctx.anim) return;
    const kf = ctx.reduce ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: `translateY(${y}px) scale(${scale})` }, { opacity: 1, transform: 'none' }];
    trackedAnim(ctx, e.animate(kf, { delay: ctx.reduce ? delay * RM_K : delay, duration: ctx.reduce ? 200 : duration, easing: EASE_OUT, fill: 'both' }));
  }

  // ---- 量測四顆按鈕與可用區 ----
  function measure() {
    const T = items().map(it => {
      const b = document.getElementById(it.id); if (!b) return null;
      const r = b.getBoundingClientRect();
      return { ...it, rect: r, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
    }).filter(Boolean).sort((a, b) => a.cx - b.cx);
    const top = document.querySelector('header.top').getBoundingClientRect(), brand = document.querySelector('.brand').getBoundingClientRect(), bar = document.getElementById('bar').getBoundingClientRect();
    return { T, bounds: { left: Math.max(16, brand.left), right: Math.max(...T.map(x => x.rect.right)), top: top.bottom, bottom: bar.top - 10 } };
  }

  function build(name, anim) {
    teardown(true);
    const m = measure();
    const root = el('div', 'lrt-root', document.body);
    root.dataset.variant = name; root.dataset.phase = 'playing';
    root.setAttribute('role', 'region'); root.setAttribute('aria-label', t('tour.aria'));
    const svg = sv('svg', { class: 'lrt-svg', 'aria-hidden': 'true' }, root);
    const ctx = {
      root, svg, anim, reduce: reduced(), anims: [], W: document.documentElement.clientWidth, H: innerHeight, targets: m.T, bounds: m.bounds,
      availH: m.bounds.bottom - m.bounds.top, rand: rng(20261201 + name.charCodeAt(0)),
      draw: (p, o) => draw(ctx, p, o), fade: (e, o) => fade(ctx, e, o),
      stage: { i: cur.idx, n: cur.stages.length, last: cur.idx === cur.stages.length - 1 },
      foot(minY, delay) {   // 「下一步／知道了」與提示：貼在播放列上方的空白處，右緣對齊設定鈕；minY＝不得高於此
        const w = el('div', 'lrt-foot', root);
        const hint = el('span', 'lrt-hint', w);
        hint.textContent = ctx.stage.last ? t('tour.replayHint') : `${ctx.stage.i + 1} / ${ctx.stage.n}`;
        const ok = el('button', 'lrt-ok', w); ok.type = 'button'; ok.textContent = t(ctx.stage.last ? 'common.gotIt' : 'common.next');
        ok.addEventListener('click', () => advance()); ctx.okBtn = ok;
        const ww = w.offsetWidth, hh = w.offsetHeight, right = Math.min(m.bounds.right, ctx.W - 16);
        w.style.left = f(Math.max(16, right - ww)) + 'px'; w.style.top = f(Math.max(minY, m.bounds.bottom - hh - 6)) + 'px';
        fade(ctx, w, { delay, duration: 260 });
      },
    };
    cur.ctx = ctx;
    const total = stagesImpl[name](ctx) || 0;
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

  // 「下一步／知道了」：還有下一頁就換頁；最後一頁才算看完
  function advance() {
    if (!cur || cur.closing) return;
    if (cur.idx < cur.stages.length - 1) { cur.idx++; build(cur.stages[cur.idx], true); try { cur.ctx.okBtn.focus({ preventScroll: true }); } catch { /* */ } return; }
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
      setFlag(DONE_KEY);   // 跳過（Esc／點別處）也算看過第一段；AI 搜尋教學只有按到最後的「知道了」才算看過，否則之後進設定還會提示
      if (reason === 'ok' && c.stages.includes('a2a')) setFlag(AI_KEY);
    }
    const fin = () => { if (c.ctx) c.ctx.anims.forEach(a => { try { a.cancel(); } catch { /* */ } }); c.root.remove(); if (cur === c) cur = null; try { c.prevFocus && c.prevFocus.focus && c.prevFocus.focus({ preventScroll: true }); } catch { /* */ } };
    if (reduced()) fin();
    else { const a = c.root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: 'ease-out', fill: 'forwards' }); a.finished.then(fin, fin); }
  }

  // opts：force＝忽略旗標且不寫旗標；replay＝一律完整 3 頁（「？」內的重新導覽）；idx＝從第幾頁開始（0 起算，診斷用）
  function start(opts = {}) {
    if (cur) teardown();
    if (!opts.force && getFlag(DONE_KEY)) return false;
    const stages = (opts.replay || !hasStations()) ? ['a', 'a2a', 'a2b'] : ['a'];   // 新使用者（清單空）3 頁；老使用者 1 頁
    cur = { opts, stages, idx: Math.min(opts.idx || 0, stages.length - 1), prevFocus: document.activeElement };
    cur.onPtr = e => { if (e.target.closest && e.target.closest('.lrt-ok')) return; dismiss('tap'); };   // 點任何地方就關閉；事件照常傳給頁面，不攔截
    cur.onKey = e => { if (e.key === 'Escape') dismiss('esc'); };
    let rt;
    cur.onResize = () => { clearTimeout(rt); rt = setTimeout(() => { if (cur && !cur.closing) build(cur.stages[cur.idx], false); }, 120); };   // 旋轉或縮放：直接重排成最終狀態
    document.addEventListener('pointerdown', cur.onPtr, true);
    document.addEventListener('keydown', cur.onKey, true);
    window.addEventListener('resize', cur.onResize);
    window.addEventListener('orientationchange', cur.onResize);
    build(cur.stages[cur.idx], true);
    try { cur.ctx.okBtn.focus({ preventScroll: true }); } catch { /* */ }   // 鍵盤使用者可直接按 Enter／空白鍵
    return true;
  }

  // ================= 第 1 頁：右上四顆按鈕（手繪便條＋彎曲箭頭＋筆圈）=================
  stagesImpl.a = ctx => {
    const { targets: T, bounds: B, root, svg, rand } = ctx;
    root.classList.add('dark-scrim'); ctx.fade(el('div', 'lrt-wash', root), { duration: 300, y: 0, scale: 1 });
    const compact = ctx.availH < 330 || ctx.W > 700 && ctx.H < 520;   // 橫向或很矮：便條改單行
    const gap = compact ? 5 : 6;
    const notes = T.map(btn => {
      const n = el('div', 'lrt-note a' + (compact ? ' one' : ''), root);
      n.innerHTML = `<b>${esc(btn.title)}</b><span>${esc(btn.sub)}</span>`;
      n.style.setProperty('--rot', ((rand() - .5) * 2.2).toFixed(2) + 'deg');
      return n;
    });
    const tipY = Math.max(...T.map(btn => btn.cy)) + 16;   // 箭尖落在筆圈左下，不是正下方（正下方會像氣球線）
    let y = tipY + (compact ? 12 : 20), bottom = y;
    const items = [];
    T.forEach((btn, i) => {   // 便條由上而下、箭頭由左而右「階梯」排列，保證箭頭彼此不交叉
      const n = notes[i], xr = btn.cx - 40;
      n.style.maxWidth = Math.max(120, xr - B.left) + 'px';
      const w = n.offsetWidth, h = n.offsetHeight;
      n.style.left = f(xr - w) + 'px'; n.style.top = f(y) + 'px';
      items.push({ btn, n, xr, mid: y + h / 2 });
      y += h + gap; bottom = y - gap;
    });
    let end = 0;
    items.forEach((it, i) => {
      const t0 = 300 + i * 430;
      ctx.fade(it.n, { delay: t0, duration: 280 });
      const a = arrow({ x: it.xr + 3, y: it.mid }, { x: it.btn.cx - 15, y: tipY }, rand, { c2dx: -15 - (it.mid - tipY) * .07, c2k: .42, c1k: .82 });
      ctx.draw(sv('path', { d: a.shaft, class: 'lrt-line' }, svg), { delay: t0 + 160, duration: 560 });
      ctx.draw(sv('path', { d: a.shaft2, class: 'lrt-line2' }, svg), { delay: t0 + 200, duration: 560, soft: true });
      a.heads.forEach((d, k) => ctx.draw(sv('path', { d, class: 'lrt-line' }, svg), { delay: t0 + 700 + k * 70, duration: 130 }));
      ctx.draw(sv('path', { d: ring(it.btn.cx, it.btn.cy, 16, rand, 2.35), class: 'lrt-ring' }, svg), { delay: t0 + 800, duration: 360 });
      end = t0 + 1160;
    });
    ctx.foot(bottom + 12, end + 100);
    return end + 360;
  };

  // ================= 第 2、3 頁：AI 搜尋三步驟、手動新增 =================
  // 有目標按鈕（空白狀態的 AI 搜尋／手動新增）且放得下 → 畫箭頭指過去；否則（老使用者「重新導覽」、平板／桌面、太矮）→ 純文字卡片並註明位置
  function guide(ctx, cfg) {
    const { root, svg, rand, W, bounds: B } = ctx;
    root.classList.add('dark-scrim');
    el('div', 'lrt-wash', root);   // 第二段起暗幕直接存在，換頁時不閃
    const tb = document.getElementById(cfg.targetId);
    let tr = null;
    if (tb && !tb.closest('[hidden]')) { const r = tb.getBoundingClientRect(); if (r.width > 0 && r.top >= B.top + 4 && r.bottom <= B.bottom - 4) tr = r; }
    const wide = W > 700 && ctx.H < 520;
    const cw = Math.min(W - 32, wide ? 520 : 372);
    const card = el('div', 'lrt-note a lrt-guide', root); card.style.width = cw + 'px'; card.dataset.stage = cfg.id;
    card.style.setProperty('--rot', ((rand() - .5) * 1.6).toFixed(2) + 'deg');
    const html = plain => `<h3>${esc(cfg.title)}</h3>`
      + (cfg.steps ? `<ol>${cfg.steps.map((s, i) => `<li><i class="n">${i + 1}</i><span>${esc(s)}</span></li>`).join('')}</ol>` : `<p class="body">${esc(cfg.text)}</p>`)
      + (plain && wide && cfg.tip ? `<p class="tip">${esc(t('tour.tipWhere', { tip: cfg.tip, place: cfg.where }))}</p>` : (cfg.tip ? `<p class="tip">${esc(cfg.tip)}</p>` : '') + (plain ? `<p class="where">${esc(t('tour.where', { place: cfg.where }))}</p>` : ''));
    const left = Math.max(16, (W - cw) / 2);
    card.style.left = f(left) + 'px';
    // 版面決定：箭頭模式放得下就用，放不下先縮小字級，還是放不下才改純文字
    let mode = 'plain', top = wide ? B.top + 6 : B.top + 14;
    const room = () => cfg.side === 'above' ? tr.top - 24 : B.bottom - 56;   // 卡片底端不得低於此
    if (tr) {
      for (const compact of [false, true]) {
        card.classList.toggle('compact', compact); card.innerHTML = html(false);
        const y = cfg.side === 'above' ? B.top + 4 : tr.bottom + 34;
        if (y + card.offsetHeight <= room()) { mode = 'arrow'; top = y; break; }
      }
    }
    if (mode === 'plain') {
      card.classList.toggle('compact', wide); card.innerHTML = html(true);
      if (card.offsetHeight > B.bottom - 56 - top) { card.classList.add('compact'); card.innerHTML = html(true); }
      // 空白狀態還在畫面上（指不到按鈕時）：純文字卡片改放在空白狀態下方，不蓋住它的四顆按鈕
      const es = document.getElementById('emptyState');
      if (es && !es.hidden) { const r = es.getBoundingClientRect(); if (r.width > 0 && r.bottom + 16 + card.offsetHeight <= B.bottom - 56) top = r.bottom + 16; }
    }
    card.style.top = f(top) + 'px';
    card.dataset.mode = mode;
    const ch = card.offsetHeight, cr = left + cw;
    // 動畫：便條 → 標題底線 → 步驟逐一（數字圈跟著畫）→ 箭頭 → 目標橢圓框 → 按鈕列
    let at = 200;
    ctx.fade(card, { delay: 80, duration: 280, y: 8 });
    const h3 = card.querySelector('h3');
    const cs = sv('svg', { class: 'lrt-cardsvg', 'aria-hidden': 'true' }, card);   // 卡片內的手繪裝飾要畫在卡片裡（卡片底色會蓋住外層線條）
    const wob = (x0, x1, y) => { const p = []; for (let i = 0; i <= 8; i++) p.push({ x: x0 + (x1 - x0) * i / 8, y: y + Math.sin(i * 1.7 + rand() * 2) * 1.4 + jit(rand, .6) }); return smooth(p); };
    const hp = rel(h3, card);
    ctx.draw(sv('path', { d: wob(hp.x - 2, hp.x + h3.offsetWidth + 6, hp.y + h3.offsetHeight + 2), class: 'lrt-line' }, cs), { delay: at + 120, duration: 360 });
    at += 520;
    const lis = card.querySelectorAll('li');
    lis.forEach((li, i) => {
      const n = li.querySelector('.n'), p = rel(n, card);
      ctx.fade(li, { delay: at + i * 320, duration: 240, y: 5, scale: 1 });
      ctx.draw(sv('path', { d: ring(p.x + n.offsetWidth / 2, p.y + n.offsetHeight / 2, n.offsetWidth / 2 - 3.2, rand, 2.4), class: 'lrt-ring' }, cs), { delay: at + i * 320 + 120, duration: 320 });
    });
    const after = lis.length ? lis.length * 320 : 0;
    card.querySelectorAll('.body,.tip,.where').forEach((p, i) => ctx.fade(p, { delay: at + after + i * 160, duration: 240, y: 4, scale: 1 }));
    at += (lis.length ? after : 320) + 200;
    if (mode === 'arrow') {
      const rx = tr.width / 2 + 8, ry = tr.height / 2 + 6, tcx = tr.left + tr.width / 2, tcy = tr.top + tr.height / 2;
      const ax = Math.min(Math.max(tcx, left + 36), cr - 36);
      const a = cfg.side === 'above'
        ? arrow({ x: ax, y: top + ch - 2 }, { x: tcx, y: tcy - ry - 3 }, rand, { mode: 'vert', c1dx: (tcx - ax) * .3, c2dx: -4 })
        : arrow({ x: ax, y: top + 2 }, { x: tcx, y: tcy + ry + 3 }, rand, { mode: 'vert', c1dx: (tcx - ax) * .3, c2dx: -4 });
      ctx.draw(sv('path', { d: a.shaft, class: 'lrt-line' }, svg), { delay: at, duration: 520 });
      ctx.draw(sv('path', { d: a.shaft2, class: 'lrt-line2' }, svg), { delay: at + 40, duration: 520, soft: true });
      a.heads.forEach((d, k) => ctx.draw(sv('path', { d, class: 'lrt-line' }, svg), { delay: at + 480 + k * 70, duration: 120 }));
      ctx.draw(sv('path', { d: oval(tcx, tcy, rx, ry, rand), class: 'lrt-ring' }, svg), { delay: at + 640, duration: 420 });
      at += 1100;
    }
    ctx.foot(top + ch + 12, at + 80);
    return at + 340;
  }
  stagesImpl.a2a = ctx => guide(ctx, { id: 'a2a', title: t('aiImport.search'), targetId: 'btnEmptyAi', side: 'above', where: t('tour.ai.where'),
    steps: aiSteps(), tip: t('tour.ai.tip') });
  stagesImpl.a2b = ctx => guide(ctx, { id: 'a2b', title: t('empty.add'), targetId: 'btnEmptyAdd', side: 'below', where: t('tour.add.where'),
    text: t('tour.add.body') });

  // ================= 設定導覽（第一次進設定，所有人都看；7 頁，每頁圈住一格並用一句話說明）=================
  // 做在設定視窗裡（dialog 的子元素），不需要處理最上層（top layer）疊放，舊版 iOS 也能用。
  // 只有最後一頁按「知道了」才算看過（lr.settingsTipDone）；按設定的「關閉」或 Esc 離開則下次進設定從第 1 頁再看。
  const setPages = () => [
    { id: 'btnLang', title: t('settings.lang.aria'), text: t('settingsTour.lang.body') },
    { id: 'btnGroupPick', title: t('settings.groups'), text: t('settingsTour.groups.body') },
    { id: 'btnManage', title: t('settings.manage'), text: t('settingsTour.manage.body') },
    { id: 'btnInstall', title: t('settings.install'), text: t('settingsTour.install.body') },
    { id: 'btnAiImport', title: t('aiImport.search'), steps: aiSteps(), tip: t('tour.ai.tip') },
    { id: 'btnReset', title: t('settings.reset'), text: t('settingsTour.reset.body') },
    { id: 'btnBackup', title: t('settings.backup'), text: t('settingsTour.backup.body') },
  ];
  let hint = null;
  function hintCleanup() { if (!hint) return; hint.ctx.anims.forEach(a => { try { a.cancel(); } catch { /* */ } }); hint.root.remove(); hint = null; }
  function hintPages() {   // 只列出目前看得到的格子（例如已安裝成 App 時「加入主畫面」不顯示）
    return setPages().filter(p => { const e = document.getElementById(p.id); return e && !e.closest('[hidden]') && e.offsetWidth > 0; });
  }
  function hintRender(pages, i) {
    const dlg = document.getElementById('dlgSettings'); if (!dlg || !dlg.open) return;
    const prev = hint; if (prev) { prev.ctx.anims.forEach(a => { try { a.cancel(); } catch { /* */ } }); prev.root.remove(); }
    const pg = pages[i], tile = document.getElementById(pg.id), last = i === pages.length - 1;
    const ctx = { anim: true, reduce: reduced(), anims: [] }, rand = rng(20261202 + i);
    const root = el('div', 'lrt-sh', dlg); root.setAttribute('role', 'note'); root.setAttribute('aria-label', t('settingsTour.aria'));
    root.dataset.page = i + 1; root.dataset.total = pages.length; root.dataset.target = pg.id;
    const svg = sv('svg', { class: 'lrt-svg', 'aria-hidden': 'true' }, root);
    const card = el('div', 'lrt-note a lrt-guide compact', root);
    card.style.setProperty('--rot', ((rand() - .5) * 1.2).toFixed(2) + 'deg');
    card.innerHTML = `<h3>${esc(pg.title)}</h3>`
      + (pg.steps ? `<ol>${pg.steps.map((s, k) => `<li><i class="n">${k + 1}</i><span>${esc(s)}</span></li>`).join('')}</ol>` : `<p class="body">${esc(pg.text)}</p>`)
      + (pg.tip ? `<p class="tip">${esc(pg.tip)}</p>` : '')
      + `<div class="lrt-shfoot"><span class="cnt">${i + 1} / ${pages.length}</span><button type="button" class="lrt-ok">${esc(t(last ? 'common.gotIt' : 'common.next'))}</button></div>`;
    const w = dlg.clientWidth; card.style.left = '12px'; card.style.width = (w - 24) + 'px';
    const ch = card.offsetHeight, tp = rel(tile, dlg), tw = tile.offsetWidth, th = tile.offsetHeight, GAP = 30;
    // 位置：上方放得下就放上方（箭頭由上往下），否則放下方（箭頭由下往上），再不行就貼視窗頂端不畫箭頭
    let top = 8, mode = 'none';
    if (tp.y - GAP - ch >= 8) { top = tp.y - GAP - ch; mode = 'above'; }
    else if (tp.y + th + GAP + ch <= dlg.scrollHeight - 8) { top = tp.y + th + GAP; mode = 'below'; }
    card.style.top = f(top) + 'px'; card.dataset.mode = mode;
    const dr = (p, o) => draw(ctx, p, o), fd = (e, o) => fade(ctx, e, o);
    fd(card, { delay: 40, duration: 260, y: 8 });
    const cs = sv('svg', { class: 'lrt-cardsvg', 'aria-hidden': 'true' }, card);
    const h3 = card.querySelector('h3'), hp = rel(h3, card), wob = [];
    for (let k = 0; k <= 8; k++) wob.push({ x: hp.x - 2 + (h3.offsetWidth + 8) * k / 8, y: hp.y + h3.offsetHeight + 2 + Math.sin(k * 1.7 + rand() * 2) * 1.4 });
    dr(sv('path', { d: smooth(wob), class: 'lrt-line' }, cs), { delay: 160, duration: 300 });
    let at = 480;
    card.querySelectorAll('li').forEach((li, k) => {
      const n = li.querySelector('.n'), p = rel(n, card);
      fd(li, { delay: at + k * 280, duration: 220, y: 5, scale: 1 });
      dr(sv('path', { d: ring(p.x + n.offsetWidth / 2, p.y + n.offsetHeight / 2, n.offsetWidth / 2 - 3.2, rand, 2.4), class: 'lrt-ring' }, cs), { delay: at + k * 280 + 100, duration: 280 });
    });
    const steps = card.querySelectorAll('li').length;
    card.querySelectorAll('.body').forEach(p => fd(p, { delay: 380, duration: 240, y: 4, scale: 1 }));
    at += steps ? steps * 280 + 120 : 360;
    if (mode !== 'none') {
      const cx = tp.x + tw / 2, cy = tp.y + th / 2, rx = tw / 2 + 4, ry = th / 2 + 3, left = 12, right = 12 + (w - 24);
      const ax = Math.min(Math.max(cx, left + 36), right - 36);
      const a = mode === 'above'
        ? arrow({ x: ax, y: top + ch - 2 }, { x: cx, y: cy - ry - 3 }, rand, { mode: 'vert', c1dx: (cx - ax) * .3, c2dx: -3 })
        : arrow({ x: ax, y: top + 2 }, { x: cx, y: cy + ry + 3 }, rand, { mode: 'vert', c1dx: (cx - ax) * .3, c2dx: -3 });
      dr(sv('path', { d: a.shaft, class: 'lrt-line' }, svg), { delay: at, duration: 360 });
      dr(sv('path', { d: a.shaft2, class: 'lrt-line2' }, svg), { delay: at + 30, duration: 360, soft: true });
      a.heads.forEach((d, k) => dr(sv('path', { d, class: 'lrt-line' }, svg), { delay: at + 330 + k * 60, duration: 120 }));
      dr(sv('path', { d: oval(cx, cy, rx, ry, rand, mode === 'above' ? -Math.PI / 2 : Math.PI / 2), class: 'lrt-ring' }, svg), { delay: at + 460, duration: 340 });
      at += 820;
    }
    fd(card.querySelector('.lrt-shfoot'), { delay: Math.max(300, at - 500), duration: 220, y: 0, scale: 1 });
    card.querySelector('.lrt-ok').addEventListener('click', () => { if (last) { setFlag(SET_KEY); hintCleanup(); } else hintRender(pages, i + 1); });
    hint = { root, ctx, i };
    root.dataset.phase = ctx.reduce ? 'done' : 'playing';
    setTimeout(() => { if (hint && hint.root === root) root.dataset.phase = 'done'; }, ctx.reduce ? 800 : at + 300);
    // 視窗需要捲動時（橫向、小螢幕）：把說明卡與被圈的格子都捲進可見範圍
    const topEdge = Math.min(top, tp.y) - 12; if (dlg.scrollHeight > dlg.clientHeight) dlg.scrollTop = Math.max(0, topEdge);
  }
  function hintShow() {
    const dlg = document.getElementById('dlgSettings');
    if (hint || !dlg || !dlg.open || (cur && !cur.closing) || !getFlag(DONE_KEY) || getFlag(SET_KEY)) return;
    const pages = hintPages(); if (pages.length) hintRender(pages, 0);
  }

  // ================= 啟動 =================
  function init() {
    const dlgS = document.getElementById('dlgSettings');
    if (dlgS) new MutationObserver(() => { if (dlgS.open) setTimeout(hintShow, 350); else hintCleanup(); }).observe(dlgS, { attributes: true, attributeFilter: ['open'] });
    const rb = document.getElementById('btnTourRestart');   // 「？」說明視窗內的「重新導覽」：永遠完整 3 頁，不寫旗標
    if (rb) rb.addEventListener('click', () => { const d = document.getElementById('dlgIntro'); if (d && d.open) d.close(); try { localStorage.removeItem(SET_KEY); } catch { /* */ } setTimeout(() => start({ force: true, replay: true }), 260); });   // 重新導覽也讓設定導覽在下次進設定時重看
    const q = new URLSearchParams(location.search).get('tour');   // 診斷網址
    const tk = q === null ? null : q.split(',');
    const go = () => {
      if (document.querySelector('dialog[open]')) return;
      if (tk) {
        if (tk.includes('hint')) { const b = document.getElementById('btnSettings'); if (b) b.click(); return; }
        const n = tk.find(x => x === '2' || x === '3');
        start({ force: true, replay: tk.includes('replay'), idx: n ? Number(n) - 1 : 0 });
      } else start({});
    };
    const ready = () => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(go, 500)));
    (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(() => { if (document.readyState === 'complete') ready(); else addEventListener('load', ready, { once: true }); });
  }

  window.LRTour = { start, advance, dismiss, state: () => ({ active: !!cur && !cur.closing, stage: cur && cur.stages[cur.idx], stages: cur && cur.stages, phase: cur && cur.root && cur.root.dataset.phase, total: cur && cur.total }) };
  init();
})();
