'use strict';
const { randomBytes,randomUUID,sign }=require('node:crypto');
const { once }=require('node:events');
const assert=require('node:assert/strict');
const test=require('node:test');
const { lab,fixture }=require('./lab.cjs');
const { serve,message }=require('../server.cjs');
const { database }=require('../store.cjs');
const relay=require('../../api/sync.js');
const origin='http://localhost:3280';
function packet(user, items=[], cursor=0, override={}, site=origin) {
  const body={v:1,at:Date.now(),nonce:randomUUID(),cursor,items,...override};
  return {...body,signature:sign('sha256',message(site,body),
    {key:user.privateKey,dsaEncoding:'ieee-p1363'}).toString('base64')};
}
const item=()=>({id:randomUUID(),box:randomBytes(48).toString('base64')});

test('Render protocol with two replicas and actual restricted PostgreSQL role',async t=>{
  const {pool,admin,close}=await lab();
  const a=fixture(), b=fixture(), unknown=fixture();
  const servers=[serve({pool,owners:[a,b],origin}),serve({pool,owners:[a,b],origin})];
  t.after(async()=>{for(const s of servers)s.close(); await close();});
  for(const s of servers){s.listen(0,'127.0.0.1');await once(s,'listening');}
  const urls=servers.map(s=>'http://127.0.0.1:'+s.address().port);
  const send=async (body,index=0)=>{
    const r=await fetch(urls[index]+'/v1/sync',{method:'POST',body:JSON.stringify(body),headers:{'Content-Type':'application/json'}});
    assert.match(r.headers.get('cache-control'),/no-store/);
    return {status:r.status,body:await r.json()};
  };
  await t.test('health does not expose data and anonymous requests cannot read',async()=>{
    assert.deepEqual(await (await fetch(urls[0]+'/health')).json(),{ok:true});
    assert.equal((await fetch(urls[0]+'/v1/sync')).status,404);
    assert.equal((await send({})).status,400);
    assert.equal((await send(packet(unknown))).status,401);
  });
  await t.test('signed scope, timestamp, envelope bounds, no free text or owner field',async()=>{
    assert.equal((await send(packet(a,[],0,{at:Date.now()-125000}))).status,428);
    assert.equal((await send(packet(a,[],0,{},'https://else.invalid'))).status,401);
    const tampered=packet(a,[item()]);tampered.items[0]=item();
    assert.equal((await send(tampered)).status,401);
    for(const extra of [{owner_id:b.id},{email:'invalid'}, {cursor:-1}, {items:[{...item(),stem:'invalid'}]},
        {items:[{id:randomUUID(),box:'plaintext'}]},{items:Array.from({length:33},item)}]) {
      assert.equal((await send({...packet(a),...extra})).status,400);
    }
    assert.equal((await send({tooLarge:'a'.repeat(361000)})).status,413);
  });
  const row=item(), first=packet(a,[row]);
  await t.test('cross-replica replay blocked, lost response safe to retry and changed ID collision rejected',async()=>{
    const both=await Promise.all([send(first),send(first,1)]);
    assert.deepEqual(both.map(r=>r.status).sort(),[200,409]);
    assert.equal((await send(packet(a,[row]))).body.revision,1);
    assert.equal((await send(packet(a,[{...item(),id:row.id}]))).status,409);
    assert.equal((await send(packet(a,[],2))).status,409);
    assert.deepEqual((await send(packet(b))).body.rows,[]);
    assert.equal((await send(packet(b,[{...item(),id:row.id}]))).body.revision,1);
  });
  await t.test('single commit order for concurrent submissions, paged queries and contiguous cursors',async()=>{
    const many=Array.from({length:5},()=>Array.from({length:25},item));
    const writes=await Promise.all(many.map((items,i)=>send(packet(a,items),i%2)));
    assert.ok(writes.every(r=>r.status===200));
    const page1=(await send(packet(a))).body;
    const page2=(await send(packet(a,[],page1.rows.at(-1).seq))).body;
    const rows=page1.rows.concat(page2.rows);
    assert.equal(page1.revision,126);assert.equal(page1.rows.length,96);
    assert.deepEqual(rows.map(x=>x.seq),Array.from({length:126},(_,i)=>i+1));
    assert.deepEqual(new Set(rows.map(x=>x.id)),new Set([row,...many.flat()].map(x=>x.id)));
    assert.deepEqual((await send(packet(b,[],1))).body.rows,[]);
  });
  await t.test('database RLS, forced isolation, restricted app role, no update or delete, no owner after pool reuse',async()=>{
    const r=await admin.query("select relrowsecurity,relforcerowsecurity from pg_class where relnamespace='si_sync'::regnamespace and relkind='r'");
    assert.equal(r.rowCount,3);assert.ok(r.rows.every(x=>x.relrowsecurity && x.relforcerowsecurity));
    for(const role of ['anon','authenticated']) {
      const grant=await admin.query("select has_schema_privilege($1,'si_sync','usage') as usage",[role]);
      assert.equal(grant.rows[0].usage,false);
    }
    const db=await pool.connect();
    try {
      await assert.rejects(db.query('select * from si_sync.op'),{code:'42501'});
      await db.query('begin; set local role si_sync_writer');
      assert.equal((await db.query('select * from si_sync.op')).rowCount,0);
      await db.query("select set_config('si.owner_id',$1,true)",[a.id]);
      assert.equal((await db.query('select * from si_sync.op where owner_id=$1',[b.id])).rowCount,0);
      assert.equal((await db.query('select * from si_sync.op')).rowCount,126);
      await assert.rejects(db.query('insert into si_sync.op(owner_id,seq,id,box) values($1,555,$2,$3)',
        [b.id,randomUUID(),randomBytes(32)]),{code:'42501'});
      await db.query('rollback');
      for(const sql of ['delete from si_sync.op','update si_sync.op set seq=1','select * from si_sync.op where false;set local role labowner']) {
        await db.query('begin;set local role si_sync_writer');
        assert.equal((await db.query('select * from si_sync.op')).rowCount,0);
        await assert.rejects(db.query(sql),{code:'42501'});await db.query('rollback');
      }
    } finally {db.release();}
  });
  await t.test('free server rate limit and Retry-After',async()=>{
    const s=serve({pool,owners:[a],origin,limit:1}); s.listen(0,'127.0.0.1'); await once(s,'listening');
    const go=()=>fetch('http://127.0.0.1:'+s.address().port+'/v1/sync',{method:'POST',body:'{}',headers:{'Content-Type':'application/json'}});
    try {await go();const limited=await go();assert.equal(limited.status,429);assert.ok(+limited.headers.get('retry-after')>0);}
    finally {s.close();}
  });
});

test('fail-closed relay, database URI allowlist and no credential forwarding',async t=>{
  assert.throws(()=>database('postgres://bad.invalid/postgres'));
  const original=global.fetch;
  t.after(()=>{global.fetch=original;delete process.env.SYNC_RENDER_ORIGIN;});
  const req={method:'POST',headers:{origin:'https://study-island-sigma.vercel.app',host:'study-island-sigma.vercel.app',
    'content-type':'application/json',cookie:'not-forwarded',authorization:'not-forwarded'},body:{v:1}};
  const res={setHeader(){},end(){}};
  delete process.env.SYNC_RENDER_ORIGIN;
  await relay(req,res);assert.equal(res.statusCode,404);
  process.env.SYNC_RENDER_ORIGIN='https://not-render.invalid';
  await relay(req,res);assert.equal(res.statusCode,404);
  process.env.SYNC_RENDER_ORIGIN='https://sync-lab.onrender.com';
  let forwarded;
  global.fetch=async(url,args)=>{forwarded=[url,args];return Response.json({v:1});};
  await relay({...req,headers:{...req.headers,origin:'https://else.invalid'}},res);assert.equal(res.statusCode,403);
  await relay(req,res);assert.equal(res.statusCode,200);assert.equal(forwarded[0],'https://sync-lab.onrender.com/v1/sync');
  assert.equal(forwarded[1].redirect,'error');assert.deepEqual(forwarded[1].headers,{'Content-Type':'application/json'});
});
