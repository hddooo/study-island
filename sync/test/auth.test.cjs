'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {setTimeout:delay}=require('node:timers/promises');
const {lab}=require('./lab.cjs');
const {provider}=require('../provider.cjs');
const {authGateway}=require('../gate.cjs');
const digest=x=>crypto.createHash('sha256').update(x).digest('hex');
const origin='http://localhost:32912',owner='owner@example.test';

test('native Supabase Auth enrollment and membership lifecycle',async t=>{
  const pg=await lab(origin);
  t.after(()=>pg.close());
  const upstream=provider({url:pg.auth.url,origin,publishable:'fixture',lab:true});
  const config={pool:pg.pool,provider:upstream,ownerHash:digest(owner),secret:crypto.randomBytes(32),origin};
  const gate=authGateway(config), other=authGateway(config);
  const pass=()=>crypto.randomBytes(18).toString('hex');
  const adminPassword=pass(),guestPassword=pass();
  async function proof(email) {
    for(let i=0;i<40 && !pg.auth.mail.has(email);i++) await delay(50);
    assert.ok(pg.auth.mail.has(email));
    const r=await fetch(pg.auth.mail.get(email),{redirect:'manual'});
    const loc=new URL(r.headers.get('location'));assert.equal(loc.origin,origin);
    assert.ok(loc.searchParams.has('code'));
    return loc.searchParams.get('code');
  }
  await t.test('direct provider registration blocked by database, reserved handle and account binding',async()=>{
    await assert.rejects(upstream.begin('fraud@example.test','unissued',digest('invalid'),true));
    await assert.rejects(gate.join({name:'admin',email:'wrong@example.test'}),{status:403});
    await assert.rejects(gate.join({name:'other',email:owner}),{status:403});
    await assert.rejects(gate.verify(null),{status:401});
    const users=await pg.admin.query('select count(*) as n from auth.users');
    assert.equal(users.rows[0].n,'0');
  });
  let admin,rootToken,guest;
  await t.test('admin verified email, real password policy, login and tampered session',async()=>{
    const {proof:verifier}=await gate.join({name:'admin',email:owner});
    const code=await proof(owner);
    await assert.rejects(gate.setup({code,password:adminPassword},''),{status:403});
    await assert.rejects(gate.setup({code,password:pass().slice(0,4)},verifier),{status:422});
    const entry=await gate.setup({code,password:adminPassword},verifier);
    rootToken=entry.token;
    admin=await other.verify(entry.token);
    assert.equal(admin.handle,'admin');
    await assert.rejects(gate.verify('invalid'+entry.token),{status:401});
    await assert.rejects(gate.setup({code,password:adminPassword},verifier),{status:403});
    await assert.rejects(other.login({name:'admin',password:pass()}),{status:401});
    assert.equal((await gate.verify((await other.login({name:'admin',password:adminPassword})).token)).uid,admin.uid);
    await assert.rejects(gate.join({name:'admin',email:owner}),{status:409});
  });
  await t.test('the native provider rejects a synthetic four-character password independently of the UI and gateway',async()=>{
    const native=await upstream.login(owner,adminPassword);
    try{
      await assert.rejects(upstream.password(native.token,pass().slice(0,4)),{status:422,tag:'weak'});
    }finally{await upstream.release(native.token);}
  });
  await t.test('mail fallback accepts only this provider and never follows an arbitrary URL', async()=>{
    for (const link of ['https://example.invalid/verify?type=signup','https://other.invalid/?code='+pass(),
      pg.auth.url+'/verify?type=recovery&token=pkce_'+pass(), 'javascript:alert(1)']) {
      await assert.rejects(upstream.fromMail(link),{status:403,tag:'link'});
    }
    const code=pass();
    assert.equal(await upstream.fromMail('http://localhost:3000/?code='+code),code);
    assert.equal(await upstream.fromMail(origin+'/?code='+code),code);
  });
  await t.test('pending and rejected requests send no mail, cannot sign in and are counted once',async()=>{
    const member={name:'member',email:'member@example.test'};
    const denied={name:'denied',email:'denied@example.test'};
    assert.ok((await gate.join(member)).pending);
    assert.ok((await other.join(member)).pending);
    assert.ok((await gate.join(denied)).pending);
    assert.equal(pg.auth.mail.size,1);
    assert.equal((await gate.admin(admin,'count',{})).count,2);
    await assert.rejects(other.login({...member,password:guestPassword}),{status:401});
    const list=await gate.admin(admin,'list',{});
    const uid=list.items.find(x=>x.handle===denied.name).uid;
    await gate.admin(admin,'decide',{uid,decision:'rejected'});
    await assert.rejects(other.admin(admin,'decide',{uid,decision:'approved'}),{status:409});
    await assert.rejects(gate.join(denied),{status:403});
    assert.equal((await other.admin(admin,'count',{})).count,1);
  });
  await t.test('approved member signs in on two devices, cannot open admin or self-promote',async()=>{
    const uid=(await gate.admin(admin,'list',{})).items[0].uid;
    await gate.admin(admin,'decide',{uid,decision:'approved'});
    const email='member@example.test';
    const {proof:verifier}=await gate.join({name:'member',email});
    const link=pg.auth.mail.get(email);
    await assert.rejects(other.setup({link,password:guestPassword},''),{status:403});
    guest=await other.setup({link,password:guestPassword},verifier);
    const person=await gate.verify(guest.token);
    assert.notEqual(person.uid,admin.uid);
    const second=await gate.login({name:'member',password:guestPassword,remember:true});
    assert.equal((await other.verify(second.token)).uid,person.uid);
    await assert.rejects(gate.admin(person,'list',{}),{status:403});
    await assert.rejects(gate.admin(person,'decide',{uid,decision:'approved'}),{status:403});
    await pg.admin.query("update auth.users set raw_user_meta_data='{\"role\":\"admin\"}' where id=$1",[person.uid]);
    assert.equal((await other.verify(guest.token)).handle,'member');
    await other.logout(guest.token);
    await assert.rejects(gate.verify(guest.token),{status:401});
    assert.equal((await other.verify(second.token)).uid,person.uid);
    await pg.admin.query("update si_gate.members set state='rejected' where uid=$1",[person.uid]);
    await assert.rejects(gate.verify(second.token),{status:401});
    assert.equal((await gate.verify(rootToken)).uid,admin.uid);
  });
  await t.test('provider delivery failure leaves the application available and sends no external message',async()=>{
    const member={name:'mailfail',email:'deferred@example.test'};
    const blocked=authGateway({...config,provider:{...upstream,async begin(){
      throw Object.assign(Error('unavailable'),{status:503,tag:'mail'});
    }}});
    assert.equal((await blocked.join(member)).pending,true);
    const list=await other.admin(admin,'list',{});
    const {uid}=list.items.find(x=>x.handle===member.name);
    await other.admin(admin,'decide',{uid,decision:'approved'});
    await assert.rejects(blocked.join(member),{status:503,tag:'mail'});
    const state=await pg.admin.query('select state from si_gate.applications where uid=$1',[uid]);
    assert.equal(state.rows[0].state,'approved');
    assert.equal(pg.auth.mail.has(member.email),false);
    await assert.rejects(gate.login({...member,password:pass()}),{status:401});
    assert.equal((await pg.admin.query('select count(*) from si_gate.tickets where handle=$1',[member.name])).rows[0].count,'0');
  });
  await t.test('shared rate limit, safe logout and application data minimization',async()=>{
    for(let i=0;i<10;i++) await assert.rejects((i%2?gate:other).login({name:'absent',password:pass()}),{status:401});
    await assert.rejects(gate.login({name:'absent',password:pass()}),{status:429});
    await other.logout(rootToken);await assert.rejects(gate.verify(rootToken),{status:401});
    const rows=await pg.admin.query("select * from si_gate.applications");
    const stored=JSON.stringify(rows.rows);
    assert.ok(!stored.includes('@') && !stored.includes(guestPassword) && !stored.includes(adminPassword));
    for(const role of ['anon','authenticated','si_sync_writer']){
      assert.equal((await pg.admin.query("select has_schema_privilege($1,'si_gate','usage') as allowed",[role])).rows[0].allowed,false);
    }
  });
});
