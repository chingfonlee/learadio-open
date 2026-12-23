#!/usr/bin/env node
// 主題切換＋全域 t() 共存測試：node tools/tests/i18n/theme.test.mjs
// index.html 內嵌主題腳本有全域 var t，app.js 的 function t 與它共存。在暫存複本用 Chrome 跑 30 種起始狀態
// （系統淺／深色 × 調色盤 未設／a／b／c／d × 主題 未設／淺／深），確認 t 是函式、初始主題與調色盤正確、
// 主題按鈕切換兩次、設定裡四個調色盤、清掉主題後跟隨系統、沒有 pageerror。
// 反向驗證：把 function t 改成 const t，測試必須失敗（整支 app.js 不執行）。
// 需要 Chrome／Edge（LR_CHROME）與 playwright-core（LR_PW_DIR；沒設就暫裝到暫存目錄，結束時刪除）。不會動到真正的 web/。
// 結束碼：0 通過；1 有失敗；2 環境不足。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const T0 = Date.now();
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const isWin = process.platform === 'win32';

function findChrome() {
  return [process.env.LR_CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe'),
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => p && fs.existsSync(p));
}

const MIME = { '.html': 'text/html;charset=utf-8', '.js': 'text/javascript;charset=utf-8', '.css': 'text/css;charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };
async function serve(root) {
  const server = http.createServer((req, res) => {
    const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const p = path.join(root, u.endsWith('/') ? u + 'index.html' : u);
    if (!p.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
    if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(fs.readFileSync(p));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return { origin: `http://127.0.0.1:${server.address().port}`, close: () => new Promise(r => { server.closeAllConnections?.(); server.close(() => r()); }) };
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lr-i18n-theme-'));
process.env.TEMP = process.env.TMP = process.env.TMPDIR = tmp;
let browser = null, servers = [], cleaned = false;
function sweep() {
  if (isWin) {
    const ps = `Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and $_.CommandLine.Contains('${tmp.replace(/'/g, "''")}') -and $_.ProcessId -ne ${process.pid} } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`;
    spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', ps], { stdio: 'ignore' });
  } else spawnSync('pkill', ['-9', '-f', tmp], { stdio: 'ignore' });
}
async function cleanup() {
  if (cleaned) return; cleaned = true;
  try { if (browser) await browser.close(); } catch { /* 已關閉 */ }
  for (const s of servers) { try { await s.close(); } catch { /* 已關閉 */ } }
  sweep();
  try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch (e) { console.error('警告：無法刪除暫存目錄 ' + tmp + '：' + e.message); }
}
for (const sig of ['SIGINT', 'SIGTERM', 'SIGBREAK']) process.on(sig, () => { console.error(`收到 ${sig}，清理中…`); cleanup().finally(() => process.exit(130)); });

const T_LINE = 'function t(key, vars) { return I18N.t(key, vars); }';

async function runStates(origin, states) {
  const fails = [];
  let pass = 0;
  const ok = (c, m) => { if (c) pass++; else fails.push(m); };
  for (const [scheme, pal, th] of states) {
    const ctx = await browser.newContext({ locale: 'zh-TW', serviceWorkers: 'block', colorScheme: scheme, viewport: { width: 390, height: 844 } });
    await ctx.route('**/*', r => (r.request().url().startsWith(origin + '/') ? r.continue() : r.abort()));
    await ctx.addInitScript(([pal, th]) => {
      if (sessionStorage.getItem('init')) return;
      sessionStorage.setItem('init', '1');
      for (const k of ['lr.tourDone', 'lr.aiTipDone', 'lr.settingsTipDone']) localStorage.setItem(k, 'true');
      if (pal) localStorage.setItem('lr.palette', JSON.stringify(pal));
      if (th) localStorage.setItem('lr.theme', JSON.stringify(th));
    }, [pal, th]);
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push('console:' + m.text()); });
    const tag = `${scheme}/${pal}/${th}`;
    try {
      await page.goto(origin + '/', { waitUntil: 'load' });
      await page.waitForTimeout(300);
      const s0 = await page.evaluate(() => ({ tt: typeof window.t, tx: typeof t === 'function' ? t('a.b') : null, theme: document.documentElement.dataset.theme, pal: document.documentElement.dataset.palette || 'a' }));
      ok(s0.tt === 'function' && s0.tx === 'a.b', `${tag} t 是函式且缺鍵回傳鍵名 ${JSON.stringify(s0)}`);
      ok(s0.theme === (th || scheme), `${tag} 初始主題 ${s0.theme}`);
      ok(s0.pal === (pal || 'a'), `${tag} 初始調色盤 ${s0.pal}`);
      for (let i = 0; i < 2; i++) {
        const before = await page.evaluate(() => document.documentElement.dataset.theme);
        await page.evaluate(() => document.getElementById('btnTheme').click());
        const after = await page.evaluate(() => document.documentElement.dataset.theme);
        ok(after !== before, `${tag} 主題按鈕切換 ${before}->${after}`);
      }
      await page.evaluate(() => document.getElementById('btnSettings').click());
      await page.waitForTimeout(200);
      for (const p of ['b', 'c', 'd', 'a']) {
        await page.evaluate(p => document.querySelector(`#palettes button[data-p="${p}"]`)?.click(), p);
        const v = await page.evaluate(() => document.documentElement.dataset.palette || 'a');
        ok(v === p, `${tag} 調色盤 ${p} 實得 ${v}`);
      }
      await page.evaluate(() => localStorage.removeItem('lr.theme'));
      await page.reload({ waitUntil: 'load' });
      await page.waitForTimeout(300);
      for (const cs of ['dark', 'light', 'dark']) {
        await page.emulateMedia({ colorScheme: cs });
        // matchMedia 的 change 事件要等下一次畫面更新才觸發，負載高時會超過固定等待；等到變了（或逾時）再照原斷言判斷
        await page.waitForFunction(cs => document.documentElement.dataset.theme === cs, cs, { timeout: 2000 }).catch(() => {});
        const v = await page.evaluate(() => document.documentElement.dataset.theme);
        ok(v === cs, `${tag} 跟隨系統 ${cs} 實得 ${v}`);
      }
      ok(await page.evaluate(() => typeof t === 'function' && t('x') === 'x'), `${tag} 切換後 t 仍可用`);
    } catch (e) {
      ok(false, `${tag} 執行錯誤 ${e.message}`);
    }
    ok(errs.length === 0, `${tag} 頁面錯誤 ${JSON.stringify(errs)}`);
    await ctx.close();
  }
  return { pass, fails };
}

let exitCode = 2, pass = 0, fail = 0;
try {
  const chrome = findChrome();
  if (!chrome) throw new Error('環境不足：找不到 Chrome／Edge，請用 LR_CHROME=<執行檔路徑> 指定');
  let pwDir = process.env.LR_PW_DIR && path.resolve(process.env.LR_PW_DIR);
  if (pwDir) { if (!fs.existsSync(path.join(pwDir, 'node_modules', 'playwright-core'))) throw new Error('環境不足：LR_PW_DIR 內沒有 node_modules/playwright-core：' + pwDir); }
  else {
    pwDir = path.join(tmp, 'pw'); fs.mkdirSync(pwDir);
    fs.writeFileSync(path.join(pwDir, 'package.json'), '{"name":"lr-i18n-theme-pw","private":true}');
    const npm = isWin ? 'npm.cmd' : 'npm';
    const r = spawnSync(isWin ? 'cmd' : npm, [...(isWin ? ['/c', npm] : []), 'install', 'playwright-core', '--no-audit', '--no-fund', '--silent'], { cwd: pwDir, encoding: 'utf8', timeout: 180000, env: { ...process.env, npm_config_cache: path.join(tmp, 'npm-cache') } });
    if (r.status !== 0) throw new Error('環境不足：npm install playwright-core 失敗（或改設 LR_PW_DIR）：' + String(r.stderr || r.error || '').slice(0, 400));
  }
  const { chromium } = createRequire(path.join(pwDir, 'x.js'))('playwright-core');
  browser = await chromium.launch({ executablePath: chrome, headless: true });

  const cur = path.join(tmp, 'web');
  fs.cpSync(path.join(repo, 'web'), cur, { recursive: true });
  const mut = path.join(tmp, 'web-const-t');
  fs.cpSync(path.join(repo, 'web'), mut, { recursive: true });
  const appPath = path.join(mut, 'app.js'), app = fs.readFileSync(appPath, 'utf8');
  if (app.split(T_LINE).length !== 2) throw new Error(`app.js 找不到唯一的「${T_LINE}」，請更新本測試`);
  fs.writeFileSync(appPath, app.replace(T_LINE, () => 'const t = (key, vars) => I18N.t(key, vars);'));

  const states = [];
  for (const scheme of ['light', 'dark']) for (const pal of [null, 'a', 'b', 'c', 'd']) for (const th of [null, 'light', 'dark']) states.push([scheme, pal, th]);

  const s1 = await serve(cur); servers.push(s1);
  const r1 = await runStates(s1.origin, states);
  pass += r1.pass;
  for (const m of r1.fails) { fail++; console.log('✗ ' + m); }
  console.log(`${r1.fails.length ? '✗' : '✓'} 目前的 web/：${states.length} 種起始狀態，通過 ${r1.pass} 項，失敗 ${r1.fails.length} 項`);

  const s2 = await serve(mut); servers.push(s2);
  const r2 = await runStates(s2.origin, [['light', null, null], ['dark', 'c', 'light']]);
  const caught = r2.fails.length > 0 && r2.fails.some(m => /already been declared/.test(m));
  if (caught) pass++; else fail++;
  console.log(`${caught ? '✓' : '✗'} 反向驗證：function t 改成 const t 要被抓到（失敗 ${r2.fails.length} 項${r2.fails[0] ? '，例如 ' + r2.fails.find(m => /already been declared/.test(m)) : ''}）`);
  exitCode = fail ? 1 : 0;
} catch (e) {
  console.error(String(e && e.message || e));
  exitCode = 2;
} finally {
  await cleanup();
}
console.log(`主題＋t() 測試：通過 ${pass}，失敗 ${fail}（${((Date.now() - T0) / 1000).toFixed(1)} 秒）`);
process.exit(exitCode);
