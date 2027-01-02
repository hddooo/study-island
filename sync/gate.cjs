'use strict';
const {createHash,createHmac,randomBytes,timingSafeEqual,publicEncrypt,createPublicKey,hkdfSync}=require('node:crypto');
const {invoke}=require('./db-operations.mjs');
const sha=x=>createHash('sha256').update(x).digest();
const random=()=>randomBytes(32).toString('base64url');
const derive=(key,id,scope)=>Buffer.from(hkdfSync('sha256',key,id,scope,32));
const invalid=(status,tag='denied')=>{throw Object.assign(Error('Access unavailable'),{status,tag});};
const nameValid=x=>typeof x==='string' && /^[a-z][a-z0-9_]{2,23}$/.test(x);
const emailValid=x=>typeof x==='string' && x.length<=254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x);
const passValid=x=>typeof x==='string' && x.length>=6 && Buffer.byteLength(x)<=256;
function authGateway({pool,provider,ownerHash,secret,origin}){
  if (!/^[a-f0-9]{64}$/.test(ownerHash) || secret.length!==32) throw Error('Access configuration');
  const authorized=(name,email)=>nameValid(name) && emailValid(email) &&
    (name==='admin')===timingSafeEqual(sha(email.toLowerCase()),Buffer.from(ownerHash,'hex'));
  const mac=value=>createHmac('sha256',secret).update(origin+'|'+value).digest('base64url');
  const sign=value=>value+'.'+mac(value);
  const read=value=>{
    if(typeof value!=='string'||!/^[\w-]{43}\.[\w-]{43}$/.test(value)) return '';
    const [plain,sig]=value.split('.');
    return timingSafeEqual(Buffer.from(sig),Buffer.from(mac(plain))) ? plain : '';
  };
  const run=(action,args)=>invoke(pool,action,args);
  const digest=x=>sha(x).toString('hex');
  async function quota(kind,name) {
    const allowed=await run('quota',{total:digest(mac('global')),digest:digest(mac(kind+'|'+name)),join:kind==='join'});
    if(!allowed) invalid(429,'limit');
  }
  async function join({name,email}){
    if(!nameValid(name)||!emailValid(email))invalid(400,'input');
    await quota('join',name);
    email=email.toLowerCase();
    if(!authorized(name,email)) invalid(403);
    if(name!=='admin') {
      const state=await run('apply',{name,emailHash:digest(email)});
      if(state==='pending') return {pending:true};
      if(state!=='approved') invalid(403);
    }
    const proof=random(),ticket=random();
    const known=await run('reserve',{name,email,emailHash:digest(email),digest:digest(ticket)});
    try{
      await provider.begin(email,ticket,sha(proof).toString('base64url'),!known);
    }catch(e){
      await run('cancelTicket',{digest:digest(ticket)});
      throw e;
    }
    return {proof:sign(proof)};
  }
  async function grant(member,remember){
    const handle=random(),ttl=remember?2592000:86400;
    await run('grant',{uid:member.uid,ttl,digest:digest(handle)});
    return {token:sign(handle),ttl:remember?ttl:0};
  }
  async function setup({code,link,password,remember},cookie) {
    const proof=read(cookie);
    if(!proof || !!link===!!code)invalid(403,'link');
    if(!passValid(password))invalid(422,'weak');
    await quota('setup',sha(proof).toString('hex'));
    if(link)code=await provider.fromMail(link);
    if(typeof code!=='string' || !/^[\w-]{20,200}$/.test(code))invalid(403,'link');
    const user=await provider.exchange(code,proof);
    try{
      const member=await run('candidate',{uid:user.id});
      if(!member || !authorized(member.handle,user.email))invalid(403);
      const status=await run('identity',{name:member.handle});
      if(!status?.verified || status.email!==user.email)invalid(403);
      await provider.password(user.token,password);
      await run('approveSetup',{uid:member.uid});
      return await grant(member,remember===true);
    }finally{await provider.release(user.token);}
  }
  async function login({name,password,remember}){
    if(!nameValid(name) || !passValid(password))invalid(401);
    await quota('login',name);
    const member=await run('identity',{name});
    if(!member || !member.verified || !authorized(name,member.email))invalid(401);
    const user=await provider.login(member.email,password);
    try{
      if(user.id!==member.uid || user.email!==member.email)invalid(401);
      if(member.state!=='approved')invalid(403,member.state==='pending'?'pending':'denied');
      return await grant(member,remember===true);
    }finally{await provider.release(user.token);}
  }
  async function verify(cookie) {
    const token=read(cookie);
    if(!token)invalid(401);
    const account=await run('check',{digest:digest(token)});
    if(!account)invalid(401);
    return account;
  }
  async function logout(cookie){
    const token=read(cookie);
    if(token)await run('logout',{digest:digest(token)});
  }
  async function admin(actor,action,{uid,decision}){
    if(actor.handle!=='admin')invalid(403);
    if(!['count','list','decide'].includes(action))invalid(400);
    return run(action,{actor:actor.uid,uid,decision});
  }
  return {join,setup,login,logout,verify,admin};
}

// A non-extractable browser key receives only this account's progress
// material over the authenticated connection. The vault key never leaves.
function browserKeys(state,legacyKey,spki) {
  if(typeof spki!=='string' || !/^[\w+/]{392}$/.test(spki))invalid(400);
  let rsa;
  try {rsa=createPublicKey({key:Buffer.from(spki,'base64'),format:'der',type:'spki'});} catch {invalid(400);}
  if(rsa.asymmetricKeyType!=='rsa' || rsa.asymmetricKeyDetails.modulusLength!==2048 ||
      rsa.asymmetricKeyDetails.publicExponent!==65537n) invalid(400);
  const wrap=bytes=>publicEncrypt({key:rsa,oaepHash:'sha256'},bytes).toString('base64');
  const local=derive(legacyKey,state.uid,'SI-v2-device');
  const sync=derive(legacyKey,state.uid,'SI-v2-sync');
  return {admin:state.handle==='admin',namespace:derive(legacyKey,state.uid,'SI-v2-label').toString('hex'),
    local:wrap(local),sync:wrap(sync)};
}

module.exports={authGateway,browserKeys,derive,invalid};
