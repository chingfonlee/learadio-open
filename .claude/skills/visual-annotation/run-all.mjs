// 導覽標註視覺驗收：node .claude/skills/visual-annotation/run-all.mjs [--video] [--only <名稱片段>] [--list] [--lang zh|en|both]
// 依序執行 geometry／motion／stages／stages-motion／regression／showcase（--video 再錄影並驗證，輸出到暫存目錄），彙整成表；一律清理。
// --lang 預設 both：繁中跑完再以英文（LR_LANG=en）跑與語言無關的 geometry／motion／stages／stages-motion；regression、showcase 斷言繁中文字，英文一輪略過。
// 結束碼：0 全部通過；1 有失敗；2 環境不足。只連本機 127.0.0.1、合成資料；唯一的網路用途是（沒有 LR_PW_DIR 時）npm 安裝 playwright-core 到暫存目錄。
// 環境變數：LR_PW_DIR（已有的 playwright-core 資料夾，不會被刪）、LR_CHROME（Chrome／Edge 路徑）。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..', '..');
const T = 'tools/tests/visual-annotation/';
const isWin = process.platform === 'win32';
const argv = process.argv.slice(2);
const only = argv.includes('--only') ? argv[argv.indexOf('--only') + 1] : null;
const withVideo = argv.includes('--video');
const langArg = argv.includes('--lang') ? argv[argv.indexOf('--lang') + 1] : 'both';
if (!['zh', 'en', 'both'].includes(langArg)) { console.error('--lang 只接受 zh、en、both'); process.exit(2); }
const STEPS = [
  { name: 'geometry', file: T + 'geometry.test.mjs', en: true },
  { name: 'motion', file: T + 'motion.test.mjs', en: true },
  { name: 'stages', file: T + 'stages.test.mjs', en: true },
  { name: 'stages-motion', file: T + 'stages-motion.test.mjs', en: true },
  { name: 'regression', file: T + 'regression.test.mjs' },
  { name: 'showcase', file: T + 'showcase.test.mjs' },
];
if (argv.includes('--list')) { for (const s of STEPS) console.log(s.name.padEnd(14) + s.file + (s.en ? '（英文一輪也跑）' : '（只跑繁中）')); console.log('（--video）capture-video.mjs → verify-video.mjs'); process.exit(0); }
const picked = only ? STEPS.filter(s => s.name.includes(only)) : STEPS;
let steps = [...(langArg !== 'en' ? picked : []), ...(langArg !== 'zh' ? picked.filter(s => s.en).map(s => ({ ...s, name: s.name + ' [en]', lang: 'en' })) : [])];
if (!steps.length && !withVideo) { console.error('沒有符合的步驟'); process.exit(2); }

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lr-vatest-'));
let pwDir = process.env.LR_PW_DIR, ownPw = false, cleaned = false; const children = new Set();
function cleanup() {
  if (cleaned) return; cleaned = true;
  for (const c of children) { try { if (isWin) spawnSync('taskkill', ['/PID', String(c.pid), '/T', '/F'], { stdio: 'ignore' }); else process.kill(-c.pid, 'SIGKILL'); } catch { /* 已結束 */ } }
  if (isWin) spawnSync('powershell', ['-NoProfile', '-Command', `Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and $_.CommandLine.Contains('${tmp.replace(/'/g, "''")}') -and $_.ProcessId -ne ${process.pid} } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`], { stdio: 'ignore' });
  for (const d of [tmp, ownPw ? pwDir : null]) if (d) { try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch (e) { console.error('警告：無法刪除暫存 ' + d + '：' + e.message); } }
  console.log('清理：暫存目錄與瀏覽器行程已處理');
}
process.on('exit', cleanup);
for (const s of ['SIGINT', 'SIGTERM', 'SIGBREAK']) process.on(s, () => { cleanup(); process.exit(130); });

const chrome = [process.env.LR_CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => p && fs.existsSync(p));
if (!chrome) { console.error('環境不足：找不到 Chrome／Edge。請安裝或用 LR_CHROME=<路徑> 指定。'); process.exit(2); }
if (pwDir) { pwDir = path.resolve(pwDir); if (!fs.existsSync(path.join(pwDir, 'node_modules', 'playwright-core'))) { console.error('環境不足：LR_PW_DIR 內沒有 node_modules/playwright-core'); process.exit(2); } console.log('playwright-core：沿用 LR_PW_DIR=' + pwDir); }
else {
  pwDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lr-vapw-')); ownPw = true;
  console.log('playwright-core：安裝到暫存目錄 ' + pwDir + '（結束時刪除；需連到 npm registry）');
  fs.writeFileSync(path.join(pwDir, 'package.json'), '{"name":"lr-vapw","private":true}');
  const r = spawnSync(isWin ? 'cmd' : 'npm', isWin ? ['/c', 'npm.cmd', 'install', 'playwright-core', '--no-audit', '--no-fund', '--silent'] : ['install', 'playwright-core', '--no-audit', '--no-fund', '--silent'], { cwd: pwDir, encoding: 'utf8', timeout: 180000, env: { ...process.env, npm_config_cache: path.join(tmp, 'npm-cache') } });
  if (r.status !== 0) { console.error('環境不足：npm install playwright-core 失敗（需要網路，或改設 LR_PW_DIR）\n' + String(r.stderr || r.error).slice(0, 500)); process.exit(2); }
}
console.log('Chrome：' + chrome);
const env = { ...process.env, TEMP: tmp, TMP: tmp, TMPDIR: tmp, LR_PW_DIR: pwDir, LR_CHROME: chrome };

function run(file, args = [], ms = 8 * 60 * 1000, lang) {
  return new Promise(resolve => {
    const t0 = Date.now(); let out = '', timedOut = false;
    const c = spawn(process.execPath, [file, ...args], { cwd: repo, env: lang === 'en' ? { ...env, LR_LANG: 'en' } : env, stdio: ['ignore', 'pipe', 'pipe'], detached: !isWin, windowsHide: true }); children.add(c);
    const timer = setTimeout(() => { timedOut = true; try { if (isWin) spawnSync('taskkill', ['/PID', String(c.pid), '/T', '/F'], { stdio: 'ignore' }); else process.kill(-c.pid, 'SIGKILL'); } catch { /* */ } }, ms);
    c.stdout.on('data', d => { out += d; }); c.stderr.on('data', d => { out += d; });
    c.on('close', code => { clearTimeout(timer); children.delete(c); resolve({ code: timedOut ? 124 : code, out, ms: Date.now() - t0, timedOut }); });
  });
}
const tally = o => { const m = /共 (\d+) 項：通過 (\d+)，失敗 (\d+)（資訊 (\d+)/.exec(o); return m ? { pass: +m[2], fail: +m[3], info: +m[4] } : { pass: 0, fail: 0, info: 0 }; };

const rows = [];
for (const s of steps) {
  const r = await run(s.file, [], undefined, s.lang); const t = tally(r.out);
  if (r.code !== 0 && t.fail === 0) t.fail = 1;
  console.log(`${s.name} … ${r.code === 0 ? '通過' : `失敗（退出碼 ${r.code}${r.timedOut ? '，逾時' : ''}）`}`);
  rows.push({ ...s, ...t, ms: r.ms, out: r.out, code: r.code });
}
if (withVideo) {
  const vd = path.join(tmp, 'video'); fs.mkdirSync(vd);
  let r = await run(T + 'capture-video.mjs', ['--out', vd], 5 * 60 * 1000);
  rows.push({ name: 'capture-video', pass: r.code === 0 ? 1 : 0, fail: r.code === 0 ? 0 : 1, info: 0, ms: r.ms, out: r.out, code: r.code });
  if (r.code === 0) { r = await run(T + 'verify-video.mjs', [vd], 3 * 60 * 1000); const t = tally(r.out); if (r.code !== 0 && !t.fail) t.fail = 1; rows.push({ name: 'verify-video', ...t, ms: r.ms, out: r.out, code: r.code }); }
}
if (langArg !== 'zh' && picked.some(s => !s.en)) console.log('英文一輪略過：' + picked.filter(s => !s.en).map(s => s.name).join('、') + '（斷言繁中文字）');
const pad = (s, n) => { s = String(s); const w = [...s].reduce((a, ch) => a + (ch.charCodeAt(0) > 0x2e80 ? 2 : 1), 0); return s + ' '.repeat(Math.max(0, n - w)); };
console.log('\n' + pad('步驟', 22) + pad('通過', 7) + pad('失敗', 7) + pad('資訊', 7) + '耗時');
let P = 0, F = 0;
for (const r of rows) { console.log(pad(r.name, 22) + pad(r.pass, 7) + pad(r.fail, 7) + pad(r.info || '-', 7) + (r.ms / 1000).toFixed(1) + 's' + (r.fail ? '  <== 失敗' : '')); P += r.pass; F += r.fail; }
console.log(pad('合計', 22) + pad(P, 7) + pad(F, 7));
for (const r of rows.filter(x => x.fail)) { console.log(`\n--- ${r.name} 失敗摘要 ---`); console.log(r.out.split('\n').filter(l => /失敗|Error|錯誤/.test(l)).slice(0, 20).map(l => '  ' + l.slice(0, 220)).join('\n') || r.out.split('\n').slice(-12).join('\n')); }
console.log(F ? '\n結果：有失敗' : '\n結果：全部通過（腳本可驗證的部分；實機項目見 MANUAL-iphone.md）');
process.exit(F ? 1 : 0);
