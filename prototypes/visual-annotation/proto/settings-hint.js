/* 設定內的 AI 搜尋提示（給已有電台的老使用者，以及第二段被跳過的人）：
   第一次打開設定時，在設定視窗內蓋一張手繪便條（AI 搜尋三步驟＋類別提醒），用彎曲箭頭與橢圓框指向「AI 搜尋」；
   按「知道了」就不再顯示；按「關閉」離開設定而沒按「知道了」，下次進設定還會提示。
   做在設定視窗裡（dialog 的子元素），不需要處理最上層（top layer）疊放，舊版 iOS 也能用。 */
(() => {
  const U = LRTour.util, dlg = document.getElementById('dlgSettings');
  if (!dlg) return;
  let cur = null;
  const rel = (e, top) => { let x = 0, y = 0; for (let p = e; p && p !== top; p = p.offsetParent) { x += p.offsetLeft; y += p.offsetTop; } return { x, y }; };

  function cleanup() { if (!cur) return; cur.ctx.anims.forEach(a => { try { a.cancel(); } catch { /* */ } }); cur.root.remove(); cur = null; }

  function show() {
    if (cur || !dlg.open || LRTour.state().active || !LRTour.isDone() || LRTour.aiTipDone()) return;
    const tile = document.getElementById('btnAiImport'); if (!tile) return;
    const ctx = { anim: true, reduce: U.reduced(), anims: [] }, rand = U.rng(20261202);
    const root = U.el('div', 'lrt-sh', dlg); root.setAttribute('role', 'note'); root.setAttribute('aria-label', 'AI 搜尋說明');
    const svg = U.sv('svg', { class: 'lrt-svg', 'aria-hidden': 'true' }, root);
    const card = U.el('div', 'lrt-note a lrt-guide compact', root);
    card.style.setProperty('--rot', '-.5deg');
    card.innerHTML = '<h3>AI 搜尋</h3><ol><li><i class="n">1</i><span>輸入主題</span></li><li><i class="n">2</i><span>複製提示詞，貼到其他對話 AI 進行搜尋</span></li><li><i class="n">3</i><span>複製貼上結果，完成匯入</span></li></ol>'
      + '<div class="lrt-shfoot"><p class="tip">提醒：類別可以自己新增</p><button type="button" class="lrt-ok">知道了</button></div>';
    const w = dlg.clientWidth; card.style.left = '12px'; card.style.top = '8px'; card.style.width = (w - 24) + 'px';
    const ch = card.offsetHeight, tp = rel(tile, dlg), tw = tile.offsetWidth, th = tile.offsetHeight;
    const draw = (p, o) => U.draw(ctx, p, o), fade = (e, o) => U.fade(ctx, e, o);
    fade(card, { delay: 40, duration: 280, y: 8 });
    // 卡片內的手繪裝飾（畫在卡片裡，避免被卡片底色蓋住）
    const cs = U.sv('svg', { class: 'lrt-cardsvg', 'aria-hidden': 'true' }, card);
    const h3 = card.querySelector('h3'), hp = rel(h3, card), wob = [];
    for (let i = 0; i <= 8; i++) wob.push({ x: hp.x - 2 + (h3.offsetWidth + 8) * i / 8, y: hp.y + h3.offsetHeight + 2 + Math.sin(i * 1.7 + rand() * 2) * 1.4 });
    draw(U.sv('path', { d: U.smooth(wob), class: 'lrt-line' }, cs), { delay: 200, duration: 340 });
    card.querySelectorAll('li').forEach((li, i) => {
      const n = li.querySelector('.n'), p = rel(n, card);
      fade(li, { delay: 520 + i * 300, duration: 240, y: 5, scale: 1 });
      draw(U.sv('path', { d: U.ring(p.x + n.offsetWidth / 2, p.y + n.offsetHeight / 2, n.offsetWidth / 2 - 3.2, rand, 2.4), class: 'lrt-ring' }, cs), { delay: 640 + i * 300, duration: 300 });
    });
        // 箭頭＋橢圓框指向「AI 搜尋」
    let end = 1700;
    if (tp.y - (8 + ch) >= 22) {
      const cx = tp.x + tw / 2, cy = tp.y + th / 2, rx = tw / 2 + 4, ry = th / 2 + 3;
      const gx = tp.x - 4;   // 兩欄之間的縫：箭頭沿縫往下，再從左側橫向指進「AI 搜尋」，不壓到上方「電台管理」的文字
      const a = U.arrow({ x: gx, y: 8 + ch - 2 }, { x: tp.x - 7, y: cy }, rand, { mode: 'side', dx: 22 });
      draw(U.sv('path', { d: a.shaft, class: 'lrt-line' }, svg), { delay: 1500, duration: 460 });
      draw(U.sv('path', { d: a.shaft2, class: 'lrt-line2' }, svg), { delay: 1540, duration: 460, soft: true });
      a.heads.forEach((d, k) => draw(U.sv('path', { d, class: 'lrt-line' }, svg), { delay: 1930 + k * 70, duration: 120 }));
      draw(U.sv('path', { d: U.oval(cx, cy, rx, ry, rand, Math.PI), class: 'lrt-ring' }, svg), { delay: 2080, duration: 380 });
      end = 2500;
    }
    fade(card.querySelector('.lrt-shfoot'), { delay: 1480, duration: 240, y: 0, scale: 1 });
    card.querySelector('.lrt-ok').addEventListener('click', () => { LRTour.setAiTipDone(); cleanup(); });
    cur = { root, ctx }; root.dataset.phase = ctx.reduce ? 'done' : 'playing';
    setTimeout(() => { if (cur && cur.root === root) root.dataset.phase = 'done'; }, (ctx.reduce ? 900 : end + 300));
  }

  new MutationObserver(() => { if (dlg.open) setTimeout(show, 350); else cleanup(); }).observe(dlg, { attributes: true, attributeFilter: ['open'] });
})();
