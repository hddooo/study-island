'use strict';
const assert=require('node:assert/strict');
module.exports=async function verifyCbt({desk,phone,origin,choice,current,snapshot,note}){
  const toBank=async p=>{
    if(!(await p.locator('#bank-volume').count()))await p.locator('.exam-subjects button').last().click();
    await p.waitForSelector('#bank-start');
    if(await p.inputValue('#bank-volume')!=='full')await p.selectOption('#bank-volume','full');
    await p.waitForSelector('[data-range=upper]');
    assert.equal(await p.locator('[data-paper]').count(),9);
  };
  const total=async (p,n)=>{
    await current(p,0);
    assert.equal(await p.locator('.omr-cell').count(),n);
    assert.equal(await p.locator('#exam-pin,[data-exam-lock],input[type=file],.exam-timer').count(),0);
    assert.equal(await p.locator('.pen-mark,.q-exp').count(),0);
  };
  const back=async p=>{await p.click('#res-hub');await p.waitForSelector('.exam-subjects');};
  const full=async(p,n)=>{
    await total(p,n);
    await p.evaluate(n=>{
      for(let i=0;i<n;i++){
        const root=document.querySelector('.cbt-runner');
        if(+root.dataset.question!==i||root.querySelector('.pen-mark,.q-exp'))throw Error('premature answer');
        root.querySelector('[data-ci="'+(i%4)+'"]').click();
        if(i<n-1)document.querySelector('#cbt-next').click();
      }
    },n);
    await p.click('#cbt-submit');
    await p.waitForSelector('#score-title');
    if(await p.locator('#res-toggle-wrong').count())await p.click('#res-toggle-wrong');
    const result=await p.evaluate(()=>({
      score:document.querySelector('.score-summary strong').textContent,
      ids:[...document.querySelectorAll('[data-review-item]')].map(e=>e.dataset.examQuestion),
      explanations:document.querySelectorAll('.q-exp').length,
      correct:document.querySelectorAll('.grade-ok').length,
      wrong:document.querySelectorAll('.grade-no').length,
      overflow:document.documentElement.scrollWidth-innerWidth,
    }));
    assert.equal(result.correct+result.wrong,n);
    assert.equal(result.explanations,n);
    assert.equal(result.score,Math.round(result.correct*100/n)+'점');
    assert.equal(new Set(result.ids).size,n);
    assert.ok(result.overflow<=1);
    return result;
  };
  note('direct book page, one authenticated session, no new prompt');
  await phone.goto(origin+'/#/cbt?book=1',{waitUntil:'domcontentloaded'});
  await phone.waitForSelector('#bank-start');
  await phone.emulateMedia({reducedMotion:'no-preference'});
  for(const [i,width] of [375,390,430].entries()){
    const p=phone;
    await p.setViewportSize({width,height:844});
    await p.emulateMedia({reducedMotion:i===1?'reduce':'no-preference'});
    await toBank(p);
    await snapshot(p,'book-'+width);
    for(const [mode,number] of [['upper',40],['lower',60]]){
      note('mobile '+width+' · '+mode+' O and X, immediate explanation and next');
      await p.click('[data-range='+mode+']');await total(p,number);
      for(const k of [0,1]){
        await current(p,k);
        await choice(p,k).click();
        assert.equal(await p.locator('#quick-result .q-exp').count(),0);
        await p.click('#cbt-check');
        const grade=p.locator('#quick-result '+(k?'.grade-no':'.grade-ok'));
        await grade.waitFor();
        assert.equal(await grade.innerText(),k?'오답':'정답');
        assert.equal(await grade.locator('path').count(),k?2:1);
        if(i!==1)await grade.locator('.pen-mark.inked').waitFor();
        const animation=await grade.locator('path').first().evaluate(e=>getComputedStyle(e).animationName);
        assert.equal(animation,i===1?'none':'write-answer');
        assert.ok((await p.innerText('#quick-result .q-exp')).includes('격리 시험용 풀이'));
        const dims=await p.locator('#quick-result .quick-next').boundingBox();
        assert.ok(dims.height>=42&&dims.x>=0&&dims.x+dims.width<=width);
        await p.locator('.bank-crop img').evaluateAll(async images=>{
          if(images.length!==2)throw Error('image count');
          await Promise.all(images.map(i=>i.decode()));
          if(images.some(i=>i.naturalWidth!==32 || i.naturalHeight!==12))throw Error('decoded size');
        });
        await grade.locator('path').evaluateAll(paths=>Promise.all(paths.flatMap(p=>p.getAnimations()).map(a=>a.finished)));
        await snapshot(p,'mark-'+width+'-'+mode+'-'+(k?'x':'o'));
        if(i===0&&mode==='upper'&&k===0){
          const zoom=p.locator('#quick-result .bank-zoom');
          await zoom.click();assert.equal(await zoom.getAttribute('aria-pressed'),'true');
          assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
          await zoom.click();assert.equal(await zoom.getAttribute('aria-pressed'),'false');
        }
        if(!k)await p.click('#quick-result .quick-next');
      }
      await p.click('#cbt-submit');await p.waitForSelector('#score-title');
      assert.equal(await p.locator('.paper-verdict').count(),0);
      if(await p.locator('#res-toggle-wrong').count())await p.click('#res-toggle-wrong');
      assert.equal(await p.locator('[data-review-item]').count(),number);
      await back(p);
    }
  }
  note('9 distinct full exams · 900 unique question IDs · 5 x 20 graded after final submit');
  const seen=new Set();
  for(let round=0;round<9;round++){
    const p=round===0?phone:desk;
    await toBank(p);
    await p.click('[data-paper="'+round+'"]');
    await p.click('#bank-start');
    const result=await full(p,100);
    assert.equal(result.score,'25점');
    assert.equal(await p.locator('.paper-verdict dd').count(),5);
    assert.match(await p.innerText('.paper-verdict'),/과락/);
    for(const id of result.ids)seen.add(id);
    for(let j=1;j<=5;j++)assert.equal(result.ids.filter(id=>id.startsWith('book-'+j+'-')).length,20);
    if(!round){
      await p.click('#res-toggle-wrong');
      assert.equal(await p.locator('[data-review-item]').count(),75);
      await p.click('#res-toggle-wrong');
      assert.equal(await p.locator('[data-review-item]').count(),100);
      await snapshot(p,'review-full');
    }
    await back(p);
  }
  assert.equal(seen.size,900);
  note('appendix 3 x 100, same session · original order');
  for(let j=1;j<=3;j++){
    await toBank(desk);
    await desk.selectOption('#bank-volume',String(j));
    await desk.selectOption('#bank-subject','6');
    await desk.click('#bank-start');
    const r=await full(desk,100);
    assert.ok(r.ids.every((id,i)=>Number(id.split('-').at(-1))===i+1));
    await back(desk);
  }
  note('all 1500 synthetic authenticated image slots · original checksums');
  const slots=await desk.evaluate(async()=>{
    const [raw]=await examAccess.packets([0]);
    const entries=JSON.parse(new TextDecoder().decode(raw)).books.flatMap(b=>b.items);
    const hash=async d=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',d)),n=>n.toString(16).padStart(2,'0')).join('');
    for(let i=0;i<entries.length;i+=20){
      const group=entries.slice(i,i+20),data=await examAccess.packets(group.map(q=>q.slot));
      for(const [k,buf] of data.entries()){
        const q=group[k];
        if(await hash(buf.slice(0,q.scan.size))!==q.scan.sha256||await hash(buf.slice(q.scan.size))!==q.solution.sha256)return -1;
      }
    }
    return entries.length;
  });
  assert.equal(slots,1500);
  note('all 30 annual entry points, 600 outcomes, law and both 2023 halves');
  const annual=new Set();
  for(let i=0;i<3;i++){
    const p=i===2?phone:desk;
    await p.locator('.exam-subjects button').nth(i).click();
    assert.equal(await p.locator('.cbt-card').count(),10);
    const labels=await p.locator('.cbt-card strong').allTextContents();
    assert.ok(labels[5].includes('2023 상')&&labels[6].includes('2023 하'));
    for(let n=0;n<10;n++){
      await p.locator('.cbt-card').nth(n).click();
      const result=await full(p,20);
      for(const id of result.ids)annual.add(id);
      await back(p);
    }
  }
  assert.equal(annual.size,600);
  note('CBT all-mode test passed · approved samples only');
};
