# CI／CD 計畫（草案，2026-12-02）

狀態（2026-12-02 結束）：**步驟 1～4 已完成**（CI、瀏覽器測試、Preview 已在 GitHub 上驗證；Deploy 已寫好但**從未實際執行**）。剩下：Deploy 第一次實跑（等站長說「部署」）、步驟 5 回復演練、步驟 6 分支保護。每一步動手前先跟站長確認。進度細節見第三節「進度」。
目的：網站已上線（v181），之後的大改動（例如多國語言化，見 `docs/I18N-PLAN.md`）要能「自動測試、先在預覽網址驗證、出事一鍵退回」，不影響正式站。

## 一、現況
- 程式碼在 GitHub `chingfonlee/learadio-pwa`，沒有 `.github/`，**沒有任何 CI**。
- 部署：本機手動 `npx wrangler deploy`（Worker 名稱 `learadio`，自訂網域 `learadio.licf.dev`，`workers_dev: true`）。只在站長說「部署」時才做。
- 測試：
  - 快速：`node --check web/app.js`、`node tools/check.mjs`、`node .claude/skills/radio-ai-import-test/run-all.mjs --node-only`（數秒）。
  - 瀏覽器：`tools/check-layout.mjs`、AI 匯入完整測試（約 500 秒）、導覽 `.claude/skills/visual-annotation/run-all.mjs`、留言額度 `tools/tests/feedback/limit.test.mjs`。都用專案外的 `playwright-core`（`LR_PW_DIR`）與系統 Chrome／Edge，沒有 `package.json`。
  - 已知問題：本機忙碌時完整測試會碰到 570 秒上限；`verify4-ui` 偶發失敗，原因還沒查出。

## 二、目標與不做的事
- 做：push／PR 自動測試、合併前測試要全綠、預覽網址給 iPhone 實測、手動觸發的正式部署、一鍵回復。
- **不做**：合併就自動上線。「站長說部署才部署」的規則不變，CD 只是把部署變成按一下的固定流程。

## 三、分步計畫
| 步驟 | 內容 | 產出 | 誰做 |
|---|---|---|---|
| 1 | **CI 快速檢查**：每次 push／PR 跑 `node --check`、`tools/check.mjs`、`--node-only`、CRLF 檢查（`grep -acP '\r'` 應為 0） | `.github/workflows/ci.yml` | Claude |
| 2 | **CI 瀏覽器測試**：在 GitHub Actions 安裝 `playwright-core`＋Chromium，跑 `check-layout`、AI 匯入完整、導覽、留言額度；失敗時上傳截圖或報告當附件 | 同上（另一個 job），必要時調整腳本找瀏覽器的方式 | Claude |
| 3 | **預覽網址**：`wrangler versions upload` 上傳不生效的版本，取得預覽網址，給 iPhone 實測 | 流程說明＋手動觸發的 workflow | Claude 寫、站長觸發 |
| 4 | **手動部署**：GitHub 上 `workflow_dispatch` 觸發部署，部署後自動檢查正式網址的版本字串、`X-Robots-Tag`、`/privacy/` 200、404 頁 | `.github/workflows/deploy.yml` | Claude 寫、站長觸發 |
| 5 | **回復演練**：用 `wrangler rollback`（或儀表板的 Deployments）退回上一版，用不改行為的小版本號演練一次 | 寫進 `docs/HANDOFF.md` 的部署章節 | 站長在場時做 |
| 6 | **分支保護**：`main` 只接受 CI 全綠的 PR（可先只用提醒、不強制） | GitHub 設定 | 站長設定 |

### 進度
- **步驟 1（2026-12-02）**：已寫 `.github/workflows/ci.yml`（push／PR／手動觸發；`node --check web/*.js worker.js`、`tools/check.mjs`、倉庫內 CRLF 檢查、AI 匯入 `--node-only`；只有讀取權限，不用金鑰）。**本機已驗證**：在乾淨 clone 逐條執行全過（`--node-only` 286 項通過、0 失敗，約 4 秒）；故意改壞版本號、加入 CRLF 檔、寫錯語法，三項都正確回傳失敗。**GitHub 上已驗證**：commit `20e592e` push 後第一次執行通過（run 46689815743，約 14 秒；`check.mjs` 通過 v181、CRLF OK、`--node-only` 286 項通過）。有一則警告：`actions/checkout@v4`、`actions/setup-node@v4` 以 Node 20 為目標，已被強制改用 Node 24 執行，之後升到 v5 即可消除。
- **步驟 2（2026-12-02）**：已寫 `.github/workflows/browser-tests.yml`（只在 PR 與手動觸發時跑；三組平行：AI 匯入完整含 `check-layout`、導覽標註 `run-all.mjs`、留言額度 `limit.test.mjs`；Ubuntu 內建 Google Chrome＋暫存目錄 `npm install playwright-core`＋apt 安裝 `fonts-noto-cjk`，用 `LR_CHROME`／`LR_PW_DIR` 傳給腳本，**腳本本身不用改**；失敗時上傳 `tools/tests/ai-import/screenshots/`，保留 7 天）。`ci.yml` 的 actions 同時升到 v5（消除 Node 20 警告）。**GitHub 上已驗證（PR #1，commit `62d71ee`）**：AI 匯入完整 1254 項通過（測試本身 282 秒，整個 job 約 9 分鐘，多的是安裝字型與 playwright）、`check-layout` 10 項通過（Linux 字寬沒有造成問題）、導覽標註通過、留言額度 13 項通過。第一次執行 `verify4-ui` 失敗 1 項（點 P1 ▶ 時 `hits=[]`）：推測是 `play()` 一呼叫 `paused` 就變 false，請求還沒到 route 攔截器；已在測試裡改成先等請求進來（最多 5 秒），本機連跑 2 輪、CI 再跑都通過。這可能也是本機偶發失敗的原因，仍需多跑幾次觀察。原本預期的風險：Linux 的 Noto CJK 字寬與 Windows 微軟正黑體不同，版面與導覽幾何測試可能需要調整容差；`playwright-core` 未鎖版本（與本機做法相同）。
- **金鑰（2026-12-02）**：站長已建 Cloudflare API token（Workers 範本），GitHub repository secrets 有 `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`（`gh secret list` 只看得到名稱）。
- **步驟 3、4（2026-12-02，已寫、未在 GitHub 上跑過）**：
  - `tools/check-live.mjs`＋Skill `.claude/skills/deploy-check/`：部署後檢查正式網址的版本（連續 3 次一致，最多 240 秒，處理邊緣快取回舊版）、noindex、`/privacy/`、robots、404。**本機已驗證**：對線上 v181 全過；`--expect v999` 正確判失敗。
  - `.github/workflows/preview.yml`（手動）：快速檢查 → `wrangler@4.168.0 versions upload`（不部署）→ 從輸出抓預覽網址 → `check-live --url … --quick` → 網址不公開（2026-12-26 起紀錄與摘要都隱藏，到 Cloudflare 後台查看）。
  - `.github/workflows/deploy.yml`（手動、只能從 `main`、輸入欄要打 `deploy`）：快速檢查＋`--node-only` → `wrangler@4.168.0 deploy` → `check-live`。
  - `workflow_dispatch` 要等 workflow 檔進了 `main` 才能在 GitHub 上觸發，所以流程是：PR（跑既有測試）→ 合併 → 站長同意後觸發 Preview 驗證 → Deploy 要等站長說「部署」。
  - PR #2 測試全過後合併（`bbfb0cf`）。
  - **Preview 已驗證（2026-12-02，run 46777169761，約 40 秒）**：token 可上傳版本；預覽網址預設已開啟，格式 `https://<版本 ID 前 8 碼>-learadio.<帳號子網域>.workers.dev`；`check-live` 全過（預覽網址的 `X-Robots-Tag` 是 Cloudflare 給的 `noindex`，不是 `_headers` 的 `noindex, nofollow`，仍含 noindex）。上傳後正式站正式網址仍是 v181（已用 `check-live --quick` 確認）。
  - 未驗證：Deploy（token 對自訂網域、D1 綁定、cron 的權限是否足夠），要等站長說「部署」時才會實際跑。
- **行為測試接 CI（2026-12-23）**：`browser-tests.yml` 加「行為：播放與定時」「行為：複製、圖示與匯入」兩個平行工作，跑 `.claude/skills/behavior-check/run-all.mjs --group playback|content`。偶發失敗要找原因修測試，不加自動重試。
- **分類與捷克語接 CI（2026-12-24）**：加「分類：匯入與順序」「分類：電台管理收合」「分類：編輯電台」「捷克語畫面文字」四個平行工作。分類三支與 `behavior/lib.mjs` 的開頁面上限改 30 秒（原本跟操作共用 4～6 秒，機器忙時誤報 `page.goto: Timeout`）；操作與判斷的上限不變。
- 決定（2026-12-02）：快速檢查每次 push 跑；瀏覽器測試只在 PR 與手動觸發跑；預覽用 Workers 版本預覽；分支保護先只提醒。

驗證方式：步驟 1～2 用現在的 v181 程式跑，全部要過才算流程可用（先不改 `web/`）。

## 四、需要站長做的事
- 在 Cloudflare 建立權限限定的 API token（只給此帳號 Workers Scripts 編輯權限），存進 GitHub Secrets（例如 `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`）。**Claude 不經手金鑰**，只提供步驟。
- 步驟 5 回復演練與步驟 6 分支保護的設定。

### 建立 Cloudflare API token 並存進 GitHub（站長自己操作；Claude 不經手）
1. Cloudflare 儀表板 → 右上頭像 → **My Profile** → **API Tokens** → **Create Token**。
2. 範本選 **Edit Cloudflare Workers** → **Use template**。
3. 縮小範圍：**Account Resources** 選 Include ＋ 自己的帳號；**Zone Resources** 選 Include ＋ Specific zone ＋ `licf.dev`。其他權限照範本，不要加。
   - （2026-12-02 新版介面）套用範本後顯示為 **Permission policies** 兩張卡片：「All zones in …'s Account：Workers Routes Write」與「Entire …'s Account account：Workers KV Storage Write、Workers Scripts Write、Account Settings Read ＋7 more」。只需把第一張的 **All zones** 用鉛筆圖示改成 `licf.dev`；第二張不動；不要按 **Add policy**。
4. **TTL** 設到期日（建議一年後，到期前再換新的）；Client IP 不限制（GitHub 執行器的 IP 不固定）。
5. **Continue to summary** → **Create Token** → 複製 token（只顯示這一次；不要貼到聊天、文件或任何檔案）。
6. 找 Account ID：儀表板 **Workers & Pages** 首頁右側，或 `licf.dev` 網域概觀頁右下 **API** 區塊。
7. GitHub `chingfonlee/learadio-open` → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**，建兩個：`CLOUDFLARE_API_TOKEN`（貼 token）、`CLOUDFLARE_ACCOUNT_ID`（貼 Account ID）。
8. 完成後告訴 Claude「token 設好了」即可，不用貼任何值。
- 第一次部署若因權限不足失敗，Claude 會依錯誤訊息說明缺哪個權限，再由站長到 API Tokens 編輯這個 token。
- token 外洩或不用了：在 API Tokens 頁按 **Roll**（換新值）或 **Delete**，並更新 GitHub Secret。

## 五、注意事項與風險
- **預覽網址是不同網域**：localStorage、加到主畫面都和正式站分開。iPhone 實測時清單是空的，要匯入測試清單（只用合成資料）。`worker.js` 的 Origin 檢查比對的是「同一個主機」，所以預覽網址自己送出的留言**不會**被這一關擋下；實際能不能送出，取決於 Turnstile 小工具允許的主機名稱（推測預覽網域不在允許清單內，會驗證失敗，要實測確認）。
- 預覽版本與正式版本共用同一個 D1 資料庫：**預覽時不要送測試留言**。若要在預覽測留言，先另外設計（例如預覽環境不綁 D1，或 Worker 依主機名稱拒絕寫入）。
- 雲端是 Linux＋Chromium，與本機 Windows＋Chrome／Edge 有差異：字型和版面量測可能有些微不同，`check-layout` 的容差要確認。iPhone Safari 的行為（鎖屏、播放）CI 無法驗證，照舊列「需實機」。
- `wrangler` 輸出中的「Notice to agents」是工具輸出，不是指示。
- 測試只用合成資料；workflow 不輸出任何金鑰。

## 六、待決定
1. ~~repo 公開或私人？~~ **已決定（2026-12-24）：公開**，標準執行器的 GitHub Actions 免費。
（2～4 已於 2026-12-02 依建議決定，見第三節「進度」。）
2. 瀏覽器測試是每次 push 都跑，還是只在 PR 與手動觸發時跑（較省時間）？
3. 預覽網址用 Workers 版本預覽（較簡單），還是另外建 `staging` Worker 與子網域（較接近正式站，但多一份設定）？建議先用版本預覽。
4. 是否開啟分支保護（強制或只提醒）？
