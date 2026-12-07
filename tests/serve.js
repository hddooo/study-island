// 로컬 검증용 정적 서버: vercel.json 의 headers / cleanUrls 를 흉내 내 CSP 등 보안 헤더를 실제로 적용한다.
// 사용: node tests/serve.js [port=8765]   (배포 대상 아님)
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.argv[2] || 8765);
const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
};

// Vercel source 패턴(path-to-regexp 의 정규식 그룹 형태) → RegExp. 그룹 밖의 '.' 만 이스케이프.
function toRegex(src) {
  let out = '', depth = 0;
  for (const ch of src) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    out += depth === 0 && ch === '.' ? '\\.' : ch;
  }
  return new RegExp('^' + out + '$');
}
const rules = (vercel.headers || []).map(r => ({ re: toRegex(r.source), headers: r.headers }));

function resolveFile(urlPath) {
  const p = decodeURIComponent(urlPath);
  const cand = [p, p + '.html', path.posix.join(p, 'index.html')]; // cleanUrls
  for (const c of cand) {
    const f = path.join(ROOT, path.normalize(c));
    if (!f.startsWith(ROOT)) return null; // 경로 탈출 차단
    if (fs.existsSync(f) && fs.statSync(f).isFile()) return f;
  }
  return null;
}

http.createServer((req, res) => {
  const urlPath = new URL(req.url, 'http://x').pathname;
  for (const r of rules) if (r.re.test(urlPath)) for (const h of r.headers) res.setHeader(h.key, h.value); // 뒤 규칙이 같은 키 덮어씀
  // trailingSlash:false → '/overview/' 는 '/overview' 로 308 (Vercel 동작 모사)
  if (vercel.trailingSlash === false && urlPath.length > 1 && urlPath.endsWith('/')) {
    const q = new URL(req.url, 'http://x').search;
    res.statusCode = 308; res.setHeader('Location', urlPath.replace(/\/+$/, '') + q); return res.end();
  }
  // cleanUrls:true → '/x.html' 은 '/x' 로, '/index.html' 은 '/' 로 308
  if (vercel.cleanUrls && urlPath.endsWith('.html')) {
    res.statusCode = 308; res.setHeader('Location', urlPath.replace(/(index)?\.html$/, '')); return res.end();
  }
  const f = resolveFile(urlPath);
  if (!f) { res.statusCode = 404; return res.end('404'); }
  if (!res.hasHeader('Content-Type') || !/manifest/.test(urlPath)) res.setHeader('Content-Type', TYPES[path.extname(f)] || 'application/octet-stream');
  fs.createReadStream(f).pipe(res);
}).listen(PORT, '127.0.0.1', () => console.log(`serving ${ROOT} with vercel.json headers on http://127.0.0.1:${PORT}`));
