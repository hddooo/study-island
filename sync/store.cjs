'use strict';
const { Pool } = require('pg');

function database(connectionString, ca) {
  const url = new URL(connectionString);
  if (!['postgresql:', 'postgres:'].includes(url.protocol) || !url.password ||
      url.search || url.hash || !/^si_sync_service(?:\.[a-z0-9]+)?$/.test(url.username) ||
      !/^(?:[a-z0-9-]+\.pooler\.supabase\.com|db\.[a-z0-9]+\.supabase\.co)$/.test(url.hostname) ||
      !['', '5432', '6543'].includes(url.port)) throw Error('Restricted Supabase connection required');
  // Reject URL parameters that could override TLS settings, including sslmode.
  const pool = new Pool({ connectionString, max: 3, idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 7000, ssl: { rejectUnauthorized: true, ...(ca ? { ca } : {}) } });
  pool.on('error', () => console.error('Database connection closed'));
  return pool;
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

module.exports = { database, exchange };
