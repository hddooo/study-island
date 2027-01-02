'use strict';
const { chromium,webkit }=require('playwright-core');
const { fork }=require('node:child_process');
const { once }=require('node:events');
const assert=require('node:assert/strict');
const path=require('node:path');

const browsers=[], errors=[];
let stage='boot';
const note=n=>{stage=n;console.log('·',n);};
async function check(){
  const password=require('node:crypto').randomBytes(16).toString('hex');
  const child=fork(path.join(__dirname,'site.cjs'),[],{stdio:['ignore','ignore','inherit','ipc']});
  try {
    const [{origin,legacy,key}]=await Promise.race([once(child,'message'),once(child,'exit').then(()=>{throw Error('server');})]);
    const chrome=await chromium.launch({executablePath:process.env.CHROMIUM_BIN,args:['--disable-dev-shm-usage']});
    browsers.push(chrome);
    const safari=await webkit.launch({executablePath:process.env.WEBKIT_BIN,env:{...process.env,LD_LIBRARY_PATH:process.env.WEBKIT_LIBS||''}});
    browsers.push(safari);
    const make=async(browser,width)=>{
      const context=await browser.newContext({viewport:{width,height:844},hasTouch:width<600,isMobile:width<600});
      await context.route('**/*',route=>{
        const url=route.request().url();
        return url.startsWith(origin+'/')||url.startsWith('blob:'+origin+'/')||url.startsWith('data:image/')?route.continue():route.abort();
      });
      const p=await context.newPage();
      p.setDefaultTimeout(8500);
      p.on('dialog',d=>d.accept());
      p.on('pageerror',e=>errors.push(e.message.slice(0,130)));
      p.safeResponses=[];
      p.on('response',r=>{
        if(r.url()===origin+'/api/exam')p.safeResponses.push([r.request().postDataJSON()?.action,r.status()]);
      });
      p.on('requestfailed',q=>{if(q.url()===origin+'/api/exam')p.safeResponses.push([q.postDataJSON()?.action,'network']);});
      p.on('request',req=>{
        if(req.url()===origin+'/api/exam' && req.postDataJSON().action==='sync'){
          const body=req.postDataJSON();
          // Validate the envelope instead of substring matches inside random
          // base64 (a ciphertext can contain short strings such as "jpg").
          if(Object.keys(body).sort().join(' ')!=='action cursor items nonce scope v' ||
              !body.items.every(i=>Object.keys(i).sort().join(' ')==='box id' && /^[\w+/]+={0,2}$/.test(i.box)) ||
              /book-|s01-|police-|SI-access|si_exam|@|연습|문항|정답|이름|\.png/.test(JSON.stringify(body))) errors.push('unexpected field in signed message');
          if(req.headers().authorization) errors.push('unexpected credential header');
          p.syncCount++;
        }
      });
      p.syncCount=0;
      return p;
    };
    const desk=await make(chrome,1366),phone=await make(safari,390);
    const snapshot=async(p,name)=>{
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
      if(process.env.SHOTS) await p.screenshot({path:path.join(process.env.SHOTS,name+'.png')});
    };
    const goto=async(p,to)=>p.goto(origin+'/'+to,{waitUntil:'domcontentloaded'});
    const openBank=async p=>{
      await p.locator('.exam-subjects button').last().click();
      await p.waitForSelector('#bank-start');
      assert.equal(await p.isChecked('#sync-toggle'),false);
      assert.equal(await p.locator('input[type=file],#exam-pin,[data-exam-lock]').count(),0);
      assert.equal(await p.evaluate(()=>localStorage.getItem('si_exam_key_v1')),null);
    };
    const enter=async p=>{
      await goto(p,'#/cbt');
      await p.waitForSelector('#entry-go:enabled');
    };
    const login=async (p,handle='admin')=>{
      await enter(p);
      await p.fill('[name=name]',handle);
      await p.fill('[name=password]',password);
      await p.click('#entry-go');
      try {
        await p.waitForFunction(()=>document.querySelector('.cbt-card')||
          (!document.querySelector('#entry-go').disabled&&!document.querySelector('#entry').hidden&&
          document.querySelector('#entry-note').textContent.trim()),null,{timeout:20000});
        if(!await p.locator('.cbt-card').count())throw Error('unavailable');
      }
      catch {
        const state=await p.evaluate(()=>({
          entry:!document.querySelector('#entry').hidden,
          waiting:document.querySelector('#entry-go').disabled,
          issue:document.querySelector('#entry-note').textContent.slice(0,48),
          failure:!!document.querySelector('#app .empty-box')
        }));
        console.error('Last API statuses',p.safeResponses.slice(-8));
        throw Error('login state '+JSON.stringify(state));
      }
      await openBank(p);
    };
    const logout=async p=>{
      await p.click('#member-open');await p.click('#sign-out');await p.waitForSelector('#entry-go:enabled');
    };
    const join=async(p,handle,email,approved)=>{
      await enter(p);
      await p.click('#choose-join');
      await p.fill('[name=name]',handle);
      await p.fill('[name=email]',email);
      await p.click('#entry-go');
      await p.waitForFunction(ok=>document.querySelector('#entry-note').innerText.includes(ok?'이메일로 보낸':'접수됐습니다'),approved);
      if(!approved)return;
      const link=once(child,'message');child.send({email});
      const [{link:url}]=await link;
      if(handle==='admin'){
        await p.fill('[name=mailLink]',url);
      }else{
        await p.goto(url,{waitUntil:'domcontentloaded'});
      }
      await p.waitForSelector('[name=repeat]:enabled');
      assert.ok(!p.url().includes('code='));
      for(const k of ['password','repeat'])await p.fill('[name='+k+']',password);
      await p.check('[name=remember]');
      await p.click('#entry-go');
      await p.waitForSelector('.topbar');
      await p.waitForSelector('.exam-subjects');
      assert.equal(new URL(p.url()).hash,'#/cbt');
    };
    const done=p=>p.waitForFunction(()=>document.querySelector('[data-sync-status]')?.textContent==='동기화 완료');
    const enable=async p=>{await p.locator('#sync-toggle').check();await done(p);};
    const refresh=async p=>{
      await Promise.all([p.waitForResponse(r=>r.url()===origin+'/api/exam' && r.request().postDataJSON().action==='sync'),p.click('#sync-refresh')]);
      await done(p);
    };
    const exit=async p=>{await p.click('#cbt-exit');await p.waitForSelector('#sync-open');await done(p);};
    const choice=(p,i)=>p.locator('.cbt-runner .choice-btn').nth(i);
    const current=async(p,i)=>p.waitForSelector('.cbt-runner[data-question="'+i+'"]');
    const count=p=>p.locator('#sync-list option').count();
    note('logged-out deep links and direct files denied; entry on desktop and phone');
    for(const p of [desk,phone]){
      await enter(p);
      assert.equal(await p.locator('.cbt-card').count(),0);
      assert.ok(!await p.isVisible('.topbar'));
      await snapshot(p,p===desk?'account-desktop':'account-phone');
    }
    for(const url of ['/data/public-exams.json','/assets/v2/study.js','/data/curriculum.json','/sealed/0.pack','/annual-sealed/1501.pack','/api/exam?slot=0']){
      assert.ok([401,404].includes((await fetch(origin+url)).status));
    }
    for(const action of ['open','list','read','packets','sync','annual','restore']) {
      const r=await fetch(origin+'/api/exam',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({action})});
      assert.equal(r.status,401);assert.ok(r.headers.get('cache-control').includes('no-store'));
    }
    await desk.evaluate(()=>{
      localStorage.setItem('si_sections_v1',JSON.stringify({last:'s02-1',topics:{'s02-1':'done'}}));
      localStorage.setItem('si_exam_save_v1','no');
      localStorage.setItem('si_exam_book_v1_existing','legacy-sentinel');
    });
    note('local verified admin setup; inbox, approval and rejection');
    await desk.clock.install();
    await join(desk,'admin','owner@example.test',true);
    const guest=await make(chrome,375);
    await join(guest,'member','member@example.test',false);
    await join(guest,'rejected','rejected@example.test',false);
    await desk.clock.fastForward(65000);
    await desk.waitForFunction(()=>document.getElementById('member-badge').textContent==='2');
    await desk.click('#member-open');
    await desk.waitForSelector('#application-list span');
    assert.equal(await desk.locator('#application-list span').count(),2);
    await snapshot(desk,'approvals');
    await desk.click('[data-decision=approved]');
    await desk.waitForFunction(()=>document.querySelectorAll('#application-list span').length===1);
    await desk.click('[data-decision=rejected]');
    await desk.waitForFunction(()=>document.querySelectorAll('#application-list span').length===0);
    await desk.click('#member-close');
    note('approved account · no admin UI · same bank · distinct profile');
    await join(guest,'member','member@example.test',true);await openBank(guest);
    await guest.click('#member-open');
    assert.ok(!await guest.isVisible('#approval-inbox'));
    await guest.click('#member-close');
    // Copy the owner's disposable v1 storage onto a shared browser. Regular
    // members cannot adopt an old profile or see the owner's inbox.
    await guest.evaluate(m=>{for(const [k,v] of Object.entries(m))localStorage.setItem(k,v);},legacy);
    assert.ok(await guest.evaluate(keys=>keys.every(k=>examAccess.saved(k)===null),Object.keys(legacy)));
    await logout(guest);
    await guest.context().close();
    note('same session after reload, no file, no opt-in or separate exam PIN');
    await desk.clock.fastForward(16*60000);
    await desk.reload();await openBank(desk);await login(phone);
    assert.equal(await desk.isVisible('#entry'),false);
    assert.equal(await desk.evaluate(()=>document.cookie.includes('si-lab-')),false);
    assert.equal(desk.syncCount+phone.syncCount,0);
    if(process.env.CHECK_ENTRY) {
      for(let n=1;n<=7;n++){
        note('phone session '+n+(n<5?' re-entry':' fresh context'));
        const extra=n<5?phone:await make(safari,375);
        if(extra===phone)await logout(phone);else await enter(extra);
        await login(extra);
        if(extra!==phone)await extra.context().close();
      }
      assert.deepEqual(errors,[]);
      note('mobile re-entry and clean sessions completed');
      return;
    }
    if(process.env.CHECK_CBT) {
      await require('./cbt.cjs')({desk,phone,origin,choice,current,snapshot,note});
      assert.deepEqual(errors,[]);
      return;
    }
    note('opt in on two devices, no historical upload');
    await enable(desk);await enable(phone);
    assert.equal(await count(phone),0);
    assert.equal(await phone.evaluate(()=>localStorage.getItem('si_sections_v1')),null);
    await snapshot(phone,'mobile-hub');
    if(process.env.CHECK_RESTORE) {
      note('new reader starts clean, even with a second device signed in');
      assert.equal(await phone.evaluate(()=>studySync.seen('synthetic-36')),false);
      const populate=async p=>{await p.evaluate(map=>{
        for(const [k,v] of Object.entries(map))localStorage.setItem(k,v);
      },legacy);await p.reload();await p.locator('.exam-subjects button').last().click();
        await p.waitForSelector('#bank-start');await done(p);await p.click('[data-paper="8"]');
      };
      const previous=async p=>p.evaluate(k=>{
        const old=studySync.view({key:k+'_upper_v1',results:{},scores:[]});
        const entry=old.results['book-1-41'];
        return {scores:old.scores.length,tries:entry?.count||0,topic:studySync.reading({topics:{}}).topics['s02-1']||'',
          wrong:entry?.pick,seen:studySync.seen('synthetic-36'),seenResult:studySync.seen('synthetic-41')};
      },key);
      const expect={scores:1,tries:4,topic:'done',wrong:2,seen:true,seenResult:true};
      await populate(desk);
      assert.doesNotMatch(await desk.innerText('[data-range=upper]'),/75점/);
      assert.ok(await desk.evaluate(()=>examAccess.awaitingHistory()));
      assert.ok(!desk.safeResponses.some(r=>r[0]==='restore'));
      assert.equal((await previous(phone)).scores,0);
      await desk.click('#sync-import');
      await desk.waitForFunction(()=>document.querySelector('[data-import-note]').innerText.includes('합쳤습니다'));
      await done(desk);await refresh(phone);
      assert.deepEqual(await previous(phone),expect);
      await phone.click('[data-paper="8"]');
      assert.match(await phone.innerText('[data-range=upper]'),/75점/);
      await snapshot(phone,'restored-phone');
      note('second copy of the same legacy records does not count twice');
      await populate(phone);await phone.click('#sync-import');
      await phone.waitForFunction(()=>document.querySelector('[data-import-note]').innerText.includes('이미 합친'));
      await refresh(desk);await refresh(phone);
      assert.deepEqual(await previous(desk),expect);assert.deepEqual(await previous(phone),expect);
      await desk.reload();await desk.locator('.exam-subjects button').last().click();
      await done(desk);assert.ok(!await desk.isVisible('#sync-import'));
      for(const p of [desk,phone])assert.ok(await p.evaluate(m=>Object.entries(m).every(([k,v])=>localStorage.getItem(k)===v),legacy));
      note('unreadable legacy record leaves v1 encrypted blob intact; partial import refused');
      const broken=await make(chrome,430);await login(broken);
      const bad={...legacy};bad[key+'_seen_v1']=JSON.stringify({iv:'!',body:'bad'});
      await broken.evaluate(m=>{for(const [k,v] of Object.entries(m))localStorage.setItem(k,v);},bad);
      await enable(broken);await broken.click('#sync-import');
      await broken.waitForFunction(()=>document.querySelector('[data-import-note]').innerText.includes('보존'));
      assert.ok(await broken.evaluate(m=>Object.entries(m).every(([k,v])=>localStorage.getItem(k)===v),bad));
      const report=once(child,'message');child.send('inspect');
      const [result]=await report;assert.ok(result.safe);assert.equal(result.count,4);
      assert.deepEqual(errors,[]);
      note('one-time migration complete, four minimal encrypted events, prior records unchanged');
      return;
    }
    note('computer upper half immediate check + flag + move + ungraded pick');
    await desk.click('[data-range=upper]');
    await choice(desk,1).click();await desk.click('#cbt-check');
    await desk.waitForSelector('#quick-result h3');
    await desk.click('#cbt-bm');await desk.click('#cbt-next');
    await choice(desk,2).click();
    await exit(desk);
    await snapshot(desk,'desktop-resume');
    note('phone restore cursor, pending, graded item, mark and explanation');
    await refresh(phone);
    assert.equal(await count(phone),1);
    for(const width of [375,390,430]) {
      await phone.setViewportSize({width,height:844});
      await snapshot(phone,'mobile-resume-'+width);
      assert.ok((await phone.locator('#sync-open').boundingBox()).height>=44);
      assert.ok((await phone.locator('#sync-list').boundingBox()).height>=44);
    }
    await phone.setViewportSize({width:390,height:844});
    await phone.click('#sync-open');
    await current(phone,1);
    assert.equal(await choice(phone,2).getAttribute('aria-pressed'),'true');
    await phone.click('#cbt-prev');await current(phone,0);
    assert.equal(await phone.getAttribute('#cbt-bm','aria-pressed'),'true');
    await phone.waitForSelector('#quick-result h3');
    await phone.click('#cbt-next');await phone.click('#cbt-check');
    await phone.click('#cbt-submit');await phone.waitForSelector('#score-title');
    const upperScore=await phone.innerText('.score-summary');
    await phone.click('#res-hub');await done(phone);
    note('closed draft becomes a read-only review and preserves attempt count');
    await refresh(desk);await desk.waitForSelector('#sync-open');
    assert.equal(await desk.innerText('#sync-open'),'채점 결과 보기');
    await desk.click('#sync-open');await desk.waitForSelector('#score-title');
    assert.equal(await desk.innerText('.score-summary'),upperScore);
    await desk.click('#res-hub');await done(desk);
    assert.equal(await count(desk),1);
    note('full 100-question range reuses exposure without overwriting half score');
    await desk.click('#bank-start');await current(desk,0);
    assert.equal(await desk.locator('.omr-cell').count(),100);
    assert.equal(await desk.locator('#quick-result h3').count(),0);
    await choice(desk,0).click();
    await desk.click('#cbt-submit');await desk.waitForSelector('#score-title');
    assert.ok((await desk.innerText('#app')).includes('반복 연습'));
    await desk.click('#res-hub');await done(desk);await refresh(phone);
    assert.equal(await count(phone),2);
    assert.ok((await phone.innerText('[data-range=full]')).includes('1점'));
    assert.ok((await phone.innerText('[data-range=upper]')).includes('0점'));
    note('mobile lower progress and separate fresh 100 answers across devices');
    await phone.click('[data-range=lower]');await current(phone,0);
    await choice(phone,0).click();await phone.click('#cbt-check');
    await phone.click('#cbt-submit');await phone.waitForSelector('#score-title');await phone.click('#res-hub');
    await done(phone);await refresh(desk);
    assert.match(await desk.innerText('[data-range=lower]'),/2점/);
    await desk.click('[data-paper="1"]');await desk.click('#bank-start');await current(desk,0);
    const rapid=(p,from,to)=>p.evaluate(({from,to})=>{
      for(let i=from;i<to;i++){
        if(document.querySelector('.cbt-runner')?.dataset.question!==String(i)) throw Error('navigation');
        document.querySelector('.cbt-runner .choice-btn[data-ci="0"]').click();
        if(i<99) document.querySelector('#cbt-next').click();
      }
    },{from,to});
    await rapid(desk,0,48);
    await exit(desk);await refresh(phone);
    await phone.click('#sync-open');await current(phone,48);
    assert.equal(await phone.locator('.cbt-runner [aria-pressed=true].choice-btn').count(),0);
    assert.equal(await phone.locator('.omr-cell').count(),100);
    assert.equal(await phone.locator('.omr-cell.answered').count() || Number(await phone.getAttribute('#answer-progress','value')),48);
    await rapid(phone,48,100);await phone.click('#cbt-submit');await phone.waitForSelector('#score-title');
    assert.match(await phone.innerText('.score-summary'),/100점/);
    assert.ok((await phone.innerText('#app')).includes('첫 풀이'));
    await phone.click('#res-hub');await done(phone);await refresh(desk);
    await desk.click('[data-paper="1"]');
    assert.match(await desk.innerText('[data-range=full]'),/100점/);
    note('authenticated supplemental annual reference reopens from stable slot');
    await phone.locator('.exam-subjects button').nth(2).click();
    await phone.click('[data-annual="1501"]');await current(phone,0);
    await choice(phone,0).click();await exit(phone);
    await refresh(desk);await desk.click('#sync-open');await current(desk,0);
    assert.equal(await choice(desk,0).getAttribute('aria-pressed'),'true');
    await desk.click('#cbt-submit');await desk.waitForSelector('#score-title');await desk.click('#res-hub');await done(desk);
    await refresh(phone);
    assert.equal(await count(phone),5);
    note('reading, explicit undo, 447-practice projection and unaffected older topic');
    const nav=async(p,hash)=>p.evaluate(h=>{location.hash=h;},hash);
    const hub=async p=>{
      await p.click('[data-route=cbt]');
      await p.waitForSelector('#sync-refresh');
      await refresh(p);
    };
    await nav(desk,'#/part/1?at=s01-2');
    await desk.click('#complete-topic');
    await nav(desk,'#/part/1?tab=quiz');await desk.locator('.q-card .choice-btn').nth(2).click();
    await hub(desk);await refresh(phone);
    await nav(phone,'#/part/1?at=s01-2');await phone.waitForSelector('#complete-topic');
    assert.equal(await phone.getAttribute('#complete-topic','aria-pressed'),'true');
    await phone.click('#complete-topic');
    await nav(phone,'#/part/1?tab=quiz');await phone.waitForSelector('.q-card');
    assert.equal(await phone.locator('.q-card .choice-btn').nth(2).getAttribute('aria-pressed'),'true');
    await phone.click('#sq-reset');
    await hub(phone);await refresh(desk);
    await nav(desk,'#/part/1?at=s01-2');await desk.waitForSelector('#complete-topic');
    assert.equal(await desk.getAttribute('#complete-topic','aria-pressed'),'false');
    await nav(desk,'#/part/1?tab=quiz');await desk.waitForSelector('.q-card');
    assert.equal(await desk.locator('.q-card .choice-btn').nth(2).getAttribute('aria-pressed'),'false');
    assert.equal(await desk.evaluate(()=>JSON.parse(examAccess.saved('si_sections_v1')).topics['s02-1']),'done');
    assert.equal(await phone.evaluate(()=>JSON.parse(examAccess.saved('si_sections_v1')).topics['s02-1']),undefined);
    await hub(desk);
    note('Render wake-up: delayed service + HTML, progress remains usable');
    let stalled=0;
    await desk.route('**/api/exam',async r=>{
      if(r.request().postDataJSON().action!=='sync')return r.continue();
      if(stalled++===0){
        await new Promise(resolve=>setTimeout(resolve,3900));
        await r.fulfill({status:200,contentType:'text/html',body:'warming'});
      } else await r.continue();
    });
    await desk.click('#sync-refresh');
    await desk.waitForFunction(()=>document.querySelector('[data-sync-status]')?.textContent.includes('깨우'));
    await desk.locator('.exam-subjects button').first().click();
    await desk.waitForFunction(()=>document.querySelector('[data-sync-status]')?.textContent.includes('연결 대기'));
    await done(desk);
    await desk.unroute('**/api/exam');
    note('offline annual responses, durable queue, sign out, refresh and explicit re-enable');
    await desk.route('**/api/exam',r=>r.request().postDataJSON().action==='sync'?r.abort('internetdisconnected'):r.continue());
    await desk.locator('[data-start-idx]').first().click();
    await choice(desk,2).click();await desk.click('#cbt-next');await desk.click('#cbt-bm');
    await desk.click('#cbt-exit');
    await desk.waitForFunction(()=>document.querySelector('[data-sync-status]')?.textContent.includes('연결 대기'));
    const stored=await desk.evaluate(async()=>{
      const name=(await indexedDB.databases()).find(x=>x.name.startsWith('si-sync-')).name;
      const db=await new Promise(resolve=>{const r=indexedDB.open(name);r.onsuccess=()=>resolve(r.result);});
      const entries=await new Promise(resolve=>{const r=db.transaction('events').objectStore('events').getAll();r.onsuccess=()=>resolve(r.result);});
      db.close();
      return {unanswered:entries.filter(x=>!x.seq).length,safe:entries.every(x=>Object.keys(x).sort().join(' ')==='box id seq' && !/book-|police-|SI-access|synthetic|si_exam|\.png/.test(x.box))};
    });
    assert.ok(stored.unanswered>=4 && stored.safe);
    await logout(desk);
    const afterLock=desk.syncCount;
    await desk.unroute('**/api/exam');await desk.reload();
    await login(desk);assert.equal(desk.syncCount,afterLock);
    await enable(desk);await refresh(phone);
    assert.equal(await count(phone),6);
    assert.equal(await phone.innerText('#sync-open'),'이어서 풀기');
    await phone.click('#sync-open');await current(phone,1);
    assert.equal(await phone.getAttribute('#cbt-bm','aria-pressed'),'true');
    await phone.click('#cbt-prev');assert.equal(await choice(phone,2).getAttribute('aria-pressed'),'true');
    await exit(phone);
    note('two devices edit different answers concurrently: merge by question');
    await refresh(desk);
    await Promise.all([desk.click('#sync-open'),phone.click('#sync-open')]);
    await current(desk,0);await current(phone,0);
    await phone.click('#cbt-next');
    await Promise.all([choice(desk,0).click(),choice(phone,1).click()]);
    await Promise.all([exit(desk),exit(phone)]);
    await refresh(phone);await refresh(desk);
    for(const p of [desk,phone]){
      await p.click('#sync-open'); await p.waitForSelector('.cbt-runner');
      await p.click('[data-go="0"]');
      assert.equal(await choice(p,0).getAttribute('aria-pressed'),'true');
      await p.click('[data-go="1"]');
      assert.equal(await choice(p,1).getAttribute('aria-pressed'),'true');
      await exit(p);
    }
    note('no resurrection when the other device submits a shared attempt');
    await refresh(desk);await refresh(phone);
    await Promise.all([desk.click('#sync-open'),phone.click('#sync-open')]);
    await desk.click('#cbt-submit');await desk.waitForSelector('#score-title');
    await desk.click('#res-hub');await done(desk);
    await phone.click('#cbt-next');await phone.click('#cbt-exit');await phone.waitForSelector('#sync-open');await refresh(phone);
    assert.equal(await phone.innerText('#sync-open'),'채점 결과 보기');
    assert.equal(await count(phone),6);
    assert.equal(await desk.evaluate(()=>localStorage.getItem('si_exam_book_v1_existing')),'legacy-sentinel');
    note('off means no network and no remote history in either public view');
    await phone.uncheck('#sync-toggle');
    assert.equal(await count(phone),0);
    const off=phone.syncCount;
    await phone.locator('.exam-subjects button').first().click();await phone.locator('[data-start-idx]').first().click();
    await choice(phone,1).click();await phone.click('#cbt-exit');
    await logout(phone);
    assert.equal(phone.syncCount,off);
    assert.equal(await phone.locator('#sync-tools').count(),0);
    assert.equal(await phone.evaluate(()=>localStorage.getItem('si_exam_key_v1')),null);
    note('ciphertext corruption fails closed without replacing prior records');
    await desk.evaluate(async()=>{
      const name=(await indexedDB.databases()).find(x=>x.name.startsWith('si-sync-')).name;
      const db=await new Promise(resolve=>{const r=indexedDB.open(name);r.onsuccess=()=>resolve(r.result);});
      await new Promise(resolve=>{
        const tx=db.transaction('events','readwrite');
        const get=tx.objectStore('events').openCursor();
        get.onsuccess=()=>{const c=get.result;c.update({...c.value,box:'invalid'});};
        tx.oncomplete=()=>resolve();
      });
      db.close();
    });
    await desk.uncheck('#sync-toggle');
    const beforeCorrupt=desk.syncCount;
    await desk.check('#sync-toggle');
    await desk.waitForFunction(()=>document.querySelector('[data-sync-status]')?.textContent.includes('멈췄습니다'));
    assert.equal(desk.syncCount,beforeCorrupt);
    assert.equal(await desk.evaluate(()=>localStorage.getItem('si_exam_book_v1_existing')),'legacy-sentinel');
    note('inspect every stored synthetic event after authorized decryption in the test process');
    const report=once(child,'message');
    child.send('inspect');
    const [result]=await report;
    assert.ok(result.count>=200 && result.safe);
    console.log('verified encrypted synthetic events',result.count);
    note('desktop Chromium / mobile WebKit completed');

    assert.deepEqual(errors,[]);
  } finally {
    if(errors.length) console.error('browser exceptions:',errors.slice(0,4));
    for (const b of browsers) await b.close();
    if(child.connected) child.disconnect();
  }
}
check().catch(e=>{
  const reason=e instanceof assert.AssertionError ? 'assertion' : e.message.split('\n')[0].slice(0,155);
  console.error('FAILED:',stage,reason,(e.stack.match(/(?:browser|cbt)\.cjs:\d+/)||[])[0]||'');
  process.exitCode=1;
});
