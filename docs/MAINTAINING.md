# LeaRadio 維護說明（新對話先讀這份）

這個倉庫（`chingfonlee/learadio-open`）是開發與部署的主倉庫。公開前的私人倉庫只當備份，不再同步。

## 現況（2026-12-24）
- 正式站 https://learadio.licf.dev 是 v206，與本倉庫 `web/` 相同。
- 階段：微調與多語言本地化。小步修改，不主動加功能或重構。
- 語言：繁中、英文、捷克語。

## 下一步（沒有指定項；先問站長）
- 捷克語：iPhone 實機看 `?lang=cs` 與隱私頁 `#cs`；請母語者確認 `i18n-cs-review.md` 標出的詞、README 捷克語介紹。
- 捷克語 320 寬的播放狀態文字會被省略號截斷，站長決定維持現狀，版面檢查會列為唯一失敗。
- iOS 主畫面版與 Safari 的資料各自獨立，只能匯出再匯入。

## 必須遵守的規則
- commit、push、開 PR、合併、觸發 Preview、部署，每次先問站長。
- 走「分支＋PR＋站長說合併」；合併前確認每項 CI 都是 `SUCCESS`。
- 繁體中文簡潔回覆；動手前先說計畫。
- **這裡是公開的**：檔案、commit、PR、Actions 紀錄任何人都看得到。不放個人資料、金鑰、電台清單或私人倉庫的內容；對外網址只寫 https://learadio.licf.dev。
- 金鑰只由站長在 GitHub 的 Secrets 設定頁輸入，不貼到對話或檔案。
- 改 `web/`：`APP_VERSION`（`web/app.js`）與 `CACHE`（`web/sw.js`）都 +1。檔案用 LF。`app.js` 含 NUL 字元，grep 要加 `-a`。不用 `confirm()`／`alert()`。站長沒要求不改文字、圖示、配色。
- 測試寫成腳本並收進 `.claude/skills/`；用合成資料與 localhost，測完關閉伺服器與瀏覽器。回報分清楚已驗證與未驗證；程式驗不了的標「需實機」。
- 測試偶發失敗要找原因修測試，不加自動重試。

## 不可改寫的歷史
main 最前面三個 commit 是舊版 `web/` 的基準，測試會比對，不可 rebase 或 squash：

| commit | `web/` 版本 | 用途 |
|---|---|---|
| `7db7f16` | v181 | `i18n-check`、fallback 測試 |
| `8c26ffa` | v190 | `lang-switch` 測試 |
| `0aef558` | v205 | `i18n-dom-diff` |

## 改字串
- `web/i18n.js` 有繁中、英文、捷克語三張表；繁中靜態文字另在 `web/index.html`，兩處要一致。隱私頁是獨立的靜態頁。
- 改字後依序跑 `node tools/i18n-check.mjs --strict`、`node tools/i18n-verify-cs.mjs`、`node tools/tests/i18n/cs-text.test.mjs`、`node tools/check-layout-text.mjs --lang cs --widths 320,375,390 --fails`。
- 刻意改字時，更新 `tools/i18n-check.mjs` 的對照與 `i18n-en-review.md`／`i18n-cs-review.md`。細節見 `i18n-check` Skill。
- `@font-face` 的 Nunito 要拆成 400 與 700 兩條；寫成 `400 700` 會讓英文掉到 Arial。

## 常用指令
- 快速檢查：`node tools/check.mjs`
- 瀏覽器測試：先在暫存目錄 `npm install playwright-core`，再設 `LR_PW_DIR`（該目錄）與 `LR_CHROME`（Chrome 路徑）；各組指令在 `.claude/skills/*/SKILL.md`。
- 預覽：`gh workflow run preview.yml --ref <分支>`。與正式站共用留言資料庫，不要送測試留言。
- 部署：`gh workflow run deploy.yml --ref main -f confirm=deploy`，完成後會自動跑 `node tools/check-live.mjs`。
- 預覽與部署需要 Secrets `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`；設定步驟見 `CICD-PLAN.md`。

維護這份文件：只更新「現況」「下一步」與規則，保持簡短。
