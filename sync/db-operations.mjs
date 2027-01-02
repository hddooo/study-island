// Named, parameterized operations shared between the native pg pool and
// the private database worker. No request value is used as SQL or a role.
import { Buffer } from 'node:buffer';
const invalid=(status,tag='denied')=>{throw Object.assign(Error('Access unavailable'),{status,tag});};
export function invoke(pool,op,args={}){
  return pool.callStudy ? pool.callStudy(op,args) : perform(pool,op,args);
}
export async function perform(pool,op,args){
  if(op==='sync')return exchange(pool,args.owner,args.request);
  const client=await pool.connect();
  let discard=false;
  try{
    await client.query('begin;set local role si_gate_api');
    await client.query("set local statement_timeout='6s'");
    const result=await member(client,op,args);
    await client.query('commit');
    return result??null;
  }catch(e){
    try{await client.query('rollback');}catch{discard=true;}
    throw e;
  }finally{client.release(discard);}
}

async function member(db,op,args){
  const {name,uid,digest,emailHash}=args;
  const bytes=x=>{
    if(typeof x!=='string'||!/^[a-f0-9]{64}$/.test(x))invalid(400);
    return Buffer.from(x,'hex');
  };
  if(op.startsWith('account.'))return account(db,op.slice(8),args,bytes);
  const identity=async()=>(await db.query('select * from si_gate.identity_for($1)',[name])).rows[0];
  switch(op){
    case 'ready':
      await db.query('select uid from si_gate.members where false');
      await db.query('set local role si_sync_writer');
      await db.query('select owner_id from si_sync.op where false');
      return true;
    case 'quota':{
      await db.query('delete from si_gate.limits where expires<=clock_timestamp()');
      const count=async key=>(await db.query(
        "insert into si_gate.limits(bucket,expires) values($1,clock_timestamp()+interval '5 minutes') "+
        "on conflict(bucket) do update set hits=si_gate.limits.hits+1 returning hits",[bytes(key)])).rows[0].hits;
      return await count(args.total)<=60 && await count(digest)<=(args.join?3:10);
    }
    case 'apply': {
      const hash=bytes(emailHash);
      await db.query('insert into si_gate.applications(handle,email_hash) values($1,$2) on conflict do nothing',[name,hash]);
      const request=await db.query('select state from si_gate.applications where handle=$1 and email_hash=$2',[name,hash]);
      return request.rows[0]?.state;
    }
    case 'reserve': {
      const old=await identity();
      if(old){
        if(old.email!==args.email || old.state!=='setup')invalid(409,'used');
        return true;
      }
      await db.query('delete from si_gate.tickets where expires<=clock_timestamp()');
      const reservation=await db.query('insert into si_gate.tickets(handle,email_hash,digest) values($1,$2,$3) on conflict do nothing',[name,bytes(emailHash),bytes(digest)]);
      if(!reservation.rowCount)invalid(429,'limit');
      return false;
    }
    case 'cancelTicket':
      await db.query('delete from si_gate.tickets where digest=$1',[bytes(digest)]);return true;
    case 'grant':{
      await db.query('delete from si_gate.sessions where expires<=clock_timestamp()');
      const row=await db.query("insert into si_gate.sessions(digest,uid,expires) select $1,uid,clock_timestamp()+$3::integer*interval '1 second' from si_gate.members where uid=$2 and state='approved'",[bytes(digest),uid,args.ttl]);
      if(!row.rowCount)invalid(403);
      return true;
    }
    case 'candidate':return (await db.query("select uid,handle,state from si_gate.members where uid=$1 and state='setup'",[uid])).rows[0];
    case 'identity':return identity();
    case 'approveSetup':{
      const changed=await db.query("update si_gate.members set state='approved',requested=clock_timestamp() where uid=$1 and state='setup'",[uid]);
      if(!changed.rowCount)invalid(409,'used');
      return true;
    }
    case 'check':return (await db.query(
      "select m.uid,m.handle from si_gate.sessions s join si_gate.members m on m.uid=s.uid "+
      "where digest=$1 and s.expires>clock_timestamp() and m.state='approved'",[bytes(digest)])).rows[0];
    case 'logout':
      await db.query('delete from si_gate.sessions where digest=$1',[bytes(digest)]);return true;
    case 'count':case 'list':case 'decide':{
      const admin=await db.query("select uid from si_gate.members where handle='admin' and uid=$1 and state='approved'",[args.actor]);
      if(!admin.rowCount)invalid(403);
      if(op==='decide'){
        if(!['approved','rejected'].includes(args.decision)||typeof uid!=='string'||!/^[a-f0-9-]{36}$/.test(uid))invalid(400);
        const update=await db.query("update si_gate.applications set state=$1 where uid=$2 and state='pending' and handle<>'admin' returning uid",[args.decision,uid]);
        if(!update.rowCount)invalid(409,'changed');
      }
      const count=(await db.query("select count(*)::integer as n from si_gate.applications where state='pending'")).rows[0].n;
      if(op==='count')return {count};
      const items=(await db.query("select uid,handle,requested from si_gate.applications where state='pending' order by requested limit 100")).rows;
      return {items,count};
    }
    default:invalid(400);
  }
}
const reject = status => { throw Object.assign(new Error('Invalid request'), { status }); };
async function exchange(pool, owner, request) {
  const { nonce, cursor, items } = request;
  const db = await pool.connect();
  let discard = false;
  try {
    await db.query('begin');
    await db.query("set local statement_timeout = '6s'");
    await db.query("set local lock_timeout = '3s'");
    await db.query('set local role si_sync_writer');
    await db.query("select set_config('si.owner_id', $1, true)", [owner]);
    // A single row lock per owner gives a gap-free commit order even on two
    // replicas. A cursor never jumps over a slower transaction.
    await db.query('insert into si_sync.heads(owner_id) values($1) on conflict do nothing', [owner]);
    const head = await db.query('select revision from si_sync.heads where owner_id=$1 for update', [owner]);
    let revision = Number(head.rows[0].revision);
    if (cursor > revision) reject(409);
    await db.query('delete from si_sync.nonce where owner_id=$1 and expires <= clock_timestamp()', [owner]);
    const used = await db.query('insert into si_sync.nonce(owner_id,nonce) values($1,$2) on conflict do nothing', [owner, nonce]);
    if (!used.rowCount) reject(409);

    if (items.length) {
      const saved = await db.query('select id,box from si_sync.op where owner_id=$1 and id=any($2::uuid[])',
        [owner, items.map(x=>x.id)]);
      const before = new Map(saved.rows.map(x=>[x.id, x.box.toString('base64')]));
      const append = items.filter(x=>{
        if (!before.has(x.id)) return true;
        if (before.get(x.id) !== x.box) reject(409);
        return false;
      });
      if (append.length) {
        await db.query(`insert into si_sync.op(owner_id,seq,id,box)
          select $1, $2::bigint + pos, id, decode(box,'base64')
          from unnest($3::uuid[], $4::text[]) with ordinality as v(id,box,pos)`,
          [owner, revision, append.map(x=>x.id), append.map(x=>x.box)]);
        revision += append.length;
        await db.query('update si_sync.heads set revision=$2 where owner_id=$1', [owner, revision]);
      }
    }
    const page = await db.query('select seq,id,box from si_sync.op where owner_id=$1 and seq>$2 order by seq limit 96', [owner,cursor]);
    const rows = page.rows.map(row=>({ seq:Number(row.seq), id:row.id, box:row.box.toString('base64') }));
    await db.query('commit');
    return { v:1, revision, rows };
  } catch (error) {
    try { await db.query('rollback'); } catch { discard=true; }
    throw error;
  } finally { db.release(discard); }
}

async function account(db,op,args,bytes){
  const {name,uid,digest}=args;
  switch(op){
    case 'ready':{
      const check=await db.query("select 1 from si_gate.accounts where handle='admin' and state='approved'");
      if(check.rowCount!==1)throw Error('Owner setup');
      await db.query('select digest from si_gate.web_sessions where false');
      await db.query('select digest from si_gate.presented where false');
      await db.query('set local role si_sync_writer');
      await db.query('select owner_id from si_sync.op where false');
      return true;
    }
    case 'attempt':{
      if(!Array.isArray(args.buckets)||args.buckets.length!==5)invalid(400);
      await db.query('delete from si_gate.presented where expires<=clock_timestamp()');
      const presented=await db.query('insert into si_gate.presented(digest) values($1) on conflict do nothing',[bytes(digest)]);
      if(!presented.rowCount)return {replay:true};
      await db.query('delete from si_gate.limits where expires<=clock_timestamp()');
      const limits=[[300,90],[300,60],[900,24],[900,args.join?3:5],[86400,args.join?8:12]];
      for(let i=0;i<limits.length;i++){
        const [seconds,max]=limits[i];
        const result=await db.query("insert into si_gate.limits(bucket,expires) values($1,clock_timestamp()+$2::integer*interval '1 second') "+
         "on conflict(bucket) do update set hits=least(si_gate.limits.hits+1,1000) returning hits",[bytes(args.buckets[i]),seconds]);
        // Commit the counters also for blocked attempts.
        if(result.rows[0].hits>max)return {blocked:true};
      }
      const member=args.join?null:(await db.query('select uid,state,verifier from si_gate.accounts where handle=$1',[name])).rows[0];
      return {member:member||null};
    }
    case 'request':
      if(name==='admin')invalid(403);
      await db.query("insert into si_gate.accounts(handle,verifier) values($1,$2) on conflict do nothing",[name,args.hash]);
      return true;
    case 'grant':{
      if(![86400,2592000].includes(args.ttl)||args.buckets.length!==2)invalid(400);
      await db.query('delete from si_gate.web_sessions where expires<=clock_timestamp()');
      const row=await db.query("insert into si_gate.web_sessions(digest,uid,expires) select $1,uid,clock_timestamp()+$3::integer*interval '1 second' "+
         "from si_gate.accounts where uid=$2 and state='approved'",[bytes(digest),uid,args.ttl]);
      if(!row.rowCount)invalid(403);
      for(const bucket of args.buckets)await db.query('delete from si_gate.limits where bucket=$1',[bytes(bucket)]);
      return true;
    }
    case 'check':return (await db.query("select a.uid,a.handle from si_gate.web_sessions s join si_gate.accounts a on a.uid=s.uid "+
      "where digest=$1 and s.expires>clock_timestamp() and a.state='approved'",[bytes(digest)])).rows[0];
    case 'logout':await db.query('delete from si_gate.web_sessions where digest=$1',[bytes(digest)]);return true;
    case 'count':case 'list':case 'decide':{
      const admin=await db.query("select uid from si_gate.accounts where handle='admin' and uid=$1 and state='approved'",[args.actor]);
      if(!admin.rowCount)invalid(403);
      if(op==='decide'){
        if(!['approved','rejected'].includes(args.decision)||typeof uid!=='string'||!/^[a-f0-9-]{36}$/.test(uid))invalid(400);
        const update=await db.query("update si_gate.accounts set state=$1 where uid=$2 and state='pending' and handle<>'admin' returning uid",[args.decision,uid]);
        if(!update.rowCount)invalid(409,'changed');
      }
      const count=(await db.query("select count(*)::integer as n from si_gate.accounts where state='pending'")).rows[0].n;
      if(op==='count')return {count};
      const items=(await db.query("select uid,handle,requested from si_gate.accounts where state='pending' order by requested limit 100")).rows;
      return {items,count};
    }
    default:invalid(400);
  }
}
