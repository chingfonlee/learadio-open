---
name: deploy-check
description: 部署後（或預覽版本上傳後）檢查 LeaRadio 線上網址：版本字串（app.js／sw.js）、X-Robots-Tag noindex、/privacy/ 200、robots.txt 全擋、404 頁；自訂網域邊緣快取會短暫回舊版，所以版本要連續 3 次一致才算通過。部署或 GitHub Actions 的 Deploy／Preview workflow 跑完後使用。
---

# 部署後線上檢查

只送 GET，不帶個人資料或金鑰。預期版本預設讀 `web/app.js` 的 `APP_VERSION`。

## 指令
- 正式站網址（learadio.licf.dev），版本要連續 3 次（間隔 5 秒）一致，最多等 240 秒：
  `node tools/check-live.mjs`
- 只抓一次（平常確認現況用）：`node tools/check-live.mjs --quick`
- 預覽網址：`node tools/check-live.mjs --url https://xxxx-learadio.<帳號子網域>.workers.dev --quick`
- 指定版本或等待時間：`--expect v182`、`--timeout 300`

結束碼：0 通過；1 有失敗；2 用法錯誤。

## 在 GitHub Actions 裡
- `Deploy` workflow（手動、只能從 `main`、輸入 `deploy`）部署後自動跑 `node tools/check-live.mjs`。
- `Preview` workflow 上傳預覽版本後自動跑 `--url <預覽網址> --quick`，預覽網址不寫進紀錄與摘要（倉庫是公開的），到 Cloudflare 後台 Workers → learadio → Deployments 查看。
- 兩個 workflow 的 wrangler 輸出都經過 `tools/redact-log.mjs`，濾掉 `workers.dev` 主機名稱與電子郵件。

## 改了 preview.yml、deploy.yml 或 redact-log.mjs 之後
`node tools/tests/ci/redact-log.test.mjs`：取出兩個 workflow 的實際步驟，用假的 `npx` 與假的線上檢查執行，確認紀錄與摘要沒有網址或電子郵件，且上傳、部署、檢查失敗時步驟仍會失敗。不連網、不需金鑰。Windows 需要 Git Bash（位置不同時設 `LR_BASH`）。

## 程式驗不到、需實機
- iPhone 要完全關閉 App 再開才會換成新版；播放、鎖屏等行為照各 Skill 的 `MANUAL-iphone.md`。
