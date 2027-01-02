// This private, project-local adapter bridges IPv4-only Render egress to
// Supabase's IPv6 database. The platform verifies the JWT first. A second
// check requires the dedicated service's 256-bit login capability.
// Only named, typed operations. No caller-specified hosts, roles or SQL.
import { createHash, timingSafeEqual } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { perform } from '../db-operations.mjs';
export function worker({ verifier, connect }) {
  const expected=Buffer.from(verifier,'hex');
  if(expected.length!==32)throw Error('Invalid verifier');
  let pool;
  const reply=(status,value={})=>Response.json(value,{status,headers:{
    'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, noarchive'
  }});
  return async req=>{
    if(req.method!=='POST'||req.headers.has('origin')||req.headers.get('content-type')!=='application/json')return reply(403);
    const length=Number(req.headers.get('content-length'));
    if(!Number.isSafeInteger(length)||length<1||length>362000)return reply(400);
    let body;
    try {body=await req.json();}catch{return reply(400);}
    if(!body || typeof body.auth!=='string'||!/^[a-f0-9]{64}$/.test(body.auth)||
        !timingSafeEqual(expected,createHash('sha256').update(body.auth).digest()))return reply(403);
    try{
      const {op,args}=body;
      if(!args||typeof args!=='object'||!op||typeof op!=='string')return reply(400);
      pool ||= connect(body.auth);
      const value=await perform(pool,op,args);
      return reply(200,{result:value});
    }catch(e){
      if([400,401,403,409,429].includes(e.status))return reply(e.status,{tag:e.tag||'denied'});
      // Log categorical health failures only, never the request or pg detail.
      const known=['ENETUNREACH','EAI_AGAIN','ETIMEDOUT','ENOTFOUND','28P01','42501','3F000','42P01',
        'SELF_SIGNED_CERT_IN_CHAIN','UNABLE_TO_VERIFY_LEAF_SIGNATURE','ERR_TLS_CERT_ALTNAME_INVALID','53300'];
      console.error('Study store unavailable',known.includes(e.code)?e.code:'database');
      return reply(503);
    }
  };
}
