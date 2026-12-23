// 部署後線上檢查：node tools/check-live.mjs [--url <網址>]… [--expect vNNN] [--timeout 秒] [--quick]
// 預設檢查正式站網址 learadio.licf.dev；--url 可重複，用來檢查預覽網址。
// 每個網址：首頁 200＋X-Robots-Tag noindex、app.js 與 sw.js 的版本＝預期版本、/privacy/ 200＋noindex、robots.txt 全擋、不存在的路徑回 404。
// 自訂網域的邊緣快取部署後 1～2 分鐘可能偶爾回舊版：版本要「連續 3 次（間隔 5 秒）」一致才算通過，逾時（預設 240 秒）才判失敗。
// 只送 GET、不帶任何個人資料或金鑰；預期版本預設讀 web/app.js 的 APP_VERSION。結束碼：0 通過；1 失敗；2 用法錯誤。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const vals = n => argv.flatMap((a, i) => a === n ? [argv[i + 1]] : []);
const bad = m => { console.error('用法錯誤：' + m); process.exit(2); };
for (const [i, a] of argv.entries()) if (a.startsWith('--') && !['--url', '--expect', '--timeout', '--quick'].includes(a)) bad('未知參數 ' + a); else if (['--url', '--expect', '--timeout'].includes(a) && (!argv[i + 1] || argv[i + 1].startsWith('--'))) bad(a + ' 需要值');

const DEFAULT_URLS = ['https://learadio.licf.dev'];
const urls = (vals('--url').length ? vals('--url') : DEFAULT_URLS).map(u => u.replace(/\/+$/, ''));
for (const u of urls) if (!/^https:\/\/[^/]+$/.test(u)) bad('網址要是 https://主機（不含路徑）：' + u);
const appSrc = fs.readFileSync(path.join(root, 'web', 'app.js'), 'utf8');
const expect = vals('--expect')[0] || (/const APP_VERSION = '(v\d+)'/.exec(appSrc) || [])[1];
if (!/^v\d+$/.test(expect || '')) bad('找不到預期版本（--expect vNNN）');
const TIMEOUT = (Number(vals('--timeout')[0]) || 240) * 1000;
const NEED = argv.includes('--quick') ? 1 : 3, GAP = 5000;
const UA = { 'user-agent': 'learadio-deploy-check' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const get = async u => { const r = await fetch(u, { headers: UA, redirect: 'manual', signal: AbortSignal.timeout(15000) }); return { status: r.status, robots: r.headers.get('x-robots-tag') || '', text: await r.text() }; };

let fails = 0;
const ok = (c, m) => { console.log(`  ${c ? '通過' : '失敗'} ${m}`); if (!c) fails++; };

async function versions(base) {
  const [a, s] = await Promise.all([get(base + '/app.js'), get(base + '/sw.js')]);
  const av = (/const APP_VERSION = '(v\d+)'/.exec(a.text) || [])[1] || `(${a.status})`;
  const cv = (/const CACHE = '[^']*?(v\d+)'/.exec(s.text) || [])[1] || `(${s.status})`;
  return { av, cv };
}

for (const base of urls) {
  console.log(`\n== ${base}（預期 ${expect}）`);
  // 1. 版本：連續 NEED 次一致
  const t0 = Date.now(); let streak = 0, last = null, tries = 0, err = '';
  while (Date.now() - t0 < TIMEOUT) {
    tries++;
    try { last = await versions(base); err = ''; } catch (e) { last = null; err = e.message; }
    if (last && last.av === expect && last.cv === expect) { if (++streak >= NEED) break; } else streak = 0;
    await sleep(GAP);
  }
  ok(streak >= NEED, `版本 app.js=${last ? last.av : '?'}、sw.js=${last ? last.cv : '?'}，連續 ${streak}/${NEED} 次一致（共抓 ${tries} 次，${Math.round((Date.now() - t0) / 1000)} 秒）${err ? '；最後錯誤 ' + err : ''}`);
  // 2. 其他檢查
  try {
    const home = await get(base + '/');
    ok(home.status === 200, `首頁 ${home.status}`);
    ok(/noindex/i.test(home.robots), `首頁 X-Robots-Tag「${home.robots}」含 noindex`);
    const pv = await get(base + '/privacy/');
    ok(pv.status === 200, `/privacy/ ${pv.status}`);
    ok(/noindex/i.test(pv.robots), `/privacy/ X-Robots-Tag 含 noindex`);
    const rb = await get(base + '/robots.txt');
    ok(rb.status === 200 && /^Disallow:\s*\/\s*$/m.test(rb.text), `robots.txt ${rb.status}，含 Disallow: /`);
    const nf = await get(base + '/__lr-check-' + Date.now().toString(36));
    ok(nf.status === 404, `不存在的路徑 ${nf.status}（預期 404）`);
  } catch (e) { ok(false, '連線錯誤：' + e.message); }
}
console.log(fails ? `\n結果：${fails} 項失敗` : '\n結果：全部通過');
process.exit(fails ? 1 : 0);
