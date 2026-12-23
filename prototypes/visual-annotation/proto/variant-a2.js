/* 方案 A 第二段：AI 搜尋三步驟、手動新增。延續手繪便條語言（略斜的便條、手繪數字圈、手繪底線、彎曲箭頭＋橢圓框）。
   有目標按鈕（空白狀態的 AI 搜尋／手動新增）且放得下 → 畫箭頭指過去；否則（老使用者「重新導覽」、橫向、太矮）→ 純文字卡片並註明位置。 */
(() => {
  const U = LRTour.util;

  // 元素相對卡片左上角的位置（沿 offsetParent 累加；不受動畫中的 transform 影響）
  const rel = (e, card) => { let x = 0, y = 0; for (let p = e; p && p !== card; p = p.offsetParent) { x += p.offsetLeft; y += p.offsetTop; } return { x, y }; };

  function guide(ctx, cfg) {
    const { root, svg, rand, W, bounds: B } = ctx, f = U.f;
    root.classList.add('dark-scrim');
    U.el('div', 'lrt-wash', root);   // 第二段起暗幕直接存在，換頁時不閃
    // 目標按鈕是否可指（存在、可見、完整在可用區內）
    const tb = document.getElementById(cfg.targetId);
    let tr = null;
    if (tb && !tb.closest('[hidden]')) { const r = tb.getBoundingClientRect(); if (r.width > 0 && r.top >= B.top + 4 && r.bottom <= B.bottom - 4) tr = r; }

    const wide = W > 700 && ctx.H < 520;
    const cw = Math.min(W - 32, wide ? 520 : 372);
    const card = U.el('div', 'lrt-note a lrt-guide', root); card.style.width = cw + 'px'; card.dataset.stage = cfg.id;
    card.style.setProperty('--rot', ((rand() - .5) * 1.6).toFixed(2) + 'deg');
    const html = plain => `<h3>${cfg.title}</h3>`
      + (cfg.steps ? `<ol>${cfg.steps.map((s, i) => `<li><i class="n">${i + 1}</i><span>${s}</span></li>`).join('')}</ol>` : `<p class="body">${cfg.text}</p>`)
      + (plain && wide && cfg.tip ? `<p class="tip">${cfg.tip}　·　位置：${cfg.where}</p>` : (cfg.tip ? `<p class="tip">${cfg.tip}</p>` : '') + (plain ? `<p class="where">位置：${cfg.where}</p>` : ''));
    const left = f(Math.max(16, (W - cw) / 2));
    card.style.left = left + 'px';

    // 版面決定：箭頭模式放得下就用，放不下先縮小字級，還是放不下才改純文字
    let mode = 'plain', top = wide ? B.top + 6 : B.top + 14;
    const room = () => cfg.side === 'above' ? tr.top - 24 : B.bottom - 56;   // 卡片底端不得低於此
    if (tr) {
      for (const compact of [false, true]) {
        card.classList.toggle('compact', compact); card.innerHTML = html(false);
        const h = card.offsetHeight;
        const t = cfg.side === 'above' ? B.top + 4 : tr.bottom + 34;
        if (t + h <= room()) { mode = 'arrow'; top = t; break; }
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
    const ch = card.offsetHeight, cx0 = (Number(left)), cr = cx0 + cw;

    // 動畫：便條 → 標題底線 → 步驟逐一（數字圈跟著畫）→ 箭頭 → 目標橢圓框 → 按鈕列
    let t = 200;
    ctx.fade(card, { delay: 80, duration: 280, y: 8 });
    const h3 = card.querySelector('h3');
    const cs = U.sv('svg', { class: 'lrt-cardsvg', 'aria-hidden': 'true' }, card);   // 卡片內的手繪裝飾要畫在卡片裡（卡片底色會蓋住外層線條）
    const ul = [];
    const wob = (x0, x1, y) => { const p = []; for (let i = 0; i <= 8; i++) p.push({ x: x0 + (x1 - x0) * i / 8, y: y + Math.sin(i * 1.7 + rand() * 2) * 1.4 + U.jit(rand, .6) }); return U.smooth(p); };
    const under = U.sv('path', { d: (p => wob(p.x - 2, p.x + h3.offsetWidth + 6, p.y + h3.offsetHeight + 2))(rel(h3, card)), class: 'lrt-line' }, cs);
    ctx.draw(under, { delay: t + 120, duration: 360 });
    t += 520;
    card.querySelectorAll('li').forEach((li, i) => {
      const n = li.querySelector('.n');
      ctx.fade(li, { delay: t + i * 320, duration: 240, y: 5, scale: 1 });
      const ring = U.sv('path', { d: (p => U.ring(p.x + n.offsetWidth / 2, p.y + n.offsetHeight / 2, n.offsetWidth / 2 - 3.2, rand, 2.4))(rel(n, card)), class: 'lrt-ring' }, cs);
      ctx.draw(ring, { delay: t + i * 320 + 120, duration: 320 });
      ul.push(i);
    });
    card.querySelectorAll('.body,.tip,.where').forEach((p, i) => ctx.fade(p, { delay: t + (card.querySelector('ol') ? ul.length * 320 : 0) + i * 160, duration: 240, y: 4, scale: 1 }));
    t += (card.querySelector('ol') ? ul.length * 320 : 320) + 200;

    if (mode === 'arrow') {
      const rx = tr.width / 2 + 8, ry = tr.height / 2 + 6, tcx = tr.left + tr.width / 2, tcy = tr.top + tr.height / 2;
      const ax = Math.min(Math.max(tcx, cx0 + 36), cr - 36);
      const a = cfg.side === 'above'
        ? U.arrow({ x: ax, y: top + ch - 2 }, { x: tcx, y: tcy - ry - 3 }, rand, { mode: 'vert', c1dx: (tcx - ax) * .3, c2dx: -4 })
        : U.arrow({ x: ax, y: top + 2 }, { x: tcx, y: tcy + ry + 3 }, rand, { mode: 'vert', c1dx: (tcx - ax) * .3, c2dx: -4 });
      ctx.draw(U.sv('path', { d: a.shaft, class: 'lrt-line' }, svg), { delay: t, duration: 520 });
      ctx.draw(U.sv('path', { d: a.shaft2, class: 'lrt-line2' }, svg), { delay: t + 40, duration: 520, soft: true });
      a.heads.forEach((d, k) => ctx.draw(U.sv('path', { d, class: 'lrt-line' }, svg), { delay: t + 480 + k * 70, duration: 120 }));
      ctx.draw(U.sv('path', { d: U.oval(tcx, tcy, rx, ry, rand), class: 'lrt-ring' }, svg), { delay: t + 640, duration: 420 });
      t += 1100;
    }
    ctx.foot(top + ch + 12, t + 80);
    return t + 340;
  }

  LRTour.register('a2a', ctx => guide(ctx, {
    id: 'a2a', title: 'AI 搜尋', targetId: 'btnEmptyAi', side: 'above', where: '設定 → AI 搜尋',
    steps: ['輸入主題', '複製提示詞，貼到其他對話 AI 進行搜尋', '複製貼上結果，完成匯入'],
    tip: '提醒：類別可以自己新增',
  }));
  LRTour.register('a2b', ctx => guide(ctx, {
    id: 'a2b', title: '手動新增', targetId: 'btnEmptyAdd', side: 'below', where: '畫面底部「＋ 新增電台」',
    text: '直接輸入電台名稱和網址，就能手動新增電台。',
  }));
})();
