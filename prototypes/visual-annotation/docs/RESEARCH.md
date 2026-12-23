# 開源設計技能與視覺參考研究紀錄

目的：為「播放器主畫面右上四個按鈕（定時停止、深淺色、版面、設定）的首次導覽標註」建立設計原則。
日期：2026-12-01。**來源經子代理轉述（部分為摘要擷取），數值引用前請對照原文；我沒有親自逐字核對。**

## 一、已讀來源與實際閱讀範圍

| 來源 | 授權 | 實際讀到的範圍 | 取用什麼 |
|---|---|---|---|
| [emilkowalski/skills](https://github.com/emilkowalski/skills)（`skills/emil-design-eng/SKILL.md`） | MIT（repo 頁面標示，未開 LICENSE 檔） | 倉庫首頁與該 SKILL.md（經摘要擷取） | 緩動、時長、交錯、減少動態、只動 transform／opacity |
| [rough-stuff/rough-notation](https://github.com/rough-stuff/rough-notation) | MIT | README、授權 | 手繪標註的做法：圈、底線、括號；預設 800ms；README 未處理 reduced-motion |
| [WCAG 2.2 · 2.3.3 Animation from Interactions](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html) | W3C | 全頁 | 互動觸發的位移動畫必須可關閉；顏色與透明度變化不算「動作動畫」 |
| [MDN prefers-reduced-motion](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion) | CC-BY-SA | 前約 4 萬字原文 | 大幅縮放／位移是前庭不適主因；用淡入（dissolve）取代 |
| [Jake Archibald：Animated line drawing in SVG](https://jakearchibald.com/2013/animated-line-drawing-svg/) | — | 僅搜尋摘要，**未開全文** | `stroke-dasharray`／`stroke-dashoffset` 畫線；`pathLength` 免量長度 |
| [Material Design 動態：時長與緩動](https://m1.material.io/motion/duration-easing.html) | — | 僅搜尋摘要，**未開全文** | 標準／減速／加速／銳利四種曲線概念；短而直接 vs 長而風格化 |

未找到：Apple HIG 的 Reduce Motion 專頁（搜尋未命中）；Agent Skills 中專講「標註箭頭」的技能（沒有，最接近的是上述動畫技能）。

**決定不引入 rough-notation 或任何函式庫**：本站是零相依 vanilla JS、CSP 嚴格，函式庫約 4 KB＋roughjs 且不處理 reduced-motion。原型自己手畫貝茲曲線並用 `stroke-dashoffset` 畫出，只借它的「手繪圈／括號」概念。

## 二、設計原則對照（來源 → 本專案做法 → 驗收項）

| # | 原則（來源） | 本專案做法 | 對應驗收 |
|---|---|---|---|
| P1 | 進場用 ease-out，不用 ease-in；內建 `ease` 太弱，用自訂曲線 `cubic-bezier(.23,1,.32,1)`（Emil） | 文字、標籤進場一律此曲線；畫線用 ease-in-out `(.77,0,.175,1)` 起伏 | 動畫二：非機械等速 |
| P2 | 小元件 125～250ms；導覽屬教學性質可較長，但單一元素 ≤ 700ms（Emil、Material） | 每條線 520～640ms、標籤 260ms、高亮 320ms | 動畫二：加速減速停頓 |
| P3 | 交錯 30～80ms，播放中不阻擋互動（Emil） | 四組標註依序 ~380ms 間隔（教學需看清，略長於 80ms，並註明為刻意偏離） | 動畫二：合理出場順序 |
| P4 | 只動 transform／opacity／`stroke-dashoffset`，不動版面屬性（Emil） | 全部標註是 `position:fixed` 疊層，不進文件流 | 功能四：不造成版面偏移 |
| P5 | 不從 `scale(0)` 進場，用 0.92～0.97＋透明（Emil） | 標籤 0.94→1＋淡入 | 動畫二：不誇張 |
| P6 | 手繪感：不等長、略彎、起筆收筆有粗細／偏移（rough-notation 概念、Archibald 畫線） | 貝茲曲線手調控制點；箭頭頭部兩筆不對稱；線寬 2.2 且端點圓角 | 視覺一：自然曲線 |
| P7 | 完成後靜止、不持續晃動（驗收標準；Emil「少即是多」） | 結束後只留靜態標註；高亮環只脈動 1 次 | 動畫二：結束穩定 |
| P8 | `prefers-reduced-motion: reduce` → 移除位移／畫線，保留淡入（MDN、WCAG 2.3.3、Emil） | reduce 時線條直接顯示、僅標籤以 200ms 淡入；仍提供「跳過」 | 功能四：降低動態模式 |
| P9 | 與站內語言一致：用既有 CSS 變數（`--accent`、`--surface`、`--fg`、`--sh-s`）、圓角、陰影、字級 ≥ 16px（HANDOFF 第七節） | 所有顏色取 `var(--*)`，四套配色明暗自動跟隨 | 視覺一、評分「風格一致」 |
| P10 | 不得擋住被標註的按鈕與操作區（驗收標準） | 疊層 `pointer-events:none`，只有「知道了／跳過」可點；標籤與按鈕保持 ≥ 8px 距離 | 視覺一：不遮擋 |

## 三、三個方案的設計取向（對應不同的視覺語言）

- **方案 A「手繪便條」**：每個按鈕一條彎曲手繪箭頭，指向下方的小便條文字（略斜 −1.5°、紙感底色）。最「人手畫」。
- **方案 B「聚光燈＋標籤」**：背景略壓暗並挖出四顆按鈕的圓洞，圓洞外圍一圈手繪筆觸，標籤用細引線接到圓洞，風格較克制、偏 iOS 提示。
- **方案 C「括號＋註解欄」**：用一個大括號把四顆按鈕括起來，下方一條註解欄以四個小點與按鈕對應；一次說完，動畫最少、最安靜。

三案共通：首次自動出現一次（`localStorage` 鍵 `lr.tourDone`）、可「跳過」、設定內可「重新導覽」、reduced-motion 降級、不碰播放與設定值。
