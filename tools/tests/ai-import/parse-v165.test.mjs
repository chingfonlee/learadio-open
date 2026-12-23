// v165 修正的解析器測試：node --test tools/tests/ai-import/parse-v165.test.mjs
// 涵蓋：(1) 現有電台不占 30 筆額度 (2) 說明行補強與多行區段 (3) 同批重複獨立原因 (4) Markdown 泛用連結文字改用前文名稱。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const LRAI = require('../../../web/ai-import-parse.js');
const validateUrl = raw => { let u; try { u = new URL(raw); } catch { return { label: '網址格式不正確' }; } return u.protocol === 'https:' ? null : { label: '網址不是 https://' }; };
const parse = (t, o = {}) => LRAI.parseAiList(t, { validateUrl, ...o });
const S = 'https://s.example.com/live', X = 'https://x.example.org';
const N = n => Array.from({ length: n }, (_, i) => `N${i + 1} | https://n${i + 1}.example.com/s`);
const A = 'https://a.example.com/s', B = 'https://b.example.com/s';

test('(1) 現有電台不占 30 筆額度：30 新 + 第 31 筆是現有 B（freeUrls）', () => {
  const r = parse([...N(30), `乙 | ${B}`].join('\n'), { freeUrls: [A, B] });
  assert.equal(r.stations.length, 31, '31 筆：30 新 + 1 現有');
  assert.ok(r.stations.some(s => s.url === B), '現有 B 必須在結果內');
  assert.equal(r.truncated, false);
  assert.ok(!r.skipped.some(s => /上限/.test(s.reason)));
});
test('(1) 第 31 筆是現有 A、現有電台排在最前面也一樣', () => {
  let r = parse([...N(30), `甲 | ${A}`].join('\n'), { freeUrls: [A, B] });
  assert.equal(r.stations.length, 31); assert.ok(r.stations.some(s => s.url === A));
  r = parse([`乙 | ${B}`, ...N(30)].join('\n'), { freeUrls: [A, B] });
  assert.equal(r.stations.length, 31); assert.equal(r.truncated, false);
});
test('(1) 第 31 筆是新電台：仍被上限略過並標示 truncated；現有電台穿插其中不影響計數', () => {
  const r = parse([...N(15), `乙 | ${B}`, ...N(30).slice(15), 'Extra | https://extra.example.com/s'].join('\n'), { freeUrls: [A, B] });
  assert.equal(r.stations.length, 31, '30 新 + B');
  assert.equal(r.truncated, true);
  assert.equal(r.skipped.filter(s => /上限/.test(s.reason)).length, 1);
  assert.ok(!r.stations.some(s => s.name === 'Extra'));
});
test('(1) 沒給 freeUrls：行為不變（全部計入 30 筆）', () => {
  const r = parse([...N(30), `乙 | ${B}`].join('\n'));
  assert.equal(r.stations.length, 30); assert.equal(r.truncated, true);
});
test('(1) 現有電台同批重複出現：第二次是同批重複，不重複計入', () => {
  const r = parse(`甲 | ${A}\n甲2 | ${A}`, { freeUrls: [A] });
  assert.equal(r.stations.length, 1); assert.equal(r.skipped[0].reason, LRAI.DUP_REASON);
});

test('(3) 同批重複有獨立原因，existingUrls 的原因另列', () => {
  assert.ok(LRAI.DUP_REASON && LRAI.EXIST_REASON && LRAI.DUP_REASON !== LRAI.EXIST_REASON);
  const r = parse(`A | ${A}\nA2 | ${A}\nB | ${B}`, { existingUrls: [B] });
  assert.deepEqual(r.skipped.map(s => s.reason), [LRAI.DUP_REASON, LRAI.EXIST_REASON]);
  assert.ok(/重複/.test(LRAI.DUP_REASON) && /重複/.test(LRAI.EXIST_REASON));
});

test('(4) Markdown 泛用連結文字：改用前文名稱', () => {
  const cases = [
    ['* **Jazz FM** - [Listen](https://s.example.com/jazzfm)', 'Jazz FM'],
    ['- Jazz FM – [Play](https://s.example.com/a)', 'Jazz FM'],
    ['1. **Rock Radio**: [Stream](https://s.example.com/b)', 'Rock Radio'],
    ['Pop One — [Link](https://s.example.com/c)', 'Pop One'],
    ['News 24 - [Website](https://s.example.com/d)', 'News 24'],
    ['Blues FM | [Here](https://s.example.com/e)', 'Blues FM'],
    ['Soul FM - [Click here](https://s.example.com/f)', 'Soul FM'],
    ['台北爵士 - [收聽](https://s.example.com/g)', '台北爵士'],
    ['古典電台：[試聽](https://s.example.com/h)', '古典電台'],
    ['新聞台 - [連結](https://s.example.com/i)', '新聞台'],
    ['新聞台二 - [點此](https://s.example.com/j)', '新聞台二'],
    ['* **Jazz FM** - [LISTEN](https://s.example.com/k)', 'Jazz FM'],
  ];
  for (const [line, want] of cases) { const r = parse(line); assert.equal(r.stations.length, 1, line); assert.equal(r.stations[0].name, want, line); }
});
test('(4) 不誤傷：真名稱、連結前沒有名稱時維持現狀', () => {
  assert.equal(parse('[Listen Live FM](https://s.example.com/l)').stations[0].name, 'Listen Live FM');
  assert.equal(parse('* [Listen Live FM](https://s.example.com/l)').stations[0].name, 'Listen Live FM');
  assert.equal(parse('Jazz FM - [Listen Live FM](https://s.example.com/l)').stations[0].name, 'Listen Live FM');
  assert.equal(parse('[Radio Swiss Jazz](https://s.example.com/m)').stations[0].name, 'Radio Swiss Jazz');
  assert.equal(parse('[Listen](https://s.example.com/n)').stations[0].name, 'Listen');
  assert.equal(parse('* [Play](https://s.example.com/o)').stations[0].name, 'Play');
  assert.equal(parse('- **Stream** [Here](https://s.example.com/p)').stations[0].name, 'Stream');
});

test('(2) 說明行補強：各 label 與句型不成為電台（含前一行電台仍保留）', () => {
  const notes = ['Links: ' + X, 'Link: ' + X, 'Resources: ' + X, 'Reference list: ' + X, 'Last checked: 2025-01-01 ' + X, 'Updated: Jan 2025 ' + X,
    'Last updated: ' + X, 'Learn more: ' + X, 'Please verify at ' + X, 'Information from ' + X, 'Check ' + X + ' for updates', '(Source: ' + X + ')',
    'For more stations, visit ' + X, 'Verified on 2025-03-01 via ' + X, 'Stream list courtesy of ' + X, '以上資料來自 ' + X, 'Note that streams change, see ' + X,
    '- Links: ' + X, '**Resources:** ' + X, '> Learn more: ' + X, 'last checked：' + X, '（Source: ' + X + '）', 'Updated 2025-03-01: ' + X, 'Verified at 2025-03-01 using ' + X];
  for (const l of notes) assert.equal(parse('Real FM | ' + S + '\n' + l).stations.length, 1, '說明行被當電台：' + l);
});
test('(2) 正常電台不誤傷', () => {
  const sts = ['Links FM', 'Resources Radio', 'Updated Hits', 'Learn More Radio', 'Last Check FM', 'Reference List FM', 'Please Verify Radio', 'Information FM',
    'Verified Radio', 'Note That Radio', 'Check Radio', 'For More Radio', '以上電台', '(Source) FM', 'Stream List FM', 'Link Radio', 'Last Updated FM'];
  for (const n of sts) { const r = parse(`${n} | ${S}`); assert.deepEqual(r.stations.map(s => s.name), [n], n); }
  assert.deepEqual(parse('**Links FM** | ' + S).stations.map(s => s.name), ['Links FM']);
  assert.deepEqual(parse('1. Updated Hits | ' + S).stations.map(s => s.name), ['Updated Hits']);
});
test('(2) Learn more: 之後的編號／項目符號裸網址行視為說明區段', () => {
  const t = 'Real FM | ' + S + '\n\nLearn more:\n1. https://www.radio-browser.info/\n2. https://example.org/about\n- https://example.net/x\n';
  const r = parse(t);
  assert.deepEqual(r.stations.map(s => s.name), ['Real FM']);
  assert.equal(r.skipped.filter(s => s.reason === LRAI.SOURCE_REASON).length, 4);
  for (const head of ['Links:', 'Resources:', 'Reference list:', 'Learn more:']) {
    const r2 = parse(`Real FM | ${S}\n${head}\n1. https://a.example.org/1\n2) https://a.example.org/2\nB FM | https://b.example.com/s`);
    assert.deepEqual(r2.stations.map(s => s.name), ['Real FM', 'B FM'], head);
  }
});
