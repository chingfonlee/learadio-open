/* 方案 B「聚光燈＋編號」：背景壓暗，只留四顆按鈕所在的膠囊亮著；膠囊外圍一圈手繪筆觸，按鈕下方標 1～4，
   下方一張卡片依序說明，再用一條手繪彎曲箭頭把卡片接回膠囊。橫向或很矮時卡片改兩欄。 */
LRTour.register('b', ctx => {
  const { targets: T, bounds: B, root, svg, rand, W, H } = ctx;
  root.classList.add('dark-scrim');
  const L = Math.min(...T.map(t => t.rect.left)) - 5, R = Math.max(...T.map(t => t.rect.right)) + 5;
  const top = Math.min(...T.map(t => t.rect.top)) - 1, bot = Math.max(...T.map(t => t.rect.bottom)) + 1, hh = bot - top;
  // 暗幕＋膠囊洞
  const id = 'lrtm' + Math.random().toString(36).slice(2, 7);
  const mask = ctx.sv('mask', { id }, ctx.sv('defs', {}, svg));
  ctx.sv('rect', { x: 0, y: 0, width: W, height: H, fill: '#fff' }, mask);
  ctx.sv('rect', { x: L, y: top, width: R - L, height: hh, rx: hh / 2, fill: '#000' }, mask);
  const scrim = ctx.sv('rect', { x: 0, y: 0, width: W, height: H, fill: 'rgba(28,20,14,.58)', mask: `url(#${id})` }, svg);
  ctx.fade(scrim, { delay: 0, duration: 320, y: 0, scale: 1 });
  // 手繪膠囊外框：沿膠囊邊取點、加抖動、從左下起繞一圈多一點
  const pts = [], rad = hh / 2 + 3, cxL = L + hh / 2, cxR = R - hh / 2, cy = (top + bot) / 2;
  const N = 26;
  for (let i = 0; i <= N; i++) {
    const t = i / N * 1.05, u = (t % 1) * 4;   // 0~4：下邊→右半圓→上邊→左半圓
    let x, y;
    const bottomLen = cxR - cxL;
    const per = 2 * bottomLen + 2 * Math.PI * rad, s = (t * per);
    if (s < bottomLen) { x = cxL + s; y = cy + rad; }
    else if (s < bottomLen + Math.PI * rad) { const a = Math.PI / 2 - (s - bottomLen) / rad; x = cxR + Math.cos(a) * rad; y = cy + Math.sin(a) * rad; }
    else if (s < 2 * bottomLen + Math.PI * rad) { x = cxR - (s - bottomLen - Math.PI * rad); y = cy - rad; }
    else { const a = -Math.PI / 2 - (s - 2 * bottomLen - Math.PI * rad) / rad; x = cxL + Math.cos(a) * rad; y = cy + Math.sin(a) * rad; }
    pts.push({ x: x + ctx.jit(rand, 1), y: y + ctx.jit(rand, 1) + (i / N) * 1.2 });
  }
  const frame = ctx.sv('path', { d: ctx.smooth(pts), class: 'lrt-ring w' }, svg);
  ctx.draw(frame, { delay: 280, duration: 900 });
  // 編號
  const badgeY = bot + 21;
  T.forEach((t, i) => {
    const b = ctx.el('div', 'lrt-badge', root); b.textContent = i + 1;
    b.style.left = ctx.f(t.cx - 11) + 'px'; b.style.top = ctx.f(badgeY - 11) + 'px';
    ctx.fade(b, { delay: 700 + i * 90, duration: 240, y: 5 });
  });
  // 卡片
  const wide = ctx.availH < 330 || W > 700 && H < 520;
  const cw = Math.min(W - 32, wide ? 560 : 372);
  const card = ctx.el('div', 'lrt-card', root); card.style.width = cw + 'px';
  card.innerHTML = '<p class="lrt-cardhead">右上角的四顆按鈕</p>' +
    (wide ? '<div class="lrt-grid">' : '<div>') +
    T.map((t, i) => `<div class="lrt-row"><i class="lrt-badge">${i + 1}</i><div><b>${t.title}</b><span>${t.sub}</span></div></div>`).join('') + '</div>';
  const cardTop = badgeY + 11 + 20;
  card.style.left = ctx.f(Math.max(16, B.right + 6 - cw)) + 'px'; card.style.top = ctx.f(cardTop) + 'px';
  ctx.fade(card, { delay: 1000, duration: 320, y: 8 });
  // 卡片接回膠囊的手繪箭頭（從卡片左上、向上再由左側橫向指進膠囊左下角）
  const ax = Math.max(16, B.right + 6 - cw) + 26, a = ctx.arrow({ x: ax, y: cardTop - 3 }, { x: L - 2, y: bot - 4 }, rand, { mode: 'side', dx: 26 });
  const wide2 = L - 2 - ax < 40;   // 空間太窄就不畫（避免擠成一團）
  let end = 1320;
  if (!wide2) {
    ctx.draw(ctx.sv('path', { d: a.shaft, class: 'lrt-line w' }, svg), { delay: 1150, duration: 520 });
    a.heads.forEach((d, k) => ctx.draw(ctx.sv('path', { d, class: 'lrt-line w' }, svg), { delay: 1620 + k * 70, duration: 130 }));
    end = 1850;
  }
  ctx.foot(cardTop + card.offsetHeight + 12, end + 100, { right: (W - 16 - (Math.max(16, B.right + 6 - cw) + cw) >= 150) ? W - 16 : Math.max(16, B.right + 6 - cw) - 12, bottom: cardTop + card.offsetHeight });
  return end + 360;
});
