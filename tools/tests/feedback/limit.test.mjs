// 留言額度提示測試：node tools/tests/feedback/limit.test.mjs
// ① Worker（Node，替身 D1 與 Turnstile）：個人限流回 429＋scope:'ip'、全站額度回 429＋scope:'global'、未達限制不回 429。
// ② 頁面（需 LR_PW_DIR；playwright 攔截 /api/feedback 與 Turnstile 腳本）：三種 429 顯示對的訊息；網路中斷顯示「請檢查網路」。
// 全部用合成資料與本機伺服器，不連真實 Cloudflare、不寫任何真實留言。
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..', '..');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  通過', m); } else { fail++; console.log('  失敗', m); } };

// ---------- ① Worker ----------
const worker = (await import(pathToFileURL(path.join(repo, 'worker.js')).href)).default;
const realFetch = globalThis.fetch;
globalThis.fetch = async (u, o) => String(u).includes('siteverify') ? new Response(JSON.stringify({ success: true }), { headers: { 'Content-Type': 'application/json' } }) : realFetch(u, o);
const mkEnv = lim => ({
  TURNSTILE_SECRET: 'test', IP_SALT: 'salt', ASSETS: { fetch: async () => new Response('asset') },
  DB: { prepare: sql => ({ bind: () => ({ first: async () => lim, run: async () => ({ meta: { last_row_id: 7 } }) }) }) },
});
const post = (env) => worker.fetch(new Request('https://learadio.test/api/feedback', { method: 'POST', headers: { Origin: 'https://learadio.test', 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.9' }, body: JSON.stringify({ name: '測試', email: 'a@b.cc', message: '這是測試留言', ts: 'tok' }) }), env);
for (const [name, lim, status, scope] of [
  ['個人每小時已 3 則', { h: 3, d: 3, g: 10 }, 429, 'ip'],
  ['個人 24 小時已 10 則', { h: 0, d: 10, g: 10 }, 429, 'ip'],
  ['全站 24 小時已 200 則', { h: 0, d: 0, g: 200 }, 429, 'global'],
  ['個人與全站都超過', { h: 3, d: 10, g: 300 }, 429, 'ip'],
  ['未達任何限制', { h: 1, d: 1, g: 50 }, 200, undefined],
]) {
  const r = await post(mkEnv(lim)); const j = await r.json().catch(() => ({}));
  ok(r.status === status && j.scope === scope, `Worker：${name} → ${r.status}${j.scope ? ' scope=' + j.scope : ''}`);
}
globalThis.fetch = realFetch;

// ---------- ② 頁面 ----------
const PW = process.env.LR_PW_DIR;
if (!PW) { console.log('  資訊 沒有 LR_PW_DIR，略過頁面測試'); } else {
  const { startEnv, newCtx } = await import(pathToFileURL(path.join(repo, 'tools', 'tests', 'visual-annotation', 'lib.mjs')).href);
  const env = await startEnv();
  const MSG_IP = '留言太頻繁，請稍後再試', MSG_QUOTA = '今天的留言額度暫時用完了，請晚點再試，造成不便請見諒。', MSG_NET = '送出失敗，請檢查網路後再試';
  const cases = [
    ['個人限流（JSON scope=ip）', r => r.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'rate', scope: 'ip' }) }), MSG_IP],
    ['全站額度（JSON scope=global）', r => r.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'rate', scope: 'global' }) }), MSG_QUOTA],
    ['Cloudflare 平台額度（429，非 JSON）', r => r.fulfill({ status: 429, contentType: 'text/plain', body: 'Too Many Requests' }), MSG_QUOTA],
    ['網路中斷', r => r.abort('failed'), MSG_NET],
  ];
  try {
    for (const [name, handler, expect] of cases) {
      const ctx = await newCtx(env, { w: 390, h: 844 }); const page = await ctx.newPage();
      await ctx.route('https://challenges.cloudflare.com/**', r => r.fulfill({ contentType: 'text/javascript', body: 'window.turnstile={render:function(s,o){setTimeout(function(){o.callback("tok")},50);return 1},reset:function(){}};' }));
      await page.route('**/api/feedback', handler);
      await page.goto(env.base + '/'); await page.waitForTimeout(600);
      await page.click('#btnSettings'); await page.click('#btnContact'); await page.waitForSelector('#dlgContact[open]');
      await page.fill('#ctName', '測試'); await page.fill('#ctEmail', 'a@b.cc'); await page.fill('#ctMsg', '這是測試留言內容');
      await page.waitForTimeout(400); await page.click('#btnCtSend');
      await page.waitForFunction(() => !document.getElementById('ctErr').hidden && document.getElementById('ctErr').textContent, null, { timeout: 5000 }).catch(() => {});
      const txt = await page.evaluate(() => document.getElementById('ctErr').textContent);
      const btn = await page.evaluate(() => [document.getElementById('btnCtSend').disabled, document.getElementById('btnCtSend').textContent]);
      ok(txt === expect, `頁面：${name} → 「${txt}」`);
      ok(btn[0] === false && btn[1] === '送出', `頁面：${name}：送出鈕恢復可按（${btn.join('／')}）`);
      await ctx.close();
    }
  } finally { await env.close(); }
}
console.log(`\nfeedback-limit：共 ${pass + fail} 項：通過 ${pass}，失敗 ${fail}`);
process.exit(fail ? 1 : 0);
