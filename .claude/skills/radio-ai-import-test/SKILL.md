---
name: radio-ai-import-test
description: 執行 LeaRadio「AI 匯入」功能的全部自動化測試（解析器、提示詞資料、介面、預覽試聽、版面、部署前檢查），一個指令跑完並彙整成表；另附 iPhone 實機人工清單。改了 web/ai-import-*.js、AI 匯入或匯入預覽相關的 app.js／index.html／styles.css／sw.js 之後，或部署前使用。
---

# AI 匯入測試 Skill

## 何時使用
- 改動 `web/ai-import-data.js`、`web/ai-import-parse.js`，或 `web/app.js`／`index.html`／`styles.css`／`sw.js` 裡 AI 匯入、匯入預覽、▶ 試聽的部分之後。
- 部署前（同時跑 `tools/check.mjs` 與 `tools/check-layout.mjs`）。
- **需實機的項目**腳本驗不了，看 `MANUAL-iphone.md`。

## 一鍵執行
```
node .claude/skills/radio-ai-import-test/run-all.mjs                # 完整（17 步依序，約 9 分鐘，需 Chrome 與 npm 網路）
node .claude/skills/radio-ai-import-test/run-all.mjs --node-only    # 只跑純 Node（8 步，數秒，不需 Chrome／playwright）
node .claude/skills/radio-ai-import-test/run-all.mjs --only ui      # 名稱含「ui」的步驟（片段比對，例：parse 會同時跑 parse、parse-v163、parse-v165）
node .claude/skills/radio-ai-import-test/run-all.mjs --repeat 3     # 重複 N 輪（1～20），用來抓不穩定的測試
node .claude/skills/radio-ai-import-test/run-all.mjs --jobs 3       # 瀏覽器步驟並行 3 個（約 5～8 分鐘；機器忙時較容易逾時，見已知限制）
node .claude/skills/radio-ai-import-test/run-all.mjs --list         # 列出步驟
node .claude/skills/radio-ai-import-test/run-all.mjs --demo-fail    # 證明失敗會回報：在暫存副本弄壞 sw.js 版本，預期副本退出碼為 1（產品檔不動）
```
- 退出碼：0 全過；1 有失敗；2 環境缺少或用法錯誤（找不到 Chrome、npm 安裝失敗、參數錯誤）。
- 中斷（Ctrl+C）、失敗、正常結束都會關閉自己啟動的伺服器與瀏覽器，並刪除暫存目錄。
- 全部使用本機靜態伺服器與合成資料，外部網址由測試內的 route 攔截；**不連產品站**。唯一的網路用途是第一次 `npm install playwright-core`（裝在系統暫存目錄，結束即刪）。
- 單次總硬上限 9.5 分鐘（到了不再啟動新步驟並標為失敗未執行，執行中的步驟只給剩餘時間），單步上限 4 分鐘；不使用背景迴圈。完整依序跑約 9 分鐘，距上限不遠，`--repeat` 配完整模式會被上限截斷（用 `--node-only --repeat N` 或 `--only`）。

## 環境變數
| 變數 | 作用 |
|---|---|
| `LR_PW_DIR` | 已有的 playwright-core 資料夾（內含 `node_modules/playwright-core`）。設了就沿用且**不刪除**；沒設則自動安裝到暫存並在結束時刪除。 |
| `LR_CHROME` | Chrome／Edge 執行檔路徑；沒設則找常見路徑，找不到就報錯（退出碼 2）。 |
| `LR_REPO_ROOT` | 測試其他目錄的副本（`--demo-fail` 內部使用）。 |

## 各步驟做什麼（`tools/tests/ai-import/`）
純 Node（`--node-only` 也會跑）
| 名稱 | 內容 |
|---|---|
| parse／parse-v163／parse-v165 | 解析器 `parseAiList`：標準格式、Markdown、編號、說明行、內網與帳密網址、上限、現有電台額度、同批重複（`node --test`） |
| data | 語言／地區／類型清單（已排序、無重複）與 `buildPrompt`（`node --test`） |
| check-script | `tools/check.mjs` 對「本站 script 未列入 `sw.js` SHELL」會失敗（用暫存副本） |
| verify4-rules | 說明行規則試探：誤傷正常電台＝失敗；判斷性案例只記「資訊」 |
| check | `tools/check.mjs`：版本一致、CSP 雜湊、LF、SHELL、noindex 等 |
| probe-v163 | 獨立驗證第三輪；node-only 時只跑 Node 部分（病態輸入計時、說明行變體、check 失敗），完整模式加瀏覽器部分 |

瀏覽器（Chrome＋playwright-core）
| 名稱 | 內容 |
|---|---|
| ui | AI 視窗、三個選單、複製、貼回、預覽、30 筆上限 |
| probe／probe-flow／probe-source | 第一輪獨立探測；流程與回歸（錯誤匯入殘留、備份匯出入、新增電台、設定視窗 323／360／1280）；來源說明行與電台名稱變體 |
| fix-v163／fix-v165 | 修正回歸：取代模式不誤刪、超長輸入不卡；現有電台不占額度、同批重複、Gemini 風格連結 |
| preview-play | ▶ 試聽：一次一個、釋放連線、10 秒逾時（假時鐘）、HLS、JSON 匯入共用預覽 |
| verify4-ui | 第四輪：取代／合併、30 上限、長行阻塞、預覽與主播放器互斥、版面、隱私（零外連） |
| check-layout | `tools/check-layout.mjs`：分類按鈕版面不變量（7 組情境） |

## 如何解讀結果
- 表格欄位：通過、失敗、資訊／已知限制、耗時。**任何「失敗」＞0 或退出碼非零就是未通過**；失敗步驟的失敗行會列在表後。
- 「資訊」＝判斷性或已知限制，**不計入失敗**：例如 probe-v163 的 10 萬行阻塞時間、說明行變體的漏判／誤傷清單、verify4-rules 的判斷性案例；`node --test` 的 skipped 也記在此欄。資訊數字大幅變動時值得看一眼。
- 修了規則後要用**新案例**重驗，不能只重跑舊案例（說明行規則是黑名單式）。
- 失敗時先單跑該步驟看完整輸出：`node tools/tests/ai-import/<檔名>`（瀏覽器類需 `LR_PW_DIR`）。截圖在 `tools/tests/ai-import/screenshots/`（已被 `.gitignore` 忽略，不入庫）。

## 已知限制
- **有一次不穩定**：完整模式 `--jobs 3` 時，`probe-v163`（瀏覽器部分）曾出現一次 Playwright `TimeoutError`（約 117 秒、退出碼 1），之後單獨重跑與完整依序重跑都通過，原因未查明（疑似機器忙碌時的逾時）。遇到單一瀏覽器步驟失敗，先單獨重跑再判斷是否真的壞掉。
- **腳本已驗證**的是：給定文字時的解析、提示詞、介面行為、預覽邏輯（用合成 WAV 與假時鐘）、版面量測（Chrome 桌面）、部署前檢查。
- **腳本無法驗證（需實機）**：iOS 原生選單手感、剪貼簿與自動播放手勢規則、鎖屏／背景行為、PWA 主畫面模式、Service Worker 實際升級、各家 AI 真實回覆的格式遵守度、真實串流延遲。見 `MANUAL-iphone.md`。
- 說明行用黑名單式規則：新句型可能漏判，這是設計取捨（見 `docs/AI-PROMPT-IMPORT-DESIGN.md` 第八節）。
- 約 10 萬行貼入的瀏覽器卡頓是已知限制，只記錄不算失敗。
- Windows 優先測試；macOS／Linux 的行程清理走 `pkill`，未實測。
- 驗證「修前失敗」：`fix-v165` 可用 `LR_WEB_ROOT=<舊版 web 副本>`，`fix-v163` 可用 `LR_PARSE_FILE=<舊版 ai-import-parse.js>` 單獨執行。

## 測試檔整理（保留，不刪）
全部 15 個測試檔都被 `run-all.mjs` 執行，沒有刪除。重疊與一次性性質如下，若要精簡，需先逐項證明涵蓋：
- `probe`、`probe-flow`：早期獨立驗證探測；其中的取代／預覽項目與 `verify4-ui`、`fix-v163` 部分重疊，但也含流程與回歸（備份、新增電台、設定視窗版面）獨有項目。
- `probe-v163`：與 `check-script` 的「SHELL 漏列」項部分重複（未逐項比對），其餘（病態輸入計時、60 種變體）獨有。
- `probe-source`：與 `parse-v163` 共用 `source-cases.mjs`，但多了「UI 預覽與解析器一致」的驗證。
- `verify4-rules`、`verify4-ui`：第四輪驗證者新寫的案例，與實作者的測試刻意不重用。
- `source-cases.mjs` 是資料檔（非測試），被 `parse-v163`、`probe-source` 匯入。
- `tools/tests-draft/`（`soft-resume`、`diag-log`、`v156`）是鎖屏／診斷的舊草稿，**不在本 Skill**，待另行整合。
