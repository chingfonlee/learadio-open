# 多國語言化階段 1：細部計畫（2026-12-02；第 10 節三項已由站長決定）

**進度（2026-12-08）**：批 0～7 全部合併（PR #3、#4、#5、#7、#8、#10、#13、#15；v189、356 鍵），2026-12-08 已部署。匯入預覽與套用原屬批 6，已提前在批 5 做完。部署節奏已改為階段 1 全部完成後才部署（取代第 10 節第 3 項）。第 7 節的行號與鍵數是原始估計。細節與下一步見 `docs/HANDOFF.md` 第二十八、二十九節。

上層計畫：`docs/I18N-PLAN.md`。本文件只細化「階段 1」：**把介面中文字串集中到字串表，程式改用鍵取字串；只有繁體中文，畫面與行為完全不變**。不加新語言、不加語言切換。

前置條件（站長已決定）：CI／CD 收尾後才開始（`docs/CICD-PLAN.md`：Deploy 第一次實跑、回復演練）。行號以目前的 v181（`main`，commit `bbfb0cf`）為準。

---

## 1. 盤點結果摘要

重跑指令（純 Node、無外部相依、只讀檔案，約 1 秒）：
```
node tools/i18n-inventory.mjs                 # 統計＋判斷位置＋localStorage 寫入點
node tools/i18n-inventory.mjs --all           # 另列每一筆字串（檔案:行、類型、原文）
node tools/i18n-inventory.mjs --all --file tour.js
node tools/i18n-inventory.mjs --json          # 給其他腳本用
```
做法：自製的 JS 斷詞器（字串、模板字串含 `${}`、正規式、註解）＋簡易 HTML 斷詞器，依前後文分類，不執行任何程式。只算含漢字的字串，註解不算。

### 1.1 統計（2026-12-02）
| 檔案 | 中文字串 | 介面字串 | log()／診斷 | 正規式／規則 | 資料／內部碼 | 判斷位置 | 候選 |
|---|---|---|---|---|---|---|---|
| `web/app.js` | 312 | 202 | 60 | 3 | 47 | 29 | 29 |
| `web/tour.js` | 41 | 41 | 0 | 0 | 0 | 0 | 0 |
| `web/ai-import-parse.js` | 23 | 16 | 0 | 7 | 0 | 5 | 2 |
| `web/ai-import-data.js` | 5 | 1 | 0 | 0 | 4 | 0 | 0 |
| `web/sw.js` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `worker.js` | 1 | 0 | 0 | 0 | 1 | 0 | 0 |
| `web/index.html` | 203 | 203 | 0 | 0 | 0 | 0 | 0 |
| `web/privacy/index.html` | 28 | 28 | 0 | 0 | 0 | 0 | 0 |
| `web/404.html` | 3 | 3 | 0 | 0 | 0 | 0 | 0 |
| `web/manifest.webmanifest` | 1 | 1 | 0 | 0 | 0 | 0 | 0 |
| **合計** | **617** | **495** | **60** | **10** | **52** | **34** | **31** |

- 介面中文約 5,760 字（`index.html` 2,801、`app.js` 1,724、隱私頁 768、`tour.js` 349）。
- 類型（主要）：HTML 靜態文字 198、HTML 屬性 36（`aria-label` 21、`placeholder` 8、`<meta content>` 7）、JS `textContent` 60、JS `aria-label` 20、含變數的模板字串 37、字串相加 26 處、JS 函式參數（`setStatus` 13、`skip` 19、`ctErr` 11、`guide` 9、`showUndo` 8、`askConfirm` 7…）、`log()` 與診斷 60。
- **預估鍵數**：全部約 455（JS 去重 230＋HTML 文字區塊 188＋HTML 屬性 36＋manifest 1）。**照第 6 節的範圍（不含隱私頁、404、manifest、`<head>` 的 title／meta）約 420**；字串相加合併成一句後會再少一些。
- 「資料／內部碼」52：舊內建分類名稱 32、未分類 id `'自訂'` 2、只進診斷記錄的原因碼 13、語言自稱 4、後台狀態 1。

### 1.2 中文字串參與程式判斷（34 處判斷＋31 處候選，歸納成 10 項，逐項改法見第 4 節）
| # | 位置 | 內容 | 處理 |
|---|---|---|---|
| J1 | `app.js:6`、`:17` | 未分類的內部 id `UNCAT = '自訂'`（存在使用者資料裡） | **保留**（資料），顯示改 `t()` |
| J2 | `app.js:87`、`:88` | `OLD_GROUPS`／`OLD_GROUP_ICON` 舊內建分類名稱（遷移時比對舊資料） | **保留**（資料） |
| J3 | `app.js:255、261、264、335、412` | `HINT_TEXT` 提示：`setStatus` 用文字比對決定要不要隱藏；335、412 直接傳同樣的中文字面值 | **改**：改成旗標 |
| J4 | `app.js:464` ↔ `:941` | 播放鍵 `aria-label` 讀回來和 `'停止'／'播放'` 比對，決定要不要重畫 | **改**：兩邊用同一個 `t()` |
| J5 | `app.js:323、325`（呼叫端 400、413、417、532、540、1178） | `connectAndPlay(reason)` 的 `'手動播放'`、`'回前景'`、`'網路恢復'` 比對 | **保留**（只進診斷記錄，不顯示） |
| J6 | `app.js:374、436、539、591、592、1741` | `pauseSrc`／`pauseBy`（`'定時'`、`'鎖屏暫停'`…） | **保留**（只進診斷記錄） |
| J7 | `app.js:1687–1694` ↔ `:1832–1833` | `importSummary()` 產生的句子再用 `replace(/^將新增 /)`、`/^沒有需要新增.*$/` 改寫，結果與 `'沒有新增項目'` 比對 | **改**：回傳結構，不再改寫句子 |
| J8 | `ai-import-parse.js:110、111、164–191`、`app.js:1866–1867` | AI 匯入略過原因：中文 `reason` 同時拿來顯示與分類（`=== LRAI.DUP_REASON`、`/^超過單次上限/.test`、`=== NOURL`…） | **改**：加 `code` 欄位，判斷用代碼 |
| J9 | `ai-import-parse.js:70、74–100、112` | 辨識 AI 回覆中「分類：」「來源」「收聽」等中英文標籤的正規式 | **保留**（解析規則，不是介面文字） |
| J10 | `app.js:606` | 「記錄」頁即時診斷文字中的 `'停止'`（與 J4 同值，被列為候選） | **保留**（診斷，同 `log()`） |

### 1.3 localStorage 與匯出檔（人工對照腳本第三節＋讀程式碼）
- 寫入的鍵：`stations`、`customGroups`、`hidden`、`hiddenGroups`、`order`、`tabOrder`、`favs`、`recent`、`layout`、`palette`、`theme`、`engine`、`watchdog`、`advanced`、`firstUse`、`lastActiveAt`、`diagLog`、`importBackup`、`migratedB`、`migrationBackup(2)`，以及 `tour.js` 的 `tourDone`、`aiTipDone`、`settingsTipDone`（時間戳）。
- **沒有任何鍵存了「介面中文字」之後再被程式比對。** 會出現中文的只有：
  - `'自訂'`（J1）：未分類的內部 id，出現在 `stations[].group`、`order.g` 的鍵、`hiddenGroups`，以及匯出檔的 `group`。**必須維持原值**，否則使用者現有資料的未分類電台會「消失」。
  - `diagLog`：中文記錄行，只用來顯示；`log()` 維持中文，不受影響。
  - 使用者自己的電台／分類名稱與說明：使用者資料，不翻。
  - v129 以前的舊資料以中文分類名稱為鍵：只在遷移時比對（J2）。
  - 其他值都是代碼（`layout` 為 `'v'／'h'`、`engine` 為 `'native'／'hlsjs'`、`theme`、`palette` 字母、id、時間戳）。
- **匯出檔格式不變**：`customStations[].groupName` 由 `groupName()` 產生（未分類時是「未分類」），程式註明「只是方便人讀，匯入時忽略」（`app.js:1387–1389`），匯入端確實沒有讀它。階段 1 輸出完全一樣；之後換語言時這欄跟著變也不影響匯入。匯出檔名 `learadio-清單-YYYYMMDD.json`（`app.js:1609`）是介面文字，改用鍵，結果相同。

---

## 2. 架構

### 2.1 檔案與載入順序
- 新增 `web/i18n.js`：`t()`、`applyI18n()`、目前語言（固定回傳 `zh-Hant`）、繁中字串表。寫法比照 `ai-import-*.js`（瀏覽器掛全域 `LRI18N`、Node 用 `module.exports`），讓檢查腳本在 Node 裡也能直接讀字串表。
- 字串表**內嵌在 `i18n.js`**（不另外下載 JSON）：少一次請求、離線時不會缺表；約 420 個鍵，估計 25KB 上下（gzip 後更小）。
- `index.html`：在其他本站腳本之前加 `<script src="/i18n.js"></script>`（`ai-import-data.js` 之前）。
- `sw.js`：`SHELL` 加 `'i18n.js'`；`tools/check.mjs` 已會檢查「index.html 的本站 script 都在 SHELL 裡」與「SHELL 檔案都存在」，漏加會失敗。
- CSP：`script-src 'self'` 已允許本站檔案，**不用改 `_headers`**（沒有新增內嵌腳本，主題腳本的 sha256 不變）。

### 2.2 介面
```js
// web/i18n.js（示意）
(function (g) {
  'use strict';
  const STR = { 'zh-Hant': { 'player.play': '播放', 'status.retryIn': '連線中斷，{sec} 秒後重試…', /* … */ } };
  const DYNAMIC = ['aiImport.skip.', 'url.err.'];      // 允許以「前綴＋代碼」組出的鍵（檢查腳本據此判斷有沒有用到）
  let lang = 'zh-Hant';                                // 階段 1 固定；階段 2 才依 navigator.language 與設定決定
  const missing = [];                                  // 缺鍵記錄：app.js 載入後轉成 log()
  function t(key, vars) {
    let s = STR[lang] && STR[lang][key];
    if (s == null) s = STR['zh-Hant'][key];            // 其他語言缺鍵 → 退回繁中
    if (s == null) { if (!missing.includes(key)) missing.push(key); return key; }   // 繁中也缺（程式錯誤）：顯示鍵名並記錄
    return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s;
  }
  function applyI18n(root) {
    if (lang === 'zh-Hant') return;                    // 階段 1：HTML 本來就是繁中，完全不碰 DOM
    /* 階段 2：處理 [data-i18n]、[data-i18n-html]、[data-i18n-attr] */
  }
  const LRI18N = { t, applyI18n, lang: () => lang, missing, DYNAMIC, STR };
  g.LRI18N = LRI18N;
  if (typeof module !== 'undefined' && module.exports) module.exports = LRI18N;
})(typeof window !== 'undefined' ? window : globalThis);
```
- `app.js` 開頭（批 0 已做）：`const I18N = window.LRI18N || { t: key => key, missing: [], onMissing: null };` 加 `function t(key, vars) { return I18N.t(key, vars); }`，之後的批次一律呼叫這個 `t()`。**不能寫 `const t`／`let t`**：`index.html` 的內嵌主題腳本有全域 `var t`，Chrome 實測會丟 `Identifier 't' has already been declared`，整支 `app.js` 不執行（`function t` 可以；全域 `const LRI18N` 與 `window.LRI18N` 同名則實測不衝突，但為了好讀改名 `I18N`）。`tour.js` 是 IIFE，裡面可寫 `const t = I18N.t;` 或直接用全域 `t`，但要注意區域變數 `t` 的遮蔽（見第 7 節「批 3～7」）。`app.js` 啟動時把 `I18N.missing` 逐筆寫成 `log('缺少字串鍵 ' + key)`，之後新發生的缺鍵也由 `t()` 呼叫掛勾記錄（`I18N.onMissing = k => log(...)`）。
- **缺鍵時退回原文**：其他語言缺 → 繁中；繁中也缺 → 顯示鍵名並寫診斷記錄。繁中缺鍵在 CI 由檢查腳本擋下（第 8 節），正常不會發生。
- 變數用 `{name}` 佔位，值一律轉成字串直接取代；**結果照原本的去向輸出**（原本 `textContent` 的仍用 `textContent`）。
- 單複數：階段 1 不需要。保留做法：階段 2 若某個值是物件 `{ one, other }`，`t()` 依 `vars.n` 用 `Intl.PluralRules` 選；呼叫端不用改。
- **HTML 片段**：只有鍵名以 `.html` 結尾的值可以含標記，允許的標籤限 `b`、`em`、`code`、`br`、`a`（只限站內或已存在的外部連結）。`tour.js` 用模板組 HTML 的地方（`:197`、`:242`、`:329`）插入 `t()` 結果時一律先跳脫（新增 `esc()`）；`.html` 鍵才可原樣插入。階段 1 結果不變（目前文字都沒有 `<`、`&`），這是為階段 2 的譯文先設護欄。

### 2.3 HTML 怎麼標
- 純文字元素：`<button id="btnExport" data-i18n="settings.backup.export">匯出清單</button>`。
- 含少量標記的段落（常見問題、版權說明、空白狀態說明）：整段一個鍵，`data-i18n-html="faq.add.a.html"`，值就是目前的 innerHTML。
- 屬性：`data-i18n-attr="aria-label:player.prev"`；多個屬性用 `;` 分隔，例如 `data-i18n-attr="placeholder:ai.query.placeholder;aria-label:ai.query.label"`。
- **保留中文原文當預設值**：HTML 裡的中文一字不改，所以 JS 還沒跑完時畫面就是正確的，不會閃；而且階段 1 的 `applyI18n()` 對繁中直接返回，**DOM 完全不被改動**。HTML 與字串表的一致性改由檢查腳本保證（第 8 節：每個 `data-i18n` 元素的文字必須與字串表的值完全相同）。
- JS 之後會覆寫內容的元素（例如 `#nowStatus`、`#impSummary`）不標 `data-i18n`，由 JS 的 `t()` 負責，避免同一處兩個來源。
- `<html lang="zh-Hant">`、Turnstile 的 `language: 'zh-tw'`（`app.js:1128`）階段 1 不動，階段 2 改成依目前語言。

### 2.4 日期、排序
- `logTimeFmt = Intl.DateTimeFormat('zh-TW')`（`app.js:234`）只用在診斷記錄 → 維持不變。
- `Intl.Collator('zh')`（`app.js:624`）是依**電台名稱**（使用者資料）排序，不是依介面語言 → 建議維持不變（換介面語言不該讓清單順序跳動）。上層計畫原寫「改成依目前語言」，本計畫改為不動，階段 1 結果一樣。

### 2.5 快取
- `sw.js` 的 `SHELL` 加 `i18n.js`，`CACHE` 與 `APP_VERSION` 同步 +1（第 9 節）。
- 外殼整組換新，但 Service Worker 更新的過渡期**仍可能出現「舊 index.html（沒有載入 i18n.js）＋新 app.js」**（例如舊 HTML 還在畫面上或來自舊快取，而 `app.js` 已是新版）。所以 `app.js` 開頭有備援（2.2）：`LRI18N` 不存在時 `t()` 回傳鍵名、`missing` 是空陣列，頁面照常運作、Service Worker 照常註冊，下次重新整理就換成新 HTML。驗證：`node tools/tests/i18n/fallback.test.mjs`（Chrome，用基準 `bbfb0cf` 的 `index.html` 配目前的 `web/`）。

---

## 3. 鍵的命名規則
- 格式：`區塊.用途[.細項]`，小駝峰英文；區塊對應畫面（不是檔案），同一句話在 HTML 與 JS 共用一個鍵。
- 區塊：`common`（取消、完成、復原…）、`player`、`status`、`sleep`、`tab`、`group`、`station`、`manage`、`add`、`url`、`settings`、`backup`、`import`、`aiImport`、`preview`、`feedback`、`about`、`install`、`faq`、`empty`、`tour`、`settingsTour`、`confirm`。
- 尾碼：`.label`（短標籤，例如略過原因列表）、`.msg`（完整提示）、`.title`、`.aria`（只給報讀的文字）、`.placeholder`、`.html`（含標記，見 2.2）。
- 判斷用的代碼與顯示鍵分開：代碼用英文小駝峰（`overLimit`），顯示用 `aiImport.skip.overLimit`。

實際例子（值＝目前的原文）：
| 鍵 | 繁中值 | 來源 |
|---|---|---|
| `player.play`／`player.stop` | 播放／停止 | `app.js:941` |
| `player.prev` | 上一台 | `index.html:122`（aria-label） |
| `status.tapToPlay` | 輕觸播放鍵開始收聽 | `app.js:255` |
| `status.connecting` | 連線中… | `app.js:328` 等 |
| `status.retryIn` | 連線中斷，{sec} 秒後重試… | `app.js:349` |
| `sleep.armedAria` | 定時停止（剩餘 {min} 分鐘） | `app.js:380`（原為字串相加） |
| `sleep.info` | 剩餘 {min} 分鐘・{time} 停止 | `app.js:385`（原為字串相加） |
| `group.uncat` | 未分類 | `app.js:206` |
| `tab.fav`／`tab.recent` | 最愛／最近 | `app.js:946` |
| `station.moved` | 已把「{name}」移到{group} | `app.js:692` |
| `station.removed` | 已移除「{name}」 | `app.js:1217` |
| `url.err.playlist.msg` | 這是播放清單檔（{ext}），不是串流本身。請打開清單檔，貼上裡面的串流網址。 | `app.js:1342`（原為字串相加） |
| `import.err.empty` | 內容是空的。 | `app.js:1408` |
| `import.count.stations` | {n} 台電台 | `app.js:1689` |
| `import.summary.added` | 將新增 {list}。 | `app.js:1694` |
| `aiImport.skip.overLimit` | 超過單次上限 {max} 筆 | `ai-import-parse.js:191` |
| `backup.export` | 匯出清單 | `index.html:169` |
| `faq.add.q`／`faq.add.a.html` | 怎麼加入電台？／按畫面上的「＋ 新增電台」…<code>https://</code>… | `index.html:96` |
| `tour.items.sleep.title`／`.sub` | 定時停止／到時間自動停止 | `tour.js:14` |
| `settingsTour.groups.body` | 決定首頁要顯示哪些分類，也能新增、編輯或刪除分類。關掉的分類，電台不會被刪除。 | `tour.js:307` |
| `common.listSep` | 、 | `app.js:1694` 等（列舉的分隔符） |

---

## 4. 「判斷依賴中文」的逐項改法
原則：判斷一律用內部代碼或旗標，**顯示時才呼叫 `t()`**；只進診斷記錄、從不顯示的中文（J5、J6、J10）保留原樣，因為 `log()` 本來就不翻譯，換語言也不會壞。保留的項目在檢查腳本裡列入「允許清單」並附原因。

**J1 未分類 id（保留）**
- 現在：`const UNCAT = '自訂';`、`groupName = g => g === UNCAT ? '未分類' : …`、`TAB_ICON` 的鍵 `'自訂'`。
- 改後：`UNCAT` 與 `TAB_ICON` 的鍵**不動**；只改顯示 `groupName = g => g === UNCAT ? t('group.uncat') : …`。加註解「`'自訂'` 是存進使用者資料的 id，不可翻譯」。

**J2 舊內建分類名稱（保留）**：`OLD_GROUPS`、`OLD_GROUP_ICON` 不動（比對 v129 以前的使用者資料；朋友都遷移完後整段移除，HANDOFF 第五節）。

**J3 「輕觸播放鍵開始收聽」提示（改）**
- 現在：
  ```js
  const HINT_TEXT = '輕觸播放鍵開始收聽', HINT_DAYS = 2;
  function setStatus(text, cls = '') { … if (text === HINT_TEXT && hintExpired()) text = ''; … }
  setStatus(stations.length ? HINT_TEXT : '');                     // :264
  setStatus('輕觸播放鍵開始收聽');                                    // :335、:412（直接寫字面值，靠剛好同字才有效）
  ```
- 改後：
  ```js
  const HINT_DAYS = 2;
  function setStatus(text, cls = '', hint = false) { … if (hint && hintExpired()) text = ''; … }
  const setHint = () => setStatus(t('status.tapToPlay'), '', true);
  if (stations.length) setHint(); else setStatus('');               // :264
  setHint();                                                        // :335、:412
  ```

**J4 播放鍵標籤比對（改）**
- 現在：`:941` `setAttribute('aria-label', playing ? '停止' : '播放')`；`:464` `btnLabel !== (wantPlay ? '停止' : '播放')`。
- 改後：`:941` `setAttribute('aria-label', t(playing ? 'player.stop' : 'player.play'))`；`:464` `btnLabel !== t(wantPlay ? 'player.stop' : 'player.play')`。兩邊同一個來源，換語言也一致。

**J5 `connectAndPlay(reason)` 原因（保留）**：`'手動播放'`、`'回前景'`、`'網路恢復'`、`'軟恢復逾時'`、`'切換引擎'` 只用於 `:323`、`:325` 的重複連線判斷和 `log()`，從不顯示。不改（改成英文代碼要動到診斷記錄格式，沒有好處）。

**J6 `pauseSrc`／`pauseBy`（保留）**：只進 `log('暫停（來源：…）')`，不改。

**J7 匯入摘要（改）**
- 現在：
  ```js
  function importSummary(plan) { …parts.push(`${plan.addedStations} 台電台`)…
    return parts.length ? '將新增 ' + parts.join('、') + '。' : '沒有需要新增的電台或分類（內容可能已經都在清單裡）；排序等設定仍會合併。'; }
  $('impSummary').textContent = importSummary(plan);                                  // :1797 預覽
  const d = importSummary(plan).replace(/^將新增 /, '新增 ').replace(/^沒有需要新增.*$/, '沒有新增項目').replace(/。$/, '');
  showUndo((d === '沒有新增項目' ? '匯入完成' : '匯入成功') + '\n' + d, undoImport); // :1832–1833 完成
  ```
- 改後（不再改寫已經組好的句子）：
  ```js
  function importSummary(plan, done) {
    const parts = [];
    if (plan.addedStations) parts.push(t('import.count.stations', { n: plan.addedStations }));
    …（其餘 4 項同樣）
    if (!parts.length) return { none: true, text: t(done ? 'import.summary.noneDone' : 'import.summary.none') };
    return { none: false, text: t(done ? 'import.summary.addedDone' : 'import.summary.added', { list: parts.join(t('common.listSep')) }) };
  }
  $('impSummary').textContent = importSummary(plan).text;
  const s = importSummary(plan, true);
  showUndo(t(s.none ? 'import.doneNone' : 'import.doneOk') + '\n' + s.text, undoImport);
  ```
  繁中值：`added`＝「將新增 {list}。」、`addedDone`＝「新增 {list}」、`none`＝原長句、`noneDone`＝「沒有新增項目」、`doneOk`＝「匯入成功」、`doneNone`＝「匯入完成」。輸出與現在逐字相同。

**J8 AI 匯入略過原因（改）**
- 現在：解析器 `skip(original, '找不到 https:// 網址')` 等，只存中文 `reason`；`app.js:1866–1867` 用中文分類：
  ```js
  const NOURL = '找不到 https:// 網址', isOver = x => /^超過單次上限/.test(x.reason), isDup = x => x.reason === LRAI.DUP_REASON;
  const isNote = x => x.reason === NOURL || x.reason === LRAI.SOURCE_REASON || x.reason === LRAI.NOTE_REASON;
  li.textContent = `${x.line}：${x.reason}`;                                         // :1963 顯示
  ```
- 改後：解析器的每筆略過**多一個 `code`**（必要時加 `params`），**`reason` 維持現在的中文不變**（解析器是純函式、Node 測試直接斷言 `reason` 的中文，例如 `parse-v163.test.mjs:71`、`parse-v165.test.mjs:19`，這些測試一行都不改）：
  ```js
  const skip = (line, reason, code, params) => out.skipped.push({ line: showLine(line), reason, code, params });
  skip(original, '找不到 https:// 網址', 'noUrl');
  skip(original, '超過單次上限 ' + max + ' 筆', 'overLimit', { max });
  skip(original, SRC_REASON, 'source'); skip(original, NOTE_REASON, 'note');
  skip(original, DUP_REASON, 'dupBatch'); skip(original, EXIST_REASON, 'dupExisting');
  skip(original, '網址太長', 'urlTooLong'); skip(original, '網址格式不正確', 'urlFormat');
  skip(original, '網址含帳號密碼', 'urlCredentials'); skip(original, '內網、本機或純 IP 位址不接受', 'urlPrivate');
  skip(original, bad.label || bad.msg || '網址不合規', 'url', { label: bad.label || bad.msg });   // 驗證函式的結果
  ```
  `app.js`：
  ```js
  const isOver = x => x.code === 'overLimit', isDup = x => x.code === 'dupBatch';
  const isNote = x => x.code === 'noUrl' || x.code === 'source' || x.code === 'note';
  const skipText = x => x.code === 'url' ? x.params.label : t('aiImport.skip.' + x.code, x.params);
  li.textContent = `${x.line}：${skipText(x)}`;
  ```
  `validateStreamUrl()`（`app.js:1334–1344`）的 `label`／`msg` 改由 `t('url.err.<代碼>.label／.msg')` 產生（值相同），所以 `code === 'url'` 時直接顯示 `label` 即可。`LRAI.DUP_REASON` 等常數照舊匯出（測試在用）。解析器在 Node 裡不需要字串表。

**J9 解析規則（保留）**：`CAT_RE`、`GENERIC_LINK`、`ANY_LBL` 等辨識中英文標籤的正規式不動；它們辨識的是 AI 回覆的內容，與介面語言無關。

**J10 「記錄」頁即時診斷（保留）**：`app.js:605–612` 的 `$('diag').textContent` 只在 `?advanced=1` 顯示，與 `log()` 同樣只給站長看，不翻。

---

## 5. 句子組裝
- **模板字串含變數（37 處）**：整句一個鍵，變數改佔位符。`已把「${st.name}」移到${groupLabel(g)}` → `t('station.moved', { name: st.name, group: groupLabel(g) })`。
- **字串相加（26 處）**：合併成一句再抽。`'這是播放清單檔（' + ext + '），不是串流本身…'` → `t('url.err.playlist.msg', { ext })`；`'剩餘 ' + n + ' 分鐘・' + hh + ':' + mm + ' 停止'` → `t('sleep.info', { min: n, time: hh + ':' + mm })`。
- **列舉**（`parts.join('、')`）：分隔符用 `t('common.listSep')`；階段 2 可改 `Intl.ListFormat`。
- **數量＋量詞**（`${n} 台電台`、`${n} 則說明`、`${n} 筆重複`）：每種一個鍵，量詞留在譯文裡；英文單複數到階段 2 用 `{ one, other }`。
- **條件片段**：`` `最多匯入 ${AI_MAX} 筆新電台…其餘${a.over ? ' ' + a.over + ' 筆' : ''}…` ``（`app.js:1941`）這類句中帶條件的，拆成兩個完整句子的鍵（有／沒有），不在譯文裡拼條件。
- **換行**：`showUndo('匯出完成\n' + …)` 的標題與內容拆兩個鍵，`\n` 留在程式裡，不放進字串表。
- **使用者資料**（電台名、分類名）一律當變數傳入，不進字串表。
- **空白與全形標點**：值必須與原文逐字相同（例如「將新增 」後面的半形空白、「・」、全形括號）；由第 8 節的「原文覆蓋檢查」與「畫面文字比對」把關。

---

## 6. 不翻譯的範圍（階段 1 不抽）
1. **診斷記錄**：`log()`、`logLimited()`、`migrationMsg`、遷移中拋出的 `Error` 訊息、`gapEnd()` 備註、「—— 上次記錄結束 ——」、「記錄」頁即時診斷文字（腳本已歸類為 log，共 60 處）。
2. **使用者資料**：電台名稱、分類名稱、說明。
3. **資料與內部碼**：`'自訂'`（J1）、`OLD_GROUPS`（J2）、`connectAndPlay` 原因與 `pauseSrc`（J5、J6）。
4. **`ai-import-parse.js` 的辨識規則**（J9）；**解析器的 `reason` 中文**保留（顯示改走 `code`）。
5. **`ai-import-data.js` 的語言自稱**（「繁體中文」「日本語」「廣東話」…是各語言自己的名稱）；同檔的「不限」是介面文字，已在 `app.js` 顯示時翻譯（資料檔不改，`data.test.mjs` 斷言該值）。
6. **`worker.js` 的「未處理」**（D1 後台狀態值）。
7. **也不在階段 1 處理**（站長已決定，第 10 節第 1 點）：`web/privacy/index.html`（已有英文段落）、`web/404.html`、`manifest.webmanifest`、`index.html` `<head>` 的 `<title>` 與 `<meta>` description／OG。這些頁面沒有 JS 或是給搜尋引擎／系統讀的，換語言要靠不同網址或預先產生的 HTML，屬於階段 3。

---

## 7. 分批（每批一個 PR，依序做，不平行）
每批：開分支 → 實作 → 跑測試 → 獨立子代理審查差異 → 站長同意後開 PR → CI 與 Browser tests 全綠 → 站長同意後合併。改到 `web/` 的批次版本號 +1。

| 批 | 範圍 | 檔案 | 預估改動 | 風險 | 測試 |
|---|---|---|---|---|---|
| **0 基礎** | `web/i18n.js`（`t`、`applyI18n` 空殼、缺鍵記錄、只有少數鍵）；`index.html` 加 script；`SHELL`；新增 `tools/i18n-check.mjs`、`tools/i18n-dom-diff.mjs` 與 Skill；共用斷詞器從 `i18n-inventory.mjs` 抽成 `tools/i18n-lib.mjs` | web 4 檔約 90 行；tools 約 450 行；`ci.yml` 3 行（站長已同意，第 10 節） | 載入順序錯誤會讓整頁壞掉 | 全部現有測試；`check.mjs`；`i18n-check` |
| **1 判斷改代碼** | J3、J4、J7、J8 | `app.js` 約 30 行、`ai-import-parse.js` 約 15 行、字串表約 20 鍵 | **最高**：漏改會讓功能悄悄失效 | AI 匯入完整（重點 parse、ui、pv-skip、toast-actions、verify4）；本機連跑 2 輪 |
| **2 HTML 靜態文字** | `index.html` 加 `data-i18n`／`-html`／`-attr`（不含 `<head>`） | `index.html` 約 170 行（只加屬性）、字串表約 190 鍵 | 中：屬性打錯；DOM 不會被改，畫面風險低 | `i18n-check`（HTML 值逐字相同）、`dom-diff`、`check-layout`、導覽 |
| **3 播放與首頁** | `app.js` 1–1180：狀態、定時、分頁、清單、主題、留言、設定 | `app.js` 約 30 行、約 45 鍵 | 中：播放狀態列文字、留言錯誤訊息 | 全部瀏覽器測試（含留言額度）、`dom-diff` |
| **4 電台管理與新增** | `app.js` 1181–1400：管理、分類、新增、網址驗證 | `app.js` 約 25 行、約 35 鍵 | 中 | AI 匯入完整、`dom-diff` |
| **5 匯入匯出**（已完成） | `app.js` 匯入匯出段：清單檔驗證、匯出／複製、匯入、錯誤與略過原因、匯入預覽與套用（原屬批 6）、復原提示 | 實際新增 41 鍵 | 中：錯誤訊息多、字串相加多 | AI 匯入完整、`import-text`、`manage-text`、`dom-diff` |
| **6 預覽試聽與 AI 匯入**（已完成） | `app.js` 預覽試聽段（約 1703 行起，含 `renderPreviewList`）與 AI 匯入段（約 1842 行起，含 `renderAiPreview`）、語言選單「不限」（在 `app.js` 翻譯）、J8 尚未抽出的顯示字串；`renderImportPreview` 與套用已在批 5 完成 | `app.js` 約 45 行、約 50 鍵（原估，含已提前的部分） | 中：條件句多 | AI 匯入完整（`ui`、`preview-play`、`pv-skip`、`verify4-ui`） |
| **7 導覽＋收尾**（已完成） | `tour.js` 41 處；`i18n-check --strict`（JS 不得再有未列入允許清單的介面中文）；更新 HANDOFF | `tour.js` 約 25 行、約 35 鍵；文件 | 中：導覽幾何依文字寬度，文字不變則幾何不變 | 導覽 `run-all.mjs`、`check-layout`、全部測試 |

預估合計約 420 鍵、`web/` 約 450 行改動（不含字串表本身）。批 1 刻意排在搬字串之前，讓「行為改動」與「純搬字串」分開審查。

批 0 審查後留給後續批次的待辦：
- **批 1**：J8 的「每個 `code` 都有對應鍵」檢查（第 8.2 節第 2 項後半）補進 `tools/i18n-check.mjs`，並加突變測試案例。
- **批 3～7**：`app.js`（約 `:247`、`:602`、`:953`～`:968`、`:1002`～`:1006`、`:1133`、`:1654`、`:1663`、`:1843`、`:1918`）與 `tour.js`（約 `:26`、`:47`、`:52`、`:103`、`:195`～`:211`、`:251`、`:266`、`:317`、`:346`）有區域變數也叫 `t`，會遮蔽 `t()`（執行時丟 TypeError）。每批搬字串前，先把該範圍內的區域變數 `t` 改名；`i18n-check` 會擋（`t(` 呼叫所在的作用域有區域宣告 `t` 就報錯）。
- **批 7**：`tour.js` 插入 `t()` 結果到模板 HTML 時要先跳脫（2.2 的 `esc()`）。

---

## 8. 驗收

### 8.1 現有測試一行都不改且全過
- 快速：`node --check web/*.js worker.js`、`node tools/check.mjs`、`node .claude/skills/radio-ai-import-test/run-all.mjs --node-only`。
- 瀏覽器（PR 時 GitHub 自動跑，本機也可跑）：AI 匯入完整（含 `check-layout`；目前 1254 項）、導覽 `node .claude/skills/visual-annotation/run-all.mjs`、留言額度 `node tools/tests/feedback/limit.test.mjs`（13 項）。
- `tools/tests-draft/` 三支尚未整合，不列入。

### 8.2 新增檢查（收進新 Skill `.claude/skills/i18n-check/`，SKILL.md 附指令；`ci.yml` 快速檢查加一步）
`node tools/i18n-check.mjs`（純 Node，數秒）：
1. 所有 `t('鍵')` 與 `I18N.t('鍵')`／`LRI18N.t('鍵')` 的鍵都在繁中字串表（`t(cond ? 'a.b' : 'a.c')` 兩個鍵都檢查、都算用到，巢狀三元也一樣）；`t()` 參數不是字面值時，必須是 `DYNAMIC` 前綴組出來的，且字串表至少有一個鍵符合整個「前綴…中段…後綴」樣式（否則報錯）。`DYNAMIC` 的每個前綴都必須非空、以 `.` 結尾；中段的 `${…}`／`+ 變數 +` 只代表一層（不含 `.`）。禁止 `t?.(…)` 與標記模板 `` t`…` ``。`t(` 呼叫所在的作用域有區域宣告的 `t`（`const`／`let`／`var`、解構、函式參數、箭頭函式參數、`catch` 參數）就報錯（執行時 `t` 不是翻譯函式；誤報優先於漏報）。
2. 字串表沒有用不到的鍵（`DYNAMIC` 前綴底下的鍵算用到；另核對 J8 的每個 `code` 都有對應鍵）；`web/i18n.js` 的物件常值不得有重複的鍵（後者會蓋掉前者）。
3. `index.html` 每個 `data-i18n`／`data-i18n-html`／`data-i18n-attr` 的鍵都存在，且**元素目前的文字（或 innerHTML、屬性值）與字串表的值逐字相同**（空白依 HTML 規則正規化）。`data-i18n`／`data-i18n-html` 元素必須有自己的結尾標籤，同一元素不能兩個都標。
4. 佔位符一致：呼叫端傳的變數名與值裡的 `{name}` 相符；值裡的 `{x}` 沒有傳就報錯（第二個參數是物件常值時才檢查；字面值的計算屬性 `{ ['sec']: 1 }` 算鍵，非字面值的計算屬性或 `...` 則不檢查）。
5. `.html` 鍵不得含 `{x}` 佔位符（`t()` 代入的值不會跳脫，放進 innerHTML 會注入）；`.html` 鍵只含允許的標籤（去掉合法標籤後不得再有 `<`，擋沒有結尾 `>` 的標籤）；站內連結必須 `/` 開頭且第二個字元不是 `/` 或 `\`（或 `#` 開頭），其他連結必須是基準版本已有的網址；非 `.html` 鍵不得含 `<`。
6. **原文覆蓋檢查**（`--baseline <git 參照>`，預設 `bbfb0cf`，即 v181）：用盤點腳本列出基準版本的每個介面字串，確認它仍以字面值存在於**同一檔案的介面字串**裡（`log()` 等不算），或出現在字串表的值裡（`${…}` 與 `{x}` 視為相同）：單純字面值要與某個值完全相等，只有拼接、模板、HTML 文字片段，以及「本身是拼接或模板 `${}` 一部分」的三元運算分支才允許是值的一部分（三元分支用斷詞器判斷：前一個 token 是 `?`，或是屬於三元運算的 `:`，不是物件字面值的 `:`；可跨行）。抓「抽字串時打錯字、少空白、全形半形換掉」。
7. `--strict`（批 7 起）：JS 裡不得再有「介面字串」類的中文字面值（log／資料／規則／內部碼與允許清單除外）。
8. 相容性：`web/*.js` 不得用 `Object.hasOwn`（Safari 15.4 才有），改用 `Object.prototype.hasOwnProperty.call`。

已知不檢查（規格外，突變測試標成預期通過）：兩個鍵對調、`<a target="_blank">` 沒有 `rel`、`vars` 用變數傳（非物件常值）。

`node tools/i18n-dom-diff.mjs`（需 Chrome＋`playwright-core`，沿用 `LR_CHROME`／`LR_PW_DIR`）：用 `git archive` 把基準版本的 `web/` 解到暫存目錄，兩邊各開本機靜態伺服器，用同一組合成資料依序打開首頁、空白狀態、設定（各分頁）、新增、管理、分類、匯入預覽、AI 搜尋、導覽與設定導覽、留言表單、版權說明、加入主畫面，**比對整頁 `innerText` 與所有 `aria-label`／`placeholder`／`title` 是否完全相同**，並在 323／375／390／430px 寬量測主要元素位置（`getBoundingClientRect`）。結束時關伺服器、刪暫存目錄。這支要不要放進 GitHub 的 Browser tests，等批 0 實測時間再決定（預估 1～2 分鐘）。

### 8.3 需 iPhone 實機確認（「需實機」，每次部署前用 Preview 網址）
- 冷啟動（完全關閉再開）不會先閃一下別的文字或鍵名；離線再開仍正常（`i18n.js` 有進預快取）。
- 主畫面 App 從 v181 更新到新版後，所有文字正常（Service Worker 換整組外殼）。
- 鎖定畫面／控制中心的「正在播放」：分類顯示（含「未分類」）正確。
- 播放鍵 VoiceOver 唸「播放／停止」正確，播放中切換時畫面會更新（J4）。
- 「輕觸播放鍵開始收聽」第一次使用時出現、滿 2 天後不出現（J3；可用新的私密瀏覽視窗確認出現）。
- AI 匯入貼回一段含「來源」行、重複網址、超過 30 筆的合成回覆：略過原因與數量顯示和 v181 相同（J8）。
- 匯入完成的提示「匯入成功／匯入完成」與內容正確（J7）。
- 導覽（首次與設定導覽 6 頁）文字與位置不變。

---

## 9. 版本號與檔案格式
- 每個改到 `web/` 的 PR：`web/app.js` 的 `APP_VERSION` 與 `web/sw.js` 的 `CACHE` 同步 +1（從 v182 起）。多個 PR 合併後才部署也沒關係，版本號跳號無妨；因為批次依序做，不會兩個 PR 同時改版本號而衝突。
- `web/` 一律 LF（`sw.js` 必須 LF；`tools/check.mjs` 與 CI 會檢查 CRLF）。新檔 `web/i18n.js`、`tools/i18n-*.mjs` 也用 LF。
- 字串表的值保留原文的全形標點與空白，不做「順便修文字」；要改文案另開一批，並遵守 HANDOFF 第七節的文案規則。

---

## 10. 站長決定（2026-12-02 已決定）
1. **階段 1 的範圍**：隱私頁、404、manifest、`<head>` 的 title／meta **不在階段 1 處理**（第 6 節第 7 點，留給階段 2／3；階段 1 約 420 鍵）。
2. **CI 加檢查**：**同意**。批 0 在 `ci.yml` 的快速檢查加一步 `node tools/i18n-check.mjs`（數秒，不需金鑰）。
3. **部署節奏**：**選 (b)**。批 1 合併後先部署一次（行為改動最多的一批），批 2～7 做完再部署一次；中間用 Preview 網址實測。部署仍要站長明說才做。

（其餘技術選擇，例如保留 J5／J6 的中文原因碼、`Intl.Collator` 不動、字串表內嵌，本計畫已直接決定並寫明理由；站長若有不同意見再調整。）
