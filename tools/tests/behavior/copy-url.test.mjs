// 內建瀏覽器「複製網址」：node tools/tests/behavior/copy-url.test.mjs
import { setup } from './lib.mjs';

const { ok, eq, scenario, done } = await setup('複製網址');
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Line/13.0';
const init = () => {
  window.__clip = 'ok';
  Object.defineProperty(navigator, 'clipboard', { configurable: true, get: () => window.__clip === 'none' ? undefined : {
    writeText: x => window.__clip === 'reject' ? Promise.reject(new Error('denied')) : (window.__copied = x, Promise.resolve()),
  } });
};
const TXT = {
  'zh-Hant': { idle: '複製網址', done: '已複製', fail: '無法複製，請手動複製網址' },
  en: { idle: 'Copy URL', done: 'Copied', fail: 'Couldn\'t copy. Please copy the URL manually' },
};
const open = async p => {
  await p.click('#btnSettings'); await p.click('#btnInstall'); await p.waitForSelector('#dlgInstall[open]');
};
const state = p => p.evaluate(() => {
  const u = document.getElementById('instUrl');
  return { btn: document.getElementById('btnCopyUrl').textContent, url: u && !u.hidden && u.getClientRects().length ? u.textContent : '', fail: document.getElementById('instNote').classList.contains('fail') };
});
const copy = async (p, mode) => {
  await p.evaluate(m => { window.__clip = m; }, mode);
  await p.click('#btnCopyUrl'); await p.waitForTimeout(80);
};

for (const lang of ['zh-Hant', 'en']) {
  const T = TXT[lang], o = { ua: UA, init, lang, clock: true, path: '/?x=1#frag' };
  await scenario(`2a ${lang} 成功`, o, async (p, base) => {
    await open(p);
    await copy(p, 'ok');
    eq(await state(p), { btn: T.done, url: '', fail: false }, '顯示已複製、不列網址');
    eq(await p.evaluate(() => window.__copied), base + '/?x=1', '複製內容是不含 # 的網址');
    await p.clock.fastForward(1600);
    eq((await state(p)).btn, T.idle, '1.5 秒後還原');
  });
  for (const mode of ['reject', 'none']) {
    await scenario(`2b ${lang} ${mode === 'reject' ? 'writeText 被拒' : '沒有 navigator.clipboard'}`, o, async (p, base) => {
      await open(p);
      await copy(p, mode);
      eq(await state(p), { btn: T.fail, url: base + '/?x=1', fail: true }, '顯示失敗訊息並列出網址');
      const sel = await p.evaluate(() => {
        const u = document.getElementById('instUrl');
        if (!u) return null;
        getSelection().selectAllChildren(u);
        return [getComputedStyle(u).userSelect, getSelection().toString()];
      });
      eq(sel, ['text', base + '/?x=1'], '網址可選取');
      await p.clock.fastForward(2500);
      eq((await state(p)).btn, T.fail, '2.5 秒時仍是失敗訊息');
      await p.clock.fastForward(600);
      eq(await state(p), { btn: T.idle, url: base + '/?x=1', fail: true }, '3 秒後按鈕還原，網址保留可繼續選取');
      await copy(p, 'ok');
      eq(await state(p), { btn: T.done, url: '', fail: false }, '之後複製成功就收起網址');
    });
  }
  await scenario(`2c ${lang} 重開重置`, o, async p => {
    await open(p); await copy(p, 'reject');
    eq((await state(p)).btn, T.fail, '先失敗');
    await p.click('#btnInstallClose'); await open(p);
    eq(await state(p), { btn: T.idle, url: '', fail: false }, '重開後按鈕與網址重置');
  });
  await scenario(`2d ${lang} 連點`, o, async p => {
    await open(p); await copy(p, 'reject');
    await p.clock.fastForward(2000); await copy(p, 'reject');
    await p.clock.fastForward(2000);
    eq((await state(p)).btn, T.fail, '第二次點擊後 2 秒（第一次後 4 秒）仍是失敗訊息');
    await p.clock.fastForward(1200);
    eq((await state(p)).btn, T.idle, '第二次點擊滿 3 秒後還原');
    await copy(p, 'ok'); await p.clock.fastForward(1000); await copy(p, 'reject');
    await p.clock.fastForward(1000);
    eq((await state(p)).btn, T.fail, '成功後 1 秒改為失敗：成功的舊計時器不提早還原');
  });
}

const long = '/?from=' + 'a'.repeat(240);
for (const lang of ['zh-Hant', 'en']) {
  await scenario(`2e ${lang} 323px 版面`, { ua: UA, init, lang, viewport: { width: 323, height: 640 }, path: long }, async (p, base) => {
    await open(p); await copy(p, 'reject');
    eq((await state(p)).url, base + long, '長網址完整列出');
    const m = await p.evaluate(() => {
      const d = document.getElementById('dlgInstall'), r = d.getBoundingClientRect(), body = document.getElementById('instBody');
      const inside = id => { const e = document.getElementById(id); if (!e) return false; const x = e.getBoundingClientRect(); return x.width > 0 && x.left >= r.left - .5 && x.right <= r.right + .5; };
      return { page: document.documentElement.scrollWidth - innerWidth, dlg: d.scrollWidth - d.clientWidth, body: body.scrollWidth - body.clientWidth, url: inside('instUrl'), btn: inside('btnCopyUrl') };
    });
    ok(m.page <= 0 && m.dlg <= 0 && m.body <= 0 && m.url && m.btn, `323px：不水平溢出，網址與按鈕在視窗內（${JSON.stringify(m)}）`);
  });
}

await done();
