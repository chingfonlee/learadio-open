// 分類圖示的唸讀名稱與 AI 選單地區／類型：node tools/tests/behavior/icons-ai-menu.test.mjs
import { setup, openAiPreview } from './lib.mjs';

const { ok, eq, scenario, done } = await setup('圖示名稱與 AI 選單');
const CJK = /[一-鿿]/;
const ANY_CS = (await import('node:module')).createRequire(import.meta.url)('../../../web/i18n.js').STR.cs['aiImport.lang.any'];   // 「不限」的捷克語：讀字串表
const SAMPLE = { 'zh-Hant': { guitar: '吉他', tv: '電視' }, en: { guitar: 'Guitar', tv: 'TV' }, cs: { guitar: 'Kytara', tv: 'Televize' } };   // cs：捷克語（拉丁字母，名稱不含中文、首字大寫）

async function checkIcons(p, sel, lang, where) {
  const { keys, labels } = await p.evaluate(sel => ({ keys: Object.keys(CG_ICONS), labels: [...document.querySelectorAll(sel + ' button')].map(b => b.getAttribute('aria-label')) }), sel);
  eq(labels.length, keys.length, `${where}：圖示數量`);
  const bad = keys.map((k, i) => [k, labels[i]]).filter(([k, l]) => !l || l === k || l.startsWith('icon.') || (lang !== 'zh-Hant' ? CJK.test(l) || !/^\p{Lu}/u.test(l) : !CJK.test(l)));
  eq(bad, [], `${where}：每個名稱都是翻譯、不是鍵名`);
  eq(labels.filter((l, i) => labels.indexOf(l) !== i), [], `${where}：名稱彼此不重複`);
  for (const [k, v] of Object.entries(SAMPLE[lang])) eq(labels[keys.indexOf(k)], v, `${where}：${k}`);
}

for (const lang of ['zh-Hant', 'en', 'cs']) {
  await scenario(`3a ${lang} 新增與編輯分類`, { lang }, async p => {
    await p.click('#btnSettings'); await p.click('#btnGroupPick'); await p.click('#btnCgAdd');
    await checkIcons(p, '#cgIcons', lang, '新增分類');
    await p.click('#cgIcons button:nth-child(2)');
    await checkIcons(p, '#cgIcons', lang, '點選圖示重畫後');
    await p.click('#btnCgCancel');
    await p.evaluate(() => { if (!document.getElementById('dlgGroupPick').open) { renderGroupPick(); document.getElementById('dlgGroupPick').showModal(); } });
    await p.click('#groupPickList .textbtn');
    await checkIcons(p, '#cgIcons', lang, '編輯分類');
  });
  await scenario(`3b ${lang} AI 匯入預覽的新分類`, { lang }, async p => {
    await openAiPreview(p, 'New one | https://stream.test/new1.wav');
    await p.selectOption('#impCat', '@new');
    await checkIcons(p, '#impCatIcons', lang, '匯入預覽');
    await p.click('#impCatIcons button:nth-child(2)');
    await checkIcons(p, '#impCatIcons', lang, '匯入預覽點選後');
  });

  await scenario(`4 ${lang} AI 選單`, { lang }, async p => {
    await p.click('#btnSettings'); await p.click('#btnAiImport');
    const any = lang === 'en' ? 'Any' : lang === 'cs' ? ANY_CS : '不限';
    for (const [id, list, label] of [['aiRegion', 'REGIONS', '地區'], ['aiGenre', 'GENRES', '類型']]) {
      const d = await p.evaluate(([id, list]) => ({ want: LRAI[list], opts: [...document.querySelectorAll(`#${id} option`)].map(o => [o.value, o.textContent]) }), [id, list]);
      eq(d.opts.map(o => o[0]), d.want, `${label}：value 是英文值，順序同 LRAI.${list}`);
      eq(d.opts[0], ['Any', any], `${label}：第一項`);
      const rest = d.opts.slice(1);
      if (lang === 'en') eq(rest.filter(([v, x]) => v !== x), [], `${label}：英文介面顯示英文`);
      else if (lang === 'cs') ok(rest.every(([v, x]) => !CJK.test(x)) && rest.filter(([v, x]) => v !== x).length > rest.length / 3, `${label}：捷克語介面顯示捷克語（沒有中文，超過三分之一與英文值不同；同字如 Jazz、Rock 允許）`);
      else eq(rest.filter(([v, x]) => v === x || !CJK.test(x)), [], `${label}：中文介面顯示中文`);
      eq(new Set(d.opts.map(o => o[1])).size, d.opts.length, `${label}：顯示文字不重複`);
    }
    await p.fill('#aiQuery', 'late night radio');
    await p.selectOption('#aiRegion', 'East Asia'); await p.selectOption('#aiGenre', 'Traffic and Weather');
    let prompt = await p.inputValue('#aiPrompt');
    ok(prompt.includes('(region: East Asia; genre: Traffic and Weather)') && !CJK.test(prompt), '提示詞帶英文地區與類型、沒有中文');
    await p.selectOption('#aiRegion', 'Any'); await p.selectOption('#aiGenre', 'Any');
    prompt = await p.inputValue('#aiPrompt');
    ok(prompt.includes('request: "late night radio".') && !/region:|genre:|Any|不限/.test(prompt), '選不限時提示詞不帶地區與類型條件');
  });
}

await done();
