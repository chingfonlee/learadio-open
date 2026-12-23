// 導覽動畫品質驗收：node tools/tests/visual-annotation/motion.test.mjs
// 讀取頁面上實際的 Web Animations：緩動不是 linear、無限重複為零、起筆慢收筆緩、出場順序、同時進行的動畫數量、
// 各階段畫面確實不同且元素逐步增加、結束後完全靜止（連兩張截圖像素相同）、降低動態效果時只剩淡入。
// 需要 LR_PW_DIR。注意：這些是「數值與狀態」證據；動畫「看起來順不順」仍需人眼看錄影（evidence/*.webm）與實機。
import crypto from 'node:crypto';
import { startEnv, newCtx, tourUrl, seek, makeReporter } from './lib.mjs';

const R = makeReporter('motion');
const env = await startEnv();
const sha = b => crypto.createHash('sha1').update(b).digest('hex').slice(0, 10);

const ANIM = () => document.getAnimations().map((a, i) => {
  const t = a.effect.getTiming(), el = a.effect.target;
  return { i, tag: el.tagName.toLowerCase(), cls: (el.getAttribute('class') || '').split(' ')[0], delay: t.delay, dur: t.duration, easing: t.easing, iter: t.iterations,
    props: [...new Set(a.effect.getKeyframes().flatMap(k => Object.keys(k)))].filter(k => !['offset', 'easing', 'composite', 'computedOffset'].includes(k)) };
});

try {
  for (const v of ['a']) {
    const tag = `[${v}]`;
    // ---- 一般動態 ----
    let ctx = await newCtx(env, { w: 390, h: 844 }); let page = await ctx.newPage();
    await page.goto(tourUrl(env, v)); await page.waitForSelector('.lrt-root');
    const an = await page.evaluate(ANIM);
    R.ok(an.length >= 8, `${tag} 讀到 ${an.length} 個動畫`);
    R.ok(an.every(a => a.easing !== 'linear'), `${tag} 沒有任何等速（linear）動畫：${[...new Set(an.map(a => a.easing))].join(' | ')}`);
    R.ok(an.every(a => a.iter === 1), `${tag} 沒有無限／重複動畫（iterations 全為 1）`);
    R.ok(an.every(a => a.dur >= 120 && a.dur <= 1000), `${tag} 單一動畫長度 120～1000ms（${Math.min(...an.map(a => a.dur))}～${Math.max(...an.map(a => a.dur))}）`);
    const end = Math.max(...an.map(a => a.delay + a.dur));
    R.ok(end >= 1500 && end <= 3600, `${tag} 整段導覽 ${Math.round(end)}ms（1.5～3.6 秒：看得清楚又不拖）`);
    const props = new Set(an.flatMap(a => a.props));
    R.ok([...props].every(p => ['opacity', 'transform', 'strokeDashoffset', 'stroke-dashoffset'].includes(p)), `${tag} 只動 opacity／transform／strokeDashoffset：${[...props].join(',')}`);
    // 出場順序：腳（知道了）最後；暗幕／括號等背景先
    const foot = an.filter(a => a.cls === 'lrt-foot').map(a => a.delay);
    R.ok(foot.length === 1 && foot[0] >= Math.max(...an.filter(a => a.cls !== 'lrt-foot').map(a => a.delay)), `${tag}「知道了」最後出現（delay ${foot[0]}）`);
    if (v === 'a') {
      const notes = an.filter(a => a.cls === 'lrt-note').map(a => a.delay);
      const shafts = an.filter(a => a.tag === 'path' && a.cls === 'lrt-line' && a.dur > 400).map(a => a.delay);
      const rings = an.filter(a => a.cls === 'lrt-ring').map(a => a.delay);
      const heads = an.filter(a => a.tag === 'path' && a.cls === 'lrt-line' && a.dur < 200).map(a => a.delay);
      R.ok(notes.length === 4 && shafts.length === 4 && rings.length === 4 && heads.length === 8, `${tag} 4 便條／4 箭桿／8 箭頭筆／4 筆圈`);
      R.ok(notes.every((n, i) => n < shafts[i] && shafts[i] < heads[2 * i] && heads[2 * i] < rings[i]), `${tag} 每組順序：便條 → 箭桿 → 箭頭 → 筆圈`);
      const gaps = notes.slice(1).map((n, i) => n - notes[i]);
      R.ok(gaps.every(g => g >= 300 && g <= 600), `${tag} 四組錯開 300～600ms（${gaps.join('/')}）`);
    } else if (v === 'b') {
      const d = n => an.filter(a => a.cls === n).map(a => a.delay);
      const framePath = an.find(a => a.tag === 'path' && a.dur >= 800);
      const card = an.find(a => a.cls === 'lrt-card');
      R.ok(framePath && card && framePath.delay < card.delay, `${tag} 順序：暗幕 → 外框 → 編號 → 卡片 → 箭頭（外框 ${framePath && framePath.delay} < 卡片 ${card && card.delay}）`);
      const badges = d('lrt-badge'); R.ok(badges.length === 4 && badges.every((b, i) => i === 0 || b > badges[i - 1]), `${tag} 編號 1→4 依序（${badges.join('/')}）`);
    } else {
      const brace = an.find(a => a.tag === 'path' && a.dur >= 650), card = an.find(a => a.cls === 'lrt-card'), cells = an.filter(a => a.cls === 'lrt-cell').map(a => a.delay);
      R.ok(brace.delay < card.delay && cells.every(c => c > card.delay), `${tag} 順序：括號 → 註解卡 → 四格依序（${brace.delay} < ${card.delay} < ${cells.join('/')}）`);
    }
    // 同時進行的動畫數量（避免堆疊過多效果）
    let maxC = 0; for (let t = 0; t <= end; t += 20) maxC = Math.max(maxC, an.filter(a => a.delay <= t && t < a.delay + a.dur).length);
    R.ok(maxC <= 12, `${tag} 同一瞬間最多 ${maxC} 個動畫同時進行（≤ 12）`);
    // 畫線速度曲線：起筆慢、收筆緩（非機械等速）
    const prog = await page.evaluate(() => {
      const anims = document.getAnimations().filter(a => a.effect.target.tagName.toLowerCase() === 'path' && a.effect.getTiming().duration >= 500);
      const a = anims[0], t = a.effect.getTiming(), p = a.effect.target; a.pause();
      const at = f => { a.currentTime = t.delay + t.duration * f; return 1 - parseFloat(getComputedStyle(p).strokeDashoffset); };
      return { p10: at(.1), p25: at(.25), p50: at(.5), p75: at(.75), p90: at(.9), easing: t.easing };
    });
    R.ok(prog.p10 < .08 && prog.p90 > .93 && Math.abs(prog.p50 - .5) < .2, `${tag} 畫線進度曲線 起筆慢、收筆緩：10%→${prog.p10.toFixed(2)} 25%→${prog.p25.toFixed(2)} 50%→${prog.p50.toFixed(2)} 75%→${prog.p75.toFixed(2)} 90%→${prog.p90.toFixed(2)}（等速會是 0.10/0.25/0.50/0.75/0.90）`);
    await ctx.close();

    // ---- 階段畫面：確實不同、元素逐步增加 ----
    const hashes = [], counts = [];
    for (const T of [350, 1150, 2100, null]) {
      ctx = await newCtx(env, { w: 390, h: 844 }); page = await ctx.newPage();
      await page.goto(tourUrl(env, v)); await page.waitForSelector('.lrt-root'); await seek(page, T);
      counts.push(await page.evaluate(() => [...document.querySelectorAll('.lrt-note,.lrt-card,.lrt-cell,.lrt-badge,.lrt-foot,.lrt-wash')].filter(e => +getComputedStyle(e).opacity > .9).length
        + [...document.querySelectorAll('.lrt-root svg path')].filter(p => +getComputedStyle(p).opacity > .9 && (parseFloat(getComputedStyle(p).strokeDashoffset) || 0) < .05).length));
      hashes.push(sha(await page.screenshot())); await ctx.close();
    }
    R.ok(new Set(hashes).size === 4, `${tag} 開始／中間／後段／結束 四張畫面彼此不同（${hashes.join(' ')}）`);
    R.ok(counts[0] < counts[3] && counts.every((c, i) => i === 0 || c >= counts[i - 1]), `${tag} 可見標註元素逐步增加：${counts.join(' → ')}`);

    // ---- 結束後靜止 ----
    ctx = await newCtx(env, { w: 390, h: 844 }); page = await ctx.newPage();
    await page.goto(tourUrl(env, v)); await page.waitForSelector('.lrt-root[data-phase=done]'); await page.waitForTimeout(500);
    const running = await page.evaluate(() => document.getAnimations().filter(a => a.playState === 'running').length);
    let s1, s2, tries = 0;   // app 本身載入後約 3 秒會自己改變畫面一次（與導覽無關）：最多比 6 次，出現一次相同即靜止
    do { s1 = await page.screenshot(); await page.waitForTimeout(600); s2 = await page.screenshot(); tries++; } while (!s1.equals(s2) && tries < 6);
    R.ok(running === 0, `${tag} 結束後沒有任何執行中的動畫（${running}）`);
    R.ok(s1.equals(s2), `${tag} 結束後連兩張截圖（相隔 0.6 秒）像素完全相同，沒有晃動／閃爍`);
    await ctx.close();

    // ---- 降低動態效果 ----
    ctx = await newCtx(env, { w: 390, h: 844, reduce: true }); page = await ctx.newPage();
    await page.goto(tourUrl(env, v)); await page.waitForSelector('.lrt-root');
    const rm = await page.evaluate(ANIM);
    R.ok(rm.length > 0 && rm.every(a => a.props.length === 1 && a.props[0] === 'opacity'), `${tag} reduce：所有動畫只剩淡入（props：${[...new Set(rm.flatMap(a => a.props))].join(',')}）`);
    R.ok(rm.every(a => a.dur <= 250), `${tag} reduce：每個動畫 ≤ 250ms`);
    const rmEnd = Math.max(...rm.map(a => a.delay + a.dur));
    R.ok(rmEnd <= 1500, `${tag} reduce：整段 ${Math.round(rmEnd)}ms ≤ 1500ms`);
    await page.waitForSelector('.lrt-root[data-phase=done]', { timeout: 5000 });
    const noMove = await page.evaluate(() => [...document.querySelectorAll('.lrt-root *')].every(e => { const t = getComputedStyle(e).transform; return t === 'none' || t === 'matrix(1, 0, 0, 1, 0, 0)'; }));
    R.ok(noMove, `${tag} reduce：結束時沒有任何位移／縮放殘留`);
    await ctx.close();
  }
} finally { await env.close(); }
process.exit(R.done() ? 1 : 0);
