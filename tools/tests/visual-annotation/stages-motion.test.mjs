// 第二段與設定提示的動畫品質驗收：node tools/tests/visual-annotation/stages-motion.test.mjs
// 讀取實際 Web Animations：無 linear、無重複、長度與整段時間、出場順序、同時動畫數、結束後像素完全靜止、降低動態只剩淡入。需要 LR_PW_DIR。
import { startEnv, newCtx, makeReporter } from './lib.mjs';

const R = makeReporter('stages-motion');
const env = await startEnv();

const ANIM = () => document.getAnimations().filter(a => a.effect && a.effect.target && !a.effect.target.closest('#bar')).map(a => {
  const t = a.effect.getTiming(), el = a.effect.target, cls = el.getAttribute('class') || '';
  return { tag: el.tagName.toLowerCase(), cls: cls.split(' ')[0], inCard: !!el.closest('.lrt-cardsvg'), li: el.tagName === 'LI', delay: t.delay, dur: t.duration, easing: t.easing, iter: t.iterations,
    props: [...new Set(a.effect.getKeyframes().flatMap(k => Object.keys(k)))].filter(k => !['offset', 'easing', 'composite', 'computedOffset'].includes(k)) };
});

function common(tag, an, maxEnd) {
  R.ok(an.length >= 6, `${tag} 讀到 ${an.length} 個動畫`);
  R.ok(an.every(a => a.easing !== 'linear'), `${tag} 沒有等速（linear）動畫：${[...new Set(an.map(a => a.easing))].join(' | ')}`);
  R.ok(an.every(a => a.iter === 1), `${tag} 沒有無限／重複動畫`);
  R.ok(an.every(a => a.dur >= 120 && a.dur <= 1000), `${tag} 單一動畫 120～1000ms（${Math.min(...an.map(a => a.dur))}～${Math.max(...an.map(a => a.dur))}）`);
  const end = Math.max(...an.map(a => a.delay + a.dur));
  R.ok(end >= 1200 && end <= maxEnd, `${tag} 整段 ${Math.round(end)}ms（1.2～${(maxEnd / 1000).toFixed(1)} 秒）`);
  const props = new Set(an.flatMap(a => a.props));
  R.ok([...props].every(p => ['opacity', 'transform', 'strokeDashoffset', 'stroke-dashoffset'].includes(p)), `${tag} 只動 opacity／transform／strokeDashoffset：${[...props].join(',')}`);
  let maxC = 0; for (let t = 0; t <= end; t += 20) maxC = Math.max(maxC, an.filter(a => a.delay <= t && t < a.delay + a.dur).length);
  R.ok(maxC <= 12, `${tag} 同一瞬間最多 ${maxC} 個動畫（≤ 12）`);
  return end;
}

// clipSel：只比對導覽自己的元素（設定視窗本身開啟後約 3 秒會自己改變畫面，與導覽無關；已實測沒有導覽時也會）
async function still(tag, page, doneSel, clipSel) {
  await page.waitForSelector(doneSel, { timeout: 10000 }); await page.waitForTimeout(600);
  const running = await page.evaluate(() => document.getAnimations().filter(a => a.playState === 'running' && a.effect.getTiming().iterations === 1).length);
  const shot = () => clipSel ? page.locator(clipSel).first().screenshot() : page.screenshot();
  // app 本身在載入後約 3 秒會自己改變畫面一次（已實測，與導覽無關）：連續最多比 6 次，只要出現一次「相隔 0.6 秒像素完全相同」就算靜止；導覽若持續晃動則永遠比不到相同，仍會失敗
  let s1, s2, tries = 0;
  do { s1 = await shot(); await page.waitForTimeout(600); s2 = await shot(); tries++; } while (!s1.equals(s2) && tries < 6);
  R.ok(running === 0, `${tag} 結束後沒有執行中的動畫（${running}）`);
  R.ok(s1.equals(s2), `${tag} 結束後連兩張截圖（相隔 0.6 秒）像素完全相同，沒有晃動／閃爍${tries > 1 ? `（第 ${tries} 次比對才相同，前面撞到 app 自己的畫面更新）` : ''}`);
}

try {
  for (const st of [2, 3]) {
    const tag = `[第${st}頁]`;
    let ctx = await newCtx(env, { w: 390, h: 844 }); let page = await ctx.newPage();
    await page.goto(env.base + `/?tour=force,${st}`); await page.waitForSelector('.lrt-root');
    const an = await page.evaluate(ANIM);
    const end = common(tag, an, 4200);
    const foot = an.filter(a => a.cls === 'lrt-foot').map(a => a.delay);
    R.ok(foot.length === 1 && foot[0] >= Math.max(...an.filter(a => a.cls !== 'lrt-foot').map(a => a.delay)), `${tag}「下一步／知道了」最後出現（delay ${foot[0]}）`);
    if (st === 2) {
      const under = an.find(a => a.inCard && a.cls === 'lrt-line');   // 便條本身的淡入很早（80ms）就結束，讀取時已不在清單內
      const lis = an.filter(a => a.li).map(a => a.delay), rings = an.filter(a => a.inCard && a.cls === 'lrt-ring').map(a => a.delay);
      const arrow = an.filter(a => !a.inCard && a.tag === 'path' && a.cls === 'lrt-line' && a.dur > 400).map(a => a.delay), oval = an.filter(a => !a.inCard && a.cls === 'lrt-ring').map(a => a.delay);
      R.ok(under && under.delay < lis[0], `${tag} 順序：標題底線 → 步驟（${under && under.delay} < ${lis[0]}）`);
      R.ok(lis.length === 3 && lis.every((d, i) => i === 0 || d > lis[i - 1]) && rings.every((d, i) => d > lis[i]), `${tag} 步驟 1→3 依序出現，數字圈跟在各步驟之後（${lis.join('/')} → 圈 ${rings.join('/')}）`);
      R.ok(arrow.length === 1 && oval.length === 1 && arrow[0] > Math.max(...lis) && oval[0] > arrow[0], `${tag} 步驟之後才畫箭頭，再圈住目標按鈕（箭頭 ${arrow[0]}、橢圓 ${oval[0]}）`);
    } else {
      const arrow = an.find(a => !a.inCard && a.tag === 'path' && a.cls === 'lrt-line' && a.dur > 400), oval = an.find(a => a.cls === 'lrt-ring');
      R.ok(arrow && oval && arrow.delay < oval.delay, `${tag} 順序：箭頭 → 橢圓框（${arrow && arrow.delay} < ${oval && oval.delay}）`);
    }
    await still(tag, page, '.lrt-root[data-phase=done]'); await ctx.close();
    // 降低動態
    ctx = await newCtx(env, { w: 390, h: 844, reduce: true }); page = await ctx.newPage();
    await page.goto(env.base + `/?tour=force,${st}`); await page.waitForSelector('.lrt-root');
    const rm = await page.evaluate(ANIM);
    R.ok(rm.length > 0 && rm.every(a => a.props.length === 1 && a.props[0] === 'opacity') && rm.every(a => a.dur <= 250), `${tag} reduce：全部只剩淡入、每個 ≤ 250ms`);
    R.ok(Math.max(...rm.map(a => a.delay + a.dur)) <= 1800, `${tag} reduce：整段 ${Math.round(Math.max(...rm.map(a => a.delay + a.dur)))}ms ≤ 1800ms`);
    await page.waitForSelector('.lrt-root[data-phase=done]', { timeout: 6000 });
    R.ok(await page.evaluate(() => [...document.querySelectorAll('.lrt-root *')].every(e => { const t = getComputedStyle(e).transform; return t === 'none' || t === 'matrix(1, 0, 0, 1, 0, 0)'; })), `${tag} reduce：結束時沒有位移／縮放殘留`);
    await ctx.close();
  }
  // ---- 設定導覽（第 1 頁＝說明文字；AI 搜尋三步驟那頁依 data-target 找，加頁不用改）----
  for (const reduce of [false, true]) {
    const ctx = await newCtx(env, { w: 390, h: 844, stations: true, reduce }); const page = await ctx.newPage();
    await page.goto(env.base + '/'); await page.evaluate(() => { localStorage.setItem('lr.tourDone', '1'); localStorage.removeItem('lr.settingsTipDone'); });
    await page.goto(env.base + '/?tour=hint'); await page.waitForSelector('.lrt-sh[data-page="1"]', { timeout: 8000 });
    for (const which of ['first', 'ai']) {
      if (which === 'ai') {   // 一頁頁往後翻到 data-target=btnAiImport
        for (let k = 1; k < 12 && await page.locator('.lrt-sh').getAttribute('data-target') !== 'btnAiImport'; k++) { await page.click('.lrt-sh .lrt-ok'); await page.waitForSelector(`.lrt-sh[data-page="${k + 1}"]`); }
      }
      const pageNo = await page.locator('.lrt-sh').getAttribute('data-page');
      const tag = `[設定導覽${reduce ? '·降低動態' : ''} 第${pageNo}頁${which === 'ai' ? '（AI 搜尋）' : ''}]`;
      if (which === 'ai') R.ok(await page.locator('.lrt-sh').getAttribute('data-target') === 'btnAiImport', `${tag} 找到 AI 搜尋那頁`);
      const an = (await page.evaluate(ANIM)).filter(a => a.cls !== '' || a.li);   // 只看導覽自己的動畫
      if (!reduce) {
        common(tag, an, 3600);
        const foot = an.find(a => a.cls === 'lrt-shfoot'), lastDraw = Math.max(...an.filter(a => a.tag === 'path').map(a => a.delay));
        R.ok(foot && foot.delay < lastDraw, `${tag}「下一步」那列在箭頭畫完之前就出現，不讓人乾等（${foot && foot.delay}；最後一筆開始於 ${lastDraw}）`);
        await still(tag, page, '.lrt-sh[data-phase=done]', '.lrt-sh .lrt-note');
      } else {
        R.ok(an.length > 0 && an.every(a => a.props.length === 1 && a.props[0] === 'opacity' && a.dur <= 250), `${tag} 全部只剩淡入、每個 ≤ 250ms（${an.length} 個）`);
      }
    }
    await ctx.close();
  }
} finally { await env.close(); }
process.exit(R.done() ? 1 : 0);
