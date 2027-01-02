/* Optional, authenticated progress only. No catalog, correct answers, scanned
   material, device names or personal details. v1 import requires an explicit action. */
const studySync = (() => {
  'use strict';
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  const topic = /^s\d\d-[1-9]\d?$/;
  const practice = /^s\d\d-(?:new-)?\d\d$/;
  const opaque = /^[a-zA-Z0-9_-]{1,64}$/;
  const bookKey = /^si_exam_book_v1_[a-f0-9]{64}_[a-f0-9]{64}(?:_(?:basic|mock|upper|lower|full)_v1)?$/;
  const int = (n,lo,hi) => Number.isSafeInteger(n) && n>=lo && n<=hi;
  const id = n => typeof n==='string' && uuid.test(n);
  const validPick = n => int(n,0,3);
  const fields = (e,s) => e && Object.keys(e).sort().join(' ')===s;
  const assert = ok => { if (!ok) throw Object.assign(Error('Incompatible progress'),{terminal:true}); };
  const byStamp = (a,b) => a.event.clock-b.event.clock || (a.id<b.id ? -1 : a.id>b.id ? 1 : 0);
  const modes = {full:'전체',upper:'상',lower:'하',mock:'실전',basic:'기초'};
  function legacyValid(field,r){
    if(!Array.isArray(r))return false;
    const question=()=>typeof r[0]==='string' && /^book-[1-5]-[1-9]\d{0,3}$/.test(r[0]);
    const time=t=>int(t,1,8640000000000000);
    switch(field){
      case 'reading':return r.length===3 && topic.test(r[0]) && ['done','skip',''].includes(r[1]) && typeof r[2]==='boolean';
      case 'seen':return r.length===1 && question();
      case 'result':return r.length===5 && question() && int(r[1],-1,3) && int(r[2],1,100000) && typeof r[3]==='boolean' && time(r[4]);
      case 'score':return r.length===8 && time(r[0]) && typeof r[1]==='boolean' && int(r[2],0,6) &&
        int(r[3],0,100) && int(r[4],1,100) && int(r[5],0,r[4]) && int(r[6],0,r[4]-r[5]) && int(r[7],0,100);
      default:return false;
    }
  }
  function validate(e) {
    assert(e && int(e.clock,1,Number.MAX_SAFE_INTEGER) && int(e.at,1,8640000000000000));
    switch(e.kind) {
      case 'import':
        return assert(fields(e,'at clock field key kind rows') && (e.field==='reading' ? e.key==='' : bookKey.test(e.key)) &&
          Array.isArray(e.rows)&&int(e.rows.length,1,40)&&e.rows.every(row=>legacyValid(e.field,row)));
      case 'read':
        return assert(fields(e,'at clock kind mark topic') && topic.test(e.topic) && [null,'done','skip',''].includes(e.mark));
      case 'quiz':
        return assert(fields(e,'at clock ids kind pick') && Array.isArray(e.ids) && e.ids.length>0 && e.ids.length<=447 &&
          e.ids.every(q=>practice.test(q)) && (e.pick===null || (e.ids.length===1 && validPick(e.pick))));
      case 'begin':
        return assert(fields(e,'at clock first ids key kind lesson number paper retry run slot subject') &&
          id(e.run) && typeof e.first==='boolean' && typeof e.retry==='boolean' &&
          (e.lesson==='' || /^s\d\d(?:-[1-9]\d?)?$/.test(e.lesson)) &&
          int(e.number,0,100) && int(e.subject,0,6) &&
          Array.isArray(e.ids) && int(e.ids.length,1,100) && new Set(e.ids).size===e.ids.length &&
          e.ids.every(k=>typeof k==='string' && opaque.test(k)) &&
          (e.key ? bookKey.test(e.key) && e.slot===0 && e.paper==='' :
            e.key==='' && e.ids.length===20 && (e.slot ? int(e.slot,1501,1512) && e.paper==='' : e.slot===0 && opaque.test(e.paper))));
      case 'step':
        return assert(fields(e,'at clock flag i kind pick prev run stage') && id(e.run) &&
          int(e.i,0,99) && (e.prev===null || id(e.prev)) && (e.flag===null || typeof e.flag==='boolean') &&
          (e.stage==='move' ? e.pick===null : ['pending','answer'].includes(e.stage) && validPick(e.pick)));
      case 'finish':
        return assert(fields(e,'at clock kind picks run') && id(e.run) && Array.isArray(e.picks) &&
          int(e.picks.length,1,100) && e.picks.every(n=>n===null || validPick(n)));
      default: assert(false);
    }
  }
  function empty() {
    return {clock:0, last:null, topics:new Map(), imports:new Map(), quiz:new Map(), runs:new Map(), conflict:false};
  }
  // The logical clock advances after each observed edit. Opaque event IDs
  // break ties across offline devices without trusting either wall clock.
  function apply(model,row) {
    const e=row.event;
    model.clock=Math.max(model.clock,e.clock);
    if (e.kind==='import') {
      for(const value of e.rows){
        const row=[e.key,e.field,value];
        model.imports.set(JSON.stringify(row),row);
        if(e.field==='reading'){
          const [id,mark,isLast]=value;
          if(mark&&!model.topics.has(id)) model.topics.set(id,mark);
          if(isLast&&!model.last)model.last=id;
        }
      }
    } else if (e.kind==='read') {
      model.last=e.topic;
      if (e.mark!==null) model.topics.set(e.topic,e.mark);
    } else if (e.kind==='quiz') {
      for (const key of e.ids) model.quiz.set(key,e.pick);
    } else if (e.kind==='begin') {
      assert(!model.runs.has(e.run));
      model.runs.set(e.run,{...e,cur:0,answers:{},pending:{},bookmarks:{},exposure:new Map([[0,e.clock]]),
        completed:false,gradedAt:{},edited:{}});
    } else {
      const run=model.runs.get(e.run);
      assert(run);
      if (run.completed) {
        if (e.kind==='finish' || e.stage==='answer' && run.answers[e.i]!==e.pick) model.conflict=run.conflict=true;
        return;
      }
      run.clock=e.clock;
      run.at=e.at;
      if (e.kind==='finish') {
        assert(e.picks.length===run.ids.length);
        run.completed=true;
        run.pending={};
        run.answers={};
        e.picks.forEach((pick,i)=>{
          if (pick!==null) run.answers[i]=pick;
          if (!run.exposure.has(i)) run.exposure.set(i,e.clock);
          run.gradedAt[i] ||= e.at;
        });
      } else {
        const i=e.i;
        assert(i<run.ids.length);
        run.cur=i;
        if (!run.exposure.has(i)) run.exposure.set(i,e.clock);
        if (e.flag!==null) run.bookmarks[i]=e.flag;
        if (e.stage!=='move') {
          const quick= /_(?:basic|upper|lower)_v1$/.test(run.key);
          if ((run.edited[i]||null)!==e.prev && (run.answers[i]??run.pending[i])!==e.pick) {
            model.conflict=run.conflict=true;
          }
          if (quick && run.answers[i]!=null) return;
          run.edited[i]=row.id;
          if (e.stage==='pending') run.pending[i]=e.pick;
          else {
            run.answers[i]=e.pick;
            delete run.pending[i];
            if (quick) run.gradedAt[i]=e.at;
          }
        }
      }
    }
  }
  function replay(rows) {
    const model=empty();
    for(const row of Array.from(rows).sort(byStamp)) {
      validate(row.event);
      apply(model,row);
    }
    return model;
  }

  function openStore(name) {
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open(name,2);
      req.onupgradeneeded=()=>{
        const table=req.result.objectStoreNames.contains('events') ? req.transaction.objectStore('events') :
          req.result.createObjectStore('events',{keyPath:'id'});
        if (!table.indexNames.contains('seq')) table.createIndex('seq','seq');
      };
      req.onsuccess=()=>resolve(req.result);
      req.onerror=req.onblocked=()=>reject(Error('storage'));
    });
  }
  function access(db,rows,cursor=0) {
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('events',rows?'readwrite':'readonly');
      const store=tx.objectStore('events');
      // Don't reload years of acknowledged events on every practice tap.
      const reads=[];
      if (rows) for(const {id,box,seq} of rows) store.put({id,box,seq});
      else {
        const bySeq=store.index('seq');
        reads.push(bySeq.getAll(0),bySeq.getAll(IDBKeyRange.lowerBound(cursor,true)));
      }
      tx.oncomplete=()=>resolve(reads.flatMap(r=>r.result));
      tx.onabort=tx.onerror=()=>reject(Error('storage'));
    });
  }
  let session, panel;
  const alive=s=>s===session && examAccess.check() && !s.stop.signal.aborted;
  const enabled=()=>Boolean(session?.ready && !session.failed && alive(session));
  const pending=s=>[...s.rows.values()].filter(row=>!row.seq);
  const status=(s,msg)=>{
    if (!alive(s)) return;
    s.msg=msg;
    const note=panel?.querySelector('[data-sync-status]');
    if(note) note.textContent=msg;
  };
  function stop() {
    const s=session;
    session=null;
    if (!s) return;
    clearTimeout(s.timer);
    s.stop.abort();
    // Already sealed in-flight writes may finish. No post-logout network traffic.
    s.writes.finally(()=>s.db?.close());
  }
  function schedule(s,ms=600) {
    if (!alive(s) || s.failed) return;
    clearTimeout(s.timer);
    s.timer=setTimeout(()=>flush(s),ms);
  }
  function failure(s,err) {
    if (!alive(s)) return;
    s.trusted=false;
    if (err.terminal) {
      s.failed=true;
      status(s,err.auth ? '동기화 인증을 확인하세요. 기기 기록은 남아 있습니다.' :
        '기록이나 저장소를 확인할 수 없어 동기화를 멈췄습니다. 기존 기록은 유지됩니다.');
      return;
    }
    s.failures++;
    status(s, '연결 대기 중 · 기기에 암호화 저장 후 다시 시도합니다.');
    if (s.failures<=6) {
      const wait=Math.max(err.delay||0,Math.min(60000,2000*2**(s.failures-1)));
      s.retryAfter=Date.now()+wait;
      schedule(s,wait+Math.round(Math.random()*400));
    }
  }
  // A page, the outbox cursor and all acknowledgements are represented by
  // the same IDB rows. A crash between POST and IDB commit just replays IDs.
  async function absorb(s,rows,fromNetwork=false) {
    const additions=[];
    let cursor=s.cursor;
    if (!fromNetwork) rows.sort((a,b)=>a.seq-b.seq);
    for (const row of rows) {
      assert(id(row.id) && typeof row.box==='string' && row.box.length<=10924 && int(row.seq,0,Number.MAX_SAFE_INTEGER));
      const old=s.rows.get(row.id);
      if (old) {
        assert(old.box===row.box && (!old.seq || !row.seq || old.seq===row.seq));
        if (old.seq || !row.seq) {
          assert(!fromNetwork);
          continue;
        }
      }
      if (row.seq) assert(row.seq===++cursor);
      else assert(!fromNetwork);
      let event=old?.event;
      if (!event) {
        try { event=await s.crypto.open(row.id,row.box); }
        catch { assert(false); }
        validate(event);
      }
      additions.push({...row,event});
    }
    if (!alive(s) || !additions.length) return;
    if (fromNetwork) {
      try { await access(s.db,additions); } catch { assert(false); }
    }
    if(!alive(s)) return;
    const changed=additions.some(row=>!s.rows.has(row.id));
    for(const row of additions) s.rows.set(row.id,row);
    s.cursor=cursor;
    if (changed) {
      s.model=replay(s.rows.values());
      s.version++;
    }
  }
  async function exchange(s) {
    await s.writes;
    if (!alive(s)) return;
    await absorb(s,await access(s.db,null,s.cursor));
    while(alive(s)){
      await s.writes;
      if (!alive(s) || s.failed) return;
      const items=pending(s).sort(byStamp).slice(0,32).map(({id,box})=>({id,box}));
      const controller=new AbortController();
      const abort=()=>controller.abort();
      s.stop.signal.addEventListener('abort',abort,{once:true});
      const timer=setTimeout(abort,80000);
      let result;
      try {
        const r=await s.crypto.send(s.cursor,items,controller.signal);
        if (!alive(s)) return;
        if ([401,403,404,400,413,409,428].includes(r.status)) throw {terminal:true,auth:[401,403].includes(r.status)};
        if (!r.ok || !r.headers.get('content-type')?.startsWith('application/json')) {
          throw {delay:Math.min(300000,1000*Number(r.headers.get('Retry-After')||0))};
        }
        result=await r.json();
      } finally {
        clearTimeout(timer);
        s.stop.signal.removeEventListener('abort',abort);
      }
      assert(result.v===1 && Number.isSafeInteger(result.revision) && result.revision>=s.cursor &&
        Array.isArray(result.rows) && result.rows.length===Math.min(96,result.revision-s.cursor));
      await absorb(s,result.rows,true);
      if(!alive(s)) return;
      if(s.cursor===result.revision) {
        assert(items.every(row=>s.rows.get(row.id)?.seq));
        if(!pending(s).length) break;
      }
    }
  }
  async function flush(s) {
    if (!alive(s) || s.failed || !s.ready) return;
    if (s.busy) {s.again=true;return;}
    if (Date.now()<s.retryAfter) return schedule(s,s.retryAfter-Date.now()+30);
    s.busy=true;
    s.again=false;
    status(s,'동기화 중…');
    const cold=setTimeout(()=>status(s,'서버를 깨우는 중입니다. 계속 공부해도 됩니다.'),3500);
    try {
      if (navigator.locks) await navigator.locks.request(s.crypto.namespace,{signal:s.stop.signal},()=>exchange(s));
      else await exchange(s);
      if(!alive(s) || s.failed) return;
      s.trusted=true;
      s.failures=0;
      s.retryAfter=0;
      status(s,s.model.conflict?'두 기기에서 같은 답을 수정했습니다. 저장된 답을 확인하세요.':'동기화 완료');
      redraw(s);
      if(s.again || pending(s).length) schedule(s);
    } catch(err) {failure(s,err);}
    finally {clearTimeout(cold);s.busy=false;}
  }
  async function start() {
    if(session || !examAccess.check()) return;
    const s=session={crypto:examAccess.syncSession(),stop:new AbortController(),cursor:0,version:0,
      failures:0,retryAfter:0,rows:new Map(),model:empty(),writes:Promise.resolve(),msg:'저장된 기록 확인 중…'};
    try {
      const db=await openStore(s.crypto.namespace);
      if (!alive(s)){db.close();return;}
      s.db=db;
      await absorb(s,await access(db));
      if (!alive(s)) return;
      s.ready=true;
      const wake=()=>{if (document.visibilityState==='visible') schedule(s,100);};
      window.addEventListener('online',wake,{signal:s.stop.signal});
      document.addEventListener('visibilitychange',wake,{signal:s.stop.signal});
      redraw(s);
      void flush(s);
    } catch {failure(s,{terminal:true});}
  }
  function emit(payload) {
    if(!enabled() || session.failed) return;
    const s=session;
    const event={...payload,clock:s.model.clock+1,at:Date.now()}, key=crypto.randomUUID();
    try { validate(event); } catch (err) {failure(s,err);return;}
    // Start WebCrypto immediately so a sign-out cannot lose the last tap.
    const protect=s.crypto.seal(key,event).then(box=>({id:key,box,seq:0,event}),()=>null);
    const row={id:key,event,seq:0};
    s.rows.set(key,row);
    apply(s.model,row);
    s.version++;
    status(s,'전송 대기 중');
    s.writes=s.writes.then(async()=>{
      const sealed=await protect;
      assert(sealed);
      row.box=sealed.box;
      await access(s.db,[sealed]);
      if (alive(s)) schedule(s);
    }).catch(()=>failure(s,{terminal:true}));
    return key;
  }


  // Projections are views. Never persist a remote row under an existing
  // localStorage key, including on opt-out, data-version mismatch or reset.
  function reading(local) {
    if(!enabled()) return local;
    const {topics,last}=session.model, merged={...local.topics};
    for (const [k,v] of topics) { if(v) merged[k]=v;else delete merged[k]; }
    return {...local,last:last||local.last,topics:merged};
  }
  const practicePick=(key,local)=>enabled() && session.model.quiz.has(key) ? session.model.quiz.get(key) : local;
  function enter(c,draft) {
    if (!enabled() || session.failed) return;
    c.syncEdits={...draft?.edits};
    if (draft) {
      if(draft.synced) c.syncRun=draft.syncRun;
      return; // never upload an existing local draft
    }
    c.syncRun=crypto.randomUUID();
    const set=c.set;
    emit({kind:'begin',run:c.syncRun,ids:c.questions.map(q=>q.id),slot:set.slot||0,
      key:set.bank?set.key:'',paper:set.bank || set.slot ? '' : set.id,
      lesson:set.lesson?.id||'',number:set.number||0,subject:set.bank ? set.subject||0 : 0,
      retry:!!set.retry,first:!!set.first && session.trusted});
  }
  function step(c,action) {
    if (!enabled() || !c.syncRun) return;
    const i=c.cur, run=session.model.runs.get(c.syncRun);
    if(!run || run.completed) return;
    if(action==='move' && run.cur===i) return;
    const stage=action==='pick' ? (c.answers[i]!=null ? 'answer' : 'pending') : 'move';
    const edit=emit({kind:'step',run:c.syncRun,i,stage,flag:action==='flag'?Boolean(c.bookmarks[i]):null,
      prev:stage==='move'?null:c.syncEdits[i]||null,pick:stage==='move'?null:c.answers[i]??c.pending[i]});
    if (stage!=='move') c.syncEdits[i]=edit;
  }
  function finish(c) {
    if(!enabled() || !c.syncRun) return;
    emit({kind:'finish',run:c.syncRun,picks:c.questions.map((_,i)=>c.answers[i]??null)});
    schedule(session,0);
  }
  let library;
  function bind(modes) {
    library=new Map(Object.values(modes).map(book=>[book.key,new Map(book.questions.map(q=>[q.id,q]))]));
    if(session) session.version++;
  }
  function history() {
    const s=session;
    if (s.cache?.version===s.version) return s.cache;
    const records=new Map(), seen=new Map(), first=new Set();
    // Imports are cumulative snapshots. Exact repeated rows (even across
    // devices) have one identity. Never add two copies of a legacy count.
    for(const [key,field,row] of s.model.imports.values()){
      const byId=library?.get(key);
      if(!byId)continue;
      const stats=records.get(key)||{scores:[],results:{}};
      records.set(key,stats);
      if(field==='score'){
        const [at,first,subject,number,total,correct,blank,score]=row;
        stats.scores.push({at,first,subject,number,total,correct,blank,score});
      }else{
        const [qid,pick,count,answered,at]=row,q=byId.get(qid);
        if(!q)continue;
        seen.set(q.variant,{clock:0,run:''});
        if(field==='result'){
          const old=stats.results[qid];
          stats.results[qid]={...(!old||old.at<=at?{pick,at}:old),
            count:Math.max(count,old?.count||0),answered:!!(answered||old?.answered)};
        }
      }
    }
    for(const run of s.model.runs.values()) {
      const byId=library?.get(run.key);
      if(!byId || run.ids.some(k=>!byId.has(k))) continue;
      const qs=run.ids.map(k=>byId.get(k));
      const stats=records.get(run.key)||{scores:[],results:{}};
      records.set(run.key,stats);
      if(run.first && !qs.some(q=>seen.has(q.variant)) && new Set(qs.map(q=>q.variant)).size===qs.length) first.add(run.run);
      for(const [i,clock] of run.exposure) {
        const family=qs[i].variant;
        const prior=seen.get(family);
        if(!prior || clock<prior.clock) seen.set(family,{clock,run:run.run});
      }
      let correct=0;
      qs.forEach((q,i)=>{
        const at=run.gradedAt[i];
        if(!at) return;
        const pick=run.answers[i]??-1;
        if(pick===q.answer) correct++;
        const old=stats.results[q.id];
        const latest=!old || old.at<=at ? {pick,at} : old;
        stats.results[q.id]={...latest,count:(old?.count||0)+1,answered:pick>=0 || !!old?.answered};
      });
      if (run.completed && !run.retry && /_(?:mock|upper|lower|full)_v1$/.test(run.key)) {
        const total=qs.length;
        stats.scores.push({run:run.run,at:run.at,number:run.number,subject:run.subject,first:first.has(run.run),
          score:Math.round(correct*100/total),blank:total-Object.keys(run.answers).length,total,correct});
      }
    }
    return s.cache={version:s.version,seen,records,first};
  }
  function view(book) {
    const visible=enabled() && history().records.get(book.key);
    if(!visible) return book;
    const results={...book.results};
    for(const [key,r] of Object.entries(visible.results)) {
      const local=results[key];
      results[key]={...(!local || (local.at||0)<=r.at ? r : local),
        answered:!!(r.answered||local?.answered),count:Math.max(r.count,local?.count||0)};
    }
    const scoreID=r=>r.run||JSON.stringify([r.at??1,!!r.first,r.subject||0,r.number||0,r.total,r.correct,r.blank||0,r.score]);
    const scores=[...new Map([...book.scores,...visible.scores].map(r=>[scoreID(r),r])).values()].sort((a,b)=>b.at-a.at);
    return {results,scores};
  }
  function title(r) {
    const mode=Object.keys(modes).find(m=>r.key.endsWith('_'+m+'_v1'));
    const vol=r.number?r.number+'회차 ':'';
    return r.key ? '정보보안기사 · '+vol+(modes[mode]||r.ids.length+'문항') : '';
  }
  function snapshot(r,label) {
    return {synced:true,syncRun:r.run,edits:{...r.edited},review:r.completed,slot:r.slot,id:r.paper,bank:!!r.key,key:r.key,
      cur:r.cur,answers:{...r.answers},pending:{...r.pending},bookmarks:{...r.bookmarks},
      ids:[...r.ids],first:history().first.has(r.run),lessonId:r.lesson,subject:r.subject,retry:r.retry,title:label};
  }
  function redraw(s) {
    const pane=panel;
    if(!pane?.isConnected || !alive(s) || !s.ready) return;
    pane.querySelector('#sync-import').hidden=!s.trusted||!canRestore();
    const area=pane.querySelector('[data-sync-history]');
    const runs=[...s.model.runs.values()].sort((a,b)=>Number(a.completed)-Number(b.completed)||b.clock-a.clock);
    const selected=pane.chosen;
    area.replaceChildren();
    if (runs.length) {
      const list=document.createElement('select'), button=document.createElement('button');
      list.setAttribute('aria-label','동기화한 풀이 기록');
      list.id='sync-list';
      button.id='sync-open';
      button.type='button';
      button.className='btn';
      for(const r of runs) {
        const name=(title(r)||pane.labelFor(r)||'이전 판본').replace('정보보안기사 · ','기사 ').replace('회차 ','회 ');
        const label=(r.conflict?'답안 확인 · ':'')+(r.completed?'채점 완료':(r.cur+1)+'/'+r.ids.length+'번');
        const day=new Date(r.at);
        const opt=new Option(name+' · '+label+' · '+(day.getMonth()+1)+'/'+day.getDate(),r.run);
        opt.title=name+' · '+label+' · '+day.toLocaleString('ko-KR');
        list.add(opt);
        if(r.run===selected) list.value=selected;
      }
      const action=()=>{button.textContent=s.model.runs.get(list.value).completed?'채점 결과 보기':'이어서 풀기';};
      list.onchange=()=>{pane.chosen=list.value;action();};
      action();
      button.onclick=()=>{
        if(!enabled() || session!==s) return;
        const r=s.model.runs.get(list.value);
        if(r) pane.resume(snapshot(r,title(r)||pane.labelFor(r)));
      };
      area.append(list,button);
    }
    if(pane.version!==s.version) {
      pane.version=s.version;
      pane.refresh();
    }
  }
  function canRestore(){
    if(!examAccess.admin())return false;
    try{
      return !localStorage.getItem(examAccess.localName('si_restore_v1')) &&
        (examAccess.prior('si_sections_v1') || Object.keys(localStorage).some(name=>bookKey.test(name)||name.endsWith('_seen_v1')&&name.startsWith('si_exam_book_v1_')));
    }catch{return false;}
  }
  async function restoreLegacy(s,button,note) {
    if(!enabled()||!s.trusted||!examAccess.admin())return;
    if(!confirm('이전 기록을 합칠까요? 이 기기의 암호화된 이전 기록을 서버에서 한 번 변환하고 성적, 선택, 첫 노출과 읽기 진도를 동기화합니다. 원본은 그대로 유지합니다.'))return;
    button.disabled=true;
    try {
      const source=await engineer.legacyRows();
      const reading=JSON.parse(examAccess.prior('si_sections_v1'));
      const marks=reading?.topics||{};
      const topics=new Set(Object.keys(marks));
      if(reading?.last)topics.add(reading.last);
      for(const name of topics)if(topic.test(name))source.push(['','reading',[name,marks[name]||'',name===reading.last]]);
      const chunks=[];
      const identities=new Set(s.model.imports.keys());
      for(const row of source){
        const fingerprint=JSON.stringify(row);
        if(identities.has(fingerprint))continue;
        identities.add(fingerprint);
        const [key,field,data]=row;
        let chunk=chunks.at(-1);
        if(!chunk||chunk.field!==field||chunk.key!==key||chunk.rows.length===40){
          chunk={kind:'import',key,field,rows:[]};
          chunks.push(chunk);
        }
        chunk.rows.push(data);
      }
      // Validate everything before enqueueing anything. Each chunk can be
      // retried after power loss, even from an identical copy on another PC.
      if(!source.length)throw Error('incompatible');
      for(const chunk of chunks)validate({...chunk,at:1,clock:1});
      if(!alive(s)||!enabled())return;
      for(const chunk of chunks)emit(chunk);
      await s.writes;
      if(!alive(s)||!enabled())return;
      localStorage.setItem(examAccess.localName('si_restore_v1'),'queued');
      button.hidden=true;
      note.textContent=chunks.length?'이전 기록을 합쳤습니다. 위에서 전송 상태를 확인하세요.':'이미 합친 기록입니다.';
      redraw(s);
      schedule(s,0);
    }catch{
      note.textContent='이전 기록을 확인하지 못했습니다. 원본을 보존했습니다.';
    }finally{button.disabled=false;}
  }
  function mount(node,refresh,resume,labelFor) {
    if (!examAccess.check()) return;
    panel=node;
    Object.assign(node,{refresh,resume,labelFor});
    node.innerHTML='<div class="sync-line"><label><input id="sync-toggle" type="checkbox"> 기기 간 동기화</label>'+
      '<span data-sync-status role="status"></span><button class="btn" type="button" id="sync-refresh" hidden>새로고침</button></div>'+
      '<span class="exam-info" data-sync-note>켜고 나서 푼 내역과 읽기 진도를 이 브라우저와 서버에 암호화해 저장합니다. 로그아웃하면 연결이 끊깁니다.</span>'+
      '<div data-sync-history></div><button type="button" id="sync-import" class="btn" hidden>이 기기의 이전 기록 합치기</button>'+
      '<span data-import-note class="exam-info" role="status"></span>';
    if(examAccess.awaitingHistory()){
      const hint=document.createElement('p');
      hint.className='exam-info';
      hint.textContent='이 기기에 이전 시험 기록이 있습니다. 동기화를 켜고 이전 기록을 합쳐야 첫 풀이를 구분할 수 있습니다.';
      node.querySelector('[data-sync-history]').before(hint);
    }
    const restore=node.querySelector('#sync-import');
    restore.onclick=()=>restoreLegacy(session,restore,node.querySelector('[data-import-note]'));
    const input=node.querySelector('input'), again=node.querySelector('#sync-refresh');
    input.checked=!!session;
    const about=node.querySelector('[data-sync-note]');
    const show=()=>{
      again.hidden=!input.checked;
      about.hidden=input.checked;
      restore.hidden=!input.checked||!session?.trusted||!canRestore();
      if(!input.checked)node.querySelector('[data-import-note]').textContent='';
    };
    show();
    input.onchange=async()=>{
      show();
      try{localStorage.setItem(examAccess.localName('si_sync_consent_v2'),input.checked?'yes':'no');}catch{}
      if(input.checked) {
        node.querySelector('[data-sync-status]').textContent='기록 확인 중…';
        await start();
      } else {
        stop();
        node.querySelector('[data-sync-status]').textContent='연결 끊김 · 이전 저장 기록은 유지됩니다.';
        node.querySelector('[data-sync-history]').replaceChildren();
        node.version=null;
        node.chosen=null;
        refresh();
      }
    };
    again.onclick=()=>{if(enabled()) flush(session);};
    if(session) {
      status(session,session.msg);
      node.version=session.version;
      redraw(session);
      schedule(session,200);
    }
  }
  return {
    mount,start,enter,step,finish,bind,view,reading,practicePick,enabled,
    stop(){stop();library=null;panel=null;},
    read:(topic,mark=null)=>emit({kind:'read',topic,mark}),
    quiz:(ids,pick)=>emit({kind:'quiz',ids,pick}),
    seen:variant=>enabled() && history().seen.has(variant),
    ready:()=>!session || (enabled() && session.trusted && !session.failed),
  };
})();
