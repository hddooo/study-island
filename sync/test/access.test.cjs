'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomBytes,randomInt}=require('node:crypto');
const {lab}=require('./lab.cjs');
const {access,provision}=require('../access.cjs');
test('ID only membership on PostgreSQL with separate replicas',async t=>{
  const {admin,pool,close}=await lab();
  t.after(close);
  const password=String(randomInt(10000)).padStart(4,'0');
  const conf={pool,owner:await provision(password),secret:randomBytes(32),origin:'http://localhost:4300'};
  const a=access(conf),b=access(conf);
  const login=(name,pass,ref=a.challenge(),ip='localhost')=>b.authenticate('login',{name,password:pass},ref,ip,'web');
  const join=(name,pass)=>a.authenticate('join',{name,password:pass},b.challenge(),'ip','web');
  let actor,token;
  await t.test('owner is pre-enrolled, admin cannot be requested and no signup email is used',async()=>{
    assert.equal((await admin.query('select count(*)::int n from auth.users')).rows[0].n,0);
    await assert.rejects(join('admin',password),{status:403});
    await assert.rejects(login('admin',password,''),{status:403});
    const once=a.challenge();
    ({token}=await login('admin',password,once));
    actor=await a.verify(token);assert.equal(actor.handle,'admin');
    await assert.rejects(login('admin',password,once),{status:403,tag:'expired'});
    const reset=access({...conf,owner:await provision(randomBytes(12).toString('hex'))});
    await assert.rejects(reset.verify(token),{status:401});
    assert.equal(JSON.stringify(actor).includes('verifier'),false);
  });
  await t.test('pending and rejected credentials denied, duplicate cannot set a new password',async()=>{
    assert.equal((await join('sample','x')).pending,true);
    await join('sample','y');await join('refused','x');
    await assert.rejects(login('sample','x'),{status:403,tag:'pending'});
    const queue=await a.admin(actor,'list',{});
    assert.equal(queue.count,2);
    assert.ok(queue.items.every(item=>Object.keys(item).sort().join()==='handle,requested,uid'));
    for(const row of queue.items)await b.admin(actor,'decide',{uid:row.uid,decision:row.handle==='sample'?'approved':'rejected'});
    await assert.rejects(login('refused','x'),{status:403});
    await assert.rejects(login('sample','y'),{status:401});
    const member=await b.verify((await login('sample','x')).token);
    await assert.rejects(b.admin(member,'list',{}),{status:403});
    assert.equal((await a.admin(actor,'count',{})).count,0);
    assert.equal((await admin.query('select count(*)::int n from auth.users')).rows[0].n,0);
    assert.equal((await admin.query("select count(distinct verifier)::integer as n from si_gate.accounts where handle<>'admin'")).rows[0].n,2);
  });
  await t.test('failed attempts persist and block a sixth try even on another instance and network',async()=>{
    for(let n=0;n<5;n++)await assert.rejects(login('sample','no',a.challenge(),'source'+n),{status:401});
    await assert.rejects(a.authenticate('login',{name:'sample',password:'x'},b.challenge(),'new','other'),{status:429});
    await admin.query("update si_gate.limits set expires=clock_timestamp()-interval '1 second'");
    assert.ok((await login('sample','x')).token);
    await a.logout(token);await assert.rejects(b.verify(token),{status:401});
  });
  await t.test('account table is private and cannot promote or edit the owner',async()=>{
    const client=await pool.connect();
    try {
      await client.query('begin; set local role si_gate_api');
      assert.equal((await client.query("update si_gate.accounts set state='rejected' where handle='admin'")).rowCount,0);
      await assert.rejects(client.query("update si_gate.accounts set handle='admin'"),{code:'42501'});
      await client.query('rollback');
      for(const role of ['anon','authenticated','si_sync_writer'])
        assert.equal((await admin.query("select has_table_privilege($1,'si_gate.accounts','SELECT') as allowed",[role])).rows[0].allowed,false);
    }finally{client.release();}
  });
});
