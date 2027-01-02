/* Personal exam access. The server validates a signature, never the PIN.
 * The encrypted signing key is supplied out of band by its owner. */
const examAccess = (() => {
  'use strict';
  const storageKey = 'si_exam_key_v1', retryKey = 'si_exam_retry_v1';
  const base64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const encode = b => {
    const bytes = new Uint8Array(b);
    let text = '';
    for (let i=0; i<bytes.length; i+=16384) text += String.fromCharCode(...bytes.subarray(i,i+16384));
    return btoa(text);
  };
  const bytes = s => new TextEncoder().encode(s);
  const read = name => { try { return localStorage.getItem(name); } catch { return null; } };
  function save(name, value) {
    try {
      if (value == null) localStorage.removeItem(name);
      else localStorage.setItem(name, value);
      return true;
    } catch { return false; }
  }

  let unlocked = false, onLock, generation = 0, storageCipher, attemptsThisTab;
  let activeKey, privateCipher, inflight, syncCipher, localNamespace;
  function lock() {
    generation++;
    unlocked = false;
    const cipher = storageCipher;
    if (typeof studySync !== 'undefined') studySync.stop();
    storageCipher = activeKey = privateCipher = syncCipher = localNamespace = null;
    inflight?.abort();
    inflight = null;
    const callback = onLock;
    onLock = null;
    callback?.(cipher);
  }
  function check() { return unlocked; }
  window.addEventListener('pagehide', () => { if (unlocked) lock(); });

  // Separate the key used for local progress from the key used for signing.
  async function progress(data, id, decrypt = false, cipher = storageCipher) {
    const iv = decrypt ? base64(data.iv) : crypto.getRandomValues(new Uint8Array(12));
    const params = { name: 'AES-GCM', iv, additionalData: bytes(id) };
    if (decrypt) {
      const plain = await crypto.subtle.decrypt(params, cipher, base64(data.body));
      return JSON.parse(new TextDecoder().decode(plain));
    }
    const encrypted = await crypto.subtle.encrypt(params, cipher, bytes(JSON.stringify(data)));
    return { iv: encode(iv), body: encode(encrypted) };
  }

  async function unwrap(packet, pin) {
    const material = await crypto.subtle.importKey('raw', bytes(pin), 'PBKDF2', false, ['deriveKey']);
    const wrap = await crypto.subtle.deriveKey({
      name: 'PBKDF2', salt: base64(packet.salt), iterations: 600000, hash: 'SHA-256'
    }, material, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    const secret = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: base64(packet.iv) }, wrap, base64(packet.wrapped));
    try {
      const key = await crypto.subtle.importKey('pkcs8', secret, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
      const seed = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']);
      const cipher = await crypto.subtle.deriveKey({
        name: 'HKDF', hash: 'SHA-256', salt: base64(packet.salt), info: bytes('SI-local-progress-v1')
      }, seed, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      const vault = await crypto.subtle.deriveKey({
        name: 'HKDF', hash: 'SHA-256', salt: base64(packet.salt), info: bytes('SI-private-vault-v1')
      }, seed, { name:'AES-GCM', length:256 }, false, ['decrypt']);
      // Domain separation from local saves, annual sets and the private vault.
      const sync = typeof studySync === 'undefined' ? null : await crypto.subtle.deriveKey({
        name:'HKDF', hash:'SHA-256', salt:bytes('SI-study-sync-v1'), info:bytes('event-sealing')
      }, seed, { name:'AES-GCM', length:256 }, false, ['encrypt','decrypt']);
      return { key, cipher, vault, sync };
    } finally { new Uint8Array(secret).fill(0); }
  }

  // Tabs share the short-lived challenge cookie. Serialize the two requests
  // (not the study session) so a new tab cannot consume a previous nonce.
  let tail = Promise.resolve();
  function signed(key, slots, signal) {
    const read = () => exchange(key,slots,signal);
    const answer = tail.then(() => navigator.locks
      ? navigator.locks.request('si-exam-access',read) : read());
    tail = answer.catch(() => {});
    return answer;
  }
  async function exchange(key, slots, signal) {
    const endpoint = '/api/exam';
    const opts = { cache: 'no-store', credentials: 'same-origin', redirect: 'error', signal };
    const r = await fetch(endpoint + '?challenge=1', opts);
    if (!r.ok) throw Error(String(r.status));
    const { challenge } = await r.json();
    if (!/^\d{13}\.[a-f0-9]{64}$/.test(challenge)) throw Error('service');
    const signature = encode(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key,
      bytes(slots ? 'SI-vault-v1|' + location.host + '|' + challenge + '|' + JSON.stringify(slots)
        : 'SI-exam-v1|' + location.host + '|' + challenge)));
    const result = await fetch(endpoint, { ...opts, method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ signature, slots }) });
    if (!result.ok) throw Error(String(result.status));
    if (slots) {
      if (result.headers.get('Content-Type')?.split(';')[0] !== 'application/octet-stream') throw Error('service');
      return result.arrayBuffer();
    }
    const sets = await result.json();
    if (!Array.isArray(sets) || !sets.length || sets.some(s => s.questions?.length !== 20)) throw Error('service');
    return sets;
  }

  // Same owner-only encryption as a locked draft, with a separate context
  // bound to this sitting. No paper or answer is saved to browser storage.
  async function annual(slot) {
    if (!check() || !Number.isInteger(slot) || slot < 1501 || slot > 1512) throw Error('slot');
    const run = generation;
    const blob = await signed(activeKey, [slot], inflight.signal);
    if (!check() || run !== generation || blob.byteLength < 28) throw Error('packet');
    const packet = { iv: encode(blob.slice(0, 12)), body: encode(blob.slice(12)) };
    const set = await progress(packet, 'si-annual-v1:' + slot, true);
    if (!check() || run !== generation || set.slot !== slot || set.questions?.length !== 20) throw Error('packet');
    return set;
  }

  // The signed slot list selects the encrypted catalog or one batch of images.
  // Binding each packet to its own slot prevents swaps, truncation and reordering.
  async function packets(list) {
    if (!check() || !activeKey || !privateCipher) throw Error('stopped');
    const run = generation, slots = Array.from(list);
    const blob = await signed(activeKey,slots,inflight.signal);
    const view = new DataView(blob);
    const result = [];
    let offset = 0;
    for (const id of slots) {
      if (!check() || run !== generation) throw Error('stopped');
      const size = view.getUint32(offset,true);
      offset += 4;
      if (size < 28 || offset+size > blob.byteLength) throw Error('packet');
      const iv = new Uint8Array(blob,offset,12);
      const additionalData = bytes('SI-packet-v1|' + id);
      const data = await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData},privateCipher,
        new Uint8Array(blob,offset+12,size-12));
      result.push(data);
      offset += size;
    }
    if (offset !== blob.byteLength || !check() || run !== generation) throw Error('packet');
    return result;
  }

  function gate(app, show, close, book = false) {
    const saved = read(storageKey);
    const run = ++generation;
    app.className = 'app-main exam-list';
    app.innerHTML = `<form class="exam-gate" autocomplete="off">
      <h1 class="hero-title">${book ? '정보보안기사' : '모의고사 잠금 해제'}</h1>
      ${book ? '<p class="exam-info">본편 1,200제 · 부록 300제</p>' : ''}
      <p>${saved ? '이 기기에 등록한 열쇠를 사용합니다.' : '처음에는 개인 열쇠 파일과 비밀번호가 필요합니다.'}</p>
      <div id="exam-file-row" ${saved ? 'hidden' : ''}>
        <label>개인 열쇠 (.sikey)<input type="file" id="exam-file" accept=".sikey" ${saved ? '' : 'required'}></label>
        <label class="exam-remember"><input type="checkbox" id="exam-remember"> 개인 기기에 암호화된 열쇠 기억하기</label>
      </div>
      <label>비밀번호<input type="password" id="exam-pin" inputmode="numeric" autocomplete="off"
        pattern="[0-9]{4}" maxlength="4" required placeholder="숫자 4자리"></label>
      <button class="btn btn-primary" type="submit">잠금 해제</button>
      <p class="exam-info" role="status" aria-live="polite"></p>
      <a href="#/cbt">모의고사 목록으로</a>
      ${saved ? '<button type="button" id="exam-forget" class="btn">이 기기에서 열쇠 지우기</button>' : ''}
    </form>`;
    const form = app.querySelector('form'), status = form.querySelector('[role=status]');
    const file = form.querySelector('#exam-file'), pin = form.querySelector('#exam-pin');
    const submit = form.querySelector('[type=submit]');
    (saved ? pin : file).focus({ preventScroll: true });
    form.querySelector('#exam-forget')?.addEventListener('click', () => {
      if (!confirm('저장된 열쇠를 지울까요? 다음에는 원본 열쇠 파일이 필요합니다. 문제와 풀이 기록은 그대로 남습니다.')) return;
      if (save(storageKey, null)) gate(app, show, close, book);
      else status.textContent = '브라우저 저장소 설정을 확인하세요.';
    });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (submit.disabled) return;
      if (!window.isSecureContext || !crypto.subtle) { pin.value = ''; status.textContent = 'HTTPS로 접속해 주세요.'; return; }
      let attempts;
      try { attempts = JSON.parse(read(retryKey)); } catch { /* Ignore damaged metadata. */ }
      if (!attempts || attemptsThisTab?.until > attempts.until) attempts = attemptsThisTab;
      const now = Date.now();
      if (attempts?.until > now && attempts.failures >= 5) {
        pin.value = '';
        status.textContent = '잠시 잠겼습니다. ' + Math.ceil((attempts.until - now) / 1000) + '초 후 다시 시도하세요.';
        return;
      }
      submit.disabled = true;
      status.textContent = '열쇠를 확인하는 중입니다.';
      let stage = 'file';
      try {
        if (!saved && (!file.files[0] || file.files[0].size > 2048)) throw Error('file');
        const packet = JSON.parse(saved || await file.files[0].text());
        if (!form.isConnected || run !== generation) return;
        if (packet?.type !== 'SI-access-1' || Object.keys(packet).sort().join(',') !== 'iv,salt,type,wrapped' ||
            ![packet.salt,packet.iv,packet.wrapped].every(x => typeof x === 'string' && /^[A-Za-z0-9+/]+=*$/.test(x)) ||
            base64(packet.salt).length !== 16 ||
            base64(packet.iv).length !== 12 || base64(packet.wrapped).length !== 154) throw Error('file');
        stage = 'pin';
        const unlocking = unwrap(packet, pin.value);
        pin.value = '';
        const { key, cipher, vault, sync } = await unlocking;
        if (run !== generation || !form.isConnected) return;
        stage = 'service';
        const sets = await signed(key);
        if (run !== generation || !form.isConnected) return;
        if (!saved && form.querySelector('#exam-remember').checked && !save(storageKey, JSON.stringify(packet))) {
          status.textContent = '저장 공간이 부족합니다. 기억하기를 끄고 다시 시도하세요.';
          return;
        }
        attemptsThisTab = null;
        save(retryKey, null);
        storageCipher = cipher;
        activeKey = key;
        syncCipher = sync;
        localNamespace = sync ? packet.salt : null;
        privateCipher = vault;
        inflight = new AbortController();
        onLock = close;
        unlocked = true;
        await show(sets);
      } catch (error) {
        pin.value = '';
        if (stage === 'file') status.textContent = '개인 열쇠(.sikey) 파일을 확인하세요.';
        else if (stage === 'pin') {
          const failures = (attempts?.until > now ? attempts.failures : 0) + 1;
          attemptsThisTab = { failures, until: now + 300000 };
          save(retryKey, JSON.stringify(attemptsThisTab));
          status.textContent = failures >= 5 ? '5회 실패해 5분 동안 잠겼습니다.' : '열쇠와 비밀번호를 확인하세요. (' + failures + '/5)';
        } else status.textContent = error.message === '429' ? '요청이 많습니다. 5분 후 다시 시도하세요.' :
          error.message === '401' ? '등록된 열쇠인지 확인하고 다시 시도하세요.' : '인증 서버에 연결할 수 없습니다. 잠시 후 다시 시도하세요.';
        pin.focus();
      } finally { submit.disabled = false; }
    });
  }
  // Only authenticated, in-flight writes can finish after locking.
  function writer() {
    const cipher = storageCipher;
    return (data, id, decrypt) => progress(data,id,decrypt,cipher);
  }
  // Never return a key or a generic signing function. Only a versioned
  // sync envelope can be authorized, and only in this unlock generation.
  function syncSession() {
    if (!check() || !syncCipher) throw Error('locked');
    const run = generation;
    const guard = () => { if (!check() || run !== generation) throw Error('locked'); };
    return {
      namespace: 'si-sync-1-' + localNamespace,
      async seal(id, event) {
        guard();
        const packet = await progress(event, 'si-sync-v1:' + id, false, syncCipher);
        return packet.iv + packet.body;
      },
      async open(id, box) {
        guard();
        const event = await progress({iv:box.slice(0,16),body:box.slice(16)},'si-sync-v1:'+id,true,syncCipher);
        guard();
        return event;
      },
      async send(cursor, items, at, signal) {
        guard();
        const nonce = crypto.randomUUID();
        const vector = [at,nonce,cursor,items.map(r=>[r.id,r.box])];
        const signature = encode(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},activeKey,
          bytes('SI-study-sync-v1|' + location.origin + '|' + JSON.stringify(vector))));
        guard();
        if (signal.aborted) throw Error('aborted');
        return fetch('/api/sync', {method:'POST', cache:'no-store', credentials:'omit',
          referrerPolicy:'no-referrer', redirect:'error', signal, headers:{'Content-Type':'application/json'},
          body: JSON.stringify({v:1,nonce,at,cursor,items,signature})});
      }
    };
  }
  return { gate, lock, progress, writer, check, packets, annual, syncSession };
})();
