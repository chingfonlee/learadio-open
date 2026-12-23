#!/usr/bin/env node
/* tools/i18n-check.mjs 的突變測試：在暫存目錄用合成資料建小型假專案（含 git 基準版本），
   每項檢查各跑「應該失敗」與「應該通過」的案例，斷言結束碼與錯誤訊息；另測 web/i18n.js 的 t() 行為。
   用法：node tools/tests/i18n/check.test.mjs（純 Node，需要 git） */
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const CHECK = join(REPO, 'tools', 'i18n-check.mjs');
const I18N_SRC = readFileSync(join(REPO, 'web', 'i18n.js'), 'utf8');
const TMP = mkdtempSync(join(tmpdir(), 'lr-i18n-test-'));
const GITCFG = join(TMP, 'gitconfig');
writeFileSync(GITCFG, '[user]\n\tname = i18n-test\n\temail = i18n-test@example.invalid\n[core]\n\tautocrlf = false\n');
const ENV = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: GITCFG };

let pass = 0, fail = 0, seq = 0;
const ok = (name, cond, detail = '') => { if (cond) pass++; else { fail++; console.log(`✗ ${name}${detail ? '\n    ' + detail.replace(/\n/g, '\n    ') : ''}`); } };

// 沒指定英文表時，用繁中值把中文字元換成 x（佔位符與標籤不變）當合成英文表
const fakeEn = str => Object.fromEntries(Object.entries(str).map(([k, v]) => [k, String(v).replace(/[^\x00-\x7f]/g, 'x')]));
// 合成捷克語表：沿用（合成）英文表，單複數物件補成 one／few／many／other
const fakeCs = en => typeof en === 'string' ? en : JSON.stringify(Object.fromEntries(Object.entries(en).map(([k, v]) =>
  [k, v && typeof v === 'object' ? { one: v.one ?? v.other, few: v.few ?? v.other, many: v.many ?? v.other, other: v.other } : v])));
function i18nJs(str, dyn = [], raw, en, cs) {
  const zh = /'zh-Hant': \{[\s\S]*?\n {4}\},/, dy = /const DYNAMIC = \[[^\]]*\];/, enRe = /^ {4}(['"]?)en\1: \{(?:\}|[\s\S]*?\n {4}\}),/m, csRe = /^ {4}(['"]?)cs\1: \{(?:\}|[\s\S]*?\n {4}\}),/m;
  if (!zh.test(I18N_SRC) || !dy.test(I18N_SRC) || !enRe.test(I18N_SRC) || !csRe.test(I18N_SRC)) throw new Error('web/i18n.js 的字串表或 DYNAMIC 格式變了，請更新本測試的 i18nJs()');
  const enObj = typeof en === 'string' ? en : (en ?? (raw ? {} : fakeEn(str)));
  const enSrc = typeof enObj === 'string' ? enObj : JSON.stringify(enObj);
  const csSrc = typeof cs === 'string' ? cs : cs ? JSON.stringify(cs) : fakeCs(enObj);
  return I18N_SRC.replace(zh, () => `'zh-Hant': ${raw ?? JSON.stringify(str)},`).replace(enRe, () => `    en: ${enSrc},`).replace(csRe, () => `    cs: ${csSrc},`).replace(dy, () => `const DYNAMIC = ${JSON.stringify(dyn)};`);
}
const PAGE = body => `<!doctype html>\n<html lang="zh-Hant">\n<body>\n${body}\n</body>\n</html>\n`;
const git = (dir, args) => spawnSync('git', ['-C', dir, ...args], { encoding: 'utf8', env: ENV });

// 建假專案：先提交基準版本（HEAD），再寫入目前版本（不提交）
function project({ str = {}, raw, en, cs, dyn = [], app = '', html = '', baseApp = 'const a = 1;\n', baseHtml = PAGE(''), files = {} }) {
  const dir = join(TMP, `p${++seq}`);
  mkdirSync(join(dir, 'web'), { recursive: true });
  const put = (f, s) => { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), s); };
  git(TMP, ['init', '-q', dir]);
  put('web/i18n.js', i18nJs({})); put('web/app.js', baseApp); put('web/index.html', baseHtml);
  git(dir, ['add', '-A']);
  const c = git(dir, ['commit', '-q', '-m', 'base']);
  if (c.status !== 0) throw new Error('git commit 失敗：' + c.stderr);
  put('web/i18n.js', i18nJs(str, dyn, raw, en, cs)); put('web/app.js', app); put('web/index.html', html || PAGE(''));
  for (const [f, src] of Object.entries(files)) put(f, src);
  return dir;
}
function run(dir, extra = [], baseline = 'HEAD', check = CHECK) {
  const r = spawnSync(process.execPath, [check, '--root', dir, '--baseline', baseline, ...extra], { encoding: 'utf8', env: ENV });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
}
function expectFail(name, opts, re, extra) {
  const r = run(project(opts), extra);
  ok(`${name}（應失敗）`, r.code === 1 && re.test(r.out), `exit=${r.code}\n${r.out}`);
}
function expectPass(name, opts, extra) {
  const r = run(project(opts), extra);
  ok(`${name}（應通過）`, r.code === 0 && /i18n 檢查通過/.test(r.out), `exit=${r.code}\n${r.out}`);
}

try {
  /* ---------- web/i18n.js 的 t() ---------- */
  {
    const box = { module: { exports: {} } };
    vm.runInNewContext(i18nJs({ 'r.in': '連線中斷，{sec} 秒後重試…', 'a.b': '播放' }), box);
    const L = box.module.exports;
    const seen = [];
    L.onMissing = k => seen.push(k);
    ok('t() 取值', L.t('a.b') === '播放');
    ok('t() 代入變數', L.t('r.in', { sec: 3 }) === '連線中斷，3 秒後重試…');
    ok('t() 未傳的變數保留 {x}', L.t('r.in', {}) === '連線中斷，{sec} 秒後重試…');
    ok('t() 缺鍵回傳鍵名', L.t('no.such') === 'no.such');
    L.t('no.such');
    ok('缺鍵只記一次並呼叫 onMissing', L.missing.length === 1 && L.missing[0] === 'no.such' && seen.join() === 'no.such', JSON.stringify({ missing: L.missing, seen }));
    ok('lang() 是 zh-Hant', L.lang() === 'zh-Hant');
    ok('applyI18n 繁中不做事', L.applyI18n({}) === undefined);
    ok('瀏覽器寫法掛全域 LRI18N', box.LRI18N === L);
  }
  {
    const box = { module: { exports: {} } };
    vm.runInNewContext(i18nJs({ 'a.b': '播放', 'a.v': '{constructor}／{sec}', 'a.d': '價格 $& 元' }), box);
    const L = box.module.exports;
    ok('t() 原型屬性名當鍵視為缺鍵', L.t('toString') === 'toString' && L.t('__proto__') === '__proto__' && L.missing.includes('toString') && L.missing.includes('__proto__'), JSON.stringify(L.missing));
    ok('t() 不代換原型上的 {constructor}', L.t('a.v', { sec: 1 }) === '{constructor}／1', L.t('a.v', { sec: 1 }));
    let r = null, err = null;
    try { r = [L.t('a.b', 3), L.t('a.b', 'x'), L.t('a.v', true)]; } catch (e) { err = e.message; }
    ok('t() 第二個參數不是物件時不拋錯', !err && r.join() === '播放,播放,{constructor}／{sec}', err || JSON.stringify(r));
    ok('測試工具 i18nJs() 保留值裡的 $&', L.t('a.d') === '價格 $& 元', L.t('a.d'));
  }
  {
    const box = { module: { exports: {} } };
    let err = null, r = null;
    try {
      vm.runInNewContext('delete Object.hasOwn;\n' + i18nJs({ 'r.in': '{sec} 秒' }), box);
      r = [box.module.exports.t('r.in', { sec: 2 }), box.module.exports.t('toString')];
    } catch (e) { err = e.message; }
    ok('t() 在沒有 Object.hasOwn 的環境（Safari 15.4 以前）可用', !err && r.join() === '2 秒,toString', err || JSON.stringify(r));
  }

  /* ---------- 1：t() 的鍵都在字串表 ---------- */
  expectFail('1 缺鍵', { app: "x.textContent = t('a.b');\n" }, /web\/app\.js:1 t\('a\.b'\) 的鍵不在繁中字串表/);
  expectPass('1 有鍵', { str: { 'a.b': '播放' }, app: "x.textContent = t('a.b');\n" });
  expectFail('1 非字面值的鍵', { str: { 'a.b': '播放' }, app: "const k = 'a.b';\nx.textContent = t(k);\nt('a.b');\n" }, /web\/app\.js:2 t\(\) 的鍵不是字面值/);
  expectPass('1 DYNAMIC 前綴', { str: { 'err.empty': '空的', 'err.bad': '壞的' }, dyn: ['err.'], app: "x.textContent = t('err.' + code);\ny.textContent = t(`err.${c}`);\n" });
  expectFail('1 不在 DYNAMIC 的前綴', { str: { 'err.empty': '空的' }, dyn: ['err.'], app: "x.textContent = t('oops.' + code);\n" }, /不是 DYNAMIC 前綴/);
  expectPass('1 三元運算兩邊都是字面值（兩個鍵都算用到）', { str: { 'a.b': '完成', 'a.c': '未完成' }, app: "x.textContent = t(done ? 'a.b' : 'a.c');\n" });
  expectFail('1 三元運算其中一邊缺鍵', { str: { 'a.b': '完成' }, app: "x.textContent = t(done ? 'a.b' : 'a.c');\n" }, /web\/app\.js:1 t\('a\.c'\) 的鍵不在繁中字串表/);
  expectFail('1 鍵名是 Object 原型屬性', { app: "x.textContent = t('toString');\n" }, /t\('toString'\) 的鍵不在繁中字串表/);
  const s1d = { 'e.x.label': '標籤' };
  expectFail('1 DYNAMIC 後綴拼錯（拼接）', { str: s1d, dyn: ['e.'], app: "x.textContent = t('e.' + c + '.lable');\n" }, /t\(\) 的鍵 e\.…\.lable 在字串表沒有任何符合的鍵/);
  expectFail('1 DYNAMIC 後綴拼錯（模板）', { str: s1d, dyn: ['e.'], app: "x.textContent = t(`e.${c}.lable`);\n" }, /t\(\) 的鍵 e\.…\.lable 在字串表沒有任何符合的鍵/);
  expectPass('1 DYNAMIC 前綴＋後綴', { str: s1d, dyn: ['e.'], app: "x.textContent = t('e.' + c + '.label');\ny.textContent = t(`e.${c}.label`);\n" });

  /* ---------- 2：沒用到的鍵 ---------- */
  expectFail('2 沒用到的鍵', { str: { 'a.b': '播放', 'a.c': '停止' }, app: "t('a.b');\n" }, /web\/i18n\.js:\d+ 鍵 a\.c 沒有任何地方用到/);
  expectPass('2 HTML 與 DYNAMIC 用到的鍵都算', { str: { 'a.b': '播放', 'err.x': '錯', 'btn.export': '匯出清單' }, dyn: ['err.'], app: "t('a.b');\nt('err.' + k);\n", html: PAGE('<button data-i18n="btn.export">匯出清單</button>') });

  /* ---------- 3：index.html 與字串表一致 ---------- */
  const s3 = { 'btn.export': '匯出清單' };
  expectFail('3 data-i18n 文字不同', { str: s3, html: PAGE('<button data-i18n="btn.export">匯出名單</button>') }, /web\/index\.html:4 data-i18n="btn\.export" 的文字/);
  expectPass('3 data-i18n 文字相同（空白正規化）', { str: s3, html: PAGE('<p data-i18n="btn.export">\n  匯出清單\n</p>') });
  expectFail('3 data-i18n 鍵不存在', { str: {}, html: PAGE('<button data-i18n="btn.nope">匯出清單</button>') }, /data-i18n="btn\.nope" 的鍵不在繁中字串表/);
  expectFail('3 data-i18n 元素內含標記', { str: { 'faq.q': '怎麼加入電台？' }, html: PAGE('<p data-i18n="faq.q">怎麼<b>加入</b>電台？</p>') }, /內含標記，應改用 data-i18n-html/);
  const s3a = { 'player.prev': '上一台' };
  expectFail('3 data-i18n-attr 屬性不同', { str: s3a, html: PAGE('<button data-i18n-attr="aria-label:player.prev" aria-label="上一首"></button>') }, /aria-label="上一首" 與字串表 player\.prev/);
  expectPass('3 data-i18n-attr 屬性相同', { str: s3a, html: PAGE('<button data-i18n-attr="aria-label:player.prev" aria-label="上一台"></button>') });
  const s3h = { 'faq.add.a.html': '按「＋ 新增電台」，貼上 <code>https://</code> 開頭的網址。' };
  expectFail('3 data-i18n-html 內容不同', { str: s3h, html: PAGE('<p data-i18n-html="faq.add.a.html">按「＋ 新增電台」，貼上 <code>http://</code> 開頭的網址。</p>') }, /data-i18n-html="faq\.add\.a\.html" 的內容/);
  expectFail('3 省略結尾標籤的 data-i18n 元素', { str: { 'a.b': '播放' }, app: "t('a.b');\n", html: PAGE('<ul><li data-i18n="a.b">甲<li>乙</ul>') }, /web\/index\.html:4 <li data-i18n="a\.b"> 沒有自己的結尾標籤/);
  expectFail('3 同一元素同時有 data-i18n 與 data-i18n-html', { str: { 'a.b': '播放', 'a.c.html': '播放' }, html: PAGE('<p data-i18n="a.b" data-i18n-html="a.c.html">播放</p>') }, /web\/index\.html:4 <p> 不能同時有 data-i18n 與 data-i18n-html/);
  expectPass('3 data-i18n-html 內容相同',{ str: s3h, html: PAGE('<p data-i18n-html="faq.add.a.html">按「＋ 新增電台」，貼上\n  <code>https://</code> 開頭的網址。</p>') });

  /* ---------- 4：佔位符 ---------- */
  const s4 = { 'r.in': '連線中斷，{sec} 秒後重試…' };
  expectFail('4 值有 {sec} 沒有傳', { str: s4, app: "x.textContent = t('r.in');\n" }, /t\('r\.in'\) 的值有 \{sec\}，呼叫端沒有傳/);
  expectFail('4 傳了值裡沒有的變數', { str: s4, app: "x.textContent = t('r.in', { sec: 3, min: 1 });\n" }, /t\('r\.in'\) 傳了變數 min，值裡沒有 \{min\}/);
  expectFail('4 變數名打錯', { str: s4, app: "x.textContent = t('r.in', { secs: 3 });\n" }, /\{sec\}，呼叫端沒有傳/);
  expectPass('4 變數一致（含簡寫）', { str: s4, app: "x.textContent = t('r.in', { sec });\ny.textContent = t('r.in', { sec: n + 1 });\n" });

  /* ---------- 5：標記 ---------- */
  expectFail('5 非 .html 鍵含 <', { str: { 'a.b': '<b>播放</b>' }, app: "t('a.b');\n" }, /鍵 a\.b 不是 \.html 鍵，值不得含 </);
  expectFail('5 .html 鍵含不允許的標籤', { str: { 'x.html': '甲<script>1</script>' }, html: PAGE('<p data-i18n-html="x.html">甲<script>1</script></p>') }, /含不允許的標籤 <script>/);
  expectFail('5 .html 鍵的標籤帶事件屬性', { str: { 'x.html': '<b onclick="x()">甲</b>' }, html: PAGE('<p data-i18n-html="x.html"><b onclick="x()">甲</b></p>') }, /<b> 含不允許的屬性 onclick/);
  expectFail('5 .html 鍵連到新的外部網址', { str: { 'x.html': '<a href="https://new.example/">甲</a>' }, html: PAGE('<p data-i18n-html="x.html"><a href="https://new.example/">甲</a></p>') }, /不是站內，也不是基準 HEAD 已有的外部連結/);
  expectPass('5 .html 鍵連到基準已有的外部網址', { baseHtml: PAGE('<a href="https://old.example/">x</a>'), str: { 'x.html': '<a href="https://old.example/">x</a>' }, html: PAGE('<p data-i18n-html="x.html"><a href="https://old.example/">x</a></p>') });
  const html5 = v => ({ str: { 'x.html': v }, app: "t('x.html');\n" });
  expectFail('5 沒有結尾 > 的標籤（img onerror）', html5('甲<img src=x onerror=alert(1) '), /鍵 x\.html 含不完整或無法辨識的標籤/);
  expectFail('5 沒有結尾 > 的標籤（b onclick）', html5('甲<b onclick="alert(1)"'), /鍵 x\.html 含不完整或無法辨識的標籤/);
  expectFail('5 // 開頭的連結不算站內', html5('<a href="//evil.example/">甲</a>'), /連結 \/\/evil\.example\/ 不是站內/);
  expectFail('5 /\\ 開頭的連結不算站內', html5('<a href="/\\evil.example/">甲</a>'), /連結 \/\\evil\.example\/ 不是站內/);
  expectFail('5 字元參照組出的 // 連結不算站內', html5('<a href="&#47;/evil.example/">甲</a>'), /連結 \/\/evil\.example\/ 不是站內/);
  expectPass('5 .html 鍵只用允許的標籤',{ str: { 'x.html': '按 <b>播放</b>，見<a href="/privacy/">隱私權</a>。<br>' }, html: PAGE('<p data-i18n-html="x.html">按 <b>播放</b>，見<a href="/privacy/">隱私權</a>。<br></p>') });

  /* ---------- 6：基準原文覆蓋 ---------- */
  const base6 = "x.textContent = '請按 播放';\n";
  expectFail('6 抽字串時少一個半形空白', { baseApp: base6, str: { 's.tap': '請按播放' }, app: "x.textContent = t('s.tap');\n" }, /web\/app\.js:1 基準 \S+ 的介面字串「請按 播放」在目前版本找不到/);
  expectFail('6 全形換成半形', { baseApp: "x.textContent = '已移除「' + name + '」';\n", str: { 'st.rm': '已移除"{name}"' }, app: "x.textContent = t('st.rm', { name });\n" }, /介面字串「已移除「」在目前版本找不到/);
  expectPass('6 字串表保留原文', { baseApp: base6, str: { 's.tap': '請按 播放' }, app: "x.textContent = t('s.tap');\n" });
  expectPass('6 模板字串 ${} 對應 {x}', { baseApp: 'x.textContent = `連線中斷，${sec} 秒後重試…`;\n', str: { 'r.in': '連線中斷，{sec} 秒後重試…' }, app: "x.textContent = t('r.in', { sec });\n" });
  expectPass('6 尚未抽出的字面值仍在', { baseApp: base6, app: base6 });
  expectFail('6 同句字面值只剩在 log() 裡', { baseApp: "x.textContent = '已連線';\nlog('已連線');\n", str: { 's.c': '已連綫' }, app: "x.textContent = t('s.c');\nlog('已連線');\n" }, /web\/app\.js:1 基準 \S+ 的介面字串「已連線」在目前版本找不到/);
  expectFail('6 單純字面值不能只是某個值的子字串', { baseApp: "a.textContent = '播放';\nb.textContent = '開始播放';\n", str: { 'p.a': '撥放', 'p.b': '開始播放' }, app: "a.textContent = t('p.a');\nb.textContent = t('p.b');\n" }, /web\/app\.js:1 基準 \S+ 的介面字串「播放」在目前版本找不到/);
  expectPass('6 拼接的片段可以是子字串', { baseApp: "x.textContent = '剩餘 ' + n + ' 分鐘';\n", str: { 's.r': '剩餘 {n} 分鐘' }, app: "x.textContent = t('s.r', { n });\n" });
  expectPass('6 三元運算的分支可以是子字串', { baseApp: "x.textContent = '已' + (done ? '完成' : '取消');\n", str: { 's.d': '已完成', 's.x': '已取消' }, app: "x.textContent = t(done ? 's.d' : 's.x');\n" });
  expectFail('6 HTML 文字被改',{ baseHtml: PAGE('<button>匯出清單</button>'), str: { 'btn.export': '匯出名單' }, html: PAGE('<button data-i18n="btn.export">匯出名單</button>') }, /web\/index\.html:4 基準 \S+ 的介面字串「匯出清單」/);
  {
    const r = run(project({}), [], 'no-such-ref-xyz');
    ok('6 基準版本讀不到時清楚報錯（應失敗）', r.code === 1 && /讀不到基準版本 no-such-ref-xyz/.test(r.out), `exit=${r.code}\n${r.out}`);
  }

  /* ---------- 7：--strict ---------- */
  const app7 = "x.textContent = '新增的按鈕';\n";
  expectFail('7 --strict 抓到新增的介面中文', { app: app7 }, /web\/app\.js:1 介面中文字面值應改用 t\(\)：「新增的按鈕」/, ['--strict']);
  expectPass('7 不加 --strict 時不檢查', { app: app7 });
  expectPass('7 --strict 不管 log() 的中文', { str: { 'a.b': '播放' }, app: "log('連線中斷');\nx.textContent = t('a.b');\n" }, ['--strict']);

  /* ---------- 8：批 0 驗收的突變案例（N1–N31） ---------- */
  const nested = "x.textContent = t(a ? 'k.a' : b ? 'k.b' : 'k.c');\n";
  expectFail('N1 巢狀三元其中一鍵缺', { str: { 'k.a': '甲', 'k.b': '乙' }, app: nested }, /t\('k\.c'\) 的鍵不在繁中字串表/);
  expectPass('N2 巢狀三元三個鍵都在', { str: { 'k.a': '甲', 'k.b': '乙', 'k.c': '丙' }, app: nested });
  expectFail('N3 同一行另有 ? 時物件屬性值改字', { baseApp: "const n = a ? 1 : 2; const o = { label: '播放' };\nx.textContent = o.label;\n", str: { 'p.l': '開始播放' }, app: "const n = a ? 1 : 2; const o = { label: t('p.l') };\nx.textContent = o.label;\n" }, /介面字串「播放」在目前版本找不到/);
  expectFail('N3b 沒有拼接的三元分支要完全相等', { baseApp: "x.textContent = done\n  ? '完成'\n  : '取消';\n", str: { 's.d': '完成了吧', 's.x': '取消' }, app: "x.textContent = t(done ? 's.d' : 's.x');\n" }, /web\/app\.js:2 基準 \S+ 的介面字串「完成」/);
  expectPass('N4 跨行三元（: 在下一行）拼接後抽成較長值', { baseApp: "x.textContent = '已' + (done\n  ? '完成'\n  : '取消');\n", str: { 's.d': '已完成', 's.x': '已取消' }, app: "x.textContent = t(done ? 's.d' : 's.x');\n" });
  expectPass('N4b 模板 ${} 裡的三元分支可以是子字串', { baseApp: "x.textContent = `已${done ? '完成' : '取消'}`;\n", str: { 's.t': '已{s}', 's.d': '已完成', 's.x': '已取消' }, app: "x.textContent = done ? t('s.d') : t('s.x');\ny.textContent = t('s.t', { s });\n" });
  expectFail('N5 .html 的 javascript&colon; 連結', html5('<a href="javascript&colon;alert(1)">甲</a>'), /連結 javascript\S*alert\(1\) 不是站內/);
  expectFail('N6 .html 的大寫 JAVASCRIPT: 連結', html5('<A HREF="JAVASCRIPT:alert(1)">甲</A>'), /連結 JAVASCRIPT:alert\(1\) 不是站內/);
  expectFail('N7 .html 的 <svg onload>', html5('甲<svg onload=alert(1)>'), /不允許的標籤 <svg>/);
  expectFail('N8 .html 的 <svg/onload>', html5('甲<svg/onload=alert(1)>'), /鍵 x\.html 含/);
  expectFail('N9 .html 不加引號的 //evil 連結', html5('<a href=//evil.example>甲</a>'), /不是站內/);
  expectFail('N10 .html 的 href=/x/onmouseover', html5('<a href=/x/onmouseover=alert(1)>甲</a>'), /鍵 x\.html 含/);
  expectFail('N11 data-i18n-attr 指到不存在的屬性', { str: { 'p.p': '上一台' }, html: PAGE('<button data-i18n-attr="aria-label:p.p" title="上一台"></button>') }, /屬性 aria-label 不存在/);
  expectPass('N12 data-i18n-attr 大寫屬性名', { str: { 'p.p': '上一台' }, html: PAGE('<button data-i18n-attr="ARIA-LABEL:p.p" aria-label="上一台"></button>') });
  expectFail('N13 同鍵在 HTML 文字與屬性值不同', { str: { 'a.b': '播放' }, html: PAGE('<button data-i18n="a.b">播放</button>\n<button data-i18n-attr="title:a.b" title="撥放"></button>') }, /title="撥放" 與字串表 a\.b/);
  expectFail('N14 JS 原文與 HTML 文字共用一個鍵', { baseApp: "x.textContent = '播放中';\n", baseHtml: PAGE('<button>播放</button>'), str: { 'a.b': '播放' }, app: "x.textContent = t('a.b');\n", html: PAGE('<button data-i18n="a.b">播放</button>') }, /介面字串「播放中」在目前版本找不到/);
  expectFail('N15 字串表重複鍵（HTML 用前者）', { raw: "{ 'a.b': '播放', 'a.b': '撥放' }", html: PAGE('<button data-i18n="a.b">播放</button>') }, /物件的鍵 a\.b 重複/);
  expectFail('N16 字串表重複鍵', { raw: "{\n      'a.b': '甲',\n      'a.b': '乙' }", app: "t('a.b');\n" }, /web\/i18n\.js:\d+ 物件的鍵 a\.b 重複（第 \d+ 行已有）/);
  const sd = { 'e.x.label': '標籤' };
  expectFail('N17 DYNAMIC 萬用字不跨點（拼接）', { str: sd, dyn: ['e.'], app: "x.textContent = t('e.' + c + 'label');\n" }, /t\(\) 的鍵 e\.…label 在字串表沒有任何符合的鍵/);
  expectFail('N18 DYNAMIC 萬用字不跨點（模板）', { str: sd, dyn: ['e.'], app: "x.textContent = t(`e.${c}el`);\n" }, /t\(\) 的鍵 e\.…el 在字串表沒有任何符合的鍵/);
  expectFail('N19 DYNAMIC 兩段萬用字後綴拼錯', { str: { 'e.x.y.label': '標籤' }, dyn: ['e.'], app: "x.textContent = t(`e.${a}.${b}.lable`);\n" }, /沒有任何符合的鍵/);
  expectFail('N19b DYNAMIC 萬用字只代表一層', { str: { 'e.x.y.label': '標籤' }, dyn: ['e.'], app: "x.textContent = t(`e.${a}.label`);\n" }, /t\(\) 的鍵 e\.…\.label 在字串表沒有任何符合的鍵/);
  expectFail("N20 DYNAMIC 有空字串", { str: { 'a.b': '播放', 'zz.unused': '沒用' }, dyn: [''], app: "t('a.b');\nt('zz' + k);\n" }, /DYNAMIC 的前綴 "" 必須非空且以 \. 結尾/);
  expectFail('N20b DYNAMIC 前綴沒有以 . 結尾', { str: { 'err.x': '錯' }, dyn: ['err'], app: "t('err' + k);\n" }, /DYNAMIC 的前綴 "err" 必須非空且以 \. 結尾/);
  expectFail('N21 模板 ${} 裡的 t() 缺鍵', { app: "x.innerHTML = `<b>${t('no.key')}</b>`;\n" }, /t\('no\.key'\) 的鍵不在繁中字串表/);
  expectFail('N22 I18N.t() 缺鍵', { app: "x.textContent = I18N.t('no.key');\n" }, /web\/app\.js:1 t\('no\.key'\) 的鍵不在繁中字串表/);
  expectPass('N22b app.js 的 function t 本體裡的 I18N.t(key, vars) 不算', { str: { 'a.b': '播放' }, app: "function t(key, vars) { return I18N.t(key, vars); }\nx.textContent = I18N.t('a.b');\n" });
  expectFail('N23 t?.() 禁止', { str: { 'a.b': '播放' }, app: "t('a.b');\nx.textContent = t?.('a.b');\n" }, /web\/app\.js:2 t\?\.\(\) 不允許/);
  expectFail('N24 t`…` 標記模板禁止', { app: "x.textContent = t`no.key`;\n" }, /web\/app\.js:1 t`…` 標記模板不允許/);
  const s25 = { 'a.b': '切換為淺色' };
  const shadow = /t\(\) 所在的作用域有區域變數 t（第 1 行宣告）/;
  expectFail('N25 區域 const t 遮蔽 t()', { str: s25, baseApp: "function f() { const t = 'dark'; b.title = '切換為淺色'; }\n", app: "function f() { const t = 'dark'; b.title = t('a.b'); }\n" }, shadow);
  expectFail('N25b 函式參數 t', { str: s25, app: "function f(a, t) {\n  b.title = t('a.b');\n}\n" }, shadow);
  expectFail('N25c 箭頭函式參數 t（無括號、運算式本體）', { str: s25, app: "list.map(t =>\n  t('a.b'));\n" }, shadow);
  expectFail('N25d catch 參數 t', { str: s25, app: "try { f(); } catch (t) {\n  b.title = t('a.b');\n}\n" }, shadow);
  expectFail('N25e 巢狀區塊的 var t 提升到整個函式', { str: s25, app: "function f() { if (x) { var t = 1; }\n  b.title = t('a.b');\n}\n" }, shadow);
  expectFail('N25f 解構宣告的 t', { str: s25, app: "function f(o) { const { a, t } = o;\n  b.title = t('a.b');\n}\n" }, shadow);
  expectFail('N25g for 迴圈的 let t', { str: s25, app: "for (let t = 0; t < 2; t++) {\n  b.title = t('a.b');\n}\n" }, shadow);
  expectPass('N25h 別的函式裡的區域 t 不影響', { str: s25, app: "function f() { const t = 1; return t; }\nconst g = (a, b) => a.map(t => t + 1);\nb.title = t('a.b');\nconst o = { t: 1 };\n" });
  expectPass('N26 兩個鍵對調（規格未要求，已知漏報）', { baseApp: "a.textContent = '播放';\nb.textContent = '停止';\n", str: { 's.play': '播放', 's.stop': '停止' }, app: "a.textContent = t('s.stop');\nb.textContent = t('s.play');\n" });
  expectFail('N27 .html 鍵不得有佔位符', { str: { 'x.html': '已加入 <b>{name}</b>' }, app: "el.innerHTML = t('x.html', { name: station.name });\n" }, /鍵 x\.html 是 \.html 鍵，不得含佔位符 \{name\}/);
  expectFail('N28 大寫 DATA-I18N 文字不同', { str: { 'b.e': '匯出名單' }, html: PAGE('<button DATA-I18N="b.e">匯出清單</button>') }, /data-i18n="b\.e" 的文字/);
  expectPass('N29 <a target=_blank> 沒有 rel（規格未要求，已知漏報）', { baseHtml: PAGE('<a href="https://old.example/">x</a>'), str: { 'x.html': '<a href="https://old.example/" target="_blank">x</a>' }, app: "t('x.html');\n" });
  expectPass('N30 vars 用變數傳不檢查（規格：只檢查物件常值）', { str: { 'r.in': '{sec} 秒' }, app: "const o = {};\nx.textContent = t('r.in', o);\n" });
  expectPass('N31 vars 用字面值計算屬性', { str: { 'r.in': '{sec} 秒' }, app: "x.textContent = t('r.in', { ['sec']: 1 });\ny.textContent = t('r.in', { [`sec`]: 2 });\n" });
  expectFail('N31b 字面值計算屬性也檢查多傳', { str: { 'r.in': '{sec} 秒' }, app: "x.textContent = t('r.in', { ['sec']: 1, ['min']: 2 });\n" }, /傳了變數 min/);
  expectFail('相容 web/*.js 不得用 Object.hasOwn', { app: "if (Object.hasOwn(o, 'k')) f();\n" }, /web\/app\.js:1 Object\.hasOwn 要 Safari 15\.4 以上/);

  /* ---------- 9：批 1 的誤報修正與 J8 code 檢查 ---------- */
  const s9 = { 'a.b': '完成', 'a.c': '失敗' };
  expectPass('B1 物件的方法名 t(){}、t(x){} 不算 t() 呼叫', { app: "const o = { t() { return 1; }, t(x) { return x; }, async t(y) { return y; } };\nclass A { t() {} static t(z) {} get t() { return 1; } }\n" });
  expectPass('B1b 方法 t(x){} 與真正的 t(鍵) 並存', { str: { 'a.b': '播放' }, app: "const o = { t(x) { return x; } };\nx.textContent = t('a.b');\n" });
  expectFail('B1c 有方法 t(){} 時，真正缺鍵的 t() 仍要抓', { app: "const o = { t() { return 1; } };\nx.textContent = t('no.key');\n" }, /web\/app\.js:2 t\('no\.key'\) 的鍵不在繁中字串表/);
  expectFail('B1d 有方法 t(){} 時，非字面值的 t(k) 仍要抓', { str: { 'a.b': '播放' }, app: "const o = { t(x) { return x; } };\nconst k = 'a.b';\nx.textContent = t(k);\nt('a.b');\n" }, /web\/app\.js:3 t\(\) 的鍵不是字面值/);
  expectFail('B1e if (c) t(x) 後接區塊不算方法定義', { app: "if (c) t('no.key')\n{ f(); }\n" }, /t\('no\.key'\) 的鍵不在繁中字串表/);
  expectPass('B2 三元分支外加括號的 t() 鍵', { str: s9, app: "x.textContent = t(done ? ('a.b') : ('a.c'));\ny.textContent = t(done ? (('a.b')) : 'a.c');\nz.textContent = t((done ? 'a.b' : 'a.c'));\n" });
  expectFail('B2b 三元分支外加括號但鍵缺', { str: { 'a.b': '完成' }, app: "x.textContent = t(done ? ('a.b') : ('a.c'));\n" }, /web\/app\.js:1 t\('a\.c'\) 的鍵不在繁中字串表/);
  expectFail('B2c 括號裡不是單純字面值仍要抓', { str: s9, app: "x.textContent = t(done ? ('a.b') : (k));\n" }, /t\(\) 的鍵不是字面值/);
  const base9 = "x.textContent = '已' + (done ? ('完成') : ('失敗'));\n";
  expectPass('B3 拼接裡三元分支外加括號可以是值的子字串', { baseApp: base9, str: { 's.d': '已完成', 's.x': '已失敗' }, app: "x.textContent = t(done ? 's.d' : 's.x');\n" });
  expectFail('B3b 括號包住的分支被改字仍要抓', { baseApp: base9, str: { 's.d': '已完了', 's.x': '已失敗' }, app: "x.textContent = t(done ? 's.d' : 's.x');\n" }, /介面字串「完成」在目前版本找不到/);
  expectFail('B3c 沒有拼接、括號包住的分支要完全相等', { baseApp: "x.textContent = done ? ('完成') : ('失敗');\n", str: { 's.d': '完成了吧', 's.x': '失敗' }, app: "x.textContent = t(done ? 's.d' : 's.x');\n" }, /介面字串「完成」在目前版本找不到/);
  expectPass('B3d 沒有拼接、括號包住的分支完全相等', { baseApp: "x.textContent = done ? ('完成') : ('失敗');\n", str: { 's.d': '完成', 's.x': '失敗' }, app: "x.textContent = t(done ? 's.d' : 's.x');\n" });

  const P = 'web/ai-import-parse.js';
  const parse9 = body => ({ files: { [P]: `function skip(line, reason, code, params) { out.push({ line, reason }); }\n${body}` } });
  expectPass('J8 現況沒有任何 code 不誤報', parse9("skip(original, 'x');\nskip(original, 'y');\n"));
  expectPass('J8 沒有解析器檔案不誤報', {});
  expectFail('J8 有 code 但缺鍵', { ...parse9("skip(original, '重複', 'dup', { n: 1 });\n"), str: { 'a.b': '播放' }, app: "t('a.b');\n" }, /web\/ai-import-parse\.js:2 skip\(\) 的 code 'dup' 在字串表沒有對應的鍵 aiImport\.skip\.dup/);
  expectPass('J8 code 的鍵齊全', { ...parse9("skip(original, '重複', 'dup');\nskip(original, '太長', 'long', { n: 1 });\n"), str: { 'aiImport.skip.dup': '重複', 'aiImport.skip.long': '太長' } });
  expectFail('J8 兩個 code 只有一個有鍵', { ...parse9("skip(original, '重複', 'dup');\nskip(original, '太長', 'long');\n"), str: { 'aiImport.skip.dup': '重複' } }, /code 'long' 在字串表沒有對應的鍵 aiImport\.skip\.long/);
  expectPass('J8 code 為 url 例外（直接顯示 params.label）', parse9("skip(original, '網址不合規', 'url', { label: bad.label });\n"));
  expectFail('J8 code 不是字面值', { ...parse9("skip(original, 'r', kind);\n"), str: { 'aiImport.skip.dup': '重複' } }, /skip\(\) 的第三個參數 code 必須是字面值/);
  expectPass('J8 括號包住的字面值 code', { ...parse9("skip(original, 'r', ('dup'));\n"), str: { 'aiImport.skip.dup': '重複' } });
  expectPass('J8 方法定義與 obj.skip() 不算', parse9("const o = { skip(a, b, c) { return c; } };\nobj.skip(a, b, 'zz');\n"));
  expectFail('J8 有鍵但沒有任何 code 用到', { str: { 'aiImport.skip.dup': '重複' } }, /鍵 aiImport\.skip\.dup 沒有任何地方用到/);
  /* ---------- 刻意移除允許清單（J7：新增 ） ---------- */
  const RM_BASE = "const d = s.replace(/^將新增 /, '新增 ');\n";
  const RM_STR = { 'import.summary.addedDone': '新增 {list}' };
  const RM_OK = "const d = t('import.summary.addedDone', { list: x });\n";
  expectPass('移除清單 條件成立（改用 t()、舊寫法不在）', { baseApp: RM_BASE, app: RM_OK, str: RM_STR });
  expectFail('移除清單 目前版本又出現同樣的 .replace', { baseApp: RM_BASE, app: RM_OK + "log(s.replace(/^將新增 /, '新增 '));\n", str: RM_STR }, /基準 HEAD 的介面字串「新增 」在目前版本找不到/);
  expectFail('移除清單 沒有改用 t()', { baseApp: RM_BASE, app: 'const d = 1;\n', str: RM_STR }, /介面字串「新增 」在目前版本找不到/);
  expectFail('移除清單 字串表的值不是「新增 {x}」', { baseApp: RM_BASE, app: RM_OK, str: { 'import.summary.addedDone': '加入 {list}' } }, /介面字串「新增 」在目前版本找不到/);
  expectFail('移除清單 基準寫法不是 .replace 第二個引數', { baseApp: "const d = '新增 ';\n", app: RM_OK, str: RM_STR }, /介面字串「新增 」在目前版本找不到/);
  expectFail('移除清單 不在清單的被刪字串仍失敗', { baseApp: "const d = s.replace(/^將刪除 /, '刪除 ');\n", app: RM_OK, str: RM_STR }, /介面字串「刪除 」在目前版本找不到/);
  /* ---------- 刻意移除允許清單（批 6：句中條件片段拆成兩個完整句子） ---------- */
  const AL_BASE = "notes.push(`最多匯入 ${MAX} 筆新電台（與現有電台相同的不占名額），其餘${a.over ? ' ' + a.over + ' 筆' : ''}略過。`);\n";
  const AL_HEAD = '最多匯入 {max} 筆新電台（與現有電台相同的不占名額），其餘';
  const AL_STR = { 'aiImport.info.limit': AL_HEAD + '略過。', 'aiImport.info.limitOver': AL_HEAD + ' {n} 筆略過。' };
  const AL_OK = "notes.push(a.over ? t('aiImport.info.limitOver', { max: MAX, n: a.over }) : t('aiImport.info.limit', { max: MAX }));\n";
  expectPass('移除清單 批 6 兩個完整句子', { baseApp: AL_BASE, app: AL_OK, str: AL_STR });
  expectFail('移除清單 批 6 句子被改字', { baseApp: AL_BASE, app: AL_OK, str: { ...AL_STR, 'aiImport.info.limitOver': AL_HEAD + '{n} 筆略過。' } }, /介面字串「最多匯入.*在目前版本找不到/);
  expectFail('移除清單 批 6 少用一個鍵', { baseApp: AL_BASE, app: "notes.push(t('aiImport.info.limit', { max: MAX }));\n", str: { 'aiImport.info.limit': AL_STR['aiImport.info.limit'] } }, /介面字串「最多匯入.*在目前版本找不到/);
  /* ---------- 10：批 4 含換行的基準字串（標題與內容拆成兩個鍵，換行留在程式裡） ---------- */
  const NL_BASE = "showUndo('清空失敗\\n可能是空間不足。', null);\n";
  const NL_APP = "showUndo(t('r.t') + '\\n' + t('r.b'), null);\n";
  expectPass('NL1 字面值 \\n 拆成兩個鍵，每段都與值相同', { baseApp: NL_BASE, app: NL_APP, str: { 'r.t': '清空失敗', 'r.b': '可能是空間不足。' } });
  expectFail('NL2 其中一段被改字仍要抓', { baseApp: NL_BASE, app: NL_APP, str: { 'r.t': '清空失敗', 'r.b': '可能是空間不夠。' } }, /介面字串「清空失敗.可能是空間不足。」在目前版本找不到/);
  expectFail('NL3 其中一段只是值的一部分（要完全相同）', { baseApp: NL_BASE, app: NL_APP, str: { 'r.t': '清空失敗了', 'r.b': '可能是空間不足。' } }, /介面字串「清空失敗.可能是空間不足。」在目前版本找不到/);
  const NL_TMPL = "ask(`將移除 ${n} 台。\n要繼續嗎？`);\n";
  expectPass('NL4 模板字串含實際換行與變數', { baseApp: NL_TMPL, app: "ask(t('r.a', { n }) + '\\n' + t('r.c'));\n", str: { 'r.a': '將移除 {n} 台。', 'r.c': '要繼續嗎？' } });
  expectFail('NL5 模板字串第二段缺', { baseApp: NL_TMPL, app: "ask(t('r.a', { n }));\n", str: { 'r.a': '將移除 {n} 台。' } }, /在目前版本找不到/);
  const NL_TAIL = "showUndo('匯出完成\\n' + note, null);\n";
  const NL_TAIL_APP = "showUndo(t('r.d') + '\\n' + note, null);\n";
  expectPass('NL6 只有一段加尾端換行，該段與值相同', { baseApp: NL_TAIL, app: NL_TAIL_APP, str: { 'r.d': '匯出完成' } });
  expectFail('NL7 尾端換行但少一個字仍要抓', { baseApp: NL_TAIL, app: NL_TAIL_APP, str: { 'r.d': '匯出完' } }, /介面字串「匯出完成.」在目前版本找不到/);
  expectFail('NL8 尾端換行的段落只是值的一部分（要完全相同）', { baseApp: NL_TAIL, app: NL_TAIL_APP, str: { 'r.d': '匯出完成了' } }, /介面字串「匯出完成.」在目前版本找不到/);
  /* ---------- 刻意移除允許清單（批 7：tour.js 含標記的模板） ---------- */
  const TW_BASE = 'const h = `<p class="tip">${cfg.tip}　·　位置：${cfg.where}</p>` + `<p class="where">位置：${cfg.where}</p>`;\n';
  const TW_STR = { 'tour.tipWhere': '{tip}　·　位置：{place}', 'tour.where': '位置：{place}' };
  const TW_OK = 'const h = `<p class="tip">${esc(t(\'tour.tipWhere\', { tip: a, place: b }))}</p>` + `<p class="where">${esc(t(\'tour.where\', { place: b }))}</p>`;\n';
  const tw = (cur, str = TW_STR) => {
    const dir = project({ str });
    writeFileSync(join(dir, 'web/tour.js'), TW_BASE);
    git(dir, ['add', 'web/tour.js']); git(dir, ['commit', '-q', '-m', 'tour']);
    writeFileSync(join(dir, 'web/tour.js'), cur);
    return run(dir);
  };
  { const r = tw(TW_OK); ok('移除清單 批 7 標記留在程式、文字改成鍵（應通過）', r.code === 0, r.out); }
  { const r = tw(TW_OK, { ...TW_STR, 'tour.where': '位置:{place}' }); ok('移除清單 批 7 句子被改字（應失敗）', r.code === 1 && /在目前版本找不到/.test(r.out), r.out); }
  { const r = tw(TW_OK.replace(/esc\(t\('tour\.where'[^}]*\}\)\)/, "t('tour.where', { place: b })")); ok('移除清單 批 7 沒有 esc()（應失敗）', r.code === 1 && /在目前版本找不到/.test(r.out), r.out); }

  /* ---------- 12：英文表（階段 2 批 3） ---------- */
  const SE = { 'a.b': '播放 {name}', 'x.html': '見<a href="/privacy/">隱私權</a>與<b>說明</b>。' };
  const OE = { str: SE, app: "t('a.b', { name });\nt('x.html');\n" };
  const EN_OK = { 'a.b': 'Play {name}', 'x.html': 'See <a href="/privacy/">privacy</a> and <b>help</b>.' };
  expectPass('E1 英文表齊全', { ...OE, en: EN_OK });
  expectPass('E1b 單複數 one／other 各自佔位符相同', { ...OE, str: { ...SE, 'n.c': '{n} 台' }, app: OE.app + "t('n.c', { n });\n", en: { ...EN_OK, 'n.c': { one: '{n} station', other: '{n} stations' } } });
  expectFail('E2 英文表缺鍵', { ...OE, en: { 'a.b': 'Play {name}' } }, /web\/i18n\.js:\d+ 英文表缺鍵 x\.html/);
  expectFail('E2b 英文表空的也算缺鍵', { ...OE, en: {} }, /web\/i18n\.js:\d+ 英文表是空的：繁中 2 個鍵都缺/);
  expectFail('E3 英文表多餘鍵', { ...OE, en: { ...EN_OK, 'a.zz': 'Extra' } }, /web\/i18n\.js:\d+ 英文表的鍵 a\.zz 不在繁中字串表/);
  expectFail('E4 佔位符不同', { ...OE, en: { ...EN_OK, 'a.b': 'Play {title}' } }, /英文 a\.b 的佔位符 \{title\} 與繁中 \{name\} 不同/);
  expectFail('E4b 單複數其中一支佔位符少了', { ...OE, str: { ...SE, 'n.c': '{n} 台' }, app: OE.app + "t('n.c', { n });\n", en: { ...EN_OK, 'n.c': { one: 'one station', other: '{n} stations' } } }, /英文 n\.c\.one 的佔位符 （無） 與繁中 \{n\} 不同/);
  expectFail('E5 .html 標籤少了 <b>', { ...OE, en: { ...EN_OK, 'x.html': 'See <a href="/privacy/">privacy</a> and help.' } }, /英文 x\.html 的標籤「\/a a href=\/privacy\/」與繁中「\/a \/b a href=\/privacy\/ b」不同/);
  expectFail('E5b .html 的 a href 不同', { ...OE, en: { ...EN_OK, 'x.html': 'See <a href="/terms/">privacy</a> and <b>help</b>.' } }, /英文 x\.html 的標籤.*a href=\/terms\/.*與繁中/);
  expectFail('E5c 英文 .html 帶事件屬性', { ...OE, en: { ...EN_OK, 'x.html': 'See <a href="/privacy/">privacy</a> and <b onclick="x()">help</b>.' } }, /英文 x\.html 的 <b> 含不允許的屬性 onclick/);
  expectFail('E6 單複數缺 other', { ...OE, str: { ...SE, 'n.c': '{n} 台' }, app: OE.app + "t('n.c', { n });\n", en: { ...EN_OK, 'n.c': { one: '{n} station' } } }, /英文 n\.c 是單複數物件，one 與 other 都必須有且是字串/);
  expectFail('E6b 值不是字串也不是物件', { ...OE, en: { ...EN_OK, 'a.b': 3 } }, /英文 a\.b 的值必須是字串或 \{ one, other \}/);
  expectFail('C1 捷克語表缺鍵', { ...OE, en: EN_OK, cs: { 'a.b': 'Přehrát {name}' } }, /web\/i18n\.js:\d+ 捷克語表缺鍵 x\.html/);
  expectFail('C2 捷克語表多餘鍵', { ...OE, en: EN_OK, cs: { ...EN_OK, 'a.zz': 'Navíc' } }, /捷克語表的鍵 a\.zz 不在繁中字串表/);
  expectFail('C3 捷克語佔位符不同', { ...OE, en: EN_OK, cs: { ...EN_OK, 'a.b': 'Přehrát {title}' } }, /捷克語 a\.b 的佔位符 \{title\} 與繁中 \{name\} 不同/);
  expectFail('C4 捷克語單複數缺 few', { ...OE, str: { ...SE, 'n.c': '{n} 台' }, app: OE.app + "t('n.c', { n });\n", en: { ...EN_OK, 'n.c': { one: '{n} station', other: '{n} stations' } }, cs: { ...EN_OK, 'n.c': { one: '{n} stanice', many: '{n} stanice', other: '{n} stanic' } } }, /捷克語 n\.c 是單複數物件，one、few、many、other 都必須有且是字串/);
  expectFail('E7 英文值含中文', { ...OE, en: { ...EN_OK, 'a.b': 'Play {name}（播放）' } }, /英文 a\.b 含中文字元「（」/);
  {
    const tools = join(TMP, 'tools-ok');
    mkdirSync(tools);
    const src = readFileSync(CHECK, 'utf8');
    const patched = src.replace(/const EN_CJK_OK = \[\];/, "const EN_CJK_OK = ['lang.zh'];");
    writeFileSync(join(tools, 'i18n-check.mjs'), patched);
    writeFileSync(join(tools, 'i18n-lib.mjs'), readFileSync(join(REPO, 'tools', 'i18n-lib.mjs')));
    const o = { str: { 'lang.zh': '繁體中文', 'lang.ja': '日本語' }, app: "t('lang.zh');\nt('lang.ja');\n", en: { 'lang.zh': '繁體中文', 'lang.ja': '日本語' } };
    const r = run(project(o), [], 'HEAD', join(tools, 'i18n-check.mjs'));
    ok('E8 例外清單放行語言自稱、清單外仍擋（應失敗）', patched !== src && r.code === 1 && /英文 lang\.ja 含中文字元/.test(r.out) && !/lang\.zh/.test(r.out), `exit=${r.code}\n${r.out}`);
    const r2 = run(project({ ...o, str: { 'lang.zh': '繁體中文' }, app: "t('lang.zh');\n", en: { 'lang.zh': '繁體中文' } }), [], 'HEAD', join(tools, 'i18n-check.mjs'));
    ok('E8b 例外清單裡的鍵（應通過）', r2.code === 0, `exit=${r2.code}\n${r2.out}`);
  }

  /* ---------- --strict：web/ 下清單外的 JS ---------- */
  const NEW_JS = "x.textContent = '新檔案的中文';\n";
  for (const f of ['web/xxx.js', 'web/sub/xxx.js', 'web/xxx.mjs', 'web/vendor/other.min.js']) {
    expectFail(`清單外的 ${f}`, { files: { [f]: NEW_JS } }, new RegExp(`${f.replace(/\./g, '\\.')}:0 JS 檔不在掃描清單`), ['--strict']);
  }
  expectPass('清單裡的第三方檔案不掃', { files: { 'web/vendor/hls.min.js': NEW_JS } }, ['--strict']);
  expectPass('清單外的 JS 不加 --strict 時不檢查', { files: { 'web/xxx.js': NEW_JS } });

  /* ---------- 11：--strict 允許清單（用真的 web/ 與清單的複本，突變後要被擋） ---------- */
  const REAL = ['web/i18n.js', 'web/index.html', 'web/app.js', 'web/tour.js', 'web/ai-import-parse.js', 'web/ai-import-data.js', 'web/sw.js', 'tools/i18n-strict-allow.json'];
  const real = Object.fromEntries(REAL.map(f => [f, readFileSync(join(REPO, f), 'utf8')]));
  const copy = join(TMP, 'real');
  mkdirSync(join(copy, 'web'), { recursive: true }); mkdirSync(join(copy, 'tools'));
  git(TMP, ['init', '-q', copy]);
  for (const f of REAL) writeFileSync(join(copy, f), real[f]);
  git(copy, ['add', '-A']); git(copy, ['commit', '-q', '-m', 'real']);
  const mutated = (name, file, change, re) => {
    const src = change(real[file]);
    if (src === real[file]) { ok(name, false, '突變沒有改到任何內容'); return; }
    writeFileSync(join(copy, file), src);
    const r = run(copy, ['--strict']);
    writeFileSync(join(copy, file), real[file]);
    ok(`${name}（應失敗）`, r.code === 1 && re.test(r.out), `exit=${r.code}\n${r.out}`);
  };
  const append = line => s => s + line + '\n';
  { const r = run(copy, ['--strict']); ok('S1 目前的程式與允許清單 --strict（應通過）', r.code === 0, r.out); }
  mutated('S2 tour.js 新增介面中文', 'web/tour.js', append("x.textContent = '新的導覽說明';"), /web\/tour\.js:\d+ 介面中文字面值應改用 t\(\)：「新的導覽說明」/);
  mutated('S3 app.js 新增介面中文', 'web/app.js', append("x.textContent = '新的按鈕';"), /web\/app\.js:\d+ 介面中文字面值應改用 t\(\)：「新的按鈕」/);
  mutated('S4 app.js 允許的字串用在別的地方', 'web/app.js', append("x.textContent = '離線';"), /web\/app\.js:\d+ 介面中文字面值應改用 t\(\)：「離線」/);
  mutated('S5 ai-import-parse.js 新增介面中文', 'web/ai-import-parse.js', append("x.textContent = '新的略過原因';"), /web\/ai-import-parse\.js:\d+ 介面中文字面值應改用 t\(\)：「新的略過原因」/);
  mutated('S6 允許的寫法多出現一次', 'web/ai-import-data.js', append("x.textContent = { en: '', native: '不限' };"), /web\/ai-import-data\.js:\d+ 介面中文字面值應改用 t\(\)：「不限」/);
  mutated('S7 同一行多一個相同字串', 'web/ai-import-parse.js', s => s.replace("skip(original, '網址太長', 'urlTooLong');", "skip(original, '網址太長', 'urlTooLong'); x.textContent = '網址太長';"), /web\/ai-import-parse\.js:\d+ 介面中文字面值應改用 t\(\)：「網址太長」/);
  mutated('S8 清單裡的字串已不存在', 'web/app.js', s => s.replace("${navigator.onLine ? '在線' : '離線'}", '${navigator.onLine}'), /允許清單過期：web\/app\.js「在線」應出現 1 次，實際 0 次/);
  mutated('S9 清單缺 count', 'tools/i18n-strict-allow.json', s => s.replace('"count": 1, ', ''), /第 1 筆格式錯誤/);
  mutated('S10 清單不是合法 JSON', 'tools/i18n-strict-allow.json', s => s.slice(1), /i18n-strict-allow\.json:0 無法讀取/);
} finally {
  rmSync(TMP, { recursive: true, force: true });
}

console.log(`i18n-check 突變測試：通過 ${pass}，失敗 ${fail}`);
process.exit(fail ? 1 : 0);
