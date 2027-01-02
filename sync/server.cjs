'use strict';
const http = require('node:http');
const { createPublicKey, verify } = require('node:crypto');
const { database, exchange } = require('./store.cjs');

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const keys = (obj, expected) => obj && typeof obj === 'object' && !Array.isArray(obj) &&
  Object.keys(obj).sort().join(' ') === expected;
const binary = (s, min, max) => {
  if (typeof s !== 'string' || s.length > 4 * Math.ceil(max / 3)) return false;
  const bytes = Buffer.from(s,'base64');
  return bytes.length >= min && bytes.length <= max && bytes.toString('base64') === s;
};
function valid(req) {
  if (!keys(req,'at cursor items nonce signature v') || req.v !== 1 ||
      !Number.isSafeInteger(req.at) || !Number.isSafeInteger(req.cursor) || req.cursor < 0 ||
      typeof req.nonce !== 'string' || !uuid.test(req.nonce) || !binary(req.signature,64,64) ||
      !Array.isArray(req.items) || req.items.length > 32) return false;
  const ids = new Set();
  for (const row of req.items) {
    if (!keys(row,'box id') || typeof row.id !== 'string' || !uuid.test(row.id) ||
        ids.has(row.id) || !binary(row.box,29,8192)) return false;
    ids.add(row.id);
  }
  return true;
}
function message(origin, { at, nonce, cursor, items }) {
  return Buffer.from('SI-study-sync-v1|' + origin + '|' + JSON.stringify([at,nonce,cursor,items.map(r=>[r.id,r.box])]));
}
function ownerEntry({ id, publicKey }) {
  if (!uuid.test(id) || !binary(publicKey,90,100)) throw Error('Invalid owner');
  const key = createPublicKey({key:Buffer.from(publicKey,'base64'), type:'spki', format:'der'});
  if (key.asymmetricKeyType !== 'ec' || key.asymmetricKeyDetails.namedCurve !== 'prime256v1') throw Error('Invalid key');
  return { id, key };
}
function serve({ pool, owners, origin, limit=240 }) {
  // Small, server-controlled allowlist. The request cannot choose any owner.
  if (!owners.length || owners.length > 8 || new Set(owners.map(x=>x.id)).size !== owners.length ||
      new Set(owners.map(x=>x.publicKey)).size !== owners.length) throw Error('Invalid owner configuration');
  const entries = owners.map(ownerEntry);
  let remaining=limit, reset=Date.now() + 60000;
  const service = http.createServer(async (req,res)=>{
    const send = (code,obj={}) => {
      res.writeHead(code,{'Content-Type':'application/json','X-Content-Type-Options':'nosniff',
        'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'});
      res.end(JSON.stringify(obj));
    };
    if (req.url === '/health' && req.method === 'GET') return send(200,{ok:true});
    if (req.url !== '/v1/sync' || req.method !== 'POST') return send(404);
    if (req.headers['content-type']?.split(';')[0] !== 'application/json') return send(415);
    if (Date.now() >= reset) { remaining=limit; reset=Date.now()+60000; }
    if (--remaining < 0) {
      res.setHeader('Retry-After', String(Math.max(1,Math.ceil((reset-Date.now())/1000))));
      return send(429);
    }
    let data;
    try {
      const parts=[];
      let size=0;
      for await (const chunk of req) {
        size+=chunk.length;
        if (size>360448) return send(413);
        parts.push(chunk);
      }
      data=JSON.parse(Buffer.concat(parts).toString('utf8'));
      if (!valid(data)) return send(400);
    } catch { return send(400); }
    try {
      const signed=message(origin,data);
      const owner = entries.find(({key})=>verify('sha256',signed,{key,dsaEncoding:'ieee-p1363'},Buffer.from(data.signature,'base64')));
      if (!owner) return send(401);
      if (Math.abs(Date.now()-data.at)>120000) return send(428,{time: Date.now()});
      return send(200, await exchange(pool,owner.id,data));
    } catch (error) {
      // Never log requests, connection strings or database error details.
      if (error.status === 409) return send(409);
      res.setHeader('Retry-After','5');
      return send(503);
    }
  });
  service.requestTimeout=15000;
  return service;
}
module.exports={ serve, message };
if (require.main === module) {
  try {
    const pool=database(process.env.SYNC_DATABASE_URL,process.env.SYNC_DB_CA);
    const owners=JSON.parse(process.env.SYNC_OWNERS);
    const api=serve({ pool, owners, origin:'https://study-island-sigma.vercel.app' });
    api.listen(Number(process.env.PORT || 10000),'0.0.0.0');
    process.once('SIGTERM',()=>api.close(()=>pool.end()));
  } catch {
    console.error('Sync disabled: missing or invalid deployment configuration');
    process.exitCode=1;
  }
}
