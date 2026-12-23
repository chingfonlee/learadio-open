// 假語言測試：node tools/tests/i18n/pseudo-locale.test.mjs [--only 畫面,...] [--list] [--jobs N] [--verbose]
// 在暫存複本把字串表每個值包上 ⟦⟧ 並套用到 data-i18n*，走訪畫面後找出記號外的中文／全形標點（＝沒走字串表）。
// 需 LR_PW_DIR（含 node_modules/playwright-core）與 Chrome／Edge（LR_CHROME 可指定）。合成資料、本機伺服器、外部網路攔截。
// 結束碼：0 沒有新發現；1 有新發現（C）、缺字串鍵、清單外的未呼叫鍵或自我檢查失敗；2 環境不足、有畫面走不到或 --only 名稱錯誤。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const T0 = Date.now();
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const webSrc = path.join(repo, 'web');
const argv = process.argv.slice(2);
const val = n => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const verbose = argv.includes('--verbose');
const only = val('--only') ? val('--only').split(',') : null;
const JOBS = Number(val('--jobs') || 3);

// ---------- 清單 ----------
// B：階段 2 已知缺口。比對「元素＋種類＋整段文字」。
const KNOWN_B = [
  ['<noscript>', 'body > noscript', '文字', 'LeaRadio 需要開啟 JavaScript 才能播放電台。This radio player needs JavaScript to play stations.'],
];
// C0：index.html 的預設文字，顯示前一定被 JS 以 t() 覆寫。只在「從未可見」時放行；一旦看得到就算 C。
// 前段在 app.js 載入時覆寫（只有「HTML 預設值」那一輪看得到），後段在開啟視窗時覆寫。
const HIDDEN_DEFAULTS = [
  ['載入時覆寫', '#btnSleep', 'aria-label', '定時停止'],
  ['載入時覆寫', '#btnTheme', 'aria-label', '切換深色或淺色'],
  ['載入時覆寫', '#btnLayout', 'aria-label', '切換分類版面'],
  ['載入時覆寫', '#nowName', '文字', '尚未選擇電台'],
  ['載入時覆寫', '#btnPlay', 'aria-label', '播放'],
  ['開窗時覆寫', '#btnCtSend', '文字', '送出'],
  ['開窗時覆寫', '#cgTitle', '文字', '新增分類'],
  ['開窗時覆寫', '#moveTitle', '文字', '移到…'],
  ['開窗時覆寫', '#btnCfYes', '文字', '好'],
  ['開窗時覆寫', '#listTextTitle', '文字', '貼上文字匯入'],
  ['開窗時覆寫', '#btnListTextCancel', '文字', '取消'],
  ['開窗時覆寫', '#impWarn', '文字', '目前的電台、分類、最愛與順序會被換掉；匯入後可復原。'],
  ['開窗時覆寫', '#btnImpCancel', '文字', '取消'],
];
// 目前介面走不到的鍵；清單外多出沒呼叫到的鍵就失敗。
const UNREACHED = [
  'aiImport.skip.noUrl', 'aiImport.skip.overLimit', 'aiImport.skip.source', 'aiImport.skip.note', 'aiImport.skip.dupBatch',
  'aiImport.skip.dupExisting', 'aiImport.skip.urlFormat', 'confirm.yes', 'aiImport.info.limit',
];
const NATIVE_LANGS = ['廣東話', '简体中文', '繁體中文', '日本語'];
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Bopomofo}\u3000-\u303F\uFE30-\uFE4F\uFF00-\uFFEF]/u;
const strip = s => { let p; do { p = s; s = s.replace(/⟦[^⟦⟧]*⟧/g, ''); } while (s !== p); return s; };
const HEAD = fs.readFileSync(path.join(webSrc, 'index.html'), 'utf8').split('</head>')[0];
const STATIC_HEAD = new Set([...HEAD.matchAll(/<title>([^<]*)<\/title>|<meta\b[^>]*\scontent="([^"]*)"/g)]
  .map(m => (m[1] === undefined ? 'content|' + m[2] : '文字|' + m[1]).replace(/\s+/g, ' ').trim()));
function allowed(f) {
  if (f.kind === 'value' && /^#addGroup > option/.test(f.sel) && f.text === '自訂') return '未分類內部碼（#addGroup 的 option value，不顯示）';
  if (f.sel === '（剪貼簿）' && /\d\d:\d\d:\d\d 啟動 UA=/.test(f.text)) return '診斷記錄（複製記錄到剪貼簿）';
  if (f.zone === 'head' && STATIC_HEAD.has(f.kind + '|' + f.text)) return '<head>（靜態的 title／meta）';
  if (f.zone === 'diag') return '診斷記錄（#diag、#log）';
  if (f.zone === 'en') return 'lang="en" 段落';
  if (f.sel.startsWith('#aiLang') && NATIVE_LANGS.includes(f.text)) return '語言自稱（#aiLang 選項）';
  if (/^#(dlgLang|langList)\b/.test(f.sel) && f.text === '中文') return '語言自稱（語言清單 #dlgLang 選項，v194）';
  if ((f.sel.startsWith('#listText') || f.sel === '（剪貼簿）') && !CJK.test(strip(f.text).replace(/"group": "自訂"/g, ''))) return '匯出 JSON 的未分類內部碼 "group": "自訂"';
  return null;
}
const same = (e, f) => e[1] === f.sel && e[2] === f.kind && e[3] === f.text;
function classify(found) {
  const out = { A: [], B: [], C0: [], C: [] };
  for (const f of found) {
    const why = allowed(f);
    if (why) { out.A.push({ ...f, why }); continue; }
    const b = KNOWN_B.find(e => same(e, f));
    if (b) { out.B.push({ ...f, why: b[0] }); continue; }
    if (!f.visible && HIDDEN_DEFAULTS.some(e => same(e, f))) { out.C0.push(f); continue; }
    out.C.push(f);
  }
  return out;
}

// ---------- 頁面端 ----------
const PSEUDO = `
;(function () {
  var I = window.LRI18N, S = I.STR['zh-Hant'], wrap = function (s) { return '⟦' + s + '⟧'; };
  Object.keys(S).forEach(function (k) {
    S[k] = /\\.html$/.test(k) ? S[k].split(/(<[^>]*>)/).map(function (p) { return p.charAt(0) === '<' || !p.trim() ? p : wrap(p); }).join('') : wrap(S[k]);
  });
  Object.keys(S).forEach(function (k) { S[k] = S[k].replace(/\\{\\w+\\}/g, '⟧$&⟦'); });
  var used = window.__used = new Set(), real = I.t;
  document.querySelectorAll('[data-i18n]').forEach(function (e) { e.textContent = S[e.getAttribute('data-i18n')]; });
  document.querySelectorAll('[data-i18n-html]').forEach(function (e) { e.innerHTML = S[e.getAttribute('data-i18n-html')]; });
  document.querySelectorAll('[data-i18n-attr]').forEach(function (e) {
    e.getAttribute('data-i18n-attr').split(';').forEach(function (p) { var i = p.indexOf(':'); if (i > 0) e.setAttribute(p.slice(0, i).trim(), S[p.slice(i + 1).trim()]); });
  });
  I.t = function (k, v) { used.add(k); return real(k, v); };
})();
`;

function pageSetup({ seed, o, cjk }) {
  if (!sessionStorage.getItem('__seeded')) { sessionStorage.setItem('__seeded', '1'); localStorage.clear(); for (const k in seed) localStorage.setItem(k, seed[k]); }
  const CJK = new RegExp(cjk, 'u');
  const strip = s => { let p; do { p = s; s = s.replace(/⟦[^⟦⟧]*⟧/g, ''); } while (s !== p); return s; };
  const found = new Map();
  const norm = s => s.replace(/\s+/g, ' ').trim();
  const STATE_CLASSES = ['on', 'cur', 'active', 'open', 'lift', 'bad', 'ok'];
  const classes = e => (e.getAttribute('class') || '').split(/\s+/).filter(c => c && !STATE_CLASSES.includes(c)).join(' ');
  const keyOf = el => {
    const parts = [];
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      if (e.id) { parts.unshift('#' + e.id); break; }
      const tag = e.tagName.toLowerCase();
      if (tag === 'body' || tag === 'html' || tag === 'head') { parts.unshift(tag); break; }
      const cls = classes(e);
      let k = 1;
      for (let s = e.previousElementSibling; s; s = s.previousElementSibling) if (s.tagName === e.tagName && classes(s) === cls) k++;
      parts.unshift(tag + (cls ? '.' + cls.split(/\s+/).join('.') : '') + (k > 1 ? `:nth(${k})` : ''));
    }
    return parts.join(' > ');
  };
  const visible = el => {
    const e = el.closest('select') || el;
    return e.isConnected && !e.closest('head, noscript') && e.getClientRects().length > 0 && e.checkVisibility({ visibilityProperty: true, checkVisibilityCSS: true });
  };
  const add = (sel, kind, text, vis, zone) => {
    const k = JSON.stringify([sel, kind, text]), f = found.get(k);
    if (f) f.visible = f.visible || vis; else found.set(k, { sel, kind, text, visible: vis, zone });
  };
  const check = (el, kind, raw) => {
    if (raw == null) return;
    const text = norm(el.tagName === 'NOSCRIPT' ? raw.replace(/<[^>]*>/g, '') : raw);
    if (!CJK.test(strip(text))) return;
    const zone = el.closest('head') ? 'head' : el.closest('#diag, #log') ? 'diag' : el.closest('body [lang="en"]') ? 'en' : '';
    add(keyOf(el), kind, text, visible(el), zone);
  };
  const ATTRS = ['aria-label', 'aria-description', 'aria-valuetext', 'placeholder', 'title', 'alt', 'value', 'label', 'download'];
  const element = e => {
    if (e.tagName === 'SCRIPT' || e.tagName === 'STYLE') return;
    for (const a of ATTRS) if (e.hasAttribute(a)) check(e, a, e.getAttribute(a));
    if (e.tagName === 'META') check(e, 'content', e.getAttribute('content'));
    if ((e.tagName === 'INPUT' || e.tagName === 'TEXTAREA') && e.value !== e.getAttribute('value')) check(e, 'value', e.value);
  };
  const textNode = n => { const p = n.parentElement; if (p && p.tagName !== 'SCRIPT' && p.tagName !== 'STYLE') check(p, '文字', n.nodeValue); };
  const walk = root => {
    if (root.nodeType === 3) return textNode(root);
    if (root.nodeType !== 1) return;
    element(root);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) n.nodeType === 3 ? textNode(n) : element(n);
  };
  window.__lr = {
    scan() { walk(document.documentElement); },
    watch() {   // 抓一閃即逝的訊息；載入完成後才開始，避免把套用記號前的原始 HTML 算進來
      new MutationObserver(ms => {
        for (const m of ms) {
          if (m.type === 'childList') m.addedNodes.forEach(walk);
          else if (m.type === 'characterData') textNode(m.target);
          else element(m.target);
        }
      }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    },
    take() { return [...found.values()]; },
    external(where, text) { if (typeof text === 'string' && CJK.test(strip(text))) add(where, '非 DOM', norm(text), true, ''); },
  };
  const ext = (w, s) => window.__lr.external(w, s);
  window.__clipFail = false;
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async s => { if (window.__clipFail) throw new Error('denied'); ext('（剪貼簿）', s); } } });
  Object.defineProperty(navigator, 'canShare', { configurable: true, writable: true, value: () => !!o.share });
  Object.defineProperty(navigator, 'share', { configurable: true, writable: true, value: async d => { ext('（分享標題）', d.title); ext('（分享文字）', d.text); for (const f of d.files || []) ext('（分享檔名）', f.name); } });
  const MM = window.MediaMetadata;
  if (MM) window.MediaMetadata = function (m) { ext('（鎖定畫面 title）', m.title); ext('（鎖定畫面 artist）', m.artist); ext('（鎖定畫面 album）', m.album); return new MM(m); };
  window.__playError = '';
  HTMLMediaElement.prototype.play = () => (window.__playError ? Promise.reject(new DOMException('x', window.__playError)) : new Promise(() => {}));
  HTMLMediaElement.prototype.pause = () => {};
  HTMLMediaElement.prototype.load = () => {};
  HTMLMediaElement.prototype.canPlayType = () => '';
  if (o.standalone) { const mm = window.matchMedia.bind(window); window.matchMedia = q => (q.includes('display-mode: standalone') ? { matches: true, addEventListener() {} } : mm(q)); }
  if (o.failSet) { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === o.failSet) throw new DOMException('full', 'QuotaExceededError'); return set.call(this, k, v); }; }
  addEventListener('beforeinstallprompt', e => e.stopImmediatePropagation(), true);
  document.addEventListener('DOMContentLoaded', () => {
    const s = document.createElement('style');
    s.textContent = '*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition-duration:0s!important;transition-delay:0s!important}';
    document.head.appendChild(s);
  });
}

async function settle() {
  await document.fonts.ready;
  for (const a of document.getAnimations()) { try { a.finish(); } catch { a.cancel(); } }
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
}

// ---------- 合成資料（名稱一律英數） ----------
const GROUPS = [{ id: 'g_news', name: 'News', icon: 'news' }, { id: 'g_music', name: 'Music', icon: 'note' }];
const st = (id, group, name, file) => ({ id, group, name, url: 'https://radio.example.org/' + file });
const STATIONS = [
  { ...st('s1', 'g_news', 'Alpha News', 'news.mp3'), desc: 'hourly' }, st('s2', 'g_news', 'Beta Talk', 'talk.aac'),
  st('s3', 'g_music', 'Gamma Jazz', 'jazz/index.m3u8'), st('s4', 'g_music', 'Delta Classic', 'classic.mp3'), st('s5', '自訂', 'Epsilon Misc', 'misc.mp3'),
];
const listJson = o => JSON.stringify({ app: 'LeaRadio', type: 'station-list', version: 1, ...o });
const IMPORT_JSON = listJson({ customGroups: [{ id: 'g_imp', name: 'Imported', icon: 'globe' }], customStations: [{ id: 'j1', group: 'g_imp', name: 'Import One', url: 'https://import.example.org/a.mp3' }, { id: 'j2', group: '', name: 'Alpha News', url: 'https://radio.example.org/news.mp3' }] });
const AI_TEXT = ['Here is what I found', 'AI One | https://ai1.example.org/live.mp3', 'AI Two | https://ai2.example.org/hls/index.m3u8',
  'https://noname.example.org/s', 'Insecure | http://insecure.example.org/s', 'Lan | https://192.168.1.20/s'].join('\n');
const EMPTY = { stations: [], groups: [] };
const MANY = { groups: Array.from({ length: 8 }, (_, i) => ({ id: 'g' + i, name: 'Cat' + i, icon: 'note' })), stations: Array.from({ length: 8 }, (_, i) => st('m' + i, 'g' + i, 'Many ' + i, `m${i}.mp3`)) };
const UA_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

function seedFor(o) {
  const now = JSON.stringify(Date.now());
  const s = {
    'lr.migratedB': '1', 'lr.firstUse': now, 'lr.lastActiveAt': now,
    'lr.stations': JSON.stringify(o.stations || STATIONS), 'lr.customGroups': JSON.stringify(o.groups || GROUPS),
    'lr.favs': JSON.stringify(o.stations ? [] : ['s3']), 'lr.tourDone': now, 'lr.aiTipDone': now, 'lr.settingsTipDone': now,
  };
  for (const k in o.set || {}) s['lr.' + k] = JSON.stringify(o.set[k]);
  for (const k in o.raw || {}) s['lr.' + k] = o.raw[k];
  for (const k of o.unset || []) delete s['lr.' + k];
  return s;
}

// ---------- 走訪 ----------
const STATES = [];
const S = (id, name, opts, run) => { if (!run) { run = opts; opts = {}; } STATES.push({ id, name, opts, run }); };

const openSettings = async h => { await h.click('#btnSettings'); await h.wait('#dlgSettings[open]'); };
const via = (btn, dlg) => async h => { await openSettings(h); await h.click(btn); await h.wait(dlg + '[open]'); };
const backup = async (h, btn) => { await openSettings(h); await h.click('#btnBackup'); if (btn) await h.click(btn); };
const paste = async (h, text) => { await backup(h, '#btnImportText'); await h.set('#listText', text); await h.click('#btnListTextGo'); };
const openAi = via('#btnAiImport', '#dlgAI');
const aiPreview = async (h, text) => { await openAi(h); await h.set('#aiPaste', text); await h.click('#btnAiPreview'); await h.wait('#dlgImport[open]'); };
const replaceMode = h => h.click('input[name=impMode][value=replace]');
const closeAll = h => h.js(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
const tourAt = n => async h => {
  const ready = () => h.p.waitForFunction(() => window.LRTour && LRTour.state().active && LRTour.state().phase === 'done');
  await ready();
  for (let i = 0; i < n; i++) { await h.js(() => LRTour.advance()); await ready(); }
};
const replay = async h => { await h.p.waitForTimeout(900); await h.js(() => LRTour.start({ force: true, replay: true })); await h.scan(); await h.js(() => LRTour.advance()); await h.scan(); await h.js(() => LRTour.advance()); };
const NEWTOUR = { ...EMPTY, unset: ['tourDone', 'aiTipDone'] };

STATES.push({ id: 'static', name: 'HTML 預設值（不執行 app.js／tour.js）', opts: { static: true } });
S('home', '首頁', async h => { await h.wait('#tabList li'); });
S('import-counts', '匯入摘要（最愛、隱藏、說明）', async h => {
  await paste(h, listJson({ customStations: [{ id: 'k1', name: 'K', url: 'https://k.example.org/a', desc: 'd' }], favorites: ['k1'], hidden: ['k1'] })); await h.wait('#dlgImport[open]');
  await h.click('#btnImpGo'); await h.wait('#toast:not([hidden])');
});
S('sleep', '定時停止選單', async h => { await h.click('#btnSleep'); await h.click('#sleepCustomBtn'); await h.set('#sleepCustom', '0'); await h.click('#sleepCustomOk'); });
S('sleep-armed', '定時停止（已設定、時間到）', async h => {
  await h.click('#btnSleep'); await h.click('#sleepPop [data-min="30"]'); await h.click('#btnSleep');
  await h.js(() => { sleepEnd = Date.now() - 1; sleepFire(); });
});
S('empty', '空白狀態', { ...EMPTY }, async h => { await h.wait('#emptyState:not([hidden])'); await h.js(() => userPlay()); });
S('empty-entries', '空白狀態的四個入口', { ...EMPTY }, async h => {
  for (const b of ['#btnEmptyAi', '#btnEmptyAdd', '#btnEmptyPaste']) { await h.click(b); await closeAll(h); }
});
S('tabs-h', '橫排分類（展開／收合）、主題切換', MANY, async h => {
  await h.click('#btnLayout'); await h.click('#tabMore'); await h.click('#tabMore'); await h.click('#btnTheme'); await h.click('#btnTheme'); await h.click('#btnLayout');
});
S('fav-empty', '最愛空白、最近空白、星號', { set: { favs: [] } }, async h => {
  await h.click('#tabs [data-key="recent"]'); await h.click('#tabs [data-key="fav"]'); await h.click('#tabs [data-key="g_news"]'); await h.click('#tabList .star');
});
S('fav-hidden', '電台全部隱藏', { set: { hidden: ['s1', 's2', 's3', 's4', 's5'], favs: [] } }, async h => { await h.scan(); });
S('uncat', '未分類電台（清單、鎖定畫面資訊）', async h => { await h.click('#tabs [data-key="自訂"]'); await h.click('#tabList .info, #tabList .row'); });
S('play', '播放狀態列', async h => {
  await h.click('#tabs [data-key="g_news"]'); await h.click('#tabList .row');
  const fire = e => h.js(n => document.getElementById('audio').dispatchEvent(new Event(n)), e);
  await fire('playing'); await h.scan(); await fire('waiting'); await h.scan();
  await h.js(() => { Object.defineProperty(audio, 'readyState', { configurable: true, get: () => 3 }); });
  await fire('pause'); await h.scan();
  await h.js(() => dispatchEvent(new Event('offline'))); await h.scan();
  await h.js(() => { scheduleRetry('x'); }); await h.scan();
  await h.click('#btnNext'); await h.click('#btnPrev'); await h.click('#btnPlay');
  await h.click('#btnPlay'); await h.js(() => { store.set('lastActiveAt', 0); scheduleRetry('x'); });
});
S('play-denied', '播放被瀏覽器拒絕', async h => { await h.js(() => { window.__playError = 'NotAllowedError'; }); await h.click('#btnPlay'); await h.p.waitForTimeout(100); });
S('play-engine', '載入播放引擎', { set: { engine: 'hlsjs' } }, async h => { await h.js(() => { window.Hls = undefined; hlsFailed = false; hlsLoading = new Promise(() => {}); }); await h.click('#tabs [data-key="g_music"]'); await h.click('#tabList li[data-id="s3"] .row'); });
S('swipe', '滑動移動／移除與復原提示', async h => {
  await h.click('#tabs [data-key="g_news"]'); await h.click('#tabList .swipe-act.move'); await h.wait('#dlgMove[open]');
  await h.click('#moveList button:not([disabled])'); await h.click('#btnToastUndo');
  await h.click('#tabList .swipe-act.del'); await h.click('#btnToastClose');
});
S('settings', '設定（配色、版權版本）', async h => { await openSettings(h); for (const p of ['b', 'c', 'd', 'a']) await h.click(`#palettes [data-p="${p}"]`); });
S('settings-reset', '重設（順序）', async h => {
  await openSettings(h); await h.click('#btnReset'); await h.click('#btnResetTabs'); await h.click('#btnResetOrder'); await h.p.waitForTimeout(1700);
});
S('reset-all', '清空確認、完成、復原', async h => {
  await openSettings(h); await h.click('#btnReset'); await h.click('#btnResetAll'); await h.wait('#dlgConfirm[open]'); await h.click('#btnCfYes');
  await h.wait('#toast:not([hidden])'); await h.click('#btnToastUndo');
});
S('reset-fail', '清空失敗', { failSet: 'lr.importBackup' }, async h => {
  await openSettings(h); await h.click('#btnReset'); await h.click('#btnResetAll'); await h.click('#btnCfYes'); await h.wait('#toast:not([hidden])');
});
S('settings-backup', '清單備份選單', async h => { await backup(h); });
S('export-download', '匯出（下載）', async h => { await backup(h, '#btnExport'); await h.wait('#toast:not([hidden])'); });
S('export-share', '匯出（分享、有略過）', { share: true, stations: [...STATIONS, { id: 'h1', group: 'g_news', name: 'Old Http', url: 'http://old.example.org/a' }] }, async h => { await backup(h, '#btnExport'); await h.wait('#toast:not([hidden])'); });
S('copy-list', '複製清單', async h => { await backup(h, '#btnCopyList'); await h.wait('#toast:not([hidden])'); });
S('copy-fail', '複製失敗（顯示文字）', async h => { await h.js(() => { window.__clipFail = true; }); await backup(h, '#btnCopyList'); await h.wait('#dlgListText[open]'); });
S('settings-diag', '即時診斷（進階）', { set: { advanced: true } }, async h => { await openSettings(h); await h.click('#segs [data-pane="diag"]'); });
S('settings-log', '事件記錄（進階）', { set: { advanced: true } }, async h => { await openSettings(h); await h.click('#segs [data-pane="log"]'); await h.click('#btnCopyLog'); await h.click('#btnClearLog'); });
S('add', '新增電台與各種錯誤', async h => {
  await h.click('#btnAdd'); await h.wait('#dlgAdd[open]');
  await h.js(() => { document.getElementById('formAdd').noValidate = true; });
  const submit = async (name, url) => { await h.set('#addName', name); await h.set('#addUrl', url); await h.click('#formAdd [type=submit]'); };
  await submit('', 'https://a.example.org/s');
  for (const u of ['https://a.example.org/' + 'x'.repeat(2100), 'abc', 'http://a.example.org/s', 'ftp://a.example.org/s', 'https://a.example.org/l.pls', STATIONS[0].url]) await submit('Zeta', u);
});
S('add-autoshow', '新增到被關閉的分類', { set: { hiddenGroups: ['g_news'] } }, async h => {
  await h.click('#btnAdd'); await h.set('#addName', 'Zeta'); await h.set('#addUrl', 'https://z.example.org/s'); await h.set('#addGroup', 'g_news');
  await h.click('#formAdd [type=submit]'); await h.wait('#toast:not([hidden])');
});
S('manage', '電台管理、移除與復原', async h => { await via('#btnManage', '#dlgManage')(h); await h.click('#manageList .switch'); await h.click('#manageList .mdel'); await h.click('#btnUndo'); });
S('manage-edit', '編輯電台與已更新提示', async h => {
  await via('#btnManage', '#dlgManage')(h); await h.click('#manageList .medit'); await h.wait('#dlgAdd[open]');
  await h.set('#addName', 'Zeta'); await h.click('#formAdd [type=submit]'); await h.click('#btnUndo');
});
S('manage-empty', '電台管理（空）', { ...EMPTY }, via('#btnManage', '#dlgManage'));
S('groups', '分類清單', via('#btnGroupPick', '#dlgGroupPick'));
S('groups-empty', '分類清單（空）', { ...EMPTY }, via('#btnGroupPick', '#dlgGroupPick'));
S('group-edit', '分類編輯與刪除確認', async h => { await via('#btnGroupPick', '#dlgGroupPick')(h); await h.click('#groupPickList .textbtn'); await h.wait('#dlgCG[open]'); await h.click('#btnCgDelete'); await h.wait('#dlgConfirm[open]'); });
S('group-new', '分類新增', async h => { await via('#btnGroupPick', '#dlgGroupPick')(h); await h.click('#btnCgAdd'); await h.wait('#dlgCG[open]'); });
S('list-text', '貼上文字匯入', async h => { await backup(h, '#btnImportText'); await h.wait('#dlgListText[open]'); });
S('import-preview', '匯入預覽、完成、復原上次匯入', async h => {
  await paste(h, IMPORT_JSON); await h.wait('#dlgImport[open]'); await h.click('#btnImpGo'); await h.wait('#toast:not([hidden])'); await h.click('#btnToastClose');
  await backup(h, '#btnImportUndo'); await h.wait('#toast:not([hidden])');
});
S('import-errors', '匯入錯誤訊息', async h => {
  for (const t of ['x', '[]', '{"a":1}', listJson({ version: 0 }), listJson({ version: 9 }), '﻿ ']) { await h.js(v => startImport(v), t); await h.scan(); await closeAll(h); }
  await h.p.setInputFiles('#fileImport', { name: 'big.json', mimeType: 'application/json', buffer: Buffer.alloc(4 * 1024 * 1024 + 1, 32) });
  await h.wait('#dlgImport[open]'); await h.scan(); await closeAll(h);
  await h.js(() => { File.prototype.text = () => Promise.reject(new Error('x')); });
  await h.p.setInputFiles('#fileImport', { name: 'a.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
  await h.wait('#dlgImport[open]');
});
S('import-skips', '匯入略過原因、取代警告與確認', async h => {
  const s = (id, name, url) => ({ id, name, url });
  const sts = [null, s('!', 'BadId', 'https://i.example.org/1'), s('a', 'A', 'https://i.example.org/a'), s('a', 'DupId', 'https://i.example.org/b'), s('n', '', 'https://i.example.org/c'),
    s('h', 'Http', 'http://i.example.org/d'), s('d', 'DupUrl', 'https://i.example.org/a'), s('e', 'Exists', STATIONS[0].url),
    ...Array.from({ length: 7 }, (_, i) => s('p' + i, 'Pl' + i, `https://i.example.org/${i}.m3u`))];
  const grp = [null, { id: '!', name: 'X' }, { id: 'g1', name: 'One' }, { id: 'g1', name: 'Two' }, { id: 'g2', name: '' }];
  await paste(h, listJson({ customStations: sts, customGroups: grp, favorites: ['nope'] })); await h.wait('#dlgImport[open]');
  await h.click('#impSkipSum'); await replaceMode(h); await h.click('#btnImpGo'); await h.wait('#dlgConfirm[open]');
  await h.scan(); await h.click('#btnCfYes'); await h.wait('#toast:not([hidden])');   // 取代完成提示
});
S('import-none', '沒有可新增、匯入完成', async h => {
  await paste(h, listJson({ customStations: [{ id: 'e', name: 'Exists', url: STATIONS[0].url }] })); await h.wait('#dlgImport[open]');
  await h.click('#btnImpGo'); await h.wait('#toast:not([hidden])');
});
S('import-writefail', '匯入寫入失敗', { failSet: 'lr.importBackup' }, async h => { await paste(h, IMPORT_JSON); await h.click('#btnImpGo'); await h.wait('#impErr2:not([hidden])'); });
S('preview-play', '預覽試聽各狀態、取消勾選、顯示更多', async h => {
  const s = (i, url) => ({ id: 'v' + i, name: 'Prev' + i, url: url || `https://p.example.org/${i}` });
  await paste(h, listJson({ customStations: [s(0), s(1, 'https://192.168.1.1/x'), s(2, 'https://p.example.org/l.m3u8'), ...Array.from({ length: 55 }, (_, i) => s(i + 3))] }));
  await h.wait('#dlgImport[open]'); await h.click('#impMore');
  const btn = '#impList li:nth-child(1) .pvbtn', fire = e => h.js(n => document.getElementById('pvAudio').dispatchEvent(new Event(n)), e);
  await h.js(() => { const el = document.getElementById('pvAudio'); let src = null; const get = el.getAttribute.bind(el); Object.defineProperty(el, 'src', { configurable: true, get: () => src || '', set: v => { src = v; } }); el.getAttribute = n => (n === 'src' ? src : get(n)); });
  await h.click(btn); await fire('playing'); await h.scan(); await fire('error'); await h.scan();
  for (const e of ['NotAllowedError', 'NotSupportedError']) { await h.js(v => { window.__playError = v; }, e); await h.click(btn); await h.p.waitForTimeout(50); await h.scan(); }
  await h.js(() => { window.__playError = ''; const real = window.setTimeout; window.setTimeout = (f, ms, ...a) => real(f, ms === 10000 ? 20 : ms, ...a); });
  await h.click(btn); await h.p.waitForTimeout(100);
  await h.click('#impList li:nth-child(4) .pvcb');
});
S('ai', 'AI 搜尋', openAi);
S('ai-query', 'AI 搜尋（提示詞、複製成功／失敗、未貼回覆）', async h => {
  await openAi(h); await h.click('#btnAiPreview'); await h.set('#aiQuery', 'jazz radio'); await h.set('#aiLang', 'Japanese');
  await h.click('#btnAiCopy'); await h.p.waitForTimeout(50); await h.scan(); await h.js(() => { window.__clipFail = true; }); await h.click('#btnAiCopy'); await h.p.waitForTimeout(50);
});
S('ai-preview', '匯入預覽（AI）', async h => { await aiPreview(h, AI_TEXT); });
S('ai-preview-newcat', '匯入預覽（AI，新增分類）', async h => { await aiPreview(h, AI_TEXT); await h.set('#impCat', '@new'); await h.wait('#impCatNew:not([hidden])'); });
S('ai-skips', 'AI 略過原因、取代摘要與移除清單', { stations: Array.from({ length: 10 }, (_, i) => st('x' + i, '自訂', 'Old' + i, `x${i}`)) }, async h => {
  await aiPreview(h, ['A | https://a.example.org/1', 'Dup | https://a.example.org/1', 'Have | https://radio.example.org/x0', 'H | http://a.example.org/h', 'P | https://a.example.org/p.pls',
    'L | https://a.example.org/' + 'y'.repeat(2100), 'C | https://u:p@a.example.org/c', 'F | https://[bad', 'Lan | https://10.0.0.1/', 'Source: example', 'some note', 'https://noname.example.org/q'].join('\n'));
  await replaceMode(h); await h.click('#btnImpGo'); await h.wait('#dlgConfirm[open]');
});
S('ai-limits', 'AI 超過上限、輸入太長、超過 100 筆不合規', async h => {
  await aiPreview(h, Array.from({ length: 32 }, (_, i) => `N${i} | https://l.example.org/${i}`).join('\n')); await closeAll(h);
  await aiPreview(h, ['Good | https://l.example.org/ok', ...Array.from({ length: 101 }, (_, i) => `B${i} | http://l.example.org/${i}`), ...Array(5000).fill('')].join('\n'));
});
S('tour-1', '首次導覽 1／3', NEWTOUR, tourAt(0));
S('tour-2', '首次導覽 2／3', NEWTOUR, tourAt(1));
S('tour-3', '首次導覽 3／3', NEWTOUR, tourAt(2));
S('tour-replay', '重新導覽 3 頁（純文字卡片）', replay);
S('tour-landscape', '重新導覽（橫向）', { viewport: { width: 844, height: 390 } }, replay);
S('tour-returning', '導覽（已有電台，1 頁）', { unset: ['tourDone'] }, tourAt(0));
S('settings-tour', '設定導覽 7 頁', { unset: ['settingsTipDone'] }, async h => {
  await openSettings(h);
  for (let i = 1; i <= 7; i++) { await h.wait(`#dlgSettings .lrt-sh[data-page="${i}"][data-phase="done"]`); await h.scan(); if (i < 7) await h.click('#dlgSettings .lrt-sh .lrt-ok'); }
});
S('contact', '留言表單：欄位錯誤', async h => {
  await via('#btnContact', '#dlgContact')(h); await h.click('#btnCtSend'); await h.set('#ctName', 'T'); await h.click('#btnCtSend');
  await h.set('#ctEmail', 't@example.org'); await h.click('#btnCtSend');
});
S('contact-verifying', '留言表單：驗證中', { noToken: true }, async h => {
  await via('#btnContact', '#dlgContact')(h); await h.set('#ctName', 'T'); await h.set('#ctEmail', 't@example.org'); await h.set('#ctMsg', 'hello there'); await h.click('#btnCtSend');
});
S('contact-send', '留言表單：送出中、伺服器錯誤、完成', async h => {
  await via('#btnContact', '#dlgContact')(h); await h.set('#ctName', 'T'); await h.set('#ctEmail', 't@example.org'); await h.set('#ctMsg', 'hello there');
  const send = async reply => {
    h.api.next = reply;
    await h.p.waitForTimeout(80); await h.click('#btnCtSend');
    await h.p.waitForFunction(() => !document.getElementById('btnCtSend').disabled || !document.getElementById('ctDone').hidden);
    await h.scan();
  };
  for (const r of [[429, { scope: 'ip' }], [429, {}], [422, {}], [400, { error: 'captcha' }], [503, {}], [500, {}], null, [200, { ok: true, id: 7 }]]) await send(r);
});
S('about', '版權說明', via('#btnAbout', '#dlgAbout'));
S('install-other', '加入主畫面（非 iOS）', via('#btnInstall', '#dlgInstall'));
S('install-ios', '加入主畫面（iOS Safari）', { ua: UA_IOS }, via('#btnInstall', '#dlgInstall'));
S('install-ios-other', '加入主畫面（iOS 其他瀏覽器）', { ua: UA_IOS + ' CriOS/120' }, via('#btnInstall', '#dlgInstall'));
S('install-inapp', '加入主畫面（內建瀏覽器、複製網址）', { ua: UA_IOS + ' Line/13.0' }, async h => {
  await via('#btnInstall', '#dlgInstall')(h); await h.click('#btnCopyUrl'); await h.p.waitForTimeout(1700);
  await h.scan(); await h.js(() => { window.__clipFail = true; }); await h.click('#btnCopyUrl'); await h.p.waitForTimeout(50);   // 複製失敗：訊息與網址
});
S('installed', '已安裝（解除安裝提示）', { standalone: true }, openSettings);
S('intro', '關於 LeaRadio', async h => { await via('#btnIntro', '#dlgIntro')(h); await h.js(() => document.querySelectorAll('#dlgIntro details').forEach(d => { d.open = true; })); });
S('migrate-corrupt', '資料損毀提示', { unset: ['migratedB'], raw: { stations: '{bad' } }, async h => { await h.wait('#toast:not([hidden])'); });
S('migrate-failed', '資料升級失敗提示', { unset: ['migratedB'], failSet: 'lr.migrationBackup' }, async h => { await h.wait('#toast:not([hidden])'); });

if (argv.includes('--list')) { for (const s of STATES) console.log(s.id.padEnd(20) + s.name); process.exit(0); }
const unknown = (only || []).filter(id => !STATES.some(s => s.id === id));
if (unknown.length) { console.error(`--only 不認得的畫面：${unknown.join('、')}（用 --list 查看）`); process.exit(2); }
const states = only ? STATES.filter(s => only.includes(s.id)) : STATES;

// ---------- 執行 ----------
const MIME = { '.html': 'text/html;charset=utf-8', '.js': 'text/javascript;charset=utf-8', '.css': 'text/css;charset=utf-8', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const tmps = [], servers = [];
let browser = null;

function makeCopy(mutate) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lr-pseudo-'));
  tmps.push(dir);
  const web = path.join(dir, 'web');
  fs.cpSync(webSrc, web, { recursive: true });
  fs.appendFileSync(path.join(web, 'i18n.js'), PSEUDO);
  if (mutate) mutate((file, from, to) => {
    const p = path.join(web, file), src = fs.readFileSync(p, 'utf8');
    if (!src.includes(from)) throw new Error(`自我檢查找不到要改的位置：${file} ${from}`);
    fs.writeFileSync(p, src.replace(from, to));
  });
  return web;
}

async function serve(root) {
  const server = http.createServer((req, res) => {
    const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const p = path.join(root, u.endsWith('/') ? u + 'index.html' : u);
    if (!p.startsWith(root + path.sep) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(fs.readFileSync(p));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  servers.push(server);
  return `http://127.0.0.1:${server.address().port}`;
}

async function crawl(origin, list) {
  const found = new Map(), used = new Set(), missing = new Set(), failed = [];
  const merge = (items, state) => {
    for (const f of items) {
      const k = JSON.stringify([f.sel, f.kind, f.text]);
      if (!found.has(k)) found.set(k, { ...f, states: new Set(), visibleIn: new Set() });
      const g = found.get(k); g.states.add(state); if (f.visible) { g.visible = true; g.visibleIn.add(state); }
    }
  };
  const one = async state => {
    const o = state.opts, t1 = Date.now();
    const ctx = await browser.newContext({ viewport: o.viewport || { width: 390, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce', locale: 'zh-TW', timezoneId: 'Asia/Taipei', acceptDownloads: true, ...(o.ua ? { userAgent: o.ua } : {}) });
    let page = null;
    const api = { next: null };
    try {
      await ctx.route(u => !u.href.startsWith(origin + '/') && u.protocol.startsWith('http'), r => r.abort());
      await ctx.route('https://challenges.cloudflare.com/**', r => r.fulfill({ contentType: 'text/javascript', body: o.noToken ? 'window.turnstile={render:()=>1,reset(){}};' : 'let cb;window.turnstile={render:(s,o)=>{cb=o.callback;setTimeout(()=>cb("t"));return 1},reset:()=>setTimeout(()=>cb("t"))};' }));
      await ctx.route(origin + '/api/feedback', async r => {
        await new Promise(res => setTimeout(res, 100));
        return api.next ? r.fulfill({ status: api.next[0], contentType: 'application/json', body: JSON.stringify(api.next[1]) }) : r.abort();
      });
      await ctx.addInitScript(pageSetup, { seed: seedFor(o), o, cjk: CJK.source });
      if (o.static) await ctx.route(/\/(app|tour)\.js$/, r => r.abort());
      page = await ctx.newPage();
      page.setDefaultTimeout(10000);
      const errs = [];
      page.on('pageerror', e => errs.push(String(e.message || e)));
      page.on('download', d => merge(CJK.test(strip(d.suggestedFilename())) ? [{ sel: '（下載檔名）', kind: '非 DOM', text: d.suggestedFilename(), visible: true, zone: '' }] : [], state.id));
      page.on('dialog', d => { if (CJK.test(strip(d.message()))) merge([{ sel: '（原生對話框）', kind: '非 DOM', text: d.message(), visible: true, zone: '' }], state.id); d.dismiss(); });
      await page.goto(origin + '/', { waitUntil: 'load' });
      await page.evaluate(settle);
      await page.evaluate(() => { __lr.scan(); __lr.watch(); });
      const scan = async () => { await page.evaluate(settle); await page.evaluate(() => __lr.scan()); };
      const h = {
        p: page, api, scan,
        js: (fn, arg) => page.evaluate(fn, arg),
        wait: sel => page.waitForSelector(sel, { state: 'attached' }),
        click: async sel => { await page.waitForSelector(sel, { state: 'attached' }); await page.evaluate(s => document.querySelector(s).click(), sel); await scan(); },
        set: async (sel, v) => { await page.evaluate(([s, x]) => { const e = document.querySelector(s); e.value = x; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, [sel, v]); await scan(); },
      };
      if (state.run) await state.run(h);
      await scan();
      if (errs.length) failed.push(`${state.id}（${state.name}）頁面錯誤：${errs.join(' | ')}`);
    } catch (e) { failed.push(`${state.id}（${state.name}）：${String(e.message || e).split('\n')[0]}`); }
    finally {
      if (page) try {
        const r = await page.evaluate(() => ({ found: __lr.take(), used: [...(window.__used || [])], missing: window.LRI18N.missing }));
        merge(o.static ? r.found.map(f => ({ ...f, visible: false })) : r.found, state.id); r.used.forEach(k => used.add(k)); r.missing.forEach(k => missing.add(k));
      } catch (e) { failed.push(`${state.id}：取不到結果 ${String(e.message).split('\n')[0]}`); }
      await ctx.close().catch(() => {});
      if (verbose) console.log(`  ${state.id} ${((Date.now() - t1) / 1000).toFixed(1)}s`);
    }
  };
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(JOBS, list.length) }, async () => { while (next < list.length) await one(list[next++]); }));
  return { found: [...found.values()], used, missing, failed };
}

async function selfCheck() {
  const web = makeCopy(sub => {
    sub('index.html', '</main>', '<p>自檢甲HTML</p></main>');
    sub('app.js', ": t('player.noStation');", ": '自檢乙JS';");
    sub('index.html', '<ul id="tabList" class="list">', '<ul id="tabList" class="list" title="自檢丙屬性">');
    sub('app.js', "$('btnSleep').onclick = () => toggleSleepPop(sleepPop.hidden);", "$('btnSleep').onclick = () => { const p = document.createElement('p'); document.body.append(p); p.textContent = '自檢丁瞬間'; p.remove(); toggleSleepPop(sleepPop.hidden); };");
    sub('app.js', "$('cgTitle').textContent = t(c ? 'group.cg.editTitle' : 'group.cg.addTitle');", '');
    sub('app.js', "t('about.version', { ver: APP_VERSION })", "t('about.version', { ver: '自檢戊變數' })");
  });
  const r = await crawl(await serve(web), STATES.filter(s => ['home', 'sleep', 'group-new'].includes(s.id)));
  const C = classify(r.found).C;
  const cases = [['HTML 文字', '自檢甲HTML'], ['JS 字面值', '自檢乙JS'], ['屬性', '自檢丙屬性'], ['一閃即逝的訊息', '自檢丁瞬間'], ['預設值沒被覆寫就顯示', '新增分類'], ['變數裡的中文', '自檢戊變數']];
  return cases.map(([name, text]) => ({ name, ok: C.some(f => strip(f.text) === text && (text !== '新增分類' || f.visible)) })).concat(r.failed.map(m => ({ name: m, ok: false })));
}

let exitCode = 2;
try {
  const pwDir = process.env.LR_PW_DIR;
  if (!pwDir) throw new Error('請設定 LR_PW_DIR（含 node_modules/playwright-core 的目錄）');
  const { chromium } = createRequire(path.join(path.resolve(pwDir), 'x.js'))('playwright-core');
  const chrome = process.env.LR_CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find(p => fs.existsSync(p));
  browser = await chromium.launch({ headless: true, ...(chrome ? { executablePath: chrome } : {}) });

  const r = await crawl(await serve(makeCopy()), states);
  const c = classify(r.found);
  const css = fs.readFileSync(path.join(webSrc, 'styles.css'), 'utf8').match(/content\s*:\s*(["'])(?:(?!\1).)*\1/g) || [];
  for (const s of css.filter(x => CJK.test(x))) c.C.push({ sel: 'styles.css', kind: 'CSS content', text: s, visible: true, states: new Set(['-']) });

  const line = f => `  [${f.visible ? '可見' : '隱藏'}] ${f.sel}（${f.kind}）「${f.text.length > 120 ? f.text.slice(0, 120) + '…' : f.text}」 畫面：${[...(f.visible && f.visibleIn.size ? f.visibleIn : f.states)].slice(0, 4).join(',')}${(f.visible && f.visibleIn.size ? f.visibleIn : f.states).size > 4 ? '…' : ''}`;
  console.log(`A 允許清單（${c.A.length}）`);
  const byWhy = new Map();
  for (const f of c.A) byWhy.set(f.why, [...(byWhy.get(f.why) || []), f]);
  for (const [why, l] of byWhy) console.log(`  ${why}：${l.length} 筆` + (verbose ? '\n' + l.map(line).join('\n') : `，例「${l[0].text.slice(0, 30)}」`));
  console.log(`B 已知階段 2 缺口（${c.B.length}）`);
  for (const f of c.B) console.log(line(f));
  console.log(`C0 顯示前會被覆寫的 HTML 預設值（${c.C0.length}）`);
  for (const f of c.C0) console.log(line(f));
  console.log(`C 新發現（${c.C.length}）`);
  for (const f of c.C) console.log(line(f));
  let extra = [];
  if (!only) {
    const gone = [...KNOWN_B.filter(e => !c.B.some(f => same(e, f))), ...HIDDEN_DEFAULTS.filter(e => !c.C0.some(f => same(e, f)) && !c.C.some(f => same(e, f)))];
    for (const e of gone) console.log(`提示：清單項目已不存在，請更新 KNOWN_B／HIDDEN_DEFAULTS：${e[1]}「${e[3]}」`);
    const I18N = createRequire(import.meta.url)(path.join(webSrc, 'i18n.js'));
    const html = fs.readFileSync(path.join(webSrc, 'index.html'), 'utf8');
    const stat = new Set([...html.matchAll(/data-i18n(?:-html)?="([^"]+)"/g)].map(m => m[1]));
    for (const m of html.matchAll(/data-i18n-attr="([^"]+)"/g)) m[1].split(';').forEach(p => stat.add(p.split(':')[1]));
    const keys = Object.keys(I18N.STR['zh-Hant']);
    const unreached = keys.filter(k => !stat.has(k) && !r.used.has(k));
    console.log(`字串鍵覆蓋：${keys.length - unreached.length}/${keys.length}；JS 沒呼叫到：${unreached.join('、') || '無'}`);
    extra = unreached.filter(k => !UNREACHED.includes(k));
    if (extra.length) console.log('清單外的未呼叫鍵（補走訪畫面，確定走不到才加進 UNREACHED）：' + extra.join('、'));
    for (const k of UNREACHED.filter(k => !unreached.includes(k))) console.log(`提示：已走得到或已不存在，請更新 UNREACHED：${k}`);
  }
  if (r.missing.size) console.log('缺少的字串鍵：' + [...r.missing].join('、'));

  const self = await selfCheck();
  console.log('自我檢查：' + self.map(x => `${x.name} ${x.ok ? '抓到' : '沒抓到'}`).join('；'));
  for (const m of r.failed) console.log('畫面走不到：' + m);
  exitCode = r.failed.length ? 2 : c.C.length || r.missing.size || extra.length || self.some(x => !x.ok) ? 1 : 0;
  console.log(`pseudo-locale ${exitCode ? '失敗' : '通過'}：${states.length} 個畫面，B ${c.B.length}、C0 ${c.C0.length}、C ${c.C.length}（${((Date.now() - T0) / 1000).toFixed(1)} 秒）`);
} catch (e) {
  console.error('環境不足或執行失敗：' + String(e && e.message || e));
} finally {
  // 有些機器的 browser.close() 不會返回：限時等待，剩下的由 process.exit 觸發 Playwright 的強制關閉
  if (browser) await Promise.race([browser.close().catch(() => {}), new Promise(r => setTimeout(r, 5000))]);
  for (const s of servers) { s.closeAllConnections?.(); await new Promise(r => s.close(r)); }
  for (const d of tmps) fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
process.exit(exitCode);
