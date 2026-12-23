// AI 匯入測試單一入口：node .claude/skills/radio-ai-import-test/run-all.mjs [--node-only] [--only <名稱片段>] [--repeat N] [--jobs N] [--demo-fail] [--list]
// 步驟：偵測 Chrome、準備 playwright-core（LR_PW_DIR 沿用，否則在系統暫存目錄安裝並於結束時刪除）→ 依序前景執行 → 彙整表 → 一律清理。
// 結束碼：0 全部通過；1 有失敗；2 環境缺少或用法錯誤。只用本機靜態伺服器與合成資料；唯一的網路用途是 npm 安裝 playwright-core。
// 環境變數：LR_PW_DIR（已有的 playwright-core 資料夾，不會被刪）、LR_CHROME（Chrome／Edge 路徑）、LR_REPO_ROOT（測別的副本，供 --demo-fail 使用）。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = process.env.LR_REPO_ROOT ? path.resolve(process.env.LR_REPO_ROOT) : path.resolve(here, '..', '..', '..');
const isWin = process.platform === 'win32';
const T_ALL = Date.now();
const STEP_MS = 4 * 60 * 1000;            // 單一步驟上限
const DEADLINE = T_ALL + 9.5 * 60 * 1000;   // 硬上限：到了就不再啟動新步驟，執行中的步驟也只給剩餘時間

// ---------- 參數 ----------
const argv = process.argv.slice(2);
const flag = n => argv.includes(n);
const val = n => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const bad = m => { console.error('用法錯誤：' + m); process.exit(2); };
for (const a of argv) if (a.startsWith('--') && !['--node-only', '--only', '--repeat', '--jobs', '--demo-fail', '--list'].includes(a)) bad('未知參數 ' + a);
const nodeOnly = flag('--node-only');
const only = val('--only');
if (flag('--only') && (!only || only.startsWith('--'))) bad('--only 需要名稱片段');
const repeat = flag('--repeat') ? Number(val('--repeat')) : 1;
const jobs = flag('--jobs') ? Number(val('--jobs')) : 1;
if (!Number.isInteger(jobs) || jobs < 1 || jobs > 6) bad('--jobs 需為 1～6 的整數');
if (!Number.isInteger(repeat) || repeat < 1 || repeat > 20) bad('--repeat 需為 1～20 的整數');

// ---------- 測試清單 ----------
// kind: nodetest＝node --test；script＝自訂摘要（共 N 項：通過…）；rules＝verify4-rules；check＝tools/check.mjs；layout＝tools/check-layout.mjs
const T = 'tools/tests/ai-import/';
const STEPS = [
  { name: 'parse', file: T + 'parse.test.mjs', kind: 'nodetest' },
  { name: 'data', file: T + 'data.test.mjs', kind: 'nodetest' },
  { name: 'parse-v163', file: T + 'parse-v163.test.mjs', kind: 'nodetest' },
  { name: 'parse-v165', file: T + 'parse-v165.test.mjs', kind: 'nodetest' },
  { name: 'check-script', file: T + 'check-script.test.mjs', kind: 'nodetest' },
  { name: 'verify4-rules', file: T + 'verify4-rules.test.mjs', kind: 'rules' },
  { name: 'check', file: 'tools/check.mjs', kind: 'check' },
  { name: 'probe-v163', file: T + 'probe-v163.test.mjs', kind: 'script', hybrid: true, nodeEnv: { LR_NODE_ONLY: '1' } },
  { name: 'ui', file: T + 'ui.test.mjs', kind: 'script', pw: true },
  { name: 'probe', file: T + 'probe.test.mjs', kind: 'script', pw: true },
  { name: 'probe-source', file: T + 'probe-source.test.mjs', kind: 'script', pw: true },
  { name: 'probe-flow', file: T + 'probe-flow.test.mjs', kind: 'script', pw: true },
  { name: 'fix-v163', file: T + 'fix-v163.test.mjs', kind: 'script', pw: true },
  { name: 'fix-v165', file: T + 'fix-v165.test.mjs', kind: 'script', pw: true },
  { name: 'preview-play', file: T + 'preview-play.test.mjs', kind: 'script', pw: true },
  { name: 'pv-skip', file: T + 'pv-skip.test.mjs', kind: 'script', pw: true },
  { name: 'icons', file: T + 'icons.test.mjs', kind: 'script', pw: true },
  { name: 'ios-zoom', file: T + 'ios-zoom.test.mjs', kind: 'script', pw: true },
  { name: 'empty-state', file: T + 'empty-state.test.mjs', kind: 'script', pw: true },
  { name: 'toast-actions', file: T + 'toast-actions.test.mjs', kind: 'script', pw: true },
  { name: 'verify4-ui', file: T + 'verify4-ui.test.mjs', kind: 'script', pw: true },
  { name: 'check-layout', file: 'tools/check-layout.mjs', kind: 'layout', pw: true },
];
const usesPw = s => s.pw || (s.hybrid && !nodeOnly);   // hybrid（probe-v163）：node-only 只跑 Node 部分，完整模式加瀏覽器部分
let steps = STEPS.filter(s => !nodeOnly || !s.pw);
if (only) steps = steps.filter(s => s.name.includes(only));
if (flag('--list')) { for (const s of STEPS) console.log(`${s.name.padEnd(14)} ${s.pw ? '需瀏覽器' : s.hybrid ? 'Node＋瀏覽器' : '純 Node '} ${s.file}`); process.exit(0); }
if (!steps.length && !flag('--demo-fail')) bad(`沒有符合的步驟（--only ${only}${nodeOnly ? '，且 --node-only 已排除瀏覽器測試' : ''}）`);

// ---------- 清理（一律執行） ----------
const children = new Set();
let workDir = null, tmpDir = null, ownPw = false, cleaned = false;
function killTree(pid) {
  try { if (isWin) spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' }); else process.kill(-pid, 'SIGKILL'); } catch { /* 已結束 */ }
}
// 子行程的暫存目錄（含 chrome 的 profile）都指向 tmpDir，因此命令列含 tmpDir 的行程一定是我們留下的孤兒
function sweepOrphans() {
  if (!tmpDir) return 0;
  let n = 0;
  if (isWin) {
    const ps = `$k=0; Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and $_.CommandLine.Contains('${tmpDir.replace(/'/g, "''")}') -and $_.ProcessId -ne ${process.pid} } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue; $k++ }; Write-Output $k`;
    const r = spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', ps], { encoding: 'utf8' });
    n = Number((r.stdout || '').trim()) || 0;
  } else {
    const r = spawnSync('pkill', ['-9', '-f', tmpDir]); n = r.status === 0 ? 1 : 0;
  }
  return n;
}
function cleanup() {
  if (cleaned) return; cleaned = true;
  for (const c of children) killTree(c.pid);
  const orphans = sweepOrphans();
  if (orphans) console.log(`清理：結束 ${orphans} 個殘留行程`);
  for (const d of [tmpDir, ownPw ? workDir : null]) if (d) { try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch (e) { console.error('警告：無法刪除暫存 ' + d + '：' + e.message); } }
  if (tmpDir || ownPw) console.log('清理：暫存目錄已刪除');
}
process.on('exit', cleanup);
for (const sig of ['SIGINT', 'SIGTERM', 'SIGBREAK']) process.on(sig, () => { console.error(`\n收到 ${sig}，清理中…`); cleanup(); process.exit(130); });
process.on('uncaughtException', e => { console.error('執行錯誤：' + (e.stack || e)); cleanup(); process.exit(2); });

// ---------- 子行程 ----------
function run(cmdArgs, env, timeoutMs, cwd = repo) {
  return new Promise(resolve => {
    const t0 = Date.now(); let out = '', timedOut = false;
    const c = spawn(process.execPath, cmdArgs, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'], detached: !isWin, windowsHide: true });
    children.add(c);
    const timer = setTimeout(() => { timedOut = true; killTree(c.pid); }, timeoutMs);
    c.stdout.on('data', d => { out += d; }); c.stderr.on('data', d => { out += d; });
    c.on('close', code => { clearTimeout(timer); children.delete(c); resolve({ code: timedOut ? 124 : code, out, ms: Date.now() - t0, timedOut }); });
    c.on('error', e => { clearTimeout(timer); children.delete(c); resolve({ code: 2, out: String(e), ms: Date.now() - t0, timedOut }); });
  });
}

// ---------- 解析各腳本輸出成 通過／失敗／資訊 ----------
const count = (re, s) => (s.match(re) || []).length;
function tally(step, r) {
  const o = r.out; let pass = 0, fail = 0, info = 0, m;
  if (step.kind === 'nodetest') {
    pass = +((/^(?:ℹ|#) pass (\d+)/m.exec(o) || [])[1] || 0); fail = +((/^(?:ℹ|#) fail (\d+)/m.exec(o) || [])[1] || 0);
    info = +((/^(?:ℹ|#) skipped (\d+)/m.exec(o) || [])[1] || 0);
  } else if (step.kind === 'rules') {
    pass = +((/單行案例 \d+ 種；通過 (\d+)/.exec(o) || [])[1] || 0) + count(/^\s+通過/gm, o); fail = +((/誤傷／偏差失敗 (\d+)/.exec(o) || [])[1] || 0); info = count(/^\s+判斷性/gm, o);
  } else if (step.kind === 'check') {
    if (r.code === 0) pass = 1; else fail = 1;
  } else if (step.kind === 'layout') {
    pass = count(/^PASS /gm, o); fail = count(/^FAIL /gm, o);
  } else if ((m = /共 (\d+) 項：通過 (\d+)，失敗 (\d+)(?:（資訊 (\d+))?/.exec(o))) {
    pass = +m[2]; fail = +m[3]; info = +(m[4] || 0);
    if (!m[4]) info = count(/^\s+資訊/gm, o);
  }
  return { pass, fail, info };
}

// ---------- 環境：Chrome 與 playwright-core ----------
function findChrome() {
  const c = [process.env.LR_CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe'),
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
  return c.find(p => p && fs.existsSync(p));
}
tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lr-aitest-tmp-'));   // 子行程的 TEMP；孤兒行程判斷與整批刪除都靠它
const childEnv = { TEMP: tmpDir, TMP: tmpDir, TMPDIR: tmpDir };
let chrome;
if (steps.some(usesPw) && !flag('--demo-fail')) {
  chrome = findChrome();
  if (!chrome) { console.error('環境不足：找不到 Chrome／Edge。請安裝 Chrome，或用 LR_CHROME=<執行檔路徑> 指定；或改用 --node-only。'); process.exit(2); }
  if (process.env.LR_PW_DIR) {
    workDir = path.resolve(process.env.LR_PW_DIR);
    if (!fs.existsSync(path.join(workDir, 'node_modules', 'playwright-core'))) { console.error('環境不足：LR_PW_DIR 內沒有 node_modules/playwright-core：' + workDir); process.exit(2); }
    console.log('playwright-core：沿用 LR_PW_DIR=' + workDir);
  } else {
    workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lr-aitest-pw-')); ownPw = true;
    console.log('playwright-core：安裝到暫存目錄 ' + workDir + '（結束時刪除；需要連到 npm registry）');
    fs.writeFileSync(path.join(workDir, 'package.json'), '{"name":"lr-aitest-pw","private":true}');
    const npm = isWin ? 'npm.cmd' : 'npm';
    const r = spawnSync(isWin ? 'cmd' : npm, isWin ? ['/c', npm, 'install', 'playwright-core', '--no-audit', '--no-fund', '--silent'] : ['install', 'playwright-core', '--no-audit', '--no-fund', '--silent'], { cwd: workDir, encoding: 'utf8', timeout: 180000, env: { ...process.env, ...childEnv, npm_config_cache: path.join(tmpDir, 'npm-cache') } });
    if (r.status !== 0) { console.error('環境不足：npm install playwright-core 失敗（需要網路連到 npm registry，或改設 LR_PW_DIR／用 --node-only）：\n' + (r.stderr || r.error || '').toString().slice(0, 600)); process.exit(2); }
  }
  console.log('Chrome：' + chrome);
}
const env = { ...childEnv, ...(workDir ? { LR_PW_DIR: workDir } : {}), ...(chrome ? { LR_CHROME: chrome } : {}) };

// ---------- 執行 ----------
const fmt = ms => (ms / 1000).toFixed(1) + 's';
const pad = (s, n) => { s = String(s); const w = [...s].reduce((a, ch) => a + (ch.charCodeAt(0) > 0x2e80 ? 2 : 1), 0); return s + ' '.repeat(Math.max(0, n - w)); };
async function runOne(s, round) {
  const left = DEADLINE - Date.now();
  if (left < 5000) { console.log(`[${round}] ${s.name} … 未執行（超過總時間上限）`); return { s, pass: 0, fail: 1, info: 0, ms: 0, code: 124, why: '超過總時間上限，未執行' }; }
  const stepEnv = { ...env, ...(nodeOnly && s.nodeEnv ? s.nodeEnv : {}) };
  const args = s.kind === 'nodetest' ? ['--test', s.file] : [s.file];
  const r = await run(args, stepEnv, Math.min(STEP_MS, left));
  const t = tally(s, r);
  if (r.code !== 0 && t.fail === 0) t.fail = 1;                  // 退出碼非零但沒有失敗計數（逾時、環境錯誤、崩潰）也算失敗
  if (r.code === 0 && s.kind !== 'check' && t.pass + t.fail === 0) { t.fail = 1; r.why = '輸出無法解析出任何項目'; }
  console.log(`[${round}] ${s.name} … ${r.code === 0 ? '通過' : `失敗（退出碼 ${r.code}${r.timedOut ? '，逾時' : ''}）`}`);
  return { s, ...t, ms: r.ms, code: r.code, out: r.out, timedOut: r.timedOut, why: r.why };
}
async function runRound(list, round) {
  const rows = new Array(list.length);
  const seq = list.map((s, i) => i).filter(i => jobs === 1 || !usesPw(list[i]));       // 純 Node 步驟一律依序
  const par = list.map((s, i) => i).filter(i => !seq.includes(i));
  for (const i of seq) rows[i] = await runOne(list[i], round);
  let next = 0;                                                                     // --jobs N：瀏覽器步驟以 N 個工作者並行（各用自己的埠與瀏覽器）
  await Promise.all(Array.from({ length: Math.min(jobs, par.length) }, async () => { while (next < par.length) { const i = par[next++]; rows[i] = await runOne(list[i], round); } }));
  return rows;
}
function printTable(rows, title) {
  console.log(`\n${title}`);
  console.log(pad('檔案', 16) + pad('通過', 7) + pad('失敗', 7) + pad('資訊/已知限制', 15) + '耗時');
  let P = 0, F = 0, I = 0, M = 0;
  for (const r of rows) {
    console.log(pad(r.s.name, 16) + pad(r.pass, 7) + pad(r.fail, 7) + pad(r.info || '-', 15) + fmt(r.ms) + (r.fail ? '  <== 失敗' : ''));
    P += r.pass; F += r.fail; I += r.info; M += r.ms;
  }
  console.log(pad('合計', 16) + pad(P, 7) + pad(F, 7) + pad(I, 15) + fmt(M));
  for (const r of rows.filter(x => x.fail)) {
    console.log(`\n--- ${r.s.name} 失敗摘要（${r.why || '退出碼 ' + r.code}）---`);
    const lines = String(r.out || '').split('\n').filter(l => /失敗|偏差|not ok|✖|FAIL|Error|錯誤|環境不足|請設定/.test(l));
    console.log((lines.length ? lines : String(r.out || '').split('\n').slice(-15)).slice(0, 25).map(l => '  ' + l.slice(0, 220)).join('\n'));
  }
  return { P, F, I };
}

async function demoFail() {
  // 在暫存副本裡把 sw.js 的快取版本改錯，確認本入口真的回報失敗並以非零結束
  const copy = path.join(tmpDir, 'demo-repo');
  for (const d of ['web', 'tools', '.claude']) fs.cpSync(path.join(repo, d), path.join(copy, d), { recursive: true, filter: p => !p.includes('screenshots') });
  const sw = path.join(copy, 'web', 'sw.js');
  fs.writeFileSync(sw, fs.readFileSync(sw, 'utf8').replace(/(const CACHE = '[^']*?)v(\d+)'/, "$1v9999'"));
  console.log('demo-fail：已在暫存副本把 sw.js 快取版本改成 v9999（產品檔未動），以 --node-only 執行副本…\n');
  const r = await run([path.join(copy, '.claude/skills/radio-ai-import-test/run-all.mjs'), '--node-only'], { ...childEnv, LR_REPO_ROOT: copy }, STEP_MS, copy);
  console.log(r.out.split('\n').filter(l => /^\[|^檔案|^合計|^(check|parse|data|verify4|probe)/.test(l)).join('\n'));
  const okDemo = r.code === 1;
  console.log(`\ndemo-fail 結果：副本退出碼 ${r.code}（預期 1）→ ${okDemo ? '通過，失敗時確實非零' : '失敗，入口沒有正確回報失敗'}`);
  process.exit(okDemo ? 0 : 1);
}

if (flag('--demo-fail')) await demoFail();

console.log(`AI 匯入測試：${steps.length} 個步驟 × ${repeat} 輪${nodeOnly ? '（僅純 Node）' : ''}${only ? `（--only ${only}）` : ''}；repo=${repo}`);
const all = [];
for (let i = 1; i <= repeat; i++) {
  const rows = await runRound(steps, `${i}/${repeat}`);
  all.push(printTable(rows, `第 ${i}/${repeat} 輪結果`));
}
const sum = all.reduce((a, x) => ({ P: a.P + x.P, F: a.F + x.F, I: a.I + x.I }), { P: 0, F: 0, I: 0 });
const failedRounds = all.filter(x => x.F).length;
console.log(`\n總計：${repeat} 輪，通過 ${sum.P}，失敗 ${sum.F}，資訊 ${sum.I}，失敗的輪數 ${failedRounds}，總耗時 ${fmt(Date.now() - T_ALL)}`);
console.log(sum.F ? '結果：有失敗（退出碼 1）' : '結果：全部通過（退出碼 0）');
process.exitCode = sum.F ? 1 : 0;
