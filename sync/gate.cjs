'use strict';
const {createHash,createHmac,randomBytes,timingSafeEqual,publicEncrypt,createPublicKey,hkdfSync}=require('node:crypto');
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
  async function tx(fn){
    const client=await pool.connect();
    let discard=false;
    try{
      await client.query('begin;set local role si_gate_api');
      await client.query("set local statement_timeout='6s'");
      const result=await fn(client);
      await client.query('commit');return result;
    }catch(e){
      try{await client.query('rollback');}catch{discard=true;}
      throw e;
    }finally{client.release(discard);}
  }
  async function quota(kind,name) {
    const allowed=await tx(async db=>{
      await db.query('delete from si_gate.limits where expires<=clock_timestamp()');
      const count=async key=> (await db.query(
        "insert into si_gate.limits(bucket,expires) values($1,clock_timestamp()+interval '5 minutes') "+
        "on conflict(bucket) do update set hits=si_gate.limits.hits+1 returning hits",[sha(mac(key))])).rows[0].hits;
      return await count('global')<=60 && await count(kind+'|'+name)<=(kind==='join'?3:10);
    });
    if(!allowed) invalid(429,'limit');
  }
  const identity=async(db,name)=>(await db.query('select * from si_gate.identity_for($1)',[name])).rows[0];
  async function join({name,email}){
    if(!nameValid(name)||!emailValid(email))invalid(400,'input');
    await quota('join',name);
    email=email.toLowerCase();
    if(!authorized(name,email)) invalid(403);
    if(name!=='admin') {
      const state=await tx(async db=>{
        await db.query('insert into si_gate.applications(handle,email_hash) values($1,$2) on conflict do nothing',[name,sha(email)]);
        const request=await db.query('select state from si_gate.applications where handle=$1 and email_hash=$2',[name,sha(email)]);
        return request.rows[0]?.state;
      });
      if(state==='pending') return {pending:true};
      if(state!=='approved') invalid(403);
    }
    const proof=random(),ticket=random();
    const known=await tx(async db=>{
      const old=await identity(db,name);
      if(old){
        if(old.email!==email || old.state!=='setup') invalid(409,'used');
        return true;
      }
      await db.query('delete from si_gate.tickets where expires<=clock_timestamp()');
      const reservation=await db.query('insert into si_gate.tickets(handle,email_hash,digest) values($1,$2,$3) on conflict do nothing',[name,sha(email),sha(ticket)]);
      if(!reservation.rowCount) invalid(429,'limit');
      return false;
    });
    try{
      await provider.begin(email,ticket,sha(proof).toString('base64url'),!known);
    }catch(e){
      await tx(db=>db.query('delete from si_gate.tickets where digest=$1',[sha(ticket)]));
      throw e;
    }
    return {proof:sign(proof)};
  }
  async function grant(member,remember){
    const handle=random(),ttl=remember?2592000:86400;
    await tx(async db=>{
      await db.query('delete from si_gate.sessions where expires<=clock_timestamp()');
      const row=await db.query("insert into si_gate.sessions(digest,uid,expires) select $1,uid,clock_timestamp()+$3::integer*interval '1 second' from si_gate.members where uid=$2 and state='approved'",[sha(handle),member.uid,ttl]);
      if(!row.rowCount)invalid(403);
    });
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
      const member=await tx(async db=>(await db.query("select uid,handle,state from si_gate.members where uid=$1 and state='setup'",[user.id])).rows[0]);
      if(!member || !authorized(member.handle,user.email))invalid(403);
      const status=await tx(db=>identity(db,member.handle));
      if(!status?.verified || status.email!==user.email)invalid(403);
      await provider.password(user.token,password);
      const state='approved';
      const update=await tx(db=>db.query("update si_gate.members set state=$1,requested=clock_timestamp() where uid=$2 and state='setup'",[state,member.uid]));
      if(!update.rowCount)invalid(409,'used');
      return await grant(member,remember===true);
    }finally{await provider.release(user.token);}
  }
  async function login({name,password,remember}){
    if(!nameValid(name) || !passValid(password))invalid(401);
    await quota('login',name);
    const member=await tx(db=>identity(db,name));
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
    const account=await tx(async db=>(await db.query(
      "select m.uid,m.handle from si_gate.sessions s join si_gate.members m on m.uid=s.uid "+
      "where digest=$1 and s.expires>clock_timestamp() and m.state='approved'",[sha(token)])).rows[0]);
    if(!account)invalid(401);
    return account;
  }
  async function logout(cookie){
    const token=read(cookie);
    if(token) await tx(db=>db.query('delete from si_gate.sessions where digest=$1',[sha(token)]));
  }
  async function admin(actor,action,{uid,decision}){
    if(actor.handle!=='admin')invalid(403);
    return tx(async db=>{
      if(action==='decide'){
        if(!['approved','rejected'].includes(decision) || typeof uid!=='string' || !/^[a-f0-9-]{36}$/.test(uid))invalid(400);
        const update=await db.query("update si_gate.applications set state=$1 where uid=$2 and state='pending' and handle<>'admin' returning uid",[decision,uid]);
        if(!update.rowCount)invalid(409,'changed');
      }
      if(action==='count')return {count:(await db.query("select count(*)::integer as n from si_gate.applications where state='pending'")).rows[0].n};
      const items=(await db.query("select uid,handle,requested from si_gate.applications where state='pending' order by requested limit 100")).rows;
      return {items};
    });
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
