'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {runInNewContext}=require('node:vm');
const test=require('node:test');
const assert=require('node:assert/strict');
const { randomUUID }=require('node:crypto');
const source=fs.readFileSync(path.resolve(__dirname,'../../assets/v2/sync.js'),'utf8');
const {replay,validate}=runInNewContext(source.replace('  let session, panel;','  return {replay,validate};\n  let session, panel;')+'\nstudySync');
const stamp=(clock,body)=>({id:randomUUID(),event:{clock,at:Date.now(),...body}});
const run=randomUUID();
const begin=stamp(1,{kind:'begin',ids:Array.from({length:20},(_,i)=>'item-'+i),first:true,run,key:'',slot:0,
  paper:'mock',number:0,subject:0,retry:false,lesson:''});
const pick=(clock,i,choice,prev=null)=>stamp(clock,{run,kind:'step',stage:'answer',i,pick:choice,flag:null,prev});
test('same-question concurrent edit converges and warns; separate answer and flag survive',()=>{
  const one=pick(2,0,2),two=pick(6,0,0),three=pick(3,1,1);
  const star=stamp(4,{kind:'step',run,i:0,flag:true,stage:'move',pick:null,prev:null});
  for (const rows of [[begin,one,two,three,star],[three,star,one,two,begin]]) {
    const m=replay(rows), r=m.runs.get(run);
    assert.ok(m.conflict && r.conflict);
    assert.equal(r.answers[0],0);
    assert.equal(r.answers[1],1);
    assert.equal(r.bookmarks[0],true);
    assert.equal(r.exposure.size,2);
  }
  assert.equal(replay([begin,one,pick(3,0,1,one.id)]).conflict,false);
});
test('quick grade cannot be edited and completion is terminal',()=>{
  const key='si_exam_book_v1_'+'b'.repeat(64)+'_'+'d'.repeat(64)+'_upper_v1';
  const first=stamp(1,{...begin.event,key,paper:''});
  const pending=stamp(2,{run,kind:'step',i:1,pick:0,stage:'pending',prev:null,flag:null});
  const checked=pick(3,1,0,pending.id);
  const changed=pick(4,1,3,checked.id);
  const base=[first,pending,checked,changed];
  const quick=replay(base).runs.get(run);
  assert.equal(quick.answers[1],0);
  assert.ok(quick.gradedAt[1]);
  assert.equal(quick.pending[1],undefined);
  const picks=Array(20).fill(null);picks[1]=0;
  const final=stamp(5,{kind:'finish',run,picks});
  const model=replay([...base,final,pick(6,1,1),stamp(7,{kind:'finish',run,picks:Array(20).fill(2)})]);
  assert.equal(model.runs.get(run).answers[1],0);
  assert.ok(model.runs.get(run).completed);
  assert.equal(model.runs.get(run).exposure.size,20);
  assert.ok(model.conflict);
});
test('all existing public question IDs, resets, reading uncheck and schema allowlist',()=>{
  const practice=Object.values(require('../../data/section_quizzes.json')).flat().map(q=>q.id);
  assert.equal(practice.length,447);
  const reset=stamp(5,{kind:'quiz',ids:practice,pick:null});
  const quiz=stamp(3,{kind:'quiz',ids:[practice[0]],pick:0});
  const done=stamp(6,{kind:'read',topic:'s01-2',mark:'done'});
  const undo=stamp(7,{kind:'read',topic:'s01-2',mark:''});
  const model=replay([reset,undo,quiz,done]);
  assert.equal(model.quiz.size,447);assert.equal(model.quiz.get(practice[0]),null);
  assert.equal(model.topics.get('s01-2'),'');
  for (const paper of require('../../data/career_exams.json')) {
    validate({...begin.event,paper:paper.id,ids:paper.questions.map(q=>q.id)});
  }
  for (const extra of [{answer:0},{image:'x'},{id:'user'},{title:'x'},{explanation:'x'},{email:'x'},{token:'x'},{key:'x'}]) {
    assert.throws(()=>validate({...begin.event,...extra}));
  }
  assert.throws(()=>replay([pick(5,1,0)]));
  assert.throws(()=>replay([begin,pick(2,20,0)]));
});
test('rapid navigation and 100 answers survive a shuffled large history',()=>{
  const events=[];
  for(let r=0;r<12;r++) {
    const attempt=randomUUID();
    const key='si_exam_book_v1_'+'b'.repeat(64)+'_'+'d'.repeat(64)+'_full_v1';
    const ids=Array.from({length:100},(_,i)=>'book-'+(1+Math.floor(i/20))+'-'+(100*r+i+1));
    events.push(stamp(events.length+1,{...begin.event,clock:events.length+1,ids,run:attempt,key,paper:'',number:r+1}));
    for(let i=0;i<100;i++) {
      events.push(stamp(events.length+1,{kind:'step',run:attempt,stage:'move',i,flag:null,prev:null,pick:null}));
      events.push(stamp(events.length+1,{kind:'step',run:attempt,stage:'answer',i,flag:null,prev:null,pick:i%4}));
    }
    events.push(stamp(events.length+1,{kind:'finish',run:attempt,picks:ids.map((_,i)=>i%4)}));
  }
  const out=replay(events.reverse());
  assert.equal(out.runs.size,12);
  for(const item of out.runs.values()){
    assert.equal(item.answers[99],3);
    assert.equal(item.exposure.size,100);
    assert.ok(item.completed);
  }
});
