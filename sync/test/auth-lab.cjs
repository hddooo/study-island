// Native Supabase Auth plus disposable loopback SMTP and PostgreSQL.
// No live provider endpoint or account credentials are used here.
'use strict';
const {SMTPServer}=require('smtp-server');
const {randomBytes}=require('node:crypto');
const {once}=require('node:events');
const {spawn}=require('node:child_process');
const {createServer}=require('node:net');
const {setTimeout:delay}=require('node:timers/promises');

async function service(admin,dir,origin) {
  if (!/^http:\/\/localhost:\d+$/.test(origin) || !process.env.AUTH_TEST_BIN) throw Error('Loopback Auth test configuration required');
  const mail=new Map();
  const smtp=new SMTPServer({disabledCommands:['AUTH','STARTTLS'],authOptional:true,disableReverseLookup:true,
    onRcptTo(address,_session,cb){cb(address.address.endsWith('@example.test')?null:Error('Synthetic recipients only'));},
    onData(stream,session,cb){
      let body='';
      stream.on('data',b=>body+=b.toString());
      stream.on('end',()=>{
        body=body.replace(/=\r?\n/g,'').replace(/=3D/gi,'=').replaceAll('&amp;','&');
        const link=body.match(/https?:\/\/(?:127\.0\.0\.1|localhost):\d+\/verify\?[^"\s<>]+/)?.[0];
        if(link) mail.set(session.envelope.rcptTo[0].address,link);
        cb();
      });
    }});
  smtp.listen(0,'127.0.0.1');await once(smtp.server,'listening');
  const sock=createServer();sock.listen(0,'127.0.0.1');await once(sock,'listening');
  const port=sock.address().port;
  await new Promise(ok=>sock.close(ok));
  const url='http://127.0.0.1:'+port;
  await admin.query('create role postgres nologin;create role supabase_auth_admin login;create schema auth authorization supabase_auth_admin;alter role supabase_auth_admin set search_path=auth;');
  const env={
    API_EXTERNAL_URL:url, GOTRUE_API_HOST:'127.0.0.1',GOTRUE_API_PORT:String(port),
    GOTRUE_SITE_URL:origin+'/', GOTRUE_URI_ALLOW_LIST:origin+'/**', GOTRUE_DB_DRIVER:'postgres',
    GOTRUE_DB_DATABASE_URL:'postgres://supabase_auth_admin@localhost/postgres?sslmode=disable&host='+encodeURIComponent(dir)+'&search_path=auth',
    GOTRUE_JWT_SECRET:randomBytes(48).toString('hex'), GOTRUE_JWT_AUD:'authenticated',GOTRUE_JWT_DEFAULT_GROUP_NAME:'authenticated',
    GOTRUE_EXTERNAL_EMAIL_ENABLED:'true', GOTRUE_MAILER_AUTOCONFIRM:'false',GOTRUE_SMTP_HOST:'127.0.0.1',
    GOTRUE_SMTP_PORT:String(smtp.server.address().port),GOTRUE_SMTP_ADMIN_EMAIL:'lab@example.test',
    GOTRUE_SMTP_SENDER_NAME:'Test',GOTRUE_SMTP_MAX_FREQUENCY:'1s',GOTRUE_MAILER_URLPATHS_CONFIRMATION:'/verify',
    GOTRUE_MAILER_URLPATHS_MAGIC_LINK:'/verify',GOTRUE_RATE_LIMIT_EMAIL_SENT:'50',GOTRUE_LOG_LEVEL:'error',
  };
  const child=spawn(process.env.AUTH_TEST_BIN,[],{env,stdio:['ignore','pipe','pipe']});
  const hints=[];
  const record=b=>{
    // Keep only generic startup errors in this private test process.
    const str=b.toString().toLowerCase();
    for (const m of str.matchAll(/.{0,65}(?:does not exist|permission denied).{0,30}/g)) hints.push(m[0].replace(/[^a-z _-]/g,""));
    for(const pattern of ['connection refused','permission denied','does not exist','migration','failed to connect','environment','missing','extension','invalid configuration','smtp','authentication failed']) {
      if(str.includes(pattern)) hints.push(pattern);
    }
  };
  child.stdout.on('data',record);child.stderr.on('data',record);
  const close=async()=>{
    if(child.exitCode==null && child.signalCode==null) {child.kill('SIGTERM');await once(child,'exit');}
    smtp.close();
  };
  for(let i=0;i<140;i++){
    if(child.exitCode!=null) break;
    try {if ((await fetch(url+'/health')).ok) return {url,mail,close};} catch {}
    await delay(80);
  }
  await close();throw Error('Auth startup: '+[...new Set(hints)].join(','));
}
module.exports={service};
