'use strict';
// Exercise catalog compatibility with invented fixture strings only.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const code=fs.readFileSync(path.resolve(__dirname,'../../assets/v2/engineer.js'),'utf8');
function reader(){
  const instrumented=code.replace('return { label, legacyRows,','return { read, mediaBatch, label, legacyRows,');
  const context={crypto:globalThis.crypto,TextEncoder,studySync:null,document:{addEventListener(){}},
    examAccess:{packets(){throw Error('Unnecessary image transfer');}}};
  return vm.runInNewContext(instrumented+'\nengineer',context);
}
test('Complete text preserves identity, order and grades and skips full-page scans',async()=>{
  const api=reader();
  const image=n=>({sha256:String(n).padStart(64,'0'),size:150,width:512,height:210});
  const rows=Array.from({length:100},(_,i)=>({slot:i+1,subject:1,type:'격리 검수',number:i+1,
    page:1,answer:i%4,explanationPage:2,optionCount:4,verified:true,scan:image(2*i),solution:image(2*i+1)}));
  const load=()=>api.read({source:'a'.repeat(64),pages:2,items:rows},1,new Set(),[]);
  const old=await load();
  const text={stem:'화면 확인',choices:['첫째','둘째','셋째','넷째'],exp:'첫 줄\n둘째 줄'};
  rows[0].text=text;
  rows[1].text={...text,choices:text.choices.slice(1)};
  rows[2].text={...text,exp:' '};
  rows[3].text={...text,stem:'기호 < > &'};
  const updated=await load();
  assert.equal(old.key,updated.key);
  assert.deepEqual(old.questions.map(q=>[q.id,q.answer]),updated.questions.map(q=>[q.id,q.answer]));
  assert.ok(!updated.questions[1].hasText&&!updated.questions[2].hasText);
  const typed=await api.mediaBatch([updated.questions[3],updated.questions[0]],()=>true,()=>{});
  assert.equal(typed[0].stem,rows[3].text.stem);
  assert.equal(typed[1].exp,text.exp);
  assert.equal(typed[1].qnum,2);
  assert.equal(typed[0].scan,null);
  assert.equal(typed[1].solution,null);
});
