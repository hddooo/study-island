'use strict';
const {readFileSync,openSync,readSync,closeSync,lstatSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');
const {createDecipheriv,createCipheriv,randomBytes}=require('node:crypto');
const {invalid}=require('./gate.cjs');

function decrypt(key,packet,aad) {
  if(packet.length<28) invalid(503);
  const c=createDecipheriv('aes-256-gcm',key,packet.subarray(0,12));
  c.setAuthTag(packet.subarray(-16));
  c.setAAD(Buffer.from(aad));
  return Buffer.concat([c.update(packet.subarray(12,-16)),c.final()]);
}
// Keep the reviewed public-paper transform byte-for-byte for compatibility.
// Only the authenticated service serves the resulting JSON.
function lessons(root) {
  const read=key=>readFileSync(join(root,key));
  const study=runInNewContext(read('assets/v2/study.js').toString()+'\n({shortTopics,basicCounts,lessonText})',{}, {timeout:2000});
  const papers=JSON.parse(read('data/career_exams.json')).map(({id,year,subject,title,provisional,questions})=>({
    id,year,subject,title,provisional,
    questions:questions.map(q=>{
      if(!q.figure) return q;
      const src=q.figure.src;
      if(!/^\.\/assets\/v2\/exams\/[\w-]+\.png$/.test(src) || !lstatSync(join(root,src)).isFile()) throw Error('Invalid diagram');
      return {...q,figure:{...q.figure,src:'data:image/png;base64,'+read(src).toString('base64')}};
    })
  }));
  const json=x=>Buffer.from(JSON.stringify(x));
  return new Map([
    ['lessons',json(study)],['curriculum',read('data/curriculum.json')],
    ['glossary',read('data/glossary.json')],['quizzes',read('data/section_quizzes.json')],
    ['emphasis',read('data/emphasis.json')],['papers',json(papers)],
  ]);
}

function materials(root,archive,vault,legacy){
  let library;
  function packets(slots){
    if(!Array.isArray(slots) || !slots.length || slots.length>20 ||
        slots.some(id=>!Number.isInteger(id)||id<0||id>1500) || (slots.includes(0)&&slots.length!==1) ||
        new Set(slots).size!==slots.length) invalid(400);
    const buffers=[];
    let total=0;
    for (const id of slots) {
      const file=join(archive,'sealed',Math.ceil(id/100)+'.pack');
      let packet;
      if(!id) packet=readFileSync(file);
      else {
        const fd=openSync(file,'r');
        try {
          const index=Buffer.alloc(8);
          if(readSync(fd,index,0,8,(id-1)%100*4)!==8)invalid(503);
          const offset=index.readUInt32LE(),size=index.readUInt32LE(4)-offset;
          if(offset<404 || size<28 || size>500000)invalid(503);
          if(total+size+4>3600000)invalid(413);
          packet=Buffer.alloc(size);
          if(readSync(fd,packet,0,size,offset)!==size)invalid(503);
        }finally{closeSync(fd);}
      }
      const body=decrypt(vault,packet,'SI-packet-v1|'+id);
      if((total+=body.length+4)>3600000)invalid(413);
      const length=Buffer.alloc(4);
      length.writeUInt32LE(body.length);
      buffers.push(length,body);
    }
    return Buffer.concat(buffers,total);
  }
  function annual(slot){
    if(!Number.isInteger(slot)||slot<1501||slot>1512)invalid(400);
    const file=join(archive,'annual-sealed',slot+'.pack');
    return decrypt(legacy,readFileSync(file),'si-annual-v1:'+slot);
  }
  return {packets,annual,read(name){
    library ||= lessons(root);
    const file=library.get(name);
    if(!file)invalid(404);
    return file;
  }};
}
// v1 used one key for the owner's local scores and the supplemental archive.
// Rewrap only an explicitly submitted, authenticated v1 history document.
// Neither archive key may be sent to a browser, even wrapped for the owner.
function rewrap(owner,legacy,next,{id,record}) {
  if (!owner) invalid(403);
  if (typeof id!=='string'||!/^si_exam_book_v1_[a-f0-9]{64}_[a-f0-9]{64}(?:_(?:basic|mock|upper|lower|full|seen)_v1)?$/.test(id) ||
      !record || !/^[\w+/]{16}$/.test(record.iv||'') || typeof record.body!=='string' ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(record.body)) invalid(400);
  let plaintext;
  try {
    plaintext=decrypt(legacy,Buffer.concat([Buffer.from(record.iv,'base64'),Buffer.from(record.body,'base64')]),id);
    const doc=JSON.parse(plaintext);
    if(doc?.version!==1 || !doc.results || typeof doc.results!=='object' || Array.isArray(doc.results))invalid(400);
    const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',next,iv);
    cipher.setAAD(Buffer.from(id));
    return {iv:iv.toString('base64'),body:Buffer.concat([cipher.update(plaintext),cipher.final(),cipher.getAuthTag()]).toString('base64')};
  }catch{invalid(400);}
  finally{plaintext?.fill(0);}
}
module.exports={materials,lessons,rewrap};
