#!/usr/bin/env node
/* 多國語言化盤點（階段 1 用）：列出介面中文字串、「中文字串參與程式判斷」的位置、localStorage 寫入點。
   純 Node、無外部相依、只讀檔案、可重複執行。計畫見 docs/I18N-STAGE1-PLAN.md。

   用法：
     node tools/i18n-inventory.mjs              摘要＋判斷位置＋儲存（預設）
     node tools/i18n-inventory.mjs --all        另外列出每一筆字串（很長）
     node tools/i18n-inventory.mjs --file app.js --all   只看某個檔案（檔名部分比對）
     node tools/i18n-inventory.mjs --json       全部結果輸出成 JSON（給其他腳本用）

   做法：自製的 JS 斷詞器（字串、模板字串含 ${}、正規式、註解）與簡易 HTML 斷詞器，依前後文分類；
   不執行任何程式碼。分類是靜態推斷，「判斷位置」以外的「同值」「正規式比對」兩類是候選，需人工確認。
   斷詞與分類在 tools/i18n-lib.mjs（與 i18n-check.mjs 共用）。 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { FILES, inventory, isUI } from './i18n-lib.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const opt = { all: argv.includes('--all'), json: argv.includes('--json'), file: argv.includes('--file') ? argv[argv.indexOf('--file') + 1] : null };

const { all, writes, perFile, logicItems } = inventory(f => readFileSync(join(ROOT, f), 'utf8'));

if (opt.json) {
  console.log(JSON.stringify({ items: all, storage: writes }, null, 1));
  process.exit(0);
}

const out = [];
const P = s => out.push(s);
const short = (s, n = 70) => { s = String(s).replace(/\n/g, '⏎'); return s.length > n ? s.slice(0, n) + '…' : s; };

P('# 多國語言化盤點（tools/i18n-inventory.mjs）');
P(`檔案：${FILES.length} 個；只算含漢字的字串，註解不算。`);
P('');
P('## 一、統計');
P('| 檔案 | 中文字串 | 介面字串 | log() | 正規式／規則 | 資料／內部碼 | 判斷位置 | 候選（同值／正規式） | 介面中文字數 |');
P('|---|---|---|---|---|---|---|---|---|');
const hanCount = s => (s.match(/[\u3400-\u9fff\uf900-\ufaff]/g) || []).length;
let tot = [0, 0, 0, 0, 0, 0, 0, 0];
for (const f of FILES) {
  const a = perFile[f];
  const row = [a.length, a.filter(isUI).length, a.filter(x => x.type === 'log').length, a.filter(x => x.kind === 'regex' || x.type.startsWith('rule:')).length, a.filter(x => /^(data|internal):/.test(x.type)).length,
    a.filter(x => x.logic.length).length, a.filter(x => !x.logic.length && x.cands.length).length, a.filter(isUI).reduce((s, x) => s + hanCount(x.text), 0)];
  row.forEach((v, i) => tot[i] += v);
  P(`| \`${f}\` | ${row.join(' | ')} |`);
}
P(`| 合計 | ${tot.join(' | ')} |`);
P('');
const byType = {};
for (const it of all) byType[it.type] = (byType[it.type] || 0) + 1;
P('類型分布：' + Object.entries(byType).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join('、'));
P('');
// 預估鍵數：JS 介面字串依「去重後的文字」算；HTML 文字依所在的區塊元素算（一段含 <b>、<a> 的段落算一個鍵）；屬性各算一個
const jsUI = all.filter(it => isUI(it) && it.kind !== 'html' && it.kind !== 'json');
const jsKeys = new Set(jsUI.map(it => it.text)).size;
const htmlText = all.filter(it => it.type === 'html-text');
const htmlBlocks = new Set(htmlText.map(it => `${it.file}#${it.block}`)).size;
const htmlAttrs = all.filter(it => it.type && it.type.startsWith('html-attr')).length;
const jsonKeys = all.filter(it => it.kind === 'json').length;
P(`預估鍵數（粗估）：JS 介面字串去重 ${jsKeys} ＋ HTML 文字區塊 ${htmlBlocks} ＋ HTML 屬性 ${htmlAttrs} ＋ manifest ${jsonKeys} ＝ **約 ${jsKeys + htmlBlocks + htmlAttrs + jsonKeys}**。`);
P('（不含 log()、正規式與規則片段、資料與內部原因碼；字串相加 `\'甲\' + x + \'乙\'` 會被算成多段，合併成一句後鍵數會再少一些；HTML 與 JS 同一句話可共用一個鍵。）');
P(`字串相加（+ 前後）：${all.filter(it => it.concat && isUI(it)).length} 處；含變數的模板字串：${all.filter(it => it.vars && isUI(it)).length} 處。`);
P('');

P('## 二、中文字串參與程式判斷（必須逐項改成內部代碼或確認可保留）');
P('「判斷」＝腳本直接看到的判斷位置；「候選」＝同值字串或會被中文正規式比中的字串，需人工確認。');
P('| 位置 | 原因 | 文字 |');
P('|---|---|---|');
for (const it of logicItems.filter(x => !opt.file || x.file.includes(opt.file))) {
  P(`| \`${it.file}:${it.line}\` | ${[...it.logic.map(x => '判斷：' + x), ...it.cands.map(x => '候選：' + x)].join('；')} | ${short(it.kind === 'tmpl' ? it.src : it.text).replace(/\|/g, '\\|')} |`);
}
P('');

P('## 三、localStorage 寫入點');
P('值裡直接含中文的會標出；值是變數時，請對照第二節與計畫書的人工檢查。');
P('| 位置 | API | 鍵 | 值（截斷） | 值含中文 |');
P('|---|---|---|---|---|');
for (const w of writes.filter(x => !opt.file || x.file.includes(opt.file))) P(`| \`${w.file}:${w.line}\` | ${w.api} | \`${w.key}\` | \`${short(w.value, 60).replace(/\|/g, '\\|').replace(/`/g, "'")}\` | ${w.cjkInValue.length ? w.cjkInValue.join('、') : ''} |`);
const keys = [...new Set(writes.map(w => w.key))].sort();
P('');
P(`寫入的鍵（${keys.length} 種）：` + keys.map(k => `\`${k}\``).join('、'));
P('');

if (opt.all) {
  P('## 四、全部字串');
  for (const f of FILES) {
    if (opt.file && !f.includes(opt.file)) continue;
    P(`### ${f}（${perFile[f].length}）`);
    P('| 行 | 類型 | 判斷 | 文字 |');
    P('|---|---|---|---|');
    for (const it of perFile[f]) P(`| ${it.line} | ${it.type}${it.ctx ? ' ' + it.ctx : ''}${it.concat ? ' ＋' : ''} | ${it.logic.length ? '是' : it.cands.length ? '候選' : ''} | ${short(it.kind === 'tmpl' ? it.src : it.text, 90).replace(/\|/g, '\\|')} |`);
    P('');
  }
}
console.log(out.join('\n'));
