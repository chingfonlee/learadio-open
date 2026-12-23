// 視覺標註測試共用：本機預覽伺服器（只讀 web/＋原型）、Chrome、合成資料。
// 需要 LR_PW_DIR（含 node_modules/playwright-core 的資料夾，放暫存目錄）；可選 LR_CHROME。只連 127.0.0.1，不讀任何真實使用者資料。
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const here = path.dirname(fileURLToPath(import.meta.url));
export const repo = path.resolve(here, '..', '..', '..');
export const protoDir = path.join(repo, 'prototypes', 'visual-annotation');

// LR_LANG=en：newCtx 開的頁面改用英文介面（run-all.mjs 的英文一輪）
export const LANG = process.env.LR_LANG === 'en' ? 'en' : 'zh';

export const SIZES = { '375x667': [375, 667], '390x844': [390, 844], '430x932': [430, 932], '844x390': [844, 390], '768x1024': [768, 1024], '1440x900': [1440, 900] };

export async function startEnv() {
  const PW = process.env.LR_PW_DIR;
  if (!PW) { console.error('請設定 LR_PW_DIR（含 node_modules/playwright-core 的資料夾）'); process.exit(2); }
  const { chromium } = createRequire(path.join(PW, 'x.js'))('playwright-core');
  const { createServer } = await import(pathToFileURL(path.join(protoDir, 'server.mjs')).href);
  const server = createServer();
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const chrome = process.env.LR_CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p => fs.existsSync(p));
  const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'], ...(chrome ? { executablePath: chrome } : {}) });
  return { browser, base, async close() { await browser.close(); await new Promise(r => server.close(r)); } };
}

// 合成電台（網址是不存在的 .invalid 假網域，不會真的連線）
export const FAKE_STATIONS = [
  { id: 's1', group: '自訂', name: '測試電台一', url: 'https://stream.invalid/one' },
  { id: 's2', group: '自訂', name: '測試電台二', url: 'https://stream.invalid/two' },
];

export async function newCtx(env, { w, h, theme, palette = 'a', reduce = false, stations = false, video, scale = 2 } = {}) {
  const ctx = await env.browser.newContext({
    viewport: { width: w, height: h }, deviceScaleFactor: scale, serviceWorkers: 'block', locale: 'zh-TW',   // 固定瀏覽器語言（沒存 lr.lang 時依瀏覽器語言決定）；英文一輪靠 lr.lang
    isMobile: w <= 500, hasTouch: w <= 900,
    reducedMotion: reduce ? 'reduce' : 'no-preference', colorScheme: theme === 'dark' ? 'dark' : 'light',
    ...(video ? { recordVideo: { dir: video, size: { width: w, height: h } } } : {}),
  });
  await ctx.addInitScript(({ theme, palette, stations, lang }) => {
    if (localStorage.getItem('__seeded')) return;
    localStorage.setItem('__seeded', '1');
    localStorage.setItem('lr.migratedB', '1');
    if (lang) localStorage.setItem('lr.lang', JSON.stringify(lang));
    localStorage.setItem('lr.palette', JSON.stringify(palette));
    if (theme) localStorage.setItem('lr.theme', JSON.stringify(theme));
    localStorage.setItem('lr.stations', JSON.stringify(stations || []));
  }, { theme, palette, stations: stations ? FAKE_STATIONS : [], lang: LANG === 'en' ? 'en' : null });
  return ctx;
}

// 診斷網址（web/tour.js）：?tour=force 從第 1 頁開始、不寫旗標；force,2／force,3 從第 2／3 頁；replay[,2] 重新導覽模式；hint 開設定顯示提示。v 參數只為相容舊呼叫，已無作用。
export const tourUrl = (env, v, { force = true } = {}) => `${env.base}/${force ? '?tour=force' : ''}`;

// 把所有動畫停在指定毫秒（確定性畫面）；T=null 代表跳到結尾
export async function seek(page, T) {
  await page.evaluate(T => {
    const all = document.getAnimations();
    all.forEach(x => { try { if (T == null) x.finish(); else { x.pause(); x.currentTime = T; } } catch { /* 播放中的 EQ 等無限循環動畫不能 finish，略過 */ } });
  }, T);
  await page.waitForTimeout(60);
}

export function makeReporter(name) {
  let pass = 0, fail = 0, info = 0;
  return {
    ok(c, m) { if (c) { pass++; console.log('  通過', m); } else { fail++; console.log('  失敗', m); } },
    info(m) { info++; console.log('  資訊', m); },
    done() { console.log(`\n${name}：共 ${pass + fail} 項：通過 ${pass}，失敗 ${fail}（資訊 ${info}）`); return fail; },
  };
}
