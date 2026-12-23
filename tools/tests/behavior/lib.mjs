// behavior 測試共用。需 LR_PW_DIR（含 node_modules/playwright-core）與本機 Chrome／Edge（LR_CHROME 可指定）。
// 受測 web/ 預設是本專案的；LR_WEB_ROOT=<web 目錄> 或 LR_WEB_REF=<git 參照>（git archive 解到暫存目錄）可改。
// 只用合成資料與 127.0.0.1；https://stream.test 由 route 回應短 WAV，其他外部網路一律攔截。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const MIME = { '.html': 'text/html;charset=utf-8', '.js': 'text/javascript;charset=utf-8', '.css': 'text/css;charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };

function wav(sec) {
  const n = 8000 * sec, d = Buffer.alloc(44 + n * 2);
  d.write('RIFF', 0); d.writeUInt32LE(36 + n * 2, 4); d.write('WAVEfmt ', 8); d.writeUInt32LE(16, 16); d.writeUInt16LE(1, 20); d.writeUInt16LE(1, 22);
  d.writeUInt32LE(8000, 24); d.writeUInt32LE(16000, 28); d.writeUInt16LE(2, 32); d.writeUInt16LE(16, 34); d.write('data', 36); d.writeUInt32LE(n * 2, 40);
  return d;
}
const WAV = wav(90);

export const st = (id, group = 'g_a', file = id) => ({ id, group, name: '台' + id, url: `https://stream.test/${file}.wav` });
export const STATIONS = [st('s1'), st('s2'), st('s3')];
export const GROUPS = [{ id: 'g_a', name: '甲類', icon: 'note' }];

export async function setup(title) {
  const PW = process.env.LR_PW_DIR;
  if (!PW) { console.error('環境不足：請設定 LR_PW_DIR（含 node_modules/playwright-core 的資料夾）'); process.exit(2); }
  const { chromium } = createRequire(path.join(PW, 'x.js'))('playwright-core');
  const chrome = process.env.LR_CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find(p => fs.existsSync(p));
  let tmp = null, browser = null, server = null;
  const cleanup = async () => {
    if (browser) await browser.close();
    if (server) { server.closeAllConnections?.(); await new Promise(r => server.close(r)); }
    if (tmp) fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  };
  let root = path.resolve(process.env.LR_WEB_ROOT || path.join(repo, 'web'));
  try {
    const ref = process.env.LR_WEB_REF;
    if (ref) {
      const ar = spawnSync('git', ['archive', '--format=tar', ref, 'web'], { cwd: repo, maxBuffer: 512 * 1024 * 1024 });
      if (ar.status !== 0) throw new Error(`讀不到版本 ${ref}：${String(ar.stderr || ar.error).trim()}`);
      tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lr-behavior-'));
      const tar = spawnSync('tar', ['-xf', '-'], { cwd: tmp, input: ar.stdout });
      if (tar.status !== 0) throw new Error(`解壓 ${ref} 失敗：${String(tar.stderr || tar.error).trim()}`);
      root = path.join(tmp, 'web');
    }
    server = http.createServer((req, res) => {
      const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      const p = path.join(root, u.endsWith('/') ? u + 'index.html' : u);
      if (u === '/sw.js' || !p.startsWith(root + path.sep) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(fs.readFileSync(p));
    });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'], ...(chrome ? { executablePath: chrome } : {}) });
  } catch (e) { console.error('環境不足：' + e.message); await cleanup(); process.exit(2); }
  const base = `http://127.0.0.1:${server.address().port}`;
  const version = (fs.readFileSync(path.join(root, 'app.js'), 'utf8').match(/APP_VERSION = '(v\d+)'/) || [])[1];
  console.log(`${title}：受測 ${process.env.LR_WEB_REF || root}（${version}）`);

  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  通過', m); } else { fail++; console.log('  失敗', m); } };
  const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), JSON.stringify(a) === JSON.stringify(b) ? m : `${m}（期望 ${JSON.stringify(b)}，實際 ${JSON.stringify(a)}）`);

  async function scenario(name, { lang = 'zh-Hant', viewport = { width: 390, height: 844 }, ua, stations = STATIONS, clock = false, init, route, path: url = '/' }, fn) {
    console.log(name);
    const ctx = await browser.newContext({ locale: 'zh-TW', viewport, serviceWorkers: 'block', ...(ua ? { userAgent: ua, hasTouch: true, isMobile: true } : {}) });
    try {
      await ctx.route(u => u.protocol.startsWith('http') && !u.href.startsWith(base + '/'), r => {
        const u = new URL(r.request().url());
        if (u.hostname !== 'stream.test' || u.pathname.startsWith('/e404')) return u.hostname === 'stream.test' ? r.fulfill({ status: 404, body: 'no' }) : r.abort();
        const m = /bytes=(\d+)-(\d*)/.exec(r.request().headers()['range'] || '');
        if (!m) return r.fulfill({ status: 200, headers: { 'content-type': 'audio/wav', 'accept-ranges': 'bytes' }, body: WAV });
        const a = +m[1], b = m[2] ? Math.min(+m[2], WAV.length - 1) : WAV.length - 1;
        return r.fulfill({ status: 206, headers: { 'content-type': 'audio/wav', 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${b}/${WAV.length}` }, body: WAV.subarray(a, b + 1) });
      });
      if (route) await route(ctx);
      await ctx.addInitScript(data => {
        if (localStorage.getItem('__seeded')) return;
        localStorage.setItem('__seeded', '1');
        for (const k in data) localStorage.setItem('lr.' + k, JSON.stringify(data[k]));
      }, { migratedB: 1, tourDone: 1, settingsTipDone: 1, aiTipDone: 1, lang, stations, customGroups: GROUPS });
      if (init) await ctx.addInitScript(init);
      const page = await ctx.newPage();
      page.setDefaultTimeout(6000); page.setDefaultNavigationTimeout(30000); // 開頁面另計，機器忙時不誤報
      const errs = [];
      page.on('pageerror', e => errs.push(e.message));
      if (clock) await page.clock.install();
      await page.goto(base + url);
      await fn(page, base);
      eq(errs, [], `${name}：沒有頁面錯誤`);
    } catch (e) { ok(false, `${name}：中斷，${String(e.message || e).split('\n')[0]}`); }
    await ctx.close();
  }

  async function done() {
    await cleanup();
    console.log(`\n${title}：共 ${pass + fail} 項：通過 ${pass}，失敗 ${fail}`);
    process.exit(fail ? 1 : 0);
  }
  return { ok, eq, scenario, done };
}

export const playing = page => page.waitForFunction(() => wantPlay && !audio.paused && audio.currentTime > 0);
export const btn = page => page.evaluate(() => {
  const b = document.getElementById('btnPlay'), norm = s => { const d = document.createElement('div'); d.innerHTML = s; return d.innerHTML; };
  return [b.getAttribute('aria-label'), b.innerHTML === norm(ICON.play) ? 'play' : b.innerHTML === norm(ICON.stop) ? 'stop' : '?'];
});
export const openAiPreview = async (page, text) => {
  await page.evaluate(x => { document.getElementById('dlgAI').showModal(); startAiImport(x); }, text);
  await page.waitForSelector('#dlgImport[open]');
};
