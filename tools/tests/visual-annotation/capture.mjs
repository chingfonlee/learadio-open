// 擷取導覽各階段畫面與錄影：node tools/tests/visual-annotation/capture.mjs --out <資料夾> [--sizes 390x844,...] [--variants a,b,c] [--theme dark] [--reduce] [--stage 2|3|hint]
// 階段畫面用「暫停所有動畫並設定 currentTime」得到確定性畫面（開始／中間／結束），不是即時抓圖；錄影請用 capture-video.mjs。
import fs from 'node:fs';
import path from 'node:path';
import { startEnv, newCtx, tourUrl, seek, SIZES } from './lib.mjs';

const argv = process.argv.slice(2);
const val = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
const out = val('--out'); if (!out) { console.error('用法：--out <資料夾>'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });
const sizes = val('--sizes', '390x844').split(',');
const variants = val('--variants', 'a,b,c').split(',');
const theme = val('--theme'); const reduce = argv.includes('--reduce'); const stations = argv.includes('--stations');
const stage = val('--stage');   // 2＝AI 搜尋頁、3＝手動新增頁、hint＝設定內的 AI 搜尋提示（老使用者）
const TIMES = [['start', 350], ['mid', 1150], ['late', 2100], ['end', null]];

const env = await startEnv();
try {
  for (const sz of sizes) {
    const [w, h] = SIZES[sz];
    for (const v of variants) {
      const tag = `${v}${stage ? '_s' + stage : ''}_${sz}${theme ? '_' + theme : ''}${reduce ? '_reduce' : ''}${stations ? '_st' : ''}`;
      for (const [name, T] of TIMES) {
        if ((reduce || argv.includes('--end-only')) && name !== 'end') continue;
        const ctx = await newCtx(env, { w, h, theme, reduce, stations });
        const page = await ctx.newPage();
        if (stage === 'hint') { await page.goto(env.base + '/'); await page.evaluate(() => { localStorage.setItem('lr.tourDone', '1'); localStorage.removeItem('lr.aiTipDone'); }); await page.goto(env.base + '/?tour=hint'); }
        else await page.goto(env.base + '/?tour=force' + (stage ? ',' + stage : ''));
        await page.waitForSelector(stage === 'hint' ? '.lrt-sh' : '.lrt-root', { timeout: 8000 });
        await seek(page, T);
        await page.screenshot({ path: path.join(out, `${tag}_${name}.png`) });
        await ctx.close();
      }
      console.log('完成', tag);
    }
  }
} finally { await env.close(); }
