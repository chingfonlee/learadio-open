// 錄製導覽動畫成 WebM（30fps）：node tools/tests/visual-annotation/capture-video.mjs --out <資料夾> [--size 390x844] [--variants a,b,c] [--theme dark] [--stage 2|3|hint]
// 做法（不需要下載 ffmpeg）：① 暫停所有動畫，以 currentTime 每 1/30 秒一格確定性擷取畫面；
// ② 把全部畫面載入另一個分頁的 canvas，再用瀏覽器內建的 MediaRecorder 以真實 30fps 播放錄製成 .webm。
// 因此影片的時間軸是「動畫時間」，不受截圖耗時影響；畫面內容與真實渲染一致（但不含瀏覽器合成器的實機掉幀）。
import fs from 'node:fs';
import path from 'node:path';
import { startEnv, newCtx, tourUrl, SIZES } from './lib.mjs';

const argv = process.argv.slice(2);
const val = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
const out = val('--out'); if (!out) { console.error('用法：--out <資料夾>'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });
const size = val('--size', '390x844'); const [w, h] = SIZES[size];
const variants = val('--variants', 'a,b,c').split(','); const theme = val('--theme');
const stage = val('--stage'); const hint = stage === 'hint';
const FPS = 30;

const env = await startEnv();
try {
  for (const v of variants) {
    const ctx = await newCtx(env, { w, h, theme, scale: 1 }); const page = await ctx.newPage();
    if (hint) { await page.goto(env.base + '/'); await page.evaluate(() => { localStorage.setItem('lr.tourDone', '1'); localStorage.removeItem('lr.aiTipDone'); }); await page.goto(env.base + '/?tour=hint'); }
    else await page.goto(env.base + '/?tour=force' + (stage ? ',' + stage : ''));
    await page.waitForSelector(hint ? '.lrt-sh' : '.lrt-root');
    const total = await page.evaluate(() => { const as = document.getAnimations(); as.forEach(a => { a.pause(); a.currentTime = 0; }); return Math.max(...as.map(a => { const t = a.effect.getTiming(); return t.delay + t.duration; })); });
    const n = Math.ceil((total + 1000) / (1000 / FPS));
    const frames = [];
    for (let i = 0; i < n; i++) {
      const T = Math.min(i * 1000 / FPS, total + 1);
      await page.evaluate(T => document.getAnimations().forEach(a => { a.currentTime = T; }), T);
      frames.push((await page.screenshot({ type: 'png' })).toString('base64'));
    }
    await ctx.close();
    const rctx = await env.browser.newContext({ locale: 'zh-TW', viewport: { width: w, height: h } }); const rp = await rctx.newPage();
    await rp.setContent(`<canvas id="c" width="${w}" height="${h}"></canvas>`);
    await rp.evaluate(() => { window.__f = []; });
    for (const b64 of frames) await rp.evaluate(async b => { window.__f.push(await createImageBitmap(await (await fetch('data:image/png;base64,' + b)).blob())); }, b64);
    const b64 = await rp.evaluate(async fps => {
      const c = document.getElementById('c'), g = c.getContext('2d');
      const rec = new MediaRecorder(c.captureStream(fps), { mimeType: 'video/webm;codecs=vp8', videoBitsPerSecond: 3000000 });
      const chunks = []; rec.ondataavailable = e => chunks.push(e.data); const stopped = new Promise(r => { rec.onstop = r; });
      g.drawImage(window.__f[0], 0, 0); rec.start();
      for (const f of window.__f) { g.drawImage(f, 0, 0); await new Promise(r => setTimeout(r, 1000 / fps)); }
      rec.stop(); await stopped;
      const buf = new Uint8Array(await new Blob(chunks, { type: 'video/webm' }).arrayBuffer()); let s = '';
      for (let i = 0; i < buf.length; i += 32768) s += String.fromCharCode.apply(null, buf.subarray(i, i + 32768));
      return btoa(s);
    }, FPS);
    await rctx.close();
    const file = path.join(out, `${v}${stage ? '_s' + stage : ''}_${size}${theme ? '_' + theme : ''}.webm`);
    fs.writeFileSync(file, Buffer.from(b64, 'base64'));
    console.log(`完成 ${file}：${frames.length} 格、動畫 ${Math.round(total)}ms＋停留 1 秒、${(fs.statSync(file).size / 1024).toFixed(0)} KB`);
  }
} finally { await env.close(); }
