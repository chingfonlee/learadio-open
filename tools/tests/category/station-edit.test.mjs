// 編輯電台（名稱、網址、說明、分類）：node tools/tests/category/station-edit.test.mjs
// 需 LR_PW_DIR（含 node_modules/playwright-core）與本機 Chrome／Edge（LR_CHROME 可指定）。
// 全部合成資料與本機伺服器，外部網路一律攔截。結束碼：0 通過；1 有失敗；2 環境不足。
// 規格與驗收項目見 docs/STATION-EDIT-PLAN.md「驗收」1～8。
// 串流要求（stream.invalid）攔下來後「不回應」：連線停在載入中、不會觸發錯誤重試；play() 仍呼叫原生實作，只多記下當時的 src。
import { startEnv, newCtx, makeReporter } from '../visual-annotation/lib.mjs';

const env = await startEnv();
const rep = makeReporter('編輯電台');
const eq = (a, b, m) => rep.ok(JSON.stringify(a) === JSON.stringify(b), `${m}（期望 ${JSON.stringify(b)}，實際 ${JSON.stringify(a)}）`);

const url = n => `https://stream.invalid/${n}`;
const st = (id, group, extra = {}) => ({ id, group, name: '台' + id, url: url(id), ...extra });
const cg = (id, name) => ({ id, name, icon: 'note' });
const BASE = {
  customGroups: [cg('g_a', '甲類'), cg('g_b', '乙類')],
  stations: [st('a1', 'g_a', { desc: '經典搖滾' }), st('a2', 'g_a'), st('a3', 'g_a'), st('b1', 'g_b'), st('u1', '自訂')],
  favs: ['a1'], hidden: ['a3'], recent: ['a1', 'b1'],
};

async function scenario(name, seed, fn, size = {}) {
  console.log(name);
  const ctx = await newCtx(env, { w: 390, h: 844, ...size });
  const requested = [];
  await ctx.route(u => u.protocol.startsWith('http') && !u.href.startsWith(env.base + '/'), r => {
    if (r.request().url().startsWith('https://stream.invalid/')) { requested.push(r.request().url()); return; }   // 不回應
    return r.abort();
  });
  await ctx.addInitScript(data => {
    window.__plays = [];
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () { window.__plays.push(this.getAttribute('src')); return play.call(this); };
    if (localStorage.getItem('__seeded2')) return;
    localStorage.setItem('__seeded2', '1');
    for (const k in data) localStorage.setItem('lr.' + k, JSON.stringify(data[k]));
  }, { tourDone: 1, settingsTipDone: 1, aiTipDone: 1, ...seed });
  const page = await ctx.newPage();
  page.setDefaultTimeout(4000); page.setDefaultNavigationTimeout(30000); // 開頁面另計，機器忙時不誤報
  page.requested = requested;
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  try {
    await page.goto(env.base + '/'); await page.waitForTimeout(300);
    await fn(page);
    eq(errs, [], '沒有頁面錯誤');
  } catch (e) { rep.ok(false, `${name}：${String(e.message || e).split('\n')[0]}`); }
  await ctx.close();
}

const get = (p, k) => p.evaluate(k => JSON.parse(localStorage.getItem('lr.' + k)), k);
const stored = async (p, id) => (await get(p, 'stations')).find(s => s.id === id);
const sorted = o => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a < b ? -1 : 1));
const snapshot = p => p.evaluate(() => Object.fromEntries(['stations', 'favs', 'hidden', 'hiddenGroups', 'order', 'tabOrder', 'recent'].map(k => [k, JSON.parse(localStorage.getItem('lr.' + k))])));
// 依序回報每列按鈕的 aria-label、title、種類（name＝名稱按鈕、trash＝垃圾桶圖示）與可見文字
const rowButtons = (p, id) => row(p, id).locator('button').evaluateAll(bs => bs.map(b => {
  const s = b.querySelector(':scope > svg[aria-hidden="true"][stroke="currentColor"]');
  return [b.getAttribute('aria-label'), b.title, s ? b.classList.contains('mdel') ? 'trash' : '?' : b.classList.contains('medit') && b.classList.contains('mname') ? 'name' : '?', b.textContent];
}));
const openManage = async p => { await p.click('#btnSettings'); await p.click('#btnManage'); };
const row = (p, id) => p.locator(`#manageList .mrow[data-id="${id}"]`);
const expand = async (p, id) => {
  if (!(await row(p, id).isVisible())) await p.locator('#manageList .mcard', { has: p.locator(`.mrow[data-id="${id}"]`) }).evaluate(c => document.querySelector(`[aria-controls="${c.id}"]`).click());
};
const openEdit = async (p, id) => {
  if (!(await p.evaluate(() => document.getElementById('dlgManage').open))) await openManage(p);
  await expand(p, id);
  await row(p, id).locator('.medit').click();
};
const save = p => p.click('#formAdd [type=submit]');
const dlgOpen = p => p.evaluate(() => document.getElementById('dlgAdd').open);
const form = p => p.evaluate(() => ({ title: document.getElementById('dlgAddTitle').textContent, name: addName.value, url: addUrl.value, desc: addDesc.value, group: addGroup.value }));
const errText = p => p.evaluate(() => { const e = document.getElementById('addErr'); return e.hidden ? '' : e.textContent; });   // app.js 的 addErr 是函式，不能用 id 全域變數
// 目前看得到的復原列／提示（沒有就是空字串）
const notice = p => p.evaluate(() => !document.getElementById('undoBar').hidden ? document.getElementById('undoText').textContent : !document.getElementById('toast').hidden ? document.getElementById('toastText').textContent : '');
const opened = p => p.evaluate(() => [...document.querySelectorAll('#manageList h3 button[aria-expanded=true] .mgname')].map(e => e.textContent));
const focused = p => p.evaluate(() => { const a = document.activeElement, r = a.closest && a.closest('.mrow'); return r ? [a.classList.contains('medit'), r.dataset.id] : [false, a.id || a.tagName]; });
const names = (p, g) => p.evaluate(g => inGroup(g).map(s => s.name), g);
const player = p => p.evaluate(() => ({ currentId, wantPlay, paused: audio.paused, src: audio.getAttribute('src'), now: document.getElementById('nowName').textContent, group: document.getElementById('nowGroup').textContent, title: navigator.mediaSession.metadata?.title ?? null, artist: navigator.mediaSession.metadata?.artist ?? null }));

/* ---------- 1. 入口與欄位預填 ---------- */
await scenario('1a 欄位預填', BASE, async p => {
  await openManage(p); await expand(p, 'a1');
  eq(await rowButtons(p, 'a1'), [['編輯 台a1', '編輯 台a1', 'name', '台a1'], ['移除 台a1', '移除 台a1', 'trash', '']], '每列是名稱按鈕與「移除」（aria-label、title、內容）');
  eq(await p.evaluate(() => [...document.querySelectorAll('#manageList .mrow')].map(r => [r.querySelectorAll('button').length, r.querySelectorAll('svg').length, r.querySelectorAll('.medit svg').length, r.querySelectorAll('.mdel svg').length])), BASE.stations.map(() => [2, 1, 0, 1]), '列上沒有鉛筆按鈕：兩個按鈕、唯一圖示是垃圾桶');
  eq(await row(p, 'a1').locator('.medit').evaluate(b => [b.tagName, b.type]), ['BUTTON', 'button'], '名稱是 button');
  eq(await row(p, 'a1').locator('.medit').getAttribute('aria-label'), '編輯 台a1', '編輯鈕 aria-label');
  await row(p, 'a1').locator('.medit').click();
  rep.ok(await dlgOpen(p), '點名稱直接開視窗');
  eq(await form(p), { title: '編輯電台', name: '台a1', url: url('a1'), desc: '經典搖滾', group: 'g_a' }, '預填目前值');
  eq(await p.locator('#addGroup option').allTextContents(), ['甲類', '乙類', '未分類'], '分類選項');
  eq(await p.locator('#formAdd .actions button').allTextContents(), ['取消', '儲存'], '按鈕：取消、儲存');
});
await scenario('1b 沒有說明、未分類的電台', BASE, async p => {
  await openEdit(p, 'u1');
  eq(await form(p), { title: '編輯電台', name: '台u1', url: url('u1'), desc: '', group: '自訂' }, '預填目前值');
});

for (const key of ['Enter', 'Space']) {
  await scenario(`1c 名稱按鈕用 ${key} 開編輯`, BASE, async p => {
    await openManage(p); await expand(p, 'a1');
    await p.locator('#manageList h3 button', { has: p.locator('.mgname', { hasText: '甲類' }) }).focus();
    await p.keyboard.press('Tab');
    eq(await focused(p), [true, 'a1'], 'Tab 到名稱按鈕');
    eq(await row(p, 'a1').locator('.medit').evaluate(b => { const c = getComputedStyle(b); return [b.matches(':focus-visible'), c.outlineStyle, c.outlineWidth, c.outlineOffset]; }), [true, 'solid', '2px', '-2px'], '鍵盤焦點框（畫在內側，不被卡片裁切）');
    await p.keyboard.press(key);
    rep.ok(await dlgOpen(p), `${key} 開啟視窗`);
    eq(await form(p), { title: '編輯電台', name: '台a1', url: url('a1'), desc: '經典搖滾', group: 'g_a' }, '預填該台的值');
    await p.click('#btnAddCancel');
    eq(await focused(p), [true, 'a1'], '關閉後焦點回到名稱按鈕');
  });
}

/* ---------- 2. 只改名稱 ---------- */
await scenario('2a 只改名稱：清單、播放列、鎖屏資訊、localStorage', BASE, async p => {
  await p.evaluate(() => selectStation('a1'));
  const before = await snapshot(p), pl = await player(p), plays = await p.evaluate(() => __plays.length);
  const tab = await p.evaluate(() => activeTab);
  await openEdit(p, 'a1');
  await p.fill('#addName', '  新的名稱  '); await save(p);
  eq(await dlgOpen(p), false, '視窗關閉');
  eq(await stored(p, 'a1'), { ...before.stations[0], name: '新的名稱' }, '只有名稱改變（去頭尾空白），id 不變');
  eq((await get(p, 'stations')).map(s => s.id), before.stations.map(s => s.id), '電台順序與 id 不變');
  const after = await snapshot(p);
  eq([after.favs, after.hidden, after.recent], [before.favs, before.hidden, before.recent], '最愛、顯示開關、最近播放保留');
  eq(await row(p, 'a1').locator('.mname').textContent(), '新的名稱', '管理清單更新');
  const now = await player(p);
  eq([now.currentId, now.now, now.title], ['a1', '新的名稱', '新的名稱'], '播放列與鎖屏資訊更新');
  eq([now.src, await p.evaluate(() => __plays.length)], [pl.src, plays], '沒改網址：不重新連線');
  eq(await notice(p), '已更新「新的名稱」', '提示');
  eq(await opened(p), ['甲類'], '該分類展開');
  eq(await focused(p), [true, 'a1'], '焦點回到該台的名稱按鈕');
  eq(await p.evaluate(() => activeTab), tab, '不切換主畫面分頁');
  await p.reload(); await p.waitForTimeout(300);
  eq((await stored(p, 'a1')).name, '新的名稱', '重新整理後仍在');
});
await scenario('2b 名稱空白擋下、超過 80 字截斷', BASE, async p => {
  await openEdit(p, 'a1');
  await p.fill('#addName', '   '); await save(p);
  rep.ok(await dlgOpen(p), '空白：視窗不關閉');
  eq(await errText(p), '請輸入電台名稱。', '錯誤訊息');
  await p.fill('#addName', ''); await save(p);
  eq([await dlgOpen(p), await errText(p)], [true, '請輸入電台名稱。'], '全空也擋下');
  eq((await stored(p, 'a1')).name, '台a1', '資料不變');
  await p.fill('#addName', '長'.repeat(90)); await save(p);
  eq((await stored(p, 'a1')).name, '長'.repeat(80), '上限 80 字');
});
await scenario('2c 沒改就儲存：不顯示訊息', BASE, async p => {
  const before = await snapshot(p);
  await openEdit(p, 'a1'); await save(p);
  eq(await dlgOpen(p), false, '視窗關閉');
  eq(await notice(p), '', '沒有訊息、沒有復原列');
  eq(await snapshot(p), before, '資料不變');
});

/* ---------- 3. 網址 ---------- */
const BAD = [
  ['格式錯誤', 'abc', '網址格式不正確'],
  ['http', 'http://stream.invalid/x', 'http://'],
  ['非 https', 'ftp://stream.invalid/x', 'https://'],
  ['.pls', url('list.pls'), '播放清單檔（pls）'],
  ['.m3u', url('list.m3u'), '播放清單檔（m3u）'],
  ['與他台重複', url('b1'), '這個網址已經在清單裡了（台b1）。'],
  ['與他台重複（前後空白）', `  ${url('b1')}  `, '這個網址已經在清單裡了（台b1）。'],
  ['清空', '', ''],
];
await scenario('3a 不合規則的網址都擋下', BASE, async p => {
  const before = await snapshot(p);
  await openEdit(p, 'a1');
  for (const [label, value, msg] of BAD) {
    await p.fill('#addName', '不該存下');
    await p.fill('#addUrl', value); await save(p);
    const e = await errText(p);
    rep.ok(await dlgOpen(p) && e !== '' && e.includes(msg), `${label}：擋下並在視窗內提示（${JSON.stringify(e)}）`);
    eq(await snapshot(p), before, `${label}：資料不變`);
  }
});
await scenario('3b 改成合法的新網址', BASE, async p => {
  await openEdit(p, 'a1'); await p.fill('#addUrl', url('new path')); await save(p);
  eq(await dlgOpen(p), false, '視窗關閉');
  eq((await stored(p, 'a1')).url, url('new%20path'), '空白改成 %20');
  eq(await notice(p), '已更新「台a1」', '提示');
});
await scenario('3c 改成自己原網址（寫法不同）不算重複', { ...BASE, stations: [st('a1', 'g_a', { url: url('my one') }), st('b1', 'g_b')] }, async p => {
  await openEdit(p, 'a1'); await p.fill('#addUrl', url('my%20one')); await save(p);
  eq([await dlgOpen(p), await errText(p)], [false, ''], '沒有被當成重複');
  eq((await stored(p, 'a1')).url, url('my%20one'), '存成正規化寫法');
});
await scenario('3d 改掉又改回原網址', BASE, async p => {
  const before = await snapshot(p);
  await openEdit(p, 'a1'); await p.fill('#addUrl', url('other')); await p.fill('#addUrl', url('a1')); await save(p);
  eq([await dlgOpen(p), await notice(p)], [false, ''], '直接關閉、沒有訊息');
  eq(await snapshot(p), before, '資料不變');
});
const LEGACY = {
  customGroups: BASE.customGroups,
  stations: [st('h1', 'g_a', { url: 'http://old.invalid/a' }), st('p1', 'g_a', { url: url('old.pls') }), st('d1', 'g_a', { url: url('same') }), st('d2', 'g_a', { url: url('same') })],
};
await scenario('3e 網址沒改時不檢查（舊資料）', LEGACY, async p => {
  for (const id of ['h1', 'p1', 'd1']) {
    const before = await stored(p, id);
    await openEdit(p, id); await p.fill('#addName', '改名' + id); await save(p);
    eq([await dlgOpen(p), await errText(p)], [false, ''], `${id}：只改名稱不被擋`);
    eq(await stored(p, id), { ...before, name: '改名' + id }, `${id}：網址原樣保留`);
  }
});
await scenario('3f 舊資料改網址仍要檢查', LEGACY, async p => {
  await openEdit(p, 'h1'); await p.fill('#addUrl', 'http://old.invalid/b'); await save(p);
  rep.ok(await dlgOpen(p) && (await errText(p)).includes('http://'), '新的 http 網址擋下');
  eq((await stored(p, 'h1')).url, 'http://old.invalid/a', '資料不變');
  await p.fill('#addUrl', url('fixed'));
  eq(await errText(p), '', '重新輸入時清掉錯誤訊息');
  await save(p);
  eq((await stored(p, 'h1')).url, url('fixed'), '改成 https 後儲存');
});

/* ---------- 4. 分類 ---------- */
await scenario('4a 移到被關閉顯示的分類', { ...BASE, hiddenGroups: ['g_b'] }, async p => {
  await p.evaluate(() => selectStation('a1'));
  const tab = await p.evaluate(() => activeTab);
  await openEdit(p, 'a1'); await p.selectOption('#addGroup', 'g_b'); await save(p);
  eq((await stored(p, 'a1')).group, 'g_b', '移到新分類');
  eq(await get(p, 'hiddenGroups'), [], '目標分類自動打開');
  eq(await notice(p), '已更新「台a1」已顯示「乙類」分類', '提示含自動打開');
  rep.ok((await opened(p)).includes('乙類'), '新分類展開');
  eq(await focused(p), [true, 'a1'], '焦點回到該台的名稱按鈕');
  eq(await p.evaluate(() => activeTab), tab, '不切換主畫面分頁');
  const now = await player(p);
  eq([now.group, now.artist], ['乙類', '乙類'], '播放列與鎖屏的分類名稱更新');
});
await scenario('4b 移到未分類', BASE, async p => {
  await openEdit(p, 'b1'); await p.selectOption('#addGroup', '自訂'); await save(p);
  eq((await stored(p, 'b1')).group, '自訂', '移到未分類');
  eq(await focused(p), [true, 'b1'], '焦點');
  rep.ok((await opened(p)).includes('未分類'), '未分類展開');
});
const ORDERED = { ...BASE, stations: [st('a1', 'g_a'), st('b1', 'g_b'), st('b2', 'g_b'), st('a2', 'g_a')], order: { v: 1, g: { g_b: ['b2', 'b1'] } }, favs: [], hidden: [], recent: [] };
for (const target of ['g_b']) {
  const result = {};
  await scenario('4c 排序：「移到其他分類」的基準', ORDERED, async p => {
    await p.evaluate(g => moveStation(byId('a1'), g), target);
    result.move = [await names(p, target), await get(p, 'order'), (await get(p, 'stations')).map(s => s.id)];
  });
  await scenario('4d 排序：編輯改分類的結果相同', ORDERED, async p => {
    await openEdit(p, 'a1'); await p.selectOption('#addGroup', target); await save(p);
    eq([await names(p, target), await get(p, 'order'), (await get(p, 'stations')).map(s => s.id)], result.move, '順序與「移到其他分類」一致');
  });
}

/* ---------- 5. 復原 ---------- */
for (const [label, id, desc] of [['有說明', 'a1', '改過的說明'], ['原本沒有說明', 'a2', '新增的說明'], ['清掉說明', 'a1', '']]) {
  await scenario(`5 復原整筆回原狀（${label}）`, { ...BASE, hiddenGroups: ['g_b'], order: { v: 1, g: { g_a: ['a2', 'a1', 'a3'] } } }, async p => {
    const before = await snapshot(p), orig = before.stations.find(s => s.id === id), shown = await names(p, 'g_a');
    await openEdit(p, id);
    await p.fill('#addName', '全部改掉'); await p.fill('#addUrl', url('changed')); await p.fill('#addDesc', desc); await p.selectOption('#addGroup', 'g_b'); await save(p);
    const mid = await stored(p, id);
    eq([mid.name, mid.url, mid.desc ?? '', mid.group], ['全部改掉', url('changed'), desc, 'g_b'], '四個欄位都改了');
    eq(await get(p, 'hiddenGroups'), [], '分類已打開');
    await p.click('#btnUndo');
    const after = await snapshot(p);
    eq(sorted(after.stations.find(s => s.id === id)), sorted(orig), '整筆回到原狀');
    eq(after.stations.map(s => s.id), before.stations.map(s => s.id), '順序不變');
    eq([after.hiddenGroups, after.favs, after.hidden, after.order, after.recent], [before.hiddenGroups, before.favs, before.hidden, before.order, before.recent], '分類顯示、最愛、開關、排序、最近回原狀');
    eq(await names(p, 'g_a'), shown, '畫面順序回原狀');
    eq(await row(p, id).locator('.mname').textContent(), orig.name, '管理清單同步');
    eq(await notice(p), '', '復原列收起');
  });
}
await scenario('5b 正在播放時復原：名稱與連線回原狀', BASE, async p => {
  await p.evaluate(() => selectStation('a1'));
  await openEdit(p, 'a1'); await p.fill('#addName', '暫名'); await p.fill('#addUrl', url('tmp')); await save(p);
  eq((await player(p)).src, url('tmp'), '先換到新網址');
  await p.click('#btnUndo');
  const now = await player(p);
  eq([now.src, now.wantPlay, now.now, now.title], [url('a1'), true, '台a1', '台a1'], '回到原網址繼續播放');
});

/* ---------- 6. 取消與新增模式 ---------- */
for (const how of ['取消', 'Esc']) {
  await scenario(`6 ${how}不改資料，之後「新增電台」是空白的新增模式`, BASE, async p => {
    const before = await snapshot(p);
    await openEdit(p, 'a1');
    await p.fill('#addName', '不存'); await p.fill('#addUrl', 'abc'); await p.fill('#addDesc', '不存'); await p.selectOption('#addGroup', 'g_b'); await save(p);
    rep.ok((await errText(p)) !== '', '先製造一個錯誤訊息');
    if (how === '取消') await p.click('#btnAddCancel'); else await p.keyboard.press('Escape');
    eq(await dlgOpen(p), false, '視窗關閉');
    eq(await snapshot(p), before, '資料不變');
    eq(await notice(p), '', '沒有訊息');
    await p.click('#btnManageDone');
    await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    await p.click('#btnAdd');
    eq(await form(p), { title: '新增電台', name: '', url: '', desc: '', group: '自訂' }, '空白的新增模式');
    eq([await errText(p), await p.evaluate(() => formAdd.noValidate)], ['', false], '錯誤訊息清空、恢復原生檢查');
    await p.fill('#addName', '新的一台'); await p.fill('#addUrl', url('z')); await save(p);
    const after = await get(p, 'stations');
    eq([after.length, after.at(-1).name, after.at(-1).id !== 'a1'], [before.stations.length + 1, '新的一台', true], '新增一台，不是改舊的');
    eq(after.slice(0, -1), before.stations, '原有電台不變');
  });
}
await scenario('6b 儲存編輯後再按「新增電台」', BASE, async p => {
  await openEdit(p, 'a1'); await p.fill('#addName', '改過'); await save(p);
  await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  await p.click('#btnAdd');
  eq(await form(p), { title: '新增電台', name: '', url: '', desc: '', group: '自訂' }, '空白的新增模式');
});

/* ---------- 7. 播放中／暫停中改網址 ---------- */
const lastPlay = p => p.evaluate(() => __plays.at(-1));
const waitReq = async (p, u) => { for (let i = 0; i < 40 && !p.requested.includes(u); i++) await p.waitForTimeout(50); return p.requested.includes(u); };
await scenario('7a 播放中改網址：立刻用新網址重新連線', BASE, async p => {
  await p.evaluate(() => selectStation('a1'));
  eq(await lastPlay(p), url('a1'), '原本播原網址');
  await openEdit(p, 'a1'); await p.fill('#addUrl', url('live2')); await save(p);
  const now = await player(p);
  eq([now.wantPlay, now.src, await lastPlay(p)], [true, url('live2'), url('live2')], '用新網址重連');
  rep.ok(await waitReq(p, url('live2')), '瀏覽器實際要求新網址');
});
for (const [label, soft] of [['停止', false], ['鎖屏軟暫停', true]]) {
  await scenario(`7b ${label}後改網址，按播放用新網址`, BASE, async p => {
    await p.evaluate(() => selectStation('a1'));
    await p.evaluate(s => userPause(s), soft);
    const n = await p.evaluate(() => __plays.length);
    await openEdit(p, 'a1'); await p.fill('#addUrl', url('paused2')); await save(p);
    const idle = await player(p);
    eq([idle.wantPlay, idle.paused, idle.src, await p.evaluate(() => __plays.length)], [false, true, null, n], '儲存後不自動播放，舊連線已丟掉');
    await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    await p.click('#btnPlay');
    eq([(await player(p)).src, await lastPlay(p)], [url('paused2'), url('paused2')], '按播放用新網址');
    rep.ok(await waitReq(p, url('paused2')), '瀏覽器實際要求新網址');
  });
}
await scenario('7c 改別台的網址不影響正在播放', BASE, async p => {
  await p.evaluate(() => selectStation('a1'));
  const n = await p.evaluate(() => __plays.length);
  await openEdit(p, 'b1'); await p.fill('#addUrl', url('b-new')); await save(p);
  eq([(await player(p)).src, await p.evaluate(() => __plays.length), (await player(p)).now], [url('a1'), n, '台a1'], '播放不中斷');
});

/* ---------- 8. 中英文、320／375 版面 ---------- */
const LONG_NAME = { zh: '很長的電台名稱測試古典音樂廣播電台第二頻道', en: 'Very Long Station Name Classical Music Radio Channel Two' };
const layoutSeed = lang => ({
  lang: lang === 'en' ? 'en' : null, customGroups: [cg('g_a', lang === 'en' ? 'Music' : '音樂')],
  stations: [st('a1', 'g_a', { name: LONG_NAME[lang] }), st('a2', 'g_a', { name: 'W'.repeat(40) }), st('a3', 'g_a', { name: 'FM 1' })],
});
const measureRows = p => p.evaluate(() => {
  const list = document.getElementById('manageList'), dlg = document.getElementById('dlgManage');
  const box = e => e.getBoundingClientRect();
  return {
    overflow: [list.scrollWidth - list.clientWidth, dlg.scrollWidth - dlg.clientWidth, document.documentElement.scrollWidth - innerWidth],
    rows: [...list.querySelectorAll('.mrow')].map(r => {
      const rr = box(r), els = ['.medit', '.mdel', '.switch'].map(s => box(r.querySelector(s)));
      const nm = r.querySelector('.medit'), cs = getComputedStyle(nm), rs = getComputedStyle(r);
      const overlap = els.some((a, i) => els.some((b, j) => i < j && a.left < b.right - .5 && b.left < a.right - .5 && a.top < b.bottom - .5 && b.top < a.bottom - .5));
      return { overlap, inside: els.every(e => e.left >= rr.left - .5 && e.right <= rr.right + .5 && e.width > 0), row: rr.height, edit: els[0].height, del: els[1].height, sw: [els[2].width, els[2].height], name: els[0].width,
        btns: [els[1]].map(e => [e.width, e.height]),
        fills: Math.abs(els[0].left - rr.left - parseFloat(rs.paddingLeft)) <= .5 && Math.abs(box(r.querySelector('.mact')).left - els[0].right - parseFloat(rs.columnGap)) <= .5 && Math.abs(els[0].height - rr.height) <= .5,
        look: [cs.fontSize, cs.fontWeight, cs.color === getComputedStyle(dlg).color, cs.textAlign, cs.overflowWrap, cs.backgroundColor, cs.borderTopWidth, cs.paddingLeft],
        textFits: nm.scrollWidth <= nm.clientWidth && nm.scrollHeight <= nm.clientHeight,
        iconFits: ['.mdel'].every(s => { const b = r.querySelector(s), a = box(b), i = box(b.querySelector('svg')); return i.width > 0 && i.height > 0 && i.left >= a.left - .5 && i.right <= a.right + .5 && i.top >= a.top - .5 && i.bottom <= a.bottom + .5; }) };
    }),
  };
});
const L = {
  zh: { title: '編輯電台', aria: '編輯 FM 1', delAria: '移除 FM 1', done: '已更新「FM 2」', cancel: '取消' },
  en: { title: 'Edit station', aria: 'Edit FM 1', delAria: 'Remove FM 1', done: 'Updated “FM 2”', cancel: 'Cancel' },
};
for (const w of [320, 375]) for (const lang of ['zh', 'en']) {
  await scenario(`8 版面與文字 ${w} ${lang}`, layoutSeed(lang), async p => {
    await openManage(p); await expand(p, 'a1');
    const m = await measureRows(p);
    eq(m.overflow, [0, 0, 0], '清單、視窗、頁面沒有水平捲動');
    rep.ok(m.rows.length === 3 && m.rows.every(r => !r.overlap && r.inside), '名稱、移除、開關不重疊且在列內');
    rep.ok(m.rows.every(r => r.row >= 44 && r.edit >= 44 && r.del >= 44 && r.iconFits), '列與按鈕高度 ≥44、圖示在按鈕內');
    rep.ok(m.rows.every(r => r.btns.every(([bw, bh]) => Math.abs(bw - 32) <= .5 && bh >= 44)), `按鈕寬約 32、高 ≥44（${JSON.stringify(m.rows[0].btns)}）`);
    const min = w === 320 ? 130 : 150;
    rep.ok(m.rows.every(r => r.name >= min), `名稱欄寬 ≥${min}px（${m.rows.map(r => r.name)}）`);
    rep.ok(m.rows.every(r => r.fills), '名稱按鈕填滿名稱欄與列高');
    rep.ok(m.rows.every(r => r.textFits), '長名稱換行、不溢出按鈕');
    const look = ['16px', '400', true, 'left', 'anywhere', 'rgba(0, 0, 0, 0)', '0px', '0px'];
    eq(m.rows.map(r => r.look), m.rows.map(() => look), '名稱外觀同一般文字（淺色）');
    await p.emulateMedia({ colorScheme: 'dark' });
    eq((await measureRows(p)).rows.map(r => r.look), m.rows.map(() => look), '名稱外觀同一般文字（深色）');
    await p.emulateMedia({ colorScheme: 'light' });
    rep.info(`按鈕 ${m.rows[0].btns.map(b => b.join('×')).join('、')}px、名稱寬 ${m.rows.map(r => r.name)}px、列高 ${m.rows.map(r => Math.round(r.row))}px、開關 ${m.rows[0].sw.join('×')}px`);
    eq(await rowButtons(p, 'a3'), [[L[lang].aria, L[lang].aria, 'name', 'FM 1'], [L[lang].delAria, L[lang].delAria, 'trash', '']], '按鈕的 aria-label、title、內容');
    await row(p, 'a3').locator('.medit').click();
    eq((await form(p)).title, L[lang].title, '視窗標題');
    const d = await p.evaluate(() => { const d = document.getElementById('dlgAdd'), r = d.getBoundingClientRect(); return [d.scrollWidth - d.clientWidth, r.left >= 0 && r.right <= innerWidth]; });
    eq(d, [0, true], '編輯視窗不水平捲動、在畫面內');
    // 模擬鍵盤彈出後可視高度變小：「儲存」仍可捲到、點得到
    await p.setViewportSize({ width: w, height: 360 });
    const reach = await p.evaluate(() => { const b = document.querySelector('#formAdd [type=submit]'); b.scrollIntoView({ block: 'nearest' }); const r = b.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === b; });
    rep.ok(reach, '高度 360 時可捲到「儲存」');
    await p.setViewportSize({ width: w, height: 700 });
    await p.fill('#addName', 'FM 2'); await save(p);
    eq(await notice(p), L[lang].done, '已更新訊息');
    eq((await measureRows(p)).overflow, [0, 0, 0], '復原列出現後仍無水平捲動');
  }, { w, h: 700 });
}

await env.close();
process.exit(rep.done() ? 1 : 0);
