// 電台管理分類收合：node tools/tests/category/manage-accordion.test.mjs
// 需 LR_PW_DIR（含 node_modules/playwright-core）與本機 Chrome／Edge（LR_CHROME 可指定）。
// 全部合成資料與本機伺服器，外部網路一律攔截。結束碼：0 通過；1 有失敗；2 環境不足。
import { startEnv, newCtx, makeReporter } from '../visual-annotation/lib.mjs';

const env = await startEnv();
const rep = makeReporter('電台管理收合');
const eq = (a, b, m) => rep.ok(JSON.stringify(a) === JSON.stringify(b), `${m}（期望 ${JSON.stringify(b)}，實際 ${JSON.stringify(a)}）`);

const st = (id, group) => ({ id, group, name: '台' + id, url: `https://stream.invalid/${id}` });
const cg = (id, name) => ({ id, name, icon: 'note' });
const many = (p, g, n) => Array.from({ length: n }, (_, i) => st(p + String(i + 1).padStart(2, '0'), g));

async function scenario(name, seed, fn, size = {}) {
  console.log(name);
  const ctx = await newCtx(env, { w: 390, h: 844, ...size });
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

const open = async p => { await p.click('#btnSettings'); await p.click('#btnManage'); };
const close = p => p.click('#btnManageDone');
const state = p => p.evaluate(() => [...document.querySelectorAll('#manageList h3 button')].map(b => {
  const card = document.getElementById(b.getAttribute('aria-controls'));
  return [b.querySelector('.mgname').textContent, b.getAttribute('aria-expanded') === 'true', getComputedStyle(card).display !== 'none'];
}));
const opened = async p => (await state(p)).filter(x => x[1]).map(x => x[0]);
const consistent = async (p, m) => rep.ok((await state(p)).every(x => x[1] === x[2]), m + '：aria-expanded 與卡片顯示一致');
const counts = p => p.locator('#manageList .mgcount').allTextContents();
const head = (p, name) => p.locator('#manageList h3 button', { has: p.locator('.mgname', { hasText: name }) });
const removeBtn = (p, station) => p.locator('#manageList .mrow', { has: p.locator('.mname', { hasText: station }) }).locator('.mdel');
const scrollTop = p => p.evaluate(() => document.getElementById('manageList').scrollTop);
const setScroll = (p, v) => p.evaluate(v => { const l = document.getElementById('manageList'); l.scrollTop = v; return l.scrollTop; }, v);
const focused = p => p.evaluate(() => {
  const a = document.activeElement;
  if (a.id) return '#' + a.id;
  if (a.dataset.g) return 'head:' + a.querySelector('.mgname').textContent;
  const row = a.closest('.mrow');
  return row ? (a.classList.contains('mdel') ? 'remove:' : a.classList.contains('medit') ? 'edit:' : 'other:') + row.querySelector('.mname').textContent : a.tagName;
});

const ABC = { customGroups: [cg('g_a', '甲類'), cg('g_b', '乙類'), cg('g_e', '空類'), cg('g_c', '丙類')], stations: [...many('a', 'g_a', 3), st('b01', 'g_b'), ...many('c', 'g_c', 2), st('u01', '自訂')] };
const LONG = { customGroups: [cg('g_a', '甲類'), cg('g_b', '乙類')], stations: [...many('a', 'g_a', 15), ...many('b', 'g_b', 15)] };

await scenario('1 打開時全部收合、順序與台數', ABC, async p => {
  await open(p);
  eq((await state(p)).map(x => x[0]), ['甲類', '乙類', '丙類', '未分類'], '分類順序不變、空分類不顯示');
  eq(await opened(p), [], '全部收合');
  await consistent(p, '打開');
  eq(await counts(p), ['3 台電台', '1 台電台', '2 台電台', '1 台電台'], '中文台數');
  eq(await p.locator('#manageList .mrow:visible').count(), 0, '沒有可見的電台列');
  const h = await p.evaluate(() => [...document.querySelectorAll('#manageList h3 button')].map(b => b.getBoundingClientRect().height));
  rep.ok(h.every(v => v >= 44), `標題觸控高度至少 44px（${h}）`);
});

await scenario('2 點標題切換、多類同時展開、不記到下次', LONG, async p => {
  await open(p);
  await head(p, '甲類').click(); await head(p, '乙類').click();
  eq(await opened(p), ['甲類', '乙類'], '兩類同時展開');
  await consistent(p, '展開');
  await head(p, '甲類').click();
  eq(await opened(p), ['乙類'], '再點一次收合，只影響該類');
  rep.ok(await setScroll(p, 200) === 200, '清單可捲動');
  await close(p); await open(p);
  eq(await opened(p), [], '重開後全部收合');
  eq(await scrollTop(p), 0, '重開後捲回頂端');
  await head(p, '甲類').click(); await head(p, '乙類').click(); await setScroll(p, 9999);
  await close(p); await open(p);
  await head(p, '甲類').click();
  eq(await scrollTop(p), 0, '捲到底後重開仍在頂端');
});

await scenario('3 只有一個分類有電台', { customGroups: [cg('g_a', '甲類'), cg('g_b', '乙類')], stations: many('a', 'g_a', 2) }, async p => {
  await open(p);
  eq(await opened(p), ['甲類'], '直接展開');
  await head(p, '甲類').click();
  eq(await opened(p), [], '仍可收合');
  await close(p); await open(p);
  eq(await opened(p), ['甲類'], '重開再次展開');
});

await scenario('4 移除、復原保留展開狀態與捲動位置', LONG, async p => {
  await open(p);
  await head(p, '甲類').click(); await head(p, '乙類').click();
  const top = await setScroll(p, 300);
  await removeBtn(p, '台a08').evaluate(b => b.click());
  eq(await opened(p), ['甲類', '乙類'], '移除後維持展開');
  eq(await scrollTop(p), top, '移除後捲動位置');
  eq((await counts(p))[0], '14 台電台', '台數更新');
  await p.click('#btnUndo');
  eq(await opened(p), ['甲類', '乙類'], '復原後維持展開');
  eq(await scrollTop(p), top, '復原後捲動位置');
  eq((await counts(p))[0], '15 台電台', '台數還原');
});

await scenario('5 移除該類最後一台再復原', ABC, async p => {
  await open(p);
  await head(p, '乙類').click();
  await removeBtn(p, '台b01').click();
  eq((await state(p)).map(x => x[0]), ['甲類', '丙類', '未分類'], '標題消失');
  await p.click('#btnUndo');
  eq((await state(p)).map(x => x[0]), ['甲類', '乙類', '丙類', '未分類'], '復原後出現');
  eq(await opened(p), ['乙類'], '維持展開');
  await consistent(p, '復原');
});

await scenario('6 顯示開關不重繪', ABC, async p => {
  await open(p);
  await head(p, '甲類').click();
  await p.evaluate(() => { window.__h = document.querySelector('#manageList h3'); });
  await p.locator('#manageList .mrow .switch:visible').first().click();
  rep.ok(await p.evaluate(() => window.__h === document.querySelector('#manageList h3')), '清單節點沒有重建');
  eq(await p.evaluate(() => JSON.parse(localStorage.getItem('lr.hidden')).length), 1, '隱藏設定已儲存');
  eq(await opened(p), ['甲類'], '展開狀態不變');
});

await scenario('7 沒有電台', { customGroups: [cg('g_a', '甲類')], stations: [] }, async p => {
  await open(p);
  eq(await p.locator('#manageList').textContent(), '還沒有電台。', '只有空白提示');
  eq(await p.locator('#manageList h3').count(), 0, '沒有分類標題');
});

await scenario('8 鍵盤 Enter／Space', ABC, async p => {
  await open(p);
  await head(p, '甲類').focus();
  await p.keyboard.press('Enter');
  eq(await opened(p), ['甲類'], 'Enter 展開');
  await p.keyboard.press('Space');
  eq(await opened(p), [], 'Space 收合');
  await p.keyboard.press('Space');
  eq(await opened(p), ['甲類'], 'Space 展開');
  rep.ok(await p.evaluate(() => document.getElementById('dlgManage').open), '視窗沒有因按鍵關閉');
  await p.keyboard.press('Tab');
  eq(await focused(p), 'edit:台a01', 'Tab 進到展開的電台');
  await p.keyboard.press('Tab');
  eq(await focused(p), 'remove:台a01', '再 Tab 到「移除」');
  await head(p, '甲類').focus(); await p.keyboard.press('Enter'); await p.keyboard.press('Tab');
  eq(await focused(p), 'head:乙類', '收合的電台不在 Tab 順序');
});

await scenario('9 移除後的焦點', ABC, async p => {
  await open(p);
  await head(p, '甲類').click(); await head(p, '乙類').click(); await head(p, '未分類').click();
  await removeBtn(p, '台a02').focus(); await p.keyboard.press('Enter');
  eq(await focused(p), 'remove:台a03', '同類下一台');
  await p.keyboard.press('Enter');
  eq(await focused(p), 'remove:台a01', '沒有下一台：上一台');
  await p.keyboard.press('Enter');
  eq(await focused(p), 'head:乙類', '該類清空：下一個分類標題');
  await removeBtn(p, '台b01').click();
  eq(await focused(p), 'head:丙類', '滑鼠移除也移到下一個標題');
  await removeBtn(p, '台u01').click();
  eq(await focused(p), '#btnManageDone', '最後一類清空：完成');
});

await scenario('10 英文台數與未分類', { ...ABC, lang: 'en' }, async p => {
  await open(p);
  eq((await state(p)).map(x => x[0]), ['甲類', '乙類', '丙類', await p.evaluate(() => t('group.uncat'))], '只有「未分類」翻譯');
  eq((await state(p))[3][0], 'Uncategorized', '英文「未分類」');
  eq(await counts(p), ['3 stations', '1 station', '2 stations', '1 station'], '英文單複數');
});

for (const w of [320, 375, 390]) for (const lang of ['zh', 'en']) {
  // 分類名稱上限 10 字；用最寬的 10 字，320 寬會放不下
  await scenario(`11 長名稱 ${w} ${lang}`, { lang, customGroups: [cg('g_a', '超長分類名稱超長分類'), cg('g_b', 'W'.repeat(10))], stations: [...many('a', 'g_a', 12), st('b01', 'g_b')] }, async p => {
    await open(p);
    const m = await p.evaluate(() => {
      const box = document.getElementById('manageList');
      return { overflow: box.scrollWidth - box.clientWidth, rows: [...box.querySelectorAll('h3 button')].map(b => {
        const n = b.querySelector('.mgname'), c = b.querySelector('.mgcount'), br = b.getBoundingClientRect(), cr = c.getBoundingClientRect();
        return { over: n.scrollWidth > n.clientWidth, ellipsis: getComputedStyle(n).textOverflow === 'ellipsis' && getComputedStyle(n).overflow === 'hidden' && n.offsetHeight < 30, inside: cr.right <= br.right + .5 && cr.width > 0, oneLine: c.getClientRects().length === 1 && cr.height < 26, h: br.height };
      }) };
    });
    eq(m.overflow, 0, '清單沒有橫向捲動');
    rep.ok(m.rows.every(r => r.ellipsis && r.inside && r.oneLine && r.h >= 44), '名稱單行可截斷、台數完整、高度 ≥44 ' + JSON.stringify(m.rows));
    if (w === 320) rep.ok(m.rows.some(r => r.over), '320 寬有名稱實際被截斷');
  }, { w, h: 700 });
}

const MANY = { customGroups: Array.from({ length: 20 }, (_, i) => cg('g_' + i, '類' + (i + 1))), stations: Array.from({ length: 20 }, (_, i) => st('s' + i, 'g_' + i)) };
await scenario('12 分類多到要捲動：重開回頂端', MANY, async p => {
  await open(p);
  rep.ok(await setScroll(p, 9999) > 0, '收合狀態下清單可捲動');
  await close(p); await open(p);
  eq(await scrollTop(p), 0, '重開後捲回頂端');
}, { w: 320, h: 568 });

await scenario('13 收合過的分類在移除、復原後仍收合', ABC, async p => {
  await open(p);
  await head(p, '甲類').click(); await head(p, '丙類').click(); await head(p, '甲類').click();
  await removeBtn(p, '台c01').click();
  eq(await opened(p), ['丙類'], '移除後甲類維持收合');
  await p.click('#btnUndo');
  eq(await opened(p), ['丙類'], '復原後甲類維持收合');
});

const focusView = p => p.evaluate(() => {
  const l = document.getElementById('manageList').getBoundingClientRect(), r = document.activeElement.getBoundingClientRect();
  return { inList: document.getElementById('manageList').contains(document.activeElement), top: r.top - l.top, bottom: l.bottom - r.bottom };
});
const visibleRemoves = p => p.evaluate(() => {
  const l = document.getElementById('manageList').getBoundingClientRect();
  return [...document.querySelectorAll('#manageList .mdel')].filter(b => { const r = b.getBoundingClientRect(); return r.height && r.top >= l.top && r.bottom <= l.bottom; }).map(b => b.closest('.mrow').querySelector('.mname').textContent);
});
for (const [w, h] of [[390, 844], [320, 568]]) {
  await scenario(`14 移除後焦點完整可見 ${w}x${h}`, LONG, async p => {
    await open(p);
    await head(p, '甲類').click();
    await setScroll(p, 100);
    await removeBtn(p, (await visibleRemoves(p)).at(-1)).click();
    rep.ok(await p.locator('#undoBar').isVisible(), '復原列出現');
    const v = await focusView(p);
    rep.ok(v.inList && v.top >= -.5 && v.bottom >= -.5, '最下面一列移除後，焦點按鈕完整在清單內 ' + JSON.stringify(v));
  }, { w, h });
  await scenario(`15 焦點已可見時不捲動 ${w}x${h}`, LONG, async p => {
    await open(p);
    await head(p, '甲類').click();
    const top = await setScroll(p, 100);
    await removeBtn(p, (await visibleRemoves(p))[0]).click();
    eq(await scrollTop(p), top, '移除最上面一列後捲動位置不變');
  }, { w, h });
}

await scenario('16 移除正在播放的電台', ABC, async p => {
  await p.evaluate(() => selectStation('a01'));
  const name = await p.evaluate(() => cur().name);
  rep.ok(await p.evaluate(() => wantPlay && !!currentId), '已選取並要求播放');
  await open(p);
  if (!(await removeBtn(p, name).isVisible())) await head(p, await p.evaluate(() => groupName(stGroup(cur())))).click();
  await removeBtn(p, name).click();
  eq(await p.evaluate(() => [currentId, wantPlay, document.getElementById('audio').paused, navigator.mediaSession.metadata]), [null, false, true, null], '停止播放並清掉目前電台');
  await p.click('#btnUndo');
  eq(await p.evaluate(() => [currentId, wantPlay]), [null, false], '復原不自動播放');
});

// 上緣固定：展開、收合、移除、復原列出現與消失，視窗上緣與點過的標題都不移動
const five = n => ({
  customGroups: Array.from({ length: 5 }, (_, i) => cg('g_' + i, '類' + (i + 1))),
  stations: Array.from({ length: 5 }, (_, i) => many(`s${i}_`, 'g_' + i, n)).flat()
});
const geo = (p, name) => p.evaluate(name => {
  const d = document.getElementById('dlgManage').getBoundingClientRect(), done = document.getElementById('btnManageDone');
  const r = done.getBoundingClientRect(), h = [...document.querySelectorAll('#manageList h3 button')].find(b => b.querySelector('.mgname').textContent === name).getBoundingClientRect();
  return { top: Math.round(d.top * 2) / 2, head: Math.round(h.top * 2) / 2, x: h.x + h.width / 2, y: h.y + h.height / 2,
    done: r.top >= 0 && r.bottom <= innerHeight && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === done, bottom: d.bottom <= innerHeight };
}, name);
const tap = async (p, name) => { const g = await geo(p, name); await p.mouse.click(g.x, g.y); };
async function anchored(p, name, base, m) {
  const g = await geo(p, name);
  eq([g.top, g.head], [base.top, base.head], `${m}：視窗上緣與標題位置不變`);
  rep.ok(g.done && g.bottom, `${m}：「完成」在畫面內`);
}

for (const [w, h] of [[390, 844], [375, 667], [320, 568]]) for (const n of [8, 2]) {
  await scenario(`17 上緣固定 ${w}x${h} 5類x${n}`, five(n), async p => {
    await open(p);
    for (const name of ['類1', '類3']) {
      const base = await geo(p, name);
      await tap(p, name); await anchored(p, name, base, name + ' 展開');
      await tap(p, name); await anchored(p, name, base, name + ' 收合');
    }
    const base = await geo(p, '類1');
    eq(base.top, 28, '上緣距離');
    await tap(p, '類1');
    await removeBtn(p, '台s0_01').evaluate(b => b.click());
    rep.ok(await p.locator('#undoBar').isVisible(), '復原列出現');
    await anchored(p, '類1', base, '移除後');
    await p.evaluate(() => hideUndo());
    await anchored(p, '類1', base, '復原列消失');
    await removeBtn(p, '台s0_02').evaluate(b => b.click());
    await p.click('#btnUndo');
    await anchored(p, '類1', base, '按復原後');
  }, { w, h });
}

await scenario('18 橫向 667x375：「完成」不被裁切', five(8), async p => {
  await open(p);
  const fits = async m => { const g = await geo(p, '類1'); rep.ok(g.top === 28 && g.done && g.bottom, `${m}：上緣固定、「完成」在畫面內 ${JSON.stringify(g)}`); };
  await fits('收合');
  await head(p, '類1').click(); await fits('展開');
  await removeBtn(p, '台s0_01').evaluate(b => b.click()); await fits('復原列出現');
}, { w: 667, h: 375 });

for (const [w, h, top, bottom] of [[390, 844, 59, 34], [320, 568, 20, 0], [844, 390, 0, 21]]) {
  await scenario(`19 安全區 ${w}x${h} 上${top} 下${bottom}`, five(8), async p => {
    const cdp = await p.context().newCDPSession(p);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, bottom } });
    await open(p);
    await head(p, '類1').click(); await removeBtn(p, '台s0_01').evaluate(b => b.click());
    const r = await p.evaluate(() => { const d = document.getElementById('dlgManage').getBoundingClientRect(); return [d.top, innerHeight - d.bottom]; });
    rep.ok(r[0] === Math.max(28, top) && r[1] >= Math.max(28, bottom) - .5, `上下避開安全區（上 ${r[0]}、下 ${r[1]}）`);
  }, { w, h });
}

await env.close();
process.exit(rep.done() ? 1 : 0);
