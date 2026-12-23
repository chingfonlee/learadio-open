// 導覽原型的本機預覽伺服器：node prototypes/visual-annotation/server.mjs [埠，預設 8790]
// 提供 web/（唯讀，原樣；導覽已整合在 web/tour.js）＋ /__showcase/（流程展示頁）＋ /__evidence/（截圖與錄影）；不改任何 web/ 檔案。
// 本機預覽不提供 sw.js（避免 Service Worker 快取舊檔）。測完請 Ctrl+C 關閉。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(here, '..', '..', 'web');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json', '.webm': 'video/webm' };

export function createServer() {
  return http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    let p = decodeURIComponent(u.pathname), base = webRoot;
    if (p === '/sw.js') { res.writeHead(404); res.end(); return; }
    if (p.startsWith('/__proto/')) { base = path.join(here, 'proto'); p = p.slice(8); }
    else if (p.startsWith('/__showcase')) { base = path.join(here, 'showcase'); p = p.slice(11) || '/'; }
    else if (p.startsWith('/__evidence/')) { base = path.join(here, 'evidence'); p = p.slice(11); }
    if (p === '/' || p === '') p = '/index.html';
    const file = path.join(base, p);
    if (!file.startsWith(base) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
    const ext = path.extname(file);
    let body = fs.readFileSync(file);
    res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(body);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.argv[2]) || 8790;
  createServer().listen(port, '127.0.0.1', () => console.log(`導覽原型預覽：http://127.0.0.1:${port}/__showcase/  （Ctrl+C 關閉）`));
}
