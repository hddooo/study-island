'use strict';
// Use only the matching Supabase project over validated HTTPS. A caller
// cannot change the URL, SQL, authentication header, or the database role.
function projectBridge(connection,authUrl,jwt) {
  const db=new URL(connection);
  const match=/^https:\/\/([a-z0-9]{20})\.supabase\.co\/auth\/v1$/.exec(authUrl);
  if(!match || db.hostname!=='db.'+match[1]+'.supabase.co' ||
     db.username!=='si_sync_service' || db.protocol!=='postgresql:' || db.pathname!=='/postgres' ||
     db.port!=='5432' || db.search || db.hash || !/^[a-f0-9]{64}$/.test(db.password) ||
     !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(jwt||''))throw Error('Project credentials');
  const target=new URL(authUrl).origin+'/functions/v1/study-database';
  const claims=JSON.parse(Buffer.from(jwt.split('.')[1],'base64url').toString());
  if(claims.role!=='anon' || claims.ref!==match[1])throw Error('Project identifier');
  const waiting=[];
  let active=0;
  async function post(op,args){
    const abort=AbortSignal.timeout(15000);
    const response=await fetch(target,{method:'POST',cache:'no-store',redirect:'error',signal:abort,
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+jwt,'x-region':'ap-southeast-1'},
      body:JSON.stringify({auth:db.password,op,args})});
    if(!response.headers.get('content-type')?.startsWith('application/json'))throw Error('Store unavailable');
    const data=await response.json();
    if(!response.ok){
      if(![400,401,403,409,429].includes(response.status)||!['limit','used','changed','denied'].includes(data.tag))
        throw Error('Store unavailable');
      throw Object.assign(Error('Request rejected'),{status:response.status,tag:data.tag});
    }
    if(!Object.hasOwn(data,'result'))throw Error('Store unavailable');
    return data.result;
  }
  return {
    async callStudy(op,args){
      if(waiting.length>=24)throw Error('Busy');
      if(active>=3)await new Promise(next=>waiting.push(next));
      else active++;
      try{return await post(op,args);}
      finally{if(waiting.length)waiting.shift()();else active--;}
    },
    end:async()=>{}
  };
}
module.exports={projectBridge};
