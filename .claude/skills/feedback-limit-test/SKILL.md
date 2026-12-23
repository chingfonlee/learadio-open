---
name: feedback-limit-test
description: 驗證留言額度提示：Worker 回 429 時分成「個人太頻繁（scope ip）」與「全站額度滿（scope global）」，頁面顯示對應訊息；平台額度的 429（非 JSON）與網路中斷也各顯示對的訊息。改 worker.js 的留言限流、或 app.js 留言送出的錯誤訊息後使用。
---

# 留言額度提示測試

```powershell
node tools/tests/feedback/limit.test.mjs        # Worker 部分不需要瀏覽器；有 LR_PW_DIR 時另跑頁面部分
```

- Worker 部分：Node 直接載入 `worker.js`，用替身 D1 與 Turnstile 驗證 429 的 `scope`（`ip`／`global`）與未達限制時的 200。
- 頁面部分：需要 `LR_PW_DIR`（含 `node_modules/playwright-core` 的資料夾，建議放系統暫存目錄）與本機 Chrome／Edge（`LR_CHROME` 可指定）。Playwright 攔截 `/api/feedback` 與 Turnstile 腳本，不連真實 Cloudflare、不寫真實留言；測完關閉瀏覽器與伺服器。
- 訊息文字（站長 2026-12-01 選定）：全站額度滿或平台 429＝「今天的留言額度暫時用完了，請晚點再試，造成不便請見諒。」；個人限流＝「留言太頻繁，請稍後再試」；斷網＝「送出失敗，請檢查網路後再試」。
- 限流規則（`worker.js`）：每 IP 每小時 3 則、每 24 小時 10 則、全站每 24 小時 200 則（皆為滾動視窗）；Cloudflare 免費額度每天 10 萬次 Worker 請求，UTC 午夜歸零。
- **需實機／線上**：真的灌滿額度的行為不在腳本範圍（不應該灌真實額度）。
