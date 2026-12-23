---
name: behavior-check
description: 驗證 LeaRadio v199 的 7 項行為：系統暫停時的主播放鍵、內建瀏覽器「複製網址」失敗處理、分類圖示的唸讀名稱、AI 匯入地區／類型選單翻譯、取代模式的匯入摘要用詞、無編號的留言完成句、定時停止與匯入預覽試聽；另附需實機的人工清單。改了 web/app.js 的播放／暫停／定時／試聽、複製網址、renderCgIcons／renderAiCatUi、aiFillSelects、importSummary、留言送出，或 web/i18n.js 的相關字串之後使用。
---

# 行為檢查

## 執行
```
export LR_PW_DIR=<含 node_modules/playwright-core 的資料夾>
node .claude/skills/behavior-check/run-all.mjs                    # 7 支全跑
node .claude/skills/behavior-check/run-all.mjs --group playback   # 播放與定時；content＝複製、圖示與匯入
```
- CI：`browser-tests.yml` 開 PR 時兩組平行跑。本機要快，可開兩個終端各跑一組；`--jobs N` 是同組內平行，播放與定時對時間敏感，預設 1。
- 新增 `*.test.mjs` 要加進 `run-all.mjs` 的 `GROUPS`，沒加會以結束碼 2 失敗。
- 需本機 Chrome／Edge（`LR_CHROME` 可指定）與系統的 `git`、`tar`（只有比對舊版時用到）。沒有 playwright-core 時：在專案外的暫存目錄 `npm install playwright-core`。
- 合成資料、localhost、headless；`https://stream.test` 由 route 回短 WAV，其他外部網路攔截；`/api/feedback` 只回假資料，不送正式站。跑完自動關閉伺服器與瀏覽器、刪暫存目錄。
- 結束碼：0 通過；1 有失敗；2 環境不足。
- 對照舊版（證明檢查有效）：`LR_WEB_REF=<git 參照>` 或 `LR_WEB_ROOT=<web 目錄>`。以 v198（`a999c48`）跑，除 `sw-redirect` 外六支都應有失敗；`sw-redirect` 只認 `LR_WEB_ROOT`，要指向 v204 以前的 `web/`。

## 涵蓋
| 腳本 | 內容 |
|---|---|
| `play-button` | 系統暫停顯示播放、點下重新連線、不自動重連；系統自行恢復、手動停止、重試中、回前景、網路恢復、換台換源切引擎不誤判；剛連線 1 秒內被系統暫停後點擊 |
| `copy-url` | 成功、`writeText` 被拒、沒有 `navigator.clipboard`：訊息、可選取網址、3 秒還原（按鈕文字還原，網址保留）、重開重置、連點；323px 長網址不水平溢出；中英 |
| `icons-ai-menu` | 新增／編輯分類、匯入預覽新分類的 `aria-label` 是翻譯名稱且不重複；地區／類型顯示文字翻譯、`value` 與順序維持英文、提示詞帶英文值、Any 不帶條件；中英捷（cs 只驗名稱非鍵名、不含中文、不重複，不逐字比對） |
| `import-feedback` | 清單檔與 AI 匯入：取代模式「將匯入／已匯入」、合併仍是「新增」；留言回 `id:0`／無 id 顯示整句、有 id 顯示編號、再開表單重置；中英 |
| `sleep-preview` | 按試聽停主播放器但保留定時；到點主播放器與試聽都停；沒有主播放也停；一般手動停止與鎖屏暫停仍取消定時（假時鐘快轉） |

中文圖示名稱是否貼切圖案，腳本只抽查吉他、電視；改圖示或名稱時要另外看圖核對。

## 需實機
腳本以 Chromium 模擬（系統暫停以 `audio.pause()` 代替），清單見 `MANUAL-iphone.md`。

## 補充（v205）
- `sw-redirect`：伺服器把 `/index.html` 307 轉到 `/` 時，SW 不可回傳帶轉址標記的回應（Safari 主畫面 App 錯誤「Response served by service worker has redirections」）。用 `LR_WEB_ROOT` 指向舊版可重現失敗。
- `standalone-hint`：主畫面版空清單才顯示「與 Safari 資料不互通」提示（`empty.standalone`，三語）。
- 需實機：iPhone 主畫面 App 重新開啟不再出現錯誤；已加入主畫面的舊圖示若仍打不開，刪掉重新加入。
