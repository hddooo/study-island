/* One account session for lessons, papers, review and progress.
 * HttpOnly session cookie. No bearer tokens or file credentials in JS. */
const examAccess = (() => {
  'use strict';
  const $=s=>document.querySelector(s);
  const bytes=s=>new TextEncoder().encode(s);
  const b64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  const encode=buffer=>{
    const a=new Uint8Array(buffer);
    let result='';
    for (let i=0;i<a.length;i+=16384) result+=String.fromCharCode(...a.subarray(i,i+16384));
    return btoa(result);
  };
  let user, storage, syncing, stopped=false, requests=new AbortController(), onExit;
  const channel=typeof BroadcastChannel==='undefined'?null:new BroadcastChannel('si-account-v1');
  const check=()=>Boolean(user && !stopped);
  // Anonymous v1 records have no member ID. Never mutate them, and never
  // let a different account adopt them simply because it uses this browser.
  const localName=name=>'si-'+user?.namespace+'-'+name;
  const prior=name=>user?.admin && /^(?:si_sections_v1|si_exam_save_v1|si_exam_book_v1_[a-f0-9]{64}_[a-f0-9]{64}(?:_(?:basic|mock|upper|lower|full|seen)_v1)?)$/.test(name)
    ? localStorage.getItem(name) : null;
  const saved=name=>localStorage.getItem(localName(name)) ?? (name.startsWith('si_exam_book_')?null:prior(name));
  function awaitingHistory(){
    if(!user?.admin)return false;
    try{return !localStorage.getItem(localName('si_restore_v1')) &&
      Object.keys(localStorage).some(k=>k.startsWith('si_exam_book_v1_')&&prior(k));}
    catch{return true;}
  }
  async function restore(id,raw) {
    if(!user?.admin || !raw || prior(id)!==raw)fail('denied');
    const packet=await json('restore',{id,record:JSON.parse(raw)});
    return progress(packet,id,true);
  }
  const fail=kind=>{throw Object.assign(Error('account'),{kind});};
  async function request(action,values={},signal=requests.signal) {
    const controller=new AbortController();
    const abort=()=>controller.abort();
    const timer=setTimeout(abort,90000);
    if(signal.aborted)abort();
    signal.addEventListener('abort',abort,{once:true});
    try {
      const response=await fetch('/api/exam',{method:'POST',cache:'no-store',credentials:'same-origin',
        redirect:'error',referrerPolicy:'strict-origin',signal:controller.signal,
        headers:{'Content-Type':'application/json'},body:JSON.stringify({...values,action,...(user?{scope:user.namespace}:{})})});
      if(response.status===401 && check() && action!=='login') close();
      return response;
    } finally {clearTimeout(timer);signal.removeEventListener('abort',abort);}
  }
  async function json(action,values) {
    const r=await request(action,values);
    if (!r.headers.get('content-type')?.startsWith('application/json')) fail('network');
    const result=await r.json();
    if(!r.ok)fail(result.error||String(r.status));
    return result;
  }
  function close() {
    if (stopped) return;
    stopped=true;
    requests.abort();
    studySync.stop();
    window.dispatchEvent(new Event('si-logout'));
    onExit?.();
    storage=syncing=user=null;
    document.body.replaceChildren();
    location.reload();
  }
  if(channel) channel.onmessage=e=>{if(check() && ['change','logout'].includes(e.data))close();};
  async function init(){
    const pair=await crypto.subtle.generateKey({name:'RSA-OAEP',modulusLength:2048,
      publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},false,['wrapKey','unwrapKey']);
    const spki=encode(await crypto.subtle.exportKey('spki',pair.publicKey));
    const data=await json('open',{spki});
    if(!/^[a-f0-9]{64}$/.test(data.namespace))fail('network');
    const unwrap=value=>crypto.subtle.unwrapKey('raw',b64(value),pair.privateKey,
      {name:'RSA-OAEP'},{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
    [storage,syncing]=await Promise.all([unwrap(data.local),unwrap(data.sync)]);
    user={admin:data.admin===true,namespace:data.namespace};
  }
  async function progress(data,id,decrypt=false,cipher=storage) {
    const iv=decrypt?b64(data.iv):crypto.getRandomValues(new Uint8Array(12));
    const params={name:'AES-GCM',iv,additionalData:bytes(id)};
    if(decrypt) return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt(params,cipher,b64(data.body))));
    return {iv:encode(iv),body:encode(await crypto.subtle.encrypt(params,cipher,bytes(JSON.stringify(data))))};
  }
  function writer(){
    const key=storage;
    return (data,id,decrypt)=>progress(data,id,decrypt,key);
  }
  function syncSession(){
    if(!check())fail('locked');
    const guard=()=>{if(!check())fail('locked');};
    return {
      namespace:'si-sync-2-'+user.namespace,
      async seal(id,event){
        guard();
        const sealed=await progress(event,'si-sync-v2:'+id,false,syncing);
        return sealed.iv+sealed.body;
      },
      async open(id,box){
        guard();
        const event=await progress({iv:box.slice(0,16),body:box.slice(16)},'si-sync-v2:'+id,true,syncing);
        guard();return event;
      },
      send(cursor,items,signal){
        guard();
        return request('sync',{v:1,nonce:crypto.randomUUID(),cursor,items},signal);
      }
    };
  }
  async function packets(slots){
    if(!check())fail('locked');
    const r=await request('packets',{slots});
    if(!r.ok || r.headers.get('content-type')?.split(';')[0]!=='application/octet-stream')throw Error(String(r.status));
    const blob=await r.arrayBuffer(), view=new DataView(blob), result=[];
    let offset=0;
    for(const slot of slots){
      if(!check() || !Number.isSafeInteger(slot) || offset+4>blob.byteLength) fail('packet');
      const n=view.getUint32(offset,true);
      offset+=4;
      if (!n || offset+n>blob.byteLength)fail('packet');
      result.push(blob.slice(offset,offset+n));
      offset+=n;
    }
    if(offset!==blob.byteLength) fail('packet');
    return result;
  }
  async function annual(slot){
    if(!check())fail('locked');
    const paper=await json('annual',{slot});
    if(!check() || paper.slot!==slot || paper.questions?.length!==20)fail('paper');
    return paper;
  }

  const messages={
    input:'아이디와 이메일을 확인하세요.',denied:'계정과 비밀번호 또는 가입 승인 상태를 확인하세요.',
    '401':'아이디 또는 비밀번호를 확인하세요.',used:'이미 등록한 계정입니다. 로그인해 주세요.',
    weak:'6자 이상으로 비밀번호를 다시 정해 주세요.',limit:'요청이 많습니다. 잠시 후 다시 시도하세요.',
    pending:'관리자 승인을 기다리고 있습니다.',changed:'이미 처리된 신청입니다. 목록을 새로 확인해 주세요.',
    mail:'인증 메일을 보낼 수 없습니다. 가입 승인 상태는 유지됩니다.',
    link:'가입을 신청한 기기의 같은 브라우저에서 새 인증 링크를 열어 주세요.',
    network:'서버 연결을 확인하고 다시 시도하세요.'
  };
  const message=e=>messages[e.kind]||messages.network;
  function accountPanel(){
    const panel=$('#member-panel'), badge=$('#member-badge'), list=$('#application-list');
    $('#member-name').textContent=user.admin?'관리자':'내 계정';
    $('#approval-inbox').hidden=!user.admin;
    const info=$('#member-note');
    const setCount=n=>{
      badge.textContent=n>99?'99+':String(n);
      badge.hidden=!n;
      $('#member-open').setAttribute('aria-label',n?'가입 신청 '+n+'건 · 계정 관리':'계정 관리');
    };
    let last=0;
    async function count(){
      if(!check() || !user.admin || document.hidden || Date.now()-last<30000)return;
      last=Date.now();
      try {setCount((await json('count')).count);} catch { /* retry on focus */ }
    }
    const timer=setInterval(count,60000);
    document.addEventListener('visibilitychange',count);
    onExit=()=>{clearInterval(timer);engineer.clear();};
    count();
    async function inbox(action='list',payload={}) {
      if(!check() || !user.admin) return;
      try{
        const {items}=await json(action,payload);
        list.replaceChildren();setCount(items.length);
        info.textContent=action==='decide'?'신청을 처리했습니다.':'';
        if(!items.length) list.textContent='대기 중인 신청이 없습니다.';
        for (const {uid,handle,requested} of items){
          const row=document.createElement('div'),label=document.createElement('span');
          label.textContent=handle+' · '+new Date(requested).toLocaleDateString('ko-KR');
          row.append(label);
          for (const [decision,name] of [['approved','승인'],['rejected','거절']]){
            const button=document.createElement('button');
            button.type='button';button.className='btn'+(decision==='approved'?' btn-primary':'');
            button.textContent=name;button.dataset.decision=decision;
            button.onclick=()=>{
              if(!confirm(handle+' 님의 신청을 '+name+'할까요?'+(decision==='approved'?' 승인하면 교재를 포함한 모든 학습 자료를 볼 수 있습니다.':'')))return;
              row.querySelectorAll('button').forEach(b=>b.disabled=true);
              inbox('decide',{uid,decision});
            };
            row.append(button);
          }
          list.append(row);
        }
      }catch(e){info.textContent=message(e);}
    }
    $('#member-open').onclick=()=>{
      info.textContent='';
      panel.showModal();
      if(user.admin)inbox();
    };
    $('#member-close').onclick=()=>panel.close();
    $('#approval-refresh').onclick=()=>inbox();
    $('#sign-out').onclick=async()=>{
      if(!confirm('이 기기에서 로그아웃할까요?'))return;
      try{
        await json('logout');
        channel?.postMessage('logout');
        close();
      } catch {info.textContent='서버에서 로그아웃을 확인하지 못했습니다. 연결한 뒤 다시 시도하세요.';}
    };
  }
  async function enter(ready){
    const url=new URL(location.href);
    let code=url.searchParams.get('code');
    const error=url.searchParams.has('error') || /^#(?:error|access_token)=/.test(url.hash);
    if(code||error){
      history.replaceState(null,'',url.pathname+(url.hash.startsWith('#/')?url.hash:''));
    }
    const form=$('#entry-form'), notice=$('#entry-note'),submit=$('#entry-go');
    const login=$('#choose-login'),join=$('#choose-join');
    let screen='login',busy=false;
    const field=name=>form.elements.namedItem(name);
    const show=name=>{
      screen=name;
      const setup=name==='setup';
      const signing=name==='join';
      for (const input of form.elements) if(input.dataset.forms){
        const visible=input.dataset.forms.split(' ').includes(name) || (setup && !code && input.name==='mailLink');
        if(input.name==='mailLink')input.value='';
        input.closest('label').hidden=input.disabled=!visible;
        if(input.type==='password') input.value='';
      }
      field('password').autocomplete=setup?'new-password':'current-password';
      login.setAttribute('aria-pressed',String(!signing && !setup));
      join.setAttribute('aria-pressed',String(signing || setup));
      submit.textContent=setup?'비밀번호 설정':signing?'가입 신청 · 승인 확인':'로그인';
      notice.textContent=setup?'6자 이상으로 비밀번호를 정해 주세요.':signing?
        '관리자가 승인한 뒤 같은 정보로 다시 확인하면 인증 메일을 보냅니다.':'';
    };
    async function open(preference){
      await init();
      if(preference!==undefined){
        try{localStorage.setItem(localName('si_sync_consent_v2'),preference?'yes':'no');}catch{}
      }
      let allow=preference;
      if(allow===undefined)try{allow=localStorage.getItem(localName('si_sync_consent_v2'))==='yes';}catch{}
      if(allow) await studySync.start();
      form.reset();
      field('name').value=field('email').value='';
      $('#entry').hidden=true;
      $('#app').hidden=false;
      $('.topbar').hidden=false;
      $('.skip').hidden=false;
      accountPanel();
      await ready();
    }
    login.onclick=()=>{if(!busy)show('login');};
    join.onclick=()=>{if(!busy)show('join');};
    form.onsubmit=async e=>{
      e.preventDefault();
      if(busy)return;
      const name=field('name').value.trim().toLowerCase();
      if(screen==='setup' && field('password').value!==field('repeat').value){
        notice.textContent='두 비밀번호가 일치하지 않습니다.';return;
      }
      busy=submit.disabled=true;
      notice.textContent='확인 중…';
      const wake=setTimeout(()=>notice.textContent='서버를 깨우고 있습니다. 잠시만 기다려 주세요.',3500);
      try{
        if(screen==='join'){
          const out=await json('join',{name,email:field('email').value.trim()});
          if(!out.pending){
            code=null;
            show('setup');
            field('mailLink').focus();
          }
          notice.textContent=out.pending?'가입 신청이 접수됐습니다. 관리자 승인 후 이곳에서 확인하세요.':
            '이메일로 보낸 인증 버튼의 링크 주소를 복사해 위에 붙여 넣고 비밀번호를 정해 주세요.';
          return;
        }
        const data={password:field('password').value,remember:field('remember').checked};
        field('password').value=field('repeat').value='';
        const proof=code?{code}:{link:field('mailLink').value.trim()};
        if(screen==='setup' && !code && data.password.length<6)fail('weak');
        await json(screen,screen==='setup'?{...data,...proof}:{...data,name});
        code=null;
        channel?.postMessage('change');
        await open(field('sync').checked);
      }catch(e){notice.textContent=message(e);}
      finally{clearTimeout(wake);busy=submit.disabled=false;}
    };
    show(code?'setup':'login');
    if(error)notice.textContent=messages.link;
    if(code||error){submit.disabled=false;return;}
    busy=submit.disabled=true;notice.textContent='로그인 상태 확인 중…';
    try{await open();}
    catch(e){notice.textContent=['401','denied'].includes(e.kind)?'':message(e);}
    finally{busy=submit.disabled=false;}
  }
  window.addEventListener('pageshow',e=>{if(e.persisted)close();});
  return {check,enter,packets,annual,progress,writer,syncSession,localName,saved,prior,restore,awaitingHistory,
    data:name=>json('read',{name}),admin:()=>!!user?.admin};
})();
