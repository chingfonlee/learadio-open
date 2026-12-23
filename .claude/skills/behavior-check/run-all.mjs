#!/usr/bin/env node
// 行為測試彙整：node .claude/skills/behavior-check/run-all.mjs [--group playback|content] [--jobs N]
// 環境變數（LR_PW_DIR、LR_CHROME、LR_WEB_REF、LR_WEB_ROOT）原樣傳給各腳本。--jobs 預設 1（播放與定時測試對時間敏感）。
// 結束碼：0 全過；1 有失敗；2 用法錯誤或環境不足。
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const DIR = path.join(ROOT, 'tools/tests/behavior');
const GROUPS = {
  playback: ['play-button', 'sleep-preview', 'sw-redirect', 'standalone-hint'],
  content: ['copy-url', 'icons-ai-menu', 'import-feedback'],
};
const usage = msg => { console.error(`${msg}\n用法：run-all.mjs [--group ${Object.keys(GROUPS).join('|')}] [--jobs N]`); process.exit(2); };

let group = null, jobs = 1;
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--group') { group = args[++i]; if (!Object.hasOwn(GROUPS, group ?? '')) usage(`沒有這個分組：${group}`); }
  else if (args[i] === '--jobs') { jobs = Number(args[++i]); if (!Number.isInteger(jobs) || jobs < 1) usage('--jobs 要是正整數'); }
  else usage(`不認得的參數：${args[i]}`);
}

// 新增測試檔卻忘了分組時直接失敗，避免 CI 漏跑。
const known = Object.values(GROUPS).flat();
const found = fs.readdirSync(DIR).filter(f => f.endsWith('.test.mjs')).map(f => f.replace('.test.mjs', ''));
const stray = [...found.filter(n => !known.includes(n)), ...known.filter(n => !found.includes(n))];
if (stray.length) usage(`分組與 tools/tests/behavior/ 不一致：${stray.join('、')}`);

const run = name => new Promise(done => {
  const t0 = Date.now(); let out = '';
  const child = spawn(process.execPath, [path.join(DIR, name + '.test.mjs')], { cwd: ROOT, env: process.env });
  child.stdout.on('data', d => { out += d; });
  child.stderr.on('data', d => { out += d; });
  child.on('error', e => { out += e.message; });
  child.on('close', code => {
    const r = { name, code: code ?? 1, sec: Math.round((Date.now() - t0) / 1000), last: out.trim().split('\n').pop() };
    console.log(`\n===== ${name}（結束碼 ${r.code}，${r.sec} 秒）=====\n${out.trim()}`);
    done(r);
  });
});

const queue = group ? [...GROUPS[group]] : [...known], results = [];
await Promise.all(Array.from({ length: Math.min(jobs, queue.length) }, async () => {
  while (queue.length) results.push(await run(queue.shift()));
}));

console.log('\n===== 彙整 =====');
for (const r of results) console.log(`${r.code === 0 ? '通過' : r.code === 2 ? '環境不足' : '失敗'}  ${r.name}（${r.sec} 秒）  ${r.last}`);
const bad = results.filter(r => r.code !== 0);
console.log(`\n${results.length} 支：通過 ${results.length - bad.length}，未通過 ${bad.length}`);
process.exit(!bad.length ? 0 : bad.every(r => r.code === 2) ? 2 : 1);
