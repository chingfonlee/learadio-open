// 主畫面版空清單提示：node tools/tests/behavior/standalone-hint.test.mjs
// 只在「主畫面（standalone）且沒有任何電台」時顯示；有電台或在一般 Safari 分頁不顯示；繁中／英文／捷克語都有字。
import { setup } from './lib.mjs';

const { ok, eq, scenario, done } = await setup('主畫面版空清單提示');
const standalone = () => Object.defineProperty(navigator, 'standalone', { configurable: true, get: () => true });
const hint = p => p.evaluate(() => { const e = document.getElementById('emptyStandalone'); return { shown: !e.hidden && e.getClientRects().length > 0, text: e.textContent.trim() }; });
const KEY = { 'zh-Hant': '各自獨立', en: 'separate from Safari', cs: 'oddělená od Safari' };

const texts = {};
for (const lang of Object.keys(KEY)) {
  await scenario(`${lang}：standalone＋無電台`, { lang, stations: [], init: standalone }, async p => {
    const h = await hint(p);
    ok(h.shown, '顯示提示');
    ok(h.text.includes(KEY[lang]), '字串是該語言的');
    texts[lang] = h.text;
  });
}
ok(new Set(Object.values(texts)).size === 3, '三種語言的字串各不相同');
await scenario('standalone＋有電台', { init: standalone }, async p => eq((await hint(p)).shown, false, '有電台不顯示'));
await scenario('一般分頁＋無電台', { stations: [] }, async p => eq((await hint(p)).shown, false, '非主畫面不顯示'));
await done();
