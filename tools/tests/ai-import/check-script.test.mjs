// tools/check.mjs 的「index.html 的本站 script 必須列在 sw.js SHELL」檢查：node --test tools/tests/ai-import/check-script.test.mjs
// 用暫存副本（web/ 與 tools/check.mjs 複製到系統暫存目錄）驗證：正常通過、漏列時真的失敗；不改動產品檔，跑完刪除暫存。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const run = tmp => spawnSync(process.execPath, [path.join(tmp, 'tools', 'check.mjs')], { encoding: 'utf8' });
function copyTree(from, to) { fs.cpSync(from, to, { recursive: true }); }
function withCopy(fn) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lr-check-'));
  try {
    copyTree(path.join(repo, 'web'), path.join(tmp, 'web'));
    fs.mkdirSync(path.join(tmp, 'tools')); fs.copyFileSync(path.join(repo, 'tools', 'check.mjs'), path.join(tmp, 'tools', 'check.mjs'));
    return fn(tmp);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
const editSw = (tmp, f) => { const p = path.join(tmp, 'web', 'sw.js'); fs.writeFileSync(p, f(fs.readFileSync(p, 'utf8'))); };

test('未修改的副本：check.mjs 通過', () => withCopy(tmp => {
  const r = run(tmp); assert.equal(r.status, 0, r.stderr + r.stdout);
}));

test('SHELL 漏列 ai-import-parse.js：check.mjs 必須失敗並點名該檔', () => withCopy(tmp => {
  editSw(tmp, s => s.replace(" 'ai-import-parse.js',", ''));
  const r = run(tmp);
  assert.equal(r.status, 1, '漏列時應失敗：' + r.stdout);
  assert.match(r.stderr, /<script src="\/ai-import-parse\.js">.*SHELL/);
}));

test('SHELL 漏列 app.js 與 ai-import-data.js：兩個都被點名', () => withCopy(tmp => {
  editSw(tmp, s => s.replace("'app.js', ", '').replace("'ai-import-data.js', ", ''));
  const r = run(tmp);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /\/app\.js/); assert.match(r.stderr, /\/ai-import-data\.js/);
}));
