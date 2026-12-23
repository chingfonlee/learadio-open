// 匯入摘要用詞與留言完成句：node tools/tests/behavior/import-feedback.test.mjs
// /api/feedback 一律由 route 回假資料，只連 127.0.0.1，不會送到任何正式站。
import { setup, st, openAiPreview } from './lib.mjs';

const { ok, eq, scenario, done } = await setup('匯入摘要與留言');
const T = {
  'zh-Hant': { pre: '將匯入 ', did: '已匯入 ', preAdd: '將新增 ', didAdd: '新增 ', add: '新增', imp: '匯入 ' },
  en: { pre: 'Will import ', did: 'Imported ', preAdd: 'Will add ', didAdd: 'Added ', add: /\badd(ed)?\b/i, imp: /Will import|Imported/ },
};
const has = (s, x) => x instanceof RegExp ? x.test(s) : s.includes(x);
const file = JSON.stringify({ app: 'LeaRadio', type: 'station-list', version: 1, customGroups: [{ id: 'g_n', name: 'New', icon: 'note' }], customStations: [st('n1', 'g_n'), st('n2', 'g_n')] });
const summary = p => p.textContent('#impSummary');
async function apply(p) {
  await p.click('#btnImpGo');
  if (await p.evaluate(() => document.getElementById('dlgConfirm').open)) await p.click('#btnCfYes');
  await p.waitForSelector('#toast:not([hidden])');
  return p.evaluate(() => document.getElementById('toastText').lastChild.textContent.split('\n')[0]);   // 第一行是粗體標題
}

for (const lang of ['zh-Hant', 'en']) {
  const w = T[lang];
  for (const [kind, open] of [['清單檔', p => p.evaluate(x => startImport(x), file)], ['AI 匯入', p => openAiPreview(p, 'n1 | https://stream.test/n1.wav\nn2 | https://stream.test/n2.wav')]]) {
    await scenario(`5 ${lang} ${kind} 取代模式`, { lang }, async p => {
      await open(p);
      let s = await summary(p);
      ok(s.startsWith(w.preAdd), `合併（預設）預覽用「新增」：${s}`);
      await p.check('input[name=impMode][value=replace]');
      s = await summary(p);
      ok(s.startsWith(w.pre) && !has(s, w.add), `取代預覽用「匯入」：${s}`);
      await p.check('input[name=impMode][value=merge]');
      ok((await summary(p)).startsWith(w.preAdd), '切回合併又是「新增」');
      await p.check('input[name=impMode][value=replace]');
      s = await apply(p);
      ok(s.startsWith(w.did) && !has(s, w.add), `取代完成提示用「已匯入」：${s}`);
    });
    await scenario(`5 ${lang} ${kind} 合併模式`, { lang }, async p => {
      await open(p);
      const s = await apply(p);
      ok(s.startsWith(w.didAdd) && !has(s, w.imp), `合併完成提示仍是「新增」：${s}`);
    });
  }
}

const F = {
  'zh-Hant': { plain: '已收到你的留言。謝謝你！', num: '已收到你的留言，編號 #42。謝謝你！', word: '編號' },
  en: { plain: 'Message received. Thank you!', num: 'Message received. Reference number: #42. Thank you!', word: 'Reference' },
};
for (const lang of ['zh-Hant', 'en']) {
  const f = F[lang];
  let reply = { ok: true, id: 0 }, sent = 0;
  const route = async ctx => {
    await ctx.route('https://challenges.cloudflare.com/**', r => r.fulfill({ contentType: 'text/javascript', body: 'window.turnstile=(function(){var o;var go=function(){setTimeout(function(){o.callback("tok")},30)};return{render:function(s,x){o=x;go();return 1},reset:go}})();' }));
    await ctx.route('**/api/feedback', r => { sent++; return r.fulfill({ contentType: 'application/json', body: JSON.stringify(reply) }); });
  };
  await scenario(`6 ${lang} 留言完成句`, { lang, route }, async p => {
    const send = async (j, label) => {
      reply = j;
      await p.click('#btnSettings'); await p.click('#btnContact'); await p.waitForSelector('#dlgContact[open]');
      eq(await p.evaluate(() => [document.getElementById('ctForm').hidden, document.getElementById('ctDone').hidden]), [false, true], `${label}：開啟時是空白表單`);
      await p.fill('#ctName', '測試'); await p.fill('#ctEmail', 'a@b.cc'); await p.fill('#ctMsg', '這是測試留言內容');
      await p.waitForTimeout(150); await p.click('#btnCtSend');
      await p.waitForSelector('#ctDone:not([hidden])');
      const text = await p.evaluate(() => [...document.querySelectorAll('#ctDone p')].filter(e => e.getClientRects().length).map(e => e.textContent.replace(/\s+/g, ' ').trim()));
      await p.click('#btnCtDone');
      return text;
    };
    eq(await send({ ok: true, id: 0 }, 'id 0'), [f.plain], 'id 0：整句、無編號');
    eq(await send({ ok: true, id: 42 }, '再開'), [f.num], '有 id：顯示編號');
    eq(await send({ ok: true }, '第三次'), [f.plain], '沒有 id：整句、無編號（前一次的編號不殘留）');
    eq(sent, 3, '三次都由攔截的假回應處理');
  });
}

await done();
