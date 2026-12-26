給站長與捷克語母語者抽看的捷克語字串表（web/i18n.js 的 cs 表，479 個鍵，與繁中、英文鍵完全相同）。本檔列術語表、astra 6.3 審核已套用的摘要，以及需要母語者確認的詞。格式比照 i18n-en-review.md。

驗證：`node tools/i18n-check.mjs --strict`（鍵集合、佔位符、標籤、含中文）、`node tools/i18n-verify-cs.mjs`（對照 en 的順序、頭尾空白、單複數四分支）、`node tools/tests/i18n/cs-text.test.mjs`（畫面）、`node tools/check-layout-text.mjs --lang cs`（版面）。

## 一、術語表

| 繁中 | 英文 | 捷克語 | 備註 |
|---|---|---|---|
| 電台 | station | stanice | 單複數：stanice／stanic |
| 分類 | category | kategorie | 單複數：kategorie／kategorií |
| 我的最愛 | Favorites | Oblíbené | 分頁名；說明句用「oblíbené stanice」 |
| 最近播放 | Recent | Nedávné | 說明句用「historie poslechu」 |
| 定時停止 | Sleep timer | Časovač vypnutí |  |
| 設定 | Settings | Nastavení |  |
| 電台管理 | Manage stations | Správa stanic |  |
| 顯示分類 | Show categories | Zobrazit kategorie |  |
| 清單備份 | List backup | Záloha seznamu |  |
| 加入主畫面 | Add to Home Screen | Přidat na plochu | 需母語者與 iOS 實機字樣核對 |
| 串流網址 | stream URL | URL streamu |  |
| 播放清單檔 | playlist file | soubor playlistu |  |
| 匯入／匯出 | import / export | import / export |  |
| 合併／取代 | merge / replace | sloučit / nahradit |  |
| 復原 | Undo | Zpět |  |
| 預覽 | preview | náhled |  |
| 意見回饋 | feedback | zpětná vazba |  |
| 未分類 | Uncategorized | Nezařazeno |  |
| 重設 | Reset | Resetovat | 審稿由 Obnovit 改；「恢復預設排序」用 Obnovit výchozí pořadí |
| 配色 | Theme | Vzhled |  |
| 導覽 | tour | prohlídka | 重新導覽：Zopakovat prohlídku |
| 播放引擎 | engine | přehrávač | Safari 原生：Přehrávač Safari |
| 標註（iOS） | Markup | Anotace | 依 Apple 捷克語介面 |
| 搜尋（AI 搜尋） | AI search | Hledat s AI |  |

敬稱一律用 vy（您）形式的動詞（Zkopírujte、Vložte）；按鈕用不定式或命令式依 iOS 慣例（Přehrát、Zastavit、Resetovat）。

## 二、單複數規則

捷克語 CLDR 有四類：one（1）、few（2–4）、many（小數，如 1.5）、other（0、5 以上、整數 21 等）。`t()` 用 `Intl.PluralRules('cs')` 選分支；單複數物件必須有 one、few、many、other 四支（i18n-check 與 i18n-verify-cs 都檢查），缺支退回 other。`{max}`、`{n}` 以外的數詞（例如「nových stanic」）無法跟著 `{n}` 變格，所以涉及上限的句子改成「Maximální počet … je {max}」，已存在數量改標籤式「Už ve vašem seznamu: {n}」，避開變格錯誤。

## 三、astra 6.3 審核已套用

審稿共看 479 個鍵與兩份隱私說明；必改 13 項（審稿表 15 列，同一問題多鍵合併計）與建議（約 58 列）全數套用，審稿原文在 scratchpad 的 `review-out.md`，不放進 repo。摘要：

- 必改（術語）：Obnovit → Resetovat（含 FAQ 引號）；iOS Markup 由 Značky 改 Anotace；「歷史／最近」殘缺形容詞補名詞（historii poslechu、oblíbené stanice）。
- 必改（變格與語序）：`aiImport.info.limit`、`limitOver`、`count.exists`、`inputTruncated` 改寫避開數詞變格並補回「從開頭起」語意；`faq.iosLock.a` 修正主詞；`faq.add.a.html` 改「指向串流（odkazovat přímo na stream）」。
- 必改（漏譯）：`tour.ai.step2` 補「用來搜尋電台」；`settings.reset.all.confirmBody1／2` 與 `faq.settings.a` 補名詞。
- 必改（隱私頁）：回饋資料段不再保證「無法推知原始位址」，改「代碼不顯示原始 IP 位址」；viewport 改「顯示區域大小（velikost zobrazované oblasti stránky）」。
- 建議（已套用）：`status.buffering`／`idleTimeout`／`sleepStopped`／`sleep.info` 縮短與換詞；`settings.reset.tabs／order` 補 výchozí；`settings.engine.native`、`watchdog`、`diag`、`palette.name.b`、`restartTour`、`tour.items.theme.title` 換更自然的說法；隱私頁、`faq.privacy.a.html`、`about.privacy.body.html` 改用 výmaz、「nesleduje jednotlivé uživatele」等較正式的說法。

## 四、需母語者確認的詞

下列詞是審稿或術語取捨後的結果，請捷克語母語者確認是否自然；iPhone 實機上的系統選單字樣（Přidat na plochu、Anotace）請對照實機 iOS 捷克語介面。

| 鍵 | 繁中 | 英文 | 捷克語 | 疑慮 |
|---|---|---|---|---|
| `status.connecting` | 連線中… | Loading… | Načítám… | （已為窄螢幕縮短／修改，舊稿見第三、五節）英文是 Loading…；Načítání 偏向「載入資料」，連線中是否改 Připojování… |
| `status.loadingEngine` | 載入播放引擎… | Loading player engine… | Načítání přehrávače… | 同上，「載入播放引擎」用 Načítání 是否自然 |
| `status.buffering` | 緩衝中… | Buffering… | Čekám… | （已為窄螢幕縮短／修改，舊稿見第三、五節）審稿建議由 Načítání dat… 改 Vyrovnávání paměti…（已套用）；母語者確認手機播放器是否這樣說，或更口語（如 Ukládání do vyrovnávací paměti…） |
| `genre.World` | 世界音樂 | World | Hudba světa | Hudba světa 對應 World（世界音樂）；是否與常見電台分類名稱一致 |
| `settings.install` | 加入主畫面 | Add to Home Screen | Přidat na plochu | Přidat na plochu 對應 Add to Home Screen；iOS 捷克語介面的實際字樣為準（「Přidat na plochu」或「Přidat na domovskou obrazovku」） |
| `install.hint.addHome` | 加入主畫面 | Add to Home Screen | Přidat na plochu | 同上；須與 iPhone 實際選單字樣一致 |
| `install.step2.title.html` | <b>2</b>往上滑，點「加入主畫面」 | <b>2</b>Swipe up and tap “Add to Home Screen” | <b>2</b>Přejeďte nahoru a klepněte na „Přidat na plochu“ | 同上；步驟 2 的引號內文字須與 iOS 一致 |
| `install.mock.addHome` | 加入主畫面 | Add to Home Screen | Přidat na plochu | 同上；示意圖內文字 |
| `install.mock.mark` | 標示 | Markup | Anotace | 審稿依 Apple 捷克語介面改 Značky → Anotace；請母語者以實機 iOS 確認 |
| `common.gotIt` | 知道了 | Got it | Rozumím | Rozumím 對應 Got it；是否太口語或太正式 |
| `settings.palette.aria` | 配色 | Theme | Vzhled | Vzhled（外觀）對應 Theme；此處指配色，Vzhled 是否被理解為整體外觀 |
| `settings.palette.name.b` | 海鹽灰藍 | Sea Salt Blue | Modř mořské soli | 審稿建議 Mořská modř → Modř mořské soli；名稱是否好看自然 |
| `settings.reset` | 重設 | Reset | Resetovat | 審稿由 Obnovit 改 Resetovat（Obnovit 易被理解為還原／重新載入）；請確認母語者接受 Resetovat |
| `settings.reset.tabs` | 恢復預設分頁順序 | Reset tab order | Obnovit pořadí karet | （已為窄螢幕縮短／修改，舊稿見第三、五節）Obnovit výchozí pořadí karet；同一區塊與 Resetovat 並存是否一致 |
| `settings.restartTour` | 重新導覽 | Replay tour | Zopakovat prohlídku | Zopakovat prohlídku 對應 Replay tour |
| `tour.items.theme.title` | 深色／淺色 | Dark/light | Tmavý/světlý | （已為窄螢幕縮短／修改，舊稿見第三、五節）Tmavý/světlý režim；導覽便條的寬度（320 寬會換兩行，見 check-layout-text） |
| `tour.items.sleep.title` | 定時停止 | Sleep timer | Časovač | （已為窄螢幕縮短／修改，舊稿見第三、五節）Časovač vypnutí；導覽便條（320 寬會換兩行） |
| `aiImport.info.limit` | 最多匯入 {max} 筆新電台（與現有電台相同的不占名額），其餘略過。 | Up to {max} new stations can be imported (ones already in your list don't count); the rest are skipped.  | Maximální počet nových stanic pro import je {max} (ty, které už máte v seznamu, se nepočítají); zbytek se přeskočí.  | 為避開數詞變格改成「Maximální počet … je {max}」；請母語者確認讀起來自然 |
| `aiImport.count.exists` | {n} 台已在清單中 | {n} already in your list | Už ve vašem seznamu: {n} | 改標籤式「Už ve vašem seznamu: {n}」避開 jsou／je 一致問題；請確認 |
| `status.sleepStopped` | 定時停止，已停止播放 | Sleep timer ended. Playback stopped | Časovač zastavil přehrávání | （已為窄螢幕縮短／修改，舊稿見第三、五節）審稿建議縮短為 Čas vypršel. Přehrávání zastaveno |
| `empty.importList` | 清單匯入 | Import list | Importovat | （已為窄螢幕縮短／修改，舊稿見第三、五節）Importovat seznam；在 320～390 寬的空白畫面會比中文多換一行 |
| `import.mode.replace` | 取代（換成匯入的內容） | Replace (use the imported list) | Nahradit celý seznam | （已為窄螢幕縮短／修改，舊稿見第三、五節）Nahradit (použít importovaný seznam)；在匯入預覽換兩行 |

## 五、版面量測與縮短（`check-layout-text.mjs --lang cs --widths 320,375,390`）

初測 10 組失敗（播放列狀態、空白狀態按鈕、配色名稱、重設與備份選單、匯入模式、導覽標題）。已縮短下列鍵，之後 cs 剩 1 組；中文與英文的 320 失敗與 `origin/main`（`fccd38c`）逐行相同，不是這次新增。

| 鍵 | 縮短前 | 縮短後 |
|---|---|---|
| `status.tapToPlay` | Klepnutím na Přehrát spustíte poslech | Klepněte na Přehrát |
| `status.buffering` | Vyrovnávání paměti… | Čekám… |
| `status.connecting` | Načítání… | Načítám… |
| `status.retryIn` | Nový pokus za {sec} s… | Znovu za {sec} s… |
| `player.noStation` | Vyberte stanici | Zvolte stanici |
| `empty.importList` | Importovat seznam | Importovat |
| `settings.palette.name.d` | Levandulový soumrak | Soumrak（「Levandule」在 320 仍溢出 7.5px） |
| `settings.reset.tabs`／`order` | Obnovit výchozí pořadí … | Obnovit pořadí … |
| `settings.reset.tabsDone`／`orderDone` | Výchozí pořadí obnoveno | Pořadí obnoveno |
| `settings.reset.all` | Smazat stanice a kategorie | Smazat vše |
| `backup.importFile` | Importovat seznam (soubor) | Import ze souboru（v207 改 Importovat ze souboru，見第八節） |
| `backup.copyList` | Zkopírovat seznam jako text | Kopírovat jako text |
| `import.mode.replace` | Nahradit (použít importovaný seznam) | Nahradit celý seznam |
| `tour.items.sleep.title` | Časovač vypnutí | Časovač |
| `tour.items.theme.title` | Tmavý/světlý režim | Tmavý/světlý |
| `preview.hlsNote` | Po importu vyzkoušejte v hlavním přehrávači | Po importu zkuste v přehrávači |

`faq.backup.a`、`backup.pasteHint` 的按鈕引用已同步。astra 6.3 複審（縮短後）：`settings.reset.all`、`import.mode.replace` 的建議已採用；`status.buffering`、`tour.items.sleep.title`、`preview.hlsNote`、配色名稱的建議會讓字串變長而再度截斷，未採用。

**剩餘**：`status.connecting`「Načítám…」在 320 寬的播放列溢出約 15px、`status.buffering`「Čekám…」約 7.3px（省略號截斷元素，375／390 通過）。再縮只能寫不自然的縮寫，維持現狀。2026-12-23 實測：320 寬時分類名稱加狀態文字一列只剩約 99px，分類名稱固定佔寬，狀態字級縮到 10px 仍溢出；改成截斷分類名稱可完整顯示狀態，但站長決定維持現狀。

**字型**：`styles.css` 只載入 Nunito latin 子集，沒有 latin-ext，Č、Ř、Ž、Ě、Ů 可能退回系統字型；需實機確認，要補字型需另外下載檔案。

## 六、astra 6.3 第二次確認（v204）

astra 6.3 逐項核對 479 鍵與本文件：術語、單複數（四類規則正確，17 個複數物件齊全）、第四節判斷、第五節縮短，結論為「已具上線水準」。

**已套用（v204）**
- `import.preview.hint`：語序 `se zařízení` → `zařízení se`（必改）。
- `status.sleepStopped`：Časovač zastavil přehrávání（交代停止原因）。
- `preview.err.timeout`：Přehrávání nezačalo do 10 s。
- `intro.note`：`se jejich žádostí budeme neprodleně zabývat`（未來式更自然）。

**審稿提出但未採用（理由）**
- `settingsTour.reset.body`：審稿認為「可復原」與確認框矛盾；但英文原文即寫 “it can be undone”，且確認框說明可復原一次、最近播放除外，屬英文來源措辭，不在這次翻譯範圍。若要改，需先改英文與繁中。
- `settings.reset.all`（Smazat vše）：審稿主張改 Smazat seznam；但「seznam」不含分類，且前一輪審稿正是因此要求補全，確認視窗已說明清除範圍，維持。
- `status.buffering`（Čekám…）、`aiImport.lang.any`（Vše，Bez omezení 在 320 會溢出）、`preview.hlsNote`、`settings.palette.name.d`：會變長而在 320 寬再度截斷，維持。
- `settings.palette.aria`（Vzhled）、`common.undo`（Zpět）、`settings.palette.name.b`、`import.mode.merge`、`aiImport.info.limit／inputTruncated`、prompt → zadání：偏好或與前一輪審稿相反，不影響正確性，留給母語者決定。

**文件已同步**：第四節 8 列由縮短前的舊譯文更新為上線字串（前面標注已縮短）。仍建議母語者確認第四節各詞，尤其 Čekám…、Načítám…、Soumrak、Hudba světa、Rozumím、Přidat na plochu 與 Anotace（後兩者需對照實機 iOS）。


## 七、astra 6.3 審 `empty.standalone`（v206）

- **已套用**：`v Nastavení` → `v nastavení aplikace`（中；大寫 Nastavení 可能被看成 iOS「設定」App，改指 Safari 中 LeaRadio 自己的設定）。
- **審稿提出但未採用（站長決定只修上一項）**：`Aplikace LeaRadio otevřená`（品牌詞性）、`nesdílí data s verzí v Safari`、引用「Exportovat seznam」、`použijte` → `klepněte na`。完整建議稿較原稿長約 14%。
- 需確認：母語者看 LeaRadio 的語法性別；iPhone 實機看換行。中英文「設定／Settings」同樣模糊，未改。

## 八、astra 6.3 high 審 22 題（v207）

審的是給母語者的 22 題，另掃全部 480 鍵；14 題正確、7 題建議改、1 題必改。

**已套用（11 鍵）**
| 鍵 | 改成 | 原因 |
|---|---|---|
| `tab.hint` | Přejetím doleva zobrazíte volbu „Odebrat“, doprava volbu „Přesunout“. Dlouhým stisknutím a tažením změníte pořadí. | 原句寫成滑動就直接移除；原意是顯示按鈕 |
| `import.mode.merge` | Sloučit do jednoho seznamu | 原句像會保留兩份清單 |
| `faq.backup.a` | 引用的三個按鈕名稱同步 | 與按鈕一致 |
| `group.name.placeholder` | např. Do práce | 原範例 14 字元，超過 10 字上限 |
| `manage.hint` | Klepnutím na název stanice ji upravíte. | 原句像只能改名稱 |
| `import.preview.hint`、`aiImport.note.body`、`faq.ai.a` | i bez poslechu ukázky | 可略過的是試聽，不是預覽 |
| `aiImport.info.inputTruncated` | Vstup je příliš dlouhý. Počet řádků zpracovaných od začátku: {n}. Zbytek byl přeskočen. | 補上其餘已略過 |
| `aiImport.skipped.dupBatch` | Počet přeskočených duplicitních URL v této dávce: {n} (…) | 避開數詞一致問題 |
| `backup.importFile` | Importovat ze souboru | 按鈕用不定式 |

**未採用**
- `settings.reset.tabs／order／all` 加長版、`aiImport.preview` → Zobrazit náhled：實測會多換一行（前者 320，後者 320／375／390）。
- `common.undo` → Vrátit：放得下（320 的 undoBar 高 7px），但 Apple 也用 Zpět，等母語者決定。
- `empty.standalone` 列出選單路徑、`settings.palette.aria` → Barevné schéma、`aiImport.info.limit` 拆句：現文無錯。
- `settingsTour.reset.body`：中英文同樣寫能復原，要改須三語一起改。

`Přidat na plochu` 與 `Anotace` 已對照 Apple 捷克語 iPhone 使用手冊，用詞相同；分享選單的實機畫面仍未核對。仍需母語者：`status.buffering`、`common.undo`、配色名稱、`genre.World`、prompt。
