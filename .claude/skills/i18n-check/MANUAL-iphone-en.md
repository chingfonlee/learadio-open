# 英文版（?lang=en）：需實機（iPhone）人工測試清單

**需實機。腳本無法驗證。** 原因：桌面 Chrome 無法重現 iOS Safari 的字型與換行、`localStorage` 在完全關閉後的保留、原生選單與分享面板、檔案選擇器、剪貼簿權限、`<audio>` 真實播放與鎖定畫面、真正的 Turnstile 元件。腳本已驗證的部分見 `SKILL.md`（`en-text`、`lang-switch`、`pseudo-locale`、`check-layout-text`）。

## 前置
- 先在本機跑 `node tools/tests/i18n/en-text.test.mjs`、`lang-switch`、`pseudo-locale` 確認全綠，並確認 Preview 網址與版本字串（設定底部）。
- **本批在 Safari 分頁測**。iOS 主畫面 App 與 Safari 分頁的 `localStorage` 不共用：在 Safari 設的 `?lang=en` 不會帶到主畫面 App，反之亦然。
- Preview 與正式站共用同一個 D1 資料庫：**不要送出測試留言**，第 10 項只檢查表單與 Turnstile 語言，不按送出。
- 用合成電台（英文名稱，例如 Test One），不要用自己的電台清單截圖回報。
- 回報一律附：iOS 版本、機型、Safari 版本字串（設定底部）。每項「結果」填 通過／失敗＋備註（失敗附截圖）。

---

## 1. `?lang=en` 切換
- 步驟：Safari 開 Preview 網址加 `?lang=en`。
- 預期：整個畫面是英文（分頁、播放列、按鈕、空白提示）；沒有中文殘留（電台名稱等自己輸入的資料除外）；沒有閃一下中文或鍵名（如 `player.play`）。
- 結果：

## 2. 完全關閉後重開仍是英文
- 步驟：做完第 1 項後，從 App 切換器把 Safari 往上滑掉（完全關閉），再開 Safari，開**不帶參數**的 Preview 網址。
- 預期：仍是英文（`lr.lang` 已保存）。
- 結果：

## 3. 播放與各狀態訊息
- 步驟：新增一台可播放的 https 電台並播放；接著開飛航模式等它斷線，再關掉飛航模式；最後按停止。
- 預期：狀態列依序出現 Loading… → Playing → （斷線）Offline… 或 Retrying in Ns… → 恢復後 Playing → Stopped；鎖定畫面的播放資訊沒有中文。
- 結果：

## 4. 首次導覽
- 步驟：設定 > Replay tour，走完 3 頁。
- 預期：便條、步驟、按鈕（Next／Got it）、頁碼都是英文，文字不被截斷、不超出便條。
- 結果：

## 5. 設定導覽 7 頁
- 步驟：清掉「看過設定導覽」的紀錄（或用新的 Safari 分頁／私密瀏覽先 `?lang=en`），打開設定，走完 7 頁。
- 預期：7 頁標題依序為 Language、Show categories、Manage stations、Add to Home Screen、AI search、Reset、List backup；第 1 頁圈住設定最上排最左的地球圖示、說明卡在下方且不蓋住圖示；內文英文、圈選位置正確、不被截斷。
- 結果：

## 6. AI 匯入
- 步驟：設定 > AI search，輸入需求、點語言／地區／類型三個選單，按 Copy prompt，再貼一段合成回覆（例如 `Test One | https://example.org/a.mp3`）按 Preview。
- 預期：視窗文字與成功提示是英文；語言選單顯示各語言自己的名稱（例如 繁體中文、日本語，屬刻意保留）；預覽視窗摘要、略過原因、按鈕都是英文。
- 結果：

## 7. 匯出分享
- 步驟：設定 > List backup > Export list，在分享面板選「儲存到檔案」或取消。
- 預期：分享面板出現；完成後提示「Export complete」等英文；取消後沒有錯誤提示。
- 結果：

## 8. 選檔匯入
- 步驟：List backup > Import list (file)，選剛剛匯出的檔案。
- 預期：匯入預覽英文；合併／取代選項、確認框、完成提示都是英文。
- 結果：

## 9. 匯入預覽合併選項（390px 寬）
- 步驟：在 390pt 寬的 iPhone（例如 iPhone 12～15）打開第 8 項的匯入預覽，看「Merge (keep current, add imported)」與「Replace (use the imported list)」兩個選項。
- 預期：文字完整、換行自然，不與圓鈕重疊、不超出視窗（批 4 量測餘裕小）。
- 結果：

## 10. 留言表單（不送出）
- 步驟：設定 > Contact & feedback，看表單與 Turnstile 驗證區；只填欄位、**不要按送出**。可故意留空姓名按送出看錯誤訊息（欄位錯誤不會送到伺服器）。
- 預期：標題、欄位標籤、提示、錯誤訊息（Please enter your name）都是英文；若 Turnstile 有顯示互動元件，其文字是英文。
- 結果：

## 11. iPhone SE 寬度的狀態列「Buffering…」
- 步驟：在 iPhone SE（320pt／375pt 寬）播放電台，網路不穩或剛切換電台時看狀態列出現「Buffering…」。
- 預期：「Buffering…」完整顯示、不被截斷、不擠壓電台名稱或按鈕（批 4 餘裕小）。
- 結果：

## 12. 兩位數重試倒數
- 步驟：播放中開飛航模式，等多次重試，直到出現兩位數秒數（例如「Retrying in 16s…」，約需 30 秒以上）。
- 預期：兩位數時狀態列不換行、不截斷、不與其他元素重疊。
- 結果：

## 13. 確認框標題在 360 寬的換行
- 步驟：在寬度約 360pt 的機型（或最小寬度機型）打開設定 > Reset > Clear stations and categories，看確認框標題「Clear stations and categories?」；另在分類編輯按刪除看「Delete “…”?」。
- 預期：標題換行自然（不在單字中間斷開）、不被截斷，按鈕不被擠出。
- 結果：

## 14. 設定格子 13.5px 字級觀感
- 步驟：打開設定，看六個格子（Show categories、Manage stations、Add to Home Screen、AI search、Reset、List backup）；再把系統文字大小調大一級看一次。
- 預期：英文格子字級（13.5px，比中文小）讀起來不吃力、不截斷，格子高度一致。
- 結果：

## 15. `?lang=zh` 還原
- 步驟：開 Preview 網址加 `?lang=zh`，再完全關閉 Safari 重開不帶參數的網址。
- 預期：恢復繁中，與英文切換前相同；FAQ 的英文附註重新出現；重開後仍是繁中。
- 結果：

## 16. 設定的語言切換（v194，需實機）
- 步驟：主畫面 App 與 Safari 分頁各做一次：打開設定，看最上排最左的地球圖示；點它開語言清單（中文、English）；點目前語言、再開一次按「關閉」、點背景各試一次；播放中點 English，再用同樣方式點中文。完全關閉 App 重開。
- 預期：最上排「設定／Settings」與 4 顆圖示同一行、不換行不溢出（320～430pt 寬），圖示與旁邊三顆大小一致、好點；清單小視窗目前語言打勾；點目前語言、「關閉」或背景只關視窗；點另一個會重新載入成該語言（播放中斷屬預期），重開後保留；VoiceOver 念出圖示「語言／Language」、清單各列的選取狀態，「中文」用中文念、「English」用英文念。
- 結果：

## 17. 依 iPhone 語言自動選擇（v194，需實機）
- 步驟：用從未設定過語言的 Safari（私密瀏覽）開網址；分別在 iPhone「設定 > 一般 > 語言與地區」把偏好語言第一個設成繁體中文、English、日本語各試一次。
- 預期：繁中 → 中文；English、日本語 → 英文；之後在設定選過語言，就不再跟著系統語言變。
- 結果：

## 18. 英文模式的隱私連結
- 步驟：英文模式下打開 FAQ「會收集我的資料嗎？」與版權說明的隱私段落，點「Privacy notice」。
- 預期：隱私頁直接捲到英文段落（Privacy notice 標題）。
- 結果：
