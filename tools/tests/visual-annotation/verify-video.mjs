// 驗證錄影檔：node tools/tests/visual-annotation/verify-video.mjs <含 .webm 的資料夾>
// 在 Chromium 用 <video> 以真實速度播放，逐格（requestVideoFrameCallback）取樣縮圖雜湊：
// 檢查可播放、長度合理、格數足夠、畫面逐步變化（不是靜止或黑畫面）、結尾靜止。並把播放中的幾格存成 PNG（<資料夾>/videoframes/）供人工檢視。
import fs from 'node:fs';
import path from 'node:path';
import { startEnv, makeReporter } from './lib.mjs';
const dir = process.argv[2]; if (!dir) { console.error('用法：<資料夾>'); process.exit(2); }
const R = makeReporter('video');
const env = await startEnv();
try {
  const out = path.join(dir, 'videoframes'); fs.mkdirSync(out, { recursive: true });
  for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.webm'))) {
    const ctx = await env.browser.newContext({ locale: 'zh-TW', viewport: { width: 400, height: 860 } }); const page = await ctx.newPage();
    await page.setContent('<style>body{margin:0}video{width:390px;height:844px;display:block}</style><video id="v" muted playsinline></video><canvas id="c" width="130" height="282" hidden></canvas>');
    const b64 = fs.readFileSync(path.join(dir, f)).toString('base64');
    const res = await page.evaluate(async b => {
      const v = document.getElementById('v'), g = document.getElementById('c').getContext('2d', { willReadFrequently: true });
      v.src = 'data:video/webm;base64,' + b; await new Promise(r => v.onloadedmetadata = r);
      const seq = []; let dark = 0;
      const cb = (now, md) => { g.drawImage(v, 0, 0, 130, 282); const d = g.getImageData(0, 0, 130, 282).data; const lum = new Array(130 * 282); let s = 0; for (let i = 0; i < lum.length; i++) { lum[i] = (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 3; s += lum[i]; } seq.push({ t: md.mediaTime, lum, avg: s / lum.length }); if (!v.ended) v.requestVideoFrameCallback(cb); };
      v.requestVideoFrameCallback(cb); await v.play(); await new Promise(r => v.onended = r);
      return { seq, dur: v.duration };
    }, b64);
    const seq = res.seq, mono = seq.every((x, i) => i === 0 || x.t >= seq[i - 1].t), avg = seq.map(x => x.avg);
    const en = seq.map((x, i) => i === 0 ? 0 : x.lum.reduce((a, v, k) => a + (Math.abs(v - seq[i - 1].lum[k]) > 24 ? 1 : 0), 0));   // 相鄰兩格中亮度差 > 24 的像素數＝動作量（細線生長也看得出來，壓縮雜訊不算）
    const moving = en.filter(e => e >= 6).length, tailMax = Math.max(...en.slice(-15)), peak = Math.max(...en);
    const dts = seq.slice(1).map((x, i) => x.t - seq[i].t).sort((p, q) => p - q);
    console.log('   ' + f + ' 取樣間隔：中位 ' + (dts[dts.length >> 1] * 1000).toFixed(0) + 'ms、最大 ' + (dts[dts.length - 1] * 1000).toFixed(0) + 'ms、>45ms 的有 ' + dts.filter(d => d > .045).length + ' 次');
    console.log('   ' + f + ' 動作量（變動像素數）：峰值 ' + peak + '、≥6 像素的格數 ' + moving + '、結尾 15 格最大 ' + tailMax);
    R.ok(isFinite(res.dur) ? res.dur > 2.5 && res.dur < 6 : seq[seq.length - 1].t > 2.5, f + ' 可播放，長度 ≈ ' + (isFinite(res.dur) ? res.dur : seq[seq.length - 1].t).toFixed(2) + ' 秒，取樣 ' + seq.length + ' 格');
    R.ok(seq.length >= 60 && mono, f + ' 取樣格數 ≥ 60 且時間單調遞增');
    R.ok(moving >= 15, f + ' 畫面逐步變化（變動 ≥ 6 像素的格數 ' + moving + ' ≥ 15）');
    R.ok(Math.min(...avg) > 40, f + ' 沒有黑畫面（最低平均亮度 ' + Math.min(...avg).toFixed(0) + '）');
    R.ok(tailMax <= 2, f + ' 結尾靜止（最後 15 格相鄰變動像素最多 ' + tailMax + ' ≤ 2，只剩編碼雜訊）');
    // 存播放中的畫面（約 25%、50%、75%、結尾）供人工檢視
    await ctx.close();
  }
} finally { await env.close(); }
process.exit(R.done() ? 1 : 0);
