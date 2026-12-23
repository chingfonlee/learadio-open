// 電台管理、分類、新增電台、網址驗證的介面文字測試（批 4）：node tools/tests/i18n/manage-text.test.mjs
// 把 v181 的原文逐字寫死在這裡，驗證（1）字串表的值與原文相同（含佔位符代入）、（2）頁面實際顯示的文字也相同。
// 第 2 段需 LR_PW_DIR（含 node_modules/playwright-core）與本機 Chrome／Edge（LR_CHROME 可指定）；沒設就只跑第 1 段。
// 全部用合成電台與本機伺服器（沿用視覺標註測試的 startEnv／newCtx），不連任何真實網路。
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..', '..');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; } else { fail++; console.log('  失敗', m); } };
const eq = (a, b, m) => ok(a === b, `${m}：期望「${b}」實際「${a}」`);

// ---------- ① 字串表與 v181 原文 ----------
const I18N = createRequire(import.meta.url)(path.join(repo, 'web', 'i18n.js'));
const T = (k, v) => I18N.t(k, v);
const CASES = [
  ['station.remove', null, '移除'],
  ['station.removed', { name: '甲' }, '已移除「甲」'],
  ['manage.showAria', { name: '甲' }, '顯示 甲'],
  ['manage.editAria', { name: '甲' }, '編輯 甲'],
  ['manage.removeAria', { name: '甲' }, '移除 甲'],
  ['manage.empty', null, '還沒有電台。'],
  ['settings.reset.tabs', null, '恢復預設分頁順序'],
  ['settings.reset.tabsDone', null, '已恢復預設順序'],
  ['settings.reset.order', null, '恢復預設電台順序'],
  ['settings.reset.orderDone', null, '已恢復預設電台順序'],
  ['settings.reset.all.confirmTitle', null, '清空電台與分類？'],
  ['settings.reset.all.confirmBody1', { n: 3, m: 2 }, '將移除全部電台（3 台）與分類（2 個），並清除最愛、最近播放、隱藏與排序設定；配色與版面不變。'],
  ['settings.reset.all.confirmBody2', null, '清空後可復原一次：按提示上的「復原」，或在下次匯入或清空前到「清單備份」復原。最近播放無法復原。要繼續嗎？'],
  ['settings.reset.all.confirmBtn', null, '清空'],
  ['settings.reset.all.failTitle', null, '清空失敗'],
  ['settings.reset.all.failBody', null, '可能是瀏覽器儲存空間不足。已全部回復，清單沒有改變。'],
  ['settings.reset.all.doneTitle', null, '清空完成'],
  ['settings.reset.all.doneBody', { n: 3, m: 2 }, '已移除 3 台電台、2 個分類'],
  ['group.pick.empty', null, '還沒有分類。點下方「新增分類」建立。'],
  ['common.edit', null, '編輯'],
  ['common.delete', null, '刪除'],
  ['group.cg.editTitle', null, '編輯分類'],
  ['group.cg.addTitle', null, '新增分類'],
  ['group.deleteTitle', { name: '通勤' }, '刪除「通勤」？'],
  ['group.deleteBody', null, '裡面的電台不會消失，會移到「未分類」。'],
  ['group.autoShown', { name: '通勤' }, '已顯示「通勤」分類'],
  ['add.err.dup', { name: '甲' }, '這個網址已經在清單裡了（甲）。'],
  ['add.err.noName', null, '請輸入電台名稱。'],
  ['url.err.tooLong.msg', null, '網址太長（上限 2048 字）。'],
  ['url.err.format.msg', null, '網址格式不正確，請貼上完整的串流網址，例如 https://example.com/stream.mp3'],
  ['url.err.http.msg', null, 'LeaRadio 只接受 https:// 開頭的串流網址，這個網址是 http://。請改用 https 版本，沒有的話就無法加入。'],
  ['url.err.notHttps.msg', null, '只支援 https:// 開頭的網址。'],
  ['url.err.playlist.msg', { ext: 'm3u' }, '這是播放清單檔（m3u），不是串流本身。請打開清單檔，貼上裡面的串流網址。'],
  ['url.err.tooLong.label', null, '網址超過 2048 字'],
  ['url.err.format.label', null, '網址格式不正確'],
  ['url.err.http.label', null, '網址是 http://（只接受 https）'],
  ['url.err.notHttps.label', null, '網址未以 https:// 開頭'],
  ['url.err.playlist.label', null, '網址是播放清單檔'],
  // 批 5：匯入匯出（只比字串表）
  ['import.err.empty', null, '內容是空的。'],
  ['import.err.tooBig', null, '清單超過 4 MB，無法匯入。請縮小清單後再試。'],
  ['import.err.notJson', null, '這不是有效的 JSON 內容。'],
  ['import.err.format', null, '格式不正確，不是 LeaRadio 的電台清單。'],
  ['import.err.notList', null, '這不是 LeaRadio 匯出的電台清單。'],
  ['import.err.version', null, '版本資訊不正確。'],
  ['import.err.newer', null, '這份清單來自較新的版本，請先更新 App 再匯入。'],
  ['import.err.read', null, '讀取檔案失敗。'],
  ['import.err.write', null, '寫入失敗（可能是瀏覽器儲存空間不足）。已全部回復，目前的清單沒有改變。'],
  ['import.reason.groupData', null, '分類資料格式不正確'],
  ['import.reason.groupId', null, '分類 id 格式不合'],
  ['import.reason.groupIdDup', null, '分類 id 重複'],
  ['import.reason.groupNoName', null, '分類名稱是空的'],
  ['import.reason.stationData', null, '電台資料格式不正確'],
  ['import.reason.stationId', null, '電台 id 格式不合'],
  ['import.reason.stationIdDup', null, '電台 id 重複'],
  ['import.reason.stationName', null, '電台名稱是空的或超過 80 字'],
  ['import.reason.urlDupFile', null, '網址在匯入清單中重複'],
  ['import.reason.urlExists', null, '網址已在清單中'],
  ['import.reason.deadRef', null, '指向不存在電台的設定'],
  ['backup.note', null, '備份含有你新增的串流網址，請妥善保管'],
  ['backup.skipNote', { n: 2 }, '（有 2 台網址不符規則，未匯出）'],
  ['backup.fileName', { y: 2026, m: '01', d: '09' }, 'learadio-清單-20260109.json'],
  ['backup.exportDone', null, '匯出完成'],
  ['backup.copyDone', null, '複製完成'],
  ['backup.copyTitle', null, '複製清單文字'],
  ['backup.importText', null, '貼上文字匯入'],
  ['backup.copyHint', { note: '甲', skip: '乙' }, '無法自動複製。請長按文字框全選後複製，再貼到備忘錄或訊息自行保存。甲。乙'],
  ['backup.pasteHint', null, '把之前用「複製清單文字」取得的文字，或匯出檔的內容貼到下面。'],
  ['backup.undoDone', null, '復原完成'],
  ['backup.undoDoneBody', null, '已還原到上次匯入或清空前的清單'],
  ['import.remove.more', { names: '甲、乙', n: 9 }, '甲、乙 等 9 台'],
  ['import.remove.named', { names: '甲', n: 1, g: 2, f: 3 }, '將移除 甲（共 1 台電台、2 個分類、3 個最愛）。'],
  ['import.remove.counts', { n: 1, g: 2, f: 3 }, '將移除 1 台電台、2 個分類、3 個最愛。'],
  ['import.remove.undoNote', null, '匯入後可以復原一次（直到下次匯入或清空）。'],
  ['import.skipped.summary', { n: 4 }, '略過 4 項（點開看原因）'],
  ['import.skipped.line', { reason: '甲', n: 2 }, '甲：2 項'],
  ['import.skipped.names', { names: '甲、乙…' }, '（甲、乙…）'],
  ['import.unchecked', { n: 2 }, '；已取消勾選 2 筆，不匯入。'],
  ['import.replace.confirmTitle', null, '取代現有清單？'],
  ['import.replace.confirmNote', null, '匯入後可以復原一次（直到下次匯入或清空）。要繼續嗎？'],
  ['import.replace.confirmBtn', null, '取代'],
];
for (const [k, v, want] of CASES) eq(T(k, v || undefined), want, `字串表 ${k}`);
console.log(`  ① 字串表比對：${CASES.length} 項`);

// ---------- ② 頁面實際顯示 ----------
const PW = process.env.LR_PW_DIR;
if (!PW) { console.log('  資訊 沒有 LR_PW_DIR，略過頁面測試'); } else {
  const { startEnv, newCtx } = await import(pathToFileURL(path.join(repo, 'tools', 'tests', 'visual-annotation', 'lib.mjs')).href);
  const env = await startEnv();
  const text = (page, sel) => page.evaluate(s => document.querySelector(s).textContent, sel);
  const attr = (page, sel, a) => page.evaluate(([s, n]) => document.querySelector(s).getAttribute(n), [sel, a]);
  const open = async (opts) => {
    const ctx = await newCtx(env, { w: 390, h: 844, ...opts }); const page = await ctx.newPage();
    page.setDefaultTimeout(5000); const errs = []; page.on('pageerror', e => errs.push(String(e)));
    await page.goto(env.base + '/'); await page.waitForTimeout(500);
    return { ctx, page, errs };
  };
  // dialog 的 close 事件是非同步的；沒等它就重開，舊事件會讓新的確認直接回 false
  const answer = async (page, id) => {
    await page.evaluate(i => { window.__closed = false; $('dlgConfirm').addEventListener('close', () => { window.__closed = true; }, { once: true }); $(i).click(); }, id);
    await page.waitForFunction(() => window.__closed);
  };
  const CF_BODY = '將移除全部電台（2 台）與分類（0 個），並清除最愛、最近播放、隱藏與排序設定；配色與版面不變。\n清空後可復原一次：按提示上的「復原」，或在下次匯入或清空前到「清單備份」復原。最近播放無法復原。要繼續嗎？';
  try {
    // 沒有電台：管理頁與分類頁的空白提示
    {
      const { ctx, page, errs } = await open({});
      await page.evaluate(() => $('btnManage').click());
      eq(await text(page, '#manageList p.empty'), '還沒有電台。', '管理頁空白提示');
      await page.evaluate(() => $('dlgManage').close());
      await page.evaluate(() => $('btnGroupPick').click());
      eq(await text(page, '#groupPickList p.empty'), '還沒有分類。點下方「新增分類」建立。', '分類頁空白提示');
      await page.evaluate(() => $('btnCgAdd').click());
      eq(await text(page, '#cgTitle'), '新增分類', '新增分類視窗標題');
      eq(errs.length, 0, '沒有頁面錯誤：' + errs.join('；'));
      await ctx.close();
    }
    // 管理頁、移除、復原提示
    {
      const { ctx, page, errs } = await open({ stations: true });
      await page.evaluate(() => $('btnManage').click());
      eq(await text(page, '#manageList h3 .mgname'), '未分類', '管理頁分類標題');
      eq(await text(page, '#manageList h3 .mgcount'), '2 台電台', '管理頁分類台數');
      eq(await attr(page, '#manageList .mrow .medit', 'aria-label'), '編輯 測試電台一', '管理頁名稱按鈕 aria-label');
      eq(await attr(page, '#manageList .mrow .medit', 'title'), '編輯 測試電台一', '管理頁名稱按鈕 title');
      eq(await text(page, '#manageList .mrow .medit'), '測試電台一', '管理頁名稱按鈕文字是電台名');
      eq(await attr(page, '#manageList .mrow .mact .mdel', 'aria-label'), '移除 測試電台一', '管理頁「移除」按鈕 aria-label');
      eq(await attr(page, '#manageList .mrow .mact .mdel', 'title'), '移除 測試電台一', '管理頁「移除」按鈕 title');
      eq(await attr(page, '#manageList .mrow .mact .mdel svg', 'aria-hidden'), 'true', '管理頁「移除」按鈕是 aria-hidden 圖示');
      eq(await text(page, '#manageList .mrow .mact .mdel'), '', '管理頁「移除」按鈕沒有文字');
      eq(await attr(page, '#manageList .mrow .switch', 'aria-label'), '顯示 測試電台一', '管理頁開關 aria-label');
      await page.click('#manageList .mrow .mact .mdel');
      eq(await text(page, '#undoText'), '已移除「測試電台一」', '移除電台的提示（管理視窗內）');
      await page.evaluate(() => $('dlgManage').close());
      eq(errs.length, 0, '沒有頁面錯誤：' + errs.join('；'));
      await ctx.close();
    }
    // 設定的重設按鈕、清空電台與分類
    {
      const { ctx, page, errs } = await open({ stations: true });
      await page.evaluate(() => $('btnSettings').click());
      await page.evaluate(() => $('btnReset').click());
      await page.evaluate(() => $('btnResetTabs').click());
      eq(await text(page, '#btnResetTabs span'), '已恢復預設順序', '重設分頁順序（按後）');
      await page.waitForTimeout(1700);
      eq(await text(page, '#btnResetTabs span'), '恢復預設分頁順序', '重設分頁順序（1.5 秒後）');
      await page.evaluate(() => $('btnResetOrder').click());
      eq(await text(page, '#btnResetOrder span'), '已恢復預設電台順序', '重設電台順序（按後）');
      await page.waitForTimeout(1700);
      eq(await text(page, '#btnResetOrder span'), '恢復預設電台順序', '重設電台順序（1.5 秒後）');
      // 確認視窗
      await page.evaluate(() => { window.__p = $('btnResetAll').onclick(); });
      await page.waitForTimeout(100);
      eq(await text(page, '#cfTitle'), '清空電台與分類？', '清空確認標題');
      eq(await text(page, '#cfText'), CF_BODY, '清空確認內文（含換行）');
      eq(await text(page, '#btnCfYes'), '清空', '清空確認按鈕');
      await answer(page, 'btnCfNo');
      // 失敗提示：讓 commitWrites 回傳 false
      await page.evaluate(() => { window.__cw = commitWrites; commitWrites = () => false; window.__p = $('btnResetAll').onclick(); });
      await page.waitForTimeout(100);
      await answer(page, 'btnCfYes');
      eq(await text(page, '#toastText'), '清空失敗可能是瀏覽器儲存空間不足。已全部回復，清單沒有改變。', '清空失敗提示');
      eq(await text(page, '#toastText b'), '清空失敗', '清空失敗提示的標題（粗體）');
      // 成功提示
      await page.evaluate(() => { commitWrites = window.__cw; $('btnSettings').click(); window.__p = $('btnResetAll').onclick(); });
      await page.waitForTimeout(100);
      await answer(page, 'btnCfYes');
      eq(await text(page, '#toastText'), '清空完成已移除 2 台電台、0 個分類', '清空完成提示');
      eq(await text(page, '#toastText b'), '清空完成', '清空完成提示的標題（粗體）');
      eq(errs.length, 0, '沒有頁面錯誤：' + errs.join('；'));
      await ctx.close();
    }
    // 分類頁：編輯、顯示開關、新增／編輯標題、刪除確認
    {
      const { ctx, page, errs } = await open({ stations: true });
      await page.evaluate(() => $('btnGroupPick').click());
      await page.evaluate(() => $('btnCgAdd').click());
      eq(await text(page, '#cgTitle'), '新增分類', '新增分類視窗標題');
      await page.fill('#cgName', '通勤');
      await page.evaluate(() => $('formCG').requestSubmit());
      // formCG 是 method="dialog"：清單在 dlgCG 的 close 事件（非同步）裡才重畫，等到該列出現（或逾時）再照原斷言判斷
      await page.waitForFunction(() => [...document.querySelectorAll('#groupPickList .mrow .cgtext')].some(e => e.textContent === '通勤')).catch(() => {});
      const rows = await page.evaluate(() => [...document.querySelectorAll('#groupPickList .mrow')].map(r => ({ name: r.querySelector('.cgtext').textContent, aria: r.querySelector('input').getAttribute('aria-label'), edit: r.querySelector('button') && r.querySelector('button').textContent })));
      const row = rows.find(r => r.name === '通勤'), unc = rows.find(r => r.name === '未分類');
      eq(row && row.aria, '顯示 通勤', '分類開關 aria-label');
      eq(row && row.edit, '編輯', '分類「編輯」按鈕');
      eq(unc && unc.aria, '顯示 未分類', '「未分類」開關 aria-label');
      eq(unc && unc.edit, null, '「未分類」沒有編輯按鈕');
      await page.evaluate(() => [...document.querySelectorAll('#groupPickList .mrow button')][0].click());
      eq(await text(page, '#cgTitle'), '編輯分類', '編輯分類視窗標題');
      await page.evaluate(() => { window.__p = $('btnCgDelete').onclick(); });
      await page.waitForTimeout(100);
      eq(await text(page, '#cfTitle'), '刪除「通勤」？', '刪除分類確認標題');
      eq(await text(page, '#cfText'), '裡面的電台不會消失，會移到「未分類」。', '刪除分類確認內文');
      eq(await text(page, '#btnCfYes'), '刪除', '刪除分類確認按鈕');
      await answer(page, 'btnCfNo');
      eq(errs.length, 0, '沒有頁面錯誤：' + errs.join('；'));
      await ctx.close();
    }
    // 新增電台：各種錯誤訊息
    {
      const { ctx, page, errs } = await open({ stations: true });
      // 真機的原生驗證（required、type=url）會擋掉空名稱／非網址，這裡刻意略過以測程式端驗證
      await page.evaluate(() => { $('btnAdd').click(); $('formAdd').noValidate = true; });
      const submit = async (name, url) => {
        await page.fill('#addName', name); await page.fill('#addUrl', url);
        await page.evaluate(() => $('formAdd').requestSubmit());
        const hidden = await page.evaluate(() => $('addErr').hidden);
        return hidden ? '' : await text(page, '#addErr');
      };
      eq(await submit('', 'https://x.invalid/s'), '請輸入電台名稱。', '沒填名稱');
      eq(await submit('新台', 'a'.repeat(2049)), '網址太長（上限 2048 字）。', '網址太長');
      eq(await submit('新台', 'not a url'), '網址格式不正確，請貼上完整的串流網址，例如 https://example.com/stream.mp3', '網址格式不正確');
      eq(await submit('新台', 'http://x.invalid/s'), 'LeaRadio 只接受 https:// 開頭的串流網址，這個網址是 http://。請改用 https 版本，沒有的話就無法加入。', 'http 網址');
      eq(await submit('新台', 'ftp://x.invalid/s'), '只支援 https:// 開頭的網址。', '非 https 網址');
      eq(await submit('新台', 'https://x.invalid/a.m3u'), '這是播放清單檔（m3u），不是串流本身。請打開清單檔，貼上裡面的串流網址。', '播放清單檔 m3u');
      eq(await submit('新台', 'https://x.invalid/a.pls'), '這是播放清單檔（pls），不是串流本身。請打開清單檔，貼上裡面的串流網址。', '播放清單檔 pls');
      eq(await submit('新台', 'https://stream.invalid/one'), '這個網址已經在清單裡了（測試電台一）。', '網址重複');
      // validateStreamUrl 的 label（匯入與 AI 匯入共用）
      const labels = await page.evaluate(() => ['a'.repeat(2049), 'x y', 'http://x.invalid/s', 'ftp://x.invalid/s', 'https://x.invalid/a.xspf'].map(u => validateStreamUrl(u).label));
      eq(labels.join('|'), '網址超過 2048 字|網址格式不正確|網址是 http://（只接受 https）|網址未以 https:// 開頭|網址是播放清單檔', 'validateStreamUrl 的 label');
      eq(await page.evaluate(() => validateStreamUrl('https://x.invalid/s')), null, '合格網址通過');
      // 輸入網址時清掉錯誤訊息
      await page.fill('#addUrl', 'https://x.invalid/ok');
      eq(await page.evaluate(() => $('addErr').hidden), true, '輸入後錯誤訊息消失');
      await ctx.close();
    }
    // 新增電台到被關閉的分類：自動顯示並提示
    {
      const { ctx, page, errs } = await open({ stations: true });
      await page.evaluate(() => { hiddenGroups.add('自訂'); store.set('hiddenGroups', [...hiddenGroups]); render(); $('btnAdd').click(); });
      await page.fill('#addName', '新台'); await page.fill('#addUrl', 'https://x.invalid/new');
      await page.evaluate(() => { $('addGroup').value = '自訂'; $('formAdd').requestSubmit(); });
      await page.waitForTimeout(150);
      eq(await text(page, '#toastText'), '已顯示「未分類」分類', '自動顯示被關閉分類的提示');
      eq(errs.length, 0, '沒有頁面錯誤：' + errs.join('；'));
      await ctx.close();
    }
  } finally { await env.close(); }
}
console.log(`\nmanage-text：共 ${pass + fail} 項檢查：通過 ${pass}，失敗 ${fail}`);
process.exit(fail ? 1 : 0);
