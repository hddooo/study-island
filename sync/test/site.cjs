// Disposable loopback-only harness. Native PostgreSQL and Supabase Auth.
// Only synthetic packet data. No real account, key or outbound mail.
const {provider}=require('../provider.cjs');
'use strict';
const { lab }=require('./lab.cjs');
const { serve }=require('../server.cjs');
const { crc32, deflateSync }=require('node:zlib');
const crypto=require('node:crypto');
const path=require('node:path');
const os=require('node:os');
const fs=require('node:fs');
const http=require('node:http');
const { once }=require('node:events');
const root=path.resolve(__dirname,'../..');
const dist=path.join(root,'dist-account');
const policy=require('../../vercel.json').headers[0].headers;
const png32=i=>{
  const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b;};
  const chunk=(name,body)=>{
    const content=Buffer.concat([Buffer.from(name),body]);
    return Buffer.concat([u32(body.length),content,u32(crc32(content))]);
  };
  const data=Buffer.concat(Array.from({length:12},(_,j)=>Buffer.concat([Buffer.alloc(1),Buffer.alloc(96,Buffer.from([i%256,Math.floor(i/256),j*20]))])));
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',Buffer.concat([u32(32),u32(12),Buffer.from([8,2,0,0,0])])),
    chunk('IDAT',deflateSync(data)),chunk('IEND',Buffer.alloc(0))]);
};
function seal(data,key,aad) {
  const iv=crypto.randomBytes(12);
  const cipher=crypto.createCipheriv('aes-256-gcm',key,iv);
  if(aad) cipher.setAAD(Buffer.from(aad));
  return Buffer.concat([iv,cipher.update(data),cipher.final(),cipher.getAuthTag()]);
}
function fixtures(dir,{vault,local}) {
  const papers=JSON.parse(require('../material.cjs').lessons(root).get('papers'));
  for(const paper of papers) for(const q of paper.questions) delete q.figure;
  for (const folder of ['data','annual-sealed','sealed']) fs.mkdirSync(path.join(dir,folder));
  fs.writeFileSync(path.join(dir,'data/career_exams.json'),JSON.stringify(papers));
  // Exercise the same 10+1+1 slot boundaries as the sealed supplement.
  // Reuse one previously published sheet; this tests wiring, not old answers.
  for(const [i,year] of [2018,2019,2020,2021,2022,2023,2023,2024,2025,2026,2023,2023].entries()){
    const slot=1501+i,subject=i===10?'정보보호론':i===11?'시스템·네트워크보안':'정보보안관리 및 법규';
    const extra={slot,year,subject,title:'격리용 연습',questions:papers[0].questions.map((q,j)=>({...q,id:'lab-annual-'+slot+'-'+j}))};
    fs.writeFileSync(path.join(dir,'annual-sealed',slot+'.pack'),seal(Buffer.from(JSON.stringify(extra)),local,'si-annual-v1:'+slot));
  }
  const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
  const crop=b=>({size:b.length,width:32,height:12,sha256:hash(b)});
  const slots=[];
  const books=[1200,100,100,100].map((n,j)=>({source:hash('lab'+j),pages:2000,items:Array.from({length:n},(_,k)=>{
    const slot=slots.length+1, subject=1+k%(j||k<900?5:4), number=k+1;
    const scan=png32(slot),solution=png32(slot+2000);
    const section=subject<3?'s12-1':'s19-1';
    slots.push(seal(Buffer.concat([scan,solution]),vault,'SI-packet-v1|'+slot));
    return {slot,subject,number,type:'격리 검증',page:slot,explanationPage:slot,answer:0,topic:section,optionCount:4,
      tier:'apply',variant:'synthetic-'+slot,verified:true,scan:crop(scan),solution:crop(solution),tip:'격리 시험용 풀이'};
  })}));
  // Exact former v1 browser format, produced independently with test keys.
  const identity=books[0].items.map(q=>['book-'+q.subject+'-'+q.number,q.answer,q.scan.sha256])
    .sort((a,b)=>Number(a[0].split('-')[1])-Number(b[0].split('-')[1]));
  const key='si_exam_book_v1_'+books[0].source+'_'+hash(JSON.stringify(identity));
  const legacy={};
  const old=(mode,results,scores)=>{
    const id=key+'_'+mode+'_v1';
    const buf=seal(Buffer.from(JSON.stringify({version:1,results,scores})),local,id);
    legacy[id]=JSON.stringify({iv:buf.subarray(0,12).toString('base64'),body:buf.subarray(12).toString('base64')});
  };
  old('upper',{'book-1-41':{pick:2,answered:true,count:4,at:1250}},
    [{score:75,total:40,correct:30,blank:0,number:9,subject:0,at:4200,first:true}]);
  old('seen',{'synthetic-36':{pick:-1,count:1,at:500}},[]);
  const index=Buffer.from(JSON.stringify({v:1,refs:[],books,plan:{basic:{},mock:{},pool:{1:[],2:[],3:[],4:[],5:[]}}}));
  fs.writeFileSync(path.join(dir,'sealed/0.pack'),seal(index,vault,'SI-packet-v1|0'));
  for(let n=1;n<=15;n++) {
    const page=slots.slice((n-1)*100,n*100), offsets=Buffer.alloc(404);
    let size=offsets.length;
    page.forEach((buf,i)=>{offsets.writeUInt32LE(size,i*4);size+=buf.length;});
    offsets.writeUInt32LE(size,400);
    fs.writeFileSync(path.join(dir,'sealed',n+'.pack'),Buffer.concat([offsets,...page]));
  }
  return {legacy,key};
}
async function main(){
  if (process.env.VERCEL || process.env.RENDER || !process.send) throw Error('Test child only');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'si-papers-'));
  const creds={local:crypto.randomBytes(32),vault:crypto.randomBytes(32)};
  const original=fixtures(dir,creds);
  let origin, upstream;
  const local=http.createServer(async(req,res)=>{
    const stop=n=>{res.statusCode=n;res.end();};
    try {
      if ('http://'+req.headers.host!==origin) return stop(403);
      for(const h of policy) res.setHeader(h.key,h.value.replace('; upgrade-insecure-requests',''));
      const url=new URL(req.url,origin);
      if (url.pathname==='/api/exam') {
        if(req.method!=='POST')return stop(401);
        const proxy=http.request(upstream+'/v1/site',{method:req.method,headers:{
          'Content-Type':req.headers['content-type']||'',cookie:req.headers.cookie||'',origin:req.headers.origin||''}},
          reply=>{res.writeHead(reply.statusCode,reply.headers);reply.pipe(res);});
        proxy.on('error',()=>stop(503));
        req.pipe(proxy);return;
      }
      const file=path.resolve(dist,'.'+(url.pathname==='/'?'/index.html':url.pathname));
      if(!file.startsWith(dist+path.sep) || !fs.statSync(file,{throwIfNoEntry:false})?.isFile())return stop(404);
      res.setHeader('Cache-Control','no-store');
      const types={js:'text/javascript',css:'text/css',json:'application/json',html:'text/html',svg:'image/svg+xml',png:'image/png',jpg:'image/jpeg'};
      res.setHeader('Content-Type',types[path.extname(file).slice(1)]||'application/octet-stream');
      fs.createReadStream(file).pipe(res);
    } catch {stop(500);}
  });
  local.listen(0,'127.0.0.1');await once(local,'listening');
  origin='http://localhost:'+local.address().port;
  const pg=await lab(origin);
  const ownerHash=crypto.createHash('sha256').update('owner@example.test').digest('hex');
  const auth=provider({url:pg.auth.url,origin,publishable:'fixture',lab:true});
  const api=serve({pool:pg.pool,origin,auth,ownerHash,root,archive:dir,vault:creds.vault,legacy:creds.local});
  api.listen(0,'127.0.0.1');await once(api,'listening');
  upstream='http://127.0.0.1:'+api.address().port;
  process.send({origin,...original});
  process.on('message',async action=>{
    if(action.email){
      for(let i=0;i<60&&!pg.auth.mail.has(action.email);i++) await new Promise(r=>setTimeout(r,50));
      const r=await fetch(pg.auth.mail.get(action.email),{redirect:'manual'});
      const url=new URL(r.headers.get('location'));
      if(url.origin!==origin||!url.searchParams.has('code'))throw Error('lab verification link');
      process.send({link:url.href});return;
    }
    if (action!=='inspect') return;
    const {rows}=await pg.admin.query('select owner_id,id,box from si_sync.op');
    const allowed={
      begin:'at clock first ids key kind lesson number paper retry run slot subject',
      step:'at clock flag i kind pick prev run stage',finish:'at clock kind picks run',
      import:'at clock field key kind rows',quiz:'at clock ids kind pick',read:'at clock kind mark topic'
    };
    const safe=rows.every(({id,box,owner_id})=>{
      const key=crypto.hkdfSync('sha256',creds.local,owner_id,'SI-v2-sync',32);
      const dec=crypto.createDecipheriv('aes-256-gcm',key,box.subarray(0,12));
      dec.setAuthTag(box.subarray(-16));
      dec.setAAD(Buffer.from('si-sync-v2:'+id));
      const plain=Buffer.concat([dec.update(box.subarray(12,-16)),dec.final()]).toString('utf8');
      const obj=JSON.parse(plain);
      return allowed[obj.kind]===Object.keys(obj).sort().join(' ') &&
        !/[가-힣@]|data:image|https?:|\\.png|privateKey|password|explanation|solution|correct|stem/i.test(plain);
    });
    process.send({safe,count:rows.length});
  });
  process.once('disconnect',async()=>{
    local.close();api.close();local.closeAllConnections();api.closeAllConnections();
    await pg.close();fs.rmSync(dir,{recursive:true,force:true});
  });
}
main().catch(()=>{console.error('Unable to start local lab');process.exit(1);});
