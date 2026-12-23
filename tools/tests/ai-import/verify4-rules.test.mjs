// 獨立驗證（第四輪，v164）：說明行規則試探（純 Node，不需瀏覽器）。node tools/tests/ai-import/verify4-rules.test.mjs
// 案例全部由驗證者新寫（不重用實作者的 source-cases.mjs）。
// 分類：st＝應為電台（被略過＝「誤傷正常電台」，嚴重，計入失敗）；note＝應為說明（被當電台＝「漏判」，較輕，只列資訊）。
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const LRAI = createRequire(import.meta.url)(path.join(here, '..', '..', '..', 'web', 'ai-import-parse.js'));
const S = 'https://s.example.com/live', X = 'https://x.example.org';
const opt = { validateUrl: u => /^https:/.test(u) ? null : { label: 'x' } };
let fail = 0, pass = 0, miss = [];
const parse = t => LRAI.parseAiList(t, opt);

// ---- 單行案例：[行, 'st'|'note', 期望電台名稱（st 時）] ----
const L = [
  // 標籤字樣開頭的合法電台（嚴重）
  ['Website Radio | ' + S, 'st'], ['Credits FM | ' + S, 'st'], ['Tip Top Radio | ' + S, 'st'], ['Visit Paris Radio | ' + S, 'st'],
  ['Powered by Jazz | ' + S, 'st'], ['Thanks FM | ' + S, 'st'], ['Homepage Radio | ' + S, 'st'], ['官網電台 | ' + S, 'st'],
  ['詳見電台 | ' + S, 'st'], ['更多音樂 | ' + S, 'st'], ['See Also Radio | ' + S, 'st'], ['Courtesy FM | ' + S, 'st'], ['Found Sounds | ' + S, 'st'],
  ['來源電台 | ' + S, 'st'], ['參考電台 | ' + S, 'st'], ['官方電台 | ' + S, 'st'], ['Jazz (Live) | ' + S, 'st'], ['Radio 1 (BBC): ' + S, 'st'],
  ['Thanks to Jazz | ' + S, 'st'], ['Visit Radio | ' + S, 'st'], ['More Music FM | ' + S, 'st'], ['More at Eight | ' + S, 'st'],
  ['Found at Sea Radio | ' + S, 'st'], ['Notes From Underground | ' + S, 'st'], ['Reference Point FM | ' + S, 'st'], ['Links FM | ' + S, 'st'],
  ['Resources Radio | ' + S, 'st'], ['Updated Hits | ' + S, 'st'], ['Learn More Radio | ' + S, 'st'], ['Last Check FM | ' + S, 'st'], ['Reference List FM | ' + S, 'st'], ['Please Verify Radio | ' + S, 'st'], ['Note That Radio | ' + S, 'st'], ['Information FM | ' + S, 'st'], ['以上電台 | ' + S, 'st'], ['Last Call Radio | ' + S, 'st'], ['Disclaimer FM | ' + S, 'st'],
  ['Tips & Tricks Radio | ' + S, 'st'], ['Homepage FM: ' + S, 'st'], ['Credit Suisse Jazz | ' + S, 'st'], ['Website 101 | ' + S, 'st'],
  ['官方網站電台 | ' + S, 'st'], ['說明書電台 | ' + S, 'st'], ['注意力 FM | ' + S, 'st'], ['備註 FM | ' + S, 'st'], ['免責 Radio | ' + S, 'st'],
  ['Radio Paradise: ' + S, 'st'], ['**Website Radio** | ' + S, 'st'], ['- Credits FM | ' + S, 'st'], ['1. Visit Paris Radio | ' + S, 'st'],
  ['  Homepage Radio | ' + S, 'st'], ['｜Homepage Radio ｜ ' + S, '?'], ['Homepage Radio ｜ ' + S, 'st'], ['爵士：夜 | ' + S, 'st'],
  ['> Jazz FM | ' + S, 'st'], ['# Jazz FM | ' + S, '?'], ['Tip Top Radio: ' + S, 'st'], ['Visit Paris Radio - ' + S, 'st'], ['Credits FM – ' + S, 'st'],
  ['Powered by Jazz: ' + S, '?'], ['Via Appia FM | ' + S, 'st'], ['Data From Mars | ' + S, 'st'], ['Source Code Radio | ' + S, 'st'], ['Reference Desk FM | ' + S, 'st'],
  // 說明行（漏判＝較輕）
  ['Sources used: radio-browser.info, ' + X, 'note'], ['Links: ' + X, 'note'], ['Link: ' + X, 'note'], ['Resources: ' + X, 'note'], ['Further reading: ' + X, 'note'],
  ['Disclaimer: stream URLs may change, see ' + X, 'note'], ['Note that streams change, see ' + X, 'note'], ['Last checked: 2025-01-01 ' + X, 'note'],
  ['Updated: Jan 2025 — ' + X, 'note'], ['Reference list: ' + X, 'note'], ['References: [1] ' + X, 'note'], ['Please verify at ' + X, 'note'],
  ['Hope this helps! ' + X, 'note'], ['Stream list courtesy of ' + X, 'note'], ['Information from ' + X, 'note'], ['For more stations, visit ' + X, 'note'],
  ['Check ' + X + ' for updates', 'note'], ['(Source: ' + X + ')', 'note'], ['[Source](' + X + ')', 'note'], ['來源：' + X, 'note'], ['參考資料：' + X, 'note'],
  ['以上資料來自 ' + X, 'note'], ['備註：網址可能變動 ' + X, 'note'], ['Verified on 2025-03-01 via ' + X, 'note'], ['Updated 2025-03-01: ' + X, 'note'],
  ['Last updated: ' + X, 'note'], ['Data: ' + X, '?'], ['Directory: ' + X, '?'], ['Check: ' + X, '?'], ['More: ' + X, '?'], ['Tip - ' + X, '?'], ['Reference – ' + X, '?'],
];
for (const [line, exp] of L) {
  const r = parse(line), st = r.stations.length === 1;
  const d = st ? `電台「${r.stations[0].name}」` : `略過（${(r.skipped[0] || {}).reason || '?'}）`;
  if (exp === 'st') { if (!st) { fail++; console.log(`  失敗（誤傷正常電台，嚴重） ${JSON.stringify(line)} -> ${d}`); } else pass++; }
  else if (exp === 'note') { if (st) { miss.push(line); fail++; console.log(`  失敗（說明行漏判，v165 起為正式斷言） ${JSON.stringify(line)} -> ${d}`); } else pass++; }
  else console.log(`  判斷性 ${JSON.stringify(line)} -> ${d}`);
}
console.log(`單行案例 ${L.length} 種；通過 ${pass}；誤傷 ${fail}；漏判 ${miss.length}`);

// ---- 多行／區段案例：[名稱, 輸入, 期望電台名稱陣列] ----
const M = [
  ['## Sources 後緊接 Real FM', '## Sources\nReal FM | ' + S, ['Real FM']],
  ['Sources: 後緊接 Real FM', 'Sources:\nReal FM | ' + S, ['Real FM']],
  ['Sources 區夾網址行再接電台', '## Sources\n- ' + X + '\n- https://y.example.org\nReal FM | ' + S, ['Real FM']],
  ['Sources 與 Stations 交錯', '## Stations\nA FM | ' + S + '/a\n## Sources\n- ' + X + '\n## Stations\nB FM | ' + S + '/b\n## Notes\nNote: x ' + X + '\nC FM | ' + S + '/c', ['A FM', 'B FM', 'C FM']],
  ['來源區後接電台', '來源：\n' + X + '\n台灣電台 | ' + S, ['台灣電台']],
  ['空白行與縮排', '\n   \n    Sources: ' + X + '\n\n\t\tReal FM | ' + S + '\n', ['Real FM']],
  ['全形標點', '來源：' + X + '\n爵士電台｜' + S + '/j\n新聞台：' + S + '/n', ['爵士電台', '新聞台']],
  ['Reference list 標題後電台', 'Reference list\nReal FM | ' + S, ['Real FM']],
  ['Further reading 區後電台', 'Further reading:\n- ' + X + '\nReal FM | ' + S, ['Real FM']],
  ['Disclaimer 區段後電台', 'Disclaimer\nStreams may change.\nReal FM | ' + S, ['Real FM']],
  ['說明與電台同行下一行', 'Note that streams change.\nReal FM | ' + S + '\nLast checked: today ' + X, ['Real FM']],
  ['表格', '| Name | URL |\n|---|---|\n| Real FM | ' + S + ' |\n| Source | ' + X + ' |', ['Real FM']],
  ['程式碼區塊含 Sources', '```\nReal FM | ' + S + '\nSources: ' + X + '\n```', ['Real FM']],
  ['Markdown 連結電台', '- [Credits FM](' + S + ') - great\n- [Source](' + X + ')', ['Credits FM']],
  ['粗體標籤', '**Sources:** ' + X + '\n**Real FM** | ' + S, ['Real FM']],
  ['Courtesy of 行與 Courtesy FM', 'Courtesy of ' + X + '\nCourtesy FM | ' + S, ['Courtesy FM']],
  ['Notes 區後的電台含說明字樣名稱', 'Notes:\nWebsite Radio | ' + S, ['Website Radio']],
  ['## Credits 區後 Credits FM', '## Credits\nCredits FM | ' + S, ['Credits FM']],
  ['空 Sources 後 Tip Top', 'Sources:\n\nTip Top Radio | ' + S, ['Tip Top Radio']],
  ['Sources 區內 Name: url 形式的電台', 'Sources:\nStation Z: ' + S, ['Station Z']],
];
let mf = 0;
for (const [n, t, want] of M) {
  const got = parse(t).stations.map(s => s.name), ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) { mf++; if (!/^(說明與電台同行下一行|Sources 區內 Name: url)/.test(n)) fail++; console.log(`  ${/^(說明與電台同行下一行|Sources 區內 Name: url)/.test(n) ? '偏差（較輕，不計失敗）' : '失敗'} ${n}：得到 ${JSON.stringify(got)}，預期 ${JSON.stringify(want)}`); } else pass++;
}
console.log(`多行案例 ${M.length} 種；偏差 ${mf}`);

// ---- 5 種真實風格完整回覆 ----
const R = [
  ['ChatGPT', `Sure! Here are some jazz stations that should work in a browser:\n\n1. **Jazz24** | https://s.example.com/jazz24\n2. **Smooth Jazz Florida** | https://s.example.com/sjf\n3. **Credits FM** | https://s.example.com/cr\n\n**Notes:**\n- Streams can change without notice.\n- Always verify at https://www.radio-browser.info\n\nSources used: Radio Browser, community lists\nSource: radio-browser.info`, ['Jazz24', 'Smooth Jazz Florida', 'Credits FM']],
  ['Claude', "I couldn't verify these live, so treat them as candidates:\n\n```\n# 分類：爵士\nJazz24 | https://s.example.com/jazz24\nWebsite Radio | https://s.example.com/web\n```\n\nNote that I can't test URLs. Please check each one.\nSource: Radio Browser", ['Jazz24', 'Website Radio']],
  ['Gemini', "Here is a list of stations:\n\n* **Jazz FM** - [Listen](https://s.example.com/jazzfm)\n* [Radio Swiss Jazz](https://s.example.com/swiss)\n* [Visit Paris Radio](https://s.example.com/paris)\n\nReferences:\n[1] https://www.radio-browser.info\n[2] https://example.org/list\n\nLast updated: today", ['Jazz FM', 'Radio Swiss Jazz', 'Visit Paris Radio']],
  ['Copilot', "Here you go:\n\n| Station | Stream |\n|---|---|\n| Jazz24 | https://s.example.com/jazz24 |\n| Tip Top Radio | https://s.example.com/tip |\n\nLearn more:\n1. https://www.radio-browser.info\n2. https://example.org/about\n\nLet me know if you want more!", ['Jazz24', 'Tip Top Radio']],
  ['繁中風格', "好的，以下是為您找到的爵士電台：\n\n1. 台北爵士電台｜https://s.example.com/tp\n2. 來源電台｜https://s.example.com/src\n3. 官方電台：https://s.example.com/off\n\n備註：以上網址僅供參考，可能隨時變動。\n資料來源：Radio Browser（https://www.radio-browser.info）\n參考資料：https://example.org/list\n詳見 https://example.org/more\n祝您聆聽愉快！", ['台北爵士電台', '來源電台', '官方電台']],
];
for (const [n, t, want] of R) {
  const r = parse(t), got = r.stations.map(s => s.name), ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`  ${ok ? '通過' : '偏差'} ${n} 回覆：電台 ${JSON.stringify(got)}；略過 ${r.skipped.length}（${r.skipped.map(s => s.line.slice(0, 18) + '→' + s.reason).join('；')}）`);
}
console.log(`\n誤傷／偏差失敗 ${fail}；漏判 ${miss.length}`);
process.exit(fail ? 1 : 0);
