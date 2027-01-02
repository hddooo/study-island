// Offline assertions. No private file or working credential is required.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { join } = require('node:path');
const handler = require('../api/exam.js');
const papers = require('../data/career_exams.json');
const { createHash } = require('node:crypto');
const { runInNewContext } = require('node:vm');
const course = require('../data/curriculum.json');
const quizzes = require('../data/section_quizzes.json');
const refs = require('../data/emphasis.json');
const lessons = new Set(course.sections.flatMap(s=>s.chapters.map((_,i)=>s.id+'-'+(i+1))));
assert.equal(course.sections.length,43);
assert.equal(lessons.size,140);
assert.equal(papers.length,18);
assert(papers.every(p=>p.questions.length===20));
assert.equal(Object.values(quizzes).flat().length,447);
const { shortTopics, basicCounts, lessonText } = runInNewContext(
  fs.readFileSync('assets/v2/study.js','utf8') + '\n({ shortTopics, basicCounts, lessonText })', {}, {timeout:1500});
assert.deepEqual(new Set(Object.keys(shortTopics)),lessons);
assert.deepEqual(new Set(Object.keys(lessonText)), lessons);
for (const [id, [paragraphs, spans]] of Object.entries(lessonText)) {
  assert(paragraphs.length >= 2 && paragraphs.length <= 4 && paragraphs.every(p => p.trim().length), id);
  const text = paragraphs.join('');
  let end = 0;
  for (const [start, word, concept] of spans) {
    assert(start >= end && text.slice(start, start + word.length) === word, id);
    assert(refs.evidence[concept]?.length && refs.passages[id].some(v => v.at(-1) === concept), id);
    end = start + word.length;
  }
}
for (const [id,guide] of Object.entries(shortTopics)) {
  assert(['flow','compare'].includes(guide[0]));
  assert(guide.length>=5 && guide.length<=7 && guide.at(-1));
  for (const [label,desc,concept] of guide.slice(1,-1)) {
    assert(label && desc);
    if (concept) assert(refs.evidence[concept]?.length && refs.passages[id].some(v=>v.at(-1)===concept));
  }
  if (id in basicCounts) assert(Number.isInteger(basicCounts[id]) && basicCounts[id]>=1 && basicCounts[id]<=5);
}
for (const s of course.sections) assert(basicCounts[s.id]>=3 && basicCounts[s.id]<=5);

// The public build must never contain the private function's inputs. Validate
// packet boundaries and the approved ciphertext without opening any records.
const digests = require('./sealed-checksums.json');
assert.equal(digests.length,16);
assert.deepEqual(new Set(fs.readdirSync('sealed')),new Set(digests.map((_,part)=>part+'.pack')));
for (const [part,expected] of digests.entries()) {
  const path=join('sealed',part+'.pack');
  assert(fs.lstatSync(path).isFile());
  const bytes=fs.readFileSync(path);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),expected,'Unexpected sealed file '+part);
  if (!part) { assert(bytes.length>28 && bytes.length<3600000); continue; }
  assert.equal(bytes.readUInt32LE(0),404);
  assert.equal(bytes.readUInt32LE(400),bytes.length);
  for (let offset=0;offset<400;offset+=4) {
    const size=bytes.readUInt32LE(offset+4)-bytes.readUInt32LE(offset);
    assert(size>=28 && size<=500000);
  }
}
const extraPapers = require('./annual-checksums.json');
assert.equal(extraPapers.length, 12);
assert.deepEqual(new Set(fs.readdirSync('annual-sealed')),new Set(extraPapers.map((_,i)=>(1501+i)+'.pack')));
for (const [index, expected] of extraPapers.entries()) {
  const file = join('annual-sealed', (1501 + index) + '.pack');
  assert(fs.lstatSync(file).isFile());
  const bytes = fs.readFileSync(file);
  assert(bytes.length > 28 && bytes.length < 3600000);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), expected);
}
const ids = papers.flatMap(s => s.questions.map(q => q.id));
assert.equal(ids.length, new Set(ids).size);
const annual = require('../sync/material.cjs').lessons(process.cwd()).get('papers');
assert.equal(createHash('sha256').update(annual).digest('hex'), '0ee6f82e4cbd51cc0220338cef8aa06f3dae7097a63a1a1f6f46377cc31c522a');
assert.deepEqual(JSON.parse(annual).flatMap(s => s.questions.map(q => q.id)), ids);
const out = require('../vercel.json').outputDirectory;
const allowed=new Set(['index.html','version.json','manifest.json','assets/v2/island.svg','assets/v2/app.css',
  'assets/v2/app.js','assets/v2/exam-access.js','assets/v2/engineer.js','assets/v2/sync.js']);
for(const path of fs.readdirSync(out,{recursive:true})){
  const name = path.replaceAll('\\','/');
  const stat=fs.lstatSync(join(out,path));
  if(stat.isDirectory())continue;
  assert(stat.isFile() && (allowed.delete(name)||/^assets\/icons\/[a-zA-Z0-9_.-]+\.(?:png|ico|svg|jpg)$/.test(name)), 'Unexpected static output '+name);
  assert.deepEqual(fs.readFileSync(join(out,path)),fs.readFileSync(path));
}
assert.equal(allowed.size,0);
const res={setHeader(){},end(){}};
handler({method:'GET',headers:{}},res);
assert.equal(res.statusCode,401);
console.log('Account shell only. 140 lessons, 447 quizzes, 360 papers’ questions and sealed packet checksums verified.');
