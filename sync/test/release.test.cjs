'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const {rewrap}=require('../material.cjs');
const {browserKeys,derive}=require('../gate.cjs');

test('the written-exam threshold applies only to five full blocks of 20',()=>{
  const template=readFileSync(require.resolve('../../assets/v2/engineer.js'),'utf8');
  const summary=runInNewContext(template+'\nengineer.summary',{studySync:{enabled:()=>true},TextDecoder,document:{addEventListener(){}}});
  const score=(counts,extra={},sizes=[20,20,20,20,20])=>{
    const questions=[],answers=[];
    for(const [i,n] of sizes.entries())for(let k=0;k<n;k++){
      questions.push({subject:i+1,type:'test',answer:0});
      answers.push(k<counts[i]?0:null);
    }
    return summary({set:{bank:true,exam:true,...extra},questions,answers},x=>x);
  };
  assert.match(score([8,13,13,13,13]),/기준 충족.*평균 60점/);
  assert.match(score([8,12,13,13,13]),/평균 미달.*평균 59점/);
  assert.match(score([7,20,20,20,20]),/과락.*평균 87점/);
  assert.doesNotMatch(score([20,20,20,20,20],{step:true}),/paper-verdict/);
  assert.doesNotMatch(score([20,20,20,20,20],{retry:true}),/paper-verdict/);
  assert.doesNotMatch(score([20,20,20,20,20],{},[19,21,20,20,20]),/paper-verdict/);
});
test('even the admin receives a per-profile device key, never an archive key',()=>{
  const key=crypto.randomBytes(32);
  const {privateKey,publicKey}=crypto.generateKeyPairSync('rsa',{modulusLength:2048});
  const admin={uid:crypto.randomUUID(),handle:'admin'};
  const result=browserKeys(admin,key,publicKey.export({format:'der',type:'spki'}).toString('base64'));
  const open=k=>crypto.privateDecrypt({key:privateKey,oaepHash:'sha256'},Buffer.from(k,'base64'));
  assert.notDeepEqual(open(result.local),key);
  assert.notDeepEqual(open(result.sync),key);
  const next=derive(key,admin.uid,'SI-v2-device');assert.deepEqual(next,open(result.local));
  const id='si_exam_book_v1_'+'a'.repeat(64)+'_'+'7'.repeat(64)+'_upper_v1';
  const seal=(name)=>{
    const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',key,iv);c.setAAD(Buffer.from(name));
    return {iv:iv.toString('base64'),body:Buffer.concat([c.update(JSON.stringify({version:1,results:{}})),c.final(),c.getAuthTag()]).toString('base64')};
  };
  const record=seal(id);
  assert.throws(()=>rewrap(false,key,next,{id,record}),{status:403});
  assert.throws(()=>rewrap(true,key,next,{id:'si-annual-v1:1503',record}),{status:400});
  assert.throws(()=>rewrap(true,key,next,{id,record:seal('si-annual-v1:1503')}),{status:400});
  const change=rewrap(true,key,next,{id,record});
  assert.notEqual(change.body,record.body);
});
