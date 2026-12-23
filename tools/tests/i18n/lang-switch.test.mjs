#!/usr/bin/env node
// i18n 語言引擎測試（階段 2 批 2）：node tools/tests/i18n/lang-switch.test.mjs [--baseline <git 參照>]
// 第 1 段（Node）：在 vm 裡載入 web/i18n.js，用假的 location／localStorage 測語言決定、t() 退回繁中、單複數。
// 第 2 段（Chrome）：本機伺服器提供目前的 web/ 與基準版本（預設 8c26ffa＝v190，用 git show 逐檔讀）的 web/，
//   測 ?lang=en／zh／xx、lr.lang 持久化、<html lang>、繁中 DOM 與基準相同、英文空表退回繁中且不記診斷、
//   applyI18n 套用文字／屬性與 .html 白名單（script、onerror、javascript:、onclick 都不執行）、英文附註隱藏、
//   單複數、localStorage 丟例外時只看網址、Turnstile language。
// 批 6（v194）：沒存語言時依瀏覽器語言（zh 開頭 → 繁中，其他 → 英文，不寫入）、設定的「中文｜English」切換（重新載入、去掉 ?lang、保留其他參數；
//   localStorage 不可用時改帶 ?lang）、英文模式隱私連結加 #en。
// 需要 Chrome／Edge（LR_CHROME）與 playwright-core（LR_PW_DIR；沒設就暫裝到暫存目錄，結束時刪除）。不會動到真正的 web/。
// 結束碼：0 通過；1 有失敗；2 環境不足。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const T0 = Date.now();
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const isWin = process.platform === 'win32';
const argv = process.argv.slice(2);
const bi = argv.indexOf('--baseline');
const baseline = bi >= 0 ? argv[bi + 1] : '8c26ffa';

let pass = 0, fail = 0, exitCode = 2;
const ok = (name, cond, detail) => { if (cond) { pass++; console.log(`✓ ${name}`); } else { fail++; console.log(`✗ ${name}\n    ${detail}`); } };

/* ---------- 第 1 段：Node ---------- */
function loadI18n({ search, stored, throwLS, document, intl = Intl, nav } = {}) {
  const mem = new Map();
  if (stored !== undefined) mem.set('lr.lang', stored);
  const ls = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => { mem.set(k, String(v)); } };
  const box = { module: { exports: {} }, URLSearchParams, Intl: intl };
  if (document) box.document = document;
  if (nav) box.navigator = nav;
  if (search !== undefined) {
    box.location = { search };
    if (throwLS) Object.defineProperty(box, 'localStorage', { get() { throw new Error('SecurityError'); } });
    else box.localStorage = ls;
  }
  vm.runInNewContext(fs.readFileSync(path.join(repo, 'web/i18n.js'), 'utf8'), box, { filename: 'web/i18n.js' });
  return { L: box.module.exports, mem, box };
}
// 假 DOM：querySelectorAll('[屬性]') 回有該屬性的元素；setAttribute 遇不合法名稱丟例外（模擬瀏覽器）
function fakeEl(attrs, { throwText, throwSet } = {}) {
  const el = { nodeType: 1, attrs: { ...attrs }, text: 'orig',
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; },
    setAttribute(k, v) { if (throwSet || !/^[a-z][a-z0-9-]*$/i.test(k)) throw new Error('InvalidCharacterError'); this.attrs[k] = String(v); } };
  Object.defineProperty(el, 'textContent', { get() { return this.text; }, set(v) { if (throwText) throw new Error('boom'); this.text = String(v); } });
  return el;
}
function fakeDoc(els, { throwQuery } = {}) {
  return { nodeType: 9, documentElement: { lang: 'zh-Hant' },
    querySelectorAll(sel) { if (throwQuery) throw new Error('boom'); const a = sel.replace(/^\[|\]$/g, ''); return els.filter(e => e.getAttribute(a) != null); } };
}
{
  console.log('— 第 1 段：Node —');
  let r = loadI18n();
  ok('N1 沒有 location（Node／i18n-check）→ zh-Hant', r.L.lang() === 'zh-Hant', r.L.lang());
  const keySet = o => Object.keys(o).sort().join();
  ok('N2 STR 有 zh-Hant、en、cs，三表鍵集合相同', Object.keys(r.L.STR).join() === 'zh-Hant,en,cs' && keySet(r.L.STR.en) === keySet(r.L.STR['zh-Hant']) && keySet(r.L.STR.cs || {}) === keySet(r.L.STR['zh-Hant']), `${Object.keys(r.L.STR).join()} en ${Object.keys(r.L.STR.en).length} 鍵／zh-Hant ${Object.keys(r.L.STR['zh-Hant']).length} 鍵`);
  r = loadI18n({ search: '?lang=en' });
  ok('N3 ?lang=en → en，存 lr.lang="\\"en\\""', r.L.lang() === 'en' && r.mem.get('lr.lang') === '"en"', `${r.L.lang()} ${r.mem.get('lr.lang')}`);
  delete r.L.STR.en['player.play']; delete r.L.STR.en['import.count.stations'];
  ok('N4 en 缺鍵（測試刪掉）退回繁中、不記 missing', r.L.t('player.play') === '播放' && r.L.t('import.count.stations', { n: 3 }) === '3 台電台' && r.L.missing.length === 0, JSON.stringify(r.L.missing));
  ok('N5 繁中也缺 → 回鍵名並記 missing', r.L.t('no.such.key') === 'no.such.key' && r.L.missing.join() === 'no.such.key', JSON.stringify(r.L.missing));
  r.L.STR.en['x.plural'] = { one: '{n} station', other: '{n} stations' };
  ok('N6 單複數 n=1 → one、n=2 → other、n=0 → other', r.L.t('x.plural', { n: 1 }) === '1 station' && r.L.t('x.plural', { n: 2 }) === '2 stations' && r.L.t('x.plural', { n: 0 }) === '0 stations', [1, 2, 0].map(n => r.L.t('x.plural', { n })).join('|'));
  r.L.STR.en['x.onlyOther'] = { other: '{n} items' };
  ok('N7 單複數找不到類別時用 other', r.L.t('x.onlyOther', { n: 1 }) === '1 items', r.L.t('x.onlyOther', { n: 1 }));
  r = loadI18n({ search: '', stored: '"en"' });
  ok('N8 不帶參數、lr.lang 為 "en" → en', r.L.lang() === 'en', r.L.lang());
  r = loadI18n({ search: '?lang=zh', stored: '"en"' });
  ok('N9 ?lang=zh → zh-Hant，存 "zh-Hant"', r.L.lang() === 'zh-Hant' && r.mem.get('lr.lang') === '"zh-Hant"', `${r.L.lang()} ${r.mem.get('lr.lang')}`);
  r = loadI18n({ search: '?lang=zh-Hant', stored: '"en"' });
  ok('N10 ?lang=zh-Hant → zh-Hant', r.L.lang() === 'zh-Hant' && r.mem.get('lr.lang') === '"zh-Hant"', r.mem.get('lr.lang'));
  r = loadI18n({ search: '?lang=xx', stored: '"en"' });
  ok('N11 ?lang=xx 忽略（仍用已存的 en，不改存值）', r.L.lang() === 'en' && r.mem.get('lr.lang') === '"en"', `${r.L.lang()} ${r.mem.get('lr.lang')}`);
  r = loadI18n({ search: '?lang=EN' });
  ok('N12 ?lang=EN（大小寫不同）忽略 → zh-Hant、不寫入', r.L.lang() === 'zh-Hant' && !r.mem.has('lr.lang'), `${r.L.lang()} ${r.mem.get('lr.lang')}`);
  for (const [v, d] of [['"fr"', '不支援的語言'], ['en', '非 JSON'], ['{"a":1}', '物件']]) {
    r = loadI18n({ search: '', stored: v });
    ok(`N13 lr.lang 為${d}（${v}）→ zh-Hant`, r.L.lang() === 'zh-Hant', r.L.lang());
  }
  r = loadI18n({ search: '?lang=en', throwLS: true });
  ok('N14 localStorage 丟例外：?lang=en 仍是 en', r.L.lang() === 'en', r.L.lang());
  r = loadI18n({ search: '', throwLS: true });
  ok('N15 localStorage 丟例外、沒參數 → zh-Hant', r.L.lang() === 'zh-Hant', r.L.lang());
  for (const [nav, want, d] of [[{ languages: ['en-US', 'zh-TW'], language: 'en-US' }, 'en', 'en-US 優先'], [{ languages: ['ja-JP'] }, 'en', 'ja-JP'], [{ languages: ['ko'] }, 'en', 'ko'],
    [{ languages: ['fr-FR', 'zh-TW'] }, 'en', 'fr 優先（只看第一個）'], [{ languages: ['cs-CZ', 'en'] }, 'cs', 'cs-CZ'], [{ languages: ['cs'] }, 'cs', 'cs'], [{ languages: ['csb'] }, 'en', 'csb（非捷克語）'], [{ languages: ['zh-TW', 'en'] }, 'zh-Hant', 'zh-TW'], [{ languages: ['zh-CN'] }, 'zh-Hant', 'zh-CN'], [{ languages: ['zh'] }, 'zh-Hant', 'zh'],
    [{ languages: [], language: 'fr' }, 'en', 'languages 空、language=fr'], [{ language: 'zh-HK' }, 'zh-Hant', '沒有 languages、language=zh-HK'], [{}, 'zh-Hant', '兩者都沒有']]) {
    r = loadI18n({ search: '', nav });
    ok(`N25 沒存語言、瀏覽器 ${d} → ${want}，不寫入 lr.lang`, r.L.lang() === want && !r.mem.has('lr.lang'), `${r.L.lang()} ${r.mem.get('lr.lang')}`);
  }
  r = loadI18n({ search: '', stored: '"zh-Hant"', nav: { languages: ['en-US'] } });
  ok('N26 已存 zh-Hant 優先於瀏覽器 en-US', r.L.lang() === 'zh-Hant', r.L.lang());
  r = loadI18n({ search: '?lang=zh', nav: { languages: ['en-US'] } });
  ok('N27 ?lang=zh 優先於瀏覽器 en-US', r.L.lang() === 'zh-Hant', r.L.lang());
  r = loadI18n({ search: '', throwLS: true, nav: { languages: ['en-US'] } });
  ok('N28 localStorage 丟例外、瀏覽器 en-US → en', r.L.lang() === 'en', r.L.lang());
  r = loadI18n({ search: '', nav: { get languages() { throw new Error('x'); } } });
  ok('N29 讀 navigator.languages 丟例外 → zh-Hant', r.L.lang() === 'zh-Hant', r.L.lang());

  // 載入時套用出錯：LRI18N 仍在、其他元素照常套用
  const els = [fakeEl({ 'data-i18n': 'player.play' }), fakeEl({ 'data-i18n': 'player.play' }, { throwText: true }), fakeEl({ 'data-i18n': 'player.play' }),
    fakeEl({ 'data-i18n-attr': 'bad name:player.play;href:player.play;style:player.play;onclick:player.play;ALT:player.play' }),
    fakeEl({ 'data-i18n-attr': 'title:player.play' }, { throwSet: true }), fakeEl({ 'data-i18n-attr': 'aria-label:player.play;Title:player.play' })];
  r = loadI18n({ search: '?lang=en', document: fakeDoc(els) });
  const P = r.L.STR.en['player.play'];
  ok('N16 載入時單一元素丟例外：LRI18N 仍存在（module.exports 與全域）、<html lang> 為 en', typeof r.L.t === 'function' && r.box.LRI18N === r.L && r.box.document.documentElement.lang === 'en', typeof r.L.t);
  ok('N17 丟例外的元素前後的 data-i18n 都有套用', typeof P === 'string' && els[0].text === P && els[2].text === P, `${els[0].text} ${els[2].text}`);
  ok('N18 data-i18n-attr 白名單：不合法名稱、href、style、onclick 忽略；ALT／Title 以小寫套用；前一個元素出錯不影響', JSON.stringify(els[3].attrs) === JSON.stringify({ 'data-i18n-attr': els[3].attrs['data-i18n-attr'], alt: P })
    && els[5].attrs['aria-label'] === P && els[5].attrs.title === P && !('Title' in els[5].attrs), JSON.stringify([els[3].attrs, els[5].attrs]));
  r = loadI18n({ search: '?lang=en', document: fakeDoc([], { throwQuery: true }) });
  ok('N19 載入時 querySelectorAll 丟例外：LRI18N 仍存在', typeof r.L.t === 'function' && r.box.LRI18N === r.L && r.L.t('player.play') === r.L.STR.en['player.play'], `${typeof r.L.t} ${r.L.t('player.play')}`);

  // 沒有 Intl.PluralRules／丟例外：n=1 → one，其他 → other
  for (const [intl, d] of [[undefined, '沒有 Intl'], [{}, '沒有 Intl.PluralRules'], [{ PluralRules: function () { throw new Error('x'); } }, 'PluralRules 丟例外']]) {
    r = loadI18n({ search: '?lang=en', intl });
    r.L.STR.en['x.plural'] = { one: '{n} station', other: '{n} stations' };
    const got = [1, 2, 0].map(n => r.L.t('x.plural', { n })).join('|');
    ok(`N20 ${d}：n=1 → one、n=2／0 → other`, got === '1 station|2 stations|0 stations' && !r.L.missing.length, got);
  }

  // en 值格式錯：退回繁中、記 'bad:' + 鍵一次、觸發 onMissing
  r = loadI18n({ search: '?lang=en' });
  const seen = [];
  r.L.onMissing = k => seen.push(k);
  r.L.STR.en['player.play'] = 42;
  r.L.STR.en['import.count.stations'] = { one: '{n} station' };
  r.L.STR.en['player.prev'] = { other: 5 };
  const got = [r.L.t('player.play'), r.L.t('player.play'), r.L.t('import.count.stations', { n: 3 }), r.L.t('player.prev')];
  const zh = loadI18n().L;
  ok('N21 en 值格式錯（數字、缺 other、other 非字串）→ 退回繁中', JSON.stringify(got) === JSON.stringify([zh.t('player.play'), zh.t('player.play'), zh.t('import.count.stations', { n: 3 }), zh.t('player.prev')]), JSON.stringify(got));
  ok('N22 格式錯記 bad:鍵（不重複）並觸發 onMissing', r.L.missing.join() === 'bad:player.play,bad:import.count.stations,bad:player.prev' && seen.join() === r.L.missing.join(), JSON.stringify([r.L.missing, seen]));
  r.L.STR.en['import.count.stations'] = { one: '{n} station' };
  ok('N23 en 單複數缺 other 但類別有對應（n=1）→ 正常用 one', r.L.t('import.count.stations', { n: 1 }) === '1 station', r.L.t('import.count.stations', { n: 1 }));
  r = loadI18n({ search: '' });
  r.L.STR['zh-Hant']['x.bad'] = 42;
  ok('N24 繁中：缺鍵／格式錯仍回鍵名、記鍵名（不加 bad:）', r.L.t('x.bad') === 'x.bad' && r.L.t('no.key') === 'no.key' && r.L.missing.join() === 'x.bad,no.key', JSON.stringify(r.L.missing));
}
{
  // 捷克語（cs）：?lang=cs、缺鍵退回 en 再 zh-Hant、複數 one／few／many／other
  let r = loadI18n({ search: '?lang=cs' });
  ok('N30 ?lang=cs → cs，存 lr.lang="\\"cs\\""', r.L.lang() === 'cs' && r.mem.get('lr.lang') === '"cs"', `${r.L.lang()} ${r.mem.get('lr.lang')}`);
  r = loadI18n({ search: '', stored: '"cs"' });
  ok('N31 不帶參數、lr.lang 為 "cs" → cs', r.L.lang() === 'cs', r.L.lang());
  r = loadI18n({ search: '?lang=cs' });
  r.L.STR.cs = r.L.STR.cs || {};
  r.L.STR.en['x.onlyEn'] = 'only en'; r.L.STR['zh-Hant']['x.onlyEn'] = '只有中文';
  r.L.STR['zh-Hant']['x.onlyZh'] = '只有中文2';
  delete r.L.STR.cs['x.onlyEn']; delete r.L.STR.cs['x.onlyZh'];
  ok('N32 cs 缺鍵：先退回 en，en 也缺才退回繁中，且不記 missing', r.L.t('x.onlyEn') === 'only en' && r.L.t('x.onlyZh') === '只有中文2' && !r.L.missing.length, `${r.L.t('x.onlyEn')} ${r.L.t('x.onlyZh')} ${r.L.missing}`);
  r.L.STR.cs['x.plural'] = { one: '{n} stanice', few: '{n} stanice-few', many: '{n} stanice-many', other: '{n} stanic' };
  const got = [1, 2, 4, 5, 0, 1.5].map(n => r.L.t('x.plural', { n })).join('|');
  ok('N33 cs 複數：1→one、2／4→few、5／0→other、1.5→many', got === '1 stanice|2 stanice-few|4 stanice-few|5 stanic|0 stanic|1.5 stanice-many', got);
  r.L.STR.cs['x.plural2'] = { one: '{n} a', other: '{n} b' };
  ok('N34 cs 複數物件缺 few／many → 退 other', r.L.t('x.plural2', { n: 3 }) === '3 b', r.L.t('x.plural2', { n: 3 }));
  r = loadI18n({ search: '?lang=en' });
  r.L.STR['zh-Hant']['x.onlyZh'] = '只有中文';
  ok('N35 en 缺鍵行為不變：直接退回繁中', r.L.t('x.onlyZh') === '只有中文', r.L.t('x.onlyZh'));
}
const INTRO_EN = (() => {   // 依 web/index.html 計算 #introBody 內 p[lang="en"] 的數量
  const html = fs.readFileSync(path.join(repo, 'web/index.html'), 'utf8');
  const i = html.indexOf('id="introBody"'), j = html.indexOf('\n    </div>', i);
  return i < 0 || j < 0 ? -1 : (html.slice(i, j).match(/<p\b[^>]*\blang="en"/g) || []).length;
})();

/* ---------- 第 2 段：Chrome ---------- */
function findChrome() {
  return [process.env.LR_CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe'),
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => p && fs.existsSync(p));
}
const MIME = { '.html': 'text/html;charset=utf-8', '.js': 'text/javascript;charset=utf-8', '.css': 'text/css;charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
async function serve(read) {   // read(相對路徑) → Buffer 或 null
  const server = http.createServer((req, res) => {
    let u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (u.endsWith('/')) u += 'index.html';
    const rel = path.posix.normalize(u).replace(/^\/+/, '');
    const body = rel.startsWith('..') ? null : read(rel);
    if (!body) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': MIME[path.extname(rel)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(body);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return { origin: `http://127.0.0.1:${server.address().port}`, close: () => new Promise(r => { server.closeAllConnections?.(); server.close(() => r()); }) };
}
const readCurrent = rel => { const p = path.join(repo, 'web', rel); return fs.existsSync(p) && fs.statSync(p).isFile() ? fs.readFileSync(p) : null; };
const gitCache = new Map();
/* v198 刻意改字、且 index.html 有靜態文字的鍵（docs/I18N-POLISH-CHANGES.md）：只把基準頁這些元素換成現在的字串，其餘仍須與基準相同 */
const REWORDED = ['aiImport.note.body', 'faq.ai.a', 'faq.add.a.html', 'faq.privacy.a.html', 'about.privacy.body.html', 'faq.settings.a', 'faq.backup.a', 'import.list.title', 'import.preview.hint', 'aiImport.warn', 'backup.copyList', 'backup.undoImport', 'tab.hint', 'sleep.cancel', 'sleep.custom.aria', 'manage.hint', 'install.other', 'install.step3.svg.aria', 'empty.tip.a.html'];
const ZH = createRequire(import.meta.url)(path.join(repo, 'web', 'i18n.js')).STR['zh-Hant'];
const reword = buf => {
  let html = buf.toString('utf8');
  for (const key of REWORDED) {
    const k = key.replace(/\./g, '\\.');
    html = html.replace(new RegExp(`(<([a-zA-Z0-9]+)\\b[^<>]*\\bdata-i18n(?:-html)?="${k}"[^<>]*>)[\\s\\S]*?(</\\2>)`, 'g'), (m, open, tag, close) => open + ZH[key] + close);
    html = html.replace(/<[a-zA-Z][^<>]*data-i18n-attr="([^"]*)"[^<>]*>/g, (el, pairs) => {
      for (const p of pairs.split(';')) { const [name, pk] = p.split(':'); if (pk === key) el = el.replace(new RegExp(` ${name}="[^"]*"`), () => ` ${name}="${ZH[key]}"`); }
      return el;
    });
  }
  /* v198 同步改過的 #introBody 英文附註：只換緊接在這些鍵後面的那一段 */
  const cur = fs.readFileSync(path.join(repo, 'web', 'index.html'), 'utf8');
  for (const key of ['intro.lead', 'faq.add.a.html', 'faq.backup.a', 'faq.ai.a', 'faq.settings.a', 'faq.privacy.a.html', 'intro.note']) {
    const re = new RegExp(`(data-i18n(?:-html)?="${key.replace(/\./g, '\\.')}">(?:(?!</p>)[\\s\\S])*</p>\\s*)(<p(?: class="note")? lang="en">(?:(?!</p>)[\\s\\S])*</p>)`);
    const now = cur.match(re);
    if (now) html = html.replace(re, (m, head) => head + now[2]);
  }
  return Buffer.from(html);
};
const readGit = rel => {
  if (!gitCache.has(rel)) {
    const r = spawnSync('git', ['-C', repo, 'show', `${baseline}:web/${rel}`], { maxBuffer: 64 * 1024 * 1024 });
    gitCache.set(rel, r.status !== 0 ? null : rel === 'index.html' ? reword(r.stdout) : r.stdout);
  }
  return gitCache.get(rel);
};

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lr-i18n-lang-'));
process.env.TEMP = process.env.TMP = process.env.TMPDIR = tmp;
let browser = null, servers = [], cleaned = false;
function sweep() {
  if (isWin) {
    const ps = `Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and $_.CommandLine.Contains('${tmp.replace(/'/g, "''")}') -and $_.ProcessId -ne ${process.pid} } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`;
    spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', ps], { stdio: 'ignore' });
  } else spawnSync('pkill', ['-9', '-f', tmp], { stdio: 'ignore' });
}
async function cleanup() {
  if (cleaned) return; cleaned = true;
  try { if (browser) await browser.close(); } catch { /* 已關閉 */ }
  for (const s of servers) { try { await s.close(); } catch { /* 已關閉 */ } }
  sweep();
  try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch (e) { console.error('警告：無法刪除暫存目錄 ' + tmp + '：' + e.message); }
}
for (const sig of ['SIGINT', 'SIGTERM', 'SIGBREAK']) process.on(sig, () => { console.error(`收到 ${sig}，清理中…`); cleanup().finally(() => process.exit(130)); });

// 頁面內：抓所有 data-i18n* 元素的文字、HTML 與屬性（版本號正規化），與 <html lang>
const SNAP = () => {
  const norm = s => String(s).replace(/v\d{3}/g, 'vX').replace(/\s+/g, ' ').trim();
  const out = { lang: document.documentElement.getAttribute('lang'), els: [] };
  Array.from(document.querySelectorAll('[data-i18n],[data-i18n-html],[data-i18n-attr]')).filter(el => !el.closest('#btnLang, #dlgLang, #ctDonePlain, #emptyStandalone')).forEach((el, i) => {   // 語言圖示與語言清單視窗（v194）、無編號的留言完成句（v199）、主畫面版空清單提示（v205）是新增的，基準沒有
    const attrs = {};
    for (const a of el.attributes) attrs[a.name] = norm(a.value);
    out.els.push({ i, tag: el.tagName, text: norm(el.textContent), html: el.hasAttribute('data-i18n-html') ? norm(el.innerHTML) : undefined, attrs });
  });
  out.intro = norm(document.getElementById('introBody').innerHTML);
  return out;
};
const diffSnap = (a, b) => {
  if (a.els.length !== b.els.length) return `元素數 ${a.els.length} ≠ ${b.els.length}`;
  for (let i = 0; i < a.els.length; i++) { const x = JSON.stringify(a.els[i]), y = JSON.stringify(b.els[i]); if (x !== y) return `第 ${i} 個：\n    ${x.slice(0, 300)}\n    ${y.slice(0, 300)}`; }
  if (a.intro !== b.intro) return '#introBody innerHTML 不同';
  return '';
};
const NOTES = () => Array.from(document.querySelectorAll('#introBody p[lang="en"]')).map(p => getComputedStyle(p).display);

try {
  console.log('— 第 2 段：Chrome —');
  const chrome = findChrome();
  if (!chrome) throw new Error('環境不足：找不到 Chrome／Edge，請用 LR_CHROME=<執行檔路徑> 指定');
  let pwDir = process.env.LR_PW_DIR && path.resolve(process.env.LR_PW_DIR);
  if (pwDir) { if (!fs.existsSync(path.join(pwDir, 'node_modules', 'playwright-core'))) throw new Error('環境不足：LR_PW_DIR 內沒有 node_modules/playwright-core：' + pwDir); }
  else {
    pwDir = path.join(tmp, 'pw'); fs.mkdirSync(pwDir);
    fs.writeFileSync(path.join(pwDir, 'package.json'), '{"name":"lr-i18n-lang-pw","private":true}');
    const npm = isWin ? 'npm.cmd' : 'npm';
    const r = spawnSync(isWin ? 'cmd' : npm, [...(isWin ? ['/c', npm] : []), 'install', 'playwright-core', '--no-audit', '--no-fund', '--silent'], { cwd: pwDir, encoding: 'utf8', timeout: 180000, env: { ...process.env, npm_config_cache: path.join(tmp, 'npm-cache') } });
    if (r.status !== 0) throw new Error('環境不足：npm install playwright-core 失敗（或改設 LR_PW_DIR）：' + String(r.stderr || r.error || '').slice(0, 400));
  }
  const { chromium } = createRequire(path.join(pwDir, 'x.js'))('playwright-core');
  if (!readGit('index.html')) throw new Error(`環境不足：讀不到基準版本 ${baseline} 的 web/index.html`);

  const cur = await serve(readCurrent); servers.push(cur);
  const base = await serve(readGit); servers.push(base);
  browser = await chromium.launch({ executablePath: chrome, headless: true });
  const TS_FAKE = 'window.turnstile={render:function(s,o){window.__tsLang=o.language;return 1},reset:function(){}};';
  const newCtx = async (origin, init, locale = 'zh-TW') => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', locale });
    await ctx.route('**/*', r => {
      const u = r.request().url();
      if (u.startsWith(origin + '/')) return r.continue();
      if (u.startsWith('https://challenges.cloudflare.com/')) return r.fulfill({ status: 200, contentType: 'text/javascript', body: TS_FAKE });
      return r.abort();
    });
    if (init) await ctx.addInitScript(init);
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    return { ctx, page, errs };
  };
  const open = async (page, origin, q) => { await page.goto(origin + '/' + (q || ''), { waitUntil: 'load' }); await page.waitForTimeout(300); };
  const state = page => page.evaluate(() => ({ lang: LRI18N.lang(), html: document.documentElement.getAttribute('lang'), stored: localStorage.getItem('lr.lang'), missing: LRI18N.missing.slice(), diag: logLines.filter(l => l.includes('缺少字串鍵')) }));

  // 基準（v190）
  const b = await newCtx(base.origin);
  await open(b.page, base.origin);
  const baseSnap = await b.page.evaluate(SNAP);
  await b.ctx.close();

  // 繁中（無參數）
  const z = await newCtx(cur.origin);
  await open(z.page, cur.origin);
  let s = await state(z.page);
  ok('C1 無參數 → zh-Hant、<html lang="zh-Hant">、沒存 lr.lang', s.lang === 'zh-Hant' && s.html === 'zh-Hant' && s.stored === null, JSON.stringify(s));
  const zhSnap = await z.page.evaluate(SNAP);
  ok(`C2 繁中 DOM（${zhSnap.els.length} 個 data-i18n* 元素與 #introBody）與基準 ${baseline} 相同`, !diffSnap(baseSnap, zhSnap), diffSnap(baseSnap, zhSnap));
  ok('C3 繁中：英文附註顯示（display 不是 none）', (await z.page.evaluate(NOTES)).every(d => d !== 'none'), JSON.stringify(await z.page.evaluate(NOTES)));
  const zhUntouched = await z.page.evaluate(() => {
    const el = document.querySelector('[data-i18n="intro.title"]'), before = el.textContent;
    LRI18N.STR['zh-Hant']['intro.title'] = 'CHANGED'; LRI18N.applyI18n(document);
    return el.textContent === before;
  });
  ok('C4 繁中：applyI18n 不碰 DOM', zhUntouched, '繁中模式 applyI18n 改了 DOM');
  const withKids = await z.page.evaluate(() => Array.from(document.querySelectorAll('[data-i18n]')).filter(el => el.children.length).map(el => el.getAttribute('data-i18n')));
  ok('C5a 所有 [data-i18n] 元素都沒有子元素（設 textContent 不會刪到子元素）', !withKids.length, JSON.stringify(withKids));
  ok('C5 繁中：沒有 pageerror', !z.errs.length, JSON.stringify(z.errs));
  await z.ctx.close();

  // 英文
  const e = await newCtx(cur.origin);
  await open(e.page, cur.origin, '?lang=en');
  s = await state(e.page);
  ok('C6 ?lang=en → en、<html lang="en">、lr.lang 存 "en"', s.lang === 'en' && s.html === 'en' && s.stored === '"en"', JSON.stringify(s));
  ok('C7 en 模式：missing 為空、診斷沒有「缺少字串鍵」', !s.missing.length && !s.diag.length, JSON.stringify(s));
  const enApplied = await e.page.evaluate(() => {
    const S = LRI18N.STR.en, norm = x => String(x).replace(/s+/g, ' ').trim(), bad = [];
    const htmlText = v => { const tp = document.createElement('template'); tp.innerHTML = v; tp.content.querySelectorAll('script,style,template').forEach(x => x.remove()); return tp.content.textContent; };
    let n = 0;
    document.querySelectorAll('[data-i18n]').forEach(el => { n++; const k = el.getAttribute('data-i18n'); if (typeof S[k] !== 'string' || el.textContent !== S[k]) bad.push(k); });
    document.querySelectorAll('[data-i18n-html]').forEach(el => { n++; const k = el.getAttribute('data-i18n-html'); if (typeof S[k] !== 'string' || norm(el.textContent) !== norm(htmlText(S[k]))) bad.push(k); });
    document.querySelectorAll('[data-i18n-attr]').forEach(el => el.getAttribute('data-i18n-attr').split(';').forEach(p => {
      const i = p.indexOf(':'), a = p.slice(0, i).trim().toLowerCase(), k = p.slice(i + 1).trim(); n++;
      if (typeof S[k] !== 'string' || el.getAttribute(a) !== S[k]) bad.push(a + ':' + k);
    }));
    return { n, bad };
  });
  ok(`C8 en：畫面 ${enApplied.n} 處文字、.html 內容、屬性都是 en 表的值`, enApplied.n > 0 && !enApplied.bad.length, JSON.stringify(enApplied.bad.slice(0, 10)));
  const enGap = await e.page.evaluate(() => {
    const S = LRI18N.STR.en, Z = LRI18N.STR['zh-Hant'];
    const tEl = document.querySelector('[data-i18n]'), hEl = document.querySelector('[data-i18n-html]'), aEl = document.querySelector('[data-i18n-attr]');
    const tk = tEl.getAttribute('data-i18n'), hk = hEl.getAttribute('data-i18n-html'), [an, ak] = aEl.getAttribute('data-i18n-attr').split(';')[0].split(':').map(x => x.trim());
    const saved = { [tk]: S[tk], [hk]: S[hk], [ak]: S[ak] };
    Object.keys(saved).forEach(k => { delete S[k]; });
    LRI18N.applyI18n(document);
    const tp = document.createElement('template'); tp.innerHTML = Z[hk];
    const r = { text: tEl.textContent === Z[tk], html: hEl.textContent.replace(/s+/g, ' ').trim() === tp.content.textContent.replace(/s+/g, ' ').trim(), attr: aEl.getAttribute(an.toLowerCase()) === Z[ak], missing: LRI18N.missing.slice(), keys: [tk, hk, ak] };
    Object.assign(S, saved);
    LRI18N.applyI18n(document);
    return r;
  });
  ok('C8b en 缺鍵（測試刪掉 data-i18n／-html／-attr 各一鍵）→ 畫面退回繁中、不記 missing', enGap.text && enGap.html && enGap.attr && !enGap.missing.length, JSON.stringify(enGap));
  const notes = await e.page.evaluate(NOTES);
  ok(`C9 en：英文附註隱藏（index.html 的 ${INTRO_EN} 個 p[lang=en] 全部 display:none）`, INTRO_EN > 0 && notes.length === INTRO_EN && notes.every(d => d === 'none'), JSON.stringify(notes));
  const vis = await e.page.evaluate(() => {   // 打開介紹視窗：中文段落看得到、附註看不到、其他 p 不受影響
    document.getElementById('dlgIntro').showModal();
    const h = el => el.getBoundingClientRect().height;
    const r = { lead: h(document.querySelector('[data-i18n="intro.lead"]')), note: h(document.querySelector('[data-i18n="intro.note"]')), en: Array.from(document.querySelectorAll('#introBody p[lang="en"]')).map(h), otherHidden: Array.from(document.querySelectorAll('p:not([lang])')).filter(p => getComputedStyle(p).display === 'none' && p.closest('#introBody')).length };
    document.getElementById('dlgIntro').close();
    return r;
  });
  ok('C10 en：介紹視窗中文段落與聲明照常顯示、英文附註高度 0、#introBody 其他 p 沒被藏', vis.lead > 0 && vis.note > 0 && vis.en.every(x => x === 0) && vis.otherHidden === 0, JSON.stringify(vis));

  await open(e.page, cur.origin);
  s = await state(e.page);
  ok('C11 不帶參數重開仍是 en', s.lang === 'en' && s.html === 'en' && s.stored === '"en"', JSON.stringify(s));
  await open(e.page, cur.origin, '?lang=xx');
  s = await state(e.page);
  ok('C12 ?lang=xx 忽略（仍是 en、存值不變）', s.lang === 'en' && s.stored === '"en"', JSON.stringify(s));
  await e.page.evaluate(() => document.getElementById('btnContact').click());
  await e.page.waitForFunction(() => window.__tsLang !== undefined, null, { timeout: 5000 }).catch(() => {});
  ok('C13 en：Turnstile language 為 en', (await e.page.evaluate(() => window.__tsLang)) === 'en', String(await e.page.evaluate(() => window.__tsLang)));
  await open(e.page, cur.origin, '?lang=cs');
  await e.page.evaluate(() => document.getElementById('btnContact').click());
  await e.page.waitForFunction(() => window.__tsLang !== undefined, null, { timeout: 5000 }).catch(() => {});
  ok('C13b cs：Turnstile language 為 cs、<html lang="cs">', (await e.page.evaluate(() => window.__tsLang)) === 'cs' && (await e.page.evaluate(() => document.documentElement.lang)) === 'cs', String(await e.page.evaluate(() => window.__tsLang)));
  await open(e.page, cur.origin, '?lang=en');

  // 套用與白名單
  const ap = await e.page.evaluate(async () => {
    const S = LRI18N.STR.en;
    const attrEl = document.querySelector('[data-i18n-attr]');
    const pairs = attrEl.getAttribute('data-i18n-attr').split(';').map(p => p.split(':').map(x => x.trim()));
    pairs.forEach(([a, k]) => { S[k] = 'EN ' + a; });
    S['intro.title'] = 'EN title <b>x</b>';
    S['faq.add.a.html'] = '<b onclick="window.__x=1">Bold</b> <script>window.__x=2<\/script><img src=x onerror="window.__x=3"><a href="javascript:window.__x=4">bad</a> '
      + '<a href="/ok/" target="_blank" onclick="window.__x=5" style="color:red">ok</a> <a href="https://example.com/" rel="noopener evil">ext</a> '
      + '<a href="//evil.example/">p</a><a href="/\\evil">q</a><a href=" java\tscript:alert(1)">r</a><a href="http://x/">s</a><a href="#top" title="t">u</a> '
      + '<em>e</em><code>c</code><br onclick="x"><i>itxt</i><svg><a href="/z">sv</a></svg><iframe src="/"></iframe>';
    S['x.plural'] = { one: '{n} station', other: '{n} stations' };
    LRI18N.applyI18n(document);
    await new Promise(r => setTimeout(r, 300));
    const htmlEl = document.querySelector('[data-i18n-html="faq.add.a.html"]');
    htmlEl.querySelectorAll('b,a:not([href])').forEach(x => x.click());   // 有 href 的連結會跳頁，不點
    await new Promise(r => setTimeout(r, 100));
    return {
      title: document.querySelector('[data-i18n="intro.title"]').textContent,
      attrs: pairs.map(([a]) => attrEl.getAttribute(a)), want: pairs.map(([a]) => 'EN ' + a),
      html: htmlEl.innerHTML, x: window.__x, href: location.href,
      p1: LRI18N.t('x.plural', { n: 1 }), p2: LRI18N.t('x.plural', { n: 2 }), missing: LRI18N.missing.slice(),
    };
  });
  ok('C14 data-i18n 套用（標記當文字）', ap.title === 'EN title <b>x</b>', ap.title);
  ok('C15 data-i18n-attr 逐一套用', JSON.stringify(ap.attrs) === JSON.stringify(ap.want), JSON.stringify(ap));
  const WANT = '<b>Bold</b> <a>bad</a> <a href="/ok/" target="_blank" rel="noopener">ok</a> <a href="https://example.com/" rel="noopener">ext</a> '
    + '<a>p</a><a>q</a><a>r</a><a>s</a><a href="#top">u</a> <em>e</em><code>c</code><br>itxt<a href="/z">sv</a>';
  ok('C16 .html 白名單：script／img onerror／javascript:／onclick／style／// 與 /\\ 與 http: 連結都清掉', ap.html === WANT, `\n    實際 ${ap.html}\n    預期 ${WANT}`);
  ok('C17 .html 惡意內容沒有執行（點過 b 與被拿掉 href 的 a 也沒有）、沒跳頁', ap.x === undefined && ap.href.startsWith(cur.origin + '/'), `__x=${ap.x} href=${ap.href}`);
  ok('C18 單複數 n=1／n=2', ap.p1 === '1 station' && ap.p2 === '2 stations', `${ap.p1} | ${ap.p2}`);
  ok('C19 套用後 missing 仍為空', !ap.missing.length, JSON.stringify(ap.missing));
  const rb = await e.page.evaluate(() => {   // 單一元素出錯、不在白名單的屬性、格式錯的值
    const mk = (a, v) => { const d = document.createElement('span'); d.setAttribute(a, v); d.className = '__t'; document.body.appendChild(d); return d; };
    const a = mk('data-i18n', 'intro.title'), bad = mk('data-i18n', 'intro.title'), c = mk('data-i18n', 'intro.title');
    Object.defineProperty(bad, 'textContent', { set() { throw new Error('boom'); } });
    const at = mk('data-i18n-attr', 'bad name:intro.title;href:intro.title;style:intro.title;onclick:intro.title;TITLE:intro.title;placeholder:intro.title');
    let threw = null;
    try { LRI18N.applyI18n(document); } catch (err) { threw = err.message; }
    const r = { threw, has: typeof LRI18N === 'object', a: a.textContent, c: c.textContent,
      attrs: Array.from(at.attributes).map(x => x.name).sort().join(), title: at.getAttribute('title') };
    LRI18N.STR.en['player.play'] = 42;
    r.badVal = LRI18N.t('player.play'); r.missing = LRI18N.missing.slice();
    delete LRI18N.STR.en['player.play']; LRI18N.missing.length = 0;
    document.querySelectorAll('.__t').forEach(x => x.remove());
    return r;
  });
  ok('C26 applyI18n：單一元素丟例外不外拋、LRI18N 仍在、前後元素都套用', rb.threw === null && rb.has && rb.a === 'EN title <b>x</b>' && rb.c === rb.a, JSON.stringify(rb));
  ok('C27 data-i18n-attr：不合法名稱、href、style、onclick 忽略；TITLE 以小寫套用', rb.attrs === 'class,data-i18n-attr,placeholder,title' && rb.title === 'EN title <b>x</b>', JSON.stringify(rb));
  ok('C28 en 值格式錯 → 退回繁中、記 bad:鍵', rb.badVal === '播放' && rb.missing.join() === 'bad:player.play', JSON.stringify(rb));
  ok('C20 en：沒有 pageerror', !e.errs.length, JSON.stringify(e.errs));

  await open(e.page, cur.origin, '?lang=zh');
  s = await state(e.page);
  ok('C21 ?lang=zh 還原 zh-Hant、存 "zh-Hant"、<html lang="zh-Hant">', s.lang === 'zh-Hant' && s.html === 'zh-Hant' && s.stored === '"zh-Hant"', JSON.stringify(s));
  ok('C22 還原後英文附註重新顯示', (await e.page.evaluate(NOTES)).every(d => d !== 'none'), JSON.stringify(await e.page.evaluate(NOTES)));
  const back = await e.page.evaluate(SNAP);
  ok('C23 還原後繁中 DOM 與基準相同', !diffSnap(baseSnap, back), diffSnap(baseSnap, back));
  await e.page.evaluate(() => document.getElementById('btnContact').click());
  await e.page.waitForFunction(() => window.__tsLang !== undefined, null, { timeout: 5000 }).catch(() => {});
  ok('C24 繁中：Turnstile language 為 zh-tw', (await e.page.evaluate(() => window.__tsLang)) === 'zh-tw', String(await e.page.evaluate(() => window.__tsLang)));
  await e.ctx.close();

  // localStorage 不可用
  const BLOCK_LS = () => { Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('denied', 'SecurityError'); } }); };
  const n = await newCtx(cur.origin, BLOCK_LS);
  await open(n.page, cur.origin, '?lang=en');
  const nl1 = await n.page.evaluate(() => [LRI18N.lang(), document.documentElement.lang]);
  await open(n.page, cur.origin);
  const nl2 = await n.page.evaluate(() => [LRI18N.lang(), document.documentElement.lang]);
  ok('C25 localStorage 丟例外：?lang=en → en；不帶參數 → zh-Hant', nl1.join() === 'en,en' && nl2.join() === 'zh-Hant,zh-Hant', `${nl1} / ${nl2}`);
  await n.ctx.close();

  // 批 6：瀏覽器語言
  for (const [loc, want] of [['en-US', 'en'], ['cs-CZ', 'cs'], ['ja-JP', 'en'], ['fr-FR', 'en'], ['zh-CN', 'zh-Hant'], ['zh-TW', 'zh-Hant']]) {
    const x = await newCtx(cur.origin, null, loc);
    await open(x.page, cur.origin);
    s = await state(x.page);
    ok(`C29 瀏覽器 ${loc}、沒存語言 → ${want}、<html lang> 一致、不寫 lr.lang`, s.lang === want && s.html === want && s.stored === null, JSON.stringify(s));
    await x.ctx.close();
  }
  const SEG = () => { const b = document.getElementById('btnLang'), d = document.getElementById('dlgLang'), l = document.getElementById('langList');
    return { first: !!b && b.parentElement.classList.contains('sethead-btns') && b.parentElement.firstElementChild === b, cls: b && b.className, label: b && b.getAttribute('aria-label'),
      svg: !!b && !!b.querySelector('svg[width="24"][height="24"][stroke-width="1.6"]'), noSeg: !document.getElementById('langSeg'),
      title: d && d.querySelector('h2').textContent, role: l && l.getAttribute('role'), open: !!d && d.open, settingsOpen: document.getElementById('dlgSettings').open,
      close: d && d.querySelector('.actions button').getAttribute('data-i18n'),
      btns: l ? Array.from(l.querySelectorAll('button')).map(x => [x.textContent, x.getAttribute('lang'), x.getAttribute('role'), x.getAttribute('aria-checked'), !!x.querySelector('svg')].join('|')) : [],
      priv: Array.from(document.querySelectorAll('a[href^="/privacy/"]')).map(a => a.getAttribute('href')) }; };
  const OPEN = async pg => { await pg.evaluate(() => { document.getElementById('dlgSettings').showModal(); document.getElementById('btnLang').click(); }); await pg.waitForTimeout(150); return pg.evaluate(SEG); };
  const PICK = v => document.querySelector('#langList [data-lang="' + v + '"]').click();
  const k = await newCtx(cur.origin, null, 'en-US');
  await open(k.page, cur.origin, '?lang=zh&advanced=1');
  let g = await k.page.evaluate(SEG);
  ok('C30 繁中：設定最上排最左是語言圖示（ghost、24px、stroke 1.6、aria-label「語言」），沒有語言列', g.first && g.cls === 'ghost' && g.svg && g.label === '語言' && g.noSeg && !g.open, JSON.stringify(g));
  g = await OPEN(k.page);
  ok('C30b 點語言圖示 → 設定關閉、語言清單開啟；標題「語言」、radiogroup、關閉鍵 common.close；列由 SUPPORTED 產生、文字自稱與 lang 屬性、中文打勾',
    g.open && !g.settingsOpen && g.title === '語言' && g.role === 'radiogroup' && g.close === 'common.close'
    && g.btns.join() === '中文|zh-Hant|radio|true|true,English|en|radio|false|false,Čeština|cs|radio|false|false', JSON.stringify(g));
  ok('C31 繁中：隱私連結不加 #en', g.priv.length >= 2 && g.priv.every(h => h === '/privacy/'), JSON.stringify(g.priv));
  await k.page.evaluate(() => { window.__mark = 1; }); await k.page.evaluate(PICK, 'zh-Hant');
  await k.page.waitForTimeout(500);
  ok('C32 點目前語言（中文）只關閉清單：沒有重新載入、網址不變', (await k.page.evaluate(() => window.__mark)) === 1 && !(await k.page.evaluate(() => document.getElementById('dlgLang').open)) && k.page.url() === cur.origin + '/?lang=zh&advanced=1', k.page.url());
  g = await OPEN(k.page);
  await k.page.evaluate(() => document.getElementById('btnLangClose').click());
  ok('C32b 按「關閉」只關清單、不重新載入', (await k.page.evaluate(() => window.__mark)) === 1 && !(await k.page.evaluate(() => document.getElementById('dlgLang').open)), k.page.url());
  await OPEN(k.page);
  await Promise.all([k.page.waitForEvent('load'), k.page.evaluate(PICK, 'en')]);
  await k.page.waitForTimeout(300);
  s = await state(k.page); g = await k.page.evaluate(SEG);
  const u = new URL(k.page.url());
  ok('C33 點 English → 重新載入成 en、存 "en"、網址去掉 lang 保留 advanced=1', s.lang === 'en' && s.html === 'en' && s.stored === '"en"' && !u.searchParams.has('lang') && u.searchParams.get('advanced') === '1'
    && (await k.page.evaluate(() => window.__mark)) === undefined, JSON.stringify([s, k.page.url()]));
  g = await OPEN(k.page);
  ok('C34 en：圖示 aria-label 與清單標題「Language」、English 打勾、語言名稱不翻譯', g.label === 'Language' && g.title === 'Language' && g.btns.join() === '中文|zh-Hant|radio|false|false,English|en|radio|true|true,Čeština|cs|radio|false|false', JSON.stringify(g));
  ok('C35 en：隱私連結都導到 /privacy/#en', g.priv.length >= 2 && g.priv.every(h => h === '/privacy/#en'), JSON.stringify(g.priv));
  await Promise.all([k.page.waitForEvent('load'), k.page.evaluate(PICK, 'zh-Hant')]);
  await k.page.waitForTimeout(300);
  s = await state(k.page);
  ok('C36 再點中文 → zh-Hant、存 "zh-Hant"（瀏覽器是 en-US 也維持使用者的選擇）', s.lang === 'zh-Hant' && s.stored === '"zh-Hant"' && new URL(k.page.url()).searchParams.get('advanced') === '1', JSON.stringify([s, k.page.url()]));
  ok('C37 切換過程沒有 pageerror', !k.errs.length, JSON.stringify(k.errs));
  await k.ctx.close();
  const NO_SET = () => { Storage.prototype.setItem = function () { throw new DOMException('quota', 'QuotaExceededError'); }; };   // 讀得到、寫不進去（app.js 在 getter 丟例外時本來就無法啟動）
  const m = await newCtx(cur.origin, NO_SET);
  await open(m.page, cur.origin, '?advanced=1');
  await OPEN(m.page);
  await Promise.all([m.page.waitForEvent('load'), m.page.evaluate(PICK, 'en')]);
  await m.page.waitForTimeout(300);
  const mu = new URL(m.page.url()), ml = await m.page.evaluate(() => LRI18N.lang());
  ok('C38 localStorage 寫入丟例外：點 English → 導到帶 ?lang=en 的網址（保留 advanced=1）、變成 en', ml === 'en' && mu.searchParams.get('lang') === 'en' && mu.searchParams.get('advanced') === '1', `${ml} ${m.page.url()}`);
  await m.ctx.close();
  for (const q of ['?lang=zh', '?lang=en']) for (const w of [320, 360, 375, 390, 414, 430]) {   // 最上排：標題＋4 顆圖示同一行、不溢出視窗；清單在視窗內、單行
    const v = await newCtx(cur.origin, () => { for (const k of ['lr.tourDone', 'lr.aiTipDone', 'lr.settingsTipDone']) localStorage.setItem(k, 'true'); });
    await v.page.setViewportSize({ width: w, height: 844 });
    await open(v.page, cur.origin, q);
    const r = await v.page.evaluate(() => {
      const ds = document.getElementById('dlgSettings'); ds.showModal();
      const d = ds.getBoundingClientRect(), h = ds.querySelector('.sethead'), h2 = h.querySelector('h2'), bs = Array.from(h.querySelectorAll('.sethead-btns button'));
      const lines = b => { const rg = document.createRange(); rg.selectNodeContents(b); return new Set(Array.from(rg.getClientRects()).map(x => Math.round(x.top))).size; };
      const hr = h2.getBoundingClientRect(), br = bs.map(b => b.getBoundingClientRect());
      const cr = d.right - parseFloat(getComputedStyle(ds).paddingRight);   // 圖示列本來就有 margin-right:-6px
      const head = { n: bs.length, ids: bs.map(b => b.id).join(), h2lines: lines(h2), sameRow: br.every(x => Math.abs(x.top - br[0].top) < 1) && hr.bottom > br[0].top && hr.top < br[0].bottom,
        noOverlap: hr.right <= br[0].left + .5, inDlg: br.every(x => x.right <= cr + 6.5) && hr.left >= d.left - .5 };
      document.getElementById('btnLang').click();
      const L = document.getElementById('dlgLang').getBoundingClientRect();
      const list = Array.from(document.querySelectorAll('#langList button')).map(b => ({ t: b.textContent, over: b.scrollWidth - b.clientWidth, lines: lines(b.firstChild), r: b.getBoundingClientRect() }));
      return { head, list: list.map(x => ({ t: x.t, over: x.over, lines: x.lines, inDlg: x.r.left >= L.left - .5 && x.r.right <= L.right + .5 && x.r.bottom <= L.bottom + .5 })), dlgIn: L.left >= 0 && L.right <= innerWidth && L.top >= 0 && L.bottom <= innerHeight };
    });
    ok(`C40 ${q} 寬 ${w}：最上排「設定」＋4 顆圖示同一行、標題不換行、不重疊不溢出；語言清單在畫面內、每列單行不溢出`,
      r.head.n === 4 && r.head.ids === 'btnLang,btnContact,btnAbout,btnIntro' && r.head.h2lines === 1 && r.head.sameRow && r.head.noOverlap && r.head.inDlg
      && r.dlgIn && r.list.length === 3 && r.list.every(x => x.over <= 0 && x.lines === 1 && x.inDlg), JSON.stringify(r));
    await v.ctx.close();
  }
  const priv = fs.readFileSync(path.join(repo, 'web/privacy/index.html'), 'utf8');
  ok('C39b 隱私頁捷克語段落開頭有 id="cs" 錨點（且只有一個）、日期與英文段相同', (priv.match(/\bid="cs"/g) || []).length === 1 && /<h2 id="cs" lang="cs"[^>]*>Zásady ochrany osobních údajů<\/h2>/.test(priv) && priv.includes('Poslední aktualizace: 2026-12-15'), 'web/privacy/index.html');
  ok('C39 隱私頁英文段落開頭有 id="en" 錨點（且只有一個）', (priv.match(/\bid="en"/g) || []).length === 1 && /<h2 id="en" lang="en"[^>]*>Privacy notice<\/h2>/.test(priv), 'web/privacy/index.html');

  exitCode = fail ? 1 : 0;
} catch (err) {
  console.error(String(err && err.stack || err));
  exitCode = 2;
} finally {
  await cleanup();
}
console.log(`i18n 語言引擎測試：通過 ${pass}，失敗 ${fail}（${((Date.now() - T0) / 1000).toFixed(1)} 秒）`);
process.exit(exitCode);
