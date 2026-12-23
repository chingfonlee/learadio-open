// Worker 只負責：留言 API（/api/feedback，存入 D1、Turnstile 驗證）與每日清理排程。
// 其餘請求一律交給靜態網站。

export default {
  async fetch(request, env) {
    const res = await route(request, env);
    const p = new URL(request.url).pathname;
    // /api/* 的所有 Worker 回應（含錯誤）一律不收錄
    if (p.startsWith('/api/')) {
      const r = new Response(res.body, res);
      r.headers.set('X-Robots-Tag', 'noindex, nofollow');
      return r;
    }
    return res;
  },

  // 每日排程：刪除超過一年的留言（不論狀態）
  async scheduled(event, env) {
    const cutoff = new Date(Date.now() - 365 * 24 * 3600 * 1000).toISOString();
    await env.DB.prepare('DELETE FROM feedback WHERE created_at < ?').bind(cutoff).run();
  },
};

async function route(request, env) {
  const url = new URL(request.url);
  if (url.pathname === '/api/feedback') return handleFeedback(request, env, url);
  return env.ASSETS.fetch(request);                         // 其他路徑交給靜態網站
}

/* ---------- 留言 API：POST /api/feedback（存入 D1） ---------- */
const STATUS_DEFAULT = '未處理';
const json = (obj, status = 200) => new Response(JSON.stringify(obj), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
});
const clip = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;
async function sha256(s) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}
async function handleFeedback(request, env, url) {
  if (request.method !== 'POST') return json({ ok: false, error: 'Method Not Allowed' }, 405);
  const origin = request.headers.get('Origin');
  let oh = ''; try { oh = new URL(origin).host; } catch {}
  if (oh !== url.host) return json({ ok: false, error: 'Forbidden' }, 403);   // 只接受本站頁面送出（瀏覽器 POST 一定帶 Origin）
  if (!(request.headers.get('Content-Type') || '').includes('application/json')) return json({ ok: false, error: 'Bad Request' }, 400);
  const len = Number(request.headers.get('Content-Length') || 0);
  if (len > 8192) return json({ ok: false, error: 'Too Large' }, 413);
  let b;
  try { const txt = await request.text(); if (txt.length > 8192) return json({ ok: false, error: 'Too Large' }, 413); b = JSON.parse(txt); } catch { return json({ ok: false, error: 'Bad JSON' }, 400); }
  if (!b || typeof b !== 'object') return json({ ok: false, error: 'Bad JSON' }, 400);

  if (clip(b.website, 100)) return json({ ok: true, id: 0 });       // 陷阱欄位：真人看不到也不會填，機器人填了就假裝成功
  const name = clip(b.name, 40), email = clip(b.email, 120), message = clip(b.message, 1000);
  if (!name) return json({ ok: false, error: 'name' }, 422);
  if (!EMAIL_RE.test(email)) return json({ ok: false, error: 'email' }, 422);
  if (message.length < 5) return json({ ok: false, error: 'message' }, 422);

  const ip = request.headers.get('CF-Connecting-IP') || '';
  if (!env.TURNSTILE_SECRET) return json({ ok: false, error: 'unavailable' }, 503);   // 驗證未設定時不放行
  let ok = false;
  try {
    const fd = new FormData();
    fd.append('secret', String(env.TURNSTILE_SECRET).trim()); fd.append('response', clip(b.ts, 2100)); fd.append('remoteip', ip);
    const vr = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: fd, signal: AbortSignal.timeout(5000) });
    const vj = await vr.json();
    ok = !!vj.success;
    if (!ok) console.log('turnstile fail', JSON.stringify({ codes: vj['error-codes'], hostname: vj.hostname, host: url.host }));   // 只記錯誤碼與主機名稱，不含 secret 或留言
  } catch { return json({ ok: false, error: 'unavailable' }, 503); }                  // 驗證服務逾時或故障：與驗證失敗分開
  if (!ok) return json({ ok: false, error: 'captcha' }, 403);
  const ipHash = (await sha256((env.IP_SALT || '') + ip)).slice(0, 32);
  const now = new Date();
  const hourAgo = new Date(now - 3600 * 1000).toISOString(), dayAgo = new Date(now - 24 * 3600 * 1000).toISOString();
  const lim = await env.DB.prepare(
    'SELECT (SELECT COUNT(*) FROM feedback WHERE ip_hash = ?1 AND created_at > ?2) AS h,' +
    ' (SELECT COUNT(*) FROM feedback WHERE ip_hash = ?1 AND created_at > ?3) AS d,' +
    ' (SELECT COUNT(*) FROM feedback WHERE created_at > ?3) AS g').bind(ipHash, hourAgo, dayAgo).first();
  // 429 分兩種讓畫面能講清楚：scope 'ip'＝這個來源送太頻繁；scope 'global'＝全站 24 小時留言額度已滿（不是使用者的問題）
  if (lim && (lim.h >= 3 || lim.d >= 10)) return json({ ok: false, error: 'rate', scope: 'ip' }, 429);
  if (lim && lim.g >= 200) return json({ ok: false, error: 'rate', scope: 'global' }, 429);

  const ua = clip(request.headers.get('User-Agent'), 300);
  const platform = /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : 'Desktop';
  const ctx = (b.ctx && typeof b.ctx === 'object') ? b.ctx : {};
  const res = await env.DB.prepare(
    'INSERT INTO feedback (created_at, status, status_updated_at, name, email, message, app_version, page_url, layout, palette, theme,' +
    ' current_station, active_tab, standalone, platform, user_agent, language, viewport, country, ip_hash)' +
    ' VALUES (?1, ?2, ?1, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19)')
    .bind(now.toISOString(), STATUS_DEFAULT, name, email, message,
      clip(ctx.appVersion, 20), clip(ctx.pageUrl, 200), clip(ctx.layout, 4), clip(ctx.palette, 4), clip(ctx.theme, 8),
      clip(ctx.station, 120), clip(ctx.tab, 40), ctx.standalone ? 1 : 0, platform, ua, clip(ctx.language, 20), clip(ctx.viewport, 20),
      request.cf && request.cf.country ? String(request.cf.country) : '', ipHash)
    .run();
  return json({ ok: true, id: res.meta.last_row_id });
}
