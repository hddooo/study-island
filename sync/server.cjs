'use strict';
const http = require('node:http');
const path=require('node:path');
const { authGateway,browserKeys,derive,invalid }=require('./gate.cjs');
const { provider }=require('./provider.cjs');
const { materials,rewrap }=require('./material.cjs');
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
  if (!keys(req,'action cursor items nonce v') || req.v !== 1 ||
      !Number.isSafeInteger(req.cursor) || req.cursor < 0 ||
      typeof req.nonce !== 'string' || !uuid.test(req.nonce) ||
      !Array.isArray(req.items) || req.items.length > 32) return false;
  const ids = new Set();
  for (const row of req.items) {
    if (!keys(row,'box id') || typeof row.id !== 'string' || !uuid.test(row.id) ||
        ids.has(row.id) || !binary(row.box,29,8192)) return false;
    ids.add(row.id);
  }
  return true;
}

const production='https://study-island-sigma.vercel.app';
function serve({pool,origin=production,root=path.resolve(__dirname,'..'),archive=root,ownerHash,vault,legacy,auth,limit=240}){
  if(vault?.length!==32||legacy?.length!==32)throw Error('Invalid configuration');
  const lab=/^http:\/\/localhost:\d+$/.test(origin);
  if(!lab && origin!==production)throw Error('Invalid origin');
  const gate=authGateway({pool,provider:auth,ownerHash,secret:derive(vault,origin,'SI-v2-sessions'),origin});
  const material=materials(root,archive,vault,legacy);
  const prefix=lab?'si-lab-':'__Host-si-';
  // In-process capacity guard supplements the shared credential limits.
  let windowUntil=0,requests=0;
  // Mark this revision ready only after both restricted roles can read the
  // expected schema. Health checks never touch a user's rows or write data.
  let ready,refresh=0;
  async function readiness(){
    const client=await pool.connect();
    let discard=false;
    try{
      await client.query('begin read only');
      await client.query("set local statement_timeout='4s'");
      await client.query('set local role si_gate_api');
      await client.query('select uid from si_gate.members where false');
      await client.query('set local role si_sync_writer');
      await client.query('select owner_id from si_sync.op where false');
      await client.query('rollback');
    }catch(e){discard=true;throw e;}
    finally{client.release(discard);}
  }
  async function healthy(){
    if(!ready || Date.now()>=refresh){
      refresh=Date.now()+30000;
      ready=readiness().then(()=>true,e=>{
        refresh=Date.now()+5000;
        const known=['ENETUNREACH','EAI_AGAIN','ETIMEDOUT','ENOTFOUND','28P01','42501','3F000','42P01',
          'SELF_SIGNED_CERT_IN_CHAIN','UNABLE_TO_VERIFY_LEAF_SIGNATURE','ERR_TLS_CERT_ALTNAME_INVALID'];
        console.error('Study database unavailable',known.includes(e.code)?e.code:'connection');
        return false;
      });
    }
    return ready;
  }
  const service=http.createServer(async(req,res)=>{
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('Content-Type','application/json');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Robots-Tag','noindex, noarchive, nosnippet');
    res.setHeader('X-Content-Type-Options','nosniff');
    const send=(code,msg={})=>{res.statusCode=code;res.end(Buffer.isBuffer(msg)?msg:JSON.stringify(msg));};
    if(req.method==='GET' && req.url==='/health'){
      const ok=await healthy();
      return send(ok?200:503,{ok});
    }
    if(req.method!=='POST'||req.url!=='/v1/site')return send(404);
    if(req.headers.origin!==origin)return send(403);
    if(req.headers['content-type']?.split(';')[0]!=='application/json')return send(415);
    const now=Date.now();
    if(now>=windowUntil){windowUntil=now+60000;requests=0;}
    if(++requests>limit){
      res.setHeader('Retry-After',String(Math.ceil((windowUntil-now)/1000)));
      return send(429,{error:'limit'});
    }
    const cookie=key=> (req.headers.cookie||'').split(/;\s*/).find(x=>x.startsWith(prefix+key+'='))?.split('=')[1];
    const set=(key,value,ttl)=>{
      const flags='; HttpOnly; Path=/; SameSite='+ (key==='setup'?'Lax':'Strict')+(lab?'':'; Secure');
      const duration=ttl==null?'':'; Max-Age='+ttl;
      res.appendHeader('Set-Cookie',prefix+key+'='+value+flags+duration);
    };
    let input;
    try{
      const chunks=[];let size=0;
      for await(const chunk of req) {
        if((size+=chunk.length)>360448)return send(413);
        chunks.push(chunk);
      }
      input=JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if(!input || typeof input.action!=='string' || (!['sync','restore'].includes(input.action) && size>2500))return send(400);
    }catch{return send(400);}
    try{
      const action=input.action;
      if(action==='logout'){
        if(input.scope){
          const actor=await gate.verify(cookie('session'));
          if(input.scope!==derive(legacy,actor.uid,'SI-v2-label').toString('hex'))invalid(401);
        }
        await gate.logout(cookie('session'));
        set('session','',0);set('setup','',0);return send(200,{ok:true});
      }
      if(action==='join'){
        const out=await gate.join(input);
        if(out.proof)set('setup',out.proof,3600);
        return send(200,{pending:!!out.pending});
      }
      if(action==='login'||action==='setup'){
        const result=action==='login'?await gate.login(input):await gate.setup(input,cookie('setup'));
        set('session',result.token,result.ttl||null);
        set('setup','',0);
        return send(200,{ok:true});
      }
      const actor=await gate.verify(cookie('session'));
      if(action==='open')return send(200,browserKeys(actor,legacy,input.spki));
      if(input.scope!==derive(legacy,actor.uid,'SI-v2-label').toString('hex'))invalid(401);
      delete input.scope;
      if(['count','list','decide'].includes(action))return send(200,await gate.admin(actor,action,input));
      if(action==='restore'){
        const next=derive(legacy,actor.uid,'SI-v2-device');
        try{return send(200,rewrap(actor.handle==='admin',legacy,next,input));}
        finally{next.fill(0);}
      }
      if(action==='read')return send(200,material.read(input.name));
      if(action==='annual')return send(200,material.annual(input.slot));
      if(action==='packets'){
        const body=material.packets(input.slots);
        res.setHeader('Content-Type','application/octet-stream');
        return send(200,body);
      }
      if(action==='sync'){
        if(!valid(input))return send(400);
        return send(200,await exchange(pool,actor.uid,input));
      }
      invalid(404);
    }catch(error){
      const code=[400,401,403,404,409,413,422,429].includes(error.status)?error.status:503;
      if(code===429||code===503)res.setHeader('Retry-After',code===429?'300':'5');
      return send(code,{error:error.tag||'unavailable'});
    }
  });
  service.requestTimeout=15000;
  return service;
}
module.exports={serve};
if(require.main===module){
  try{
    const material=Buffer.from(process.env.STUDY_DATA_KEYS||'','base64');
    if(material.length!==64)throw Error('Keys not configured');
    const root=path.resolve(__dirname,'..');
    const source=materials(root,root,material.subarray(0,32),material.subarray(32));
    if(JSON.parse(source.packets([0]).subarray(4)).books.map(b=>b.items.length).join()!=='1200,100,100,100'||
      JSON.parse(source.annual(1501)).questions.length!==20)throw Error('Wrong archive');
    const pool=database(process.env.SYNC_DATABASE_URL,process.env.SYNC_DB_CA);
    const api=serve({pool,ownerHash:process.env.STUDY_OWNER_HASH,vault:material.subarray(0,32),legacy:material.subarray(32),
      auth:provider({url:process.env.STUDY_AUTH_URL,publishable:process.env.STUDY_AUTH_PUBLISHABLE,origin:production})});
    api.listen(Number(process.env.PORT||10000),'0.0.0.0');
    process.once('SIGTERM',()=>api.close(()=>pool.end()));
  }catch{console.error('Study service configuration is incomplete');process.exitCode=1;}
}
