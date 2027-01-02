import pg from 'npm:pg@8.23.1';
import { worker } from './worker.mjs';
// Inject the public CA certificate and server-only verifier during deployment.
// Credentials are never included in this source or the function bundle.
import { verifier, ca } from './deployment.ts';
const project = new URL(Deno.env.get('SUPABASE_URL')||'').hostname;
if(!/^[a-z0-9]{20}\.supabase\.co$/.test(project))throw Error('Project');
Deno.serve(worker({verifier, connect:(password:string)=>{
  const pool=new pg.Pool({
    user:'si_sync_service',database:'postgres',host:'db.'+project,port:5432,password,
    ssl:{ca,rejectUnauthorized:true,servername:'db.'+project},connectionTimeoutMillis:6500,
    max:2,idleTimeoutMillis:8000,application_name:'study-island'
  });
  pool.on('error',()=>console.error('Study connection closed'));
  return pool;
}}));
