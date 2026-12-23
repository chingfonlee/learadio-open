# LeaRadio

https://learadio.licf.dev

[繁體中文](#繁體中文) · [English](#english) · [Čeština](#čeština)

## 繁體中文
網路廣播播放器，可加入手機主畫面使用。

**它只是播放器，不內建任何電台。** 電台與分類都由你自己新增或匯入，清單只存在你的瀏覽器裡。支援鎖定畫面控制、斷線自動重連、定時停止、最愛與清單備份。

## English
A web radio player you can add to your phone's home screen.

**It is only a player and comes with no stations.** You add or import your own stations and categories, and your list stays in your browser. It supports lock screen controls, automatic reconnection, a sleep timer, favorites, and list backup.

## Čeština
Přehrávač internetových rádií, který si můžete přidat na plochu telefonu.

**Je to pouze přehrávač a neobsahuje žádné stanice.** Stanice a kategorie si přidáváte nebo importujete sami a seznam zůstává ve vašem prohlížeči. Podporuje ovládání ze zamčené obrazovky, automatické opětovné připojení, časovač vypnutí, oblíbené stanice a zálohu seznamu.

---

以下為詳細說明（繁體中文）。純靜態網頁（HTML、CSS、JavaScript），沒有建置步驟。

## 功能
- **電台與分類**：自己新增電台（名稱、HTTPS 串流網址）；分類不限數量（名稱最多 10 字，從 25 個線條圖示挑一個）；沒有分類的電台歸入「未分類」。
- **清單備份**（設定 →「清單備份」）：匯出清單、匯入清單（檔案）、複製文字用來匯入清單、貼上文字匯入、復原上次匯入；匯入可選「合併」或「取代」，會先預覽。檔案格式見 `docs/IMPORT-EXPORT-DESIGN.md`；電台可有選填的一行說明（`desc`，新增時填寫或由匯入檔帶入，合併匯入會補上沒有說明的電台）。
- **版面**：左側細線圖示分頁（直排）或標題下方橫排（頂端按鈕切換，記住最後使用的版面）；最愛、最近固定在最前面；長按分類圖示可拖曳排序（直排）；「顯示分類」可關閉不想看的分類。
- **電台操作**：左滑隱藏／移除、右滑移動分類（8 秒內可復原）；長按拖曳排序；我的最愛（星星）與最近播放（成功出聲才記錄）。
- **定時停止**：頂端時鐘圖示，30／60／90 分鐘或自訂 1～720 分鐘。
- **外觀**：四套配色（暖紙奶茶、海鹽灰藍、薄荷森林、暮色薰衣草），各有淺色與深色；主題預設跟隨系統。
- **加入主畫面**：設定內有 iPhone 三步驟教學；Android／電腦 Chrome 可直接安裝。
- **播放**：鎖定螢幕播放與控制（Media Session）；斷線自動重連（指數退避 1～30 秒、網路恢復立即重連、卡住 15 秒強制重連）；播放引擎為 Safari 原生（預設）或 hls.js（實驗，延後載入）。
- 進階選項（播放引擎、卡住偵測、即時診斷、事件記錄）預設隱藏，網址加 `?advanced=1` 顯示、`?advanced=0` 隱藏。
- **留言與版權說明**：設定右上角對話框圖示＝聯絡與留言；ⓒ＝版權說明；「?」＝簡介。

## 專案結構
```
web/              網站內容（部署的就是這個資料夾）
  index.html
  app.js          播放、重連、分頁、清單、匯入匯出與遷移邏輯
  styles.css      樣式（四套配色，各有深淺色）
  sw.js           Service Worker（只快取程式外殼，不攔截串流）
  manifest.webmanifest, _headers, robots.txt, 404.html
  privacy/        隱私頁
  icons/, fonts/
  vendor/hls.min.js   hls.js（Apache-2.0，見 THIRD_PARTY.md）
worker.js         Cloudflare Worker：留言 API（/api/feedback）與每日清理排程，其餘交給靜態資源
wrangler.jsonc    Cloudflare Workers 部署設定
db/schema.sql     留言資料表結構（D1）
tools/            check.mjs（部署前檢查）、check-layout.mjs（版面檢查）、圖示與預覽圖產生
docs/             設計文件與翻譯審稿
```

## 本機預覽
```
python -m http.server 8080 --directory web
```
然後開啟 http://localhost:8080 。Service Worker 與加入主畫面需要 HTTPS，本機預覽只適合看版面與播放。

## 檢查與部署（Cloudflare）
```
node tools/check.mjs        # 部署前檢查（無外部相依）
wrangler deploy
```
更新 `web/` 內的檔案後，要同時遞增 `web/app.js` 的 `APP_VERSION` 與 `web/sw.js` 的 `CACHE`，已安裝的 App 才會換成新版。改版面後另外執行 `node tools/check-layout.mjs`（說明見 `docs/LAYOUT-CHECK-PLAN.md`）。

## 已知限制
- iOS 不允許網頁在沒有點擊時自動出聲，每次開啟都要按一下播放。
- 只有 `http://` 的串流無法在 HTTPS 頁面播放，本站不提供代理。
- 電台串流網址可能變動，失效時請在 App 內移除或重新新增。
- iPhone 的 Safari 不允許網頁調整音量，所以定時停止到時會直接停止，沒有漸弱。
- 定時停止靠頁面內的計時，鎖屏時依賴音訊播放讓頁面保持運作；若 iOS 凍結頁面，計時可能不會觸發。

## 授權與聲明
本專案的原始碼採用 [MIT 授權](LICENSE)，Copyright (c) 2026 chingfonlee。第三方元件維持各自的授權，見 [THIRD_PARTY.md](THIRD_PARTY.md)。「LeaRadio」名稱與標誌（`web/icons/`、`web/og-image-7.jpg`、`tools/og-background.jpg`）不在 MIT 授權範圍內；自行架設時請換成自己的名稱與圖示，並把 `wrangler.jsonc` 的網域、D1 資料庫與 `web/app.js` 的 Turnstile 網站金鑰改成自己的。

本專案不隸屬於任何電台，也不提供、儲存或轉播任何電台內容；電台名稱與串流版權屬各電台所有。
留言存入 Cloudflare D1，每日自動清除超過一年的留言。

文件裡提到的舊 commit、PR 與 Actions 編號，來自公開前的開發倉庫，這裡查不到；`HANDOFF` 等內部交接文件也沒有收錄。

維護與開發規則見 [`docs/MAINTAINING.md`](docs/MAINTAINING.md)。
