#!/usr/bin/env node
// i18n 備援測試：node tools/tests/i18n/fallback.test.mjs [--baseline <git 參照>]
// Service Worker 更新過渡期可能出現「舊 index.html（沒有 i18n.js）＋新 app.js」。在暫存複本用 Chrome 打開，
// 確認沒有 pageerror、app.js 跑到最後（Service Worker 有註冊）、t() 退回鍵名；新 index.html 也照常。
// 另做兩個突變確認測試抓得到：拿掉備援直接用 LRI18N、把 function t 改成 const t（與內嵌主題腳本的 var t 衝突）。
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
const argv = process.argv.slice(2);
const bi = argv.indexOf('--baseline');
const baseline = bi >= 0 ? argv[bi + 1] : '7db7f16';

function findChrome() {
  return [process.env.LR_CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe'),
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => p && fs.existsSync(p));
}

const MIME = { '.html': 'text/html;charset=utf-8', '.js': 'text/javascript;charset=utf-8', '.css': 'text/css;charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
async function serve(root) {
  const server = http.createServer((req, res) => {
    const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let p = path.join(root, u.endsWith('/') ? u + 'index.html' : u);
    if (!p.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
    if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(fs.readFileSync(p));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return { origin: `http://127.0.0.1:${server.address().port}`, close: () => new Promise(r => { server.closeAllConnections?.(); server.close(() => r()); }) };
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lr-i18n-fallback-'));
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

const edit = (file, from, to) => dir => {
  const p = path.join(dir, file), s = fs.readFileSync(p, 'utf8');
  if (s.split(from).length !== 2) throw new Error(`${file} 找不到唯一的「${from}」，請更新本測試`);
  fs.writeFileSync(p, s.replace(from, () => to));
};
const FALLBACK_LINE = 'const I18N = window.LRI18N || { t: key => key, missing: [], onMissing: null };';
const T_LINE = 'function t(key, vars) { return I18N.t(key, vars); }';

let pass = 0, fail = 0, exitCode = 2;
const ok = (name, cond, detail) => { if (cond) { pass++; console.log(`✓ ${name}`); } else { fail++; console.log(`✗ ${name}\n    ${detail}`); } };

try {
  const chrome = findChrome();
  if (!chrome) throw new Error('環境不足：找不到 Chrome／Edge，請用 LR_CHROME=<執行檔路徑> 指定');
  let pwDir = process.env.LR_PW_DIR && path.resolve(process.env.LR_PW_DIR);
  if (pwDir) { if (!fs.existsSync(path.join(pwDir, 'node_modules', 'playwright-core'))) throw new Error('環境不足：LR_PW_DIR 內沒有 node_modules/playwright-core：' + pwDir); }
  else {
    pwDir = path.join(tmp, 'pw'); fs.mkdirSync(pwDir);
    fs.writeFileSync(path.join(pwDir, 'package.json'), '{"name":"lr-i18n-fallback-pw","private":true}');
    const npm = isWin ? 'npm.cmd' : 'npm';
    const r = spawnSync(isWin ? 'cmd' : npm, [...(isWin ? ['/c', npm] : []), 'install', 'playwright-core', '--no-audit', '--no-fund', '--silent'], { cwd: pwDir, encoding: 'utf8', timeout: 180000, env: { ...process.env, npm_config_cache: path.join(tmp, 'npm-cache') } });
    if (r.status !== 0) throw new Error('環境不足：npm install playwright-core 失敗（或改設 LR_PW_DIR）：' + String(r.stderr || r.error || '').slice(0, 400));
  }
  const { chromium } = createRequire(path.join(pwDir, 'x.js'))('playwright-core');

  const old = spawnSync('git', ['-C', repo, 'show', `${baseline}:web/index.html`], { maxBuffer: 64 * 1024 * 1024 });
  if (old.status !== 0) throw new Error(`環境不足：讀不到基準版本 ${baseline} 的 web/index.html`);
  const oldHtml = old.stdout;
  if (oldHtml.includes('i18n.js')) throw new Error(`基準版本 ${baseline} 的 index.html 已經載入 i18n.js，不適合當「舊 HTML」`);
  const useOldHtml = dir => fs.writeFileSync(path.join(dir, 'index.html'), oldHtml);

  const CASES = [
    { name: '舊 index.html＋新 app.js', prep: [useOldHtml], expect: 'ok', lri18n: false },
    { name: '新 index.html＋新 app.js', prep: [], expect: 'ok', lri18n: true },
    { name: '突變：拿掉備援、直接用 LRI18N（舊 index.html）', prep: [useOldHtml, edit('app.js', FALLBACK_LINE, 'const I18N = LRI18N;')], expect: /LRI18N is not defined/ },
    { name: '突變：function t 改成 const t（新 index.html）', prep: [edit('app.js', T_LINE, 'const t = (key, vars) => I18N.t(key, vars);')], expect: /Identifier 't' has already been declared/ },
  ];

  browser = await chromium.launch({ executablePath: chrome, headless: true });
  for (const [i, c] of CASES.entries()) {
    const dir = path.join(tmp, 'web' + i);
    fs.cpSync(path.join(repo, 'web'), dir, { recursive: true });
    for (const f of c.prep) f(dir);
    const srv = await serve(dir); servers.push(srv);
    const ctx = await browser.newContext({ locale: 'zh-TW', viewport: { width: 390, height: 844 } });
    await ctx.route('**/*', r => (r.request().url().startsWith(srv.origin + '/') ? r.continue() : r.abort()));
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    await page.goto(srv.origin + '/', { waitUntil: 'load' });
    if (c.expect === 'ok') {
      const reg = await page.waitForFunction(() => navigator.serviceWorker.getRegistration().then(r => r ? r.scope : null), null, { timeout: 15000 }).then(h => h.jsonValue()).catch(() => null);
      const st = await page.evaluate(() => ({ hasLR: typeof window.LRI18N === 'object', same: I18N === window.LRI18N, tFn: typeof t, key: t('no.such.key'), missingArr: Array.isArray(I18N.missing) })).catch(e => ({ error: e.message }));
      ok(`${c.name}：沒有 pageerror`, !errs.length, JSON.stringify(errs));
      ok(`${c.name}：Service Worker 已註冊`, reg === srv.origin + '/', `scope=${reg}`);
      ok(`${c.name}：${c.lri18n ? '使用 i18n.js 的 LRI18N' : '沒有 LRI18N，改用備援'}`, st.hasLR === c.lri18n && st.same === c.lri18n, JSON.stringify(st));
      ok(`${c.name}：t() 缺鍵回傳鍵名、missing 是陣列`, st.tFn === 'function' && st.key === 'no.such.key' && st.missingArr, JSON.stringify(st));
    } else {
      await page.waitForTimeout(1500);
      const reg = await page.evaluate(() => navigator.serviceWorker.getRegistration().then(r => !!r));
      ok(`${c.name}：測試抓得到（pageerror 且 Service Worker 沒註冊）`, errs.some(e => c.expect.test(e)) && !reg, `pageerror=${JSON.stringify(errs)} 已註冊=${reg}`);
    }
    await ctx.close();
  }
  exitCode = fail ? 1 : 0;
} catch (e) {
  console.error(String(e && e.message || e));
  exitCode = 2;
} finally {
  await cleanup();
}
console.log(`i18n 備援測試：通過 ${pass}，失敗 ${fail}（${((Date.now() - T0) / 1000).toFixed(1)} 秒）`);
process.exit(exitCode);
