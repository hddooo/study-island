// Disposable, local-only, Unix socket PostgreSQL. No production URL accepted.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { tmpdir } = require('node:os');
const { Pool } = require('pg');
const { generateKeyPairSync, randomUUID } = require('node:crypto');

async function lab() {
  const dir=fs.mkdtempSync(path.join(tmpdir(),'si-lab-'));
  const run=(name,args)=>execFileSync(path.join(process.env.PG_TEST_BIN || '',name),args,{stdio:'pipe'});
  const data=path.join(dir,'data');
  const stop=()=>run('pg_ctl',['-D',data,'-m','fast','-w','stop']);
  run('initdb',['-D',data,'-A','trust','-E','UTF8','--locale=C','-U','labowner','--no-instructions']);
  run('pg_ctl',['-D',data,'-l',path.join(dir,'pg.log'),'-o',"-k "+dir+" -c listen_addresses='' -c log_min_error_statement=panic",'-w','start']);
  process.once('exit',stop);
  const connect=user=>new Pool({ host:dir, database:'postgres', user, max:4, port:5432, ssl:false });
  const admin=connect('labowner');
  await admin.query('create role anon;create role authenticated;create role si_sync_service login noinherit;');
  const migrations=path.resolve(__dirname,'../supabase/migrations');
  for (const sql of fs.readdirSync(migrations).sort()) await admin.query(fs.readFileSync(path.join(migrations,sql),'utf8'));
  await admin.query('grant si_sync_writer to si_sync_service');
  const pool=connect('si_sync_service');
  return {pool,admin,async close(){
    await pool.end();
    await admin.end();
    stop();
    process.off('exit',stop);
    fs.rmSync(dir,{recursive:true,force:true});
  }};
}
function fixture() {
  const { publicKey,privateKey }=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
  return { id:randomUUID(), privateKey, publicKey:publicKey.export({type:'spki',format:'der'}).toString('base64') };
}
module.exports={lab,fixture};
