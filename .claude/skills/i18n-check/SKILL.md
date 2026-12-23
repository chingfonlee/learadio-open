---
name: i18n-check
description: 檢查 LeaRadio 多國語言化（web/i18n.js 字串表、t()、index.html 的 data-i18n）有沒有缺鍵、多餘的鍵、HTML 與字串表不一致、佔位符對不上、不安全的標記，以及抽字串時有沒有把 v181 原文改字。改了 web/i18n.js、加或改 t() 呼叫或 data-i18n 標記、抽字串的每一批完成後、或改了 tools/i18n-*.mjs 時使用。純 Node，數秒到半分鐘。
---

# 多國語言化檢查

計畫：`docs/I18N-STAGE1-PLAN.md` 第 2、3、8.2 節。全部純 Node、不裝套件、只讀檔案；基準版本用 `git` 讀。

## 指令
- 檢查本身（CI 快速檢查跑 `--strict` 版本）：`node tools/i18n-check.mjs --strict`
  - `--baseline <git 參照>`：原文覆蓋檢查的基準，預設 `7db7f16`（v181）。
  - `--strict`：另外要求 JS 不得再有介面中文字面值（允許清單見下方第 7 項）。
  - `--root <目錄>`：對別的專案目錄執行（突變測試用）。
  - 結束碼：0 通過；1 有錯，每個錯誤一行 `檔案:行 原因`。
- 突變測試（驗證檢查腳本本身會抓錯）：`node tools/tests/i18n/check.test.mjs`
  在暫存目錄用合成資料建假專案（各自一個 git 基準 commit，用獨立的 git 設定，不讀使用者的），每項檢查各有應失敗與應通過的案例，另測 `t()` 的取值、代入、缺鍵記錄、沒有 `Object.hasOwn` 的環境；第 8 段是批 0 驗收的突變案例 N1–N31（含遮蔽、DYNAMIC、重複鍵等變體）；第 9 段是批 1 的誤報修正（物件／class 方法名 `t(){}` 不算呼叫、三元分支外加括號）與 J8 code 檢查（缺鍵失敗、鍵齊全通過、`'url'` 例外）的正反向案例（B1–B3、J8，共 22 項）；第 10 段是批 4 的含換行基準字串（標題與內容拆成兩個鍵、換行留在程式裡，每一段都要與某個值完全相同；批 5 補上只有一段加尾端換行的情況；NL1–NL8，共 8 項）；另有批 7 的 `tour.js` 模板移除清單（3 項）與第 11 段 `--strict` 允許清單（S1–S10：用真的 `web/` 與清單的複本，在 `tour.js`、`app.js`、`ai-import-parse.js` 等加中文字面值要被擋，清單過期或格式錯也要擋）；另測 `web/` 下清單外的 JS（含子目錄、`.mjs`、新的 vendor 檔）在 `--strict` 要被擋；第 12 段是英文表（E1–E8：缺鍵、空表、多餘鍵、佔位符與單複數分支、`.html` 標籤與 href、缺 `other`、含中文、`EN_CJK_OK` 例外用腳本複本測），合成資料沒指定英文表時用繁中值把非 ASCII 字元換成 `x` 當英文表；結束時刪除暫存目錄。約 3～5 分鐘。
- 盤點（列出介面中文字串、參與判斷的位置、localStorage 寫入點）：
  `node tools/i18n-inventory.mjs`；加 `--all` 列每一筆，`--file app.js` 只看某檔，`--json` 輸出 JSON。

斷詞與分類在 `tools/i18n-lib.mjs`，盤點與檢查共用；改它之後要確認盤點輸出不變（先存舊的 `--json`／`--all` 輸出，改完 `diff` 要為空）。

## 每項檢查抓什麼
1. **缺鍵**：`t('鍵')`、`I18N.t('鍵')`、`LRI18N.t('鍵')` 的鍵不在繁中字串表（只認字串表自己的鍵，`toString` 之類的原型屬性算缺鍵；`app.js` 的 `function t` 本體不算）；`t(cond ? 'a.b' : 'a.c')`（含巢狀三元）兩邊都是字面值時每個鍵都檢查、都算用到。`t()` 的鍵不是字面值時，必須是 `'前綴' + 代碼 [+ '後綴']` 或 `` `前綴${代碼}後綴` ``，前綴在 `DYNAMIC` 裡，且字串表至少有一個鍵符合整個「前綴…後綴」樣式（後綴拼錯會抓到；中段只代表一層，不跨 `.`）。`DYNAMIC` 每項都要非空且以 `.` 結尾。`t?.(…)` 與 `` t`…` `` 直接報錯。三元分支可外加括號 `('a.b')`；物件／class 的方法名 `t(){}`、`t(x){}` 不算呼叫。
   - **區域變數 `t` 遮蔽**：`t(` 呼叫所在的作用域有區域宣告 `t`（`const`／`let`／`var`（提升到函式）、解構、函式參數、箭頭函式參數、`catch` 參數、`for` 迴圈變數）就報錯。用斷詞器＋括號作用域近似判斷，誤報優先於漏報。`tour.js` 在 IIFE 裡用 `function t`（不能寫 `const t`，會被當成遮蔽）。
2. **沒用到的鍵**：字串表的鍵沒有被 `t()` 或 `data-i18n*` 用到（`DYNAMIC` 前綴底下的鍵算用到）。`web/i18n.js` 的物件常值有重複鍵也報錯。
   - **J8 每個 `code` 都有對應鍵**：掃描 `web/*.js` 裡 `skip(line, reason, 'code', params)` 呼叫的第三個參數，字面值 code（`'url'` 例外，直接顯示 `params.label`）必須有 `aiImport.skip.<code>` 鍵，否則報錯；code 不是字面值也報錯；這些鍵算用到。沒有第三個參數（現況）時不檢查、不誤報；方法定義 `skip(){}`、`obj.skip()` 不算。
3. **HTML 與字串表不同**：`index.html` 的 `data-i18n` 文字、`data-i18n-html` 內容、`data-i18n-attr="屬性:鍵"` 的屬性值，要與字串表的值逐字相同（HTML 端空白依 HTML 規則合併）；鍵不存在、`data-i18n` 元素內含標記、`.html` 鍵配錯標註方式、`data-i18n`／`data-i18n-html` 元素沒有自己的結尾標籤（例如省略 `</li>`）、同一元素兩種都標，也會報錯。
4. **佔位符不一致**：值裡有 `{x}` 但呼叫端沒傳 `x`，或傳了值裡沒有的變數（第二個參數是物件常值時才檢查；字面值計算屬性 `{ ['x']: 1 }` 算鍵）。
5. **不安全的標記**：`.html` 鍵不得含 `{x}` 佔位符（代入的值不跳脫）；非 `.html` 鍵的值不得含 `<`；`.html` 鍵只能用 `b`、`em`、`code`、`br`、`a`，標籤不得帶屬性（`a` 只能有 `href`／`target`／`rel`）；去掉合法標籤後值裡還有 `<` 就報錯（擋 `<img src=x onerror=…` 這種沒有結尾 `>` 的標籤）。站內連結必須 `/` 開頭且第二個字元不是 `/` 或 `\`（或 `#` 開頭；先解字元參照、去掉 tab／換行再判斷），其他連結必須是基準版本已有的網址。
6. **原文被改字**：用盤點列出基準版本的每個介面字串，必須仍以字面值存在於**同一檔案的介面字串**裡（只剩在 `log()` 裡不算），或出現在字串表的值裡（`${…}` 與 `{x}` 視為相同）。單純字面值要與某個值完全相等；拼接、模板、HTML 文字片段，以及本身在拼接或模板 `${}` 裡的三元運算分支，才允許只是值的一部分（三元的 `?`／`:` 用斷詞器判斷，物件字面值的 `:` 不算，可跨行）。抓抽字串時打錯字、少空白、全形半形換掉。含換行的基準字串（標題＋換行＋內容，批 4 新增；或只有一段＋尾端換行，批 5 補上）若整句找不到，改成切開換行、濾掉空段後，每一段都必須與某個值（或同檔案的介面字串）完全相同。**已知限制**：這條規則只檢查每段是否等於某個字串表值，不檢查段落順序與分隔符（兩段對調、換行被改掉或漏掉都抓不到），由頁面測試把關：批 4 的各處是 `manage-text.test.mjs` 第 2 段；批 5 的三處（匯出完成×2：分享與下載；複製完成）是 `import-text.test.mjs`（GitHub 的 Browser tests 會跑，不在快速檢查）。讀不到基準版本會直接報錯（CI 的 checkout 已設 `fetch-depth: 0`）。刻意移除的基準字串只能列在 `tools/i18n-check.mjs` 的 `REMOVED` 小清單，每筆須同時符合「基準那行的寫法」與「目前 web/app.js 已改用 t() 且舊寫法不在、字串表值形如預期」才放行（J7 的 `.replace(…, '新增 ')`、批 6 的句中條件片段、批 7 `tour.js` 兩段含 `<p>` 標記的「位置：」模板）；只在清單裡不放行。
7. **`--strict`**：`web/*.js` 不得再有介面中文字面值（`log()`、資料、規則、內部碼除外，分類規則同盤點）。計畫第 6 節本來就不翻、但盤點仍歸為介面字串的項目列在 `tools/i18n-strict-allow.json`：每筆有 `file`、`text`、`context`（該行必須含的原始寫法，要包含 `text`）、`count`（出現次數）、`why`。目前只有 `app.js` 的連線原因內部碼（J5）與即時診斷文字（J10）、`ai-import-parse.js` 的 `reason` 與預設驗證函式（J8；`app.js` 一律傳 `validateStreamUrl`）、`ai-import-data.js` 的「不限」。比清單多（含同一行多寫一次、用到別處）照樣報介面中文；比清單少報「允許清單過期」。改到這些行時要同步更新清單；新的介面文字一律用 `t()`，不要加進清單。
   - **清單外的 JS**：掃描的檔案寫在 `tools/i18n-lib.mjs` 的 `FILES`。`web/`（含子目錄）出現清單外的 `.js`／`.mjs`／`.cjs`（`i18n.js` 與 `THIRD_PARTY` 列的 `web/vendor/hls.min.js` 除外）直接報錯，要加進清單。
   - **已知限制**（這些寫法裡新增的中文 `--strict` 不會擋）：`web/app.js` 的 `Error(...)` 訊息一律視為 log；`connectAndPlay` 的原因（任何檔案）與 `web/app.js` 的 `#diag` 診斷文字屬刻意不翻的類別。
8. **相容性**：`web/*.js`（含 `i18n.js`、`sw.js`）不得用 `Object.hasOwn`（Safari 15.4 才有）。
9. **英文表（階段 2 批 3 起）**：`STR.en` 必須與繁中鍵完全相同（缺鍵、多餘鍵都報錯；空表報「英文表是空的」）；值是字串或 `{ one, other }`（兩者都要有且是字串）；每個值（單複數每一支）的 `{x}` 佔位符集合與繁中相同；`.html` 鍵的標籤名與次數、`<a>` 的 `href` 與繁中相同，並套用第 5 項的標記規則；值不得含中文字元（CJK 與全形標點），例外只能是語言自稱，加進 `tools/i18n-check.mjs` 的 `EN_CJK_OK`。

已知不檢查（規格外，突變測試標成預期通過）：兩個鍵對調、`<a target="_blank">` 沒有 `rel`、`vars` 用變數傳。

## 畫面比對（需 Chrome）
- 指令：`node tools/i18n-dom-diff.mjs`（需 Chrome／Edge 與 `playwright-core`；`LR_CHROME`、`LR_PW_DIR` 同其他瀏覽器測試，沒設 `LR_PW_DIR` 會暫裝到暫存目錄並在結束時刪除）。
  - `git archive` 解出基準版本（`--baseline`，預設 `33833c5`＝v203 merge）的 `web/`，與目前的 `web/`（`--current <目錄>` 可改）各開本機伺服器，用同一組合成資料打開 36 個畫面（`--list` 列出；`--only home,settings` 只跑部分，`settings` 也含 `settings-*`），各在 323／375／390／430px（`--widths` 可改）比對。
  - 抓得到：整頁 `innerText` 與各元素直屬文字改字、少空白、全形半形換掉；`aria-label`／`placeholder`／`title` 改動；`document.title`；元素 `getBoundingClientRect`（取整數）位置或大小改變；畫面打不開、頁面錯誤不同。逐筆印出「狀態、寬度、選擇器、基準值、目前值」。
  - 只包文字用的 `<span data-i18n>`（表單 label、蜜罐 label、配色名稱、`#ctDone`、加入主畫面提示）和其他元素一樣比對文字與位置；span 的字型、顏色、display、邊距與外層不同另報「span 樣式不同」。
  - 排除與正規化：`APP_VERSION`（兩邊各自從 `app.js` 讀出，任何 vNNN 都可）換成同一個代號；時間固定、`Math.random` 固定種子、動畫與轉場歸零；`#diag`、`#log` 內容（含時間與 UA）不比對文字；外部網路一律攔截、Service Worker 停用。
  - 基準要跟著發版更新：刻意的畫面改動合併後，把腳本的預設基準改成新的發版 commit。沒有接 GitHub 的 Browser tests（任何刻意的畫面改動都會紅，且完整約 6 分鐘），要在本機跑。
  - 時間：完整約 6 分鐘起（144 個畫面×寬度；本機實測 355～764 秒，機器忙時明顯變慢，工具的逾時至少設 600000 或放背景跑）；`--jobs N` 可平行，但本機沒有變快。
  - 結束碼：0 相同；1 有差異；2 環境不足或兩邊都打不開。
- 突變測試：`node tools/tests/i18n/dom-diff.test.mjs`（約 70 秒）。在暫存複本改按鈕文字一字、刪 `aria-label` 的半形空白、改元素寬度，各自要失敗並指到正確位置；沒改的複本要通過；確認真正的 `web/` 沒被動到。

## 英文版面量測（批 4，需 Chrome）
- `node tools/check-layout-text.mjs [--lang zh|en|both] [--verbose] [web 目錄]`（約 3 分鐘；`LR_PW_DIR`、`LR_CHROME` 同上）：360／390／430×844、中英各一次、合成資料，打開狀態列與播放列、分頁、空白狀態、設定視窗（含最上排標題＋4 顆圖示、重設／備份展開、清空確認框）、語言清單視窗 `#dlgLang`、AI 匯入選單、匯入預覽、提示框與 `showUndo`、導覽便條 3 頁、設定導覽 7 頁，量截斷／溢出、超出容器或視窗、按鈕與標籤換行比中文多、列高比中文高、同列重疊。英文或中文有 FAIL 結束碼 1；中文應全過，有 FAIL 是既有問題或誤判，要另外說明，不調門檻。突變驗證：在 web 的暫存複本 `styles.css` 加 `#btnAiCopy{white-space:nowrap;overflow:hidden;width:40px}`，以 `--lang zh <複本>` 執行要 FAIL 並指到 `#btnAiCopy`。
- `node tools/check-layout.mjs --lang en`：分頁按鈕幾何不變量的英文版（預設繁中，輸出不變）。

## 捷克語（cs）檢查
- 字串表對照：`node tools/i18n-verify-cs.mjs`（純 Node，數秒）。`i18n-check.mjs --strict` 已查 `STR.cs` 鍵集合、佔位符（對繁中）、`.html` 標籤、含中文、標記安全、單複數四分支（one／few／many／other）；這支補查對照 `STR.en` 的鍵順序、頭尾空白、佔位符、非 `.html` 不得含標籤、單複數各支佔位符一致。`--root <目錄>` 可對別的專案目錄執行。結束碼 0／1。
- 畫面文字：`node tools/tests/i18n/cs-text.test.mjs`（約 45 秒；開 PR 時 CI 會跑；`LR_PW_DIR`、`LR_CHROME` 同上，沒設 `LR_PW_DIR` 以結束碼 2 結束；`--list`、`--only`、`--jobs N`、`--no-mutants`、`--web <目錄>` 同 `en-text`）。以 `?lang=cs` 走訪 `en-text` 的 28 個畫面，另加 `topbar`（右上四顆按鈕 aria-label 由 `app.js` 的 `t()` 換掉，不再是 `index.html` 的靜態中文）、`plural`（所有單複數鍵×12 個數值，`t()` 等於 `Intl.PluralRules('cs')` 選到的分支）、`lang-list`（三列、Čeština 打勾）、`privacy-link`（連結 `/privacy/#cs`）共 33 個畫面；Turnstile `language` 為 `cs`、`<html lang>` 為 `cs`；`data-i18n*` 全部等於 `STR.cs`；沒有殘留中文（例外同 `en-text` 的 `EXCEPTIONS`，`<head>` 的 `title`／`meta`／`og` 仍是中文，階段 3 才翻）；三項突變（捷克語鍵改中文、拿掉 `data-i18n`、`app.js` 寫死中文）都要 FAIL。
- 版面量測：`node tools/check-layout-text.mjs --lang cs [--widths 320,375,390] [--fails] [--verbose]`（約 3 分鐘；`--lang` 現在接受 `zh|en|cs|both|all`，`both`（預設）＝中英、`all`＝中英捷；`--widths` 預設 360,390,430；`--fails` 列出每一筆失敗，預設只列各項最差）。捷克語與中文基準比較，規則同英文（截斷／溢出、超出容器、換行比中文多、列高比中文高、重疊）。`node tools/check-layout.mjs --lang cs`：分頁按鈕幾何不變量（預設繁中）。這是量測不是通過條件：捷克語字比中文長，有 FAIL 時列出鍵名與畫面給站長取捨，不調門檻、不自行改字。已知結果（v201 工作樹，320／375／390）見 `docs/i18n-cs-review.md` 第五節的表。
- 其他寫死語言的測試：`tests/behavior/icons-ai-menu.test.mjs` 已納入 cs（圖示名稱非鍵名、首字大寫、不含中文且不重複；AI 選單地區／類型不含中文、超過三分之一與英文值不同）；`pseudo-locale.test.mjs` 只用繁中表找中文，與目標語言無關，不需加；`status-text`、`manage-text`、`tour-text` 等把 v181 繁中原文寫死，不適用；`copy-url`、`import-feedback`、`play-button`、`tests/category/*` 的英文案例是驗邏輯（用哪個鍵），與語言無關，未加 cs。
- 母語者確認清單（需實機／需人工）：`docs/i18n-cs-review.md` 第四節標出的詞（Načítání／Vyrovnávání paměti、Hudba světa、Přidat na plochu、Rozumím、Vzhled、Resetovat、Anotace 等）。

## 備援測試（需 Chrome）
- 指令：`node tools/tests/i18n/fallback.test.mjs [--baseline <git 參照>]`（約 15 秒；`LR_CHROME`、`LR_PW_DIR` 同上）。
- 在暫存複本用基準版本（預設 `7db7f16`）的 `index.html`（沒有載入 `i18n.js`）配目前的 `app.js`，確認沒有 pageerror、Service Worker 有註冊、`t()` 退回鍵名；新 `index.html` 也照常。另有兩個突變要被抓到：拿掉 `app.js` 開頭的備援直接用 `LRI18N`、把 `function t` 改成 `const t`（與 `index.html` 內嵌主題腳本的全域 `var t` 衝突，整支 `app.js` 不執行）。
- 改了 `app.js` 開頭的 `I18N`／`t` 備援、`index.html` 的 script 順序或內嵌主題腳本時要跑。GitHub 的 Browser tests 也跑這支（「多國語言備援」那組，checkout 用 `fetch-depth: 0`）。

## 主題切換＋全域 t() 測試（需 Chrome）
- 指令：`node tools/tests/i18n/theme.test.mjs`（約 1～2 分鐘，本機實測 99 秒含暫裝 playwright-core；`LR_CHROME`、`LR_PW_DIR` 同上）。
- 在暫存複本跑 30 種起始狀態（系統淺／深 × 調色盤 未設／a／b／c／d × 主題 未設／淺／深）：`t` 是函式且缺鍵回傳鍵名、初始主題與調色盤正確、主題按鈕切換兩次、設定裡切四個調色盤、清掉主題後跟隨系統深淺、沒有頁面錯誤。
- 反向驗證：把 `function t` 改成 `const t`（與內嵌主題腳本的 `var t` 衝突），測試必須失敗並看到 `already been declared`。
- 改了內嵌主題腳本、主題／調色盤程式、`app.js` 開頭的 `t` 時要跑。
- GitHub 的 Browser tests 也跑這支（「主題切換」那組）。

## 語言引擎測試（階段 2 批 2；Node＋Chrome）
- 指令：`node tools/tests/i18n/lang-switch.test.mjs [--baseline <git 參照>]`（約 15 秒；`LR_CHROME`、`LR_PW_DIR` 同上，沒設 `LR_PW_DIR` 會暫裝到暫存目錄並在結束時刪除）。基準預設 `8c26ffa`（v190），用 `git show` 逐檔提供，不需 `tar`。
- 第 1 段（Node，vm 載入 `web/i18n.js`＋假 `location`／`localStorage`）：`?lang=en`／`zh`／`zh-Hant` 寫入 `lr.lang`（JSON 編碼）、`?lang=xx`／`EN` 忽略、已存值不支援或非 JSON 用繁中、`localStorage` 丟例外只看網址、英文缺鍵退回繁中不記 `missing`、單複數 `{ one, other }`。
- 第 2 段（Chrome）：無參數時繁中 DOM（所有 `data-i18n*` 元素的文字、`.html` 內容、屬性與 `#introBody`）與基準相同；`?lang=en` 持久化、`<html lang>`、英文空表時畫面退回繁中且 `missing`／診斷記錄沒有「缺少字串鍵」；臨時塞 `STR.en` 後 `applyI18n(document)` 套用文字與屬性、`.html` 白名單（`<script>`、`<img onerror>`、`javascript:`、`onclick`、`//`、`/\`、`http:` 連結都清掉且不執行）；`#introBody` 的英文附註英文模式隱藏、繁中顯示；Turnstile `language`（替身）；`?lang=zh` 還原；`localStorage` 丟例外。
- 批 6（v194）：Node 段測瀏覽器語言（`navigator.languages` 第一個 `zh` 開頭 → 繁中，其他 → 英文，不寫入 `lr.lang`；已存值與 `?lang` 優先）；Chrome 段用 `locale` en-US／ja-JP／fr-FR／zh-CN／zh-TW 開頁、設定最上排最左的語言圖示 `#btnLang`（ghost、24px、stroke 1.6、aria-label）與語言清單視窗 `#dlgLang`（由 `SUPPORTED`＋`LANG_NAMES` 產生、各列 `lang` 屬性、radio＋`aria-checked`、目前語言打勾；點目前語言或「關閉」只關視窗；點另一個重新載入並去掉 `?lang` 保留 `advanced=1`；寫入失敗時改帶 `?lang`）、320～430 寬中英最上排「設定／Settings」＋4 顆圖示同一行不溢出、清單每列單行、英文模式隱私連結 `/privacy/#en`、隱私頁 `id="en"` 錨點。
- 改了 `web/i18n.js` 的語言決定、`t()`、`applyI18n`、白名單，或 `styles.css` 的附註隱藏規則時要跑。GitHub 的 Browser tests 也跑這支（「多國語言切換」那組，checkout 用 `fetch-depth: 0` 讀基準）。

## 播放狀態列與短句文字測試（批 3 起；Node＋Chrome）
- 指令：`node tools/tests/i18n/status-text.test.mjs`（約 15 秒；第 2 段需 `LR_PW_DIR`、`LR_CHROME` 同上，沒設只跑第 1 段）。
- 第 1 段：把 v181 原文逐字寫死，與字串表（含 `{sec}`、`{min}`、`{name}` 代入）逐一比對（53 項）。第 2 段：開本機頁面、audio `play()` 用替身，實際觸發播放狀態列（連線中、播放中、緩衝中、離線、重試 N 秒、閒置逾時、已停止、定時到）、定時停止 aria／資訊列、分頁與空白提示、星星、滑動鈕、移動對話框、主題與版面按鈕 aria-label、關於版本列，確認顯示文字與 v181 相同且沒有頁面錯誤。每批新增會顯示的鍵時，在 `CASES` 補一列。留言錯誤訊息另由 `feedback-limit-test`（`limit.test.mjs`）涵蓋。
- GitHub 的 Browser tests 也跑這支（「狀態列文字」那組）。

## 管理、分類、新增電台與網址驗證文字測試（批 4 起；Node＋Chrome）
- 指令：`node tools/tests/i18n/manage-text.test.mjs`（約 15 秒；第 2 段需 `LR_PW_DIR`，同上，沒設只跑第 1 段）。
- 第 1 段：v181 原文逐字寫死，與字串表（含 `{name}`、`{n}`、`{m}`、`{ext}` 代入）逐一比對（78 項，含批 5 匯入匯出 42 項，批 5 只比字串表）。第 2 段：開本機頁面（合成電台），實際觸發管理頁（分類標題、移除鈕、開關 aria-label、空白提示、移除後的復原提示）、重設按鈕的暫時文字與 1.5 秒後還原、清空電台與分類（確認標題與內文含換行、失敗提示、完成提示）、分類頁（空白提示、編輯鈕、開關 aria-label、新增／編輯標題、刪除確認）、新增電台表單（沒填名稱、網址太長、格式不正確、http、非 https、播放清單檔、網址重複，與 `validateStreamUrl` 各 label）、新增到被關閉分類時的自動顯示提示，確認文字與 v181 相同且沒有頁面錯誤（含第 1 段共 122 項）。測試把表單設 `noValidate`，才能送出會被瀏覽器原生 `type=url` 擋掉的值（被測的是程式端驗證）。每批新增會顯示的鍵時，在 `CASES` 補一列。
- GitHub 的 Browser tests 也跑這支（「管理文字」那組）。

## 匯入匯出文字與匯出內容測試（批 5 起；Chrome）
- 指令：`node tools/tests/i18n/import-text.test.mjs`（約 40 秒；需 `LR_PW_DIR`、`LR_CHROME` 同上，沒設 `LR_PW_DIR` 直接以結束碼 2 結束）。
  - `--compare 7db7f16,694472d`：另外用 `git archive` 取出指定版本的 `web/`（需系統有 `tar`），跑同一組匯出種子，比對下載內容、位元組數、建議檔名、複製文字與完成提示（約 60 秒）。
  - `LR_WEB_REF=<git 參照>` 或 `LR_WEB_ROOT=<web 目錄>`：整套改測指定的 `web/`。v181（`7db7f16`）與批 4（`694472d`）也應全部通過（證明沒有改字）。
- 涵蓋：匯入錯誤（空檔案、超過 4 MB 的檔案與貼上、非 JSON、格式不對、非 LeaRadio、版本不正確、較新版本、讀檔失敗）、各種略過原因與超過 5 個名稱的「…」、取代警告與確認視窗、AI 匯入的移除清單（超過 8 台、剛好 8 台、只有數量）、取消勾選後綴、寫入失敗與回復、匯入成功與復原、分享／下載／剪貼簿匯出、複製視窗（剪貼簿失敗、下載失敗）、貼上匯入視窗。
- 匯出內容：固定時鐘＋合成種子，與寫死在測試裡的期望內容逐位元組比對（只有 `appVersion` 用受測版本代入）。刻意改匯出格式時要一起更新 `EXPECTED_EXPORT`。
- 字串表逐字比對仍在 `manage-text.test.mjs` 第 1 段。GitHub 的 Browser tests 也跑這支（「匯入匯出文字」那組）。

## 預覽試聽與 AI 匯入文字測試（批 6 起；Node＋Chrome）
- 指令：`node tools/tests/i18n/preview-ai-text.test.mjs`（約 20 秒；第 2 段需 `LR_PW_DIR`、`LR_CHROME` 同上，沒設只跑第 1 段）。
- 第 1 段：v181 原文逐字寫死，與字串表（含代入）逐一比對。第 2 段：預覽試聽各狀態與 aria-label（audio 用替身，不連線）、顯示更多、AI 視窗的語言「不限」與複製訊息、AI 匯入預覽的分類選單、說明、合併／取代摘要、略過原因、超過上限、輸入太長、超過 100 筆不合規。
- `LR_WEB_REF=<git 參照>` 或 `LR_WEB_ROOT=<web 目錄>`：改測指定的 `web/`（只跑第 2 段，必須同時設 `LR_PW_DIR`，否則沒有任何檢查、結束碼 2）；v181（`7db7f16`）也應全部通過。
- 「最多匯入…其餘略過。」（沒有略過筆數）在目前解析器下走不到，只比字串表。GitHub 的 Browser tests 也跑這支（「試聽與 AI 文字」那組）。
- 需實機：iPhone 上真正的串流試聽、逾時與失敗訊息、剪貼簿權限。

## 導覽與表單 label 文字測試（批 7 起；Node＋Chrome）
- 指令：`node tools/tests/i18n/tour-text.test.mjs`（約 35 秒；第 2 段需 `LR_PW_DIR`、`LR_CHROME` 同上，沒設只跑第 1 段）。
- 第 1 段：v181 原文逐字寫死，與字串表比對。第 2 段：首次導覽 3 頁、重新導覽（純文字卡片的「位置：」）、橫向 844×390（提醒與位置同一行）、設定導覽 7 頁（v194 起第 1 頁是語言）、14 個表單 label；另把字串表的值換成含 `<img onerror>` 的字串，確認導覽只當文字顯示（首次導覽 3 頁、位置列、橫向、設定導覽第 1、2 與第 5 頁）。
- `LR_WEB_REF=<git 參照>` 或 `LR_WEB_ROOT=<web 目錄>`：改測指定的 `web/`（不跑跳脫段；受測版沒有語言圖示 `#btnLang` 時設定導覽跳過語言頁）；v181（`7db7f16`）也應全部通過。
- 導覽的幾何與動畫由 `visual-annotation` Skill 驗收。GitHub 的 Browser tests 也跑這支（「導覽文字」那組）。

## 假語言測試：找沒走字串表的介面中文（Chrome）
- 指令：`node tools/tests/i18n/pseudo-locale.test.mjs`（約 3 分鐘；需 `LR_PW_DIR`、`LR_CHROME` 同上，沒設 `LR_PW_DIR` 以結束碼 2 結束）。`--list` 列畫面、`--only home,add` 只跑部分（不做清單過期與覆蓋率檢查；有不認得的名稱以結束碼 2 列出）、`--jobs N`（預設 3）、`--verbose`（另列 A 的每一筆與各畫面耗時）。
- 做法：暫存複本的字串表每個值包上 `⟦⟧`（`{x}` 佔位符留在記號外，代入的變數值也要通過檢查），並實際套用 `data-i18n`／`-html`／`-attr`（正式版繁中不寫回 DOM）；走訪畫面，掃文字節點、`aria-label`／`placeholder`／`title`／`alt`／`value` 等屬性（含隱藏元素，標「可見／隱藏」）、一閃即逝的 DOM 變動、剪貼簿、分享、下載檔名、鎖定畫面資訊、原生對話框、`styles.css` 的 `content`。記號外的漢字、假名、全形標點即列出。
- 結果分類：A 允許清單（`<head>` 靜態原有的 `title`／`meta`、診斷記錄、`body` 內的 `lang="en"`、語言自稱、未分類內部碼 `自訂`）；B 階段 2 已知缺口（腳本的 `KNOWN_B`）；C0 `index.html` 裡顯示前會被 JS 覆寫的預設值（`HIDDEN_DEFAULTS`，一旦看得到就算 C）；C 新發現。
- 結束碼：0 沒有 C；1 有 C、缺字串鍵、清單外的未呼叫鍵或自我檢查失敗；2 環境不足、有畫面走不到或 `--only` 名稱錯誤。B／C0 項目消失時只提示，請更新清單。出現 C 時改用 `t()`／`data-i18n`，確認是階段 2 才加進 `KNOWN_B`。
- 自我檢查（每次都跑）：另一個複本故意加 HTML 中文、JS 字面值、屬性中文、一閃即逝的訊息、拿掉 `#cgTitle` 的覆寫、`t()` 變數裡塞中文，六項都要被抓到。
- 限制：只涵蓋走得到的畫面，沒走到的分支裡寫死的中文抓不到（JS 字面值另由 `i18n-check --strict` 靜態把關）。結尾會列出 JS 沒呼叫到的鍵；目前走不到的 9 個固定在腳本的 `UNREACHED`，完整執行時多出清單外的鍵就失敗，清單裡的鍵走得到時提示更新。沒走到：`privacy/`、`404.html`、`manifest.webmanifest`（不翻）；系統安裝視窗（`beforeinstallprompt`）、真正的 Turnstile 元件、`hls.js` 引擎實際播放、長按拖曳排序、Service Worker 更新；目前介面走不到的鍵（`confirm.yes`、`aiImport.info.limit`、部分 `aiImport.skip.*`）。電台、分類、輸入內容一律用英數合成資料。只抓中文，寫死的英文抓不到。
- GitHub 的 Browser tests 也跑這支（「多國語言假語言」那組）。

## 英文畫面文字測試（批 5；Chrome）
- 指令：`node tools/tests/i18n/en-text.test.mjs`（約 1 分鐘；需 `LR_PW_DIR`、`LR_CHROME` 同上，沒設 `LR_PW_DIR` 以結束碼 2 結束）。`--list`、`--only home,play`（不跑突變）、`--jobs N`、`--no-mutants`、`--web <目錄>`。GitHub 的 Browser tests 也跑（「英文畫面文字」那組）。
- `?lang=en` 走訪 28 個畫面（首頁有電台／空白、播放列與狀態、定時停止、showUndo、設定、重設與清空確認、匯出／複製／分享、貼上匯入、匯入預覽與取代確認、AI 匯入與預覽、電台管理、分類刪除確認、新增電台錯誤、意見回饋錯誤與 Turnstile 語言、版權、加入主畫面、FAQ、導覽 3 頁、設定導覽 7 頁）。每項印 PASS／FAIL：`data-i18n*` 全部等於 `STR.en`、JS 代入的代表性訊息等於 `STR.en`（含 `{x}` 代入）、沒有殘留中文（含隱藏元素、一閃即逝的訊息、剪貼簿、分享、下載檔名）、沒有頁面錯誤。
- 例外（腳本的 `EXCEPTIONS`）：`<noscript>`、`#diag`／`#log`、body 內 `lang="zh*"` 區塊（語言清單 `#dlgLang` 的「中文」）、`#aiLang` 語言自稱、未分類內部碼 `自訂`（匯出 JSON、`<option value>`）、`HIDDEN_DEFAULTS`（從未可見時）、`<head>`（階段 3）。
- 突變（每次都跑）：暫存複本把英文鍵改中文、拿掉一個 `data-i18n`、`app.js` 寫死中文，三項都要讓測試 FAIL。

## 程式驗不到、需實機
- 匯入匯出（需實機）：iPhone 的系統分享面板（存到「檔案」、檔名顯示中文、取消後沒有提示）、檔案選擇器選匯出檔匯入、剪貼簿權限與無法複製時長按全選：測試只用替身驗證。
- 畫面文字在 iPhone Safari／主畫面 App 裡的實際顯示（字型、換行）：`dom-diff` 只在桌面 Chrome 驗證。
- iPhone 冷啟動不閃鍵名、更新後文字正常：見計畫第 8.3 節，「需實機」。
- 英文版 iPhone 實機清單：`MANUAL-iphone-en.md`（需實機）。
- 捷克語（需實機）：
  - iPhone Safari 與主畫面 App 以捷克語開頁（設定→語言→Čeština，或瀏覽器語言為 cs），逐頁看首頁、設定、匯入預覽、導覽的捷克語字：是否被截斷、換行難看（尤其播放狀態列、配色名稱 Levandulový soumrak、重設選單、導覽便條第 1 頁標題）；字型 Nunito 拉丁子集是否缺 Č Ř Ž 等帶符號字母而退回系統字型。
  - 隱私頁 `/privacy/#cs`：從設定的隱私連結進入，錨點是否捲到捷克語段落、日期與英文段一致。
  - 母語者確認 `docs/i18n-cs-review.md` 第四節標出的詞；iOS 捷克語系統選單的「Přidat na plochu」「Anotace」字樣與實機是否一致。
  - 真正的 Turnstile 元件是否以捷克語顯示（測試只驗傳給 `turnstile.render` 的 `language`）。
