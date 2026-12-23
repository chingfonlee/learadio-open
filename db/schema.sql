-- LeaRadio 留言資料表（Cloudflare D1：learadio-feedback）
-- 時間一律存 UTC ISO 8601 字串；超過一年的留言由 Worker 每日排程自動刪除（不論狀態）。
CREATE TABLE IF NOT EXISTS feedback (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,          -- 留言編號（自動遞增）
  created_at        TEXT    NOT NULL,                           -- 送出時間
  status            TEXT    NOT NULL DEFAULT '未處理'
                    CHECK (status IN ('未處理','處理中','完成','不處理')),
  status_updated_at TEXT,                                       -- 狀態最後更新時間
  handler_note      TEXT,                                       -- 處理備註（站長自己寫）
  -- 留言者填寫
  name              TEXT    NOT NULL,
  email             TEXT    NOT NULL,
  message           TEXT    NOT NULL,
  -- 網站與使用情境（由 App 與請求自動帶入，方便重現問題）
  app_version       TEXT,                                       -- 例如 v105（Service Worker 快取版本）
  page_url          TEXT,
  layout            TEXT,                                       -- v 直排 / h 橫排
  palette           TEXT,                                       -- 配色 a b c d
  theme             TEXT,                                       -- light / dark
  current_station   TEXT,                                       -- 留言當下選取的電台（id 與名稱）
  active_tab        TEXT,                                       -- 留言當下所在分頁
  standalone        INTEGER,                                    -- 1 = 從主畫面（全螢幕）開啟
  platform          TEXT,                                       -- iOS / Android / Desktop
  user_agent        TEXT,
  language          TEXT,
  viewport          TEXT,                                       -- 例如 390x844
  country           TEXT,                                       -- Cloudflare 判斷的國家碼
  ip_hash           TEXT                                        -- IP 加鹽雜湊，只用來限制濫用，不存原始 IP
);
CREATE INDEX IF NOT EXISTS idx_feedback_status  ON feedback (status, id);
CREATE INDEX IF NOT EXISTS idx_feedback_created ON feedback (created_at);
CREATE INDEX IF NOT EXISTS idx_feedback_iphash  ON feedback (ip_hash, created_at);
