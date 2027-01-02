// Local preview of the built site. Never serve repository or private source files.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const exam = require('../api/exam.js');
const headers = require('../vercel.json').headers[0].headers;
const types = { js:'text/javascript', css:'text/css', html:'text/html', json:'application/json',
  png:'image/png', svg:'image/svg+xml', mp4:'video/mp4', jpg:'image/jpeg' };
const root = path.resolve('dist-account');
const port = Number(process.env.PORT || 8080);
http.createServer(async (req,res) => {
  const stop = status => { res.statusCode = status; res.end(); };
  try {
    if (req.headers.host !== 'localhost:' + port) return stop(403);
    for (const h of headers) res.setHeader(h.key,h.value.replace('; upgrade-insecure-requests',''));
    const url = new URL(req.url,'http://localhost');
    if (url.pathname === '/api/exam') {
      if (req.method === 'POST') {
        let data = '';
        for await (const chunk of req) {
          data += chunk;
          if (data.length > 512) return stop(413);
        }
        try { req.body = JSON.parse(data); } catch { req.body = null; }
      }
      return exam(req,res);
    }
    if (!['GET','HEAD'].includes(req.method)) return stop(405);
    const file = path.resolve(root,'.' + (url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)));
    if (!file.startsWith(root + path.sep) || !fs.statSync(file, { throwIfNoEntry: false })?.isFile()) return stop(404);
    const mime = types[path.extname(file).slice(1)];
    if (!mime) return stop(404);
    res.setHeader('Content-Type',mime);
    res.setHeader('Cache-Control','no-cache');
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res);
  } catch { return stop(500); }
}).listen(port,'127.0.0.1',()=>console.log('http://localhost:' + port));
