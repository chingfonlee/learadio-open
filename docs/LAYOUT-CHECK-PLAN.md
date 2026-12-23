# 版面一致性檢查（橫排／直排）規劃

## 目的
v134 之前，直排分類按鈕在「分頁很多、可捲動」時被壓成 32.1px，橫排是 35px，靠肉眼才發現。
要用程式量測，之後每次改版面都能自動擋下這類差異。

## 要保證的不變量（以實際量到的像素為準）
每項輸出一行（PASS／FAIL＋最差情境），`--verbose` 才列每筆量測：
1. **數量**：分頁數符合預期（橫排收合為 min(N,6)）。
2. **高度=35**：直排、橫排、橫排展開的每顆 `#tabs .tab` 高度都是 35px（±0.1；逐顆與 35 比，已涵蓋「同排列一致」）。
3. **寬度=--tw**：每顆寬度都等於 `--tw`（±0.1）。
4. **--tw 算式**：`--tw` = `max(36, min(54, floor((瀏覽區寬 − 20) / 6 × 10) / 10))`。
5. **橫排一排 6 顆**：橫排收合時 6 顆 top 相同、不超出瀏覽區右邊界。
6. **橫排展開尺寸不變**：展開後高度、寬度、`--tw` 與收合時相同。
7. **最愛 x 位置**：直排與橫排第一顆左邊界相同（只在 320 x 7 組合驗一次）。
8. **直排不橫向溢出**：`#tabs` scrollWidth ≤ clientWidth。
9. **many 旗標**：直排時 `many` 恰好等於（分頁數 > 10）。
10. **直排可捲動**：`many` 開啟時 `#tabs` 的 `overflow-y` 為 `auto`；內容確實溢出（18 分頁 @高 844、13 分頁 @高 640）時另要求 `scrollHeight − clientHeight > 4`（`.tab::before` 佔 4px）、`scrollTop` 設 50 後讀回 > 0、按鈕高度仍為 35。

## 測試矩陣（7 組）
- 寬 320、430 × 分頁數 7、12、18（含最愛、最近），高 844。
- 另加短視窗 360 x 640 × 13 分頁（`many` 開啟且內容溢出）。
- 每組：直排量測 → `#btnLayout` 切橫排量測 → 分頁數 > 6 時 `#tabMore` 展開再量。
- 用不同數量的使用者分類產生分頁數。

## 實作方式
- 新增 `tools/check-layout.mjs`：開無頭瀏覽器（用本機已有的 Chrome 或 Playwright 的 Chromium），自己起一個靜態伺服器載入 `web/`，用 `localStorage` 灌測試資料（`lr.migratedB=1`、`lr.customGroups`、`lr.stations`、`lr.layout`），量 `getBoundingClientRect`，每項不變量輸出一行（失敗時附最差情境），`--verbose` 列出每筆量測；全程約 9 秒。
- **不把瀏覽器自動化套件加進專案依賴**：專案目前沒有 `package.json`。腳本要能在沒有套件時給出清楚的安裝說明並以非 0 結束，或使用已存在的 Playwright／Chrome。不新增會被 commit 的 `node_modules`。
- `tools/check.mjs`（部署前檢查）維持快速、無依賴；`check-layout.mjs` 獨立執行，並在 `docs/HANDOFF.md` 註明「改 CSS／分頁相關程式後要跑」。
- 先拿 v133 的 CSS（缺少 `.tab{flex:none}`）驗證腳本確實會失敗（回歸測試），再確認現在的版本全部通過。

## 驗收
- 目前版本（v134）全部通過。
- 突變測試（在 web 複本上）：移除 `.tab{flex:none}`、高度改 34、`calcTabW` 間距改 3、grid 改 5 欄、grid gap 改 8、上限 54 改 50、`H_COLLAPSED` 改 5、many 門檻改 14／5、移除 `#tabs.many` 的 overflow、展開橫排 `.tab` 高度 30，都必須失敗並指出對應不變量。（註：只刪 `overflow-y:auto` 但保留 `overflow-x:hidden` 時，瀏覽器會把 overflow-y 計算為 auto，行為等價，不算回歸。）
- 腳本跑完不留下伺服器程序、不修改 `web/` 與 localStorage 以外的任何東西。

## 限制
- 只驗證 Chromium 的版面；iPhone Safari 的字型與安全區域不同，仍需實機看。
