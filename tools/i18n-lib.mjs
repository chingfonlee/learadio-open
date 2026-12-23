/* 多國語言化共用：JS／HTML 斷詞與介面字串分類（i18n-inventory.mjs 與 i18n-check.mjs 共用）。
   純 Node、無外部相依、不執行被分析的程式碼。 */

export const FILES = [
  'web/app.js', 'web/tour.js', 'web/ai-import-parse.js', 'web/ai-import-data.js', 'web/sw.js', 'worker.js',
  'web/index.html', 'web/privacy/index.html', 'web/404.html', 'web/manifest.webmanifest',
];
export const CJK = /[\u3400-\u9fff\uf900-\ufaff\u3000-\u303f\uff01-\uff5e\u2018-\u201d\u2026]/;   // 漢字＋全形標點（含「」…）
export const HAN = /[\u3400-\u9fff\uf900-\ufaff]/;                                              // 只算漢字（判斷「是不是中文字串」用）

/* ---------------- JS 斷詞 ---------------- */
const KW_BEFORE_REGEX = new Set(['return', 'typeof', 'case', 'do', 'else', 'in', 'of', 'new', 'delete', 'void', 'throw', 'yield', 'await', 'instanceof']);
const NOT_CALLEE = new Set(['if', 'for', 'while', 'switch', 'catch', 'function', 'return', 'typeof', 'with']);
const PUNCT3 = ['===', '!==', '**=', '...', '>>>', '<<=', '>>=', '&&=', '||=', '??='];
const PUNCT2 = ['=>', '==', '!=', '<=', '>=', '&&', '||', '??', '?.', '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<', '>>', '**'];

export function lexJS(src, lineBase = 1) {
  const toks = [];
  let i = 0, line = lineBase;
  const n = src.length;
  const tmplStack = [];   // 正在處理 ${} 的模板字串：{ tok, depth }
  const regexOK = () => {
    const p = toks[toks.length - 1];
    if (!p) return true;
    if (p.t === 'punct') return !(p.v === ')' || p.v === ']');
    if (p.t === 'id') return KW_BEFORE_REGEX.has(p.v);
    return false;
  };
  function readTemplate(tok) {   // 從目前位置讀到 ` 或 ${
    while (i < n) {
      const c = src[i];
      if (c === '\\') { tok.v += src.substr(i, 2); if (src[i + 1] === '\n') line++; i += 2; continue; }
      if (c === '`') { i++; tok.src = src.slice(tok.off, i); tok.after = toks.length; return; }
      if (c === '$' && src[i + 1] === '{') { tok.v += '${…}'; tok.vars = true; i += 2; tmplStack.push({ tok, depth: 0 }); return; }
      if (c === '\n') line++;
      tok.v += c; i++;
    }
  }
  while (i < n) {
    const c = src[i];
    if (c === '\n') { line++; i++; continue; }
    if (c === ' ' || c === '\t' || c === '\r' || c === '\u00a0' || c === '\0' || c === '\ufeff') { i++; continue; }
    if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); const end = e < 0 ? n : e + 2; for (let k = i; k < end; k++) if (src[k] === '\n') line++; i = end; continue; }
    if (c === "'" || c === '"') {
      const off = i, l0 = line; let v = ''; i++;
      while (i < n && src[i] !== c) {
        if (src[i] === '\\') { const nx = src[i + 1]; v += nx === 'n' ? '\n' : nx === 't' ? '\t' : nx; if (nx === '\n') line++; i += 2; continue; }
        if (src[i] === '\n') break;
        v += src[i]; i++;
      }
      i++;
      toks.push({ t: 'str', v, line: l0, off, src: src.slice(off, i) });
      continue;
    }
    if (c === '`') {
      const tok = { t: 'tmpl', v: '', line, off: i, vars: false };
      toks.push(tok); i++; readTemplate(tok); continue;
    }
    if (c === '/' && regexOK()) {
      const off = i, l0 = line; let inCls = false; i++;
      while (i < n) {
        const d = src[i];
        if (d === '\\') { i += 2; continue; }
        if (d === '\n') break;
        if (d === '[') inCls = true; else if (d === ']') inCls = false;
        else if (d === '/' && !inCls) break;
        i++;
      }
      const body = src.slice(off + 1, i); i++;
      let flags = ''; while (i < n && /[a-z]/i.test(src[i])) flags += src[i++];
      toks.push({ t: 'regex', v: body, flags, line: l0, off, src: src.slice(off, i) });
      continue;
    }
    if (/[A-Za-z_$\u00c0-\uffff]/.test(c)) {
      const off = i; while (i < n && /[A-Za-z0-9_$\u00c0-\uffff]/.test(src[i]) && src[i] !== '\u3000') i++;
      toks.push({ t: 'id', v: src.slice(off, i), line, off });
      continue;
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1]))) {
      const off = i; while (i < n && /[0-9A-Za-z_.]/.test(src[i])) i++;
      toks.push({ t: 'num', v: src.slice(off, i), line, off });
      continue;
    }
    let p = PUNCT3.find(s => src.startsWith(s, i)) || PUNCT2.find(s => src.startsWith(s, i)) || c;
    if (p === '{' && tmplStack.length) tmplStack[tmplStack.length - 1].depth++;
    if (p === '}' && tmplStack.length) {
      const top = tmplStack[tmplStack.length - 1];
      if (top.depth === 0) { tmplStack.pop(); i++; readTemplate(top.tok); continue; }
      top.depth--;
    }
    toks.push({ t: 'punct', v: p, line, off: i });
    i += p.length;
  }
  return toks;
}

/* ---------------- JS 分類 ---------------- */
const COMP = new Set(['===', '!==', '==', '!=']);
const LOGIC_METHODS = new Set(['includes', 'startsWith', 'endsWith', 'indexOf', 'lastIndexOf', 'test', 'match', 'matchAll', 'search', 'has', 'split', 'replace', 'replaceAll', 'get']);
const LOG_CALLEES = new Set(['log', 'logLimited', '.log', '.warn', '.error', '.info', '.debug']);
const PROP_SINKS = new Set(['textContent', 'innerText', 'innerHTML', 'title', 'placeholder', 'ariaLabel', 'value', 'alt', 'label', 'content']);
export const isCJKTok = t => (t.t === 'str' || t.t === 'tmpl' || t.t === 'regex') && HAN.test(t.v);
export const newCtx = () => ({ compared: new Set(), aliases: [] });

export function analyzeJS(file, src, lineBase = 1, ctx = newCtx()) {
  const toks = lexJS(src, lineBase);
  const items = [];
  const root = { ch: 'root', assign: null };
  const stack = [root];
  const compared = new Set();          // 出現在比較／判斷位置的識別字（之後找「常數定義成中文」）
  const nextOf = k => toks[toks[k].t === 'tmpl' && toks[k].after != null ? toks[k].after : k + 1];
  for (let k = 0; k < toks.length; k++) {
    const t = toks[k], prev = toks[k - 1], prev2 = toks[k - 2];
    if (t.t === 'punct') {
      if (t.v === '(' || t.v === '[' || t.v === '{') {
        const f = { ch: t.v, assign: null, argIdx: 0, open: k, lits: [], cmp: t.v === '(' && prev && COMP.has(prev.v) };
        if (t.v === '(' && prev && prev.t === 'id' && !NOT_CALLEE.has(prev.v) && !(prev2 && prev2.t === 'id' && prev2.v === 'function')) {
          f.callee = (prev2 && (prev2.v === '.' || prev2.v === '?.')) ? '.' + prev.v : prev.v;
          const recv = toks[k - 3];
          if (f.callee[0] === '.' && recv) f.recv = recv.t === 'id' ? recv.v : recv.t === 'regex' ? '/regex/' : recv.v;
          if (f.callee[0] === '.' && recv && recv.v === ']') f.recvArray = true;
        }
        if (t.v === '{') f.obj = !prev || (prev.t === 'punct' && ['(', ',', '=', ':', '[', '?', '||', '&&', '??', '=>'].includes(prev.v) && !(prev.v === '=>' && false)) || (prev.t === 'id' && prev.v === 'return');
        stack.push(f);
        continue;
      }
      if (t.v === ')' || t.v === ']' || t.v === '}') {
        const f = stack.length > 1 ? stack.pop() : root;
        if (f.ch === '(' && f.lits.length) {   // (a ? '甲' : '乙') 整組被比較
          const a = toks[k + 1];
          if (f.cmp || (a && COMP.has(a.v))) f.lits.forEach(it => { if (!it.logic.length) it.logic.push('比較 ===／!==（括號內）'); });
          const outer = stack[stack.length - 1]; if (outer && outer.lits && !f.callee) outer.lits.push(...f.lits);
        }
        if (f.ch === '[' && f.lits.length) {   // 陣列常值後面接 .includes／.indexOf → 陣列成員參與判斷
          const a = toks[k + 1], b = toks[k + 2];
          if (a && a.v === '.' && b && ['includes', 'indexOf', 'some', 'find'].includes(b.v)) f.lits.forEach(it => it.logic.push(`陣列.${b.v}()`));
          const outer = stack[stack.length - 1];
          if (outer && outer.ch === '(' && outer.callee === 'Set') f.lits.forEach(it => it.logic.push('new Set（之後 .has 判斷）'));
        }
        continue;
      }
      const top = stack[stack.length - 1];
      if (t.v === ',' || t.v === ';') { top.assign = null; if (t.v === ',') top.argIdx++; }
      if ((t.v === '=' || t.v === '+=') && prev) {
        const prop = prev.t === 'id' && prev2 && (prev2.v === '.' || prev2.v === '?.') ? prev.v : null;
        top.assign = { prop, name: prev.t === 'id' ? prev.v : null, k };
        const nx = toks[k + 1], nx2 = toks[k + 2];   // 別名：LRAI.SOURCE_REASON = SRC_REASON;
        if (prop && nx && nx.t === 'id' && nx2 && (nx2.v === ';' || nx2.v === ',')) ctx.aliases.push([prop, nx.v]);
      }
      if (COMP.has(t.v)) {
        if (prev && prev.t === 'id') compared.add(prev.v);
        let j = k + 1; while (toks[j] && toks[j].t === 'id' && toks[j + 1] && toks[j + 1].v === '.' && toks[j + 2] && toks[j + 2].t === 'id') j += 2;
        if (toks[j] && toks[j].t === 'id') compared.add(toks[j].v);
      }
      continue;
    }
    if (t.t === 'id') {
      const nx = toks[k + 1], nx2 = toks[k + 2];
      if (nx && nx.v === '.' && nx2 && ['test', 'includes', 'has', 'startsWith', 'indexOf'].includes(nx2.v)) compared.add(t.v);
      const top = stack[stack.length - 1];
      if (top.ch === '(' && top.callee && LOGIC_METHODS.has(top.callee.slice(1)) && top.callee[0] === '.' && top.argIdx === 0) compared.add(t.v);
      continue;
    }
    if (!(t.t === 'str' || t.t === 'tmpl' || t.t === 'regex')) continue;
    const top = stack[stack.length - 1];
    if (!isCJKTok(t)) continue;
    const nxt = nextOf(k);
    const it = { file, line: t.line, kind: t.t, text: t.t === 'regex' ? t.src : t.v, src: t.src || t.v, vars: !!t.vars, logic: [], cands: [], sink: null, type: null };
    if (top.lits) top.lits.push(it);
    // ---- 判斷位置 ----
    if ((prev && COMP.has(prev.v)) || (nxt && COMP.has(nxt.v))) it.logic.push('比較 ===／!==');
    if (prev && prev.v === 'case') it.logic.push('switch case');
    if (top.ch === '(' && top.callee && top.callee[0] === '.' && LOGIC_METHODS.has(top.callee.slice(1)) && top.argIdx === 0 && !(top.callee === '.get' && top.recv !== 'map')) {
      if (!['.replace', '.replaceAll', '.split'].includes(top.callee) || t.t === 'regex') it.logic.push(`${top.callee}()`);
    }
    if (top.ch === '{' && top.obj && nxt && nxt.v === ':' && prev && (prev.v === '{' || prev.v === ',')) it.logic.push('物件鍵');
    if (top.ch === '[' && prev && prev.v === '[' && nxt && nxt.v === ']' && prev2 && (prev2.t === 'id' || prev2.v === ')' || prev2.v === ']')) it.logic.push('物件索引 obj[中文]');
    if (nxt && nxt.t === 'id' && nxt.v === 'in') it.logic.push('in 運算');
    if (t.t === 'regex') it.logic.push('正規式');
    if (nxt && nxt.v === '.' && toks[(nxt === toks[k + 1] ? k + 2 : toks.indexOf(nxt) + 1)] && ['test', 'includes', 'startsWith', 'endsWith', 'indexOf', 'match'].includes(toks[toks.indexOf(nxt) + 1].v) && t.t !== 'regex') it.logic.push(`字串.${toks[toks.indexOf(nxt) + 1].v}()`);
    // ---- 去向（顯示在哪裡）----
    let logCall = false, sink = null;
    for (let s = stack.length - 1; s >= 0; s--) {
      const f = stack[s];
      if (f.ch === '(' && f.callee && LOG_CALLEES.has(f.callee) && (f.callee[0] !== '.' || f.recv === 'console')) { logCall = true; break; }
      if (f.ch === '(' && f.callee && LOG_CALLEES.has(f.callee) && f.callee[0] !== '.') { logCall = true; break; }
    }
    for (let s = stack.length - 1; s >= 0 && !sink; s--) {
      const f = stack[s];
      if (f.assign) sink = f.assign.prop ? { prop: f.assign.prop } : { name: f.assign.name };
      else if (f.ch === '(' && f.callee) sink = { call: f.callee, argIdx: f.argIdx, attr: f.callee === '.setAttribute' ? (toks[f.open + 1] && toks[f.open + 1].v) : null };
      else if (f.ch === '{' && !f.obj) break;
    }
    // const 名稱 = '中文'
    if (prev && prev.v === '=' && prev2 && prev2.t === 'id') it.constName = prev2.v;
    if (nxt && nxt.v === ':' && prev && (prev.v === '{' || prev.v === ',')) { /* 物件鍵本身 */ }
    else if (prev && prev.v === ':' && prev2 && prev2.t === 'id' && toks[k - 3] && (toks[k - 3].v === '{' || toks[k - 3].v === ',')) it.propName = prev2.v;
    it.sink = sink;
    if (logCall) it.type = 'log';
    else if (t.t === 'regex') it.type = 'regex';
    else if (sink && sink.prop && PROP_SINKS.has(sink.prop)) it.type = `js-prop:${sink.prop}`;
    else if (sink && sink.call === '.setAttribute' && sink.argIdx === 1) it.type = `js-attr:${sink.attr || '?'}`;
    else if (t.vars) it.type = 'template';
    else if (sink && sink.call) it.type = `js-arg:${sink.call}`;
    else it.type = 'js-other';
    if ((prev && prev.v === '+') || (nxt && nxt.v === '+')) it.concat = true;
    items.push(it);
  }
  return { items, toks, compared };
}

/* ---------------- HTML ---------------- */
const INLINE = new Set(['b', 'strong', 'i', 'em', 'a', 'code', 'small', 'br', 'kbd', 'mark', 'abbr', 'sup', 'sub', 'u', 's', 'wbr', 'img', 'svg', 'path', 'use']);
export const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
export const lineAt = (src, off) => { let l = 1; for (let i = 0; i < off; i++) if (src.charCodeAt(i) === 10) l++; return l; };

export function analyzeHTML(file, src, ctx = newCtx()) {
  const items = [];
  const stack = [];
  const re = /<!--[\s\S]*?-->|<(script|style)\b([^>]*)>([\s\S]*?)<\/\1\s*>|<\/?([a-zA-Z][\w-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*\/?>|[^<]+/g;
  let m;
  const blockOf = () => {
    for (let s = stack.length - 1; s >= 0; s--) {
      const e = stack[s];
      if (!INLINE.has(e.tag) && !(e.tag === 'span' && !e.id)) return e;
    }
    return null;
  };
  while ((m = re.exec(src))) {
    const tok = m[0];
    if (tok.startsWith('<!--')) continue;
    if (m[1]) {   // <script>／<style>
      if (m[1].toLowerCase() === 'script' && m[3] && !/\bsrc=/.test(m[2])) {
        const base = lineAt(src, m.index + tok.indexOf('>') + 1);
        const r = analyzeJS(file, m[3], base, ctx); items.push(...r.items); r.compared.forEach(c => ctx.compared.add(c));
      }
      continue;
    }
    if (m[4]) {
      const tag = m[4].toLowerCase();
      if (tok.startsWith('</')) {
        const idx = stack.map(e => e.tag).lastIndexOf(tag);
        if (idx >= 0) stack.length = idx;
        continue;
      }
      const attrs = parseAttrs(m[5]);
      const el = { tag, id: attrs.id || null, off: m.index, cls: attrs.class || '' };
      const line = lineAt(src, m.index);
      for (const [k, v] of Object.entries(attrs)) {
        if (HAN.test(v)) items.push({ file, line, kind: 'html', type: `html-attr:${k}`, text: v, logic: [], cands: [], ctx: ctxName(el, stack) });
      }
      if (!VOID.has(tag) && !tok.endsWith('/>')) stack.push(el);
      continue;
    }
    const text = tok.replace(/\s+/g, ' ').trim();
    if (!HAN.test(text)) continue;
    const blk = blockOf();
    items.push({ file, line: lineAt(src, m.index), kind: 'html', type: 'html-text', text, logic: [], cands: [], block: blk ? blk.off : -1, ctx: ctxName(blk, stack), mixed: stack.length && blk && stack[stack.length - 1] !== blk });
  }
  return { items };
}
export function parseAttrs(s) {
  const attrs = {};
  const ar = /([^\s=>/]+)(?:\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  let a; while ((a = ar.exec(s || ''))) attrs[a[1].toLowerCase()] = a[3] ?? a[4] ?? a[5] ?? '';
  return attrs;
}
function ctxName(el, stack) {
  if (!el) return '';
  if (el.id) return `#${el.id}`;
  for (let s = stack.length - 1; s >= 0; s--) if (stack[s].id) return `${el.tag} in #${stack[s].id}`;
  return el.tag;
}

/* ---------------- JSON（manifest） ---------------- */
export function analyzeJSON(file, src) {
  const items = [];
  const re = /"([^"\\]*(?:\\.[^"\\]*)*)"\s*:\s*"([^"\\]*(?:\\.[^"\\]*)*)"/g; let m;
  while ((m = re.exec(src))) if (HAN.test(m[2])) items.push({ file, line: lineAt(src, m.index), kind: 'json', type: `json:${m[1]}`, text: m[2], logic: [], cands: [] });
  return { items };
}

/* ---------------- localStorage 寫入點 ---------------- */
export function storageWrites(file, toks) {
  const out = [];
  for (let k = 0; k < toks.length; k++) {
    const t = toks[k];
    const isStore = t.t === 'id' && t.v === 'store' && toks[k + 1]?.v === '.' && toks[k + 2]?.v === 'set' && toks[k + 3]?.v === '(';
    const isLS = t.t === 'id' && /^(localStorage|ls)$/.test(t.v) && toks[k + 1]?.v === '.' && toks[k + 2]?.v === 'setItem' && toks[k + 3]?.v === '(';
    if (!isStore && !isLS) continue;
    let d = 0, j = k + 3; const args = [[]];
    for (; j < toks.length; j++) {
      const v = toks[j].v;
      if (toks[j].t === 'punct' && (v === '(' || v === '[' || v === '{')) d++;
      if (toks[j].t === 'punct' && (v === ')' || v === ']' || v === '}')) { d--; if (d === 0) break; }
      if (d === 1 && toks[j].t === 'punct' && v === ',') { args.push([]); continue; }
      if (j > k + 3) args[args.length - 1].push(toks[j]);
    }
    const keyToks = args[0];
    const key = keyToks.map(x => x.t === 'str' ? `'${x.v}'` : x.v).join(' ');
    const val = (args[1] || []).map(x => x.t === 'str' ? `'${x.v}'` : x.t === 'tmpl' ? x.src : x.v).join(' ').slice(0, 90);
    const cjk = (args[1] || []).filter(isCJKTok).map(x => x.v);
    out.push({ file, line: t.line, api: isStore ? 'store.set' : `${t.v}.setItem`, key, value: val, cjkInValue: cjk });
  }
  return out;
}

/* ---------------- 整組盤點 ---------------- */
export const isUI = it => it.type !== 'log' && it.kind !== 'regex' && !/^(data|rule|internal):/.test(it.type);

// read(f) 回傳檔案內容；回傳 null 表示檔案不存在（該檔視為沒有字串）
export function inventory(read, files = FILES) {
  const all = [], writes = [], perFile = {};
  const ctx = newCtx();   // 各檔案中參與判斷的識別字（跨檔案：例如 ai-import-parse.js 定義、app.js 比較）
  for (const f of files) {
    const src = read(f);
    if (src == null) { perFile[f] = []; continue; }
    let r;
    if (f.endsWith('.js')) { r = analyzeJS(f, src, 1, ctx); writes.push(...storageWrites(f, r.toks)); r.compared.forEach(c => ctx.compared.add(c)); }
    else if (f.endsWith('.html')) r = analyzeHTML(f, src, ctx);
    else r = analyzeJSON(f, src);
    perFile[f] = r.items; all.push(...r.items);
    // 已知「不是介面文字」的類別（依原始碼該行的內容判斷，不靠行號）
    const lines = src.split('\n');
    for (const it of r.items) {
      const L = lines[it.line - 1] || '';
      if (it.type === 'log') continue;
      if (/^const (OLD_GROUPS|OLD_GROUP_ICON) =/.test(L)) it.type = 'data:舊分類名稱（遷移比對用）';
      else if (f === 'web/app.js' && it.text === '自訂') it.type = 'data:未分類的內部 id';
      else if (f === 'web/ai-import-data.js' && /^\s*\['[A-Z]/.test(L)) it.type = 'data:語言自稱（不翻）';
      else if (f === 'worker.js') it.type = 'data:後台狀態';
      else if (it.kind !== 'regex' && /\(\?:|\\s|\[\^/.test(it.text)) it.type = 'rule:正規式片段';
      else if (it.sink && (it.sink.call === 'connectAndPlay' || it.sink.name === 'pauseSrc' || it.sink.name === 'pauseBy')) it.type = 'internal:只進診斷記錄的原因碼';
      // 只進診斷記錄的文字：遷移結果 migrationMsg（啟動後 log）、遷移中拋出的 Error 訊息（併入 migrationMsg）、gapEnd 的備註、直接推進 logLines 的分隔行
      else if (f === 'web/app.js' && it.sink && (it.sink.name === 'migrationMsg' || it.sink.call === 'Error' || it.sink.call === 'gapEnd')) it.type = 'log';
      else if (f === 'web/app.js' && /logLines\.push\(/.test(L) && it.sink && it.sink.call === '.push') it.type = 'log';
      // 「記錄」頁的即時診斷文字（?advanced=1 才看得到，與 log() 同樣只給站長看）
      else if (f === 'web/app.js' && /\$\('diag'\)\.textContent\s*=\s*$/.test(lines[it.line - 2] || '')) it.type = 'log';
    }
  }

  for (const [a, b] of ctx.aliases) if (ctx.compared.has(a)) ctx.compared.add(b);
  // 常數／屬性定義成中文，且該名稱（在任何檔案）參與判斷
  for (const it of all) {
    const nm = it.constName || it.propName;
    if (nm && ctx.compared.has(nm) && /^[A-Z_][A-Z0-9_]*$/.test(nm)) it.logic.push(`常數 ${nm} 參與判斷`);
  }
  // 候選 1：與「判斷位置」同值的其他字串（例如呼叫端傳入 connectAndPlay('手動播放')）
  const logicVals = new Map();
  for (const it of all) if (it.logic.length && it.kind !== 'regex' && it.kind !== 'html') logicVals.set(it.text, `${it.file}:${it.line}`);
  for (const it of all) if (!it.logic.length && it.kind !== 'html' && logicVals.has(it.text)) it.cands.push(`同值字串在 ${logicVals.get(it.text)} 參與判斷`);
  // 候選 2：會被同檔案的中文正規式比中的字串（例如 /^超過單次上限/.test(reason)）
  const allRegs = [];
  for (const f of files) {
    const regs = perFile[f].filter(x => x.kind === 'regex' && x.type !== 'log').map(x => { try { const b = x.text.slice(1, x.text.lastIndexOf('/')); return { re: new RegExp(b, x.text.slice(x.text.lastIndexOf('/') + 1).replace('g', '')), at: x.line, b }; } catch { return null; } }).filter(Boolean);
    allRegs.push(...regs.filter(r => r.b.startsWith('^') && HAN.test(r.b.slice(0, 4))).map(r => ({ ...r, f })));
  }
  for (const f of files) {
    for (const it of perFile[f]) {
      if (it.kind === 'regex' || it.kind === 'html' || it.type === 'log' || it.logic.length) continue;
      const s = it.text.replace(/\$\{…\}/g, '1');
      for (const r of allRegs) if (r.re.test(s)) { it.cands.push(`被 ${r.f}:${r.at} 的正規式比中`); break; }
    }
  }
  const logicItems = all.filter(it => it.logic.length || it.cands.length);
  return { all, writes, perFile, logicItems };
}
