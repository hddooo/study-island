// Private loopback-only reproducibility harness. Replaces the public verifier
// in memory with a disposable one. Never reads any original sealed packet,
// browser data or real .sikey. All secrets remain in the parent/child pipe.
'use strict';
const { lab, fixture }=require('./lab.cjs');
const { serve }=require('../server.cjs');
const { crc32, deflateSync }=require('node:zlib');
const crypto=require('node:crypto');
const path=require('node:path');
const os=require('node:os');
const fs=require('node:fs');
const http=require('node:http');
const { once }=require('node:events');
const root=path.resolve(__dirname,'../..');
const dist=path.join(root,'dist-sync-lab');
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
function material(owner) {
  const pin=crypto.randomInt(10000).toString().padStart(4,'0');
  const salt=crypto.randomBytes(16);
  const secret=owner.privateKey.export({type:'pkcs8',format:'der'});
  const key=crypto.pbkdf2Sync(pin,salt,600000,32,'sha256');
  const wrapped=seal(secret,key);
  const packet={type:'SI-access-1',salt:salt.toString('base64'),iv:wrapped.subarray(0,12).toString('base64'),wrapped:wrapped.subarray(12).toString('base64')};
  const derive=name=>crypto.hkdfSync('sha256',secret,salt,name,32);
  return {pin,packet,local:derive('SI-local-progress-v1'),vault:derive('SI-private-vault-v1')};
}
function fixtures(dir,{vault,local}) {
  const papers=JSON.parse(fs.readFileSync(path.join(dist,'data/public-exams.json')));
  for(const paper of papers) for(const q of paper.questions) delete q.figure;
  for (const folder of ['data','annual-sealed','sealed']) fs.mkdirSync(path.join(dir,folder));
  fs.writeFileSync(path.join(dir,'data/career_exams.json'),JSON.stringify(papers));
  const extra={slot:1501,year:2018,subject:'정보보안관리 및 법규',title:'2018년 연습',questions:papers[0].questions.map((q,i)=>({...q,id:'lab-annual-'+i}))};
  fs.writeFileSync(path.join(dir,'annual-sealed/1501.pack'),seal(Buffer.from(JSON.stringify(extra)),local,'si-annual-v1:1501'));
  const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
  const crop=b=>({size:b.length,width:32,height:12,sha256:hash(b)});
  const slots=[];
  const books=[1200,100,100,100].map((n,j)=>({source:hash('lab'+j),pages:2000,items:Array.from({length:n},(_,k)=>{
    const slot=slots.length+1, subject=(k%5)+1, number=k+1;
    const scan=png32(slot),solution=png32(slot+2000);
    const section=subject<3?'s12-1':'s19-1';
    slots.push(seal(Buffer.concat([scan,solution]),vault,'SI-packet-v1|'+slot));
    return {slot,subject,number,type:'격리 검증',page:slot,explanationPage:slot,answer:0,topic:section,optionCount:4,
      tier:'apply',variant:'synthetic-'+slot,verified:true,scan:crop(scan),solution:crop(solution),tip:'격리 시험용 풀이'};
  })}));
  const index=Buffer.from(JSON.stringify({v:1,refs:[],books,plan:{basic:{},mock:{},pool:{1:[],2:[],3:[],4:[],5:[]}}}));
  fs.writeFileSync(path.join(dir,'sealed/0.pack'),seal(index,vault,'SI-packet-v1|0'));
  for(let n=1;n<=15;n++) {
    const page=slots.slice((n-1)*100,n*100), offsets=Buffer.alloc(404);
    let size=offsets.length;
    page.forEach((buf,i)=>{offsets.writeUInt32LE(size,i*4);size+=buf.length;});
    offsets.writeUInt32LE(size,400);
    fs.writeFileSync(path.join(dir,'sealed',n+'.pack'),Buffer.concat([offsets,...page]));
  }
}
async function main(){
  if (process.env.VERCEL || process.env.RENDER || !process.send) throw Error('Test child only');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'si-papers-'));
  const pg=await lab(),owner=fixture(), creds=material(owner);
  fixtures(dir,creds);
  const source=fs.readFileSync(path.join(root,'api/exam.js'),'utf8')
    .replace(/-----BEGIN PUBLIC KEY-----[\s\S]*?-----END PUBLIC KEY-----/,
      crypto.createPublicKey(owner.privateKey).export({format:'pem',type:'spki'}).trim());
  const paperModule={};
  // Only this isolated test module sees these synthetic data directories.
  new Function('require','module','process',source)(require,paperModule,{cwd:()=>dir,env:{}});
  let origin, upstream;
  const local=http.createServer(async(req,res)=>{
    const stop=n=>{res.statusCode=n;res.end();};
    try {
      if ('http://'+req.headers.host!==origin) return stop(403);
      for(const h of policy) res.setHeader(h.key,h.value.replace('; upgrade-insecure-requests',''));
      const url=new URL(req.url,origin);
      if (url.pathname==='/api/sync') {
        const proxy=http.request(upstream+'/v1/sync',{method:req.method,headers:{'Content-Type':'application/json'}},
          reply=>{res.writeHead(reply.statusCode,reply.headers);reply.pipe(res);});
        proxy.on('error',()=>stop(503));
        req.pipe(proxy);return;
      }
      if (url.pathname==='/api/exam') {
        if(req.method==='POST'){
          let data='';for await(const chunk of req){data+=chunk;if(data.length>512)return stop(413);}
          req.body=JSON.parse(data);
        }
        return paperModule.exports(req,res);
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
  const api=serve({pool:pg.pool,owners:[owner],origin});
  api.listen(0,'127.0.0.1');await once(api,'listening');
  upstream='http://127.0.0.1:'+api.address().port;
  process.send({origin,pin:creds.pin,packet:creds.packet});
  process.on('message',async action=>{
    if (action!=='inspect') return;
    // Independent audit of the plaintext in disposable test data only.
    const key=crypto.hkdfSync('sha256',owner.privateKey.export({type:'pkcs8',format:'der'}),
      Buffer.from('SI-study-sync-v1'),Buffer.from('event-sealing'),32);
    const {rows}=await pg.admin.query('select id,box from si_sync.op');
    const allowed={
      begin:'at clock first ids key kind lesson number paper retry run slot subject',
      step:'at clock flag i kind pick prev run stage',finish:'at clock kind picks run',
      quiz:'at clock ids kind pick',read:'at clock kind mark topic'
    };
    const safe=rows.every(({id,box})=>{
      const dec=crypto.createDecipheriv('aes-256-gcm',key,box.subarray(0,12));
      dec.setAuthTag(box.subarray(-16));
      dec.setAAD(Buffer.from('si-sync-v1:'+id));
      const plain=Buffer.concat([dec.update(box.subarray(12,-16)),dec.final()]).toString('utf8');
      const obj=JSON.parse(plain);
      return allowed[obj.kind]===Object.keys(obj).sort().join(' ') && !plain.includes(creds.packet.wrapped) &&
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
