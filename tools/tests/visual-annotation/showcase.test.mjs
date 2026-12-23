// 比較展示頁驗收：node tools/tests/visual-annotation/showcase.test.mjs
// /__showcase/ 四個 iframe（第 1 頁、第 2 頁 AI 搜尋、第 3 頁 手動新增、設定內提示）都要載入真實首頁並顯示各自的導覽；切換尺寸／外觀／配色／重播都要生效。需要 LR_PW_DIR。
import path from 'node:path';
import fs from 'node:fs';
import { startEnv, makeReporter, protoDir } from './lib.mjs';

const R = makeReporter('showcase');
const env = await startEnv();
try {
  const ctx = await env.browser.newContext({ locale: 'zh-TW', viewport: { width: 1700, height: 1000 }, serviceWorkers: 'block' });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto(env.base + '/__showcase/');
  const frames = () => page.frames().filter(f => f !== page.mainFrame());
  const waitDone = async () => {
    const fs4 = frames();
    for (let i = 0; i < fs4.length; i++) await fs4[i].waitForSelector(i === 3 ? '.lrt-sh[data-phase=done]' : '.lrt-root[data-phase=done]', { timeout: 15000 });
  };
  await waitDone();
  R.ok(frames().length === 4, '四個 iframe 都載入');
  const st = await Promise.all(frames().slice(0, 3).map(f => f.evaluate(() => LRTour.state().stage)));
  R.ok(st.join() === 'a,a2a,a2b', `前三欄各自顯示第 1／2／3 頁（${st.join('/')}）`);
  R.ok(await frames()[3].evaluate(() => !!document.querySelector('.lrt-sh') && document.getElementById('dlgSettings').open), '第四欄：設定視窗已打開並顯示設定導覽（第 1 頁）');
  const out = path.join(protoDir, 'evidence', 'showcase'); fs.mkdirSync(out, { recursive: true });
  await page.screenshot({ path: path.join(out, 'showcase_390x844.png') });
  await page.selectOption('#size', '844x390'); await page.waitForTimeout(500); await waitDone();
  const dims = await Promise.all(frames().map(f => f.evaluate(() => [innerWidth, innerHeight])));
  R.ok(dims.every(d => d[0] === 844 && d[1] === 390), `切到 844×390：iframe 內視窗 ${dims.map(d => d.join('×')).join(' / ')}`);
  await page.screenshot({ path: path.join(out, 'showcase_844x390.png') });
  await page.selectOption('#size', '390x844'); await page.waitForTimeout(400); await waitDone();
  await page.selectOption('#theme', 'dark'); await page.selectOption('#pal', 'c'); await page.waitForTimeout(400); await waitDone();
  const th = await Promise.all(frames().map(f => f.evaluate(() => [document.documentElement.dataset.theme, document.documentElement.dataset.palette])));
  R.ok(th.every(t => t[0] === 'dark' && t[1] === 'c'), `外觀／配色選單生效：${th.map(t => t.join('/')).join(' ')}`);
  await page.screenshot({ path: path.join(out, 'showcase_dark_c.png') });
  await page.click('#replay');
  const ph = await Promise.all(frames().slice(0, 3).map(f => f.waitForSelector('.lrt-root[data-phase=playing]', { timeout: 15000 }).then(() => 'playing', () => '沒有重新開始')));
  R.ok(ph.every(p => p === 'playing'), `按「重播」前三欄都重新開始（${ph.join('/')}）`);
  await waitDone();
  const done = await Promise.all(frames().slice(0, 3).map(f => f.evaluate(() => [localStorage.getItem('lr.tourDone'), localStorage.getItem('lr.aiTipDone')])));
  R.ok(done.every(d => d[0] === '1'), '展示頁預先寫入「導覽看過」（給第四欄的設定提示用），前三欄用 ?force=1 所以不受影響');
  R.ok(errs.length === 0, `沒有 JavaScript 錯誤${errs.length ? '：' + errs[0] : ''}`);
  await ctx.close();
} finally { await env.close(); }
process.exit(R.done() ? 1 : 0);
