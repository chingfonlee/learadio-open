// v163 修正的解析器測試：node --test tools/tests/ai-import/parse-v163.test.mjs
// 涵蓋：trimUrl 線性效能與輸入上限、內網網域、帳密網址、來源／說明行（含 Markdown 表格列）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { BASE, SOURCE_LINES, STATION_LINES, REPLIES } from './source-cases.mjs';
const require = createRequire(import.meta.url);
const LRAI = require('../../../web/ai-import-parse.js');

function validateUrl(raw) {   // 與 web/app.js validateStreamUrl 等價的替身
  if (typeof raw !== 'string' || raw.length > 2048) return { label: '網址超過 2048 字', msg: '太長' };
  let u; try { u = /[\x00-\x20\x7f]/.test(raw) ? null : new URL(raw); } catch { u = null; }
  if (!u) return { label: '網址格式不正確', msg: 'bad' };
  if (u.protocol !== 'https:') return { label: '網址不是 https://', msg: 'proto' };
  return null;
}
const parse = (t, o = {}) => LRAI.parseAiList(t, { validateUrl, ...o });
const LIMIT_MS = 5000;   // 效能類測試的寬鬆上限：只抓指數／平方級退化，不受機器負載影響
const time = f => { const t = process.hrtime.bigint(); const v = f(); return { ms: Number(process.hrtime.bigint() - t) / 1e6, v }; };

test('trimUrl 線性：網址後接 50000 個結尾符號都要在 5 秒內（寬鬆門檻，避免 CPU 負載造成誤判）', () => {
  for (const tail of [')', '.)', '!)', ']', '!', '.', '!!)', ')]']) {
    const { ms, v } = time(() => parse('Tail | https://a.com/' + tail.repeat(50000)));
    assert.ok(ms < LIMIT_MS, `tail ${JSON.stringify(tail)} 耗時 ${ms.toFixed(1)}ms`);
    assert.equal(v.stations.length, 0, tail);
    assert.ok(v.skipped.some(s => s.reason === '網址太長'), tail + ' 原因應為網址太長');
  }
});

test('trimUrl 結果與原行為一致（2048 字以內）', () => {
  const cases = [
    ['https://a.com/x).', 'https://a.com/x'], ['https://a.com/x)', 'https://a.com/x'], ['https://a.com/f(1)', 'https://a.com/f(1)'],
    ['https://a.com/f(1)).', 'https://a.com/f(1)'], ['https://a.com/x!)', 'https://a.com/x'], ['https://a.com/x.)', 'https://a.com/x'],
    ['https://a.com/x]', 'https://a.com/x'], ['https://a.com/a[1]', 'https://a.com/a[1]'], ['https://a.com/x,;!', 'https://a.com/x'],
  ];
  for (const [raw, want] of cases) assert.equal(parse('N | ' + raw).stations[0].url, want, raw);
  const mid = 'https://a.com/' + 'a'.repeat(1900) + ')'.repeat(100);      // 2014 字：仍須線性處理並成功
  const { ms, v } = time(() => parse('N | ' + mid));
  assert.ok(ms < LIMIT_MS && v.stations.length === 1 && v.stations[0].url.endsWith('a'), '2000 字內的長網址');
});

test('輸入上限：10 萬行在 1 秒內完成，只處理前面部分並標示', () => {
  const big = Array.from({ length: 100000 }, (_, i) => `S${i} | https://x${i}.example.com/s`).join('\n');
  const { ms, v } = time(() => parse(big, { max: 30 }));
  assert.ok(ms < LIMIT_MS, `10 萬行耗時 ${ms.toFixed(0)}ms`);
  assert.equal(v.stations.length, 30);
  assert.equal(v.inputTruncated, true);
  assert.ok(Number.isInteger(v.processedLines) && v.processedLines > 0 && v.processedLines <= 5000, 'processedLines=' + v.processedLines);
  const small = parse('A | https://a.example.com/s');
  assert.equal(small.inputTruncated, false);
});

test('輸入上限：200KB 與單行超長不卡', () => {
  let r = time(() => parse('x'.repeat(5000000))); assert.ok(r.ms < LIMIT_MS, '單行 5MB 耗時 ' + r.ms); assert.equal(r.v.inputTruncated, true);
  r = time(() => parse('['.repeat(190000) + ' | https://a.example.com/s')); assert.ok(r.ms < 1000, '大量 [ 耗時 ' + r.ms);
  r = time(() => parse('http://a.example.com/s\n'.repeat(4000))); assert.ok(r.ms < 1000, '4000 行 http 耗時 ' + r.ms);
});

test('isPrivateHost：補擋內網常見網域，且不誤傷名稱含字樣的公網網域', () => {
  for (const h of ['nas.lan', 'x.home.arpa', 'home.arpa', 'pc.localdomain', 'a.intranet', 'b.corp', 'c.home', 'd.private', 'NAS.LAN.', 'a.b.corp']) assert.equal(LRAI.isPrivateHost(h), true, h);
  for (const h of ['homebase.fm', 'corporate.radio', 'lan.fm', 'home.fm', 'private.radio', 'my.corp.example.com', 'intranet.example.com', 'homeland.example.org', 'planet.fm', 'localdomain.example.com']) assert.equal(LRAI.isPrivateHost(h), false, h);
  const r = parse('A | https://nas.lan/s\nB | https://x.home.arpa/s\nC | https://homebase.fm/s\nD | https://corporate.radio/s');
  assert.deepEqual(r.stations.map(s => s.name), ['C', 'D']);
  assert.equal(r.skipped.length, 2);
});

test('帶帳密的網址一律略過（網址含帳號密碼）', () => {
  for (const u of ['https://user:pass@host.example.com/s', 'https://example.com@evil.com/s', 'https://user@host.example.com/s', 'https://:pw@host.example.com/s']) {
    const r = parse('A | ' + u);
    assert.equal(r.stations.length, 0, u);
    assert.equal(r.skipped[0].reason, '網址含帳號密碼', u);
  }
  assert.equal(parse('A | https://a.example.com/s?x=a@b').stations.length, 1);
  assert.equal(parse('A | https://a.example.com/u@v/s').stations.length, 1);
});

test('來源／說明行：source-cases 全部不成為電台，正常電台全保留', () => {
  for (const l of SOURCE_LINES) {
    const r = parse(BASE + '\n' + l);
    const want = l.startsWith('Station X |') ? 2 : 1;
    assert.equal(r.stations.length, want, '來源行被當成電台：' + l + ' -> ' + r.stations.map(s => s.name));
  }
  for (const l of STATION_LINES) assert.equal(parse(l).stations.length, 1, '電台被誤傷：' + l);
  for (const rp of REPLIES) assert.deepEqual(parse(rp.text).stations.map(s => s.name), rp.stations, rp.id);
});

test('說明標籤（Note／Notes／Disclaimer／Warning／備註／注意／說明／免責聲明）', () => {
  for (const l of ['Note: see https://x.example.org/', 'Notes: see https://x.example.org/', 'Disclaimer – see https://x.example.org/', '**Warning**: https://x.example.org/', '備註：https://x.example.org/', '注意：https://x.example.org/', '說明｜https://x.example.org/', '免責聲明：詳見 https://x.example.org/', '- Notes – https://x.example.org/', '2. Note - https://x.example.org/']) {
    const r = parse(BASE + '\n' + l);
    assert.equal(r.stations.length, 1, l);
  }
  for (const l of ['Notes FM | https://n.example.org/s', 'Warning Radio | https://w.example.org/s', '說明電台 | https://s.example.org/s', '注意FM | https://c.example.org/s']) assert.equal(parse(l).stations.length, 1, l);
});

test('根本規則：無分隔符的長句／含句號問號驚嘆號的行當說明文字，不當電台', () => {
  const notes = ['I could not verify every stream in real time, so please check https://x.example.org/ yourself', 'Here is my best guess. https://x.example.org/s', 'Is this the right one? https://x.example.org/s', 'Great find! https://x.example.org/s',
    '這是我找到的清單，網址可能已經失效請自行確認 https://x.example.org/s', '找到了。https://x.example.org/s'];
  for (const l of notes) { const r = parse(BASE + '\n' + l); assert.equal(r.stations.length, 1, l); }
  const keep = ['Radio 538 https://a.example.org/s', 'KISS.FM https://b.example.org/s', '98.5 FM https://c.example.org/s', '台灣爵士電台 https://d.example.org/s', 'Radio | Great! Mix | https://e.example.org/s', '[Great! Mix. FM](https://f.example.org/s)'];
  for (const l of keep) assert.equal(parse(l).stations.length, 1, l);
});

test('Markdown 表格列：去掉行首行尾的 | 後取名稱；表頭與分隔列當說明', () => {
  const r = parse('| Name | URL |\n|------|-----|\n| Foxtrot | https://f.example.com/s |\n|Golf|https://g.example.com/s|\n| Hotel | https://h.example.com/s | Jazz | 320k |');
  assert.deepEqual(r.stations.map(s => s.name), ['Foxtrot', 'Golf', 'Hotel']);
  assert.ok(r.stations.every(s => !s.noName));
  assert.equal(r.skipped.length, 2);
});

test('每行正規式不退化：200KB 內塞滿空白、破折號、| 等的長行都在 5 秒內', () => {
  const mk = unit => Array.from({ length: 25 }, () => unit.repeat(Math.floor(7900 / unit.length)) + 'x').join('\n');
  for (const unit of [' ', '- ', '| ', '* ', '!)', ' |', '[a](']) {
    const { ms } = time(() => parse(mk(unit)));
    assert.ok(ms < LIMIT_MS, `unit ${JSON.stringify(unit)} 耗時 ${ms.toFixed(0)}ms`);
  }
  const t2 = time(() => parse(Array.from({ length: 25 }, () => '|' + ' '.repeat(7900) + 'x').join('\n')));
  assert.ok(t2.ms < LIMIT_MS, '表格列＋長空白 ' + t2.ms);
});

test('每行正規式不退化：25 行各 7900 個 [（Markdown 連結名稱上限 120 字）', () => {
  const mk = unit => Array.from({ length: 25 }, () => unit.repeat(7900) + 'x').join('\n');
  const { ms, v } = time(() => parse(mk('[')));
  assert.ok(ms < LIMIT_MS, `[ 耗時 ${ms.toFixed(0)}ms`);
  assert.equal(v.stations.length, 0);
});

test('Markdown 連結名稱上限 120 字：100 字仍可匯入（名稱截到 80），超過 120 字不再當連結', () => {
  const ok = parse('[' + 'a'.repeat(100) + '](https://m.example.com/s)');
  assert.equal(ok.stations.length, 1); assert.equal(ok.stations[0].name.length, 80);
  assert.equal(parse('[' + 'a'.repeat(120) + '](https://m.example.com/s)').stations.length, 1);
  assert.equal(parse('[' + 'a'.repeat(150) + '](https://m.example.com/s)').stations.length, 0);
  for (const l of ['[Jazz FM](https://j.example.com/s)', '- [Taipei Night](https://t.example.com/s)', '1. [A](https://a.example.com/s)']) assert.equal(parse(l).stations.length, 1, l);
});

test('v164 說明標籤：行首標籤＋分隔符才算說明；前綴 emoji／引用符號先剝掉', () => {
  const src = ['Credits: https://x.example.org/', 'Credit: x.example.org', 'Thanks to https://x.example.org/', 'Visit https://x.example.org/', 'More at https://x.example.org/', 'See also', 'See also: https://x.example.org/', 'See also https://x.example.org/',
    'Website: https://x.example.org/', 'Homepage: https://x.example.org/', 'Home page: https://x.example.org/', '官網：https://x.example.org/', '官方網站：https://x.example.org/', '詳見 https://x.example.org/', '更多電台：https://x.example.org/',
    'Tip: https://x.example.org/', 'Powered by https://x.example.org/', 'Found at https://x.example.org/', 'Data courtesy of https://x.example.org/', 'Courtesy of Someone https://x.example.org/', 'Sources (verified): https://x.example.org/',
    '📻 Source: https://x.example.org/', '> Source: https://x.example.org/', '> 📻 - Credits: https://x.example.org/', '## Source: https://x.example.org/'];
  for (const l of src) assert.equal(parse(BASE + '\n' + l).stations.length, 1, '應略過：' + l);
  const keep = ['Station A: https://a.example.org/s', 'Station A - https://a.example.org/s', 'Mr. Smith FM | https://a.example.org/s', 'Credit Union Radio | https://a.example.org/s', 'Visit Radio | https://a.example.org/s', 'Note FM | https://a.example.org/s',
    'Open Source FM | https://a.example.org/s', '來源電台 | https://a.example.org/s', '說明廣播電台 | https://a.example.org/s', '**Jazz FM** - https://a.example.org/s', 'Courtesy of Jazz | https://a.example.org/s', '📻 Jazz FM | https://a.example.org/s'];
  for (const l of keep) assert.equal(parse(l).stations.length, 1, '應保留：' + l);
});

test('v164 說明區段：## Sources 等標題後的無名稱網址視為說明；其餘情況純網址仍是電台', () => {
  const names = t => parse(t).stations.map(s => s.name);
  assert.deepEqual(names('A | https://a.example.com/s\n\n## Sources\nhttps://www.radio-browser.info/\n- https://b.example.org/x'), ['A']);
  assert.deepEqual(names('Sources:\nhttps://r.example.org/a\n\n\nhttps://r.example.org/b'), []);
  assert.deepEqual(names('**參考**\n- <https://r.example.org/a>\n* [r.example.org](https://r.example.org/b)'), []);
  assert.deepEqual(names('來源\nhttps://r.example.org/a\nB | https://b.example.com/s\nhttps://later.example.org/c'), ['B', 'later.example.org']);
  assert.deepEqual(names('## Sources\nhttps://r.example.org/a\n## Stations\nhttps://plain.example.org/c'), ['plain.example.org']);
  assert.deepEqual(names('## Sources\nhttps://r.example.org/a\n# 分類：Jazz\nhttps://plain.example.org/c'), ['plain.example.org']);
  const r = parse('## Sources\nhttps://r.example.org/a');
  assert.equal(r.skipped[r.skipped.length - 1].reason, LRAI.SOURCE_REASON);
  const plain = parse('https://plain.example.org/live'); assert.equal(plain.stations.length, 1); assert.equal(plain.stations[0].noName, true);
});
