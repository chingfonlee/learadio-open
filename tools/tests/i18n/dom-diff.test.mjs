#!/usr/bin/env node
// i18n-dom-diff 突變測試：node tools/tests/i18n/dom-diff.test.mjs
// 在暫存複本裡對 web/ 做小改動，確認 dom-diff 會失敗並指出正確位置；沒改的複本要通過。不會動到真正的 web/。
// 需要 Chrome／Edge（LR_CHROME）與 playwright-core（LR_PW_DIR；沒設就暫裝到暫存目錄，結束時刪除）。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const T0 = Date.now();
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const realWeb = path.join(repo, 'web');
const script = path.join(repo, 'tools', 'i18n-dom-diff.mjs');
const isWin = process.platform === 'win32';

const hashDir = dir => {
  const h = crypto.createHash('sha256');
  const walk = d => { for (const n of fs.readdirSync(d).sort()) { const p = path.join(d, n); if (fs.statSync(p).isDirectory()) walk(p); else h.update(path.relative(dir, p) + '\0').update(fs.readFileSync(p)); } };
  walk(dir);
  return h.digest('hex');
};

const edit = (file, from, to) => web => {
  const p = path.join(web, file), s = fs.readFileSync(p, 'utf8');
  if (s.split(from).length !== 2) throw new Error(`${file} 找不到唯一的「${from}」`);
  fs.writeFileSync(p, s.replace(from, to));
};
const append = (file, text) => web => fs.appendFileSync(path.join(web, file), text);

const CASES = [
  { name: '沒改動的複本', mutate: () => {}, args: ['--only', 'home,about,ai-preview', '--widths', '323,430'], expect: 0, must: ['i18n-dom-diff 通過'], mustNot: ['差異 '] },
  { name: '(a) 按鈕文字改一個字', mutate: edit('index.html', '＋ 新增電台</button>', '＋ 新增電臺</button>'), args: ['--only', 'home', '--widths', '375'], expect: 1,
    must: ['[首頁] 寬度 375px innerText 第', '[首頁] 寬度 375px 文字 #btnAdd 文字', '基準：＋ 新增電台', '目前：＋ 新增電臺'] },
  { name: '(b) aria-label 少一個半形空白', mutate: edit('index.html', 'aria-label="關於 LeaRadio"', 'aria-label="關於LeaRadio"'), args: ['--only', 'about', '--widths', '375'], expect: 1,
    must: ['[版權說明] 寬度 375px 屬性 #btnIntro @aria-label', '基準：關於 LeaRadio', '目前：關於LeaRadio', '1 筆差異'] },
  { name: '(c) 元素寬度改變', mutate: append('styles.css', '\n#btnAdd{width:90%}\n'), args: ['--only', 'home', '--widths', '323,430'], expect: 1,
    must: ['[首頁] 寬度 323px 位置 #btnAdd\n', '[首頁] 寬度 430px 位置 #btnAdd\n', '2 筆差異'], mustNot: ['innerText 第', ' 屬性 #', ' 文字 #'] },
];

const run = (args, env) => new Promise(resolve => {
  const c = spawn(process.execPath, [script, ...args], { cwd: repo, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  c.stdout.on('data', d => { out += d; });
  c.stderr.on('data', d => { out += d; });
  c.on('close', code => resolve({ code, out }));
});

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lr-domdiff-test-'));
let fail = 0;
const before = hashDir(realWeb);
try {
  let pwDir = process.env.LR_PW_DIR;
  if (!pwDir) {
    pwDir = path.join(tmp, 'pw'); fs.mkdirSync(pwDir);
    fs.writeFileSync(path.join(pwDir, 'package.json'), '{"name":"lr-domdiff-test-pw","private":true}');
    const npm = isWin ? 'npm.cmd' : 'npm';
    const r = spawnSync(isWin ? 'cmd' : npm, [...(isWin ? ['/c', npm] : []), 'install', 'playwright-core', '--no-audit', '--no-fund', '--silent'], { cwd: pwDir, encoding: 'utf8', timeout: 180000, env: { ...process.env, npm_config_cache: path.join(tmp, 'npm-cache') } });
    if (r.status !== 0) throw new Error('環境不足：npm install playwright-core 失敗（或改設 LR_PW_DIR）');
  }
  const env = { ...process.env, LR_PW_DIR: pwDir };
  for (const c of CASES) {
    const t1 = Date.now();
    const web = path.join(tmp, 'case-' + CASES.indexOf(c), 'web');
    fs.cpSync(realWeb, web, { recursive: true });
    c.mutate(web);
    const { code, out } = await run(['--current', web, ...c.args], env);
    const missing = c.must.filter(m => !out.includes(m));
    const extra = (c.mustNot || []).filter(m => out.includes(m));
    const ok = code === c.expect && !missing.length && !extra.length;
    if (!ok) fail++;
    console.log(`${ok ? '通過' : '失敗'} ${c.name}（結束碼 ${code}，預期 ${c.expect}；${((Date.now() - t1) / 1000).toFixed(1)} 秒）`);
    if (!ok) {
      if (missing.length) console.log('  輸出缺少：' + missing.map(m => JSON.stringify(m)).join('、'));
      if (extra.length) console.log('  不應出現：' + extra.map(m => JSON.stringify(m)).join('、'));
      console.log(out.split('\n').map(l => '  | ' + l).join('\n'));
    } else for (const l of out.split('\n').filter(l => /^差異|^    (基準|目前)/.test(l)).slice(0, 9)) console.log('  | ' + l);
  }
  if (hashDir(realWeb) !== before) { fail++; console.log('失敗 真正的 web/ 在測試期間被改動'); }
  else console.log('通過 真正的 web/ 沒有被改動');
} catch (e) {
  console.error('執行錯誤：' + (e && e.message || e));
  fail = fail || 1;
} finally {
  try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch (e) { console.error('警告：無法刪除暫存目錄 ' + tmp + '：' + e.message); }
}
console.log(`\ndom-diff 突變測試：${CASES.length + 1} 項，失敗 ${fail}；耗時 ${((Date.now() - T0) / 1000).toFixed(1)} 秒`);
process.exit(fail ? 1 : 0);
