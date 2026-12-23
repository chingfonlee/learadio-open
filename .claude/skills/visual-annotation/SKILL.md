---
name: visual-annotation
description: 設計與驗收 LeaRadio 的畫面標註／導覽（手繪箭頭、筆圈、大括號、聚光燈、註解卡）。要新增或修改導覽、標註、教學提示、coach marks 的視覺與動畫時使用；一個指令跑完幾何、動畫、功能回歸與錄影驗證，並附「視覺品質驗收標準與護欄」與 iPhone 實機清單。
---

# visual-annotation：標註／導覽的視覺品質驗收

**核心原則：「程式可以執行」不等於「設計完成」。** 必須同時驗證視覺構圖、動畫質感、互動體驗與技術穩定性；每一項都要「實際看渲染結果」，不得只截圖不看，也不得拿靜態截圖當動畫流暢度的唯一證據。**使用者選定方案之前，不得修改 `web/`（正式網站）。**

## 一個指令

```powershell
node .claude/skills/visual-annotation/run-all.mjs            # geometry + motion + regression + showcase
node .claude/skills/visual-annotation/run-all.mjs --video    # 另外錄影並驗證（輸出在暫存目錄）
node .claude/skills/visual-annotation/run-all.mjs --only motion
node .claude/skills/visual-annotation/run-all.mjs --lang zh  # 只跑繁中（舊行為）；預設 both 會再用英文（LR_LANG=en）跑 geometry／motion／stages／stages-motion
```

- 英文一輪略過 regression、showcase（斷言繁中文字、showcase 會寫證據 PNG）。跑完用 `git checkout -- prototypes/visual-annotation/evidence/showcase/` 還原 showcase 改到的 3 張 PNG。

- 沒有 `LR_PW_DIR` 時會把 `playwright-core` 暫裝到系統暫存目錄、結束刪除（需要連 npm）；已有的話設 `LR_PW_DIR=<含 node_modules/playwright-core 的資料夾>`，不會被刪。
- 找不到 Chrome 時用 `LR_CHROME=<執行檔>`。只連 `127.0.0.1`、用合成資料、測完關閉瀏覽器與伺服器並清暫存。
- 結束碼 0＝腳本可驗證的部分全過；**不代表實機通過**，實機項目見 `MANUAL-iphone.md`（需實機）。

## 測試腳本（`tools/tests/visual-annotation/`）

| 腳本 | 驗證什麼 |
|---|---|
| `geometry.test.mjs` | 3 方案 × 6 尺寸（375×667／390×844／430×932／844×390／768×1024／1440×900）× 淺深色 × 四套配色 × 有無電台 × 旋轉：不超出畫面、標註互不重疊、不遮擋四顆按鈕與播放列、箭頭不交叉不穿過便條、疊層不攔截觸控、字級 ≥ 13px、文字對比 ≥ 4.5:1 |
| `motion.test.mjs` | 讀實際 Web Animations：無 linear、無無限重複、單一動畫 120～1000ms、整段 1.5～3.6 秒、出場順序、同時動畫數 ≤ 12、畫線起筆慢收筆緩、各階段畫面不同且元素逐步增加、結束後像素完全靜止、降低動態只剩淡入 |
| `stages.test.mjs` | 第二段（AI 搜尋三步驟、手動新增）與設定內提示：6 尺寸 × 新使用者（箭頭模式）／重新導覽（純文字模式）、深色與配色；不超出、不重疊、不蓋住四顆按鈕／播放列／空白狀態四顆按鈕、箭尖落在目標按鈕 40px 內、手繪數字圈、文字對比、觸控目標 ≥ 44px；設定導覽另跑寬 320／360／375／390／414／430 × 高 568／667／844／932：每頁說明卡不蓋住被圈目標；語言頁（最上排語言圖示 `#btnLang`，卡片只能在下方）卡片在下方、不蓋住圖示、「AI 搜尋」中心點是它本身，蓋到哪些格子印成資訊（不算失敗） |
| `stages-motion.test.mjs` | 第二段與設定提示的動畫：無 linear、無重複、順序（底線→步驟 1→3→箭頭→橢圓框）、結束後像素靜止、降低動態只剩淡入 |
| `regression.test.mjs` | 方案 A 完整流程：新使用者 3 頁（看完才寫旗標）、老使用者 1 頁＋第一次進設定才出現 AI 搜尋提示、提示沒按「知道了」下次還會出現、Esc／點別處跳過、`?force=1` 不寫旗標、「？」內「重新導覽」（含降低動態）、版面位置與 layout-shift 為 0（含設定視窗內提示）、localStorage 與定時／佈景／排列不變、播放不中斷、觸控穿透（含被圈起來的按鈕）、旋轉停在原頁、a11y、無 JS 錯誤 |
| `showcase.test.mjs` | 比較展示頁（`/__showcase/`）三個 iframe、尺寸／外觀／配色／重播 |
| `capture.mjs` | 擷取各階段畫面（用暫停動畫＋`currentTime` 得到確定性的開始／中間／後段／結束），`--out`、`--sizes`、`--variants`、`--theme`、`--reduce`、`--end-only` |
| `capture-video.mjs` + `verify-video.mjs` | 逐格確定性擷取後以瀏覽器內建 MediaRecorder 錄成 30fps WebM（**不需下載 ffmpeg**），並用真實播放驗證長度、逐步變化、結尾靜止 |

## 已定案的導覽流程（站長 2026-12-01 選定方案 A）

- **頁面**：第 1 頁＝右上四顆按鈕（手繪便條＋箭頭＋筆圈）；第 2 頁＝**AI 搜尋**三步驟（1 輸入主題、2 複製提示詞貼到其他對話 AI 進行搜尋、3 複製貼上結果完成匯入）＋「類別可以自己新增」；第 3 頁＝**手動新增**（輸入電台名稱和網址）。使用者看得到的「AI 匯入」一律改名「AI 搜尋」。
- **誰看什麼**：清單是空的新使用者看 3 頁（有空白狀態按鈕就用箭頭＋橢圓框指過去；放不下則純文字卡）；**已有電台的老使用者只看第 1 頁**，AI 搜尋教學等到**第一次進設定**才在設定視窗內出現，按「知道了」後不再顯示；「重新導覽」放在設定內「？」對話框，永遠是完整 3 頁。
- **旗標**：`lr.tourDone`（導覽看過；跳過也算）、`lr.aiTipDone`（AI 搜尋教學看過；只有最後一頁按「知道了」或設定提示按「知道了」才算，Esc／點別處不算，之後進設定會補提示）。`?force=1` 不寫任何旗標。
- **已整合進 web/（v178）**：正式程式是 `web/tour.js`（樣式在 `web/styles.css` 結尾），重新導覽按鈕在「？」說明視窗（`dlgIntro`）；測試直接打 `web/`，診斷網址 `?tour=force`｜`force,2`｜`force,3`｜`replay`｜`hint`（不寫旗標）。`prototypes/visual-annotation/proto/` 只是歷史紀錄。commit／push／部署仍要等站長說「部署」。

## 開發流程（照順序，不可跳）

1. 查核並閱讀開源 Agent Skills 與視覺參考；2. 建立「設計原則 ↔ 參考來源」對照紀錄；3. 做三種**視覺語言實質不同**、可操作的原型；4. 用 Playwright 實際執行；5. 擷取動畫開始、中間、結束畫面；6. 錄製完整動畫供使用者比較；7. **實際看**渲染結果，找出構圖與動畫問題；8. 至少兩輪有內容的修正並保留前後證據；9. 跑功能回歸；10. 交付原型與驗收報告，**等使用者確認**。

## 視覺驗收標準（人眼檢查，腳本只能補強）

- **構圖**：四顆按鈕的標註語言一致但不只是重複同一個框與箭頭；箭頭有自然弧度與手繪質感；文字有留白、對齊、層次；標註不重疊、不超出畫面、不遮擋四顆按鈕與播放列；融入現有網站（只用 `--accent --surface --fg --dim --line --sh-s --on-accent` 等既有變數，不引入額外字型或函式庫）。
- **動畫**：不機械等速；線條有自然繪製過程（`stroke-dashoffset` 畫線，緩動 `cubic-bezier(.55,.05,.4,1)`，進場用 ease-out `(.23,1,.32,1)`）；箭頭、文字、高亮有合理順序；結束後穩定；只動 `transform`／`opacity`／`stroke-dashoffset`；不堆疊效果。
- **降低動態**（`prefers-reduced-motion: reduce`）：移除位移與畫線，只留淡入，延遲縮短；仍可跳過、仍可重新導覽（WCAG 2.3.3）。
- **功能**：不中斷播放、不改定時／佈景／排列、不造成版面偏移、不阻礙觸控、完成或跳過後不反覆出現；設定裡有「重新導覽」。

## 評分（Agent 自評僅供參考，不取代使用者的視覺判斷）

構圖與設計質感 30%｜動畫自然度與節奏 25%｜標註清晰度與直覺性 20%｜與網站風格一致 15%｜行動裝置適應性 10%。

## 強制護欄（任一未滿足，不得宣稱設計完成）

未實際執行瀏覽器渲染／未提供三種可操作原型／未提供視覺驗證證據／未完成功能回歸／存在標註重疊或超出畫面／未揭露尚未驗證的項目／**未取得使用者對最終方案的確認**。回報時必須如實區分「腳本已驗證」與「未驗證／需實機」。

## 已知限制（先說清楚，不要藏）

- 桌面 Chromium 不是 iPhone Safari：iOS 渲染、安全區、standalone 顯示模式（CDP 無法模擬 `display-mode`）、真實幀率都未驗證，一律列「需實機」。
- 錄影是逐格確定性擷取後重新編碼，**不代表實機流暢度**（播放驗證時約有 20 次 68ms 的丟格，屬無頭瀏覽器軟體編碼）。
- 標註在暗幕下會蓋住首次畫面（空白狀態）的標題文字與部分按鈕；觸控會穿透、點任何地方即關閉，但視覺上有遮蓋——是否接受需使用者決定。
- 抽樣檢查 3 個方案 × 4 個明暗／配色組合，不是每種組合都人眼看過。

## 檔案

- 原型：`prototypes/visual-annotation/`（`proto/` 腳本與樣式、`server.mjs` 預覽伺服器、`showcase/` 比較頁、`evidence/` 截圖與錄影、`evidence/before-after.html` 修正前後比較、`docs/RESEARCH.md` 研究紀錄、`docs/ACCEPTANCE-REPORT.md` 驗收報告）。
- 預覽：`node prototypes/visual-annotation/server.mjs` → `http://127.0.0.1:8790/__showcase/`（Ctrl+C 關閉）。預覽伺服器只提供 `web/`（原樣）、展示頁與證據，不改任何檔案。
