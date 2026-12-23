#!/usr/bin/env node
/* 多國語言化檢查（docs/I18N-STAGE1-PLAN.md 第 8.2 節）。純 Node、無外部相依、只讀檔案。
   用法：node tools/i18n-check.mjs [--strict] [--baseline <git 參照>] [--root <專案目錄>]
   通過回傳 0；有錯回傳 1，每個錯誤一行「檔案:行 原因」。 */
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import vm from 'node:vm';
import { FILES, lexJS, inventory, isUI, lineAt, parseAttrs, VOID } from './i18n-lib.mjs';

const argv = process.argv.slice(2);
const argOf = (name, def) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : def; };
const ROOT = resolve(argOf('--root', join(dirname(fileURLToPath(import.meta.url)), '..')));
const BASELINE = argOf('--baseline', '7db7f16');
const STRICT = argv.includes('--strict');

const errs = [];
const bad = (file, line, msg) => errs.push(`${file}:${line} ${msg}`);
const readCur = f => { const p = join(ROOT, f); return existsSync(p) ? readFileSync(p, 'utf8') : null; };
const short = (s, n = 40) => { s = String(s).replace(/\n/g, '⏎'); return s.length > n ? s.slice(0, n) + '…' : s; };
const finish = () => {
  if (errs.length) { for (const e of errs) console.error(e); console.error(`i18n 檢查失敗：${errs.length} 項`); process.exit(1); }
};

/* ---------- 基準版本（一次讀出盤點用的檔案） ---------- */
function readBaseline(ref) {
  const git = (args, input) => spawnSync('git', ['-C', ROOT, ...args], { input, maxBuffer: 256 * 1024 * 1024 });
  if (git(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]).status !== 0) return null;
  const r = git(['cat-file', '--batch'], FILES.map(f => `${ref}:${f}\n`).join(''));
  const buf = r.stdout, files = {};
  let pos = 0;
  for (const f of FILES) {
    const nl = buf.indexOf(10, pos);
    const head = buf.subarray(pos, nl).toString('utf8');
    pos = nl + 1;
    const m = /^\S+ blob (\d+)$/.exec(head);
    if (!m) { files[f] = null; continue; }
    const size = Number(m[1]);
    files[f] = buf.subarray(pos, pos + size).toString('utf8');
    pos += size + 1;
  }
  return files;
}
const BASE = readBaseline(BASELINE);

/* ---------- 字串表 ---------- */
const I18N = 'web/i18n.js';
const i18nSrc = readCur(I18N);
if (i18nSrc == null) { bad(I18N, 0, '找不到字串表檔案'); finish(); }
let LR;
try {
  const box = { module: { exports: {} } };
  vm.runInNewContext(i18nSrc, box, { filename: I18N });
  LR = box.module.exports;
} catch (e) { bad(I18N, 0, `無法載入：${e.message}`); finish(); }
const own = (o, k) => o != null && Object.prototype.hasOwnProperty.call(o, k);
const isOpen = x => x.t === 'punct' && (x.v === '(' || x.v === '[' || x.v === '{');
const isClose = x => x.t === 'punct' && (x.v === ')' || x.v === ']' || x.v === '}');
const ZH = (LR.STR && LR.STR['zh-Hant']) || {};
const DYN_RAW = Array.isArray(LR.DYNAMIC) ? LR.DYNAMIC : [];
const dynLine = (m => m ? lineAt(i18nSrc, m.index) : 0)(/\bDYNAMIC\s*=/.exec(i18nSrc));
const dynOK = p => typeof p === 'string' && p.length > 1 && p.endsWith('.');
for (const p of DYN_RAW) if (!dynOK(p)) bad(I18N, dynLine, `DYNAMIC 的前綴 ${JSON.stringify(p)} 必須非空且以 . 結尾`);
const DYNAMIC = DYN_RAW.filter(dynOK);
const KEYS = Object.keys(ZH);
const keyLine = k => { const m = new RegExp(`(['"])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\1\\s*:`).exec(i18nSrc); return m ? lineAt(i18nSrc, m.index) : 0; };
const isDyn = k => DYNAMIC.some(p => k.startsWith(p));
const placeholders = s => new Set([...String(s).matchAll(/\{(\w+)\}/g)].map(m => m[1]));
const used = new Set();
for (const k of KEYS) if (typeof ZH[k] !== 'string') bad(I18N, keyLine(k), `鍵 ${k} 的值不是字串`);
{
  const toks = lexJS(i18nSrc), frames = [];
  toks.forEach((x, i) => {
    if (isOpen(x)) frames.push(x.v === '{' ? new Map() : null);
    else if (isClose(x)) frames.pop();
    else if ((x.t === 'str' || x.t === 'id') && frames.at(-1) && ['{', ','].includes(toks[i - 1]?.v) && toks[i + 1]?.v === ':') {
      const seen = frames.at(-1);
      if (seen.has(x.v)) bad(I18N, x.line, `物件的鍵 ${x.v} 重複（第 ${seen.get(x.v)} 行已有），後者會蓋掉前者`);
      else seen.set(x.v, x.line);
    }
  });
}

/* ---------- 相容性：web/*.js 不得用 Object.hasOwn（Safari 15.4 才有） ---------- */
const tokCache = {};
const toksOf = f => tokCache[f] ||= lexJS(readCur(f));
for (const f of readdirSync(join(ROOT, 'web')).filter(n => n.endsWith('.js')).sort().map(n => `web/${n}`)) {
  const toks = toksOf(f);
  toks.forEach((x, i) => {
    if (x.t === 'id' && x.v === 'hasOwn' && ['.', '?.'].includes(toks[i - 1]?.v) && toks[i - 2]?.v === 'Object') bad(f, x.line, 'Object.hasOwn 要 Safari 15.4 以上，請改用 Object.prototype.hasOwnProperty.call');
  });
}

/* ---------- 區域變數 t（遮蔽全域 t()）的作用域 ---------- */
const NOT_FN = new Set(['if', 'for', 'while', 'switch', 'with', 'catch', 'return', 'typeof', 'await', 'yield', 'new', 'delete', 'void', 'in', 'of', 'instanceof', 'do', 'else']);
function brackets(toks) {
  const match = [], parent = [], st = [];
  toks.forEach((x, i) => {
    parent[i] = st.length ? st[st.length - 1] : -1;
    if (isOpen(x)) st.push(i);
    else if (isClose(x) && st.length) { const o = st.pop(); match[o] = i; match[i] = o; }
  });
  return { match, parent };
}
function tShadows(toks, { match, parent }) {
  const END = toks.length, out = [];
  const blockOf = i => { let p = parent[i]; while (p >= 0 && toks[p].v !== '{') p = parent[p]; return p; };
  const region = o => (o < 0 ? [-1, END] : [o, match[o] ?? END]);
  const isFnBody = o => {
    const p = toks[o - 1];
    if (p?.v === '=>') return true;
    if (p?.v !== ')' || match[o - 1] == null) return false;
    const b = toks[match[o - 1] - 1];
    return !!b && (b.v === 'function' || (b.t === 'id' && !NOT_FN.has(b.v)));
  };
  const exprEnd = from => {
    let depth = 0, i = from;
    for (; i < END; i++) {
      const x = toks[i];
      if (isOpen(x)) depth++;
      else if (isClose(x)) { if (--depth < 0) break; }
      else if (depth === 0 && (x.v === ';' || x.v === ',')) break;
    }
    return i;
  };
  const after = (close, d) => {
    const n = toks[close + 1];
    if (n?.v === '{') return region(close + 1);
    if (n?.v === '=>' && toks[close + 2]?.v === '{') return region(close + 2);
    return [close, exprEnd(close + 1)];
  };
  const binds = (from, to) => {
    const hits = [];
    let depth = 0, pat = true;
    for (let i = from; i < to; i++) {
      const x = toks[i];
      if (isOpen(x)) { depth++; continue; }
      if (isClose(x)) { if (--depth < 0) break; continue; }
      if (depth === 0 && x.v === ',') { pat = true; continue; }
      if (depth === 0 && x.v === '=') { pat = false; continue; }
      if (depth === 0 && x.v === ';') break;
      if (pat && x.t === 'id' && x.v === 't' && ['(', ',', '{', '[', '...', ':', 'const', 'let', 'var'].includes(toks[i - 1]?.v) && toks[i + 1]?.v !== ':') hits.push(i);
    }
    return hits;
  };
  const add = (hits, r) => { for (const h of hits) out.push({ from: r[0], to: r[1], line: toks[h].line }); };
  toks.forEach((x, k) => {
    const prev = toks[k - 1];
    if (prev && (prev.v === '.' || prev.v === '?.')) return;
    if (x.t === 'id' && ['const', 'let', 'var'].includes(x.v)) {
      const p = parent[k];
      const hits = binds(k + 1, END);
      if (!hits.length) return;
      if (p >= 0 && toks[p].v === '(' && match[p] != null) return add(hits, after(match[p], k));
      let o = blockOf(k);
      if (x.v === 'var') while (o >= 0 && !isFnBody(o)) o = blockOf(o);
      return add(hits, region(o));
    }
    if (x.t === 'id' && x.v === 't' && toks[k + 1]?.v === '=>') {
      return add([k], toks[k + 2]?.v === '{' ? region(k + 2) : [k, exprEnd(k + 2)]);
    }
    if (x.v === '(' && x.t === 'punct' && match[k] != null) {
      const c = match[k], n = toks[c + 1];
      const fn = n?.v === '=>' || (n?.v === '{' && prev && (prev.v === 'function' || prev.v === 'catch' || (prev.t === 'id' && !NOT_FN.has(prev.v))));
      if (fn) add(binds(k + 1, c), after(c, k));
    }
  });
  return out;
}

/* ---------- 1／4：JS 的 t() 呼叫 ---------- */
const jsFiles = readdirSync(join(ROOT, 'web')).filter(n => n.endsWith('.js') && n !== 'i18n.js' && n !== 'sw.js').sort().map(n => `web/${n}`);
let tCalls = 0;
function splitArgs(toks, open) {
  const args = [[]];
  let d = 0, j = open + 1;
  for (; j < toks.length; j++) {
    const x = toks[j];
    if (x.t === 'tmpl' && x.after != null) { args[args.length - 1].push(x); j = x.after - 1; continue; }
    if (x.t === 'punct' && (x.v === '(' || x.v === '[' || x.v === '{')) d++;
    if (x.t === 'punct' && (x.v === ')' || x.v === ']' || x.v === '}')) { if (d === 0) break; d--; }
    if (d === 0 && x.t === 'punct' && x.v === ',') { args.push([]); continue; }
    args[args.length - 1].push(x);
  }
  if (!args[args.length - 1].length) args.pop();
  return args;
}
function objKeys(a) {   // { sec: x, min } → Set；不是物件常值或含 ... 時回傳 null
  if (!a.length || a[0].v !== '{' || a[a.length - 1].v !== '}') return null;
  const keys = new Set();
  let d = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const p = a[i - 1], n = a[i + 1];
    if (d === 1 && x.t === 'punct' && x.v === '[' && p && (p.v === '{' || p.v === ',')) {
      if (!(isLit(n) && a[i + 2]?.v === ']' && a[i + 3]?.v === ':')) return null;
      keys.add(n.v);
    }
    if (isOpen(x)) { d++; continue; }
    if (isClose(x)) { d--; continue; }
    if (d !== 1) continue;
    if (x.v === '...') return null;
    if ((x.t === 'id' || x.t === 'str') && p && (p.v === '{' || p.v === ',') && n && [':', ',', '}', '('].includes(n.v)) keys.add(x.v);
  }
  return keys;
}
function checkVars(file, line, key, value, vars) {
  if (vars == null) return;
  const ph = placeholders(value);
  for (const p of ph) if (!vars.has(p)) bad(file, line, `t('${key}') 的值有 {${p}}，呼叫端沒有傳`);
  if (!isDyn(key)) for (const v of vars) if (!ph.has(v)) bad(file, line, `t('${key}') 傳了變數 ${v}，值裡沒有 {${v}}`);
}
const isLit = x => x && (x.t === 'str' || (x.t === 'tmpl' && !x.vars));
function topLevel(a, v) {
  const at = [];
  let d = 0;
  a.forEach((x, i) => { if (isOpen(x)) d++; else if (isClose(x)) d--; else if (d === 0 && x.t === 'punct' && x.v === v) at.push(i); });
  return at;
}
function unwrap(a) {
  while (a.length > 2 && a[0].v === '(' && a[a.length - 1].v === ')') {
    let d = 0, whole = true;
    for (let i = 0; i < a.length - 1 && whole; i++) { if (isOpen(a[i])) d++; else if (isClose(a[i])) d--; if (d === 0) whole = false; }
    if (!whole) break;
    a = a.slice(1, -1);
  }
  return a;
}
function literalKeys(a) {
  a = unwrap(a);
  if (a.length === 1 && isLit(a[0])) return [a[0].v];
  const q = topLevel(a, '?')[0];
  if (!(q > 0)) return null;
  let n = 0, c = -1, d = 0;
  for (let i = q + 1; i < a.length && c < 0; i++) {
    const x = a[i];
    if (isOpen(x)) d++;
    else if (isClose(x)) d--;
    else if (d === 0 && x.t === 'punct' && x.v === '?') n++;
    else if (d === 0 && x.t === 'punct' && x.v === ':') { if (n === 0) c = i; else n--; }
  }
  if (c < 0) return null;
  const l = literalKeys(a.slice(q + 1, c)), r = literalKeys(a.slice(c + 1));
  return l && r ? [...l, ...r] : null;
}
const WILD = Symbol('wild');
function dynamicParts(a) {
  const cuts = topLevel(a, '+'), segs = [];
  let from = 0;
  for (const c of [...cuts, a.length]) { segs.push(a.slice(from, c)); from = c + 1; }
  const tmplParts = x => x.v.split('${…}').flatMap((s, i) => i ? [WILD, s] : [s]);
  if (segs.length === 1 && !(segs[0].length === 1 && segs[0][0].t === 'tmpl' && segs[0][0].vars)) return null;
  const out = [];
  for (const s of segs) {
    const parts = s.length === 1 && isLit(s[0]) ? [s[0].v] : s.length === 1 && s[0].t === 'tmpl' ? tmplParts(s[0]) : [WILD];
    for (const p of parts) {
      const last = out[out.length - 1];
      if (p === '') continue;
      if (p === WILD && last === WILD) continue;
      if (p !== WILD && typeof last === 'string') out[out.length - 1] = last + p; else out.push(p);
    }
  }
  return out;
}
const MEMBER_LEAD = new Set(['{', ',', ';', '}', 'static', 'async', 'get', 'set', '*']);
function isMethodDef(toks, br, k) {
  const c = br.match[k + 1];
  return c != null && toks[c + 1]?.v === '{' && (k === 0 || MEMBER_LEAD.has(toks[k - 1].v));
}
for (const file of jsFiles) {
  const toks = toksOf(file), br = brackets(toks);
  const shadows = tShadows(toks, br);
  const defs = [];
  toks.forEach((x, i) => {
    if (x.v === 't' && toks[i - 1]?.v === 'function' && toks[i + 1]?.v === '(' && br.match[i + 1] != null && toks[br.match[i + 1] + 1]?.v === '{') {
      const o = br.match[i + 1] + 1;
      defs.push([o, br.match[o] ?? toks.length]);
    }
  });
  for (let k = 0; k < toks.length; k++) {
    const x = toks[k], prev = toks[k - 1], nx = toks[k + 1];
    if (!(x.t === 'id' && x.v === 't' && nx)) continue;
    const member = prev && (prev.v === '.' || prev.v === '?.');
    if (member && !['LRI18N', 'I18N'].includes(toks[k - 2]?.v)) continue;
    if (prev && prev.t === 'id' && prev.v === 'function') continue;
    if (nx.v === '?.' && toks[k + 2]?.v === '(') { bad(file, x.line, 't?.() 不允許，請直接呼叫 t()'); continue; }
    if (nx.t === 'tmpl') { bad(file, x.line, "t`…` 標記模板不允許，請用 t('鍵')"); continue; }
    if (nx.v !== '(') continue;
    if (nx.v === '(' && !member && isMethodDef(toks, br, k)) continue;
    if (member && defs.some(([a, b]) => a < k && k < b)) continue;
    if (!member) {
      const s = shadows.find(r => r.from < k && k < r.to);
      if (s) bad(file, x.line, `t() 所在的作用域有區域變數 t（第 ${s.line} 行宣告），執行時 t 不是翻譯函式；請先把區域變數改名`);
    }
    tCalls++;
    const args = splitArgs(toks, k + 1);
    const a0 = args[0] || [], line = x.line;
    const vars = args.length < 2 ? new Set() : objKeys(args[1]);
    const lits = literalKeys(a0);
    if (lits) {
      for (const lit of lits) {
        used.add(lit);
        if (!own(ZH, lit)) { bad(file, line, `t('${lit}') 的鍵不在繁中字串表`); continue; }
        checkVars(file, line, lit, ZH[lit], vars);
      }
      continue;
    }
    const parts = dynamicParts(a0);
    const prefix = parts && typeof parts[0] === 'string' ? parts[0] : null;
    if (prefix == null || !DYNAMIC.some(p => prefix.startsWith(p))) { bad(file, line, 't() 的鍵不是字面值，也不是 DYNAMIC 前綴組出來的'); continue; }
    const re = new RegExp('^' + parts.map(p => p === WILD ? '[^.]+' : p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('') + '$');
    const pattern = parts.map(p => p === WILD ? '…' : p).join('');
    const group = KEYS.filter(kk => re.test(kk));
    if (!group.length) bad(file, line, `t() 的鍵 ${pattern} 在字串表沒有任何符合的鍵`);
    for (const kk of group) checkVars(file, line, kk, ZH[kk], vars);
  }
}

/* ---------- 2：J8 skip(line, reason, 'code', params) 的 code 都有 aiImport.skip.<code> 鍵 ---------- */
let skipCodes = 0;
for (const file of jsFiles) {
  const toks = toksOf(file), br = brackets(toks);
  toks.forEach((x, k) => {
    const prev = toks[k - 1];
    if (!(x.t === 'id' && x.v === 'skip' && toks[k + 1]?.v === '(')) return;
    if (prev && (prev.v === '.' || prev.v === '?.' || prev.v === 'function')) return;
    if (isMethodDef(toks, br, k)) return;
    const args = splitArgs(toks, k + 1);
    if (args.length < 3) return;
    const a = unwrap(args[2]);
    if (a.length !== 1 || !isLit(a[0])) { bad(file, x.line, 'skip() 的第三個參數 code 必須是字面值'); return; }
    const code = a[0].v;
    skipCodes++;
    if (code === 'url') return;
    const key = `aiImport.skip.${code}`;
    used.add(key);
    if (!own(ZH, key)) bad(file, x.line, `skip() 的 code '${code}' 在字串表沒有對應的鍵 ${key}`);
  });
}

/* ---------- 3：index.html 的 data-i18n ---------- */
const HTML = 'web/index.html';
const html = readCur(HTML) || '';
const decode = s => s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (m, e) => {
  const l = e.toLowerCase();
  if (l[0] === '#') return String.fromCodePoint(l[1] === 'x' ? parseInt(l.slice(2), 16) : parseInt(l.slice(1), 10));
  return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }[l];
});
const ws = s => s.replace(/[ \t\n\r\f]+/g, ' ').trim();
const textOf = inner => ws(decode(inner.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]*>/g, '')));
let domKeys = 0;
function needKey(line, key, how) {
  domKeys++;
  used.add(key);
  if (!own(ZH, key)) { bad(HTML, line, `${how}="${key}" 的鍵不在繁中字串表`); return false; }
  return true;
}
{
  const re = /<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>|<\/?([a-zA-Z][\w-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*\/?>/g;
  const stack = [];
  let m;
  while ((m = re.exec(html))) {
    if (!m[2]) continue;
    const tag = m[2].toLowerCase(), tok = m[0], line = lineAt(html, m.index);
    if (tok.startsWith('</')) {
      const idx = stack.map(e => e.tag).lastIndexOf(tag);
      if (idx < 0) continue;
      const el = stack[idx];
      unclosed(stack.slice(idx + 1));
      stack.length = idx;
      if (!el.text && !el.html) continue;
      const inner = html.slice(el.end, m.index);
      if (el.text && needKey(el.line, el.text, 'data-i18n')) {
        if (el.text.endsWith('.html')) bad(HTML, el.line, `data-i18n="${el.text}" 是 .html 鍵，應改用 data-i18n-html`);
        else if (/<[a-zA-Z]/.test(inner)) bad(HTML, el.line, `data-i18n="${el.text}" 的元素內含標記，應改用 data-i18n-html`);
        else if (textOf(inner) !== ZH[el.text]) bad(HTML, el.line, `data-i18n="${el.text}" 的文字「${short(textOf(inner))}」與字串表「${short(ZH[el.text])}」不同`);
      }
      if (el.html && needKey(el.line, el.html, 'data-i18n-html')) {
        if (!el.html.endsWith('.html')) bad(HTML, el.line, `data-i18n-html="${el.html}" 的鍵名要以 .html 結尾`);
        else if (ws(inner) !== ws(ZH[el.html])) bad(HTML, el.line, `data-i18n-html="${el.html}" 的內容「${short(ws(inner))}」與字串表「${short(ws(ZH[el.html]))}」不同`);
      }
      continue;
    }
    const attrs = parseAttrs(m[3]);
    if ('data-i18n-attr' in attrs) {
      for (const pair of attrs['data-i18n-attr'].split(';').map(s => s.trim()).filter(Boolean)) {
        const c = pair.indexOf(':');
        const name = c > 0 ? pair.slice(0, c).trim().toLowerCase() : '', key = c > 0 ? pair.slice(c + 1).trim() : '';
        if (!name || !key) { bad(HTML, line, `data-i18n-attr 格式錯誤：${pair}（應為 屬性:鍵）`); continue; }
        if (!needKey(line, key, 'data-i18n-attr')) continue;
        if (!(name in attrs)) bad(HTML, line, `data-i18n-attr 指定的屬性 ${name} 不存在`);
        else if (decode(attrs[name]) !== ZH[key]) bad(HTML, line, `${name}="${short(decode(attrs[name]))}" 與字串表 ${key}「${short(ZH[key])}」不同`);
      }
    }
    if (VOID.has(tag) || tok.endsWith('/>')) {
      if ('data-i18n' in attrs || 'data-i18n-html' in attrs) bad(HTML, line, `<${tag}> 沒有內容，不能用 data-i18n／data-i18n-html`);
      continue;
    }
    const both = 'data-i18n' in attrs && 'data-i18n-html' in attrs;
    if (both) bad(HTML, line, `<${tag}> 不能同時有 data-i18n 與 data-i18n-html`);
    stack.push({ tag, line, end: m.index + tok.length, text: (!both && attrs['data-i18n']) || null, html: (!both && attrs['data-i18n-html']) || null });
  }
  unclosed(stack);
}
function unclosed(els) {
  for (const el of els) if (el.text || el.html) bad(HTML, el.line, `<${el.tag} ${el.text ? 'data-i18n' : 'data-i18n-html'}="${el.text || el.html}"> 沒有自己的結尾標籤 </${el.tag}>`);
}

/* ---------- 2：沒用到的鍵 ---------- */
for (const k of KEYS) if (!used.has(k) && !isDyn(k)) bad(I18N, keyLine(k), `鍵 ${k} 沒有任何地方用到`);

/* ---------- 5：標記 ---------- */
const ALLOWED_TAGS = new Set(['b', 'em', 'code', 'br', 'a']);
const baseHrefs = new Set(Object.values(BASE || {}).flatMap(s => s ? [...s.matchAll(/href=["']([^"']+)["']/g)].map(m => m[1]) : []));
const TAG = /<\/?([a-zA-Z][\w-]*)((?:\s+[^\s"'<>\/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'<>=`]+))?)*)\s*\/?>/g;
function markup(k, v, line, who) {
  if (!k.endsWith('.html')) { if (v.includes('<')) bad(I18N, line, `${who} 不是 .html 鍵，值不得含 <`); return; }
  for (const p of placeholders(v)) bad(I18N, line, `${who} 是 .html 鍵，不得含佔位符 {${p}}（代入的值不會跳脫）`);
  if (v.replace(TAG, '').includes('<')) bad(I18N, line, `${who} 含不完整或無法辨識的標籤（去掉合法標籤後仍有 <）`);
  for (const m of v.matchAll(TAG)) {
    const tag = m[1].toLowerCase(), attrs = parseAttrs(m[2]);
    if (!ALLOWED_TAGS.has(tag)) { bad(I18N, line, `${who} 含不允許的標籤 <${tag}>`); continue; }
    for (const name of Object.keys(attrs)) {
      if (tag !== 'a' || !['href', 'target', 'rel'].includes(name)) bad(I18N, line, `${who} 的 <${tag}> 含不允許的屬性 ${name}`);
    }
    const href = attrs.href == null ? null : decode(attrs.href).replace(/[\t\n\r]/g, '').replace(/^[\0- ]+|[\0- ]+$/g, '');
    if (tag === 'a' && href != null && !/^(#|\/(?![/\\]))/.test(href) && !baseHrefs.has(href)) bad(I18N, line, `${who} 的連結 ${href} 不是站內，也不是基準 ${BASELINE} 已有的外部連結`);
  }
}
for (const k of KEYS) markup(k, String(ZH[k]), keyLine(k), `鍵 ${k}`);

/* ---------- 9：英文表（對照繁中） ---------- */
const EN_CJK_OK = [];   // 值可以含中文的英文鍵（語言自稱）
const CJK = /[⺀-⿟　-〿぀-ヿ㄀-ㄯㆠ-ㆿ㐀-䶿一-鿿豈-﫿︰-﹏＀-￯\u{20000}-\u{3134f}]/u;
const langAt = code => (m => m ? m.index : -1)(new RegExp(`^[ \\t]*(['"]?)${code}\\1\\s*:\\s*\\{`, 'm').exec(i18nSrc));
const langLine = (code, k) => {
  const at = langAt(code);
  if (at < 0) return 0;
  const m = k == null ? null : new RegExp(`(['"])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\1\\s*:`).exec(i18nSrc.slice(at));
  return lineAt(i18nSrc, at + (m ? m.index : 0));
};
const tagSig = v => [...v.matchAll(TAG)].map(m => {
  const tag = (m[0][1] === '/' ? '/' : '') + m[1].toLowerCase(), href = parseAttrs(m[2]).href;
  return tag === 'a' && href != null ? `a href=${href}` : tag;
}).sort().join(' ');
const phList = s => [...s].sort().map(p => `{${p}}`).join('') || '（無）';
const TABLES = [['en', '英文', ['one', 'other']], ['cs', '捷克語', ['one', 'few', 'many', 'other']]];   // 加語言：補這裡
for (const [code, name, cats] of TABLES) {
  const T = LR.STR && LR.STR[code], tl = k => langLine(code, k);
  if (T == null || typeof T !== 'object') { bad(I18N, tl(), `找不到${name}表 STR.${code}`); continue; }
  if (!Object.keys(T).length && KEYS.length) { bad(I18N, tl(), `${name}表是空的：繁中 ${KEYS.length} 個鍵都缺`); continue; }
  for (const k of KEYS) if (!own(T, k)) bad(I18N, tl(), `${name}表缺鍵 ${k}`);
  for (const k of Object.keys(T)) {
    const v = T[k], line = tl(k);
    if (!own(ZH, k)) { bad(I18N, line, `${name}表的鍵 ${k} 不在繁中字串表`); continue; }
    let branches;
    if (typeof v === 'string') branches = [['', v]];
    else if (v && typeof v === 'object' && !Array.isArray(v)) {
      if (cats.some(c => typeof v[c] !== 'string')) { bad(I18N, line, `${name} ${k} 是單複數物件，${cats.join(cats.length === 2 ? ' 與 ' : '、')} 都必須有且是字串`); continue; }
      branches = cats.map(c => ['.' + c, v[c]]);
    } else { bad(I18N, line, `${name} ${k} 的值必須是字串或 { ${cats.join(', ')} }`); continue; }
    const zv = String(ZH[k]), zp = placeholders(zv), zt = k.endsWith('.html') ? tagSig(zv) : null;
    for (const [b, s] of branches) {
      const p = placeholders(s);
      if (p.size !== zp.size || [...p].some(x => !zp.has(x))) bad(I18N, line, `${name} ${k}${b} 的佔位符 ${phList(p)} 與繁中 ${phList(zp)} 不同`);
      if (zt != null && tagSig(s) !== zt) bad(I18N, line, `${name} ${k}${b} 的標籤「${tagSig(s) || '無'}」與繁中「${zt || '無'}」不同`);
      const c = CJK.exec(s);
      if (c && !EN_CJK_OK.includes(k)) bad(I18N, line, `${name} ${k}${b} 含中文字元「${c[0]}」（語言自稱才可加進 EN_CJK_OK）`);
      markup(k, s, line, `${name} ${k}${b}`);
    }
  }
}

/* ---------- 6：基準原文覆蓋 ---------- */
function parenBranch(toks, tern, k) {
  let j = k - 1, m = k + 1;
  while (toks[j]?.v === '(' && toks[m]?.v === ')') { j--; m++; }
  return j < k - 1 && toks[j] && ((toks[j].t === 'punct' && toks[j].v === '?') || tern.has(j));
}
function ternaryFragments(toks) {
  const frag = new Set(), tern = new Set();
  const frames = [{ q: 0, lits: [] }];
  for (let k = 0; k < toks.length; k++) {
    let top = frames[frames.length - 1];
    while (top.end != null && k >= top.end) { frames.pop(); top.lits.forEach(i => frag.add(i)); top = frames[frames.length - 1]; }
    const x = toks[k], p = toks[k - 1];
    if ((x.t === 'str' || x.t === 'tmpl') && p && ((p.t === 'punct' && p.v === '?') || tern.has(k - 1) || parenBranch(toks, tern, k))) top.lits.push(k);
    if (x.t === 'tmpl' && x.vars && x.after != null) { frames.push({ q: 0, lits: [], end: x.after }); continue; }
    if (isOpen(x)) { frames.push({ q: 0, lits: [], open: k }); continue; }
    if (isClose(x)) {
      if (frames.length > 1 && top.end == null) {
        frames.pop();
        const b = toks[top.open - 1], n = toks[k + 1];
        const call = b && (b.t === 'id' || b.v === ')' || b.v === ']');
        if (x.v === ')' && !call) {
          if (b?.v === '+' || n?.v === '+') top.lits.forEach(i => frag.add(i));
          else frames[frames.length - 1].lits.push(...top.lits);
        }
      }
      continue;
    }
    if (x.t === 'punct' && x.v === '?') top.q++;
    else if (x.t === 'punct' && x.v === ':' && top.q > 0) { top.q--; tern.add(k); }
  }
  return frag;
}
/* 刻意移除的基準字串。每筆須同時符合「基準那行的寫法（base）」與「目前的寫法與字串表（cur）」才放行；只在清單裡不放行。
   批 6：v181 句中帶條件片段，改成有／沒有略過筆數兩個完整句子的鍵（計畫第 5 節）。
   J7：v181 用 .replace(/^將新增 /, '新增 ') 改寫組好的句子，批 1 改成 t('import.summary.addedDone')。
   批 7：tour.js 兩段含標記的模板，標記留在程式裡、文字改成鍵並用 esc() 跳脫。 */
const AI_LIMIT_HEAD = '最多匯入 {max} 筆新電台（與現有電台相同的不占名額），其餘';
const REMOVED = [{
  file: 'web/app.js', text: '最多匯入 ${…} 筆新電台（與現有電台相同的不占名額），其餘${…}略過。',
  base: /其餘\$\{a\.over \? ' ' \+ a\.over \+ ' 筆' : ''\}略過。/,
  cur: src => /\bt\(\s*['"]aiImport\.info\.limitOver['"]/.test(src)
    && /\bt\(\s*['"]aiImport\.info\.limit['"]/.test(src)
    && ZH['aiImport.info.limitOver'] === AI_LIMIT_HEAD + ' {n} 筆略過。'
    && ZH['aiImport.info.limit'] === AI_LIMIT_HEAD + '略過。',
}, {
  file: 'web/app.js', text: '新增 ',
  base: /\.replace\(\/[^\n]*?\/,\s*'新增 '\)/,
  cur: src => !/\.replace\([^\n]*?,\s*(['"`])新增 \1\s*\)/.test(src)
    && /\bt\([^\n]*?['"]import\.summary\.addedDone['"]/.test(src)
    && /^新增 \{\w+\}$/.test(ZH['import.summary.addedDone'] ?? ''),
}, {
  file: 'web/tour.js', text: '<p class="tip">${…}　·　位置：${…}</p>',
  base: /`<p class="tip">\$\{cfg\.tip\}　·　位置：\$\{cfg\.where\}<\/p>`/,
  cur: src => /<p class="tip">\$\{esc\(t\('tour\.tipWhere'/.test(src) && ZH['tour.tipWhere'] === '{tip}　·　位置：{place}',
}, {
  file: 'web/tour.js', text: '<p class="where">位置：${…}</p>',
  base: /`<p class="where">位置：\$\{cfg\.where\}<\/p>`/,
  cur: src => /<p class="where">\$\{esc\(t\('tour\.where'/.test(src) && ZH['tour.where'] === '位置：{place}',
}];
/* v198 文案校對刻意改字的基準字串（清單與理由見 docs/I18N-POLISH-CHANGES.md）：[檔案, 基準原文, 取代它的鍵]。
   NOW 鎖住各鍵現在的繁中值（sha1 前 10 碼），值再改字就不放行。 */
const REWORDED = [
  ['web/app.js', '電台清單資料損毀，無法升級。原始內容已另存備份，請聯絡站長處理。', 'migrate.corrupt'],
  ['web/app.js', '請先新增電台', 'status.addFirst'],
  ['web/app.js', '切換為橫排類別', 'tab.layoutToH'],
  ['web/app.js', '切換為直排類別', 'tab.layoutToV'],
  ['web/app.js', '還沒有最愛。點電台右邊的星星，就會加入這裡。', 'empty.fav.none'],
  ['web/app.js', '將移除 ${…} 台電台、${…} 個分類，以及最愛、隱藏與順序設定；配色與版面不變。\n清空後可以立刻復原一次，但關閉提示後只能用「清單備份」的復原（直到下次匯入或清空）。要繼續嗎？', 'settings.reset.all.confirmBody1 settings.reset.all.confirmBody2'],
  ['web/app.js', '清除完成\\n已移除 ${…} 台電台、${…} 個分類', 'settings.reset.all.doneTitle'],
  ['web/app.js', 'iPhone 的網頁只能播放 https:// 開頭的串流，這個網址是 http://。請改用 https 版本，沒有的話就無法加入。', 'url.err.http.msg'],
  ['web/app.js', '檔案超過 4 MB，已拒絕。這是為了避免瀏覽器儲存空間不足或頁面卡住；正常的電台清單不會這麼大。', 'import.err.tooBig'],
  ['web/app.js', '這個檔案來自較新的版本，請先更新 App 再匯入。', 'import.err.newer'],
  ['web/app.js', '網址在檔案內重複', 'import.reason.urlDupFile'],
  ['web/app.js', '檔案內含你新增的串流網址，請妥善保管', 'backup.note'],
  ['web/app.js', '把之前「複製文字用來匯入清單」或匯出檔的內容貼到下面。', 'backup.pasteHint'],
  ['web/app.js', '沒有需要新增的電台或分類（內容可能已經都在清單裡）；排序等設定仍會合併。', 'import.summary.none'],
  ['web/app.js', '匯入後可以復原一次（直到下次匯入）。', 'import.remove.undoNote'],
  ['web/app.js', '匯入後可以復原一次（直到下次匯入）。要繼續嗎？', 'import.replace.confirmNote'],
  ['web/app.js', '已複製，請貼給 AI。', 'aiImport.copied'],
  ['web/app.js', '有 ${…} 筆沒有名稱，暫用網址的主機名稱，匯入後可在電台管理改名。', 'aiImport.info.noName'],
  ['web/app.js', '不會自動連線測試網址；匯入後請自行試聽確認。', 'aiImport.info.noTest'],
  ['web/app.js', '取代後共 ${…} 台：保留 ${…} 台（與現有電台相同，沿用原本的最愛與設定）、新增 ${…} 台。', 'aiImport.summary.replace'],
  ['web/app.js', '另有 ${…} 行說明文字已略過', 'aiImport.skipped.notes'],
  ['web/app.js', '復原完成\n已還原到上次匯入或清除前的清單', 'backup.undoDoneBody'],
  ['web/tour.js', '提醒：類別可以自己新增', 'tour.ai.tip'],
  ['web/tour.js', '畫面底部「＋ 新增電台」', 'tour.add.where'],
  ['web/tour.js', '直接輸入電台名稱和網址，就能手動新增電台。', 'tour.add.body'],
  ['web/tour.js', '整理你的電台：隱藏不想看的、移除不要的。隱藏隨時能再打開，移除後也能復原。', 'settingsTour.manage.body'],
  ['web/tour.js', '把 LeaRadio 放到手機主畫面，像 App 一樣開啟；點開有教學。', 'settingsTour.install.body'],
  ['web/index.html', '左滑移除電台，右滑移動電台，長按拖曳排序', 'tab.hint'],
  ['web/index.html', '按畫面上的「＋ 新增電台」，填入名稱與串流網址。串流網址必須以', 'faq.add.a.html'],
  ['web/index.html', '到「設定」的「清單備份」：「匯出清單」會產生一個檔案，內含你的電台、分類、最愛與排序；「匯入清單」可選擇檔案或貼上文字，先預覽，再選「合併」或「取代」，匯入後也能復原一次。檔案只在你的裝置上處理，不會上傳。檔案內含你加入的串流網址，分享前請確認。', 'faq.backup.a'],
  ['web/index.html', '到「設定」的「AI 搜尋」：輸入想找的電台，選填語言、地區、類型，複製產生的提示詞貼給任何 AI（ChatGPT、Claude、Gemini 等），再把 AI 回覆的清單貼回來，預覽後匯入。AI 可能給出過期或錯誤的網址，匯入後請自行試聽確認。網站只擋明顯的內網位址與常見內網網域，無法擋解析到內網的網域或轉址，所以預覽的試聽由你自己決定要不要按。整個過程只在你的裝置上處理，不會上傳你輸入的內容。', 'faq.ai.a'],
  ['web/index.html', '「顯示分類」：決定首頁要顯示哪些分類，也能新增、編輯或刪除分類；關掉的分類，電台不會被刪除。「電台管理」：隱藏不想看的電台、移除不要的電台；隱藏隨時能再打開，移除後也能復原。「加入主畫面」：把 LeaRadio 放到手機主畫面，像 App 一樣開啟。「AI 搜尋」：輸入主題，複製提示詞貼給其他對話 AI，再把結果複製貼上，完成匯入；類別可以自己新增。「重設」：恢復預設排序，或一次清空所有電台與分類；清空前會確認，也能復原。「清單備份」：把電台清單匯出成檔案備份，或從檔案、文字匯入，換手機或重裝時用。第一次打開設定時會有逐項說明，也可以用下方的「重新導覽」再看一次。', 'faq.settings.a'],
  ['web/index.html', '不使用廣告，也不做個人追蹤。電台清單由你自行提供，存在你的裝置上；我的最愛、配色等設定也只存在你的裝置上。本站使用 Cloudflare Web Analytics 取得匿名的頁面瀏覽與效能統計（如瀏覽次數、載入時間、大概的瀏覽器與地區），用來了解網站是否有人使用；來自歐盟的訪客不納入統計。不使用廣告，也不建立個人檔案。你的電台清單與設定仍只存在你的裝置上。只有在你送出意見回饋時，才會保存留言內容與協助排查問題的裝置資訊，詳見', 'faq.privacy.a.html'],
  ['web/index.html', '複製文字用來匯入清單', 'backup.copyList'],
  ['web/index.html', '電台清單由你自行提供，存在你的裝置上；收聽設定（我的最愛、配色、版面等）也只存在你的裝置上，不會上傳。本站不使用廣告，也不做個人追蹤；僅以 Cloudflare Web Analytics 取得匿名的頁面瀏覽與效能統計，用來了解網站是否有人使用，來自歐盟的訪客不納入統計。若你送出留言，會保存姓名、Email、留言內容，以及協助排查問題的裝置與版本資訊（如瀏覽器、螢幕大小、語言、國家／地區、目前電台）；IP 僅以加鹽雜湊保存，不存原始位址。這些資料只用於回覆與改善本站，不提供給第三方，保存一年後自動刪除。如需提前刪除，請再留言告知。完整說明見', 'about.privacy.body.html'],
  ['web/index.html', '加入主畫面畫面，右上角的加入按鈕被標示', 'install.step3.svg.aria'],
  ['web/index.html', '請從瀏覽器選單選「安裝」或「加入主畫面」。選單裡沒有的話，代表這個瀏覽器不支援。', 'install.other'],
  ['web/index.html', '隱藏的電台隨時可以再打開', 'manage.hint'],
  ['web/index.html', 'AI 給的網址可能過期或錯誤，匯入後請自行試聽確認。', 'aiImport.warn'],
  ['web/index.html', '貼給任何 AI（ChatGPT、Claude、Gemini 等），再把 AI 回覆的清單貼回這裡匯入。AI 可能給出過期或錯誤的網址，匯入後請自行試聽確認。網站只會擋明顯的內網位址與常見內網網域，無法擋解析到內網的網域或轉址，所以預覽的試聽請自行決定要不要按。', 'aiImport.note.body'],
  ['web/index.html', '將新增的電台', 'import.list.title'],
  ['web/index.html', '點 ▶ 會從你的裝置連到該網址試聽；不點也可以直接匯入。', 'import.preview.hint'],
  ['web/app.js', '網址不是 https://', 'url.err.notHttps.label'],
  ['web/index.html', '先到你想聽的電台自己的官方網站，找「線上收聽」或「Listen live」頁面；有些電台會直接公布串流網址，也可以向電台詢問。網址要是', 'empty.tip.a.html'],
];
/* 沒有字串表鍵的靜態頁：[檔案, 基準原文, 現在文字的 sha1 前 10 碼] */
const REWORDED_PAGE = [
  ['web/privacy/index.html', '最後更新：2026-12-01', '41c9bfbc22'],
  ['web/privacy/index.html', '電台清單由你自行提供，並存在你的裝置上。我的最愛、最近播放、配色、版面、定時停止等設定，也只存在你的瀏覽器（localStorage）中，不會上傳到本站。清除瀏覽器資料就會一併消失；不同網址（例如新舊網域）之間也不會互通。若你使用「匯出清單」，產生的檔案由你自行保存，不會上傳到本站；匯入也只在你的瀏覽器內處理。本站本身不設定 Cookie。', '3961dfb80e'],
  ['web/privacy/index.html', '：本站使用 Cloudflare Web Analytics 取得匿名的頁面瀏覽與效能統計（如瀏覽次數、載入時間、大概的瀏覽器與地區），用來了解網站是否有人使用；來自歐盟的訪客不納入統計。不使用廣告，也不建立個人檔案。你的電台清單與設定仍只存在你的裝置上。', '5437c254ec'],
  ['web/privacy/index.html', '留言，並留下 Email 以便回覆。你可以要求查詢、更正或刪除你先前留言所對應的資料，請在留言中說明（例如填寫的 Email 與大約日期）。權利人若希望調整或移除電台資訊，也請透過同一管道。', '3693e035ca'],
  ['web/privacy/index.html', '協助排查問題的資訊：程式版本、頁面網址、配色與版面設定、目前電台與分類、是否以主畫面 App 開啟、平台（iOS／Android／電腦）、瀏覽器識別字串、語言、螢幕大小、國家／地區。', '26f64f1df9'],
  ['web/privacy/index.html', '這些資料只用於回覆你與改善本站，不提供給第三方，不用於廣告。保存一年後自動刪除。', '4b9df9ffe8'],
  ['web/privacy/index.html', 'IP 位址不保存原文，只保存加鹽後的雜湊值，用來限制濫發，無法還原成原始位址。', 'b5532ce4e1'],
];
const NOW = {
  'migrate.corrupt': '3851cb205c',
  'status.addFirst': 'fc0e083dff',
  'tab.layoutToH': 'bc4251c8fd',
  'tab.layoutToV': '5893679f25',
  'empty.fav.none': '2353ec0840',
  'settings.reset.all.confirmBody1': 'dca7360a4f',
  'settings.reset.all.confirmBody2': 'd7a50133a9',
  'settings.reset.all.doneTitle': '304d493db1',
  'url.err.http.msg': 'ae5050bd1c',
  'import.err.tooBig': '4c7ec7039f',
  'import.err.newer': '2e99c449cb',
  'import.reason.urlDupFile': '9846fe6d8c',
  'backup.note': '2133e8a149',
  'backup.pasteHint': '5e9c5105bb',
  'import.summary.none': 'f50123ae01',
  'import.remove.undoNote': 'd82e1c287c',
  'import.replace.confirmNote': '0408ecd3dd',
  'aiImport.copied': 'ad2c2fe519',
  'aiImport.info.noName': '7ea87da723',
  'aiImport.info.noTest': 'dd467e6776',
  'aiImport.summary.replace': 'ca79fd23ca',
  'aiImport.skipped.notes': 'c4449aa129',
  'backup.undoDoneBody': 'e8ed1e7bff',
  'tour.ai.tip': 'fa3ba46b82',
  'tour.add.where': '8bd6c73e2b',
  'tour.add.body': 'c5bcdc5ba5',
  'settingsTour.manage.body': 'f07996d34f',
  'settingsTour.install.body': '5cd4c06f65',
  'tab.hint': '45361aef4d',
  'faq.add.a.html': 'f777ed0a6f',
  'faq.backup.a': '71ccb11399',
  'faq.ai.a': '75e675853a',
  'faq.settings.a': '3916817cf7',
  'faq.privacy.a.html': '152c336e9f',
  'backup.copyList': '64d6485607',
  'about.privacy.body.html': 'c40896b94a',
  'install.step3.svg.aria': '7161b8af75',
  'install.other': '3282b9f644',
  'manage.hint': '5661a9bc98',
  'aiImport.warn': '8355ef4231',
  'aiImport.note.body': '8461b4b177',
  'import.list.title': '460dc35dff',
  'import.preview.hint': '5cc40ecf45',
  'url.err.notHttps.label': '228d114901',
  'empty.tip.a.html': 'd9598c516c',
};
const reworded = (file, text) => REWORDED.some(([f, t, ks]) => f === file && t === text
  && ks.split(' ').every(k => ZH[k] != null && createHash('sha1').update(ZH[k]).digest('hex').slice(0, 10) === NOW[k]));
let baseCount = 0;
if (!BASE) {
  bad('(baseline)', 0, `讀不到基準版本 ${BASELINE}（若是淺層 clone，checkout 要設 fetch-depth: 0，或用 --baseline 指定可讀的參照）`);
} else {
  const base = inventory(f => BASE[f]);
  const cur = inventory(readCur);
  const curTexts = {};
  for (const [f, items] of Object.entries(cur.perFile)) curTexts[f] = new Set(items.filter(isUI).map(it => it.text));
  const VAR = '\u0001';
  const norm = s => String(s).replace(/\$\{…\}/g, VAR).replace(/\{\w+\}/g, VAR);
  const vals = Object.values(ZH).map(v => norm(v));
  const valsWs = vals.map(ws);
  const baseInfo = {};
  const fragment = it => {
    if (it.kind === 'html' || it.concat || it.vars) return true;
    if (it.kind !== 'str' && it.kind !== 'tmpl') return false;
    const b = baseInfo[it.file] ||= (toks => ({ toks, frag: ternaryFragments(toks) }))(lexJS(BASE[it.file]));
    return b.toks.some((x, i) => b.frag.has(i) && x.line === it.line && (x.src || x.v) === it.src);
  };
  for (const it of base.all.filter(isUI)) {
    baseCount++;
    if (curTexts[it.file]?.has(it.text)) continue;
    const cands = it.kind === 'html' ? [ws(norm(it.text)), ws(norm(decode(it.text)))] : [norm(it.text)];
    const pool = it.kind === 'html' ? valsWs : vals;
    const part = fragment(it);
    if (cands.some(c => pool.some(v => part ? v.includes(c) : v === c))) continue;
    /* 含換行的基準字串（標題＼n內容，或只有尾端換行）：計畫第 5 節把換行留在程式裡、標題與內容拆成兩個鍵，所以濾掉空段後每一段都要與某個值完全相同 */
    if (it.kind !== 'html') {
      const raw = it.text.split(/\r?\n|\\n/), pieces = raw.map(norm).filter(p => p.length);
      if (raw.length > 1 && pieces.length >= 1 && pieces.every(p => curTexts[it.file]?.has(p) || vals.includes(p))) continue;
    }
    if (reworded(it.file, it.text)) continue;
    if (REWORDED_PAGE.some(([f, t, h]) => f === it.file && t === it.text
      && [...curTexts[f] || []].some(c => createHash('sha1').update(c).digest('hex').slice(0, 10) === h))) continue;
    if (REMOVED.some(r => r.file === it.file && r.text === it.text && r.base.test(BASE[it.file].split('\n')[it.line - 1] || '') && r.cur(readCur(r.file) || ''))) continue;
    bad(it.file, it.line, `基準 ${BASELINE} 的介面字串「${short(it.text)}」在目前版本找不到（既不是字面值，也不在字串表的值裡；行號是基準版本的）`);
  }

  /* ---------- 7：--strict（允許清單：檔案＋字串＋該行必須含的寫法＋出現次數） ---------- */
  if (STRICT) {
    const THIRD_PARTY = ['web/vendor/hls.min.js'];
    for (const f of readdirSync(join(ROOT, 'web'), { recursive: true }).map(n => `web/${n.replace(/\\/g, '/')}`).sort()) {
      if (/\.[mc]?js$/i.test(f) && f !== I18N && !FILES.includes(f) && !THIRD_PARTY.includes(f)) bad(f, 0, 'JS 檔不在掃描清單：請加入 tools/i18n-lib.mjs 的 FILES（第三方檔案加進 tools/i18n-check.mjs 的 THIRD_PARTY）');
    }
    const ALLOW = 'tools/i18n-strict-allow.json';
    let allow = [];
    try {
      allow = JSON.parse(readCur(ALLOW) ?? '[]');
      if (!Array.isArray(allow)) throw new Error('必須是陣列');
    } catch (e) { bad(ALLOW, 0, `無法讀取：${e.message}`); allow = []; }
    allow = allow.filter((a, i) => {
      const ok = a && ['file', 'text', 'context', 'why'].every(k => typeof a[k] === 'string' && a[k]) && Number.isInteger(a.count) && a.count > 0 && a.context.includes(a.text);
      if (!ok) bad(ALLOW, 0, `第 ${i + 1} 筆格式錯誤：需要 file、text、context（含 text）、count、why`);
      return ok;
    });
    const hits = allow.map(() => 0);
    for (const f of Object.keys(cur.perFile).filter(f => f.startsWith('web/') && f.endsWith('.js'))) {
      const lines = (readCur(f) || '').split('\n');
      for (const it of cur.perFile[f].filter(isUI)) {
        const i = allow.findIndex((a, n) => a.file === f && a.text === it.text && hits[n] < a.count && (lines[it.line - 1] || '').includes(a.context));
        if (i >= 0) hits[i]++;
        else bad(f, it.line, `介面中文字面值應改用 t()：「${short(it.text)}」`);
      }
    }
    allow.forEach((a, i) => { if (hits[i] !== a.count) bad(ALLOW, 0, `允許清單過期：${a.file}「${short(a.text)}」應出現 ${a.count} 次，實際 ${hits[i]} 次`); });
  }
}

finish();
console.log(`i18n 檢查通過：${KEYS.length} 個鍵（英文 ${Object.keys((LR.STR && LR.STR.en) || {}).length} 個、捷克語 ${Object.keys((LR.STR && LR.STR.cs) || {}).length} 個）、${tCalls} 處 t()、${skipCodes} 個 skip code、${domKeys} 個 data-i18n 鍵、基準 ${BASELINE} 的 ${baseCount} 筆介面字串都找得到${STRICT ? '、無介面中文字面值（--strict）' : ''}`);
