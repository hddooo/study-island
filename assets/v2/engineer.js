/* The server authorizes every packet for the signed-in member. Decrypted
   catalog entries and image object URLs are discarded on logout. */
const engineer = (() => {
  'use strict';
  const sync = studySync;
  const view = book => sync?.view(book) || book;
  const unseen = q => !ledger.results[q.variant] && !sync?.seen(q.variant);
  const label = '정보보안기사';
  const subjects = ['종합 연습', '시스템 보안', '네트워크 보안', '어플리케이션 보안', '정보보안 일반', '정보보안 관리 및 법규'];
  const volumes = ['본편', '2026년 부록 1회', '2026년 부록 2회', '2026년 부록 4회'];
  const hash = async buffer => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', buffer)),
    byte => byte.toString(16).padStart(2, '0')).join('');
  const decode = bytes => new TextDecoder('utf-8', { fatal:true }).decode(bytes);
  const hex = s => typeof s === 'string' && /^[\da-f]{64}$/.test(s);
  const validText = (s,max) => typeof s === 'string' && s.length <= max && s.trim() && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s);
  const range = (n,min,max) => Number.isInteger(n) && n >= min && n <= max;
  const fail = msg => { throw new Error(msg); };
  let data, active = 0, revision = 0, urls = [], pending = Promise.resolve();
  let catalog, catalogRun = 0, source = 'full', paperIndex = 0;
  const ranges = [
    ['upper','상','정보보호개요 ~ 시스템 보안'],
    ['lower','하','네트워크 보안 ~ 정보보호법규'],
    ['full','전체','5과목 × 20문항']
  ];
  const inRange = (q,code) => code === 'full' || (code === 'upper' ? q.section <= 18 : q.section >= 19);
  function release() {
    for (const url of urls) URL.revokeObjectURL(url);
    urls = [];
  }
  function clear() {
    revision++;
    catalogRun++;
    release();
    catalog = data = ledger = null;
    source = 'full';
    paperIndex = active = 0;
  }
  function crop(x) {
    if (!x || !hex(x.sha256) || !range(x.size,32,500000) || !range(x.width,1,4096) || !range(x.height,1,6000) ||
        x.width*x.height > 12000000) fail('image');
    return { size:x.size, width:x.width, height:x.height, sha256:x.sha256 };
  }
  async function read(parsed, volume, slots, refs) {
    const { source, pages, items } = parsed;
    if (!hex(source) || !range(pages,1,9999) || !Array.isArray(items) || items.length !== (volume ? 100 : 1200)) fail('invalid');
    const keys = new Set(), copies = new Set();
    const questions = items.map((item,i) => {
      const { subject, type, number, page, answer, reviewTarget, explanationPage, slot, topic, endPage=page, endExplanation=explanationPage } = item;
      if (!(range(subject,1,5) && number === i+1 && range(page,1,pages) && range(explanationPage,1,pages) && range(answer,0,3) &&
        range(endPage,page,Math.min(page+1,pages)) && range(endExplanation,explanationPage,Math.min(explanationPage+1,pages)) &&
        validText(type,60) && item.verified === true && item.optionCount === 4 && range(slot,1,1500))) fail('invalid');
      const id = 'book-' + subject + '-' + number;
      if (keys.has(id) || slots.has(slot)) fail('duplicate');
      keys.add(id);
      slots.add(slot);
      const scan = crop(item.scan), solution = crop(item.solution);
      if (copies.has(scan.sha256)) fail('duplicate');
      copies.add(scan.sha256);
      // A transcription only replaces both images as a complete, verified pair.
      const text = item.text;
      const typed = text && Array.isArray(text.choices) && text.choices.length === 4 &&
        [text.stem,...text.choices,text.exp].every(x => typeof x === 'string' &&
          x.trim().length > 0 && x.length <= 5000 && !x.includes('\uFFFD'));
      const target = topic || reviewTarget || '';
      return {
        id, number, subject, type, page, answer, bank:true, scan, solution, slot,
        explanationPage, endExplanation, hasText:!!typed,
        stem:typed ? text.stem : '원문 문제와 보기',
        choices:typed ? text.choices : [1,2,3,4], exp:typed ? text.exp : '',
        sourceLabel:`${volumes[volume]} · ${subjects[subject]} · 원문 ${number}번 · PDF ${page}${endPage > page ? '–'+endPage : ''}쪽`,
        reviewTarget:/^s\d\d-(?:\d{1,2}|notes)$/.test(target) ? target : '',
        section:Number(/^s(\d\d)(?:-|$)/.exec(target)?.[1]) || 0,
        topic, tier:item.tier, frequent:item.frequent === true, variant:item.variant,
        tip:item.tip, status:item.status, refs:(item.refs || []).map(k=>refs[k]).filter(Boolean),
      };
    });
    questions.sort((a,b) => a.subject - b.subject || a.number - b.number);
    // Match the previous personal-file identity exactly. New modes have separate
    // suffixes, so training mistakes never overwrite a full practice score.
    const identity = questions.map(q=>[q.id,q.answer,q.scan.sha256]);
    const digest = await hash(new TextEncoder().encode(JSON.stringify(identity)));
    return { volume, questions, key:'si_exam_book_v1_' + source + '_' + digest, results:{}, scores:[], saved:false, saveError:false };
  }
  // Keep the printed subject of every item. Deal related items across rounds,
  // then rotate through the rest in book order to avoid clustering chapters.
  function fullPapers(questions) {
    const columns = subjects.slice(1).map((_, i) => questions.filter(q => q.subject === i + 1));
    const count = Math.floor(Math.min(...columns.map(column => column.length)) / 20);
    const papers = Array.from({length:count}, () => []);
    for (const column of columns) {
      const families = new Map();
      for (const q of column.slice().sort((a,b) => Number(!!a.status) - Number(!!b.status))) {
        if (!families.has(q.variant)) families.set(q.variant, []);
        families.get(q.variant).push(q);
      }
      const groups = Array.from(families.values());
      const chosen = groups.map(group => group[0]);
      for (let i = 1; chosen.length < count * 20; i++) {
        for (const group of groups) if (group[i]) chosen.push(group[i]);
      }
      const keep = new Set(chosen.slice(0, count * 20));
      const order = groups.flatMap(group => group.filter(q => keep.has(q)));
      order.forEach((q, i) => papers[i % count].push(q));
    }
    return papers;
  }


  async function loadCatalog() {
    const generation = catalogRun;
    const [bytes] = await examAccess.packets([0]);
    const index = JSON.parse(decode(bytes));
    if (index.v !== 1 || index.books?.length !== 4 || !Array.isArray(index.refs)) fail('invalid');
    const slots = new Set();
    const books = await Promise.all(index.books.map((book,i)=>read(book,i,slots,index.refs)));
    if (slots.size !== 1500 || generation !== catalogRun || !examAccess.check()) fail('stopped');
    const home = books[0], byNumber = new Map(home.questions.map(q=>[q.number,q]));
    const modes = Object.fromEntries(books.map((book,i)=>[String(i),book]));
    for (const name of ['mock','basic',...ranges.map(([code])=>code)]) {
      modes[name] = { ...home, key:home.key + '_' + name + '_v1', results:{}, scores:[] };
    }
    const related = new Map(), plans = new Map(), plan = index.plan || {};
    for (const [topic,numbers] of Object.entries(plan.basic || {})) {
      const list = numbers.map(n=>byNumber.get(n));
      if (list.length > 5 || list.some(q=>!q || q.tier !== 'basic' ||
          !(q.topic === topic || q.topic?.split('-')[0] === topic))) fail('invalid');
      related.set(topic,list);
    }
    for (const [code,rounds] of Object.entries(plan.mock || {})) {
      const set = rounds.map(numbers=>numbers.map(n=>byNumber.get(n)));
      if (set.some(g=>g.length !== 20 || new Set(g).size !== 20 ||
        g.some(q=>!q || !['apply','advanced'].includes(q.tier) || (+code && q.subject !== +code)) ||
        (!+code && subjects.slice(1).some((_,i)=>g.filter(q=>q.subject === i+1).length !== 4)))) fail('invalid');
      plans.set(+code,set);
    }
    const used = new Set(Array.from(related.values()).flat());
    const training = new Set([...used].map(q=>q.variant));
    const pool = new Map(), unique = new Set();
    for (let s=1; s<=5; s++) {
      const list = plan.pool[s].map(n=>byNumber.get(n));
      for (const q of list) {
        if (!q || q.subject!==s || q.number<=600 || q.status || !q.variant || !q.topic ||
          training.has(q.variant) || unique.has(q.variant) || !['apply','advanced'].includes(q.tier)) fail('invalid');
        unique.add(q.variant);
      }
      pool.set(s,list);
    }
    for (const rounds of plans.values()) {
      if (rounds.some(g=>g.some(q=>!unique.has(q.variant)) || new Set(g.map(q=>q.variant)).size!==20)) fail('invalid');
    }
    const papers = fullPapers(home.questions);
    const full = papers.flat();
    if (new Set(full.map(q => q.id)).size !== full.length ||
        papers.some(g => g.length !== 100 || subjects.slice(1).some((_,i) =>
          g.filter(q => q.subject === i+1).length !== 20))) fail('invalid');
    if (home.questions.some(q=>!range(q.section,1,43))) fail('invalid');
    for (const [code] of ranges) modes[code].questions = full.filter(q=>inRange(q,code));
    modes.basic.questions = home.questions.filter(q=>used.has(q));
    modes.mock.questions = Array.from(pool.values()).flat();
    for (const book of Object.values(modes)) {
      book.saved = stored('si_exam_save_v1') === 'yes';
      await restore(book);
      if (stored('si_exam_save_v1') === 'no') book.saved = false;
    }
    if (generation !== catalogRun || !examAccess.check()) fail('stopped');
    const families = new Set(books.flatMap(b=>b.questions.map(q=>q.variant)));
    if (families.has(undefined)) fail('invalid');
    const seen = {key:home.key+'_seen_v1', results:{}, scores:[], saved:home.saved,
      questions:[...families].map(id=>({id})),saveError:false};
    await restore(seen);
    if (generation!==catalogRun || !examAccess.check()) fail('stopped');
    if (stored('si_exam_save_v1')==='no') seen.saved=false;
    for (const book of Object.values(modes)) {
      if (book.saveError) seen.saveError = true;
      for (const q of book.questions) {
        if (book.results[q.id]) seen.results[q.variant] ||= {count:1,pick:-1};
      }
    }
    ledger=seen;
    sync?.bind(modes);
    return { modes, related, plans, pool, papers };
  }
  // Passwordless migration from the owner's existing encrypted v1 storage.
  // Only a strictly bounded projection is returned. No launch, answer key,
  // file credential, title, scan, solution or mutable v1 reference crosses it.
  async function legacyRows() {
    if(!examAccess.admin())fail('owner');
    const {modes}=await open();
    const rows=[];
    const time=t=>range(t,1,8640000000000000)?t:1;
    for(const book of Object.values(modes)) {
      const saved=examAccess.prior(book.key);
      if(!saved)continue;
      const record=await examAccess.restore(book.key,saved);
      if(record?.version!==1 || !record.results)fail('incompatible');
      for(const q of book.questions){
        const result=record.results[q.id];
        if(!result)continue;
        if(!range(result.pick,-1,3)||!range(result.count,1,100000))fail('incompatible');
        rows.push([book.key,'result',[q.id,result.pick,result.count,result.answered===true||result.pick>=0,time(result.at)]]);
      }
      for(const r of keepScores(record.scores||[])){
        rows.push([book.key,'score',[time(r.at),!!r.first,r.subject||0,r.number||0,r.total,r.correct,r.blank||0,r.score]]);
      }
    }
    const home=modes['0'], key=home.key+'_seen_v1', saved=examAccess.prior(key);
    if(saved){
      const seen=await examAccess.restore(key,saved);
      if(seen?.version!==1 || !seen.results)fail('incompatible');
      const matched=new Set();
      for(const name of ['0','1','2','3'])for(const q of modes[name].questions){
        if(!Object.hasOwn(seen.results,q.variant)||matched.has(q.variant))continue;
        matched.add(q.variant);
        rows.push([modes[name].key,'seen',[q.id]]);
      }
      if(matched.size!==Object.keys(seen.results).length)fail('edition');
    }
    return rows;
  }
  function open() {
    const generation = catalogRun;
    if (!catalog) catalog = loadCatalog().catch(err => {
      if (generation === catalogRun) catalog = null;
      throw err;
    });
    return catalog;
  }
  async function mediaBatch(list,live,progress) {
    const groups = [], decoded = new Map();
    let size = 0;
    for (const q of list) {
      if (q.hasText) continue;
      const length = q.scan.size + q.solution.size + 32;
      if (!groups.length || size + length > 3500000 || groups.at(-1).length === 20) {
        groups.push([]);
        size = 0;
      }
      groups.at(-1).push(q);
      size += length;
    }
    const typed = list.length - groups.reduce((n,g)=>n+g.length,0);
    for (const group of groups) {
      if (!live()) fail('stopped');
      if (groups.length>1) progress(typed + decoded.size,list.length);
      const packets = await examAccess.packets(group.map(q=>q.slot));
      for (const [i,q] of group.entries()) {
        if (!live()) fail('stopped');
        const bytes = packets[i];
        if (bytes.byteLength !== q.scan.size + q.solution.size) fail('image');
        const scan = await image(bytes.slice(0,q.scan.size),q.scan,live);
        const solution = await image(bytes.slice(q.scan.size),q.solution,live);
        decoded.set(q.slot,{scan,solution});
      }
    }
    // Reassemble in paper order, including the slots skipped above.
    return list.map((q,i)=>({...q,qnum:i+1,...(q.hasText ?
      {scan:null,solution:null} : decoded.get(q.slot))}));
  }
  async function image(bytes, info, live) {
    const header = new DataView(bytes);
    if (await hash(bytes) !== info.sha256 || header.getUint32(0) !== 0x89504e47 ||
        header.getUint32(4) !== 0x0d0a1a0a || header.getUint32(12) !== 0x49484452 ||
        header.getUint32(16) !== info.width || header.getUint32(20) !== info.height) fail('image');

    if (!live()) fail('stopped');
    const url = URL.createObjectURL(new Blob([bytes], { type:'image/png' }));
    urls.push(url);
    // The authenticated header and digest were checked above. Let the page
    // decode just the images on screen, not an entire volume of large scans.
    return { url, width:info.width, height:info.height };
  }
  function media(info, number, solution, optional, lazy = false) {
    const alt = number + '번 ' + (solution ? '원문 해설' : '원문 지문과 네 개의 보기');
    const body = `<div class="bank-media">
      <button type="button" class="btn bank-zoom" aria-pressed="false" aria-label="${alt} 확대">원문 확대</button>
      <div class="bank-crop" tabindex="0" role="region" aria-label="${alt}">
        <img src="${info.url}" ${lazy ? 'loading="lazy"' : ''} decoding="async" alt="${alt}" width="${info.width}" height="${info.height}"></div></div>`;
    return optional ? `<details class="bank-original"><summary>원문 그림 보기</summary>${body}</details>` : body;
  }

  document.addEventListener('click', e => {
    const button = e.target.closest('.bank-zoom');
    if (!button) return;
    const zoomed = button.getAttribute('aria-pressed') === 'false';
    button.setAttribute('aria-pressed',String(zoomed));
    button.textContent = zoomed ? '화면 너비에 맞춤' : '원문 확대';
    const frame = button.nextElementSibling;
    frame.classList.toggle('magnified',zoomed);
    frame.scrollLeft = 0;
  });

  const stored = key => {
    try { return examAccess.saved(key); } catch { return undefined; }
  };
  async function restore(book) {
    await pending;
    const old = stored(book.key);
    if (old === undefined) { book.saveError = true; return; }
    if (!old) return;
    try {
      const obj = await examAccess.progress(JSON.parse(old), book.key, true);
      if (!obj || obj.version !== 1 || !obj.results) fail('invalid');
      for (const q of book.questions) {
        const item = obj.results[q.id];
        if (item && range(item.pick,-1,3) && range(item.count,1,100000)) book.results[q.id] = item;
      }
      book.scores = Array.isArray(obj.scores) ? keepScores(obj.scores) : [];
      book.saved = true;
    } catch { book.saveError = true; }
  }
  function save(book, updated, entry) {
    if (!book.saved || book.saveError) return;
    const seal = examAccess.writer();
    const destination=examAccess.localName(book.key);
    const latestRaw=()=>localStorage.getItem(destination);
    const changes = updated ? Object.fromEntries(updated.map(q=>[q.id,book.results[q.id]])) : {...book.results};
    // Merge only the submitted questions. Another tab can be grading a different set.
    async function merge() {
      for (let attempt=0; attempt<3; attempt++) {
        const raw = latestRaw();
        const latest = raw ? await seal(JSON.parse(raw),book.key,true) : {version:1,results:{}};
        if (latest?.version !== 1 || !latest.results) fail('invalid');
        Object.assign(latest.results,changes);
        if (entry) latest.scores = keepScores([entry,...(latest.scores || [])]);
        const sealed = await seal(latest,book.key);
        if (latestRaw() !== raw) continue;
        localStorage.setItem(destination, JSON.stringify(sealed));
        for (const [id,row] of Object.entries(latest.results)) if (!book.results[id]) book.results[id] = row;
        return;
      }
      fail('busy');
    }
    pending = pending.then(async () => {
      if (book.saveError) return;
      try {
        if (navigator.locks) await navigator.locks.request(destination,merge);
        else await merge();
      } catch {
        book.saveError = true;
        if (data === book) {
          const msg = document.querySelector('#bank-save-status');
          if (msg) msg.textContent = '저장할 수 없어 이 탭에서만 기록합니다. 이전 기록은 그대로 둡니다.';
        }
      }
    });
  }
  // Visiting a problem counts as exposure, even on exit before submitting.
  // The ledger holds opaque family IDs, never a scan, source number or answer.
  let ledger;
  function keepScores(rows) {
    const fresh = rows.filter(r=>r.first).slice(0,30);
    const repeated = rows.filter(r=>!r.first).slice(0,30);
    return fresh.concat(repeated).sort((a,b)=>b.at-a.at);
  }
  function noteExposure(session, all=false) {
    if (!session.set.bank || !ledger || !examAccess.check()) return;
    const ids = (all ? session.questions : [session.questions[session.cur]]).map(q=>q.variant);
    const changes = [];
    for (const id of ids) if (id && !ledger.results[id]) {
      ledger.results[id] = { count:1, pick:-1, at:Date.now() };
      changes.push({id});
    }
    if (changes.length) save(ledger,changes);
  }
  function unexposed(pool, subject) {
    if (!ledger || ledger.saveError || examAccess.awaitingHistory() || (sync && !sync.ready())) return {fresh:[], left:0, valid:false, counts:[]};
    const groups = subjects.slice(1).map((_,i)=>pool.get(i+1).filter(unseen));
    const counts = groups.map(rows=>rows.length);
    const take = subject ? 20 : 4;
    const lanes = subject ? [groups[subject-1]] : groups;
    const left = lanes.reduce((sum,rows)=>sum+rows.length,0);
    // Rebalance after partial exposure. Prefer different units, then different
    // subtopics and a spread of applications and multistep questions.
    const fresh = [];
    if (lanes.every(list=>list.length>=take)) {
      for (const lane of lanes) {
        const counts = new Map(), available = lane.slice();
        const used = k=>counts.get(k) || 0;
        const features = q=>[q.topic.slice(0,3),q.topic,q.tier];
        const cost = q=>{const [area,topic,tier]=features(q);
          return used(area)*6 + used(topic)*3 + (tier==='advanced' ? used(tier)*2 : used(tier));};
        for (let i=0; i<take; i++) {
          const pick = available.reduce((best,q)=>cost(q)<cost(best)?q:best);
          fresh.push(pick);
          available.splice(available.indexOf(pick),1);
          for (const k of features(pick)) counts.set(k,used(k)+1);
        }
      }
    }
    return {fresh,left,valid:true,counts};
  }
  async function refreshLedger() {
    await pending;
    const target = ledger;
    if (!target || !target.saved || target.saveError) return;
    const raw=stored(target.key);
    if (!raw) return;
    try {
      const saved=await examAccess.progress(JSON.parse(raw),target.key,true);
      if (saved?.version!==1 || !saved.results) fail('invalid');
      Object.assign(target.results,saved.results);
    } catch { if (ledger===target && examAccess.check()) target.saveError=true; }
  }
  function previousScores(book, subject, esc) {
    return [true,false].map(first=>{
      const rows = view(book).scores.filter(row=>Boolean(row.first)===first && (row.subject??0)===subject);
      if (!rows.length) return '';
      const last=rows[0];
      const name=first?'첫 풀이':'반복 연습';
      return `<details class="bank-types"><summary>${name} ${rows.length}회 · 최근 ${last.score}점</summary>
        ${first?`<p>80점 이상 ${rows.filter(x=>x.score>=80).length}회 · 90점 이상 ${rows.filter(x=>x.score>=90).length}회</p>`:''}
        ${rows.map(row=>`<p>${row.number ? Number(row.number)+'회차 · ' : ''}${esc(new Date(row.at).toLocaleDateString('ko-KR'))} · ${row.score}점 <span>오답 ${row.total-row.correct-row.blank} · 미답 ${row.blank}</span></p>`).join('')}</details>`;
    }).join('');
  }


  function tally(book,session,i) {
    const q = session.questions[i], old = book.results[q.id];
    book.results[q.id] = { pick:session.answers[i] ?? -1, count:(old?.count || 0) + 1,
      answered:session.answers[i] != null || old?.answered === true, at:Date.now() };
  }
  function instant(session) {
    tally(data,session,session.cur);
    save(data,[session.questions[session.cur]]);
  }
  function record(session) {
    const book = data;
    const changed = [];
    noteExposure(session,true);
    session.questions.forEach((q,i) => {
      if (session.set.basic && session.answers[i] != null) return;
      tally(book,session,i);
      changed.push(q);
    });
    let entry;
    if (session.set.exam && !session.set.retry) {
      const { score, blank, total, correct } = session.result;
      entry = { score, blank, total, correct, at:Date.now(),
        first:session.set.first===true, subject:session.set.subject, number:session.set.number || undefined };
      if (session.syncRun) entry.run=session.syncRun;
      book.scores = keepScores([entry,...book.scores]);
    }
    save(book,changed,entry);
  }
  function commentary(q,esc) {
    const links = q.refs?.filter(r=>typeof r.url === 'string' && /^https:\/\//.test(r.url));
    if (!q.tip && !q.status && !q.frequent && !links.length) return '';
    return `<div class="bank-teaching">
      ${q.frequent ? '<span class="book-badge">교재 빈출 표시</span>' : ''}
      ${q.status ? `<p class="bank-alert">${esc(q.status)}</p>` : ''}
      ${q.tip ? `<h4>풀이 포인트</h4><p>${esc(q.tip)}</p>` : ''}
      ${links?.length ? `<p class="bank-refs">${links.map(r=>`<a rel="noopener noreferrer" target="_blank" href="${esc(r.url)}">${esc(r.title)} ↗</a>`).join(' · ')}</p>` : ''}
    </div>`;
  }
  // Decrypted insights stay local to the authorized tab. Do not put answer
  // references or book identifiers in routes, local history or public JSON.
  async function insights(topic) {
    if (!examAccess.check()) return null;
    const vault = await open();
    if (!examAccess.check()) return null;
    const rows = vault.related.get(topic) || [];
    const seen = new Set(), wrong = new Set(), review = new Map();
    for (const book of Object.values(vault.modes)) {
      const {results}=view(book);
      for (const q of book.questions) {
        const result = results[q.id];
        if (!result || !q.topic) continue;
        const id = book.volume + '/' + q.id;
        if (review.get(id)?.at > (result.at || 0)) continue;
        review.set(id,{at:result.at || 0,topic:q.topic,bad:result.pick !== q.answer});
      }
    }
    const counts = new Map(), marked = new Map();
    for (const q of vault.modes[0].questions) {
      if (q.topic && q.frequent) marked.set(q.topic,(marked.get(q.topic) || 0)+1);
    }
    for (const [id,r] of review) {
      if (r.topic === topic || r.topic.split('-')[0] === topic) {
        seen.add(id);
        if (r.bad) wrong.add(id);
      }
      if (r.bad) counts.set(r.topic,(counts.get(r.topic) || 0)+1);
    }
    return { total:rows.length, attempted:seen.size, wrong:wrong.size, counts, marked };
  }

  // Only a full five-subject paper has a meaningful written-exam threshold.
  function writtenResult({set,questions,answers},esc) {
    if(!set.bank || set.step || set.retry || set.basic || questions.length!==100)return '';
    const counts=subjects.slice(1).map(()=>[0,0]);
    for(const [i,q] of questions.entries()){
      const row=counts[q.subject-1];
      if(!row)return '';
      row[0]++;
      if(answers[i]===q.answer)row[1]++;
    }
    if(!counts.every(([n])=>n===20))return '';
    const marks=counts.map(([,n])=>n*5);
    const average=marks.reduce((a,b)=>a+b,0)/5;
    const failed=marks.some(m=>m<40);
    const status=failed ? '과락' : average<60 ? '평균 미달' : '기준 충족';
    return `<section class="paper-verdict" aria-label="필기 연습 결과">
      <p><strong>${status}</strong> · 평균 ${average}점 <span>과목별 40점 이상 · 평균 60점 이상</span></p>
      <dl>${marks.map((n,i)=>`<div><dt>${esc(subjects[i+1])}</dt><dd>${n}점${n<40?' <b>과락</b>':''}</dd></div>`).join('')}</dl>
    </section>`;
  }
  function summary(session, esc) {
    const types = new Map();
    session.questions.forEach((q,i) => {
      const key = subjects[q.subject] + ' · ' + q.type;
      const type = types.get(key) || [0,0,0];
      type[session.answers[i] === q.answer ? 0 : session.answers[i] == null ? 2 : 1]++;
      types.set(key,type);
    });
    const attempt = session.set.exam && !session.set.retry ?
      `<p class="exam-info">${session.set.first ? '첫 풀이' : '반복 연습'}${session.set.number && !session.set.first ? ' · 이전에 본 문항이나 유사 유형 포함' : ''}</p>` : '';
    const caution = session.questions.filter(q=>q.status).length;
    return `${attempt}${writtenResult(session,esc)}${caution?`<p class="bank-alert">인쇄 답 기준으로 채점했습니다. 해설에 주의사항이 있는 문항 ${caution}개를 확인하세요.</p>`:''}
      <details class="bank-types"><summary>유형별 결과</summary>
      ${Array.from(types, ([k,v]) => `<p>${esc(k)} <span>정답 ${v[0]} · 오답 ${v[1]} · 미답 ${v[2]}</span></p>`).join('')}
      </details><p id="bank-save-status" role="status">${sync?.enabled() ? '동기화 상태는 모의고사 목록에서 확인할 수 있습니다.' : data.saved && !data.saveError ?
        '이 브라우저에 진도를 암호화해 저장합니다.' : '이 탭에서 잠그거나 새로고침할 때까지 기록이 유지됩니다.'}</p>`;
  }

  function sets(questions, subject) {
    const batches = [];
    if (subject) {
      const list = questions.filter(q => q.subject === subject);
      for (let i=0; i<list.length; i+=20) batches.push(list.slice(i,i+20));
    } else {
      const bySubject = subjects.slice(1).map((_,i)=>questions.filter(q=>q.subject === i+1));
      const available = Math.min(...bySubject.map(a=>a.length));
      for (let i=0; i+4<=available; i+=4) batches.push(bySubject.flatMap(a=>a.slice(i,i+4)));
    }
    return batches;
  }

  const errors = {
    duplicate:'문항 식별자가 겹칩니다.', image:'그림을 검증하지 못했습니다. 다시 시도해 주세요.',
    invalid:'문항 구성이나 판본을 확인할 수 없습니다.',
    '429':'요청이 많습니다. 잠시 후 다시 시도해 주세요.',
    '401':'로그인 상태를 확인해 주세요.',
  };
  async function render(root, start, esc, draft, lesson, practice = false) {
    const current = ++revision;
    release();
    root.innerHTML = `<section class="bank-controls">
      <p class="exam-info" id="bank-status" role="status">개인 문항을 불러오고 있습니다.</p>
      <div id="bank-options"></div></section>`;
    const status = root.querySelector('#bank-status'), options = root.querySelector('#bank-options');
    const live = () => revision === current && status.isConnected && examAccess.check();
    const message = e => errors[e.message] || '문항을 불러오지 못했습니다. 연결 상태를 확인해 주세요.';
    let vault;
    try {
      vault = await open();
    } catch (e) {
      if (!live()) return;
      status.textContent = message(e);
      options.innerHTML = '<button type="button" class="btn" id="bank-reload">다시 불러오기</button>';
      options.firstChild.onclick = () => render(root,start,esc,draft,lesson,practice);
      return;
    }
    if (!live()) return;
    await refreshLedger();
    if (!live()) return;
    const { modes, plans, related, pool, papers } = vault;
    const modesList = [
      ['full',`본편 1,200제 · 교재 모의 ${papers.length}회`],
      ['mock','실전 모의고사 · 응용·심화'],
      ['0','본편 전체 · 원문 번호순'],
      ...volumes.slice(1).map((v,i)=>[String(i+1),v]),
      ['basic','소주제 기초 · 오답·미답'],
    ].filter(([code])=>(code !== 'full' || papers.length) && (code !== 'mock' || plans.size));
    if (lesson) source = 'basic';
    else if (draft) source = Object.keys(modes).find(k=>modes[k].key === draft.key) || '0';
    else if (practice) { source = practice; active = 0; }
    const complete = papers.length > 0 && ranges.some(([k])=>k === source);
    if (!complete && !modesList.some(([name])=>name === source)) source = '0';
    let book = data = modes[source];
    const basic = source === 'basic', exam = source === 'mock', appendix = book.volume > 0;
    if (complete) {
      active = 0;
      if (draft) paperIndex = Math.max(0, papers.findIndex(g=>g.some(q=>q.id===draft.ids[0])));
    }
    // Appendix-only "whole" option keeps the paper's original numbering.
    const whole = 6;
    const groups = subject => exam ? plans.get(subject) || [] : basic ? [] :
      appendix && subject === whole ? [book.questions.slice().sort((a,b)=>a.number-b.number)] : sets(book.questions,subject);
    if (source === 'mock' && !groups(active).length) active = [...plans.keys()].find(k=>groups(k).length) || 0;
    if (source === 'basic' || (active===6 && !appendix)) active = 0;
    const canSave = complete ? ranges.every(([code])=>!modes[code].saveError) : !book.saveError;
    let loading = false;
    const busy = disabled => {
      loading = disabled;
      for (const control of options.querySelectorAll('button,select,input')) {
        control.disabled = disabled || (control.id === 'bank-save' && !canSave);
      }
    };
    const heading = complete ? '' : exam ? '과목별 20문항 · 종합은 각 과목 4문항' : basic ? '기초 확인에서 틀렸거나 답하지 않은 문제를 다시 풉니다.' :
      appendix ? '회차 원문 100문항 · 과목별로는 20문항' : '본편 1,200문항 · 과목별 원문 번호순';
    status.textContent = heading;
    options.innerHTML = `<label class="bank-source"><span>문제 선택</span><select id="bank-volume">${modesList.map(([k,v])=>`<option value="${k}" ${(complete ? 'full' : source) === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>
      <label${complete ? ' hidden' : ''}>과목<select id="bank-subject">${subjects.map((s,i)=>`<option value="${i}" ${active === i ? 'selected' : ''}>${!i && basic ? '전체 과목' : s}${i || basic ? '' : ' · 과목별 4문항'}</option>`).join('')}${appendix?`<option value="${whole}" ${active===whole?'selected':''}>회차 전체 · 100문항</option>`:''}</select></label>
      <div id="bank-batches"></div>
      <label class="exam-remember"><input id="bank-save" type="checkbox" ${book.saved ? 'checked' : ''}
      ${canSave ? '' : 'disabled'}> ${sync?.enabled()?'동기화와 별도로 이 브라우저에도 진도·오답 저장':'이 브라우저에 진도·오답 암호화 저장'}</label>
      <p role="status" class="exam-info" id="bank-save-status">${canSave ? '' : '기존 기록을 읽지 못했습니다. 덮어쓰지 않고 이 탭에서만 풉니다.'}</p>`;
    options.classList.toggle('paper-options',complete);
    const volume = options.querySelector('#bank-volume');
    volume.onchange = () => {
      source = volume.value;
      active = +source > 0 ? whole : 0;
      render(root,start,esc,null).then(()=>root.querySelector('#bank-volume')?.focus({preventScroll:true}));
    };
    if (draft?.synced && draft.key!==book.key) {
      status.textContent='교재 판본이 달라서 이 기록을 불러오지 않았습니다.';
      return;
    }
    if (draft && draft.key === book.key) {
      const queue = draft.ids.map(id=>book.questions.find(q=>q.id===id));
      if (draft.synced && !queue.every(Boolean)) {
        status.textContent='교재 문항이 달라서 이 기록을 불러오지 않았습니다.';
        return;
      }
      if (queue.every(Boolean)) {
        if (draft.synced) {
          active=draft.subject;
          return begin(queue,draft.title,draft,draft.lesson,draft.retry);
        }
        const resume = document.createElement('button');
        resume.type = 'button';
        resume.className = 'btn btn-primary';
        resume.id = 'bank-resume';
        resume.textContent = '이어서 풀기 · ' + draft.title + ' ' + (draft.cur+1) + '번';
        resume.onclick = () => begin(queue,draft.title,draft,draft.lesson,draft.retry);
        options.prepend(resume);
      }
    }
    const remember = options.querySelector('#bank-save'), sub = options.querySelector('#bank-subject');
    const batches = options.querySelector('#bank-batches');
    remember.onchange = () => {
      const allow = remember.checked;
      try { localStorage.setItem(examAccess.localName('si_exam_save_v1'),allow ? 'yes' : 'no'); } catch { /* checked on save */ }
      for (const v of Object.values(modes)) if (!v.saveError) v.saved = allow;
      if (!ledger.saveError) { ledger.saved=allow; save(ledger); }
      if (exam || complete) draw();
      options.querySelector('#bank-save-status').textContent = sync?.enabled() ?
        (allow ? '이 브라우저에 별도 저장을 켰습니다.' : '별도 저장을 껐습니다. 동기화는 계속됩니다.') : allow ? '이 기기에서만 확인할 수 있습니다.' : '이후 진도만 저장하지 않습니다. 이전 기록은 유지됩니다.';
      save(book);
    };

    async function begin(list, title, resume, unit, retry=false, first=false) {
      if (!live() || loading || !list.length ||
          (list.length > 20 && !(appendix && list.length === 100 && !retry) && !(complete && list.length <= 100))) return;
      busy(true);
      status.textContent = '문제와 해설을 확인하고 있습니다.';
      try {
        release();
        if (complete || first) {
          await refreshLedger();
          if (!live()) return;
        }
        if (complete && !resume && !retry) {
          first = !!ledger && !ledger.saveError && !examAccess.awaitingHistory() && (!sync || sync.ready()) && list.every(unseen)
            && new Set(list.map(q=>q.variant)).size === list.length;
        } else if (exam && first) {
          list = unexposed(pool,active).fresh;
          if (list.length!==20) {
            busy(false);
            draw();
            status.textContent = '다른 기록을 반영했습니다. 남은 새 문항을 확인해 주세요.';
            return;
          }
        }
        const questions = await mediaBatch(list,live,(done,total)=>{
          status.textContent = `문제와 해설을 확인하고 있습니다. ${done}/${total}${total>20 && appendix?' · 과목별 20문항씩도 풀 수 있습니다.':''}`;
        });
        if (!live()) return;
        const number = complete && !retry ? paperIndex + 1 : 0;
        const step = complete && source !== 'full';
        start({ title, bank:true, basic:basic || step, step, exam:exam || complete, number, retry, first:resume?.first ?? first, subject:resume?.subject ?? active,
          lesson:unit, questions, key:book.key },resume);
      } catch(e) {
        if (live()) { release(); busy(false); status.textContent = message(e); }
      }
    }
    // The same printed ID has independent grades per range, but exposure to
    // that ID (and its close variants) is shared across every practice mode.
    function drawRanges() {
      const pane = batches.querySelector('#paper-detail');
      const n = paperIndex + 1;
      const blocks = ranges.map(([code,name,desc]) => {
        const items = papers[paperIndex].filter(q=>inRange(q,code));
        const mode = view(modes[code]);
        const done = items.filter(q=>mode.results[q.id]?.answered).length;
        const scores = mode.scores.filter(row=>row.number===n);
        const wrong = items.filter(q=>mode.results[q.id] && mode.results[q.id].pick !== q.answer);
        return { code,name,desc,items,done,scores,wrong };
      });
      pane.innerHTML = `<h2 aria-live="polite">${n}회차 <span>풀이 범위</span></h2>
        <div class="book-ranges">${blocks.map(({code,name,desc,items,done,scores})=>
          `<button type="button" data-range="${code}" ${code==='full'?'id="bank-start"':''} ${!items.length?'disabled':''}>
            <span class="range-line"><strong>${name}</strong><span>${items.length}문항</span></span>
            <span class="range-desc">${desc}</span>
            <span class="range-action">${code==='full'?'한 번에 채점':'한 문제씩 채점'} <span aria-hidden="true">→</span></span>
            ${scores.length || done ? `<span class="range-tried">${scores.length?'최근 '+scores[0].score+'점 · ':''}${done}/${items.length} 응답</span>` : ''}
          </button>`).join('')}</div>
        <p class="paper-foot">본편에서 구성한 모의고사입니다. 원문 번호는 겹치지 않으며 비슷한 유형이 포함됩니다.</p>
        ${blocks.map(({code,name,wrong,scores})=> !wrong.length && !scores.length ? '' : `<div class="range-record">
          <strong>${name}</strong>
          ${[true,false].map(first=>{
            const rows = scores.filter(x=>Boolean(x.first)===first);
            return rows.length ? `<span>${first?'첫 풀이':'반복 '+rows.length+'회'} · ${rows[0].score}점</span>` : '';
          }).join('')}
          ${wrong.length?`<button type="button" class="btn" data-correct="${code}">오답·미답 ${wrong.length}개 다시 풀기</button>`:''}
        </div>`).join('')}`;
      pane.onclick = e => {
        const btn = e.target.closest('button');
        if (!btn || loading) return;
        const retry = !!btn.dataset.correct;
        const block = blocks.find(item=>item.code===(btn.dataset.range || btn.dataset.correct));
        if (!block) return;
        source = block.code;
        book = data = modes[source];
        const items = retry ? block.wrong : block.items;
        begin(items, `교재 모의 ${n}회차 · ${block.name}${retry?' 오답·미답':''}`, null, null, retry);
      };
    }
    function draw() {
      if (complete) {
        batches.innerHTML = `<div class="round-picker" role="group" aria-label="교재 모의 회차">
          ${papers.map((_,i)=>`<button type="button" data-paper="${i}" aria-pressed="${paperIndex===i}">${i+1}회차</button>`).join('')}
        </div><div id="paper-detail"></div>`;
        const picker = batches.querySelector('.round-picker');
        picker.onclick = e => {
          const btn = e.target.closest('[data-paper]');
          if (!btn || loading) return;
          paperIndex = +btn.dataset.paper;
          for (const b of picker.children) b.setAttribute('aria-pressed',String(b === btn));
          drawRanges();
        };
        drawRanges();
        return;
      }
      const rounds = groups(active);
      const next = exam ? unexposed(pool,active) : null;
      const normal = !!next?.fresh.length;
      const full = appendix && active === whole;
      const subset = book.questions.filter(q=>!active || full || q.subject === active);
      const {results}=view(book);
      const wrong = subset.filter(q=>results[q.id] && results[q.id].pick !== q.answer);
      const tried = subset.filter(q=>results[q.id]?.answered).length;
      const blank = wrong.filter(q=>results[q.id].pick < 0).length;
      const types = [...new Set(wrong.map(q=>q.type))];
      batches.innerHTML = `<p class="bank-count">${exam ? '실전 출제분' : full ? '회차 전체' : active ? '선택 과목' : '전체 과목'} · ${tried}/${subset.length}문항 응답 <span>오답 ${wrong.length-blank} · 미답 ${blank}</span></p>
        ${exam ? `<div class="bank-availability">
          <p>${!next.valid?'기존 노출 기록을 확인할 수 없어 반복 연습만 가능합니다.':
            normal? `새 문항 ${next.left}개 남음 · 첫 풀이 20문항 가능`:
            `새 문항 ${next.left}개 남음 · ${active?'20문항 미만':'과목별 4문항 부족'}으로 반복 연습만 가능합니다.`}</p>
          ${!active && next.valid ? `<small>${next.counts.map((n,i)=>['시스템','네트워크','응용','일반','관리·법규'][i]+' '+n).join(' · ')}</small>` : ''}
          <details><summary>첫 풀이 기준</summary>
            <p>${sync?.enabled() ? '기기 기록과 동기화한 기록에서 본 문제와 비슷한 문항도 제외합니다. 종이책과 미전송 내역은 반영되지 않습니다.' :
              `본편 후반부의 응용·심화 문제 중 ${book.saved?'이 브라우저':'이 탭'}에서 본 문제와 유사 후보를 뺍니다. 다른 기기나 종이책에서 본 내역은 알 수 없습니다.`}</p>
            <p>첫 풀이와 반복 연습 점수는 따로 기록합니다. 16개는 80점, 18개는 90점입니다.</p>
          </details>
        </div>` : ''}
        ${rounds.length ? `<div class="bank-row">
          <label>회차<select id="bank-round">${normal?'<option value="-1">첫 풀이 · 새 20문항</option>':''}${rounds.map((group,i) => {
            const n = group.filter(q=>results[q.id]?.answered).length;
            const name = appendix && active ? '원문 ' + group[0].number + '–' + group.at(-1).number + '번' : (i+1)+'회';
            return `<option value="${i}">${exam?'반복 ':''}${name} · ${group.length}문항${n ? ' (' + n + '개 응답)' : ''}</option>`;
          }).join('')}</select></label>
          <button type="button" class="btn btn-primary" id="bank-start">문제 풀기</button></div>` :
        `<p class="exam-info">${basic ? '소주제 본문에서 기초 확인을 시작할 수 있습니다.' :
          '이 과목의 실전 20문항을 구성하기에 아직 부족합니다. 본편 전체에서 나머지 문항을 볼 수 있습니다.'}</p>`}
        ${exam && !book.saved && !sync?.enabled() ? '<p class="exam-info">이 탭만 기준으로 합니다. 저장하지 않으면 로그아웃·새로고침 뒤 이전 문항이 다시 나올 수 있습니다.</p>' : ''}
        ${exam ? previousScores(book,active,esc) : ''}
        ${wrong.length ? `<div class="bank-row">
          <label>오답·미답 유형<select id="bank-type"><option value="-1">전체 유형</option>
          ${types.map((t,i)=>`<option value="${i}">${esc(t)}</option>`).join('')}</select></label>
          <label id="retry-round-label">묶음<select id="retry-round"></select></label>
          <button type="button" class="btn" id="bank-retry">다시 풀기</button></div>` : ''}`;
      const round = batches.querySelector('#bank-round');
      if (round) {
        round.value = normal ? '-1' : String(Math.max(0,rounds.findIndex(g=>g.some(q=>!results[q.id]))));
        const startButton = batches.querySelector('#bank-start');
        const relabel = () => { if (exam) startButton.textContent = round.value==='-1' ? '첫 풀이 시작' : '반복 연습 시작'; };
        round.onchange = relabel;
        relabel();
        startButton.onclick = () => {
          const fresh = exam && round.value === '-1';
          const prefix = fresh ? '첫 풀이 · ' : exam ? '반복 · ' : volumes[book.volume] + ' · ';
          begin(fresh ? next.fresh : rounds[+round.value], prefix + (full ? '회차 전체' : subjects[active]) +
            (fresh || (appendix && active) ? '' : ' ' + (+round.value+1) + '회'), null, null, false, fresh);
        };
      }
      const retry = batches.querySelector('#bank-retry');
      if (retry) {
        const category = batches.querySelector('#bank-type'), which = batches.querySelector('#retry-round');
        let filtered;
        const retrySet = () => {
          const count = basic ? 5 : 20;
          const index = Number(which.value) * count;
          return filtered.slice(index,index+count);
        };
        const update = () => { retry.textContent = retrySet().length + '문항 다시 풀기'; };
        category.onchange = () => {
          const type = types[+category.value], count = basic ? 5 : 20;
          filtered = wrong.filter(q=>!type || q.type === type);
          which.replaceChildren();
          for (let i=0; i<filtered.length; i+=count) {
            which.add(new Option((i+1) + '–' + Math.min(i+count,filtered.length), String(i/count)));
          }
          which.parentNode.hidden = filtered.length <= count;
          which.onchange = update;
          update();
        };
        category.onchange();
        retry.onclick = () => begin(retrySet(),'오답·미답 다시 풀기',null,null,true);
      }
    }
    sub.onchange = () => { active = +sub.value; draw(); };
    draw();
    if (lesson) {
      const list = related.get(lesson.id);
      if (!list?.length) { status.textContent = '이 범위와 직접 맞는 기초 문항이 없습니다.'; return; }
      const launch = document.createElement('button');
      launch.className = 'btn btn-primary';
      launch.textContent = '기초 확인 · ' + lesson.title + ' ' + list.length + '문항';
      launch.onclick = () => begin(list,'기초 확인 · ' + lesson.title,null,lesson);
      options.prepend(launch);
      launch.click();
    }
  }
  return { label, legacyRows, render, record, instant, summary, clear, media, commentary, insights, noteExposure };
})();
