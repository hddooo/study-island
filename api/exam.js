// Same-origin Vercel relay. Explicitly forward only the two HttpOnly cookies
// to the configured Render service. Never cache a session or redirect a POST.
'use strict';
const origin='https://study-island-sigma.vercel.app';
// Fixed public address, not a credential. Request headers cannot select a host.
const gateway='https://study-island-cbt.onrender.com';
module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('Vercel-CDN-Cache-Control','no-store');
  res.setHeader('X-Robots-Tag','noindex, noarchive, nosnippet');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Content-Type','application/json');
  res.setHeader('X-Content-Type-Options','nosniff');
  const stop=code=>{res.statusCode=code;res.end('{}');};
  if(req.method!=='POST')return stop(401);
  if(req.headers.origin!==origin || req.headers.host!==new URL(origin).host ||
    req.headers['content-type']?.split(';')[0]!=='application/json' ||
    (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site']!=='same-origin'))return stop(403);
  const body=req.body;
  if(!body || typeof body.action!=='string')return stop(401);
  const cookies=(req.headers.cookie||'').split(/;\s*/).filter(c=>/^__Host-si-(session|challenge)=[\w-]{43}\.[\w-]{43}$/.test(c));
  if(!['login','join','logout','challenge'].includes(body.action) && !cookies.some(c=>c.startsWith('__Host-si-session=')))return stop(401);
  const target=process.env.SYNC_RENDER_ORIGIN??gateway;
  if(target!==gateway)return stop(503);
  const address=String(req.headers['x-vercel-forwarded-for']||req.headers['x-real-ip']||'').split(',')[0].trim();
  const auth=['join','login'].includes(body.action);
  const ip=auth && require('node:net').isIP(address)?{'x-study-client':address}:{};
  const data=JSON.stringify(body);
  if(Buffer.byteLength(data)>360448)return stop(413);
  try{
    const r=await fetch(target+'/v1/site',{method:'POST',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(85000),
      headers:{'Content-Type':'application/json',Origin:origin,...ip,...(cookies.length?{Cookie:cookies.join('; ')}:{})},body:data});
    const mime=r.headers.get('content-type')?.split(';')[0];
    if(!['application/json','application/octet-stream'].includes(mime) ||
       ![200,400,401,403,404,409,413,422,429,503].includes(r.status))return stop(503);
    const value=Buffer.from(await r.arrayBuffer());
    if(value.length>3800000)return stop(503);
    const issued=r.headers.getSetCookie().filter(x=>
      /^__Host-si-(session|challenge)=(?:[\w-]{43}\.[\w-]{43})?; HttpOnly; Path=\/; SameSite=(?:Strict|Lax); Secure(?:; Max-Age=\d+)?$/.test(x));
    if(issued.length)res.setHeader('Set-Cookie',issued);
    const retry=Number(r.headers.get('Retry-After'));
    if(retry>0 && retry<=300)res.setHeader('Retry-After',String(Math.ceil(retry)));
    res.setHeader('Content-Type',mime);
    res.statusCode=r.status;
    res.end(value);
  }catch{return stop(503);}
};
