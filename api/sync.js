// Same-origin relay. There is no usable upstream until configured by the owner.
// Send only the bounded signed body. Never forward browser or platform headers.
'use strict';
const appOrigin = 'https://study-island-sigma.vercel.app';
module.exports = async (req,res) => {
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('Content-Type','application/json');
  res.setHeader('X-Content-Type-Options','nosniff');
  const stop = status => { res.statusCode=status; res.end('{}'); };
  const target=process.env.SYNC_RENDER_ORIGIN;
  if (!/^https:\/\/[a-z0-9][a-z0-9-]{0,61}[a-z0-9]\.onrender\.com$/.test(target || '')) return stop(404);
  if (req.method !== 'POST' || req.headers.origin !== appOrigin || req.headers.host !== new URL(appOrigin).host ||
      req.headers['content-type']?.split(';')[0] !== 'application/json' ||
      (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')) return stop(403);
  if (!req.body || typeof req.body !== 'object') return stop(400);
  const body = JSON.stringify(req.body);
  if (Buffer.byteLength(body) > 360448) return stop(413);
  try {
    const response=await fetch(target+'/v1/sync',{method:'POST',redirect:'error',cache:'no-store',
      headers:{'Content-Type':'application/json'},body,signal:AbortSignal.timeout(75000)});
    if (!response.headers.get('Content-Type')?.startsWith('application/json') ||
        ![200,400,401,403,409,413,428,429,503].includes(response.status)) return stop(503);
    const delay=Number(response.headers.get('Retry-After'));
    if (delay>0 && delay<=300) res.setHeader('Retry-After',String(Math.ceil(delay)));
    const result=await response.text();
    if (Buffer.byteLength(result)>1100000) return stop(503);
    res.statusCode=response.status;
    res.end(result);
  } catch { return stop(503); }
};
