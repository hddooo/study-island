'use strict';
const {randomBytes,randomUUID,createHash}=require('node:crypto');
const {lab}=require('./lab.cjs');
const {worker}=require('../edge/worker.mjs');
const {projectBridge}=require('../bridge.cjs');
const {authGateway}=require('../gate.cjs');
const {exchange}=require('../store.cjs');
const assert=require('node:assert/strict');
const test=require('node:test');

test('private project adapter, TLS origin pin, role separation and replay safety',async t=>{
  const original=global.fetch;
  const {pool,admin,close}=await lab();
  t.after(async()=>{global.fetch=original;await close();});
  const secret=randomBytes(32).toString('hex'),ref='projectfixture000001';
  const sha=x=>createHash('sha256').update(x).digest('hex');
  const issuer='https://'+ref+'.supabase.co/auth/v1';
  const conn='postgresql://si_sync_service:'+secret+'@db.'+ref+'.supabase.co:5432/postgres';
  const jwt=role=>'fixture.'+Buffer.from(JSON.stringify({role,ref})).toString('base64url')+'.fixture';
  const service=worker({verifier:sha(secret),connect:password=>{assert.equal(password,secret);return pool;}});
  const route=new URL('/functions/v1/study-database',issuer).href;
  let inflight=0,record=0;
  global.fetch=async(url,s)=>{
    assert.equal(url,route);assert.equal(s.redirect,'error');
    assert.equal(s.headers.Authorization,'Bearer '+jwt('anon'));
    assert.equal(s.cache,'no-store');
    assert.ok(!/password|sikey|wrapped|question|solution/.test(s.body));
    const req=new Request(url,s);
    req.headers.set('content-length',String(Buffer.byteLength(s.body)));
    record=Math.max(record,++inflight);
    try{return await service(req);}finally{inflight--;}
  };
  assert.throws(()=>projectBridge(conn,issuer,jwt('service_role')));
  assert.throws(()=>projectBridge(conn,issuer.replace('projectfixture','anotherfixture'),jwt('anon')));
  const bridge=projectBridge(conn,issuer,jwt('anon'));
  const post=(op,auth=secret,headers={})=>{
    const body=JSON.stringify({op,auth,args:{}});
    return service(new Request(route,{method:'POST',body,headers:{'content-type':'application/json','content-length':String(body.length),...headers}}));
  };
  assert.equal((await post('ready',randomBytes(32).toString('hex'))).status,403);
  assert.equal((await post('ready',secret,{origin:'https://example.test'})).status,403);
  assert.equal((await post('sql')).status,400);
  assert.equal(await bridge.callStudy('ready',{}),true);
  assert.ok((await Promise.all(Array.from({length:10},()=>bridge.callStudy('ready',{})))).every(Boolean));
  assert.equal(record,3);
  const email='owner@example.test',uid=randomUUID();
  const owner=authGateway({pool:bridge,provider:{login:async()=>({id:uid,email}),release:async()=>{}},
    origin:'http://localhost:1880',ownerHash:sha(email),secret:randomBytes(32)});
  await admin.query("insert into si_gate.tickets(handle,email_hash,digest) values('admin',$1,$2)",[Buffer.from(sha(email),'hex'),Buffer.from(sha('fixture'),'hex')]);
  await admin.query("insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values($1,$2,now(),$3)",[uid,email,{si_ticket:'fixture'}]);
  await admin.query("update si_gate.members set state='approved' where uid=$1",[uid]);
  const {token}=await owner.login({name:'admin',password:randomBytes(16).toString('hex')});
  const actor=await owner.verify(token);
  assert.equal(actor.uid,uid);
  assert.ok((await owner.join({name:'member',email:'member@example.test'})).pending);
  assert.equal((await owner.admin(actor,'count',{})).count,1);
  const member=(await owner.admin(actor,'list',{})).items[0];
  assert.equal((await owner.admin(actor,'decide',{decision:'approved',uid:member.uid})).count,0);
  await assert.rejects(bridge.callStudy('list',{actor:randomUUID()}),{status:403});
  const packet={items:[{id:randomUUID(),box:randomBytes(80).toString('base64')}],cursor:0,nonce:randomUUID()};
  assert.equal((await exchange(bridge,uid,packet)).revision,1);
  await assert.rejects(exchange(bridge,uid,packet),{status:409});
  assert.equal((await exchange(bridge,randomUUID(),{items:[],cursor:0,nonce:randomUUID()})).revision,0);
  assert.equal((await exchange(bridge,uid,{...packet,nonce:randomUUID()})).revision,1);
  await owner.logout(token);
  await assert.rejects(owner.verify(token),{status:401});
});
