// Offline assertions. No private file or working credential is required.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { join } = require('node:path');
const handler = require('../api/exam.js');
const papers = require('../data/career_exams.json');
const allowed = new Set(['curriculum.json', 'section_quizzes.json', 'glossary.json', 'emphasis.json']);
const ids = papers.flatMap(s => s.questions.map(q => q.id));
assert.equal(ids.length, new Set(ids).size);
assert.deepEqual(JSON.parse(fs.readFileSync('dist/data/exam-ids.json')), ids);
for (const file of allowed) assert.deepEqual(fs.readFileSync(join('dist/data',file)),fs.readFileSync(join('data',file)));
allowed.add('exam-ids.json');
assert.deepEqual(new Set(fs.readdirSync('dist/data')),allowed);
for (const path of fs.readdirSync('dist',{recursive:true})) {
  assert(!/(^|[\\/])(?:api|exams|private|\.git)(?:[\\/]|$)|\.(?:pdf|sibank|sikey|pem|part\d+)$/i.test(path), 'Unexpected private path in static output');
}
function check(method,url,headers = {}) {
  const req = { method, url, headers: { host:'test.example', ...headers }, socket:{remoteAddress:'192.0.2.1'} };
  const out = {statusCode:200,headers:{},setHeader(k,v){this.headers[k]=v;},end(v){this.body=JSON.parse(v);}};
  handler(req,out);
  assert.match(out.headers['Cache-Control'],/no-store/);
  return out;
}
const gate = check('GET','/api/exam');
assert.equal(gate.statusCode,401);
assert.deepEqual(gate.body,{});
const nonce = check('GET','/api/exam?challenge=1');
assert.deepEqual(Object.keys(nonce.body),['challenge']);
assert.match(nonce.headers['Set-Cookie'],/Secure; HttpOnly; SameSite=Strict/);
assert.equal(check('GET','/api/exam?challenge=1',{origin:'https://remote.example'}).statusCode,403);
for (let i=0;i<5;i++) assert.equal(check('POST','/api/exam').statusCode,401);
assert.equal(check('GET','/api/exam?challenge=1').statusCode,429);
console.log('Public build and private exam gate verified');
