/* A private book never goes through a network API. The index is verified first,
   and only the current set's page crops are loaded into memory. */
const engineer = (() => {
  'use strict';
  const label = '정보보안기사';
  const subjects = ['종합 연습', '시스템 보안', '네트워크 보안', '어플리케이션 보안', '정보보안 일반', '정보보안 관리 및 법규'];
  const hash = async buffer => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', buffer)),
    byte => byte.toString(16).padStart(2, '0')).join('');
  const decode = bytes => new TextDecoder('utf-8', { fatal:true }).decode(bytes);
  const hex = s => typeof s === 'string' && /^[\da-f]{64}$/.test(s);
  const validText = (s,max) => typeof s === 'string' && s.length <= max && s.trim() && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s);
  const range = (n,min,max) => Number.isInteger(n) && n >= min && n <= max;
  const fail = msg => { throw new Error(msg); };
  const signature = 'SIBANK1\n';
  const clean = s => s.normalize('NFC').trim().replace(/\s+/g,' ');
  const session = new Map();
  let data, active = 0, revision = 0, urls = [], pending = Promise.resolve();

  function release() {
    for (const url of urls) URL.revokeObjectURL(url);
    urls = [];
  }
  function clear() {
    revision++;
    release();
    session.clear();
    data = null;
    active = 0;
  }
  async function read(file, live, update) {
    if (!file || file.size < 77 || file.size > 1024 ** 3) fail('size');
    const preamble = await file.slice(0,76).arrayBuffer();
    if (decode(preamble.slice(0,8)) !== signature) fail('file');
    const length = new DataView(preamble).getUint32(8,true);
    if (!range(length,1,12 * 1024 * 1024) || length + 76 > file.size) fail('size');
    const bytes = await file.slice(76,76 + length).arrayBuffer();
    if (await hash(bytes) !== decode(preamble.slice(12))) fail('digest');
    const parsed = JSON.parse(decode(bytes));
    const { source, pages, items } = parsed;
    if (!hex(source) || !range(pages,1,9999) || !Array.isArray(items) || !range(items.length,1,5000)) fail('invalid');
    let offset = 76 + length;
    function crop(x) {
      if (!x) return null;
      if (!hex(x.sha256) || !range(x.size,32,5000000) || !range(x.width,1,4096) || !range(x.height,1,6000) ||
        x.width*x.height > 12000000 || offset+x.size > file.size) fail('image');
      const image = { offset, size:x.size, width:x.width, height:x.height, sha256:x.sha256 };
      offset += x.size;
      return image;
    }
    const keys = new Set(), copies = new Set();
    const questions = items.map(item => {
      const { subject, type, number, page, answer, reviewTarget, explanationPage } = item;
      if (!(range(subject,1,5) && range(number,1,9999) && range(page,1,pages) && range(explanationPage,1,pages) && range(answer,0,3) &&
        validText(type,60) && item.verified === true)) fail('invalid');
      const id = 'book-' + subject + '-' + number;
      if (keys.has(id)) fail('duplicate');
      keys.add(id);
      const scan = crop(item.scan), solution = crop(item.solution);
      const hasText = !scan || item.textVerified === true;
      const hasExp = !solution || item.expVerified === true;
      if (hasText && !(validText(item.stem,15000) && Array.isArray(item.choices) && item.choices.length === 4 &&
        item.choices.every(s => validText(s,5000)) && new Set(item.choices.map(clean)).size === 4)) fail('choices');
      if (scan && item.optionCount !== 4) fail('choices');
      if (hasExp && !validText(item.exp,20000)) fail('solution');
      const identifiers = [];
      if (scan) identifiers.push(scan.sha256);
      if (hasText) identifiers.push(JSON.stringify([clean(item.stem),...item.choices.map(clean).sort()]));
      for (const check of identifiers) {
        if (copies.has(check)) fail('duplicate');
        copies.add(check);
      }
      return {
        id, number, subject, type, page, answer, bank:true, scan, solution,
        hasText, explanationPage, stem:hasText ? item.stem : '원문 문제와 보기',
        choices:hasText ? item.choices : [1,2,3,4], exp:hasExp ? item.exp : '',
        sourceLabel:`${subjects[subject]} · 원문 ${number}번 · PDF ${page}쪽`,
        reviewTarget:typeof reviewTarget === 'string' && /^s\d\d-(?:\d{1,2}|notes)$/.test(reviewTarget) ? reviewTarget : '',
      };
    });
    if (offset !== file.size) fail('digest');
    questions.sort((a,b) => a.subject - b.subject || a.number - b.number);
    const media = questions.flatMap(q=>[q.scan,q.solution]).filter(Boolean);
    for (let i=0; i<media.length; i++) {
      if (!live()) fail('stopped');
      if (i % 20 === 0) update('그림 확인 중 · ' + (i+1) + '/' + media.length);
      await validatedImage(file,media[i]);
    }
    // A corrected answer or changed question must not inherit another item's score.
    const identity = questions.map(q=>[q.id,q.answer,q.scan?.sha256 || [q.stem,...q.choices]]);
    const digest = await hash(new TextEncoder().encode(JSON.stringify(identity)));
    return { file, questions, key:'si_exam_book_v1_' + source + '_' + digest, results:{}, saved:false, saveError:false };
  }

  async function validatedImage(file, info) {
    const bytes = await file.slice(info.offset, info.offset + info.size).arrayBuffer();
    const header = new DataView(bytes);
    // A fixed PNG type and dimensions are checked before the browser decodes any image.
    if (await hash(bytes) !== info.sha256 || header.getUint32(0) !== 0x89504e47 ||
        header.getUint32(4) !== 0x0d0a1a0a || header.getUint32(12) !== 0x49484452 ||
        header.getUint32(16) !== info.width || header.getUint32(20) !== info.height) fail('image');
    return bytes;
  }
  async function image(file, info, live) {
    if (!info) return null;
    const bytes = await validatedImage(file,info);
    if (!live()) fail('stopped');
    const url = URL.createObjectURL(new Blob([bytes], { type:'image/png' }));
    urls.push(url);
    const img = new Image();
    img.src = url;
    await img.decode();
    if (!live() || img.naturalWidth !== info.width || img.naturalHeight !== info.height) fail('image');
    return { url, width:info.width, height:info.height };
  }
  function media(info, number, solution, optional) {
    const alt = number + '번 ' + (solution ? '원문 해설' : '원문 지문과 네 개의 보기');
    const body = `<div class="bank-media">
      <button type="button" class="btn bank-zoom" aria-pressed="false" aria-label="${alt} 확대">원문 확대</button>
      <div class="bank-crop" tabindex="0" role="region" aria-label="${alt}">
        <img src="${info.url}" alt="${alt}" width="${info.width}" height="${info.height}"></div></div>`;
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
    try { return localStorage.getItem(key); } catch { return undefined; }
  };
  async function restore(book) {
    await pending;
    const existing = session.get(book.key);
    if (existing) {
      Object.assign(book, existing);
      return;
    }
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
      book.saved = true;
    } catch { book.saveError = true; }
  }
  function save(book, updated) {
    session.set(book.key, {results:book.results, saved:book.saved, saveError:book.saveError});
    if (!book.saved || book.saveError) return;
    const seal = examAccess.writer();
    const changes = updated ? Object.fromEntries(updated.map(q=>[q.id,book.results[q.id]])) : {...book.results};
    // Merge only the submitted questions. Another tab can be grading a different set.
    async function merge() {
      for (let attempt=0; attempt<3; attempt++) {
        const raw = stored(book.key);
        const latest = raw ? await seal(JSON.parse(raw),book.key,true) : {version:1,results:{}};
        if (latest?.version !== 1 || !latest.results) fail('invalid');
        Object.assign(latest.results,changes);
        const sealed = await seal(latest,book.key);
        if (stored(book.key) !== raw) continue;
        localStorage.setItem(book.key, JSON.stringify(sealed));
        for (const [id,row] of Object.entries(latest.results)) if (!book.results[id]) book.results[id] = row;
        return;
      }
      fail('busy');
    }
    pending = pending.then(async () => {
      if (book.saveError) return;
      try {
        if (navigator.locks) await navigator.locks.request(book.key,merge);
        else await merge();
      } catch {
        book.saveError = true;
        if (session.has(book.key)) session.get(book.key).saveError = true;
        if (data === book) {
          const msg = document.querySelector('#bank-save-status');
          if (msg) msg.textContent = '저장할 수 없어 이 탭에서만 기록합니다. 이전 기록은 그대로 둡니다.';
        }
      }
    });
  }
  function record(session) {
    const book = data;
    session.questions.forEach((q,i) => {
      const old = book.results[q.id];
      book.results[q.id] = { pick: session.answers[i] ?? -1, count:(old?.count || 0) + 1,
        answered:session.answers[i] != null || old?.answered === true };
    });
    save(book,session.questions);
  }
  function summary(session, esc) {
    const types = new Map();
    session.questions.forEach((q,i) => {
      const key = subjects[q.subject] + ' · ' + q.type;
      const type = types.get(key) || [0,0,0];
      type[session.answers[i] === q.answer ? 0 : session.answers[i] == null ? 2 : 1]++;
      types.set(key,type);
    });
    return `<details class="bank-types"><summary>유형별 결과</summary>
      ${Array.from(types, ([k,v]) => `<p>${esc(k)} <span>정답 ${v[0]} · 오답 ${v[1]} · 미답 ${v[2]}</span></p>`).join('')}
      </details><p id="bank-save-status" role="status">${data.saved && !data.saveError ?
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
    size:'파일 크기 또는 목차를 확인하세요.', file:'PDF가 아닌 개인 문제은행(.sibank)을 선택하세요.',
    digest:'파일이 손상됐거나 일부가 빠졌습니다.', duplicate:'문항 번호나 지문과 보기가 중복됩니다.',
    choices:'서로 다른 네 보기가 모두 있어야 합니다.', solution:'해설이 없는 문제가 있습니다.',
    image:'문제 또는 해설 그림을 읽을 수 없습니다. 파일을 다시 확인하세요.',
    invalid:'과목, 원문 번호, 쪽수, 정답 또는 검수 표시가 맞지 않습니다.',
  };
  function render(root, start, esc, draft) {
    const current = ++revision;
    release();
    root.innerHTML = `<section class="bank-controls">
      ${data ? '<details class="bank-picker"><summary>다른 파일 열기</summary>' : '<h2>개인 문제은행 열기</h2>'}
      ${data ? '' : `<p class="bank-scopes">${subjects.slice(1).join(' · ')}</p>
        <p class="exam-info">과목별로 20문항씩 풀거나, 다섯 과목에서 4문항씩 골라 종합 연습을 할 수 있습니다.</p>`}
      <p class="exam-info">파일은 이 기기에서만 읽습니다. 잠금·새로고침 후에는 다시 선택해 주세요.</p>
      ${draft && !data ? '<p class="exam-info">풀던 문제를 이어 보려면 같은 파일을 선택하세요.</p>' : ''}
      <label class="bank-open">개인 파일 (.sibank)<input id="bank-file" type="file" accept=".sibank"></label>
      ${data ? '</details>' : ''}
      <p class="exam-info" id="bank-status" role="status"></p>
      <div id="bank-options"></div></section>`;
    const file = root.querySelector('#bank-file'), status = root.querySelector('#bank-status');
    const options = root.querySelector('#bank-options');
    const live = () => revision === current && status.isConnected;
    const message = e => errors[e.message] || '개인 문제은행 파일을 확인하세요.';
    const busy = disabled => {
      file.disabled = disabled;
      for (const control of options.querySelectorAll('button,select,input')) {
        control.disabled = disabled || (control.id === 'bank-save' && Boolean(data?.saveError));
      }
    };
    file.onchange = async () => {
      if (!file.files[0]) return;
      const input = file.files[0];
      file.value = '';
      busy(true);
      status.textContent = '파일 형식과 문항 구성을 확인하고 있습니다.';
      try {
        const book = await read(input,live,msg => { status.textContent = msg; });
        if (!live()) return;
        await restore(book);
        if (!live()) return;
        data = book;
        active = sets(book.questions,0).length ? 0 : book.questions[0].subject;
        render(root,start,esc,draft);
        root.querySelector('#bank-subject')?.focus();
      } catch (e) { if (live()) { busy(false); status.textContent = message(e); } }
    };
    if (!data) return;
    const book = data;
    status.textContent = `총 ${book.questions.length}문항 · 원문 번호순`;
    options.innerHTML = `<label class="exam-remember"><input id="bank-save" type="checkbox" ${book.saved ? 'checked' : ''}
      ${book.saveError ? 'disabled' : ''}> 이 브라우저에 진도·오답 암호화 저장</label>
      <p role="status" class="exam-info" id="bank-save-status">${book.saveError ? '기존 기록을 읽지 못했습니다. 덮어쓰지 않고 이 탭에서만 풉니다.' : ''}</p>
      <label>과목<select id="bank-subject">${subjects.map((s,i)=>`<option value="${i}" ${active === i ? 'selected' : ''}>${s}${i ? '' : ' · 과목별 4문항'}</option>`).join('')}</select></label>
      <div id="bank-batches"></div>`;
    if (draft && draft.key === book.key) {
      const queue = draft.ids.map(id=>book.questions.find(q=>q.id===id));
      if (queue.every(Boolean)) {
        const resume = document.createElement('button');
        resume.type = 'button';
        resume.className = 'btn btn-primary';
        resume.id = 'bank-resume';
        resume.textContent = '이어서 풀기 · ' + draft.title + ' ' + (draft.cur+1) + '번';
        resume.onclick = () => begin(queue,draft.title,draft);
        options.prepend(resume);
      }
    }
    const remember = options.querySelector('#bank-save'), sub = options.querySelector('#bank-subject');
    const batches = options.querySelector('#bank-batches');
    remember.onchange = () => {
      book.saved = remember.checked;
      options.querySelector('#bank-save-status').textContent = book.saved ? '기기에서만 확인할 수 있습니다.' : '이후 진도만 저장하지 않습니다. 이전 기록은 유지됩니다.';
      save(book);
    };

    async function begin(list, title, resume) {
      if (!live() || file.disabled || !list.length || list.length > 20) return;
      busy(true);
      const previous = status.textContent;
      status.textContent = '원문을 확인하고 있습니다.';
      try {
        release();
        const questions = [];
        for (const q of list) {
          if (!live()) return;
          const scan = await image(book.file,q.scan,live);
          if (!live()) return;
          const solution = await image(book.file,q.solution,live);
          if (!live()) return;
          questions.push({...q,qnum:questions.length + 1,scan,solution});
        }
        if (!live()) return;
        status.textContent = previous;
        start({ title, bank:true, questions, key:book.key },resume);
      } catch(e) {
        if (live()) { release(); busy(false); status.textContent = message(e); }
      }
    }
    function draw() {
      const groups = sets(book.questions,active);
      const subset = book.questions.filter(q=>!active || q.subject === active);
      const wrong = subset.filter(q=>book.results[q.id] && book.results[q.id].pick !== q.answer);
      const tried = subset.filter(q=>book.results[q.id]?.answered).length;
      const blank = wrong.filter(q=>book.results[q.id].pick < 0).length;
      const types = [...new Set(wrong.map(q=>q.type))];
      batches.innerHTML = `<p class="bank-count">${active ? '선택 과목' : '전체 과목'} · ${tried}/${subset.length}문항 응답 <span>오답 ${wrong.length-blank} · 미답 ${blank}</span></p>
        ${groups.length ? `<div class="bank-row">
          <label>회차<select id="bank-round">${groups.map((group,i) => {
            const n = group.filter(q=>book.results[q.id]?.answered).length;
            return `<option value="${i}">${i+1}회 · ${group.length}문항${n ? ' (' + n + '개 응답)' : ''}</option>`;
          }).join('')}</select></label>
          <button type="button" class="btn btn-primary" id="bank-start">문제 풀기</button></div>` :
        `<p class="exam-info">${active ? '이 과목에는 확인된 문항이 없습니다.' : '종합 연습에는 각 과목에서 최소 4문항이 필요합니다.'}</p>`}
        ${wrong.length ? `<div class="bank-row">
          <label>오답·미답 유형<select id="bank-type"><option value="-1">전체 유형</option>
          ${types.map((t,i)=>`<option value="${i}">${esc(t)}</option>`).join('')}</select></label>
          <label id="retry-round-label">묶음<select id="retry-round"></select></label>
          <button type="button" class="btn" id="bank-retry">다시 풀기</button></div>` : ''}`;
      const round = batches.querySelector('#bank-round');
      if (round) {
        round.value = String(Math.max(0,groups.findIndex(g=>g.some(q=>!book.results[q.id]))));
        batches.querySelector('#bank-start').onclick = () =>
          begin(groups[+round.value], subjects[active] + ' ' + (+round.value + 1) + '회');
      }
      const retry = batches.querySelector('#bank-retry');
      if (retry) {
        const category = batches.querySelector('#bank-type'), which = batches.querySelector('#retry-round');
        let filtered;
        const range = () => {
          const index = Number(which.value) * 20;
          return filtered.slice(index,index+20);
        };
        const update = () => { retry.textContent = range().length + '문항 다시 풀기'; };
        category.onchange = () => {
          const type = types[+category.value];
          filtered = wrong.filter(q=>!type || q.type === type);
          which.replaceChildren();
          for (let i=0; i<filtered.length; i+=20) {
            which.add(new Option((i+1) + '–' + Math.min(i+20,filtered.length), String(i/20)));
          }
          which.parentNode.hidden = filtered.length <= 20;
          which.onchange = update;
          update();
        };
        category.onchange();
        retry.onclick = () => begin(range(),'오답·미답 다시 풀기');
      }
    }
    sub.onchange = () => { active = +sub.value; draw(); };
    draw();
  }
  return { label, render, record, summary, clear, media };
})();
