'use strict';
// Private, approval-based accounts. Supabase Auth is not a password adapter.
// No password, email, IP address or personal file is passed to the database.
const {randomBytes,createHmac,createHash,scrypt,timingSafeEqual}=require('node:crypto');
const {promisify}=require('node:util');
const {invoke}=require('./db-operations.mjs');
const {invalid,derive}=require('./gate.cjs');
const stretch=promisify(scrypt);
const sha=x=>createHash('sha256').update(x).digest('hex');
const mac=(key,value)=>createHmac('sha256',key).update(value).digest();
const parse=value=>typeof value==='string'&&/^[a-f0-9]{32}:[a-f0-9]{64}$/.test(value);
async function encode(name,password,pepper,salt=randomBytes(16).toString('hex')){
  const mixed=mac(pepper,name+'\0'+password);
  try {
    const key=await stretch(mixed,Buffer.from(salt,'hex'),32,{N:32768,r:8,p:3,maxmem:64*1024*1024});
    return salt+':'+key.toString('hex');
  } finally {mixed.fill(0);}
}
async function provision(password){
  const pepper=randomBytes(32);
  return pepper.toString('hex')+':'+await encode('admin',password,pepper);
}
function access({pool,owner,secret,origin}){
  if(typeof owner!=='string'||!/^[a-f0-9]{64}:[a-f0-9]{32}:[a-f0-9]{64}$/.test(owner)||secret?.length!==32)throw Error('Account configuration');
  const ownerSecret=Buffer.from(owner.slice(0,64),'hex'),verifier=owner.slice(65);
  const pepper=derive(secret,origin,'membership');
  const run=(op,args={})=>invoke(pool,'account.'+op,args);
  const sign=(val,type)=>mac(secret,origin+'|'+type+'|'+val).toString('base64url');
  const scope=handle=>handle==='admin'?'owner:'+sha(owner):'member';
  function read(token,type){
    if(typeof token!=='string'||!/^[\w-]{43}\.[\w-]{43}$/.test(token))return '';
    const [id,tag]=token.split('.');
    return timingSafeEqual(Buffer.from(tag),Buffer.from(sign(id,type)))?id:'';
  }
  function challenge() {
    const nonce=randomBytes(32);
    nonce.writeUInt32BE(Math.floor(Date.now()/1000));
    const id=nonce.toString('base64url');
    return id+'.'+sign(id,'start');
  }
  let active=0;
  async function authenticate(action,input,cookie,ip,network){
    const {name,password,remember}=input;
    const join=action==='join';
    const id=read(cookie,'start');
    if(!id)invalid(403,'expired');
    const elapsed=Date.now()/1000-Buffer.from(id,'base64url').readUInt32BE(0);
    if(elapsed< -5 || elapsed>120)invalid(403,'expired');
    if(typeof name!=='string'||!/^[a-z][a-z0-9_]{2,23}$/.test(name) ||
       typeof password!=='string'||!password.length||Buffer.byteLength(password)>1024)invalid(400,'input');
    if(join && name==='admin')invalid(403,'reserved');
    if(active>=3)invalid(503,'busy');
    active++;
    try {
      const bucket=value=>sha(mac(secret,'throttle|'+value));
      const args={name,join,digest:sha(id),buckets:[
        bucket('global'),bucket('gateway|'+network),bucket('client|'+ip),
        bucket('hour|'+action+'|'+name),bucket('day|'+action+'|'+name)
      ]};
      const state=await run('attempt',args);
      if(state.blocked)invalid(429,'limit');
      if(state.replay)invalid(403,'expired');
      if(join){
        const hash=await encode(name,password,pepper);
        await run('request',{name,hash}); // Never replace an already requested password.
        return {pending:true};
      }
      const row=state.member;
      const known=name==='admin'?verifier:row?.verifier;
      const candidate=await encode(name,password,name==='admin'?ownerSecret:pepper,parse(known)?known.slice(0,32):undefined);
      if(!row||!parse(known)||!timingSafeEqual(Buffer.from(candidate),Buffer.from(known)))invalid(401);
      if(row.state!=='approved')invalid(403,row.state==='pending'?'pending':'denied');
      const handle=randomBytes(32).toString('base64url'),ttl=remember===true?2592000:86400;
      await run('grant',{uid:row.uid,ttl,digest:sha(handle),buckets:args.buckets.slice(3)});
      return {token:handle+'.'+sign(handle,scope(name)),ttl:remember===true?ttl:0};
    }finally{active--;}
  }
  async function verify(cookie){
    const id=read(cookie,'member')||read(cookie,scope('admin'));
    if(!id)invalid(401);
    const row=await run('check',{digest:sha(id)});
    if(!row || !read(cookie,scope(row.handle)))invalid(401);
    return row;
  }
  async function logout(cookie){
    const id=read(cookie,'member')||read(cookie,scope('admin'));
    if(id)await run('logout',{digest:sha(id)});
  }
  async function admin(actor,op,{uid,decision}){
    if(actor.handle!=='admin')invalid(403);
    if(!['count','list','decide'].includes(op))invalid(400);
    return run(op,{actor:actor.uid,uid,decision});
  }
  return {challenge,authenticate,verify,logout,admin};
}
module.exports={access,provision};
