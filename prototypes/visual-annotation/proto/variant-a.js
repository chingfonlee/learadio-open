/* 方案 A「手繪便條」：每顆按鈕一張略斜的便條＋一條手繪彎曲箭頭＋筆圈。
   便條由上而下、箭頭由左而右「階梯」排列，保證箭頭彼此不交叉。 */
LRTour.register('a', ctx => {
  const { targets: T, bounds: B, root, svg, rand } = ctx;
  root.classList.add('dark-scrim'); ctx.fade(ctx.el('div', 'lrt-wash', root), { duration: 300, y: 0, scale: 1 });
  const compact = ctx.availH < 330 || ctx.W > 700 && ctx.H < 520;   // 橫向或很矮：便條改單行
  const gap = compact ? 5 : 6;
  const notes = T.map((t, i) => {
    const n = ctx.el('div', 'lrt-note a' + (compact ? ' one' : ''), root);
    n.innerHTML = `<b>${t.title}</b><span>${t.sub}</span>`;
    n.style.setProperty('--rot', ((rand() - .5) * 2.2).toFixed(2) + 'deg');
    return n;
  });
  const tipY = Math.max(...T.map(t => t.cy)) + 16;   // 箭尖落在筆圈左下，不是正下方（正下方會像氣球線）
  let y = tipY + (compact ? 12 : 20), bottom = y;
  const items = [];
  T.forEach((t, i) => {
    const n = notes[i], xr = t.cx - 40;
    n.style.maxWidth = Math.max(120, xr - B.left) + 'px';
    const w = n.offsetWidth, h = n.offsetHeight;
    n.style.left = ctx.f(xr - w) + 'px'; n.style.top = ctx.f(y) + 'px';
    items.push({ t, n, xr, mid: y + h / 2 });
    y += h + gap; bottom = y - gap;
  });
  let end = 0;
  items.forEach((it, i) => {
    const t0 = 300 + i * 430;
    ctx.fade(it.n, { delay: t0, duration: 280 });
    const a = ctx.arrow({ x: it.xr + 3, y: it.mid }, { x: it.t.cx - 15, y: tipY }, rand, { c2dx: -15 - (it.mid - tipY) * .07, c2k: .42, c1k: .82 });
    const p1 = ctx.sv('path', { d: a.shaft, class: 'lrt-line' }, svg);
    const p2 = ctx.sv('path', { d: a.shaft2, class: 'lrt-line2' }, svg);
    ctx.draw(p1, { delay: t0 + 160, duration: 560 });
    ctx.draw(p2, { delay: t0 + 200, duration: 560, soft: true });
    a.heads.forEach((d, k) => ctx.draw(ctx.sv('path', { d, class: 'lrt-line' }, svg), { delay: t0 + 700 + k * 70, duration: 130 }));
    const r = ctx.sv('path', { d: ctx.ring(it.t.cx, it.t.cy, 16, rand, 2.35), class: 'lrt-ring' }, svg);
    ctx.draw(r, { delay: t0 + 800, duration: 360 });
    end = t0 + 1160;
  });
  ctx.foot(bottom + 12, end + 100);
  return end + 360;
});
