# 「AI 找電台」提示詞與匯入：設計文件

狀態：**已實作（v165），待實機驗證**（站長已回覆第十節五點；實機項目見第九節「需實機」）。

## 一、目標與非目標
目標
- 使用者在網站輸入想找的電台（自然語言），網站產生一段提示詞，使用者複製後貼給任何 AI 對話（ChatGPT、Claude、Gemini 等）。
- AI 依指定格式回覆；使用者把結果貼回網站，經現有的「貼上文字匯入」預覽與合併流程匯入。
- 匯入前可逐筆按播放按鈕自行確認，**測試與否由使用者決定**；可以不測直接匯入。

非目標
- **不加線上意圖判定模型**：不需要後端、不上傳使用者輸入。提示詞直接放使用者原話（理由見第七節）。
- 不由伺服器（Worker）代為檢查網址（避免 SSRF、流量與責任問題）。
- 不做成原生 App。
- 不保證 AI 提供的網址有效、合法或適合；網站仍只是播放器，不內建、不推薦電台。

## 二、整體流程
1. 設定視窗現有的整列「清單備份（匯出／匯入）」按鈕改成**左右兩顆**：**左邊「AI 匯入」**（新增，開提示詞視窗）、右邊「清單備份」（原功能）。
2. 使用者輸入需求（一行，限 100 字）；選填條件用**彈出選單**選擇：語言、地區、類型（清單見附錄）。
3. 程式用固定模板產生提示詞，顯示在唯讀文字框，按「複製提示詞」。
4. 使用者貼到 AI（提示詞為英文；視窗上的說明文字用中文，提醒使用者貼給 AI），取得結果，回到網站按「貼上文字匯入」，貼上結果。
5. **解析器**把文字轉成匯入物件 → 沿用現有預覽（合併／取代、可復原）。
6. 預覽每一筆有 ▶ 播放按鈕（使用者點擊才連線）；失敗只標記，不阻擋匯入。

重用既有功能：貼上文字匯入、預覽、合併／取代、復原、`validateStreamUrl`（`web/app.js`）。新增的只有：提示詞視窗、文字格式解析器、預覽的播放按鈕。

## 三、AI 輸出格式（提示詞要求）
每行一筆，用全形或半形直線分隔：

```
名稱 | https://串流網址
```

- 優點：AI 不易出錯、人工容易修改、比 JSON 短。
- 選用的分類：整份清單前可加一行 `# 分類：爵士`，之後的電台歸入該分類（沒有就未分類）。
- 不接受只有網址沒有名稱的行；名稱缺少時用網址主機名稱暫代並在預覽標示。
- 現有 JSON 匯入格式維持支援（兩種格式自動辨識：第一個非空字元是 `{` 當 JSON）。

## 四、提示詞模板（草稿）
```
Please search for internet radio stations: 「{使用者輸入}」{選填條件}。

規則：
1. 只列出你確認過、可以直接串流播放的 https:// 網址（Icecast／Shoutcast／MP3／AAC／HLS 的串流本身）。
2. 不要列電台官網頁、播放清單檔（.pls、.m3u、.asx、.xspf）、http:// 網址或需要登入的網址。
3. 不確定的就不要列，不要猜網址，也不要編造電台。
4. 最多 30 筆。
5. 只輸出清單，每行一筆，格式為「電台名稱 | https://串流網址」，不要加編號、說明文字或程式碼區塊標記。
6. 在清單最後另起一行，以 `Source:` 開頭，只寫來源網站名稱，不要寫完整網址。
```

注意：
- **提示詞只提供英文版**（視窗說明文字用中文，之後做國際英文版時再一起處理）。下方模板的中文為草稿說明，實作時改寫成英文，內容不變。
- 使用者輸入進模板前：去控制字元、限長度、不執行或解讀。提示詞只進使用者自己的 AI 對話，風險僅及於本人。
- 模板帶**版本號**（例如 `prompt-v3`），解析器依格式版本維護；改格式要同步改解析器與測試。
- 在視窗內提醒：AI 可能提供過期或錯誤的網址，匯入後請用預覽的播放按鈕自行確認。

## 五、貼回內容的解析規則（寬容解析）
輸入：任何文字。輸出：`{ stations: [...], skipped: [{line, reason}] }`，再轉成既有匯入物件。

1. 先正規化：換行統一、去掉程式碼區塊標記（```）、項目符號（`-`、`*`、`•`）、編號（`1.`、`1)`）、前後空白。
2. 逐行處理：
   - 以第一個 `|`／`｜` 分成名稱與網址；找不到分隔符時，嘗試用「文字＋空白＋網址」或 Markdown 連結 `[名稱](網址)`。
   - 網址取行內第一個以 `https://` 開頭的 token；去掉結尾標點與括號。
   - 名稱：去引號與星號（粗體標記），長度沿用現有上限，超過截斷。
3. 驗證沿用 `validateStreamUrl`，並**新增**：
   - 擋內網與本機位址：`localhost`、`127.x`、`10.x`、`172.16–31.x`、`192.168.x`、`169.254.x`、`*.local`、`*.internal`、`::1` 及其他純 IP 位址主機；v163 起另擋常見內網網域後綴 `.lan`、`.home.arpa`、`.localdomain`、`.intranet`、`.corp`、`.home`、`.private`（只比對結尾，`homebase.fm`、`corporate.radio` 這類名稱含字樣的公網網域不受影響）。
   - 拒絕帶帳密的網址（`https://user:pass@host/`、`https://example.com@evil.com/`），原因「網址含帳號密碼」。
   - 網址超過 2048 字直接略過（原因「網址太長」）；`trimUrl`（去結尾標點與不成對括號）為線性時間。
   - 整份輸入上限：只處理前 200KB／前 5000 行，每行最多看 5000 字；超過的部分略過，預覽提示「輸入太長，只處理前 N 行」。
   - 去重：同批重複的由解析器略過；**與現有清單相同的網址不在解析階段去重**（v163 修正，原因見下），改由預覽的合併／取代流程處理：合併＝略過並顯示「已存在略過 M」；取代＝保留該電台（沿用原本的 id、名稱、說明、最愛與隱藏狀態，分類依預覽所選），預覽標「保留現有電台」，並明列「將移除 …」的電台名稱。
   - 單次匯入筆數上限 30（AI 匯入；一般 JSON 匯入維持原規則）。**v165 起上限只計「新電台」**：與現有電台網址相同者（解析器選項 `freeUrls`，App 傳入現有清單網址）不占 30 筆額度，一律進入預覽，由合併／取代流程處理（合併＝略過並顯示已存在；取代＝保留）。原因：舊設計把現有電台也算入 30 筆，AI 回 31 筆且第 31 筆是現有電台時，該電台被上限略過，取代模式會把它連同其他電台一併移除。取捨：提示詞仍只要求 30 筆；回覆最多可能有 30 筆新電台加上現有清單內的所有電台（受現有清單大小限制，不會無限）。第 31 個「新電台」仍被略過並提示「最多匯入 30 筆新電台（與現有電台相同的不占名額），其餘 N 筆略過」。
   - 同批重複（同一網址在回覆內出現第二次起）獨立成類別（原因「網址重複（同批已出現）」，預覽摘要「N 筆重複」），不再算進「網址不合規」，也與合併模式的「N 台已在清單中」分開。
4. 無法解析、網址不合規的行不丟棄：列在預覽的「略過」區並寫明原因，讓使用者看得到。
5. 內容為 JSON（以 `{` 開頭）時，走既有 JSON 匯入路徑。
6. 來源／說明行（v163 擴充）：行首標籤後接 `:` `：` `|` `｜`（或破折號 `–` `—` `-`），不分大小寫，可有項目符號、編號或粗體星號前綴，視為說明，不匯入，歸入預覽的「說明文字已略過」類別（不逐筆列為不合規）。標籤包含來源類（`Source`／`Sources`／`Source URL`／`Source link`／`Sources used`／`Data source(s)`／`Reference(s)`／`Ref`／`來源`／`資料來源`／`來源網址`／`參考資料`／`參考來源`）與說明類（`Note(s)`／`Disclaimer`／`Warning`／`備註`／`注意`／`說明`／`免責聲明`）；片語標籤（`Data from`／`Retrieved from`／`Sourced from`／`Found via`／`Via`／`Courtesy of`）後面必須直接接網址或網域；Markdown 連結 `[Source](https://…)` 也算。為避免誤傷，來源類標籤接破折號時要求後面像網址或網域（`Source – Radio One | https://…` 仍是電台）。名稱剛好含 source 字樣但不是行首標籤者（例如 `Open Source FM | https://…`、`Data From Jazz | …`）仍視為電台。
   - 根本規則：沒有 `|` 分隔、也不是 Markdown 連結 `[名稱](網址)` 的行，若網址前的「名稱」超過 40 字，或含句號（`.` 後接空白或行尾、`。`）、問號、驚嘆號、全形逗號 `，`，當說明文字略過，不當電台（已知取捨：`Mr. Smith FM https://…` 這種無分隔符且名稱含句點加空白的行會被當說明；AI 依提示詞應使用 `名稱 | 網址`）。
   - Markdown 表格列：先去掉行首行尾的 `|` 再依 `名稱 | 網址` 處理；表頭與 `---` 分隔列沒有網址，當說明略過。
   - v164 說明標籤擴充：除上述外，下列也當說明略過。冒號類（標籤＋`:`／`：`／`|`，標籤後可帶一組括號註記，如 `Sources (verified):`；接破折號時後面要像網址）：`Credit(s)`、`Website`、`Homepage`／`Home page`、`Tip(s)`、`See also`、`Further reading`、`官網`、`官方網站`、`更多電台`。片語類（後面必須直接是網址或網域）：`Thanks to`、`Visit`、`More at`、`Powered by`、`Found at`、`Data courtesy of`、`See also`、`詳見`。`Courtesy of …`：整行沒有 `|` 才算說明（`Courtesy of Jazz | url` 是電台）。
   - 判斷原則：標籤必須在**行首**，且標籤後立刻是分隔符（或片語後直接是網址），不是繼續成為電台名稱的一部分。所以 `Credit Union Radio | url`、`Visit Radio | url`、`Note FM | url`、`Station A: url`、`Mr. Smith FM | url`、`**Jazz FM** - url` 仍是電台。已知取捨：片語類後面若剛好是「像網域的名稱」（如 `Visit Radio.fm | url`）會被當說明。
   - v165 說明標籤補強：冒號類（只接 `:`／`：`，不接 `|`，避免誤傷名稱剛好叫 Updated 的電台）：`Links`／`Link`、`Resources`、`Reference list`、`Last checked`、`Updated`、`Last updated`、`Learn more`，以及 `Updated 2025-03-01:` 這種日期型。句型（網址必須直接接在片語後）：`Please verify at <url>`、`Information from <url>`、`For more stations, visit <url>`、`Stream list courtesy of <url>`、`Check <url> for updates`、`Verified on … via <url>`、`以上資料來自 <url>`、整行括號包住的 `(Source: <url>)`（含全形括號）、`Note that …`（沒有 `|` 才算說明）。`Links`／`Resources`／`Reference list`／`Learn more` 獨立成行（`Learn more:`）會開啟說明區段，其後的編號或項目符號裸網址行都略過。標籤必須在行首且緊接分隔符或網址，所以 `Links FM | url`、`Resources Radio | url`、`Updated Hits | url`、`Learn More Radio | url`、`Last Check FM | url`、`Note That Radio | url`、`以上電台 | url` 仍是電台。已知取捨：`Please verify at Dawn.fm | url` 這類片語後剛好接網域的名稱會被當說明。
   - v165 Markdown 連結文字是泛用字（`Listen`／`Play`／`Stream`／`Link`／`Website`／`Here`／`Click here`／`收聽`／`試聽`／`連結`／`點此`，不分大小寫、整個連結文字完全相等）時，名稱改取連結之前的文字（去粗體星號與 `-`／`–`／`—`／`:`／`|`），例如 `* **Jazz FM** - [Listen](url)` 得到 Jazz FM；連結前沒有名稱則維持原連結文字；`[Listen Live FM](url)` 這種真名稱不受影響。
   - 前綴剝除：判斷標籤時，先反覆剝掉行首的引用符號 `>`、`#` 標題記號、emoji 與項目符號／編號（`📻 Source:`、`> Source:`、`> - Credits:` 都算說明）；只用於判斷，電台名稱本身的處理不變。
   - 說明區段：遇到來源類標題（`#` 開頭且內容為來源／說明類標籤，如 `## Sources`；或獨立一行只有標籤加可選冒號，如 `Sources:`、`參考`、`**來源**`、`See also`），進入說明區段。區段內**沒有名稱的網址行**（純網址、項目符號網址、`<網址>`、名稱只是網域的 Markdown 連結）與沒有 `|` 的行，一律當說明略過（原因「來源說明」）。離開區段：遇到有名稱的電台行（`名稱 | 網址`或有名稱的 Markdown 連結）、分類行 `# 分類：…`，或另一個非來源標題；空白行不會離開。不在說明區段時，獨立一行的純網址維持原行為：當電台，以主機名暫代名稱並提示。已知取捨：區段內名稱非網域的 Markdown 連結（`[Radio Browser](https://…)`）仍視為電台。
   - Markdown 連結 `[名稱](網址)` 的名稱部分上限 120 字（電台名稱本身上限 80），避免大量 `[` 的對抗輸入造成正規式變慢；超過 120 字不當連結，改走一般規則。
7. 分類行：`# 分類：xxx`（或 `# category: xxx`）會預選匯入分類（有同名分類就選它，否則預選「新增分類」並帶入名稱），使用者仍可在預覽改選；此為刻意保留的行為。

## 六、預覽中的播放按鈕（使用者主動測試）
- 每筆旁邊 ▶，點擊才建立連線；再點停止。一次只播一個，開始前先停掉主播放器與其他預覽。
- 使用獨立的預覽用 `<audio>`，不動主播放狀態、不寫「最近播放」、不影響診斷記錄的主流程（可用獨立標籤記錄）。
- 狀態：連線中、播放中、失敗（逾時 10 秒或錯誤事件，並立即釋放連線）。
- 使用者點擊本身滿足 iOS 的自動播放限制，不需要靜音預載。
- 預覽試聽中若主播放器開始連線（耳機鍵、鎖屏鍵、選台等，統一在 `connectAndPlay` 開頭處理），預覽先被釋放，避免兩個 audio 同時出聲（v163）。
- 失敗只標記，不阻擋匯入；匯入後**不**保存「已測試」標記，避免被誤解為保證可用。
- 預設不批次測試。之後若要「檢查全部」，須明確按鈕、提示會連到清單中的所有網址、限制同時連線數與筆數。

## 七、為何不用線上意圖判定模型
- 另一個 AI 本來就懂自然語言，先抽關鍵字沒有收益。
- 需要後端與金鑰、費用與濫用防護（Turnstile、速率限制），也要改隱私說明；與「資料只存在裝置上」的立場衝突。
- 增加失敗點（停機、限流、抽錯）。
- 之後若真要一鍵搜尋，再做成**選用功能**，不放進預設流程。

## 八、安全與隱私
- 全部在使用者瀏覽器內完成，不上傳輸入、提示詞或匯入內容。
- 測試連線由使用者點擊觸發，從使用者自己的網路發出；陌生主機會看到使用者的 IP（與手動新增電台相同），在視窗說明。
- 擋內網／本機位址，避免匯入惡意清單後瀏覽器去連使用者的區網裝置。**限制（v163 明確寫入，App 內 AI 匯入說明也有）**：只擋字面位址（純 IP、`localhost`）與常見內網網域名稱（`.local`、`.internal`、`.lan`、`.home.arpa`、`.localdomain`、`.intranet`、`.corp`、`.home`、`.private`、無點的單一標籤主機名）；**無法擋解析到內網的公網網域（DNS 指向 192.168.x.x 等）或伺服器轉址**，因為瀏覽器不能在連線前查詢 DNS。因此預覽的 ▶ 試聽一律由使用者自己決定要不要按，不會自動連線。
- **已知限制（站長決定先不處理，v165）**：超過約 5000 行的輸入只處理前 5000 行；貼入超大文字（例如 10 萬行）時，瀏覽器本身處理貼入與文字框就可能短暫卡頓，這是瀏覽器端的限制，解析器本身已有行數與長度上限。
- 拒絕帶帳密的網址，避免把 `https://example.com@evil.com/` 這類偽裝網址當成 example.com。
- 只收 https。解析器不執行、不 eval 任何內容；名稱用 `textContent` 顯示。
- 網站聲明不變：只是播放器，不提供、不儲存、不推薦電台內容；AI 結果由使用者自行判斷。

## 九、驗證計畫
可用腳本驗證（Node／Playwright，合成資料，放進專案 Skill）：
- 解析器：標準格式、全形分隔、Markdown 連結、編號與項目符號、程式碼區塊包覆、http／播放清單檔／內網位址／純 IP、重複、超長名稱、超過 30 筆、空輸入、JSON 輸入。
- 提示詞產生：輸入的控制字元與長度處理、模板版本號。
- 匯入流程：解析結果進預覽、合併／取代、復原。
- 預覽播放：一次只播一個、停止時釋放連線（用模擬音訊元素驗證邏輯）。

**需實機（腳本無法驗證）**
- iPhone 上點 ▶ 能否出聲、切換多筆是否穩定、失敗逾時行為。
- 各家 AI 實際回覆的格式遵守度（至少用 3 家對話 AI 各測幾次，記錄解析成功率）。
- 真實串流的連線與延遲。

## 十、待站長確認
站長回覆（2026-11-29）：
1. **入口**：設定視窗，「AI 匯入」在左、「清單備份（匯出／匯入）」在右，兩顆並排取代原本整列按鈕。
2. **選填條件**：用彈出選單。語言選單用各語言**自己的名稱**（如 繁體中文、English）；地區全用英文、按字母排序；類型全用英文（如 Piano Jazz News），清單見附錄。
3. **筆數**：AI 匯入**最多 30 筆**，提示詞也要求列 30 筆（`{N}`=30，匯入上限也是 30，超過的略過並說明）。
4. **分類**：預設不指定；匯入時由使用者自己設定分類文字與圖示（沿用現有新增分類的介面）。
5. **語言**：提示詞只提供英文版；視窗說明用中文。之後再做國際英文版介面。

## 十一、實作計畫與分工（2026-11-29）
原則：同一時間只有一個工作會改 `web/app.js`、`web/index.html`、`web/styles.css`、`web/sw.js`，避免互相覆蓋；新功能先做成獨立模組與測試。所有工作**不 commit、不 push、不部署**（站長說「部署」才做）；測試寫成可重複執行的腳本放 `tools/tests/ai-import/`（Node，合成資料），最後整合成專案 Skill。

### 第一階段（並行，檔案互不重疊）
- **工作 A：解析器**（`web/ai-import-parse.js` ＋測試）。純函式，瀏覽器以全域 `LRAI` 掛載、Node 以 `module.exports` 匯出。介面：`LRAI.parseAiList(text, { validateUrl, existingUrls, max = 30 })` → `{ stations:[{name,url,group?}], skipped:[{line,reason}], truncated:boolean }`；`validateUrl` 由呼叫端注入（App 用 `validateStreamUrl`，測試用等價替身）；另提供 `LRAI.isPrivateHost(hostname)` 擋內網／本機／純 IP。規則見第五節。
- **工作 B：資料與提示詞產生**（`web/ai-import-data.js` ＋測試）。`LRAI.LANGUAGES`（`{en, native}`）、`LRAI.REGIONS`、`LRAI.GENRES`（附錄清單，第一項為不限）、`LRAI.buildPrompt({ query, language, region, genre })` → 英文提示詞字串（模板見第四節，30 筆，含 prompt 版本號）、`LRAI.sanitizeQuery(text)`（去控制字元、限 100 字）。測試檢查：清單已排序且無重複、語言顯示名稱正確、輸入清理、提示詞含必要規則。

### 第二階段（依序，會改共用檔）
- **工作 C：介面與整合**：設定視窗的按鈕列拆成左右兩顆（AI 匯入／清單備份）、AI 匯入視窗（需求輸入、語言／地區／類型彈出選單、提示詞唯讀框與複製）、貼回文字接上解析器與既有預覽（分類由使用者設定文字與圖示）、`index.html` 載入兩個模組、`sw.js` 的 `SHELL` 加入新檔、版本升級。
- **工作 D：預覽播放按鈕**：每筆 ▶、一次只播一個、獨立預覽用 `<audio>`、逾時 10 秒並釋放連線、失敗只標記。
- **工作 E：驗證**：把測試整合成專案 Skill（`.claude/skills/ai-import-test/`），跑 `node tools/check.mjs`、`tools/check-layout.mjs` 與新測試，另寫需實機的人工測試清單。

### 第三階段
- 站長實機測試（iPhone 點 ▶、三家以上 AI 的格式遵守度），之後說「部署」才 commit、push、部署。

## 附錄：選單清單（實作時做成資料檔，並以測試檢查不重複、已排序）

### 語言選單（站長決定 45 種；顯示各語言自己的名稱，依英文語言名稱字母排序，第一項為「不限」）
Arabic（العربية）、Bengali（বাংলা）、Bulgarian（Български）、Cantonese（廣東話）、Catalan（Català）、Chinese Simplified（简体中文）、Chinese Traditional（繁體中文）、Croatian（Hrvatski）、Czech（Čeština）、Danish（Dansk）、Dutch（Nederlands）、English、Estonian（Eesti）、Filipino、Finnish（Suomi）、French（Français）、German（Deutsch）、Greek（Ελληνικά）、Hebrew（עברית）、Hindi（हिन्दी）、Hungarian（Magyar）、Indonesian（Bahasa Indonesia）、Italian（Italiano）、Japanese（日本語）、Korean（한국어）、Latvian（Latviešu）、Lithuanian（Lietuvių）、Malay（Bahasa Melayu）、Norwegian（Norsk）、Persian（فارسی）、Polish（Polski）、Portuguese（Português）、Romanian（Română）、Russian（Русский）、Serbian（Српски）、Slovak（Slovenčina）、Slovenian（Slovenščina）、Spanish（Español）、Swedish（Svenska）、Tamil（தமிழ்）、Thai（ไทย）、Turkish（Türkçe）、Ukrainian（Українська）、Urdu（اردو）、Vietnamese（Tiếng Việt）

送進提示詞的是英文語言名稱，顯示給使用者看的是自己的名稱。站長之後還想增加語言時，只要改資料檔 `web/ai-import-data.js` 的 `LANG_RAW`。

### 地區選單（站長決定改成地理分布，不列國家；全英文、依字母排序，第一項為 Any）
Caribbean, Central America, Central Asia, East Asia, Eastern Africa, Eastern Europe, Middle East, North Africa, North America, Northern Europe, Oceania, South America, South Asia, Southeast Asia, Southern Africa, Southern Europe, West Africa, Western Europe

說明：只有 18 項。想指定特定國家的使用者，可在「需求」輸入框直接寫（例如 Taiwan jazz），AI 看得懂。

### 類型選單（站長決定縮到 40 個大類；全英文、依字母排序，第一項為 Any）
Alternative, Ambient, Blues, Business, Chillout, Christian, Classic Rock, Classical, Comedy, Country, Dance, Electronic, Folk, Funk, Hip Hop, House, Indie, Instrumental, Jazz, Kids, Latin, Lo-fi, Metal, News, Oldies, Opera, Pop, Punk, R&B, Reggae, Rock, Soul, Soundtrack, Sports, Talk, Techno, Traffic and Weather, Trance, Variety, World

說明：細分類型（如 Smooth Jazz、Deep House）請使用者在「需求」輸入框補充。
