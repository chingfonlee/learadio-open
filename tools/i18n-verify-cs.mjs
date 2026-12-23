// 捷克語字串表（STR.cs）對照英文表（STR.en）的補充檢查：node tools/i18n-verify-cs.mjs [--root <專案目錄>]
// i18n-check.mjs 已查：鍵集合、佔位符（對繁中）、.html 標籤、含中文、標記安全。這支補查它不查的：
//   鍵的順序與 en 相同（方便逐行對照審稿）、頭尾空白與 en 一致、佔位符也與 en 一致、非 .html 值不含標籤、
//   單複數物件必須剛好 one／few／many／other 四支且各支佔位符相同、值不得為空。
// 只讀 web/i18n.js 的 STR.cs，不連網、不用瀏覽器。結束碼：0 通過；1 有錯。
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const argv = process.argv.slice(2);
const ri = argv.indexOf('--root');
const root = ri >= 0 ? path.resolve(argv[ri + 1]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = createRequire(import.meta.url)(path.join(root, 'web', 'i18n.js'));
const STR = mod.STR || mod;
const en = STR.en, cs = STR.cs;
let bad = 0;
const err = m => { bad++; console.log('X ' + m); };
if (!en || !cs) { console.log('X 找不到 STR.en 或 STR.cs'); process.exit(1); }

const ek = Object.keys(en), ck = Object.keys(cs);
console.log(`鍵數 en ${ek.length}／cs ${ck.length}`);
ek.filter(k => !(k in cs)).forEach(k => err('cs 缺鍵 ' + k));
ck.filter(k => !(k in en)).forEach(k => err('cs 多餘鍵 ' + k));
if (!bad && JSON.stringify(ek) !== JSON.stringify(ck)) err('cs 鍵順序與 en 不同');

const ph = s => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join(',');
const tg = s => [...s.matchAll(/<[^>]+>/g)].map(m => m[0]).sort().join('|');
const CATS = 'few,many,one,other';
for (const k of ek) {
  if (!(k in cs)) continue;
  const e = en[k], c = cs[k];
  if ((typeof e === 'object') !== (typeof c === 'object')) { err('型別（字串／單複數）與 en 不同 ' + k); continue; }
  if (typeof e === 'object') {
    if (Object.keys(c).sort().join() !== CATS) err(`單複數分支必須是 ${CATS}：${k}（實際 ${Object.keys(c).sort().join()}）`);
    const ep = ph(e.other);
    for (const [cat, s] of Object.entries(c)) {
      if (typeof s !== 'string' || !s) err(`值為空或不是字串 ${k}.${cat}`);
      else if (ph(s) !== ep) err(`佔位符 ${k}.${cat} {${ph(s)}} 與 en {${ep}} 不同`);
    }
  } else {
    if (typeof c !== 'string' || !c) { err('值為空或不是字串 ' + k); continue; }
    if (ph(e) !== ph(c)) err(`佔位符 ${k} {${ph(c)}} 與 en {${ph(e)}} 不同`);
    if (k.endsWith('.html')) { if (tg(e) !== tg(c)) err('標籤與 en 不同 ' + k); }
    else if (/<\w+/.test(c)) err('非 .html 值含標籤 ' + k);
    if (/^\s/.test(e) !== /^\s/.test(c) || /\s$/.test(e) !== /\s$/.test(c)) err('頭尾空白與 en 不一致 ' + k);
  }
}
console.log(bad ? `FAIL ${bad} 項` : 'OK：cs 與 en 鍵集合、順序、佔位符、標籤、單複數四分支、頭尾空白皆一致');
process.exit(bad ? 1 : 0);
