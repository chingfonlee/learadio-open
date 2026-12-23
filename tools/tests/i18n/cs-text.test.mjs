// 捷克語畫面文字測試（cs；範本 en-text.test.mjs）：node tools/tests/i18n/cs-text.test.mjs [--only 畫面,...] [--list] [--jobs N] [--no-mutants] [--web <目錄>]
// 以 ?lang=cs 走訪主要畫面：data-i18n*／JS 代入的訊息等於 STR.cs 的值、畫面（含隱藏元素、一閃即逝的訊息、剪貼簿、分享、下載檔名）沒有殘留中文。
// 另在 web 的暫存複本做突變（捷克語鍵改中文、拿掉 data-i18n、JS 寫死中文），每個都要 FAIL。真正的 web/ 只讀不改。
// 需 LR_PW_DIR（含 node_modules/playwright-core）與 Chrome／Edge（LR_CHROME 可指定）。合成資料、本機伺服器、外部網路攔截。
// 結束碼：0 全部 PASS；1 有 FAIL；2 環境不足或 --only 名稱錯誤。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const T0 = Date.now();
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const argv = process.argv.slice(2);
const val = n => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const webSrc = path.resolve(val('--web') || path.join(repo, 'web'));
const only = val('--only') ? val('--only').split(',') : null;
const JOBS = Number(val('--jobs') || 3);
const MUTANTS = !argv.includes('--no-mutants');

const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Bopomofo}\u3000-\u303F\uFE30-\uFE4F\uFF00-\uFFEF]/u;
const ANY = '\u0001';

// 刻意保留中文的例外（理由見 EXCEPTIONS 的說明）
const HIDDEN_DEFAULTS = [
  ['#btnCtSend', '文字', '送出'], ['#cgTitle', '文字', '新增分類'], ['#moveTitle', '文字', '移到…'], ['#btnCfYes', '文字', '好'],
  ['#listTextTitle', '文字', '貼上文字匯入'], ['#btnListTextCancel', '文字', '取消'], ['#btnImpCancel', '文字', '取消'],
  ['#impWarn', '文字', '目前的電台、分類、最愛與順序會被換掉；匯入後可復原。'],
];
const EXCEPTIONS = {
  noscript: '<noscript>：JS 開啟時不顯示；刻意中英並列（計畫：無法跑 JS，保留中文＋英文一句）',
  diag: '#diag、#log：log() 診斷記錄維持中文（計畫「維持不動」）',
  zh: 'body 內 lang="zh"／"zh-Hant" 區塊（目前只有語言清單視窗 #dlgLang 的「中文」：語言自稱，英文模式也照原文）',
  native: '#aiLang 選項的語言自稱（ai-import-data.js）',
  uncat: '未分類內部碼「自訂」：匯出 JSON 的 "group": "自訂"（資料格式，不顯示）；<option value> 不掃描',
  hidden: 'index.html 的預設中文，顯示前一定由 JS 以 t() 覆寫（同 pseudo-locale 的 HIDDEN_DEFAULTS）；只在從未可見時放行',
  head: '<head> 的 title／meta：階段 3 才翻（計畫第 1 節），不掃描',
};
function exceptionOf(f, natives) {
  if (f.zone === 'noscript') return 'noscript';
  if (f.zone === 'diag') return 'diag';
  if (f.zone === 'zh') return 'zh';
  if (f.sel.startsWith('#aiLang') && natives.includes(f.text)) return 'native';
  if ((f.sel.startsWith('#listText') || f.sel === '（剪貼簿）') && !CJK.test(f.text.replace(/"group": "自訂"/g, ''))) return 'uncat';
  if (!f.visible && HIDDEN_DEFAULTS.some(e => e[0] === f.sel && e[1] === f.kind && e[2] === f.text)) return 'hidden';
  return null;
}

// ---------- 頁面端 ----------
function pageSetup({ seed, o, cjk, any }) {
  if (!sessionStorage.getItem('__seeded')) { sessionStorage.setItem('__seeded', '1'); localStorage.clear(); for (const k in seed) localStorage.setItem(k, seed[k]); }
  const CJK = new RegExp(cjk, 'u');
  const found = new Map();
  const norm = s => String(s).replace(/\s+/g, ' ').trim();
  const keyOf = el => {
    const parts = [];
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      if (e.id) { parts.unshift('#' + e.id); break; }
      const tag = e.tagName.toLowerCase();
      if (tag === 'body' || tag === 'html') { parts.unshift(tag); break; }
      const cls = (e.getAttribute('class') || '').trim().split(/\s+/).filter(Boolean)[0];
      parts.unshift(tag + (cls ? '.' + cls : ''));
    }
    return parts.join(' > ');
  };
  const visible = el => {
    const e = el.closest('select') || el;
    return e.isConnected && !e.closest('noscript') && e.getClientRects().length > 0 && e.checkVisibility({ visibilityProperty: true, checkVisibilityCSS: true });
  };
  const add = (sel, kind, text, vis, zone) => {
    const k = JSON.stringify([sel, kind, text]), f = found.get(k);
    if (f) f.visible = f.visible || vis; else found.set(k, { sel, kind, text, visible: vis, zone });
  };
  const check = (el, kind, raw) => {
    if (raw == null) return;
    const text = norm(el.tagName === 'NOSCRIPT' ? raw.replace(/<[^>]*>/g, '') : raw);
    if (!CJK.test(text)) return;
    const zone = el.closest('noscript') || el.tagName === 'NOSCRIPT' ? 'noscript' : el.closest('#diag, #log') ? 'diag' : el.closest('body [lang^="zh"]') ? 'zh' : '';
    add(keyOf(el), kind, text, visible(el), zone);
  };
  const ATTRS = ['aria-label', 'aria-description', 'aria-valuetext', 'placeholder', 'title', 'alt', 'label', 'download', 'value'];
  const element = e => {
    if (e.tagName === 'SCRIPT' || e.tagName === 'STYLE' || e.closest('head')) return;
    for (const a of ATTRS) if (e.hasAttribute(a) && !(a === 'value' && e.tagName === 'OPTION')) check(e, a, e.getAttribute(a));
    if ((e.tagName === 'INPUT' || e.tagName === 'TEXTAREA') && e.value !== e.getAttribute('value')) check(e, 'value', e.value);
  };
  const textNode = n => { const p = n.parentElement; if (p && p.tagName !== 'SCRIPT' && p.tagName !== 'STYLE' && !p.closest('head')) check(p, '文字', n.nodeValue); };
  const walk = root => {
    if (root.nodeType === 3) return textNode(root);
    if (root.nodeType !== 1) return;
    element(root);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) n.nodeType === 3 ? textNode(n) : element(n);
  };
  const E = (k, v) => {
    const x = window.LRI18N && LRI18N.STR.cs && LRI18N.STR.cs[k];
    let s = typeof x === 'string' ? x : x && typeof x === 'object' ? (x[new Intl.PluralRules('cs').select(Number(v && v.n))] ?? x.other) : undefined;
    if (typeof s !== 'string') return null;
    return v ? s.replace(/\{(\w+)\}/g, (m, n) => (n in v ? String(v[n]) : m)) : s;
  };
  const htmlText = v => { const tp = document.createElement('template'); tp.innerHTML = v; tp.content.querySelectorAll('script,style,template').forEach(x => x.remove()); return tp.content.textContent; };
  const i18nBad = new Set();
  let i18nN = 0;
  window.__lr = {
    scan() { if (document.body) walk(document.body); },
    i18nCheck() {
      const S = (window.LRI18N && LRI18N.STR.cs) || {};
      let n = 0;
      const bad = (el, what, got) => i18nBad.add(`${keyOf(el)} ${what}「${norm(got).slice(0, 60)}」`);
      const zh = k => typeof S[k] === 'string' && CJK.test(S[k]);
      document.querySelectorAll('[data-i18n]').forEach(el => { n++; const k = el.getAttribute('data-i18n'); if (typeof S[k] !== 'string' || zh(k) || norm(el.textContent) !== norm(S[k])) bad(el, k, el.textContent); });
      document.querySelectorAll('[data-i18n-html]').forEach(el => { n++; const k = el.getAttribute('data-i18n-html'); if (typeof S[k] !== 'string' || zh(k) || norm(el.textContent) !== norm(htmlText(S[k]))) bad(el, k, el.textContent); });
      document.querySelectorAll('[data-i18n-attr]').forEach(el => el.getAttribute('data-i18n-attr').split(';').forEach(p => {
        const i = p.indexOf(':'), a = p.slice(0, i).trim().toLowerCase(), k = p.slice(i + 1).trim(); n++;
        if (typeof S[k] !== 'string' || zh(k) || el.getAttribute(a) !== S[k]) bad(el, a + ':' + k, el.getAttribute(a));
      }));
      i18nN = n;
    },
    watch() {
      new MutationObserver(ms => {
        for (const m of ms) {
          if (m.type === 'childList') m.addedNodes.forEach(walk);
          else if (m.type === 'characterData') textNode(m.target);
          else element(m.target);
        }
      }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    },
    expect(sel, attr, parts, sep, mode) {
      const el = document.querySelector(sel);
      const exp = parts.map(([k, v]) => E(k, v));
      if (exp.some(x => x == null)) return { ok: false, detail: `STR.cs 沒有 ${parts.map(p => p[0]).join('／')}` };
      if (!el) return { ok: false, detail: `找不到 ${sel}` };
      const got = norm(attr ? el.getAttribute(attr) || '' : el.textContent);
      const want = norm(exp.join(sep));
      const rx = new RegExp('^' + want.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').split(any).join('[\\s\\S]+?') + (mode === 'prefix' ? '' : '$'));
      return { ok: rx.test(got) && !CJK.test(want), detail: `期望「${want.split(any).join('…')}」實際「${got.slice(0, 160)}」` };
    },
    take() { return { found: [...found.values()], i18nBad: [...i18nBad], i18nN, natives: (window.LRAI && LRAI.LANGUAGES || []).map(l => l.native) }; },
    external(where, text) { if (typeof text === 'string' && CJK.test(text)) add(where, '非 DOM', norm(text), true, ''); },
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
const UA_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

function seedFor(o) {
  const now = JSON.stringify(Date.now());
  const s = {
    'lr.lang': '"cs"', 'lr.migratedB': '1', 'lr.firstUse': now, 'lr.lastActiveAt': now,
    'lr.stations': JSON.stringify(o.stations || STATIONS), 'lr.customGroups': JSON.stringify(o.groups || GROUPS),
    'lr.favs': JSON.stringify(o.stations ? [] : ['s3']), 'lr.tourDone': now, 'lr.aiTipDone': now, 'lr.settingsTipDone': now,
  };
  for (const k in o.set || {}) s['lr.' + k] = JSON.stringify(o.set[k]);
  for (const k of o.unset || []) delete s['lr.' + k];
  return s;
}

// ---------- 畫面 ----------
const STATES = [];
const S = (id, name, opts, run) => { if (!run) { run = opts; opts = {}; } STATES.push({ id, name, opts, run }); };
const openSettings = async h => { await h.click('#btnSettings'); await h.wait('#dlgSettings[open]'); };
const via = (btn, dlg) => async h => { await openSettings(h); await h.click(btn); await h.wait(dlg + '[open]'); };
const backup = async (h, btn) => { await openSettings(h); await h.click('#btnBackup'); if (btn) await h.click(btn); };
const paste = async (h, text) => { await backup(h, '#btnImportText'); await h.set('#listText', text); await h.click('#btnListTextGo'); };
const openAi = via('#btnAiImport', '#dlgAI');
const aiPreview = async (h, text) => { await openAi(h); await h.set('#aiPaste', text); await h.click('#btnAiPreview'); await h.wait('#dlgImport[open]'); };
const tourAt = n => async h => {
  const ready = () => h.p.waitForFunction(() => window.LRTour && LRTour.state().active && LRTour.state().phase === 'done');
  await ready();
  for (let i = 0; i < n; i++) { await h.js(() => LRTour.advance()); await ready(); }
};
const NEWTOUR = { ...EMPTY, unset: ['tourDone', 'aiTipDone'] };
const fire = (h, id, e) => h.js(([i, n]) => document.getElementById(i).dispatchEvent(new Event(n)), [id, e]);

S('home', '首頁（有電台）', async h => {
  await h.wait('#tabList li');
  await h.expect('#nowName', ['player.noStation']);
  await h.expect('#nowStatus', ['status.tapToPlay']);
  await h.expect('#btnPlay', ['player.play'], { attr: 'aria-label' });
});
S('empty', '首頁（空白）', { ...EMPTY }, async h => {
  await h.wait('#emptyState:not([hidden])');
  await h.js(() => userPlay());
  await h.expect('#nowStatus', ['status.addFirst']);
});
S('play', '播放列與狀態', async h => {
  await h.click('#tabs [data-key="g_news"]'); await h.click('#tabList .row');
  await fire(h, 'audio', 'playing'); await h.scan(); await h.expect('#nowStatus', ['status.playing']);
  await fire(h, 'audio', 'waiting'); await h.scan(); await h.expect('#nowStatus', ['status.buffering']);
  await h.js(() => dispatchEvent(new Event('offline'))); await h.scan(); await h.expect('#nowStatus', ['status.offline']);
  await h.js(() => { retryPending = false; scheduleRetry('x'); }); await h.scan(); await h.expect('#nowStatus', [['status.retryIn', { sec: ANY }]]);
  await h.js(() => { retryPending = false; store.set('lastActiveAt', 0); scheduleRetry('x'); }); await h.scan(); await h.expect('#nowStatus', ['status.idleTimeout']);
  await h.click('#btnNext'); await h.click('#btnPrev');
});
S('sleep', '定時停止', async h => {
  await h.click('#btnSleep'); await h.click('#sleepPop [data-min="30"]'); await h.click('#btnSleep');
  await h.expect('#btnSleep', [['sleep.armedAria', { min: ANY }]], { attr: 'aria-label' });
  await h.js(() => { sleepEnd = Date.now() - 1; sleepFire(); });
});
S('swipe', '移動電台、移除與 showUndo', async h => {
  await h.click('#tabs [data-key="g_news"]'); await h.click('#tabList .swipe-act.move'); await h.wait('#dlgMove[open]');
  await h.expect('#moveTitle', [['station.moveTitle', { name: 'Alpha News' }]]);
  await h.click('#moveList button:not([disabled])'); await h.wait('#toast:not([hidden])');
  await h.expect('#toastText', [['station.moved', { name: 'Alpha News', group: ANY }]]);
  await h.click('#btnToastUndo');
});
S('settings', '設定視窗', async h => {
  await openSettings(h);
  await h.expect('#aboutVer', [['about.version', { ver: ANY }]]);
  for (const p of ['b', 'c', 'd', 'a']) await h.click(`#palettes [data-p="${p}"]`);
});
S('settings-reset', '設定：重設（順序）', async h => { await openSettings(h); await h.click('#btnReset'); await h.click('#btnResetTabs'); await h.click('#btnResetOrder'); await h.p.waitForTimeout(1700); });
S('reset-all', '清空確認框與完成提示', async h => {
  await openSettings(h); await h.click('#btnReset'); await h.click('#btnResetAll'); await h.wait('#dlgConfirm[open]');
  await h.expect('#cfTitle', ['settings.reset.all.confirmTitle']);
  await h.expect('#cfText', [['settings.reset.all.confirmBody1', { n: 5, m: 2 }], 'settings.reset.all.confirmBody2'], { sep: ' ' });
  await h.expect('#btnCfYes', ['settings.reset.all.confirmBtn']);
  await h.click('#btnCfYes'); await h.wait('#toast:not([hidden])');
  await h.expect('#toastText', ['settings.reset.all.doneTitle', ['settings.reset.all.doneBody', { n: 5, m: 2 }]]);
  await h.click('#btnToastUndo');
});
S('settings-backup', '設定：清單備份與匯出', async h => {
  await backup(h, '#btnExport'); await h.wait('#toast:not([hidden])');
  await h.expect('#toastText', ['backup.exportDone'], { mode: 'prefix' });
});
S('copy-list', '複製清單', async h => { await backup(h, '#btnCopyList'); await h.wait('#toast:not([hidden])'); await h.expect('#toastText', ['backup.copyDone'], { mode: 'prefix' }); });
S('export-share', '匯出（分享）', { share: true }, async h => { await backup(h, '#btnExport'); await h.wait('#toast:not([hidden])'); });
S('list-text', '貼上文字匯入視窗', async h => { await backup(h, '#btnImportText'); await h.wait('#dlgListText[open]'); });
S('import-preview', '匯入預覽、完成提示', async h => {
  await paste(h, IMPORT_JSON); await h.wait('#dlgImport[open]');
  await h.click('#btnImpGo'); await h.wait('#toast:not([hidden])');
  await h.expect('#toastText', ['import.doneOk'], { mode: 'prefix' });
});
S('import-replace', '匯入預覽（取代、確認框）', async h => {
  await paste(h, IMPORT_JSON); await h.wait('#dlgImport[open]');
  await h.click('input[name=impMode][value=replace]'); await h.click('#btnImpGo'); await h.wait('#dlgConfirm[open]');
  await h.expect('#cfTitle', ['import.replace.confirmTitle']);
});
S('ai', 'AI 匯入', async h => { await openAi(h); await h.set('#aiQuery', 'jazz radio'); await h.click('#btnAiCopy'); await h.p.waitForTimeout(50); });
S('ai-preview', 'AI 匯入預覽', async h => { await aiPreview(h, AI_TEXT); await h.click('#impSkipSum'); await h.set('#impCat', '@new'); });
S('manage', '電台管理、移除與復原', async h => {
  await via('#btnManage', '#dlgManage')(h); await h.click('#manageList .switch'); await h.click('#manageList .mdel');
  await h.expect('#undoText', [['station.removed', { name: ANY }]]);
  await h.click('#btnUndo');
});
S('manage-edit', '編輯電台與已更新提示', async h => {
  await via('#btnManage', '#dlgManage')(h); await h.click('#manageList .medit'); await h.wait('#dlgAdd[open]');
  await h.expect('#dlgAddTitle', ['edit.title']);
  await h.set('#addName', 'Zeta'); await h.click('#formAdd [type=submit]');
  await h.expect('#undoText', [['station.updated', { name: 'Zeta' }]]);
  await h.click('#btnUndo');
});
S('groups', '分類清單與刪除確認', async h => {
  await via('#btnGroupPick', '#dlgGroupPick')(h); await h.click('#groupPickList .textbtn'); await h.wait('#dlgCG[open]');
  await h.click('#btnCgDelete'); await h.wait('#dlgConfirm[open]');
  await h.expect('#cfTitle', [['group.deleteTitle', { name: 'News' }]]);
});
S('add', '新增電台與錯誤', async h => {
  await h.click('#btnAdd'); await h.wait('#dlgAdd[open]');
  await h.js(() => { document.getElementById('formAdd').noValidate = true; });
  for (const u of ['abc', 'http://a.example.org/s', 'https://a.example.org/l.pls']) { await h.set('#addName', 'Zeta'); await h.set('#addUrl', u); await h.click('#formAdd [type=submit]'); }
});
S('contact', '意見回饋（欄位錯誤）', async h => {
  await via('#btnContact', '#dlgContact')(h); await h.click('#btnCtSend');
  await h.expect('#ctErr', ['feedback.err.name']);
  await h.set('#ctName', 'T'); await h.click('#btnCtSend'); await h.expect('#ctErr', ['feedback.err.email']);
  await h.set('#ctEmail', 't@example.org'); await h.click('#btnCtSend'); await h.expect('#ctErr', ['feedback.err.short']);
});
S('contact-send', '意見回饋（伺服器回應、完成）', async h => {
  await via('#btnContact', '#dlgContact')(h); await h.set('#ctName', 'T'); await h.set('#ctEmail', 't@example.org'); await h.set('#ctMsg', 'hello there');
  const send = async (reply, key) => {
    h.api.next = reply;
    await h.p.waitForTimeout(80); await h.click('#btnCtSend');
    await h.p.waitForFunction(() => !document.getElementById('btnCtSend').disabled || !document.getElementById('ctDone').hidden);
    if (!key) return;
    await h.expect('#ctErr', [key]);
    await h.p.waitForFunction(() => window.__tsReset);
    await h.js(() => { const f = window.__tsReset; window.__tsReset = null; f(); });
    await h.p.waitForFunction(() => tsToken);
  };
  const ts = await h.js(() => window.__tsLang);
  h.item('Turnstile language 為 cs', ts === 'cs', String(ts));
  await send([429, { scope: 'ip' }], 'feedback.err.rateIp');
  await send([503, {}], 'feedback.err.captchaDown');
  await send(null, 'feedback.err.network');
  await send([200, { ok: true, id: 7 }]);
});
S('about', '版權說明', via('#btnAbout', '#dlgAbout'));
S('install-ios', '加入主畫面（iOS Safari）', { ua: UA_IOS }, via('#btnInstall', '#dlgInstall'));
S('intro', '關於 LeaRadio（FAQ 全展開）', async h => { await via('#btnIntro', '#dlgIntro')(h); await h.js(() => document.querySelectorAll('#dlgIntro details').forEach(d => { d.open = true; })); });
S('tour-1', '導覽 1／3', NEWTOUR, async h => {
  await tourAt(0)(h);
  await h.expect('.lrt-foot .lrt-ok', ['common.next']);
});
S('tour-2', '導覽 2／3', NEWTOUR, async h => {
  await tourAt(1)(h);
  await h.expect('.lrt-guide h3', ['aiImport.search']);
  await h.expect('.lrt-guide .tip', ['tour.ai.tip']);
});
S('tour-3', '導覽 3／3', NEWTOUR, async h => {
  await tourAt(2)(h);
  await h.expect('.lrt-guide h3', ['empty.add']);
  await h.expect('.lrt-guide .body', ['tour.add.body']);
});
const SET_PAGES = [['settings.lang.aria', 'settingsTour.lang.body'], ['settings.groups', 'settingsTour.groups.body'], ['settings.manage', 'settingsTour.manage.body'], ['settings.install', 'settingsTour.install.body'],
  ['aiImport.search', null], ['settings.reset', 'settingsTour.reset.body'], ['settings.backup', 'settingsTour.backup.body']];
S('settings-tour', '設定導覽 7 頁', { unset: ['settingsTipDone'] }, async h => {
  await openSettings(h);
  for (let i = 1; i <= 7; i++) {
    const p = `#dlgSettings .lrt-sh[data-page="${i}"]`;
    await h.wait(p + '[data-phase="done"]'); await h.scan();
    await h.expect(p + ' h3', [SET_PAGES[i - 1][0]]);
    if (SET_PAGES[i - 1][1]) await h.expect(p + ' .body', [SET_PAGES[i - 1][1]]);
    else await h.expect(p + ' .tip', ['tour.ai.tip']);
    await h.expect(p + ' .lrt-ok', [i < 7 ? 'common.next' : 'common.gotIt']);
    if (i < 7) await h.click(p + ' .lrt-ok');
  }
});

S('topbar', '右上四顆按鈕的 aria-label（index.html 靜態中文由 app.js 換掉）', async h => {
  await h.wait('#tabList li');
  await h.expect('#btnSleep', ['sleep.aria'], { attr: 'aria-label' });
  const one = async (sel, keys) => {
    const r = await h.js(([s, ks]) => { const S = LRI18N.STR.cs, got = document.querySelector(s).getAttribute('aria-label'); return { got, ok: ks.some(k => S[k] === got) }; }, [sel, keys]);
    h.item(`${sel}[aria-label] ＝ STR.cs ${keys.join(' 或 ')}`, r.ok, r.got);
  };
  await one('#btnTheme', ['theme.toLight', 'theme.toDark']);
  await one('#btnLayout', ['tab.layoutToH', 'tab.layoutToV']);
  await h.click('#btnLayout'); await h.click('#btnTheme');
  await one('#btnTheme', ['theme.toLight', 'theme.toDark']);
  await one('#btnLayout', ['tab.layoutToH', 'tab.layoutToV']);
});
S('plural', '複數規則（Intl.PluralRules(cs)：one／few／many／other）', async h => {
  const r = await h.js(() => {
    const S = LRI18N.STR.cs, pr = new Intl.PluralRules('cs'), bad = [], seen = new Set(); let keys = 0, checks = 0;
    for (const k of Object.keys(S)) {
      const v = S[k]; if (typeof v !== 'object') continue; keys++;
      for (const n of [0, 1, 1.5, 2, 3, 4, 5, 11, 21, 22, 100, 1000]) {
        const cat = pr.select(n); seen.add(cat);
        const want = String(v[cat] ?? v.other).replace(/\{(\w+)\}/g, (m, x) => (x === 'n' ? String(n) : 'X'));
        const vars = { n }; for (const m of String(v.other).matchAll(/\{(\w+)\}/g)) if (!(m[1] in vars)) vars[m[1]] = 'X';
        const got = LRI18N.t(k, vars); checks++;
        if (got !== want) bad.push(`${k} n=${n} 期望「${want}」實際「${got}」`);
      }
      for (const c of ['one', 'few', 'many', 'other']) if (typeof v[c] !== 'string') bad.push(`${k} 缺 ${c}`);
    }
    const cats = [1, 2, 4, 5, 0, 1.5, 21].map(n => pr.select(n)).join();
    return { keys, checks, bad, cats, seen: [...seen].sort().join() };
  });
  h.item(`所有單複數鍵（${r.keys} 個、${r.checks} 次代入）t() 等於 Intl.PluralRules('cs') 選到的分支且四支都有`, r.keys > 0 && !r.bad.length, r.bad.slice(0, 6).join('\n    '));
  h.item('Intl.PluralRules(cs)：1→one、2／4→few、5／0／21→many 或 other、1.5→many', r.cats === 'one,few,few,other,other,many,other' && r.seen === 'few,many,one,other', r.cats + ' ／ ' + r.seen);
});
S('lang-list', '語言清單（含 Čeština、目前語言打勾）', async h => {
  await via('#btnLang', '#dlgLang')(h);
  const rows = await h.js(() => [...document.querySelectorAll('#langList button')].map(b => `${b.textContent.trim()}|${b.getAttribute('data-lang')}|${b.getAttribute('aria-checked')}`).join());
  h.item('語言清單三列、cs 打勾', rows === '中文|zh-Hant|false,English|en|false,Čeština|cs|true', rows);
  await h.expect('#dlgLang h2', ['settings.lang.aria']);
});
S('privacy-link', '隱私連結（cs 導到 /privacy/#cs）', async h => {
  const hrefs = await h.js(() => [...document.querySelectorAll('a[href^="/privacy/"]')].map(a => a.getAttribute('href')));
  h.item('所有隱私連結都是 /privacy/#cs', hrefs.length >= 2 && hrefs.every(x => x === '/privacy/#cs'), hrefs.join());
});
if (argv.includes('--list')) { for (const s of STATES) console.log(s.id.padEnd(16) + s.name); process.exit(0); }
const unknown = (only || []).filter(id => !STATES.some(s => s.id === id));
if (unknown.length) { console.error(`--only 不認得的畫面：${unknown.join('、')}（用 --list 查看）`); process.exit(2); }
const states = only ? STATES.filter(s => only.includes(s.id)) : STATES;

// ---------- 執行 ----------
const MIME = { '.html': 'text/html;charset=utf-8', '.js': 'text/javascript;charset=utf-8', '.css': 'text/css;charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const tmps = [], servers = [];
let browser = null;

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
  const results = [];
  const one = async state => {
    const o = state.opts, items = [], errs = [], ext = [];
    const ctx = await browser.newContext({ viewport: o.viewport || { width: 390, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce', locale: 'cs-CZ', timezoneId: 'Asia/Taipei', acceptDownloads: true, ...(o.ua ? { userAgent: o.ua } : {}) });
    let page = null, r = null, crash = '';
    const api = { next: null };
    try {
      await ctx.route(u => !u.href.startsWith(origin + '/') && u.protocol.startsWith('http'), rt => rt.abort());
      await ctx.route('https://challenges.cloudflare.com/**', rt => rt.fulfill({ contentType: 'text/javascript', body: 'let cb;window.turnstile={render:(s,o)=>{window.__tsLang=o.language;cb=o.callback;setTimeout(()=>cb("t"));return 1},reset:()=>{window.__tsReset=()=>cb("t")}};' }));
      await ctx.route(origin + '/api/feedback', async rt => {
        await new Promise(res => setTimeout(res, 100));
        return api.next ? rt.fulfill({ status: api.next[0], contentType: 'application/json', body: JSON.stringify(api.next[1]) }) : rt.abort();
      });
      await ctx.addInitScript(pageSetup, { seed: seedFor(o), o, cjk: CJK.source, any: ANY });
      page = await ctx.newPage();
      page.setDefaultTimeout(10000);
      page.on('pageerror', e => errs.push(String(e.message || e)));
      page.on('download', d => { if (CJK.test(d.suggestedFilename())) ext.push({ sel: '（下載檔名）', kind: '非 DOM', text: d.suggestedFilename(), visible: true, zone: '' }); });
      page.on('dialog', d => { if (CJK.test(d.message())) ext.push({ sel: '（原生對話框）', kind: '非 DOM', text: d.message(), visible: true, zone: '' }); d.dismiss(); });
      await page.goto(origin + '/?lang=cs', { waitUntil: 'load', timeout: 30000 });
      await page.evaluate(settle);
      const lang = await page.evaluate(() => [window.LRI18N && LRI18N.lang(), document.documentElement.lang]);
      items.push({ name: `${state.id} 捷克語模式（LRI18N.lang 與 <html lang> 為 cs）`, ok: lang.join() === 'cs,cs', detail: lang.join() });
      await page.evaluate(() => { __lr.scan(); __lr.watch(); });
      const scan = async () => { await page.evaluate(settle); await page.evaluate(() => __lr.scan()); };
      const h = {
        p: page, api, scan,
        item: (name, ok, detail) => items.push({ name: `${state.id} ${name}`, ok, detail }),
        js: (fn, arg) => page.evaluate(fn, arg),
        wait: sel => page.waitForSelector(sel, { state: 'attached' }),
        click: async sel => { await page.waitForSelector(sel, { state: 'attached' }); await page.evaluate(s => document.querySelector(s).click(), sel); await scan(); },
        set: async (sel, v) => { await page.evaluate(([s, x]) => { const e = document.querySelector(s); e.value = x; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, [sel, v]); await scan(); },
        expect: async (sel, parts, { attr = null, sep = '', mode = 'eq' } = {}) => {
          await scan();
          const ps = parts.map(p => (typeof p === 'string' ? [p, null] : p));
          const res = await page.evaluate(a => __lr.expect(...a), [sel, attr, ps, sep, mode]);
          items.push({ name: `${state.id} ${sel}${attr ? '[' + attr + ']' : ''} ＝ STR.cs ${ps.map(p => p[0]).join(' + ')}`, ...res });
        },
      };
      await state.run(h);
      await scan();
      await page.evaluate(() => __lr.i18nCheck());
    } catch (e) { crash = String(e.message || e).split('\n')[0]; }
    finally {
      if (page) try { r = await page.evaluate(() => __lr.take()); } catch (e) { crash = crash || '取不到結果 ' + String(e.message).split('\n')[0]; }
      await ctx.close().catch(() => {});
    }
    items.push({ name: `${state.id} 畫面走得到`, ok: !crash, detail: crash });
    items.push({ name: `${state.id} 沒有頁面錯誤`, ok: !errs.length, detail: errs.join(' | ') });
    if (r) {
      items.push({ name: `${state.id} data-i18n* 全部等於 STR.cs（${r.i18nN} 處）`, ok: r.i18nN > 0 && !r.i18nBad.length, detail: r.i18nBad.slice(0, 8).join('\n    ') });
      const exc = [], cjk = [];
      for (const f of [...r.found, ...ext]) { const why = exceptionOf(f, r.natives); (why ? exc : cjk).push({ ...f, why }); }
      items.push({ name: `${state.id} 沒有殘留中文（例外 ${exc.length} 筆）`, ok: !cjk.length, detail: cjk.slice(0, 8).map(f => `[${f.visible ? '可見' : '隱藏'}] ${f.sel}（${f.kind}）「${f.text.slice(0, 80)}」`).join('\n    '), exc });
    }
    results.push({ state, items });
  };
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(JOBS, list.length) }, async () => { while (next < list.length) await one(list[next++]); }));
  return list.map(s => results.find(x => x.state === s));
}

function makeCopy(mutate) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lr-cs-text-'));
  tmps.push(dir);
  const web = path.join(dir, 'web');
  fs.cpSync(webSrc, web, { recursive: true });
  mutate((file, from, to) => {
    const p = path.join(web, file), src = fs.readFileSync(p, 'utf8');
    if (!src.includes(from)) throw new Error(`突變找不到要改的位置：${file} ${from}`);
    fs.writeFileSync(p, src.replace(from, to));
  });
  return web;
}

const MUTANT_CASES = [
  ['M1 捷克語鍵改成中文（settings.reset.all.confirmTitle）', ['reset-all'],
    sub => sub('i18n.js', '"settings.reset.all.confirmTitle": "Smazat stanice a kategorie?"', '"settings.reset.all.confirmTitle": "清空電台與分類？"'),
    f => /reset-all #cfTitle/.test(f) && /reset-all 沒有殘留中文/.test(f)],
  ['M2 拿掉 data-i18n（faq.add.q）', ['intro'],
    sub => sub('index.html', '<summary data-i18n="faq.add.q">', '<summary>'),
    f => /intro 沒有殘留中文/.test(f)],
  ['M3 JS 寫死中文（status.buffering）', ['play'],
    sub => sub('app.js', "t('status.buffering')", "'緩衝中…'"),
    f => /play #nowStatus .*status\.buffering/.test(f) && /play 沒有殘留中文/.test(f)],
];

let exitCode = 2;
try {
  const pwDir = process.env.LR_PW_DIR;
  if (!pwDir) throw new Error('請設定 LR_PW_DIR（含 node_modules/playwright-core 的目錄）');
  const { chromium } = createRequire(path.join(path.resolve(pwDir), 'x.js'))('playwright-core');
  const chrome = [process.env.LR_CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe'),
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => p && fs.existsSync(p));
  if (!chrome) throw new Error('找不到 Chrome／Edge，請用 LR_CHROME 指定');
  if (!fs.existsSync(path.join(webSrc, 'index.html'))) throw new Error('web 目錄沒有 index.html：' + webSrc);
  browser = await chromium.launch({ headless: true, executablePath: chrome });

  const res = await crawl(await serve(webSrc), states);
  let pass = 0, fail = 0;
  const excCount = new Map();
  for (const { state, items } of res) {
    console.log(`— ${state.id}（${state.name}）`);
    for (const it of items) {
      if (it.ok) pass++; else fail++;
      console.log(`  ${it.ok ? 'PASS' : 'FAIL'} ${it.name}${it.ok || !it.detail ? '' : '\n    ' + it.detail}`);
      for (const f of it.exc || []) excCount.set(f.why, (excCount.get(f.why) || 0) + 1);
    }
  }
  console.log('例外（刻意保留中文）：');
  for (const [k, why] of Object.entries(EXCEPTIONS)) console.log(`  ${k}：${why}${excCount.has(k) ? `（本次 ${excCount.get(k)} 筆）` : ''}`);

  if (MUTANTS && !only) {
    console.log('— 突變驗證（web 暫存複本，每項都要 FAIL）');
    for (const [name, ids, mutate, expectFail] of MUTANT_CASES) {
      const web = makeCopy(mutate);
      const r = await crawl(await serve(web), STATES.filter(s => ids.includes(s.id)));
      const failed = r.flatMap(x => x.items.filter(i => !i.ok).map(i => i.name)).join('\n');
      const ok = expectFail(failed);
      if (ok) pass++; else fail++;
      console.log(`  ${ok ? 'PASS' : 'FAIL'} ${name} → 測試 FAIL：${failed ? failed.split('\n').join('；') : '（沒有失敗）'}`);
    }
  }
  exitCode = fail ? 1 : 0;
  console.log(`cs-text ${exitCode ? '失敗' : '通過'}：${states.length} 個畫面，PASS ${pass}、FAIL ${fail}（${((Date.now() - T0) / 1000).toFixed(1)} 秒）`);
} catch (e) {
  console.error('環境不足或執行失敗：' + String(e && e.message || e));
} finally {
  if (browser) await Promise.race([browser.close().catch(() => {}), new Promise(r => setTimeout(r, 5000))]);
  for (const s of servers) { s.closeAllConnections?.(); await new Promise(r => s.close(r)); }
  for (const d of tmps) fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
process.exit(exitCode);
