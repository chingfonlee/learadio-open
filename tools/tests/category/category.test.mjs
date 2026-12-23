// 分類行為：node tools/tests/category/category.test.mjs
// 需 LR_PW_DIR（含 node_modules/playwright-core）與本機 Chrome／Edge（LR_CHROME 可指定）。
// 全部合成資料與本機伺服器，外部網路一律攔截。結束碼：0 通過；1 有失敗；2 環境不足。
import { startEnv, newCtx, makeReporter } from '../visual-annotation/lib.mjs';

const env = await startEnv();
const rep = makeReporter('分類');
const eq = (a, b, m) => rep.ok(JSON.stringify(a) === JSON.stringify(b), `${m}（期望 ${JSON.stringify(b)}，實際 ${JSON.stringify(a)}）`);
const has = (s, sub, m) => rep.ok(String(s).includes(sub), `${m}（實際 ${JSON.stringify(s)}）`);
const lacks = (s, sub, m) => rep.ok(!String(s).includes(sub), `${m}（實際 ${JSON.stringify(s)}）`);

const url = n => `https://stream.invalid/${n}`;
const st = (id, group) => ({ id, group, name: '台' + id, url: url(id) });
const cg = (id, name) => ({ id, name, icon: 'note' });
const file = ({ groups = [], stations = [], hiddenGroups = [], tabOrder = [] }) => JSON.stringify({
  app: 'LeaRadio', type: 'station-list', version: 1, customGroups: groups, customStations: stations,
  groupOverrides: {}, hidden: [], hiddenGroups, order: {}, tabOrder, favorites: [],
});
const aiText = ids => ids.map(id => `台${id} | ${url(id)}`).join('\n');

async function scenario(name, seed, fn) {
  console.log(name);
  const ctx = await newCtx(env, { w: 390, h: 844 });
  await ctx.route(u => u.protocol.startsWith('http') && !u.href.startsWith(env.base + '/'), r => r.abort());
  await ctx.addInitScript(data => {
    if (localStorage.getItem('__seeded2')) return;
    localStorage.setItem('__seeded2', '1');
    for (const k in data) localStorage.setItem('lr.' + k, JSON.stringify(data[k]));
  }, { tourDone: 1, settingsTipDone: 1, aiTipDone: 1, ...seed });
  const page = await ctx.newPage();
  page.setDefaultTimeout(4000); page.setDefaultNavigationTimeout(30000); // 開頁面另計，機器忙時不誤報
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  try {
    await page.goto(env.base + '/'); await page.waitForTimeout(300);
    await fn(page);
    eq(errs, [], '沒有頁面錯誤');
  } catch (e) { rep.ok(false, `${name}：${String(e.message || e).split('\n')[0]}`); }
  await ctx.close();
}

const get = (p, k) => p.evaluate(k => JSON.parse(localStorage.getItem('lr.' + k)), k);
const tabs = p => p.evaluate(() => [...document.querySelectorAll('#tabs [data-key]')].map(b => b.dataset.key).filter(k => k !== 'fav' && k !== 'recent'));
const groupIds = async p => (await get(p, 'customGroups')).map(c => c.id);
const stationIdsIn = async (p, g) => (await get(p, 'stations')).filter(s => s.group === g).map(s => s.id);
const hiddenG = async p => ((await get(p, 'hiddenGroups')) || []).slice().sort();
const toast = p => p.evaluate(() => document.getElementById('toast').hidden ? '' : document.getElementById('toastText').textContent);

async function importJson(p, text, mode = 'merge') {
  await p.evaluate(t => startImport(t), text);
  if (mode === 'replace') await p.check('input[name=impMode][value=replace]');
  await p.click('#btnImpGo');
  if (await p.evaluate(() => document.getElementById('dlgConfirm').open)) await p.click('#btnCfYes');
  await p.waitForSelector('#toast:not([hidden])');
}
async function aiImport(p, ids, { cat, catName, mode = 'merge', go = true }) {
  await p.evaluate(t => startAiImport(t), aiText(ids));
  await p.selectOption('#impCat', cat);
  if (catName) await p.fill('#impCatName', catName);
  if (mode === 'replace') await p.check('input[name=impMode][value=replace]');
  const warn = await p.evaluate(() => document.getElementById('impWarn').hidden ? '' : document.getElementById('impWarn').textContent);
  if (!go) return warn;
  await p.click('#btnImpGo');
  if (await p.evaluate(() => document.getElementById('dlgConfirm').open)) await p.click('#btnCfYes');
  await p.waitForSelector('#toast:not([hidden])');
  return warn;
}
async function move(p, id, g) {
  const label = await p.evaluate(([id, g]) => { openMove(byId(id)); return groupName(g); }, [id, g]);
  await p.locator('#moveList button', { hasText: label }).click();
}
async function deleteGroup(p, name) {
  await p.click('#btnSettings'); await p.click('#btnGroupPick');
  await p.locator('#groupPickList label', { hasText: name }).locator('button').click();
  await p.click('#btnCgDelete'); await p.click('#btnCfYes');
  await p.waitForSelector('#dlgGroupPick[open]'); await p.waitForTimeout(200);
}

const AB = { customGroups: [cg('g_a', '甲類'), cg('g_b', '乙類')], stations: [st('a1', 'g_a'), st('b1', 'g_b')] };
const NEW = { groups: [cg('g_c', '丙類'), cg('g_d', '丁類')], stations: [st('c1', 'g_c'), st('d1', 'g_d')] };

/* ---------- 1. 合併匯入的分類順序 ---------- */
await scenario('1a 現有分類未排序', AB, async p => {
  await importJson(p, file({ ...NEW, tabOrder: ['g_d', 'g_c'] }));
  eq(await tabs(p), ['g_a', 'g_b', 'g_d', 'g_c'], '現有在前，新分類依匯入順序接後');
  await p.click('#btnToastUndo');
  eq(await tabs(p), ['g_a', 'g_b'], '復原後回到原順序');
  eq(await get(p, 'tabOrder'), null, '復原後 tabOrder 回到未設定');
});
await scenario('1b 現有分類部分排序', { ...AB, tabOrder: ['g_b'] }, async p => {
  await importJson(p, file({ ...NEW, tabOrder: ['g_c', 'g_d'] }));
  eq(await tabs(p), ['g_b', 'g_a', 'g_c', 'g_d'], '維持畫面順序 乙、甲，再接新分類');
});
await scenario('1c 匯入檔的順序不重排現有分類', AB, async p => {
  await importJson(p, file({ groups: [cg('x', '乙類'), cg('y', '甲類')], stations: [st('z1', 'x'), st('z2', 'y')], tabOrder: ['x', 'y'] }));
  eq(await tabs(p), ['g_a', 'g_b'], '同名分類不改變現有順序');
});
await scenario('1d 取代模式照匯入檔順序', { ...AB, tabOrder: ['g_b', 'g_a'] }, async p => {
  await importJson(p, file({ ...NEW, tabOrder: ['g_d', 'g_c'] }), 'replace');
  eq(await tabs(p), ['g_d', 'g_c'], '取代後用匯入檔順序');
});

/* ---------- 2. AI 匯入「取代」併入既有分類 ---------- */
const AI = {
  customGroups: [cg('g_a', '甲類'), cg('g_b', '乙類')],
  stations: [st('a1', 'g_a'), st('a2', 'g_a'), st('a3', 'g_a'), st('b1', 'g_b')],
  order: { v: 1, g: { g_a: ['a3', 'a1', 'a2'] } }, tabOrder: ['g_b', 'g_a'],
};
await scenario('2a AI 取代併入既有分類', AI, async p => {
  const warn = await aiImport(p, ['a1', 'a3', 'n1'], { cat: 'g_a', mode: 'replace' });
  has(warn, '1 個分類', '只移除 1 個分類');
  eq(await groupIds(p), ['g_a'], '沿用原分類 id');
  eq(((await get(p, 'order')).g.g_a || []).slice(0, 2), ['a3', 'a1'], '電台自訂順序保留');
  eq(await get(p, 'tabOrder'), ['g_a'], '分頁位置紀錄保留');
  eq(await p.evaluate(() => inGroup('g_a').map(s => s.name)), ['台a3', '台a1', '台n1'], '畫面順序：原順序後接新電台');
  lacks((await get(p, 'order')).g.g_a.join(), 'a2', '已移除的電台不留在順序');
  await p.click('#btnToastUndo');
  eq((await get(p, 'order')).g.g_a, ['a3', 'a1', 'a2'], '復原還原順序');
  eq(await groupIds(p), ['g_a', 'g_b'], '復原還原分類');
});
await scenario('2b AI 合併併入既有分類（不退步）', AI, async p => {
  await aiImport(p, ['a1', 'b1', 'n1'], { cat: 'g_a' });
  eq(await groupIds(p), ['g_a', 'g_b'], '分類不變');
  eq(await tabs(p), ['g_b', 'g_a'], '分頁順序不變');
  eq(await stationIdsIn(p, 'g_b'), ['b1'], '已存在的電台不搬分類');
  eq(await p.evaluate(() => inGroup('g_a').map(s => s.name)), ['台a3', '台a1', '台a2', '台n1'], '自訂順序保留、新電台接後');
});
await scenario('2c AI 取代建立新分類（舊分類 id 是 ai_g）', { customGroups: [cg('ai_g', '舊類')], stations: [st('a1', 'ai_g')] }, async p => {
  const warn = await aiImport(p, ['n1'], { cat: '@new', catName: '新類', mode: 'replace', go: false });
  has(warn, '1 個分類', '舊分類算在移除數量');
});

/* ---------- 3. 電台進到已關閉顯示的分類 ---------- */
await scenario('3a 移動到已關閉的分類', { ...AB, hiddenGroups: ['g_b'] }, async p => {
  await move(p, 'a1', 'g_b');
  eq(await hiddenG(p), [], '目標分類打開');
  has(await toast(p), '已顯示「乙類」分類', '提示');
  await p.click('#btnToastUndo');
  eq(await hiddenG(p), ['g_b'], '復原後再次關閉');
  eq(await stationIdsIn(p, 'g_a'), ['a1'], '復原後電台回原分類');
});
await scenario('3b 移動到已關閉的「未分類」', { ...AB, hiddenGroups: ['自訂'] }, async p => {
  await move(p, 'a1', '自訂');
  eq(await hiddenG(p), [], '未分類打開');
  await p.click('#btnToastUndo');
  eq(await hiddenG(p), ['自訂'], '復原');
});
await scenario('3c AI 合併匯入到已關閉的分類', { ...AB, hiddenGroups: ['g_b'] }, async p => {
  await aiImport(p, ['n1'], { cat: 'g_b' });
  eq(await hiddenG(p), [], '打開');
  has(await toast(p), '已顯示「乙類」分類', '提示');
  await p.click('#btnToastUndo');
  eq(await hiddenG(p), ['g_b'], '匯入復原：顯示狀態還原');
  eq(await stationIdsIn(p, 'g_b'), ['b1'], '匯入復原：電台還原');
});
await scenario('3d AI 匯入沒有新電台進到該分類', { ...AB, hiddenGroups: ['g_b'] }, async p => {
  await aiImport(p, ['b1', 'n1'], { cat: 'g_a' });
  eq(await hiddenG(p), ['g_b'], '維持關閉');
  lacks(await toast(p), '已顯示', '不提示');
});
await scenario('3e AI 匯入未分類（已關閉）', { ...AB, hiddenGroups: ['自訂'] }, async p => {
  await aiImport(p, ['n1'], { cat: '' });
  eq(await hiddenG(p), [], '打開');
});
const ABC = { customGroups: [...AB.customGroups, cg('g_c', '丙類')], stations: [...AB.stations, st('c1', 'g_c')] };
await scenario('3f 一般匯入（合併）', { ...ABC, hiddenGroups: ['g_b', 'g_c'] }, async p => {
  await importJson(p, file({ groups: [cg('g_b', '乙類'), cg('g_d', '丁類')], stations: [st('n1', 'g_b'), st('d1', 'g_d')], hiddenGroups: ['g_d'] }));
  eq(await hiddenG(p), ['g_c', 'g_d'], '只打開有新電台的本機關閉分類；匯入檔的隱藏照舊');
  has(await toast(p), '已顯示「乙類」分類', '提示');
  lacks(await toast(p), '丙類', '沒有新電台的分類不提示');
  await p.click('#btnToastUndo');
  eq(await hiddenG(p), ['g_b', 'g_c'], '匯入復原');
});
await scenario('3g 合併：匯入檔也標示關閉', { ...AB, hiddenGroups: ['g_b'] }, async p => {
  await importJson(p, file({ groups: [cg('g_b', '乙類')], stations: [st('n1', 'g_b')], hiddenGroups: ['g_b'] }));
  eq(await hiddenG(p), ['g_b'], '維持關閉');
  lacks(await toast(p), '已顯示', '不提示');
});
const full = extra => ({ groups: AB.customGroups, stations: [...AB.stations, ...extra] });
await scenario('3h 取代：匯入檔決定關閉', { ...AB, hiddenGroups: ['g_b'] }, async p => {
  await importJson(p, file({ ...full([st('n1', 'g_b')]), hiddenGroups: ['g_b'] }), 'replace');
  eq(await hiddenG(p), ['g_b'], '不推翻匯入檔');
  lacks(await toast(p), '已顯示', '不提示');
});
await scenario('3i 取代：有新電台且匯入檔未關閉', { ...AB, hiddenGroups: ['g_b'] }, async p => {
  await importJson(p, file(full([st('n1', 'g_b')])), 'replace');
  eq(await hiddenG(p), [], '顯示');
  has(await toast(p), '已顯示「乙類」分類', '提示');
  await p.click('#btnToastUndo');
  eq(await hiddenG(p), ['g_b'], '匯入復原');
});
await scenario('3j 取代：沒有新電台', { ...AB, hiddenGroups: ['g_b'] }, async p => {
  await importJson(p, file(full([])), 'replace');
  eq(await hiddenG(p), [], '照匯入檔');
  lacks(await toast(p), '已顯示', '不提示');
});
await scenario('3k 刪除分類，電台進到已關閉的未分類', { ...AB, hiddenGroups: ['自訂'] }, async p => {
  await deleteGroup(p, '甲類');
  eq(await hiddenG(p), [], '未分類打開');
  const bar = await p.evaluate(() => { const u = document.getElementById('undoBar'); return u.hidden || !u.closest('dialog[open]') ? '' : document.getElementById('undoText').textContent; });
  has(bar, '分類', '分類清單視窗內有提示');
  await p.click('#btnUndo');
  eq(await hiddenG(p), ['自訂'], '復原後再次關閉');
  eq(await p.locator('#groupPickList label', { hasText: await p.evaluate(() => groupName('自訂')) }).locator('input').isChecked(), false, '清單開關同步');
  await p.click('#btnGroupPickDone'); await p.click('#btnSettings'); await p.click('#btnManage');
  await p.locator('#manageList h3 button').first().click();
  await p.locator('#manageList .mrow .mdel:visible').first().click();
  rep.ok(await p.locator('#dlgManage #undoBar').isVisible(), '電台管理視窗的復原列仍可用');
});
await scenario('3l 刪除空分類不打開未分類', { customGroups: AB.customGroups, stations: [st('b1', 'g_b')], hiddenGroups: ['自訂'] }, async p => {
  await deleteGroup(p, '甲類');
  eq(await hiddenG(p), ['自訂'], '維持關閉');
});

await env.close();
process.exit(rep.done() ? 1 : 0);
