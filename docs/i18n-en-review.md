給站長抽看的英文字串表起稿（web/i18n.js 的 en 表，批 3），每個鍵一列；備註標出術語取捨、單複數與比繁中寬很多的按鈕（寬）。

| 鍵 | 繁中 | 英文 | 備註 |
|---|---|---|---|
| `common.listSep` | 、 | ,  | 列舉分隔符改英文逗號加空白 |
| `player.play` | 播放 | Play |  |
| `player.stop` | 停止 | Stop |  |
| `status.tapToPlay` | 輕觸播放鍵開始收聽 | Tap Play to start listening | Play 首字大寫指播放鍵 |
| `import.count.stations` | {n} 台電台 | one: {n} station / other: {n} stations | 單複數 |
| `import.count.groups` | {n} 個分類 | one: {n} category / other: {n} categories | 單複數 |
| `import.count.favs` | {n} 個最愛 | one: {n} favorite / other: {n} favorites | 單複數 |
| `import.count.hidden` | {n} 個隱藏設定 | one: {n} visibility setting / other: {n} visibility settings | 單複數 |
| `import.count.descs` | {n} 則說明 | one: {n} description / other: {n} descriptions | 單複數 |
| `import.summary.added` | 將新增 {list}。 | Will add {list}. |  |
| `import.summary.addedDone` | 新增 {list} | Added {list} |  |
| `import.summary.none` | 沒有需要新增的電台或分類（內容可能已經都在清單裡）；排序等設定仍可能變更。 | No new stations or categories to add (they may already be in your list); sort order and other settings may still change. | v198 校對 |
| `import.summary.noneDone` | 沒有新增項目 | Nothing new added |  |
| `import.doneOk` | 匯入成功 | Import complete |  |
| `import.doneNone` | 匯入完成 | Import finished |  |
| `aiImport.skip.noUrl` | 找不到 https:// 網址 | No https:// URL found |  |
| `aiImport.skip.overLimit` | 超過單次上限 {max} 筆 | Over the limit of {max} per import |  |
| `aiImport.skip.source` | 來源說明 | Source note |  |
| `aiImport.skip.note` | 說明文字 | Note text |  |
| `aiImport.skip.dupBatch` | 網址重複（同批已出現） | Duplicate URL (already in this batch) |  |
| `aiImport.skip.dupExisting` | 網址重複（已在清單中） | Duplicate URL (already in your list) |  |
| `aiImport.skip.urlTooLong` | 網址太長 | URL too long |  |
| `aiImport.skip.urlFormat` | 網址格式不正確 | Invalid URL format |  |
| `aiImport.skip.urlCredentials` | 網址含帳號密碼 | URL contains a username or password |  |
| `aiImport.skip.urlPrivate` | 內網、本機或純 IP 位址不接受 | Private network, localhost, or bare IP addresses not allowed |  |
| `url.err.tooLong.label` | 網址超過 2048 字 | URL over 2048 characters |  |
| `url.err.tooLong.msg` | 網址太長（上限 2048 字）。 | URL is too long (max 2048 characters). |  |
| `url.err.format.label` | 網址格式不正確 | Invalid URL format |  |
| `url.err.format.msg` | 網址格式不正確，請貼上完整的串流網址，例如 https://example.com/stream.mp3 | Invalid URL format. Paste the full stream URL, e.g. https://example.com/stream.mp3 |  |
| `url.err.http.label` | 網址是 http://（只接受 https） | HTTP URL (HTTPS required) |  |
| `url.err.http.msg` | LeaRadio 只接受 https:// 開頭的串流網址，這個網址是 http://。請改用 https 版本，沒有的話就無法加入。 | LeaRadio only accepts stream URLs starting with https://, and this URL is http://. Use the https version instead; if there isn't one, it can't be added. | v198 校對 |
| `url.err.notHttps.label` | 網址未以 https:// 開頭 | URL must start with https:// |  |
| `url.err.notHttps.msg` | 只支援 https:// 開頭的網址。 | Only URLs starting with https:// are supported. |  |
| `url.err.playlist.label` | 網址是播放清單檔 | URL is a playlist file |  |
| `url.err.playlist.msg` | 這是播放清單檔（{ext}），不是串流本身。請打開清單檔，貼上裡面的串流網址。 | This is a playlist file ({ext}), not the stream itself. Open the playlist file and paste the stream URL inside it. |  |
| `settings.title` | 設定 | Settings |  |
| `sleep.min30` | 30 分鐘 | 30 min |  |
| `sleep.min60` | 60 分鐘 | 60 min |  |
| `sleep.min90` | 90 分鐘 | 90 min |  |
| `sleep.custom` | 自訂… | Custom… |  |
| `sleep.custom.placeholder` | 分鐘 | Minutes |  |
| `sleep.custom.aria` | 自訂分鐘數（1 至 720） | Custom minutes (1–720) | v198 校對 |
| `sleep.cancel` | 取消定時 | Cancel timer | v198 校對 |
| `common.ok` | 確定 | OK |  |
| `common.cancel` | 取消 | Cancel |  |
| `tab.nav.aria` | 電台分類 | Station categories |  |
| `tab.hint` | 左滑顯示移除，右滑顯示移動，長按拖曳排序 | Swipe left for Remove, right for Move; long-press and drag to reorder | v198 校對 |
| `empty.title` | 還沒有電台 | No stations yet |  |
| `empty.lead.html` | LeaRadio 是播放器，電台由你自己加入。新增電台需要 <code>https://</code> 開頭的串流網址；也可以匯入之前備份的清單。 | LeaRadio is a player; you add the stations yourself. Adding a station requires a stream URL starting with <code>https://</code>. You can also import a list you backed up before. |  |
| `aiImport.search` | AI 搜尋 | AI search | 術語表：AI 搜尋 → AI search |
| `empty.importList` | 清單匯入 | Import list | 寬 |
| `empty.add` | 手動新增 | Add manually | 寬 |
| `empty.importText` | 文字匯入 | Paste text | 寬；v198 校對 |
| `empty.tip.q` | 怎麼找串流網址？ | How do I find a stream URL? |  |
| `empty.tip.a.html` | 先到你想聽的電台官網，找「線上收聽」或「Listen live」頁面；有些電台會直接公布串流網址，也可以向電台詢問。網址要是 <code>https://</code> 開頭；若拿到的是 .pls、.m3u 這類播放清單檔，請打開它，貼上裡面真正的串流網址。 | Go to the official website of the station you want to hear and look for a “Listen live” page. Some stations publish their stream URL directly, or you can ask the station. The URL must start with <code>https://</code>. If you get a playlist file like .pls or .m3u, open it and paste the actual stream URL inside. |  |
| `add.button` | ＋ 新增電台 | + Add station |  |
| `intro.title` | LeaRadio：自己的網路廣播播放器 | LeaRadio: your own internet radio player |  |
| `intro.lead` | LeaRadio 是免費、免安裝的網路廣播播放器（PWA），用手機或電腦的瀏覽器就能使用，不需註冊。它只是播放器，不內建任何電台：電台由你自己新增或匯入，之後可設我的最愛、查看最近播放、使用定時停止，也能加入手機主畫面像 App 一樣開啟。 | LeaRadio is a free internet radio player (PWA) that needs no installation. It works in the browser on your phone or computer, with no sign-up. It's just a player with no built-in stations: you add or import stations yourself, then you can save stations to Favorites, find recently played ones in Recent, use the sleep timer, and add LeaRadio to your phone's Home Screen to open it like an app. | v198 校對 |
| `intro.howto` | 使用方式 | How to use |  |
| `faq.add.q` | 怎麼加入電台？ | How do I add a station? |  |
| `faq.add.a.html` | 還沒有電台時按「手動新增」，已有電台時按「＋ 新增電台」，填入名稱與串流網址。串流網址必須以 <code>https://</code> 開頭，而且要是串流本身，不是播放清單檔（.pls、.m3u 等）。可以向電台索取收聽網址，或在電台官網的收聽頁找到它。 | Tap “Add manually” if your list is empty, or “+ Add station” if you already have stations, then enter a name and stream URL. The stream URL must start with <code>https://</code> and must be the stream itself, not a playlist file (.pls, .m3u, etc.). You can ask the station for its listening URL, or find it on the listening page of the station's website. | v198 校對 |
| `faq.backup.q` | 怎麼匯入與匯出清單？ | How do I import and export my list? |  |
| `faq.backup.a` | 到「設定」的「清單備份」：「匯出清單」會產生一個檔案，內含你的電台、分類、最愛與排序；匯入時選「匯入清單（檔案）」或「貼上文字匯入」，先預覽，再選「合併」或「取代」，匯入後也能復原一次。檔案只在你的裝置上處理，不會上傳。檔案內含你加入的串流網址，分享前請確認。 | Go to “List backup” in “Settings”: “Export list” creates a file with your stations, categories, favorites, and order. To import, choose “Import list (file)” or “Paste text to import”, preview the list, then choose “Merge” or “Replace”; you can undo once after importing. Files are processed only on your device and are never uploaded. The file contains the stream URLs you added, so check before sharing it. | v198 校對 |
| `faq.ai.q` | 怎麼用 AI 找電台？ | How do I find stations with AI? |  |
| `faq.ai.a` | 到「設定」的「AI 搜尋」：輸入想找的電台，選填語言、地區、類型，複製產生的提示詞貼給任何 AI（ChatGPT、Claude、Gemini 等），再把 AI 回覆的清單貼回來，預覽後匯入。AI 可能給出過期或錯誤的網址，請試聽確認。AI 匯入不接受 IP 位址網址，以及常見的本機或內網主機名稱；無法擋解析到內網的網域或轉址。按預覽清單裡的 ▶ 會從你的裝置連到該網址，也可以不試聽直接匯入。LeaRadio 只在你的裝置上產生提示詞與解析清單；你貼給 AI 的內容由該 AI 服務處理。 | Go to “AI search” in “Settings”: enter the stations you're looking for, optionally choose language, region, and genre, copy the generated prompt and paste it into any AI (ChatGPT, Claude, Gemini, etc.), then paste the AI's list back, preview, and import. AI may give outdated or wrong URLs, so check that the streams play. AI import rejects URLs that use IP addresses or common local or private host names. It can't block redirects, or domains that resolve to private networks. Tapping ▶ in the preview connects your device to that URL; you can also import without previewing. LeaRadio generates the prompt and processes the list on your device; anything you paste into an AI chat is handled by that service. | v198 校對 |
| `faq.settings.q` | 設定裡各項是做什麼的？ | What does each setting do? |  |
| `faq.settings.a` | 「語言」：點設定上方的地球圖示切換介面語言，切換後會重新載入頁面並停止播放。「顯示分類」：決定首頁要顯示哪些分類，也能新增、編輯或刪除分類；關掉的分類，電台不會被刪除。「電台管理」：點電台名稱即可編輯，也能隱藏或移除電台；隱藏隨時能再打開，移除後可立即復原。「加入主畫面」：把 LeaRadio 放到手機主畫面，像 App 一樣開啟。「AI 搜尋」：輸入主題，複製提示詞貼到 AI 對話中，再把回覆貼回來，預覽後匯入；分類可以自己新增。「重設」：恢復預設排序，或一次清空所有電台與分類；清空前會確認，清空後可復原清單，但無法復原最近播放。「清單備份」：把電台清單匯出成檔案備份，或從檔案、貼上的文字匯入，換手機或重裝時用。第一次打開設定時會有逐項說明；點下方的「重新導覽」可重看功能導覽，下次打開設定時也會再顯示逐項說明。 | “Language”: tap the globe at the top of Settings to change the app language; this reloads the page and stops playback. “Show categories”: choose which categories appear on the main screen, and add, edit, or delete categories; turning off a category doesn't delete its stations. “Manage stations”: tap a station name to edit it, or hide or remove stations; hidden stations can be shown again anytime, and a removal can be undone right away. “Add to Home Screen”: put LeaRadio on your phone's Home Screen and open it like an app. “AI search”: enter a topic, copy the prompt and paste it into an AI chat, then paste the reply back to preview and import; you can add your own categories. “Reset”: restore the default order, or clear all stations and categories at once; you'll be asked to confirm, and you can restore your list afterwards, but not your recent history. “List backup”: export your station list to a file as a backup, or import from a file or pasted text. This is useful when switching phones or reinstalling. The first time you open Settings, a step-by-step guide explains each item. Tap “Replay tour” below to replay the feature tour; the settings guide will also appear again the next time you open Settings. | 首頁用 main screen，避免與手機 Home Screen 混淆；v198 校對 |
| `faq.home.q` | 怎麼加到手機主畫面？ | How do I add it to my phone's Home Screen? |  |
| `faq.home.a` | iPhone 在 Safari 點分享按鈕，選「加入主畫面」；Android 在 Chrome 選單選「安裝應用程式」或「加到主畫面」。App 內設定也有教學。 | On iPhone, tap the Share button in Safari and choose “Add to Home Screen”. On Android, open the Chrome menu and choose “Install app” or “Add to Home screen”. You'll also find instructions in the app's Settings. | Android Chrome 英文選單為 Install app／Add to Home screen（小寫 s）；v198 校對 |
| `faq.silent.q` | 為什麼有時候電台沒聲音？ | Why is a station sometimes silent? |  |
| `faq.silent.a` | 串流由各電台或其營運單位提供，可能因維護、換網址或地區限制而中斷。請重新點選、確認網址是否仍有效，持續無聲時可用 App 內的意見回饋通知我們。 | Streams are provided by each station or its operator and may go down due to maintenance, URL changes, or regional restrictions. Tap the station again and check that the URL still works; if it stays silent, let us know through the feedback form in the app. |  |
| `faq.iosLock.q` | iPhone 鎖定畫面暫停後按播放沒反應？ | Why doesn't Play work after pausing on the iPhone Lock Screen? |  |
| `faq.iosLock.a` | 這是已知問題：在 iPhone 的鎖定畫面按「暫停」，等幾分鐘後再按「播放」，有時沒有反應，播放器也可能從鎖定畫面消失。原因是 iOS 會凍結沒有聲音輸出的網頁，屬於系統限制，目前沒有解決方案。短時間內暫停通常可以正常恢復；若沒反應，請回到 LeaRadio 重新點選電台播放。如果你知道可行的解法，歡迎透過 App 內「聯絡與留言」告訴我們。 | This is a known issue: if you tap “Pause” on the iPhone Lock Screen and wait a few minutes before tapping “Play”, sometimes nothing happens, and the player may disappear from the Lock Screen. iOS freezes web pages that aren't playing audio; this is a system limitation with no fix for now. Short pauses usually resume fine; if not, go back to LeaRadio and tap the station again. If you know a workaround, please tell us via “Contact & feedback” in the app. | 連結標題 Contact & feedback |
| `faq.privacy.q` | 會收集我的資料嗎？ | Do you collect my data? |  |
| `faq.privacy.a.html` | 不使用廣告，不做個人追蹤，也不建立個人檔案。你的電台清單與收聽設定（我的最愛、配色等）儲存在你的裝置上。本站使用 Cloudflare Web Analytics 取得匿名的頁面瀏覽與效能統計（如瀏覽次數、載入時間、大概的瀏覽器與地區），用來了解網站是否有人使用；來自歐盟的訪客不納入統計。只有在你送出意見回饋時，才會保存你的姓名、Email、留言內容，以及協助排查問題的裝置與版本資訊、部分設定和目前電台，詳見<a href="/privacy/">隱私說明</a>。 | No ads, no personal tracking, and no personal profiles. Your station list and listening settings (favorites, theme, etc.) are stored on your device. This site uses Cloudflare Web Analytics for anonymous page view and performance stats (such as view counts, load times, and approximate browser and region) to see whether the site is being used; visitors from the EU are excluded. Only when you send feedback do we keep your name, email, and message, along with troubleshooting info about your device and app version, some settings, and the current station. See the <a href="/privacy/">Privacy notice</a>. | v198 校對 |
| `intro.note` | LeaRadio 是播放器，不提供、不儲存、不錄製任何電台或廣播內容。電台由使用者自行加入，其名稱、標誌與節目內容之權利屬原權利人所有，本站與任何電台無隸屬、授權或代言關係。權利人如希望調整或移除相關資訊，請透過 App 內的意見回饋表單聯絡，我們會儘速處理。 | LeaRadio is a player; it does not provide, store, or record any station or broadcast content. Stations are added by users, and the rights to their names, logos, and programs belong to their respective owners. This site is not affiliated with, licensed by, or endorsed by any station. Rights holders who want related information changed or removed can contact us through the feedback form in the app, and we'll handle it promptly. | v198 校對 |
| `settings.restartTour` | 重新導覽 | Replay tour | 重新導覽 → Replay tour；寬 |
| `common.close` | 關閉 | Close |  |
| `player.prev` | 上一台 | Previous station |  |
| `player.next` | 下一台 | Next station |  |
| `common.undo` | 復原 | Undo | 術語表：復原 → Undo |
| `feedback.title` | 聯絡與留言 | Contact & feedback | 標題統一 Sentence case |
| `about.title` | 版權說明 | Copyright & credits | 「版權說明」實際含字體、元件授權；標題統一 Sentence case |
| `about.intro.aria` | 關於 LeaRadio | About LeaRadio |  |
| `settings.palette.aria` | 配色 | Theme | 術語表：配色 → Theme |
| `settings.palette.name.a` | 暖紙奶茶 | Warm Latte | 批 4 縮短（原 Warm Paper Latte，360px 配色列超出視窗）；顏色名意譯（術語表） |
| `settings.palette.name.b` | 海鹽灰藍 | Sea Salt Blue | 顏色名意譯 |
| `settings.palette.name.c` | 薄荷森林 | Mint Forest | 顏色名意譯 |
| `settings.palette.name.d` | 暮色薰衣草 | Dusk Lavender | 顏色名意譯 |
| `settings.engine.native` | Safari 原生（建議） | Safari native (recommended) | Safari 是產品名不譯 |
| `settings.engine.hlsjs` | hls.js（實驗） | hls.js (experimental) |  |
| `settings.watchdog` | 卡住偵測（15 秒沒前進就重連） | Stall detection (reconnect after 15 s without progress) |  |
| `settings.groups` | 顯示分類 | Show categories | 寬 |
| `settings.manage` | 電台管理 | Manage stations | 寬 |
| `settings.install` | 加入主畫面 | Add to Home Screen | 術語表：Add to Home Screen（iOS 原文）；寬 |
| `settings.reset` | 重設 | Reset |  |
| `settings.backup` | 清單備份 | List backup | 術語表：清單備份 → List backup；寬 |
| `settings.reset.all` | 清空電台與分類 | Clear stations and categories | 寬 |
| `backup.export` | 匯出清單 | Export list | 寬 |
| `backup.importFile` | 匯入清單（檔案） | Import list (file) |  |
| `backup.copyList` | 複製清單文字 | Copy list as text | v198 校對 |
| `backup.importText` | 貼上文字匯入 | Paste text to import | 寬 |
| `backup.undoImport` | 復原上次匯入或清空 | Undo last import or clear | v198 校對 |
| `settings.uninstallHint` | 已安裝為應用程式。要移除時，點視窗右上角「⋮」→「解除安裝 LeaRadio」，或到系統的「應用程式」清單解除安裝。 | Installed as an app. To remove it, click “⋮” at the top right of the window → “Uninstall LeaRadio”, or uninstall it from your system's app list. |  |
| `settings.diag` | 即時診斷 | Live diagnostics | 寬 |
| `settings.log` | 事件記錄 | Event log |  |
| `settings.log.copy` | 複製記錄 | Copy log |  |
| `settings.log.clear` | 清除記錄 | Clear log |  |
| `feedback.hint` | 有問題或建議都歡迎留言。姓名與 email 只用於回覆，留言保存一年。 | Questions and suggestions are welcome. Your name and email are used only to reply; messages are kept for one year. |  |
| `common.done` | 完成 | Done |  |
| `about.stations.title` | 電台 | Stations |  |
| `about.stations.body` | LeaRadio 是播放器，不提供、不推薦、不儲存任何電台或廣播內容。電台由使用者自行加入，其名稱、節目與商標屬各自的權利人；本站與任何電台無隸屬、授權或代言關係。 | LeaRadio is a player; it does not provide, recommend, or store any station or broadcast content. Stations are added by users, and their names, programs, and trademarks belong to their respective owners. This site is not affiliated with, licensed by, or endorsed by any station. | v198 校對 |
| `about.privacy.title` | 隱私 | Privacy |  |
| `about.privacy.body.html` | 你的電台清單與收聽設定（我的最愛、配色、版面等）儲存在你的裝置上。本站不使用廣告，也不做個人追蹤；僅以 Cloudflare Web Analytics 取得匿名的頁面瀏覽與效能統計，用來了解網站是否有人使用，來自歐盟的訪客不納入統計。若你送出留言，會保存姓名、Email、留言內容，以及協助排查問題的裝置與版本資訊和部分設定（如瀏覽器、瀏覽器視窗大小、語言、國家／地區、配色、深淺色模式與版面、目前電台與分類）；你的 IP 位址不會原樣儲存，只保存打亂處理後的代碼，用來防止濫發。這些資料只用於回覆、改善本站與防止濫用，不提供給第三方，保存一年後自動刪除。如需提前刪除，請再留言告知。完整說明見<a href="/privacy/" target="_blank" rel="noopener">隱私說明</a>。 | Your station list and listening settings (favorites, theme, layout, etc.) are stored on your device. This site has no ads and no personal tracking; it only uses Cloudflare Web Analytics for anonymous page view and performance stats to see whether the site is being used, and visitors from the EU are excluded. If you send a message, we keep your name, email, message, and troubleshooting info about your device and app version, plus some settings (such as browser, browser window size, language, country/region, theme, light/dark mode, layout, current station and category); we don't store your IP address as is, only a scrambled code of it, used to prevent spam. This data is used only to reply, improve the site, and prevent abuse, is never shared with third parties, and is deleted automatically after one year. To have it deleted sooner, send another message. Full details in the <a href="/privacy/" target="_blank" rel="noopener">Privacy notice</a>. | v198 校對；v200 改 IP 說法 |
| `about.fonts.title` | 字體 | Fonts |  |
| `about.fonts.body` | 英數字使用 Nunito（Copyright 2014 The Nunito Project Authors），依 SIL Open Font License 1.1 授權使用。中文使用裝置內建字體。 | Latin letters and numbers use Nunito (Copyright 2014 The Nunito Project Authors), licensed under the SIL Open Font License 1.1. Chinese text uses the device's built-in fonts. | Chinese text 保留說明中文字體來源 |
| `about.components.title` | 程式元件 | Components |  |
| `about.components.body` | HLS 播放使用 hls.js，依 Apache License 2.0 授權。 | HLS playback uses hls.js, licensed under the Apache License 2.0. |  |
| `install.share.aria` | 分享 | Share |  |
| `install.hint.tapShare` | 點擊分享 | Tap Share |  |
| `install.hint.addHome` | 加入主畫面 | Add to Home Screen |  |
| `install.step1.title.html` | <b>1</b>點 Safari 的「分享」 | <b>1</b>Tap “Share” in Safari |  |
| `install.step1.svg.aria` | Safari 工具列範例，分享圖示（方框加向上箭頭）被標示 | Example Safari toolbar with the Share icon (a square with an up arrow) highlighted |  |
| `install.step1.sub` | 位置依機型與版本而異，常在底部或網址列旁。找不到時，點「⋯」再選「分享」。 | Its location varies by model and version, often at the bottom or next to the address bar. If you can't find it, tap “⋯” and then “Share”. |  |
| `install.step2.title.html` | <b>2</b>往上滑，點「加入主畫面」 | <b>2</b>Swipe up and tap “Add to Home Screen” |  |
| `install.step2.svg.aria` | 分享選單，「加入主畫面」這一列被標示 | Share menu with the “Add to Home Screen” row highlighted |  |
| `install.mock.find` | 在網頁中尋找 | Find on Page | iOS 分享選單原文 |
| `install.mock.mark` | 標示 | Markup | iOS 分享選單原文（Markup） |
| `install.mock.addHome` | 加入主畫面 | Add to Home Screen |  |
| `install.mock.cancel` | 取消 | Cancel |  |
| `install.step2.sub` | 選單很長，找不到時往上滑；若只顯示一部分，點「檢視較多」。 | The menu is long; swipe up if you can't find it. If only part is shown, tap “View More”. | 「檢視較多」對應 iOS 英文 View More，依 iOS 版本可能不同 |
| `install.step3.title.html` | <b>3</b>點右上角的「加入」 | <b>3</b>Tap “Add” at the top right |  |
| `install.step3.svg.aria` | 「加入主畫面」視窗，右上角的「加入」按鈕已標示 | Add to Home Screen sheet with the Add button at the top right highlighted | v198 校對 |
| `install.mock.add` | 加入 | Add |  |
| `install.step3.sub` | 完成後，主畫面會出現 LeaRadio 圖示。 | When done, the LeaRadio icon appears on your Home Screen. |  |
| `install.other` | 請從瀏覽器選單選「安裝」或「加入主畫面」。如果找不到這些選項，可改用其他瀏覽器試試。 | Choose “Install” or “Add to Home Screen” from the browser menu. If neither option appears, try another browser. | v198 校對 |
| `group.pick.hint` | 關閉的分類不顯示，電台不會被刪除。 | Categories turned off aren't shown; their stations aren't deleted. |  |
| `group.add` | ＋ 新增分類 | + Add category |  |
| `group.name.placeholder` | 例如：通勤 | e.g. Commute |  |
| `common.icon` | 圖示 | Icon |  |
| `common.delete` | 刪除 | Delete |  |
| `common.save` | 儲存 | Save |  |
| `manage.hint` | 點名稱編輯電台，用開關顯示或隱藏 | Tap a name to edit. Use the switch to show or hide a station. | v198 校對 |
| `add.title` | 新增電台 | Add station |  |
| `add.name.placeholder` | 例如：我的電台 | e.g. My station |  |
| `add.desc.placeholder` | 例如：經典搖滾 | e.g. Classic rock |  |
| `common.next` | 下一步 | Next |  |
| `aiImport.step1.title` | 輸入想找的電台 | Describe the stations | 批 4 縮短（原 Enter the stations you want） |
| `aiImport.query.placeholder` | 例如：台灣的爵士電台 | e.g. Jazz stations in Taiwan |  |
| `aiImport.query.aria` | 想找什麼電台（最多 100 字） | Stations to look for (max 100 characters) |  |
| `aiImport.step2.title` | 複製提示詞，貼給 AI | Copy the prompt | 批 4 縮短（原 Copy the prompt and paste it into an AI）；v198 校對 |
| `aiImport.step2.sub` | 貼到 ChatGPT、Claude、Gemini 等任何 AI 對話。 | Paste it into any AI chat, such as ChatGPT, Claude, or Gemini. |  |
| `aiImport.copyPrompt` | 複製提示詞 | Copy prompt |  |
| `aiImport.promptView` | 看提示詞內容 | View prompt |  |
| `aiImport.prompt.aria` | 提示詞 | Prompt |  |
| `aiImport.prompt.placeholder` | 請先輸入想找的電台 | Describe the stations first | v198 校對 |
| `aiImport.step3.title` | 貼上 AI 的回覆 | Paste the AI's reply |  |
| `aiImport.paste.placeholder` | 電台名稱 \| https://串流網址 | Station name \| https://stream-url |  |
| `aiImport.warn` | AI 提供的網址可能已失效或有誤，請試聽確認。 | AI-generated URLs may be outdated or incorrect. Check that the streams play. | v198 校對 |
| `aiImport.note.title` | 注意事項 | Notes |  |
| `aiImport.note.body` | 把提示詞貼給任何 AI（ChatGPT、Claude、Gemini 等），再把 AI 回覆的清單貼回這裡匯入。AI 可能給出過期或錯誤的網址，請試聽確認。AI 匯入不接受 IP 位址網址，以及常見的本機或內網主機名稱；無法擋解析到內網的網域或轉址。按預覽清單裡的 ▶ 會從你的裝置連到該網址，也可以不試聽直接匯入。 | Paste the prompt into any AI (ChatGPT, Claude, Gemini, etc.), then paste the AI's list back here to import. AI may give outdated or wrong URLs, so check that the streams play. AI import rejects URLs that use IP addresses or common local or private host names. It can't block redirects, or domains that resolve to private networks. Tapping ▶ in the preview connects your device to that URL; you can also import without previewing. | v198 校對 |
| `aiImport.preview` | 預覽匯入 | Preview | 批 4 縮短（原 Preview import，360px 換行） |
| `import.title` | 匯入清單 | Import list |  |
| `import.mode.merge` | 合併（保留現有，加入匯入的內容） | Merge (keep both lists) | 批 4 縮短（原 Merge (keep current list, add imported items)）；術語表：合併 → Merge；v198 校對 |
| `import.mode.replace` | 取代（換成匯入的內容） | Replace (use the imported list) | 批 4 縮短（原 Replace (switch to imported content)）；術語表：取代 → Replace |
| `import.catName.placeholder` | 例如：爵士 | e.g. Jazz |  |
| `import.list.title` | 匯入預覽 | Import preview | v198 校對 |
| `import.preview.hint` | 點 ▶ 會停止目前播放，並從你的裝置連到該網址試聽；試聽失敗會取消勾選（可重新勾選）。不點也可以直接匯入。 | Tapping ▶ stops playback and connects your device to that URL to preview it. Failed streams are unchecked (you can check them again). You can also import without previewing. | v198 校對 |
| `import.go` | 匯入 | Import |  |
| `group.uncat` | 未分類 | Uncategorized |  |
| `status.loadingEngine` | 載入播放引擎… | Loading player engine… |  |
| `status.connecting` | 連線中… | Loading… | 批 4 縮短（原 Connecting…，360px 狀態列放不下；預覽列共用） |
| `status.idleTimeout` | 已閒置逾時，請手動播放 | Idle timeout. Tap Play to resume |  |
| `status.retryIn` | 連線中斷，{sec} 秒後重試… | Retrying in {sec}s… | 批 4 縮短（原 Connection lost. Retrying in {sec} s…）；用 s 縮寫避開單複數 |
| `status.sleepStopped` | 定時停止，已停止播放 | Sleep timer ended. Playback stopped |  |
| `status.addFirst` | 請先新增或顯示電台 | Add or show a station first | v198 校對 |
| `status.stopped` | 已停止 | Stopped |  |
| `status.playing` | 播放中 | Playing |  |
| `status.buffering` | 緩衝中… | Buffering… |  |
| `status.paused` | 已暫停，輕觸播放繼續 | Paused. Tap Play to continue |  |
| `status.offline` | 離線中，等待網路… | Offline… | 批 4 縮短（原 Offline. Waiting for network…） |
| `sleep.aria` | 定時停止 | Sleep timer | 術語表：睡眠定時 → Sleep timer（繁中原文為「定時停止」） |
| `sleep.armedAria` | 定時停止（剩餘 {min} 分鐘） | Sleep timer ({min} min left) | 用 min 縮寫避開單複數 |
| `sleep.info` | 剩餘 {min} 分鐘・{time} 停止 | {min} min left · stops at {time} | 用 min 縮寫避開單複數 |
| `station.moved` | 已把「{name}」移到{group} | Moved “{name}” to {group} |  |
| `station.moveTitle` | 把「{name}」移到… | Move “{name}” to… |  |
| `station.current.html` | <em>目前</em> | <em>Current</em> | 移動選單標示目前所在分類，用 Current |
| `station.remove` | 移除 | Remove |  |
| `station.move` | 移動 | Move |  |
| `station.unfav` | 從我的最愛移除 | Remove from Favorites |  |
| `station.fav` | 加入我的最愛 | Add to Favorites |  |
| `confirm.yes` | 好 | OK |  |
| `tab.layoutToH` | 切換為橫排分類 | Switch to horizontal categories | v198 校對 |
| `tab.layoutToV` | 切換為直排分類 | Switch to vertical categories | v198 校對 |
| `player.noStation` | 尚未選擇電台 | Pick a station | 批 4 縮短（原 No station selected） |
| `tab.fav` | 最愛 | Favorites | 術語表：最愛 → Favorites；寬 |
| `tab.recent` | 最近 | Recent | 術語表：最近播放 → Recent |
| `tab.collapse` | 收起分類 | Collapse categories |  |
| `tab.more` | 顯示更多分類 | Show more categories |  |
| `empty.fav.none` | 目前沒有顯示的最愛。點電台右邊的星星即可加入。 | No visible favorites. Tap the star next to a station to add it here. | v198 校對 |
| `empty.fav.allHidden` | 目前沒有顯示的電台。到設定的「電台管理」可以重新顯示。 | No stations to show. You can show them again in “Manage stations” in Settings. |  |
| `empty.recent` | 播放過的電台會出現在這裡 | Stations you've played will appear here |  |
| `theme.toLight` | 切換為淺色 | Switch to light mode |  |
| `theme.toDark` | 切換為深色 | Switch to dark mode |  |
| `install.note.inApp` | 你正在用內建瀏覽器開啟，請先複製網址，改用 Safari 開啟再操作。 | You're in an in-app browser. Copy the URL and open it in Safari first. |  |
| `install.note.safari` | 建議用 Safari 開啟，步驟最簡單。 | Open in Safari for the simplest steps. |  |
| `install.copied` | 已複製 | Copied |  |
| `install.copyUrl` | 複製網址 | Copy URL |  |
| `feedback.send` | 送出 | Send |  |
| `feedback.sending` | 送出中… | Sending… |  |
| `feedback.err.name` | 請輸入姓名 | Please enter your name |  |
| `feedback.err.email` | 請輸入正確的 email | Please enter a valid email |  |
| `feedback.err.short` | 留言至少 5 個字 | Message must be at least 5 characters |  |
| `feedback.err.verifying` | 正在驗證你是真人，請稍候幾秒再按送出 | Verifying you're human. Wait a few seconds, then tap Send |  |
| `feedback.err.rateIp` | 留言太頻繁，請稍後再試 | Too many messages. Please try again later |  |
| `feedback.err.rateGlobal` | 今天的留言額度暫時用完了，請晚點再試，造成不便請見諒。 | Today's message quota is used up. Please try again later. Sorry for the inconvenience. |  |
| `feedback.err.format` | 內容格式不正確，請檢查後再送出 | Invalid content format. Please check and send again |  |
| `feedback.err.captcha` | 驗證未通過，請再按一次送出 | Verification failed. Please tap Send again |  |
| `feedback.err.captchaDown` | 驗證服務暫時無法使用，請稍後再試 | Verification service is unavailable. Please try again later |  |
| `feedback.err.failed` | 送出失敗，請稍後再試 | Couldn't send. Please try again later |  |
| `feedback.err.network` | 送出失敗，請檢查網路後再試 | Couldn't send. Check your connection and try again |  |
| `feedback.done.before` | 已收到你的留言，編號 | Message received. Reference number: | 後接編號（<b>，前有空白）再接 feedback.done.after：…number: 123. Thank you! |
| `feedback.done.after` | 。謝謝你！ | . Thank you! |  |
| `about.version` | 版本 {ver} | Version {ver} |  |
| `migrate.corrupt` | 電台清單資料損毀，無法升級。請聯絡站長協助處理。 | Station list data is corrupted and can't be upgraded. Please contact the site owner for help. | v198 校對 |
| `station.removed` | 已移除「{name}」 | Removed “{name}” |  |
| `manage.showAria` | 顯示 {name} | Show {name} |  |
| `manage.empty` | 還沒有電台。 | No stations yet. |  |
| `settings.reset.tabs` | 恢復預設分頁順序 | Reset tab order | 縮短：Reset 即恢復預設 |
| `settings.reset.tabsDone` | 已恢復預設順序 | Default order restored |  |
| `settings.reset.order` | 恢復預設電台順序 | Reset station order | 縮短：Reset 即恢復預設；寬 |
| `settings.reset.orderDone` | 已恢復預設電台順序 | Default order restored | 批 4 縮短（原 Default station order restored） |
| `settings.reset.all.confirmTitle` | 清空電台與分類？ | Clear stations and categories? |  |
| `settings.reset.all.confirmBody1` | 將移除全部電台（{n} 台）與分類（{m} 個），並清除最愛、最近播放、隱藏與排序設定；配色與版面不變。 | This removes all stations ({n}) and categories ({m}) and clears favorites, recent history, visibility, and order settings. Theme and layout stay the same. | {n}/{m} 放括號避開單複數；v198 校對 |
| `settings.reset.all.confirmBody2` | 清空後可復原一次：按提示上的「復原」，或在下次匯入或清空前到「清單備份」復原。最近播放無法復原。要繼續嗎？ | You can undo once: from the notice, or from “List backup” before your next import or clear. Recent history can't be restored. Continue? | v198 校對 |
| `settings.reset.all.confirmBtn` | 清空 | Clear |  |
| `settings.reset.all.failTitle` | 清空失敗 | Couldn't clear |  |
| `settings.reset.all.failBody` | 可能是瀏覽器儲存空間不足。已全部回復，清單沒有改變。 | Browser storage may be full. Everything was restored; your list hasn't changed. |  |
| `settings.reset.all.doneTitle` | 清空完成 | Cleared | v198 校對 |
| `settings.reset.all.doneBody` | 已移除 {n} 台電台、{m} 個分類 | Removed stations: {n}, categories: {m} | 用「項目: 數字」避開單複數 |
| `group.pick.empty` | 還沒有分類。點下方「新增分類」建立。 | No categories yet. Tap “Add category” below to create one. |  |
| `common.edit` | 編輯 | Edit |  |
| `group.cg.editTitle` | 編輯分類 | Edit category |  |
| `group.cg.addTitle` | 新增分類 | Add category |  |
| `group.deleteTitle` | 刪除「{name}」？ | Delete “{name}”? |  |
| `group.deleteBody` | 裡面的電台不會消失，會移到「未分類」。 | Its stations won't disappear; they'll move to “Uncategorized”. |  |
| `group.autoShown` | 已顯示「{name}」分類 | Now showing the “{name}” category |  |
| `add.err.dup` | 這個網址已經在清單裡了（{name}）。 | This URL is already in your list ({name}). |  |
| `add.err.noName` | 請輸入電台名稱。 | Enter a station name. |  |
| `migrate.failed` | 資料升級沒有完成（可能是儲存空間不足），原資料沒有改動；重新開啟後會再試一次。 | Data upgrade didn't finish (storage may be full). Your original data is unchanged; it will try again next time you open the app. |  |
| `import.err.empty` | 內容是空的。 | The content is empty. |  |
| `import.err.tooBig` | 清單超過 4 MB，無法匯入。請縮小清單後再試。 | The list exceeds the 4 MB limit. Reduce its size and try again. | v198 校對 |
| `import.err.notJson` | 這不是有效的 JSON 內容。 | This isn't valid JSON. |  |
| `import.err.format` | 格式不正確，不是 LeaRadio 的電台清單。 | Invalid format. This isn't a LeaRadio station list. |  |
| `import.err.notList` | 這不是 LeaRadio 匯出的電台清單。 | This isn't a station list exported from LeaRadio. |  |
| `import.err.version` | 版本資訊不正確。 | Invalid version info. |  |
| `import.err.newer` | 這份清單來自較新的版本，請先更新 App 再匯入。 | This list is from a newer version. Update the app before importing. | v198 校對 |
| `import.err.read` | 讀取檔案失敗。 | Couldn't read the file. |  |
| `import.err.write` | 寫入失敗（可能是瀏覽器儲存空間不足）。已全部回復，目前的清單沒有改變。 | Couldn't save (browser storage may be full). Everything was restored; your current list hasn't changed. |  |
| `import.reason.groupData` | 分類資料格式不正確 | Invalid category data |  |
| `import.reason.groupId` | 分類 id 格式不合 | Invalid category ID | v198 校對 |
| `import.reason.groupIdDup` | 分類 id 重複 | Duplicate category ID | v198 校對 |
| `import.reason.groupNoName` | 分類名稱是空的 | Category name is empty |  |
| `import.reason.stationData` | 電台資料格式不正確 | Invalid station data |  |
| `import.reason.stationId` | 電台 id 格式不合 | Invalid station ID | v198 校對 |
| `import.reason.stationIdDup` | 電台 id 重複 | Duplicate station ID | v198 校對 |
| `import.reason.stationName` | 電台名稱是空的或超過 80 字 | Station name is empty or over 80 characters |  |
| `import.reason.urlDupFile` | 網址在匯入清單中重複 | Duplicate URL in the imported list | v198 校對 |
| `import.reason.urlExists` | 網址已在清單中 | URL already in your list |  |
| `import.reason.deadRef` | 指向不存在電台的設定 | Settings for stations that don't exist |  |
| `backup.note` | 備份含有你新增的串流網址，請妥善保管 | This backup contains your stream URLs. Keep it safe | v198 校對 |
| `backup.skipNote` | （有 {n} 台網址不符規則，未匯出） | one:  ({n} station with an invalid URL was not exported) / other:  ({n} stations with invalid URLs were not exported) | 單複數；開頭空白：直接接在 backup.note 之後 |
| `backup.fileName` | learadio-清單-{y}{m}{d}.json | learadio-list-{y}{m}{d}.json | 檔名中文「清單」改 list |
| `backup.exportDone` | 匯出完成 | Export complete |  |
| `backup.copyDone` | 複製完成 | Copied |  |
| `backup.copyTitle` | 複製清單文字 | Copy list text |  |
| `backup.copyHint` | 無法自動複製。請長按文字框全選後複製，再貼到備忘錄或訊息自行保存。{note}。{skip} | Couldn't copy automatically. Long-press the text box, select all, and copy, then paste it into Notes or a message to keep it. {note}.{skip} | {skip} 自帶開頭空白，故 {note}. 後不加空白 |
| `backup.pasteHint` | 把之前用「複製清單文字」取得的文字，或匯出檔的內容貼到下面。 | Paste the text from “Copy list as text” or the contents of an exported file below. | v198 校對 |
| `backup.undoDone` | 復原完成 | Undo complete |  |
| `backup.undoDoneBody` | 已還原到上次匯入或清空前的清單 | Restored the list from before the last import or clear | v198 校對 |
| `import.remove.more` | {names} 等 {n} 台 | {names} and others ({n} total) | {n} 是總數，用 total 避開單複數 |
| `import.remove.named` | 將移除 {names}（共 {n} 台電台、{g} 個分類、{f} 個最愛）。 | Will remove {names} — stations: {n}, categories: {g}, favorites: {f}. | 用「項目: 數字」避開單複數；改破折號避免與 import.remove.more 括號重疊 |
| `import.remove.counts` | 將移除 {n} 台電台、{g} 個分類、{f} 個最愛。 | Will remove stations: {n}, categories: {g}, favorites: {f}. | 用「項目: 數字」避開單複數 |
| `import.remove.undoNote` | 匯入後可以復原一次（直到下次匯入或清空）。 |  You can undo once after importing (until your next import or clear). | 開頭空白：直接接在 import.remove.* 句點之後；v198 校對 |
| `import.skipped.summary` | 略過 {n} 項（點開看原因） | one: Skipped {n} item (see why) / other: Skipped {n} items (see why) | 單複數；批 4 縮短，與 aiImport.skipped.summary 一致 |
| `import.skipped.line` | {reason}：{n} 項 | {reason}: {n} |  |
| `import.skipped.names` | （{names}） |  ({names}) | 全形括號改半形，前加空白 |
| `import.unchecked` | ；已取消勾選 {n} 筆，不匯入。 | one:  {n} unchecked item won't be imported. / other:  {n} unchecked items won't be imported. | 單複數；開頭空白：app.js 只去掉中文「。」，英文句點保留後接此句 |
| `import.replace.confirmTitle` | 取代現有清單？ | Replace current list? |  |
| `import.replace.confirmNote` | 匯入後可以復原一次（直到下次匯入或清空）。要繼續嗎？ |  You can undo once after importing (until your next import or clear). Continue? | 開頭空白：直接接在 import.remove.* 句點之後；v198 校對 |
| `import.replace.confirmBtn` | 取代 | Replace |  |
| `preview.playAria` | 試聽 {name} | Preview {name} |  |
| `preview.stopAria` | 停止試聽 {name} | Stop preview of {name} |  |
| `preview.importAria` | 匯入 {name} | Import {name} |  |
| `preview.failed` | 試聽失敗：{why} | Playback failed: {why} | v198 校對 |
| `preview.err.timeout` | 逾時（10 秒沒有開始播放） | Timed out (didn't start within 10 s) |  |
| `preview.err.notAllowed` | 瀏覽器不允許播放 | Browser didn't allow playback |  |
| `preview.err.play` | 無法播放 | Can't play |  |
| `preview.err.connect` | 無法連線或格式不支援 | Can't connect or format not supported |  |
| `preview.keep` |  · 保留現有電台 |  · Keeps existing station | 保留開頭空白與 · |
| `preview.blocked` | 不可試聽 | Can't preview | 寬 |
| `preview.hlsNote` | 此網址需要主播放器才能試聽，匯入後再試 | Try it in the main player after importing | 批 4 縮短（原 This URL needs the main player to preview; try it after importing） |
| `preview.more` | 顯示更多（還有 {n} 筆） | Show more ({n} left) | 用 left 避開單複數 |
| `aiImport.lang.any` | 不限 | Any |  |
| `aiImport.copied` | 已複製，請貼到 AI 對話中。 | Copied. Paste it into an AI chat. | v198 校對 |
| `aiImport.copyFailed` | 無法自動複製，已選取提示詞，請長按後選「拷貝」。 | Couldn't copy automatically. The prompt is selected; long-press and choose “Copy”. |  |
| `aiImport.pasteFirst` | 請先貼上 AI 的回覆。 | Paste the AI's reply first. |  |
| `aiImport.cat.none` | 不指定（未分類） | None (Uncategorized) |  |
| `aiImport.cat.new` | 新增分類… | New category… |  |
| `aiImport.info.inputTruncated` | 輸入太長，只處理前 {n} 行。 | one: Input too long; only the first {n} line was processed.  / other: Input too long; only the first {n} lines were processed.  | 單複數；結尾空白：impAiNote 以空字串串接多句 |
| `aiImport.info.limit` | 最多匯入 {max} 筆新電台（與現有電台相同的不占名額），其餘略過。 | Up to {max} new stations can be imported (ones already in your list don't count); the rest are skipped.  | 結尾空白：impAiNote 以空字串串接多句 |
| `aiImport.info.limitOver` | 最多匯入 {max} 筆新電台（與現有電台相同的不占名額），其餘 {n} 筆略過。 | one: Up to {max} new stations can be imported (ones already in your list don't count); the remaining {n} was skipped.  / other: Up to {max} new stations can be imported (ones already in your list don't count); the remaining {n} were skipped.  | 單複數；結尾空白：impAiNote 以空字串串接多句 |
| `aiImport.info.noName` | 有 {n} 筆沒有名稱，新電台暫用網址的主機名稱，匯入後可在「電台管理」改名。 | one: {n} entry has no name; new stations use the URL's host name. You can rename it in “Manage stations” after importing.  / other: {n} entries have no name; new stations use the URL's host name. You can rename them in “Manage stations” after importing.  | 單複數；結尾空白：impAiNote 以空字串串接多句；v198 校對 |
| `aiImport.info.noTest` | 不會自動測試網址；可按 ▶ 試聽，或匯入後再確認。 | Streams aren't tested automatically; tap ▶ to listen now, or check them after importing. | v198 校對 |
| `aiImport.summary.replace` | 取代後共 {total} 台：保留 {kept} 台（與現有電台相同，沿用名稱、說明、最愛與隱藏狀態）、新增 {fresh} 台。 | Stations after replacing: {total}. Keeping {kept} (already in your list; names, descriptions, favorites, and visibility are kept), adding {fresh} new. | {total} 放冒號後避開單複數；v198 校對 |
| `aiImport.summary.dup` | ；已存在略過 {n} 台。 | one:  {n} station already in your list was skipped. / other:  {n} stations already in your list were skipped. | 單複數；開頭空白：app.js 只去掉中文「。」，英文句點保留後接此句 |
| `aiImport.count.bad` | {n} 筆網址不合規 | one: {n} rejected URL / other: {n} rejected URLs | 單複數；v198 校對 |
| `aiImport.count.dupBatch` | {n} 筆重複 | one: {n} duplicate / other: {n} duplicates | 單複數 |
| `aiImport.count.exists` | {n} 台已在清單中 | {n} already in your list | "already in your list" 不需單複數 |
| `aiImport.count.notes` | {n} 行說明文字 | one: {n} line of notes / other: {n} lines of notes | 單複數 |
| `aiImport.skipped.summary` | 略過 {list}（點開看原因） | Skipped {list} (see why) | 批 4 縮短（原 (tap to see why)，430px 換行） |
| `aiImport.skipped.line` | {line}：{reason} | {line}: {reason} |  |
| `aiImport.skipped.moreBad` | …另有 {n} 筆不合規未列出 | one: …and {n} more invalid entry not listed / other: …and {n} more invalid entries not listed | 單複數 |
| `aiImport.skipped.dupBatch` | 同批重複的網址：{n} 筆已略過（只匯入第一次出現的） | Duplicate URLs in this batch: {n} skipped (only the first of each is kept) | v198 校對 |
| `aiImport.skipped.notes` | 已略過 {n} 行說明文字 | one: {n} line of notes was skipped / other: {n} lines of notes were skipped | 單複數；v198 校對 |
| `common.gotIt` | 知道了 | Got it |  |
| `feedback.name.label` | 姓名 | Name |  |
| `feedback.message.label` | 留言 | Message |  |
| `feedback.website.label` | 網站 | Website | 防機器人陷阱欄位，使用者看不到 |
| `settings.engine.label` | HLS 播放引擎 | HLS playback engine |  |
| `group.name.label` | 名稱（最多 10 字） | Name (max 10 characters) |  |
| `add.name.label` | 名稱 | Name |  |
| `add.url.label` | 串流網址 | Stream URL | 術語表：串流網址 → stream URL |
| `add.desc.label` | 說明（選填） | Description (optional) |  |
| `add.group.label` | 分類 | Category |  |
| `aiImport.lang.label` | 語言 | Language |  |
| `aiImport.region.label` | 地區 | Region |  |
| `aiImport.genre.label` | 類型 | Genre |  |
| `import.cat.label` | 分類（選填） | Category (optional) |  |
| `import.catName.label` | 新分類名稱（最多 10 字） | New category name (max 10 characters) |  |
| `tour.aria` | 功能導覽 | Feature tour |  |
| `tour.items.sleep.title` | 定時停止 | Sleep timer | 同 sleep.aria，用 Sleep timer |
| `tour.items.sleep.sub` | 到時間自動停止 | Stops playback when time is up |  |
| `tour.items.theme.title` | 深色／淺色 | Dark/light |  |
| `tour.items.theme.sub` | 切換外觀 | Switch appearance |  |
| `tour.items.layout.title` | 分類版面 | Category layout |  |
| `tour.items.layout.sub` | 直排或橫排切換 | Vertical or horizontal |  |
| `tour.items.settings.sub` | 匯入、配色、備份 | Import, theme, backup |  |
| `tour.replayHint` | 之後可在「設定」的「？」重新導覽 | Replay the tour from “?” in “Settings” | 批 4 縮短（原 You can replay the tour later from “?” in “Settings”，「Got it」被擠成兩行） |
| `tour.where` | 位置：{place} | Location: {place} |  |
| `tour.tipWhere` | {tip}　·　位置：{place} | {tip}  ·  Location: {place} | 全形空白改兩個半形空白 |
| `tour.ai.where` | 設定 → AI 搜尋 | Settings → AI search |  |
| `tour.ai.step1` | 輸入主題 | Enter a topic |  |
| `tour.ai.step2` | 複製提示詞，貼到其他對話 AI 進行搜尋 | Copy the prompt and paste it into an AI chat to search | v198 校對 |
| `tour.ai.step3` | 複製貼上結果，完成匯入 | Copy and paste the result back to import |  |
| `tour.ai.tip` | 提醒：分類可以自己新增 | Tip: you can add your own categories | v198 校對 |
| `tour.add.where` | 「手動新增」或「＋ 新增電台」 | “Add manually” or “+ Add station” | v198 校對 |
| `tour.add.body` | 輸入電台名稱與 https:// 串流網址，就能手動新增電台。 | Enter a station name and HTTPS stream URL to add a station. | v198 校對 |
| `settingsTour.aria` | 設定說明 | Settings guide |  |
| `settingsTour.groups.body` | 決定首頁要顯示哪些分類，也能新增、編輯或刪除分類。關掉的分類，電台不會被刪除。 | Choose which categories appear on the main screen, and add, edit, or delete categories. Turning off a category doesn't delete its stations. | 首頁用 main screen，避免與手機 Home Screen 混淆 |
| `settingsTour.manage.body` | 點名稱編輯電台，也能隱藏或移除。隱藏隨時能再打開，移除後可立即復原。 | Tap a station name to edit it, or hide or remove stations. Hidden stations can be shown again anytime, and removals can be undone. | v198 校對 |
| `settingsTour.install.body` | 把 LeaRadio 放到手機主畫面，像 App 一樣開啟；點一下可安裝或查看教學。 | Put LeaRadio on your phone's Home Screen and open it like an app; tap to install or see instructions. | v198 校對 |
| `settingsTour.reset.body` | 恢復預設排序，或一次清空所有電台與分類。清空前會確認，也能復原。 | Restore the default order, or clear all stations and categories at once. You'll be asked to confirm, and it can be undone. |  |
| `settingsTour.backup.body` | 把電台清單匯出成檔案備份，或從檔案、文字匯入。換手機或重裝時用。 | Export your station list to a file as a backup, or import from a file or text. Useful when switching phones or reinstalling. |  |
| `settings.lang.aria` | 語言 | Language | v198 補列 |
| `manage.editAria` | 編輯 {name} | Edit {name} | v198 補列 |
| `manage.removeAria` | 移除 {name} | Remove {name} | v198 補列 |
| `edit.title` | 編輯電台 | Edit station | v198 補列 |
| `station.updated` | 已更新「{name}」 | Updated “{name}” | v198 補列 |
| `settingsTour.lang.body` | 切換語言會重新載入頁面，並停止播放。 | Changing the language reloads the page and stops playback. | v198 補列 |
