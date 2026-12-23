// 播放狀態列與介面短句文字測試：node tools/tests/i18n/status-text.test.mjs
// 把 v181 的原文逐字寫死在這裡，驗證（1）字串表的值與原文相同（含佔位符代入）、（2）頁面實際顯示的文字也相同。
// 第 2 段需 LR_PW_DIR（含 node_modules/playwright-core）與本機 Chrome／Edge（LR_CHROME 可指定）；沒設就只跑第 1 段。
// 全部用合成電台與本機伺服器，audio 的 play() 以替身取代，不連任何真實網路。
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..', '..');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; } else { fail++; console.log('  失敗', m); } };
const eq = (a, b, m) => ok(a === b, `${m}：期望「${b}」實際「${a}」`);

// ---------- ① 字串表與 v181 原文 ----------
const I18N = createRequire(import.meta.url)(path.join(repo, 'web', 'i18n.js'));
const T = (k, v) => I18N.t(k, v);
const CASES = [
  ['group.uncat', null, '未分類'],
  ['status.loadingEngine', null, '載入播放引擎…'],
  ['status.connecting', null, '連線中…'],
  ['status.idleTimeout', null, '已閒置逾時，請手動播放'],
  ['status.retryIn', { sec: 4 }, '連線中斷，4 秒後重試…'],
  ['status.sleepStopped', null, '定時停止，已停止播放'],
  ['status.addFirst', null, '請先新增或顯示電台'],
  ['status.stopped', null, '已停止'],
  ['status.playing', null, '播放中'],
  ['status.buffering', null, '緩衝中…'],
  ['status.paused', null, '已暫停，輕觸播放繼續'],
  ['status.offline', null, '離線中，等待網路…'],
  ['sleep.aria', null, '定時停止'],
  ['sleep.armedAria', { min: 12 }, '定時停止（剩餘 12 分鐘）'],
  ['sleep.info', { min: 12, time: '07:05' }, '剩餘 12 分鐘・07:05 停止'],
  ['station.moved', { name: '甲', group: '乙' }, '已把「甲」移到乙'],
  ['station.moveTitle', { name: '甲' }, '把「甲」移到…'],
  ['station.current.html', null, '<em>目前</em>'],
  ['station.remove', null, '移除'],
  ['station.move', null, '移動'],
  ['station.unfav', null, '從我的最愛移除'],
  ['station.fav', null, '加入我的最愛'],
  ['confirm.yes', null, '好'],
  ['tab.layoutToH', null, '切換為橫排分類'],
  ['tab.layoutToV', null, '切換為直排分類'],
  ['player.noStation', null, '尚未選擇電台'],
  ['tab.fav', null, '最愛'],
  ['tab.recent', null, '最近'],
  ['tab.collapse', null, '收起分類'],
  ['tab.more', null, '顯示更多分類'],
  ['empty.fav.none', null, '目前沒有顯示的最愛。點電台右邊的星星即可加入。'],
  ['empty.fav.allHidden', null, '目前沒有顯示的電台。到設定的「電台管理」可以重新顯示。'],
  ['empty.recent', null, '播放過的電台會出現在這裡'],
  ['theme.toLight', null, '切換為淺色'],
  ['theme.toDark', null, '切換為深色'],
  ['install.note.inApp', null, '你正在用內建瀏覽器開啟，請先複製網址，改用 Safari 開啟再操作。'],
  ['install.note.safari', null, '建議用 Safari 開啟，步驟最簡單。'],
  ['install.copied', null, '已複製'],
  ['install.copyUrl', null, '複製網址'],
  ['feedback.send', null, '送出'],
  ['feedback.sending', null, '送出中…'],
  ['feedback.err.name', null, '請輸入姓名'],
  ['feedback.err.email', null, '請輸入正確的 email'],
  ['feedback.err.short', null, '留言至少 5 個字'],
  ['feedback.err.verifying', null, '正在驗證你是真人，請稍候幾秒再按送出'],
  ['feedback.err.rateIp', null, '留言太頻繁，請稍後再試'],
  ['feedback.err.rateGlobal', null, '今天的留言額度暫時用完了，請晚點再試，造成不便請見諒。'],
  ['feedback.err.format', null, '內容格式不正確，請檢查後再送出'],
  ['feedback.err.captcha', null, '驗證未通過，請再按一次送出'],
  ['feedback.err.captchaDown', null, '驗證服務暫時無法使用，請稍後再試'],
  ['feedback.err.failed', null, '送出失敗，請稍後再試'],
  ['feedback.err.network', null, '送出失敗，請檢查網路後再試'],
  ['about.version', { ver: 'v181' }, '版本 v181'],
  ['migrate.corrupt', null, '電台清單資料損毀，無法升級。請聯絡站長協助處理。'],
  ['migrate.failed', null, '資料升級沒有完成（可能是儲存空間不足），原資料沒有改動；重新開啟後會再試一次。'],
];
for (const [k, v, want] of CASES) eq(T(k, v || undefined), want, `字串表 ${k}`);
console.log(`  ① 字串表比對：${CASES.length} 項`);

// ---------- ② 頁面實際顯示 ----------
const PW = process.env.LR_PW_DIR;
if (!PW) { console.log('  資訊 沒有 LR_PW_DIR，略過頁面測試'); } else {
  const { startEnv, newCtx } = await import(pathToFileURL(path.join(repo, 'tools', 'tests', 'visual-annotation', 'lib.mjs')).href);
  const env = await startEnv();
  const STUB = () => {
    HTMLMediaElement.prototype.play = function () { return Promise.resolve(); };
    HTMLMediaElement.prototype.load = function () {};
    HTMLMediaElement.prototype.pause = function () {};
  };
  const status = page => page.evaluate(() => document.getElementById('nowStatus').textContent);
  const attr = (page, sel, a) => page.evaluate(([s, n]) => document.querySelector(s).getAttribute(n), [sel, a]);
  const text = (page, sel) => page.evaluate(s => document.querySelector(s).textContent, sel);
  try {
    // 沒有電台
    {
      const ctx = await newCtx(env, { w: 390, h: 844 }); const page = await ctx.newPage();
      await page.goto(env.base + '/'); await page.waitForTimeout(500);
      await page.evaluate(() => userPlay());
      eq(await status(page), '請先新增或顯示電台', '沒有電台按播放');
      eq(await text(page, '#aboutVer'), '版本 ' + await page.evaluate(() => APP_VERSION), '關於的版本列');
      await ctx.close();
    }
    // 有電台
    {
      const ctx = await newCtx(env, { w: 390, h: 844, stations: true }); const page = await ctx.newPage();
      await ctx.addInitScript(STUB);
      page.setDefaultTimeout(5000); const errs = []; page.on('pageerror', e => errs.push(String(e)));
      await page.goto(env.base + '/'); await page.waitForTimeout(600);
      eq(await text(page, '#nowName'), '尚未選擇電台', '還沒選電台時的名稱列');
      eq(await attr(page, '#btnPlay', 'aria-label'), '播放', '播放鍵 aria-label');
      eq(await text(page, '.tab[data-key="fav"]') === '' ? await attr(page, '.tab[data-key="fav"]', 'aria-label') : await text(page, '.tab[data-key="fav"]'), '最愛', '分頁「最愛」');
      eq(await attr(page, '.tab[data-key="recent"]', 'aria-label'), '最近', '分頁「最近」');
      eq(await attr(page, '#btnLayout', 'aria-label'), '切換為橫排分類', '版面按鈕（直排時）');
      eq(await attr(page, '#btnTheme', 'aria-label') === '切換為淺色' || (await attr(page, '#btnTheme', 'aria-label')) === '切換為深色', true, '主題按鈕 aria-label 是兩句之一');
      await page.evaluate(() => { theme = 'dark'; applyTheme(); });
      eq(await attr(page, '#btnTheme', 'aria-label'), '切換為淺色', '深色時按鈕');
      await page.evaluate(() => { theme = 'light'; applyTheme(); });
      eq(await attr(page, '#btnTheme', 'aria-label'), '切換為深色', '淺色時按鈕');
      eq(await text(page, '#paneEmpty'), '目前沒有顯示的最愛。點電台右邊的星星即可加入。', '最愛空白提示');
      await page.click('.tab[data-key="recent"]');
      eq(await text(page, '#paneEmpty'), '播放過的電台會出現在這裡', '最近空白提示');
      await page.click('.tab[data-key="自訂"]');
      eq(await text(page, '#tabList li:first-child .tag'), '未分類', '電台所屬分類「未分類」');
      eq(await attr(page, '#tabList li:first-child .star', 'aria-label'), '加入我的最愛', '星星未加入');
      await page.click('#tabList li:first-child .star');
      eq(await attr(page, '#tabList li:first-child .star', 'aria-label'), '從我的最愛移除', '星星已加入');
      eq(await text(page, '#tabList li:first-child .swipe-act.del'), '移除', '滑動鈕「移除」');
      eq(await text(page, '#tabList li:first-child .swipe-act.move'), '移動', '滑動鈕「移動」');
      await page.click('#btnLayout');
      eq(await attr(page, '#btnLayout', 'aria-label'), '切換為直排分類', '版面按鈕（橫排時）');
      await page.click('#btnLayout');
      // 移動對話框與復原提示
      await page.evaluate(() => openMove(stations[0]));
      eq(await text(page, '#moveTitle'), '把「測試電台一」移到…', '移動對話框標題');
      eq(await text(page, '#moveList .mvopt.cur em'), '目前', '移動對話框「目前」');
      await page.evaluate(() => $('dlgMove').close());
      // 播放狀態列
      await page.click('#btnPlay');
      eq(await status(page), '連線中…', '按播放後');
      eq(await attr(page, '#btnPlay', 'aria-label'), '停止', '播放中播放鍵 aria-label');
      await page.evaluate(() => audio.dispatchEvent(new Event('playing')));
      eq(await status(page), '播放中', 'playing 事件');
      await page.evaluate(() => audio.dispatchEvent(new Event('waiting')));
      eq(await status(page), '緩衝中…', 'waiting 事件');
      await page.evaluate(() => window.dispatchEvent(new Event('offline')));
      eq(await status(page), '離線中，等待網路…', 'offline 事件');
      await page.evaluate(() => { retryPending = false; retryDelay = 4000; scheduleRetry('test'); });
      eq(await status(page), '連線中斷，4 秒後重試…', '重試排程（4 秒）');
      await page.evaluate(() => { clearTimeout(retryTimer); retryPending = false; store.set('lastActiveAt', 1); scheduleRetry('test'); markActive(); });
      eq(await status(page), '已閒置逾時，請手動播放', '閒置逾時');
      await page.evaluate(() => { wantPlay = true; });
      await page.click('#btnPlay');
      eq(await status(page), '已停止', '按停止後');
      eq(await attr(page, '#btnPlay', 'aria-label'), '播放', '停止後播放鍵 aria-label');
      // 定時停止
      eq(await attr(page, '#btnSleep', 'aria-label'), '定時停止', '定時未啟用 aria-label');
      const info = await page.evaluate(() => { sleepEnd = Date.now() + 45 * 60000; renderSleep(); const d = new Date(sleepEnd); return [sleepRemainMin(), String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')]; });
      eq(await attr(page, '#btnSleep', 'aria-label'), `定時停止（剩餘 ${info[0]} 分鐘）`, '定時啟用 aria-label');
      eq(await text(page, '#sleepInfo'), `剩餘 ${info[0]} 分鐘・${info[1]} 停止`, '定時資訊列');
      await page.evaluate(() => { wantPlay = true; sleepEnd = Date.now() - 1; sleepFire(); });
      eq(await status(page), '定時停止，已停止播放', '定時時間到');
      eq(errs.length, 0, '沒有頁面錯誤：' + errs.join('；'));
      await ctx.close();
    }
  } finally { await env.close(); }
}
console.log(`\nstatus-text：共 ${pass + fail} 項檢查：通過 ${pass}，失敗 ${fail}`);
process.exit(fail ? 1 : 0);
