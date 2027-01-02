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
  const child=fork(path.join(__dirname,'site.cjs'),[],{stdio:['ignore','ignore','inherit','ipc']});
  try {
    const [{origin,pin,packet}]=await Promise.race([once(child,'message'),once(child,'exit').then(()=>{throw Error('server');})]);
    const chrome=await chromium.launch({executablePath:process.env.CHROMIUM_BIN,args:['--disable-dev-shm-usage']});
    browsers.push(chrome);
    const safari=await webkit.launch({executablePath:process.env.WEBKIT_BIN,env:{...process.env,LD_LIBRARY_PATH:process.env.WEBKIT_LIBS||''}});
    browsers.push(safari);
    const make=async(browser,width)=>{
      const context=await browser.newContext({viewport:{width,height:844},hasTouch:width<600,isMobile:width<600});
      await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
      const p=await context.newPage();
      p.setDefaultTimeout(8500);
      p.on('dialog',d=>d.accept());
      p.on('pageerror',e=>errors.push(e.message.slice(0,130)));
      p.on('request',req=>{
        if(req.url()===origin+'/api/sync'){
          const body=req.postDataJSON();
          // Validate the envelope instead of substring matches inside random
          // base64 (a ciphertext can contain short strings such as "jpg").
          if(Object.keys(body).sort().join(' ')!=='at cursor items nonce signature v' ||
              !body.items.every(i=>Object.keys(i).sort().join(' ')==='box id' && /^[\w+/]+={0,2}$/.test(i.box)) ||
              /book-|s01-|police-|SI-access|si_exam|@|연습|문항|정답|이름|\.png/.test(JSON.stringify(body)) ||
              JSON.stringify(body).includes(packet.wrapped)) errors.push('unexpected field in signed message');
          if(req.headers().cookie || req.headers().authorization) errors.push('unexpected credential header');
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
    const login=async p=>{
      await goto(p,'#/cbt');
      await p.locator('.exam-subjects button').last().click();
      await p.locator('#exam-file').setInputFiles({name:'synthetic.sikey',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(packet))});
      await p.locator('#exam-pin').fill(pin);
      await p.locator('.exam-gate button[type=submit]').click();
      await p.waitForSelector('#bank-start');
      assert.equal(await p.isChecked('#sync-toggle'),false);
      assert.equal(await p.evaluate(()=>localStorage.getItem('si_exam_key_v1')),null);
    };
    const done=p=>p.waitForFunction(()=>document.querySelector('[data-sync-status]')?.textContent==='동기화 완료');
    const enable=async p=>{await p.locator('#sync-toggle').check();await done(p);};
    const refresh=async p=>{
      await Promise.all([p.waitForResponse(r=>r.url()===origin+'/api/sync'),p.click('#sync-refresh')]);
      await done(p);
    };
    const exit=async p=>{await p.click('#cbt-exit');await p.waitForSelector('#sync-open');await done(p);};
    const choice=(p,i)=>p.locator('.cbt-runner .choice-btn').nth(i);
    const current=async(p,i)=>p.waitForSelector('.cbt-runner[data-question="'+i+'"]');
    const count=p=>p.locator('#sync-list option').count();
    note('public visitor · existing annals and locally stored state');
    await goto(desk,'#/cbt');
    await desk.waitForSelector('.cbt-card');
    assert.equal(await desk.locator('#sync-tools').count(),0);
    await desk.evaluate(()=>{
      localStorage.setItem('si_sections_v1',JSON.stringify({last:'s02-1',topics:{'s02-1':'done'}}));
      localStorage.setItem('si_exam_save_v1','no');
      localStorage.setItem('si_exam_book_v1_existing','legacy-sentinel');
    });
    await desk.locator('[data-start-idx]').first().click();
    await choice(desk,1).click();await desk.click('#cbt-exit');
    assert.equal(desk.syncCount,0);
    note('unlock with synthetic credential · no implicit opt-in');
    await login(desk);await login(phone);
    assert.equal(desk.syncCount+phone.syncCount,0);
    note('opt in on two devices, no historical upload');
    await enable(desk);await enable(phone);
    assert.equal(await count(phone),0);
    assert.equal(await phone.evaluate(()=>localStorage.getItem('si_sections_v1')),null);
    await snapshot(phone,'mobile-hub');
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
    assert.equal(await desk.evaluate(()=>JSON.parse(localStorage.getItem('si_sections_v1')).topics['s02-1']),'done');
    assert.equal(await phone.evaluate(()=>JSON.parse(localStorage.getItem('si_sections_v1')).topics['s02-1']),undefined);
    await hub(desk);
    note('Render wake-up: delayed service + HTML, progress remains usable');
    let stalled=0;
    await desk.route('**/api/sync',async r=>{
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
    await desk.unroute('**/api/sync');
    note('offline annual responses, durable queue, lock, refresh and explicit re-enable');
    await desk.route('**/api/sync',r=>r.abort('internetdisconnected'));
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
    await desk.click('#exam-lock');await desk.waitForSelector('#exam-file');
    const afterLock=desk.syncCount;
    await desk.unroute('**/api/sync');await desk.reload();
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
    await phone.click('#exam-lock');await phone.waitForSelector('#exam-pin');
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
  console.error('FAILED:',stage,reason,(e.stack.match(/browser\.cjs:\d+/)||[])[0]||'');
  process.exitCode=1;
});
