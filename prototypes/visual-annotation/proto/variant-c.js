/* 方案 C「括號＋註解卡」：一條手繪大括號把右上四顆按鈕括起來，括號尖端接一條短箭頭到註解卡；
   卡片 2×2，每格附該按鈕的圖示，靠圖示對應。動畫最少、最安靜。 */
LRTour.register('c', ctx => {
  const { targets: T, bounds: B, root, svg, rand, W } = ctx;
  root.classList.add('dark-scrim');
  const j = () => ctx.jit(rand, .9);
  const x0 = Math.min(...T.map(t => t.rect.left)) + 3, x1 = Math.max(...T.map(t => t.rect.right)) - 3;
  const yb = Math.max(...T.map(t => t.rect.bottom)) + 1, xm = (x0 + x1) / 2, f = ctx.f;
  const mid = (a, b, k) => a + (b - a) * k;
  const mk = () => `M${f(x0)} ${f(yb)} C${f(x0)} ${f(yb + 7)} ${f(x0 + 5)} ${f(yb + 10 + j())} ${f(x0 + 13)} ${f(yb + 10 + j())}`
    + ` C${f(mid(x0 + 13, xm - 14, .3))} ${f(yb + 10 + j())} ${f(mid(x0 + 13, xm - 14, .7))} ${f(yb + 10 + j())} ${f(xm - 14)} ${f(yb + 10)}`
    + ` C${f(xm - 7)} ${f(yb + 10)} ${f(xm - 3)} ${f(yb + 14)} ${f(xm)} ${f(yb + 21)}`
    + ` C${f(xm + 3)} ${f(yb + 14)} ${f(xm + 7)} ${f(yb + 10)} ${f(xm + 14)} ${f(yb + 10)}`
    + ` C${f(mid(xm + 14, x1 - 13, .3))} ${f(yb + 10 + j())} ${f(mid(xm + 14, x1 - 13, .7))} ${f(yb + 10 + j())} ${f(x1 - 13)} ${f(yb + 10 + j())}`
    + ` C${f(x1 - 5)} ${f(yb + 10)} ${f(x1)} ${f(yb + 7)} ${f(x1)} ${f(yb)}`;
  const d = mk(), d2 = mk();   // 第二筆是另一組抖動，不用靜態位移
  const wash = ctx.el('div', 'lrt-wash', root); ctx.fade(wash, { duration: 300, y: 0, scale: 1 });
  const brace = ctx.sv('path', { d, class: 'lrt-line' }, svg);
  ctx.draw(brace, { delay: 320, duration: 700 });
  ctx.draw(ctx.sv('path', { d: d2, class: 'lrt-line2' }, svg), { delay: 360, duration: 700, soft: true });
  // 註解卡
  const cw = Math.min(W - 32, 372), cardTop = yb + 21 + 30;
  const cardLeft = Math.max(16, B.right + 6 - cw);
  const card = ctx.el('div', 'lrt-card', root); card.style.width = cw + 'px';
  card.innerHTML = '<div class="lrt-grid">' + T.map(t => `<div class="lrt-cell">${t.icon}<div><b>${t.title}</b><span>${t.sub}</span></div></div>`).join('') + '</div>';
  card.querySelectorAll('svg').forEach(s => { s.setAttribute('width', 24); s.setAttribute('height', 24); });
  card.style.left = f(cardLeft) + 'px'; card.style.top = f(cardTop) + 'px';
  ctx.fade(card, { delay: 1150, duration: 320, y: 8 });
  card.querySelectorAll('.lrt-cell').forEach((c, i) => ctx.fade(c, { delay: 1250 + i * 70, duration: 240, y: 4, scale: 1 }));
  // 括號尖端到註解卡的短箭頭
  const ax = Math.min(Math.max(xm - 16, cardLeft + 20), cardLeft + cw - 20);
  const a = ctx.arrow({ x: ax, y: cardTop - 2 }, { x: xm, y: yb + 25 }, rand, { c1k: .8, c2k: .5 });
  ctx.draw(ctx.sv('path', { d: a.shaft, class: 'lrt-line' }, svg), { delay: 950, duration: 360 });
  a.heads.forEach((dd, k) => ctx.draw(ctx.sv('path', { d: dd, class: 'lrt-line' }, svg), { delay: 1290 + k * 70, duration: 120 }));
  const end = 1250 + 3 * 70 + 260;
  ctx.foot(cardTop + card.offsetHeight + 12, end + 80);
  return end + 340;
});
