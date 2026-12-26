// 驗證 preview.yml／deploy.yml 不會把 workers.dev 網址或電子郵件寫進公開的紀錄與摘要，且失敗不會被過濾蓋掉。
// 執行：node tools/tests/ci/redact-log.test.mjs（不連網、不需金鑰；全部用合成輸出）。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const BASH = process.env.LR_BASH || (process.platform === 'win32' ? 'C:/Program Files/Git/bin/bash.exe' : 'bash');
const HOST = 'abcd1234-learadio.synthetic-acct.workers.dev', URL_ = 'https://' + HOST;
const PROD = 'learadio.synthetic-acct.workers.dev', MAIL = 'owner.test@example.com';
const SHA = '0123456789abcdef';
const LEAK = /synthetic-acct|abcd1234|owner\.test|example\.com/;

let fails = 0;
const ok = (c, m, extra) => { console.log(`${c ? '通過' : '失敗'} ${m}`); if (!c) { fails++; if (extra) console.log(extra); } };

function step(file, name) {
  const lines = fs.readFileSync(path.join(root, '.github/workflows', file), 'utf8').split('\n');
  const a = lines.findIndex(l => l === `      - name: ${name}`);
  if (a < 0) throw new Error(`${file} 找不到步驟「${name}」`);
  let b = lines.findIndex((l, i) => i > a && /^ {6}- /.test(l)); if (b < 0) b = lines.length;
  const s = lines.slice(a, b), r = s.findIndex(l => /^ {8}run: /.test(l));
  const one = s[r].slice(13);
  const run = one === '|' ? s.slice(r + 1).filter(l => !l.trim() || l.startsWith(' '.repeat(10))).map(l => l.slice(10)).join('\n') : one;
  return { run, bash: s.some(l => /^ {8}shell: bash\b/.test(l)) };
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lr-redact-'));
const posix = p => p.replace(/\\/g, '/');
fs.writeFileSync(path.join(tmp, 'npx'), `#!/usr/bin/env bash
cat <<'X'
Total Upload: 10 KiB
\x1b[32mWorker Version ID: 11111111-2222\x1b[0m
Version Preview URL: ${URL_}
  ${PROD}
  learadio.licf.dev (custom domain)
logged in with ${MAIL}
X
exit "\${FAKE_NPX_EXIT:-0}"
`);
fs.writeFileSync(path.join(tmp, 'npx-nourl'), '#!/usr/bin/env bash\necho "Uploaded"\n');
fs.writeFileSync(path.join(tmp, 'node'), `#!/usr/bin/env bash
if [ "$1" = tools/check-live.mjs ]; then
  if [ "$2 $3 $4" != "--url ${URL_} --quick" ]; then echo BAD_ARGS; exit 9; fi
  echo "== $3"; echo "getaddrinfo ENOTFOUND ${HOST}" >&2; exit "\${FAKE_LIVE_EXIT:-0}"
fi
shift; exec "${posix(process.execPath)}" "${posix(root)}/tools/redact-log.mjs" "$@"
`);
for (const f of ['npx', 'npx-nourl', 'node']) fs.chmodSync(path.join(tmp, f), 0o755);

function run(st, env = {}, pre = '') {
  const out = path.join(tmp, 'output'), sum = path.join(tmp, 'summary');
  fs.writeFileSync(out, ''); fs.writeFileSync(sum, '');
  const script = path.join(tmp, 'step.sh');
  fs.writeFileSync(script, `export PATH="$(cd "$(dirname "$0")" && pwd):$PATH"\n${pre}\n${st.run}\n`);
  const flags = st.bash ? ['--noprofile', '--norc', '-eo', 'pipefail'] : ['-e'];
  const r = spawnSync(BASH, [...flags, posix(script)], { cwd: tmp, encoding: 'utf8',
    env: { ...process.env, GITHUB_SHA: SHA, GITHUB_REF_NAME: 'test', GITHUB_OUTPUT: posix(out), GITHUB_STEP_SUMMARY: posix(sum), ...env } });
  if (r.error) throw r.error;
  const raw = r.stdout + r.stderr;
  return { code: r.status, raw, log: raw.split('\n').filter(l => !l.startsWith('::add-mask::')).join('\n'),
    masks: [...raw.matchAll(/^::add-mask::(.*?)\r?$/gm)].map(m => m[1]), out: fs.readFileSync(out, 'utf8'), sum: fs.readFileSync(sum, 'utf8') };
}

try {
  const up = step('preview.yml', '上傳預覽版本（不部署）');
  let r = run(up);
  ok(r.code === 0, '預覽上傳：成功時結束碼 0', r.raw);
  ok(!LEAK.test(r.log), '預覽上傳：紀錄沒有網址與電子郵件', r.log);
  ok(/Worker Version ID: 11111111-2222/.test(r.log) && /learadio\.licf\.dev/.test(r.log), '預覽上傳：其他輸出仍保留（版本 ID、正式網址）', r.log);
  ok(r.masks.includes(URL_) && r.masks.includes(HOST), '預覽上傳：網址與主機名稱都登記遮罩', r.raw);
  ok(r.out.trim() === 'url=' + URL_, '預覽上傳：後續步驟仍拿得到網址', r.out);
  r = run(up, { FAKE_NPX_EXIT: '3' });
  ok(r.code !== 0 && !r.out, '預覽上傳：wrangler 失敗時步驟失敗、不輸出網址', r.raw);
  ok(!LEAK.test(r.log), '預覽上傳：失敗時紀錄也沒有網址與電子郵件', r.log);
  r = run(up, {}, 'npx() { npx-nourl; }');
  ok(r.code !== 0 && /找不到預覽網址/.test(r.log), '預覽上傳：沒有網址時失敗並說明原因', r.raw);

  const live = step('preview.yml', '檢查預覽網址');
  ok(!/\$\{\{/.test(live.run), '預覽檢查：指令列沒有直接代入網址', live.run);
  r = run(live, { PREVIEW_URL: URL_ });
  ok(r.code === 0 && !LEAK.test(r.log), '預覽檢查：通過且紀錄沒有網址', r.raw);
  r = run(live, { PREVIEW_URL: URL_, FAKE_LIVE_EXIT: '1' });
  ok(r.code !== 0 && !LEAK.test(r.log), '預覽檢查：檢查失敗時步驟失敗且紀錄沒有網址', r.raw);

  const sm = step('preview.yml', '摘要');
  ok(!/outputs\.url/.test(sm.run), '預覽摘要：沒有引用網址', sm.run);
  r = run(sm);
  ok(r.code === 0 && r.sum.includes('`0123456`') && !LEAK.test(r.sum), '預覽摘要：可執行，含 commit、沒有網址', r.sum + r.raw);

  const dep = step('deploy.yml', '部署（wrangler deploy）');
  r = run(dep);
  ok(r.code === 0 && !LEAK.test(r.log) && /learadio\.licf\.dev/.test(r.log), '部署：成功，紀錄只留正式網址', r.raw);
  r = run(dep, { FAKE_NPX_EXIT: '3' });
  ok(r.code !== 0 && !LEAK.test(r.log), '部署：wrangler 失敗時步驟失敗且紀錄沒有網址', r.raw);
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }

console.log(fails ? `\n失敗 ${fails} 項` : '\n全部通過');
process.exit(fails ? 1 : 0);
