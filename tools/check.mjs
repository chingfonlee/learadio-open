// 部署前手動執行：node tools/check.mjs（無外部相依）。通過回傳 0，失敗列出原因並回傳 1。
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');   // 路徑含空白或非 ASCII 也可用
const W = p => path.join(root, 'web', p);
const read = p => fs.readFileSync(W(p), 'utf8');
const errs = [];
const bad = m => errs.push(m);

// 1. 版本一致
const av = /const APP_VERSION = '(v\d+)'/.exec(read('app.js'));
const cv = /const CACHE = '[^']*?(v\d+)'/.exec(read('sw.js'));
if (!av) bad('web/app.js 找不到 APP_VERSION');
if (!cv) bad('web/sw.js 找不到 CACHE 版本');
if (av && cv && av[1] !== cv[1]) bad(`版本不一致：APP_VERSION=${av[1]}，sw.js CACHE=${cv[1]}`);

// 2. CSP 含內嵌主題腳本雜湊
const html = read('index.html');
const inl = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
if (inl.length !== 1) bad(`web/index.html 應有 1 個內嵌腳本，實際 ${inl.length}`);
else {
  const h = 'sha256-' + crypto.createHash('sha256').update(inl[0][1], 'utf8').digest('base64');
  if (!read('_headers').includes(`'${h}'`)) bad(`web/_headers 的 CSP 不含內嵌腳本雜湊 ${h}`);
}

// 3. 無 CRLF
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
for (const f of walk(path.join(root, 'web'))) {
  const n = path.basename(f);
  if (/\.(html|js|css|json|txt|webmanifest)$/.test(n) || n === '_headers') if (fs.readFileSync(f, 'utf8').includes('\r')) bad(`含 CRLF：${path.relative(root, f)}`);
}

// 3b. sw.js 的 SHELL 預快取清單：每個檔案都要存在（'./' 對應 index.html）
const shell = /const SHELL = \[([\s\S]*?)\];/.exec(read('sw.js'));
if (!shell) bad('web/sw.js 找不到 SHELL 清單');
else for (const m of shell[1].matchAll(/'([^']+)'/g)) {
  const f = m[1] === './' ? 'index.html' : m[1];
  if (!fs.existsSync(W(f))) bad(`sw.js 的 SHELL 列了不存在的檔案：${m[1]}`);
}

// 3c. index.html 內所有本站 <script src="/x.js"> 都必須列在 sw.js 的 SHELL（否則離線或舊快取時該腳本載不到）
if (shell) {
  const inShell = new Set([...shell[1].matchAll(/'([^']+)'/g)].map(m => m[1].replace(/^\.?\//, '')));
  for (const m of html.matchAll(/<script\b[^>]*\bsrc=["'](\/[^"'?#]+)[^"']*["']/g)) {
    const f = m[1].replace(/^\//, '');
    if (!inShell.has(f)) bad(`web/index.html 的 <script src="${m[1]}"> 沒有列在 web/sw.js 的 SHELL 預快取清單`);
  }
}

// 4. 不該存在的檔案與目錄
const gone = ['sitemap.xml', 'llms.txt', 'news', 'police', 'music', 'western-pop', 'j-pop', 'k-pop', 'rock', 'guitar', 'classical', 'symphony', 'piano', 'jazz', 'light-music', 'sleep', 'fitness', 'anime'];
for (const g of gone) if (fs.existsSync(W(g))) bad(`web/${g} 不應存在`);

// 5. robots 與 noindex
if (!/^Disallow:\s*\/\s*$/m.test(read('robots.txt'))) bad('web/robots.txt 缺少 Disallow: /');
for (const p of ['index.html', 'privacy/index.html']) if (!/<meta name="robots" content="[^"]*noindex/.test(read(p))) bad(`web/${p} 缺少 noindex`);
if (!/X-Robots-Tag:\s*noindex/.test(read('_headers'))) bad('web/_headers 缺少 X-Robots-Tag noindex');

if (errs.length) { console.error('檢查失敗：\n- ' + errs.join('\n- ')); process.exit(1); }
console.log(`檢查通過（版本 ${av[1]}）`);
