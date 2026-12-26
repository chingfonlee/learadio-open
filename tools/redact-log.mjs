// 公開倉庫的 Actions 紀錄任何人都看得到：逐行濾掉 workers.dev 主機名稱與電子郵件。
// 用法：<指令> 2>&1 | node tools/redact-log.mjs（workflow 要設 shell: bash，靠 pipefail 保留前一個指令的失敗）
import readline from 'node:readline';

const ANSI = /\x1b\[[0-9;]*[A-Za-z]/g;
const redact = s => s.replace(ANSI, '')
  .replace(/(?:[a-z0-9_-]+\.)+workers\.dev/gi, '[已隱藏].workers.dev')
  .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[已隱藏的電子郵件]');

for await (const line of readline.createInterface({ input: process.stdin, crlfDelay: Infinity })) console.log(redact(line));
