/*!
 * study-ux.js — study-island 학습 가독성·복습 효율 인터랙션 모듈 (v1.0.0)
 *
 * CSP 준수: inline 핸들러·eval·new Function·innerHTML 미사용. addEventListener + createElement/textContent 만 사용.
 * 앱 상태(localStorage 'srv5')는 읽기만 하고 절대 쓰지 않는다. 외움/헷갈림 토글은 앱 버튼(.b-done/.b-hard)을 대신 누른다.
 * 자체 상태는 localStorage 'si_ux' 에 따로 저장한다.
 *
 * 기능
 *  1) 개념 계층 접기/펼치기 — .g>h4(①②) 와 .sub-tree>h5.sub-hd(└ ②-1) 에 접기 버튼, 소단원별 '개요만 보기'
 *  2) 개념 단위 가리기 — 그룹 하나의 빈칸(<mark>)만 가리고 클릭해 하나씩 확인 (앱 암기모드와 별개, 진행 n/m 표시)
 *  3) 비교표 열 집중 — 표 머리칸(th)을 누르면 그 열만 남기고 나머지 흐리게 (첫 열·머리 유지)
 *  4) 빠른 복습 큐 — 헷갈림 ★ / 오답 있는 단원 / 미완료 단원을 골라 ◀ ▶ 로 순회 (srv5 + EXAMS·QUIZZES 의 sec 연동)
 *  5) 읽기 흐름 보조 — 상단 진행 막대 + 지금 읽는 개념 그룹 강조
 *  6) 단축키 — j/k 개념 이동 · o 개요 · c 가리기 · n/p 복습 큐 · d 외움 · h 헷갈림 · ? 도움말
 *     (앱의 Space·Esc·←/→, 툴팁의 Esc, crypto-anim 내부 키와 겹치지 않음)
 */
(function (global) {
  'use strict';

  var VERSION = '1.2.0';
  var UX_KEY = 'si_ux';
  var doc = global.document;
  var B = null;   // init() 에서 document.body 로 설정 (head 에서 로드돼도 안전)

  // ------------------------------------------------------------------ 저장소
  function readJSON(key) {
    try { return JSON.parse(global.localStorage.getItem(key) || '{}') || {}; } catch (e) { return {}; }
  }
  var ux = readJSON(UX_KEY);
  ux.fold = ux.fold || {};      // { '<sec>:<g>': 1 , '<sec>:<g>.<s>': 1 }
  ux.mode = ux.mode || 'hard';  // 복습 큐 모드
  if (!ux.exPrefV2) { ux.exOpen = false; ux.exPrefV2 = 1; saveUx(); }
  if (ux.exOpen === undefined) ux.exOpen = false;
  function saveUx() { try { global.localStorage.setItem(UX_KEY, JSON.stringify(ux)); } catch (e) { /* 저장 불가 환경 무시 */ } }
  function appState() {
    var s = readJSON('srv5');
    return { done: s.done || {}, hard: s.hard || {}, wrongQ: s.wrongQ || {}, wrongE: s.wrongE || {} };
  }

  // ------------------------------------------------------------------ DOM 유틸
  function el(tag, cls, text) {
    var e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function btn(cls, text, title) {
    var b = el('button', 'ux-btn ' + cls, text);
    b.type = 'button';
    if (title) b.title = title;
    return b;
  }
  function closest(t, sel) { return t && t.closest ? t.closest(sel) : null; }
  function reduced() { return !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function visible(e) { return !!(e && e.getClientRects().length); }
  function sections() { return [].slice.call(doc.querySelectorAll('section.sec')); }
  function onSections() { return [].slice.call(doc.querySelectorAll('section.sec.on')); }

  // ------------------------------------------------------------------ 0) 쉬운 설명 인라인 펼침
  var exBtns = [];

  function exTermBefore(ex) {
    var n = ex.previousSibling;
    while (n && n.nodeType === 3 && !n.textContent.trim()) n = n.previousSibling;
    if (!n) return '';
    if (n.nodeType === 1 && n.classList && n.classList.contains('ex-a')) {
      var t = n.textContent.replace(/\s+/g, ' ').trim();
      return t.length > 24 ? t.slice(0, 22) + '…' : t;
    }
    if (ex.parentElement && ex.parentElement.classList && ex.parentElement.classList.contains('ex-a')) {
      var pt = ex.parentElement.textContent.replace(ex.textContent, '').replace(/\s+/g, ' ').trim();
      return pt.length > 24 ? pt.slice(0, 22) + '…' : pt;
    }
    return '';
  }

  function makeExNotes(exList, isTable) {
    var box = el('div', 'ux-ex-notes' + (isTable ? ' is-table' : ''));
    exList.forEach(function (ex) {
      var txt = ex.textContent.replace(/\s+/g, ' ').trim();
      if (!txt) return;
      var row = el('div', 'ux-ex-row');
      var term = exTermBefore(ex);
      if (term) row.appendChild(el('span', 'ux-ex-term', term));
      row.appendChild(doc.createTextNode(txt));
      box.appendChild(row);
    });
    return box.children.length ? box : null;
  }

  function applyExState(showToast) {
    B.classList.toggle('ux-ex-open', !!ux.exOpen);
    exBtns.forEach(function (b) {
      b.textContent = ux.exOpen ? '설명:펼침' : '설명:접힘';
      b.setAttribute('aria-pressed', ux.exOpen ? 'true' : 'false');
      b.classList.toggle('is-on', !!ux.exOpen);
    });
    if (showToast) toast(ux.exOpen ? '쉬운 설명을 본문 아래에 바로 펼칩니다' : '쉬운 설명을 클릭 툴팁으로 접습니다');
  }

  function toggleExOpen() {
    ux.exOpen = !ux.exOpen;
    saveUx();
    applyExState(true);
  }

  function setupInlineExplain() {
    [].slice.call(doc.querySelectorAll('.fused .cols')).forEach(function (cols) {
      [].slice.call(cols.querySelectorAll('.def, .li, .li2, .tip, .dim, .ux-4v')).forEach(function (blk) {
        if (closest(blk, 'table')) return;
        var exs = [].slice.call(blk.querySelectorAll('.ex'));
        if (!exs.length) return;
        var box = makeExNotes(exs, false);
        if (box && (blk.classList.contains('dim') || closest(blk, '.dim'))) box.classList.add('dim');
        if (box && blk.parentNode) blk.parentNode.insertBefore(box, blk.nextSibling);
      });
      [].slice.call(cols.querySelectorAll('table')).forEach(function (tbl) {
        var exs = [].slice.call(tbl.querySelectorAll('.ex'));
        if (!exs.length) return;
        var box = makeExNotes(exs, true);
        if (box && closest(tbl, '.dim')) box.classList.add('dim');
        var host = closest(tbl, '.ux-cmp') || tbl;
        if (box && host.parentNode) host.parentNode.insertBefore(box, host.nextSibling);
      });
    });

    sections().forEach(function (sec) {
      if (!sec.querySelector('.fused .ex')) return;
      var bar = sec.querySelector('.sec-bar');
      if (!bar) return;
      var eb = btn('ux-ex-btn', '설명:펼침', '쉬운 설명 본문 펼침 ↔ 클릭 툴팁 (e)');
      eb.addEventListener('click', toggleExOpen);
      bar.appendChild(eb);
      exBtns.push(eb);
    });
    applyExState(false);
  }

  // ------------------------------------------------------------------ 1) 개념 계층 접기
  var groups = [];   // { sec, g, key, h4, btn, cloze }

  function subItems(h5) {
    // 같은 부모 안에서 다음 h5.sub-hd 전까지의 형제들
    var out = [], n = h5.nextElementSibling;
    while (n && !(n.matches && n.matches('h5.sub-hd'))) { out.push(n); n = n.nextElementSibling; }
    return out;
  }

  function setFold(info, folded, persist) {
    info.g.classList.toggle('ux-folded', folded);
    info.btn.setAttribute('aria-expanded', folded ? 'false' : 'true');
    info.btn.textContent = folded ? '▸' : '▾';
    if (persist) { if (folded) ux.fold[info.key] = 1; else delete ux.fold[info.key]; saveUx(); }
  }

  function setSubFold(h5, b, key, folded, persist) {
    subItems(h5).forEach(function (n) { n.classList.toggle('ux-hide', folded); });
    b.setAttribute('aria-expanded', folded ? 'false' : 'true');
    b.textContent = folded ? '▸' : '▾';
    if (persist) { if (folded) ux.fold[key] = 1; else delete ux.fold[key]; saveUx(); }
  }

  function setupFold() {
    sections().forEach(function (sec) {
      var gi = 0;
      [].slice.call(sec.querySelectorAll('.cols > .g')).forEach(function (g) {
        var h4 = g.firstElementChild;
        if (!h4 || h4.tagName !== 'H4') return;
        var key = sec.id + ':' + gi++;
        var fb = btn('ux-fold-btn', '▾', '이 개념 접기/펼치기 (o: 소단원 전체)');
        fb.setAttribute('aria-expanded', 'true');
        var titleWrap = el('span', 'ux-h4-body');
        while (h4.firstChild) titleWrap.appendChild(h4.firstChild);
        h4.appendChild(titleWrap);
        h4.insertBefore(fb, titleWrap);
        var cb = null;
        if (g.querySelector('mark')) {
          cb = btn('ux-cloze-btn', '가리기', '이 개념의 빈칸만 가리기 (c)');
          cb.setAttribute('aria-pressed', 'false');
          h4.appendChild(cb);
        }
        var info = { sec: sec, g: g, key: key, h4: h4, btn: fb, clozeBtn: cb };
        groups.push(info);
        fb.addEventListener('click', function () { setFold(info, !g.classList.contains('ux-folded'), true); });
        if (cb) cb.addEventListener('click', function () { toggleCloze(info); });
        if (ux.fold[key]) setFold(info, true, false);

        var si = 0;
        [].slice.call(g.querySelectorAll('.sub-tree > h5.sub-hd')).forEach(function (h5) {
          var skey = key + '.' + si++;
          var sb = btn('ux-fold-btn ux-fold-sub', '▾', '이 하위 개념 접기/펼치기');
          sb.setAttribute('aria-expanded', 'true');
          h5.insertBefore(sb, h5.firstChild);
          sb.addEventListener('click', function () { setSubFold(h5, sb, skey, sb.getAttribute('aria-expanded') === 'true', true); });
          if (ux.fold[skey]) setSubFold(h5, sb, skey, true, false);
        });
      });

      var bar = sec.querySelector('.sec-bar');
      if (bar && sec.querySelector('.cols > .g > h4')) {
        var ob = btn('ux-outline', '제목만 보기', '이 소단원을 개념 제목만 보기 (o)');
        ob.setAttribute('aria-pressed', 'false');
        ob.addEventListener('click', function () { toggleOutline(sec); });
        bar.appendChild(ob);
      }
    });
  }

  function secGroups(sec) { return groups.filter(function (x) { return x.sec === sec; }); }

  function toggleOutline(sec) {
    var gs = secGroups(sec);
    if (!gs.length) return;
    var fold = gs.some(function (x) { return !x.g.classList.contains('ux-folded'); });
    gs.forEach(function (x) { setFold(x, fold, true); });
    var ob = sec.querySelector('.ux-outline');
    if (ob) { ob.setAttribute('aria-pressed', fold ? 'true' : 'false'); ob.classList.toggle('is-on', fold); }
    toast(fold ? '개요 보기: 제목을 보고 내용을 떠올려 보세요 (o로 펼치기)' : '모두 펼침');
  }

  // ------------------------------------------------------------------ 2) 개념 단위 가리기
  function clozeCount(info) {
    var ms = info.g.querySelectorAll('mark');
    var rev = info.g.querySelectorAll('mark.ux-rev').length;
    return [rev, ms.length];
  }
  function updateCloze(info) {
    if (!info.clozeBtn) return;
    var on = info.g.classList.contains('ux-cloze');
    var c = clozeCount(info);
    info.clozeBtn.textContent = on ? '확인 ' + c[0] + '/' + c[1] : '가리기';
    info.clozeBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    info.clozeBtn.classList.toggle('is-on', on);
    if (on && c[1] && c[0] === c[1]) toast('이 개념의 빈칸 ' + c[1] + '개를 모두 확인했습니다');
  }
  function toggleCloze(info) {
    var on = !info.g.classList.contains('ux-cloze');
    info.g.classList.toggle('ux-cloze', on);
    [].slice.call(info.g.querySelectorAll('mark.ux-rev')).forEach(function (m) { m.classList.remove('ux-rev'); });
    if (on && info.g.classList.contains('ux-folded')) setFold(info, false, true);
    updateCloze(info);
  }

  // 캡처 단계: 가린 그룹의 빈칸 클릭은 '공개/가림'만 처리 (툴팁·앱 핸들러로 넘기지 않음). 앱 암기모드 중에는 앱 동작 우선.
  function onClozeClick(e) {
    if (B.classList.contains('quiz')) return;
    var m = closest(e.target, '.ux-cloze mark');
    if (!m) return;
    e.preventDefault();
    e.stopPropagation();
    m.classList.toggle('ux-rev');
    var g = closest(m, '.g.ux-cloze');
    var info = groups.filter(function (x) { return x.g === g; })[0];
    if (info) updateCloze(info);
  }

  // ------------------------------------------------------------------ 3) 비교표 열 집중
  function onTableClick(e) {
    var th = closest(e.target, '.cols table th');
    if (!th) return;
    focusColumn(th);
  }
  function focusColumn(th) {
    var table = closest(th, 'table'), tr = th.parentNode;
    var idx = [].indexOf.call(tr.children, th);
    var same = table.getAttribute('data-ux-col') === String(idx);
    [].slice.call(table.querySelectorAll('tr')).forEach(function (row) {
      [].slice.call(row.children).forEach(function (cell, j) {
        cell.classList.toggle('ux-dimcol', !same && idx > 0 && j > 0 && j !== idx);
        cell.classList.toggle('ux-focuscol', !same && idx > 0 && j === idx);
      });
    });
    if (same || idx === 0) table.removeAttribute('data-ux-col'); else table.setAttribute('data-ux-col', String(idx));
  }
  function setupTables() {
    [].slice.call(doc.querySelectorAll('section.sec .cols table tr:first-child th')).forEach(function (th, i) {
      if (th.parentNode.children[0] === th) return;   // 첫 열(행 머리)은 제외
      th.tabIndex = 0;
      th.classList.add('ux-th');
      th.title = '이 열만 집중해서 보기 (다시 누르면 해제)';
    });
  }

  // ------------------------------------------------------------------ 4) 빠른 복습 큐
  var examSec = null;   // { examOrQuizId: secId }
  function loadExamMap() {
    if (examSec) return examSec;
    examSec = {};
    var scripts = doc.querySelectorAll('script:not([src])');
    for (var i = 0; i < scripts.length; i++) {
      var t = scripts[i].textContent;
      if (t.indexOf('const EXAMS = ') < 0) continue;
      ['EXAMS', 'QUIZZES'].forEach(function (name) {
        var k = 'const ' + name + ' = ', a = t.indexOf(k);
        if (a < 0) return;
        a += k.length;
        try {
          var data = JSON.parse(t.slice(a, t.indexOf(';\n', a)));   // JSON.parse 만 사용 (eval 아님)
          Object.keys(data).forEach(function (pid) {
            data[pid].forEach(function (it) { if (it.sec) examSec[it.id] = it.sec; });
          });
        } catch (err) { /* 데이터 형식이 바뀌면 오답 큐만 비활성 */ }
      });
      break;
    }
    return examSec;
  }

  var MODES = [
    { id: 'hard', label: '★ 헷갈림' },
    { id: 'wrong', label: '✕ 오답' },
    { id: 'todo', label: '○ 미완료' }
  ];

  function buildQueue(mode) {
    var st = appState(), secs = sections();
    if (mode === 'hard') return secs.filter(function (s) { return st.hard[s.id]; }).map(function (s) { return s.id; });
    if (mode === 'todo') return secs.filter(function (s) { return !st.done[s.id]; }).map(function (s) { return s.id; });
    var map = loadExamMap(), cnt = {};
    Object.keys(st.wrongE).concat(Object.keys(st.wrongQ)).forEach(function (id) {
      if ((st.wrongE[id] || st.wrongQ[id]) && map[id]) cnt[map[id]] = (cnt[map[id]] || 0) + 1;
    });
    return secs.map(function (s, i) { return { id: s.id, n: cnt[s.id] || 0, i: i }; })
      .filter(function (x) { return x.n > 0; })
      .sort(function (a, b) { return b.n - a.n || a.i - b.i; })
      .map(function (x) { return x.id; });
  }

  var dock = null;
  function secTitle(id) {
    var s = doc.getElementById(id), h = s && s.querySelector('h3');
    return h ? h.textContent : id;
  }
  function currentSecId() {
    var h = decodeURIComponent(global.location.hash.slice(1));
    return doc.getElementById(h) && doc.getElementById(h).classList.contains('sec') ? h : '';
  }

  function renderDock() {
    if (!dock) return;
    var counts = {};
    MODES.forEach(function (m) { counts[m.id] = buildQueue(m.id).length; });
    dock.modeBtns.forEach(function (b) {
      var m = b.getAttribute('data-mode');
      b.textContent = MODES.filter(function (x) { return x.id === m; })[0].label + ' ' + counts[m];
      b.classList.toggle('is-on', m === ux.mode);
      b.setAttribute('aria-pressed', m === ux.mode ? 'true' : 'false');
    });
    var q = buildQueue(ux.mode), cur = currentSecId(), i = q.indexOf(cur);
    dock.pos.textContent = q.length ? (i >= 0 ? (i + 1) + '/' + q.length + ' · ' + secTitle(cur) : '0/' + q.length + ' · ▶ 로 시작') : '해당 단원 없음';
    dock.prev.disabled = dock.next.disabled = !q.length;
  }

  function step(dir) {
    var q = buildQueue(ux.mode);
    if (!q.length) { toast('복습할 단원이 없습니다 (' + ux.mode + ')'); return; }
    var i = q.indexOf(currentSecId());
    var j = i < 0 ? (dir > 0 ? 0 : q.length - 1) : (i + dir + q.length) % q.length;
    global.location.hash = '#' + q[j];
  }

  function setupDock() {
    dock = el('div', 'ux-dock');
    dock.setAttribute('role', 'region');
    dock.setAttribute('aria-label', '빠른 복습');
    var toggle = btn('ux-dock-toggle', '복습', '빠른 복습 큐 열기/닫기');
    toggle.setAttribute('aria-expanded', 'false');
    var panel = el('div', 'ux-dock-panel');
    panel.hidden = true;
    var modes = el('div', 'ux-dock-modes');
    dock.modeBtns = MODES.map(function (m) {
      var b = btn('ux-mode', m.label);
      b.setAttribute('data-mode', m.id);
      b.addEventListener('click', function () { ux.mode = m.id; saveUx(); renderDock(); });
      modes.appendChild(b);
      return b;
    });
    var nav = el('div', 'ux-dock-nav');
    dock.prev = btn('ux-prev', '◀', '이전 복습 단원 (p)');
    dock.next = btn('ux-next', '▶', '다음 복습 단원 (n)');
    dock.pos = el('span', 'ux-dock-pos');
    dock.pos.setAttribute('aria-live', 'polite');
    dock.prev.addEventListener('click', function () { step(-1); });
    dock.next.addEventListener('click', function () { step(1); });
    nav.appendChild(dock.prev); nav.appendChild(dock.pos); nav.appendChild(dock.next);
    var help = btn('ux-help-btn', '단축키 ?', '단축키 도움말 (?)');
    help.addEventListener('click', function () { toggleHelp(); });
    panel.appendChild(modes); panel.appendChild(nav); panel.appendChild(help);
    function flipDock() {
      panel.hidden = !panel.hidden;
      var exp = panel.hidden ? 'false' : 'true';
      toggle.setAttribute('aria-expanded', exp);
      if (hdBtn) hdBtn.setAttribute('aria-expanded', exp);
      if (!panel.hidden) renderDock();
    }
    toggle.addEventListener('click', flipDock);

    // 1120px 미만(모바일·태블릿)에서는 플로팅 FAB 대신 상단 툴바에 '복습' 버튼 도킹 (콘텐츠 가림 0%)
    var hdBtn = null;
    var header = doc.querySelector('body > header');
    if (header && !doc.getElementById('ux-dock-hd-btn')) {
      hdBtn = btn('ux-dock-hd-btn', '복습', '빠른 복습 큐 열기');
      hdBtn.id = 'ux-dock-hd-btn';
      hdBtn.setAttribute('aria-expanded', 'false');
      hdBtn.addEventListener('click', flipDock);
      var fm = header.querySelector('#fm');
      if (fm && fm.parentNode === header) header.insertBefore(hdBtn, fm);
      else header.appendChild(hdBtn);
    }

    dock.appendChild(panel);
    dock.appendChild(toggle);
    dock.panel = panel;
    B.appendChild(dock);
    renderDock();
  }

  // ------------------------------------------------------------------ 5) 읽기 흐름 보조
  var bar = null, ticking = false, currentGroup = null;
  function setupProgress() {
    bar = el('div', 'ux-progress');
    bar.setAttribute('aria-hidden', 'true');
    bar.appendChild(el('i'));
    B.appendChild(bar);
    global.addEventListener('scroll', schedule, { passive: true });
    global.addEventListener('resize', schedule);
    global.addEventListener('hashchange', function () { setTimeout(schedule, 0); });
    schedule();
  }
  function schedule() {
    if (ticking) return;
    ticking = true;
    global.requestAnimationFrame(function () { ticking = false; updateFlow(); });
  }
  function headerOffset() {
    var h = doc.querySelector('header');
    return h ? h.getBoundingClientRect().bottom : 0;
  }
  function updateFlow() {
    var secs = onSections(), on = B.classList.contains('v-rd') && secs.length;
    bar.classList.toggle('is-on', !!on);
    if (!on) { if (currentGroup) { currentGroup.classList.remove('ux-current'); currentGroup = null; } return; }
    var top = secs[0].getBoundingClientRect().top + global.scrollY;
    var bottom = secs[secs.length - 1].getBoundingClientRect().bottom + global.scrollY;
    var span = Math.max(1, bottom - top - global.innerHeight + headerOffset());
    var pct = Math.max(0, Math.min(1, (global.scrollY - top + headerOffset()) / span));
    bar.firstChild.style.width = (pct * 100).toFixed(1) + '%';   // CSSOM 조작은 CSP 'style-src' 와 무관

    var line = headerOffset() + global.innerHeight * 0.25, best = null;
    groups.forEach(function (x) {
      if (!x.sec.classList.contains('on') || !visible(x.h4)) return;
      if (x.h4.getBoundingClientRect().top <= line) best = x.g;
    });
    if (!best) { var first = groups.filter(function (x) { return x.sec.classList.contains('on') && visible(x.h4); })[0]; best = first && first.g; }
    if (best !== currentGroup) {
      if (currentGroup) currentGroup.classList.remove('ux-current');
      if (best) best.classList.add('ux-current');
      currentGroup = best;
    }
  }

  // ------------------------------------------------------------------ 6) 단축키 · 도움말 · 알림
  var helpBox = null, toastBox = null, toastTimer = null;
  var KEYS = [
    ['j / k', '다음 / 이전 개념 제목으로 이동'],
    ['o', '이 소단원 개요 보기(제목만) ↔ 모두 펼치기'],
    ['e', '쉬운 설명 본문 펼침 ↔ 클릭 툴팁'],
    ['c', '지금 읽는 개념의 빈칸만 가리기 ↔ 해제'],
    ['n / p', '복습 큐 다음 / 이전 단원'],
    ['d', '외움 ✓ 표시 ↔ 해제'],
    ['h', '헷갈림 ★ 표시 ↔ 해제'],
    ['?', '이 도움말 열기 / 닫기'],
    ['Space · Esc · ← →', '(기존) 암기모드 · 목차 · 소단원 이동']
  ];
  function toggleHelp(force) {
    if (!helpBox) {
      helpBox = el('div', 'ux-help');
      helpBox.setAttribute('role', 'dialog');
      helpBox.setAttribute('aria-label', '단축키 도움말');
      helpBox.appendChild(el('div', 'ux-help-hd', '단축키'));
      var list = el('dl', 'ux-help-list');
      KEYS.forEach(function (k) { list.appendChild(el('dt', '', k[0])); list.appendChild(el('dd', '', k[1])); });
      helpBox.appendChild(list);
      var close = btn('ux-help-close', '닫기 (Esc)');
      close.addEventListener('click', function () { toggleHelp(false); });
      helpBox.appendChild(close);
      helpBox.hidden = true;
      B.appendChild(helpBox);
    }
    var show = force === undefined ? helpBox.hidden : force;
    helpBox.hidden = !show;
    if (show) helpBox.querySelector('.ux-help-close').focus();
  }
  function toast(msg) {
    if (!toastBox) {
      toastBox = el('div', 'ux-toast');
      toastBox.setAttribute('role', 'status');
      toastBox.setAttribute('aria-live', 'polite');
      B.appendChild(toastBox);
    }
    toastBox.textContent = msg;
    toastBox.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastBox.classList.remove('is-on'); }, 2200);
  }

  function readingSec() {
    if (currentGroup) return closest(currentGroup, 'section.sec');
    return onSections()[0] || null;
  }
  function headingsInView() {
    return groups.filter(function (x) { return x.sec.classList.contains('on') && visible(x.h4); }).map(function (x) { return x.h4; })
      .concat([].slice.call(doc.querySelectorAll('section.sec.on .sub-tree > h5.sub-hd')).filter(visible))
      .sort(function (a, b) { return a.getBoundingClientRect().top - b.getBoundingClientRect().top; });
  }
  function jump(dir) {
    var hs = headingsInView();
    if (!hs.length) return;
    var line = headerOffset() + 8, target = null;
    if (dir > 0) target = hs.filter(function (h) { return h.getBoundingClientRect().top > line + 4; })[0];
    else target = hs.filter(function (h) { return h.getBoundingClientRect().top < line - 4; }).pop();
    if (!target) return;
    global.scrollTo({ top: target.getBoundingClientRect().top + global.scrollY - headerOffset() - 8, behavior: reduced() ? 'auto' : 'smooth' });
    var b = target.querySelector('.ux-fold-btn');
    if (b) b.focus({ preventScroll: true });
  }

  function onKey(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var t = e.target, tag = t && t.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return;
    if (closest(t, '.ca-wrap')) return;                       // crypto-anim 자체 키 우선
    if (e.key === 'Escape' && helpBox && !helpBox.hidden) {    // 도움말만 닫고 앱의 Esc(목차 이동)는 막음
      e.stopPropagation(); toggleHelp(false); return;
    }
    var k = e.key;
    if (k === '?') { e.preventDefault(); toggleHelp(); return; }
    if (!B.classList.contains('v-rd') && k !== 'n' && k !== 'p') return;
    var sec = readingSec(), info;
    switch (k) {
      case 'j': jump(1); break;
      case 'k': jump(-1); break;
      case 'o': if (sec) toggleOutline(sec); break;
      case 'e': toggleExOpen(); break;
      case 'c':
        info = groups.filter(function (x) { return x.g === currentGroup; })[0];
        if (info) toggleCloze(info); else toast('가릴 개념 그룹이 없습니다');
        break;
      case 'n': step(1); break;
      case 'p': step(-1); break;
      case 'd': if (sec && sec.querySelector('.b-done')) sec.querySelector('.b-done').click(); break;
      case 'h': if (sec && sec.querySelector('.b-hard')) sec.querySelector('.b-hard').click(); break;
      default: return;
    }
    e.preventDefault();
  }

  // ------------------------------------------------------------------ 초기화
  var started = false;
  function init() {
    if (started || !doc.querySelector('section.sec')) return false;
    started = true;
    B = doc.body;
    B.classList.add('ux-on');
    setupInlineExplain();
    setupFold();
    setupTables();
    setupDock();
    setupProgress();
    doc.addEventListener('click', onClozeClick, true);
    doc.addEventListener('click', onTableClick);
    doc.addEventListener('keydown', function (e) {
      var th = closest(e.target, 'th.ux-th');
      if (th && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); focusColumn(th); }
    });
    doc.addEventListener('keydown', onKey);
    // 외움/헷갈림은 앱이 저장한 뒤 다시 읽음
    doc.addEventListener('click', function (e) { if (closest(e.target, '.b-done, .b-hard')) setTimeout(renderDock, 0); });
    global.addEventListener('hashchange', renderDock);
    global.addEventListener('storage', function (e) { if (e.key === 'srv5') renderDock(); });
    return true;
  }

  global.StudyUX = {
    version: VERSION,
    init: init,
    buildQueue: buildQueue,
    next: function () { step(1); },
    prev: function () { step(-1); },
    setMode: function (m) { ux.mode = m; saveUx(); renderDock(); },
    toggleOutline: function (secId) { var s = doc.getElementById(secId); if (s) toggleOutline(s); },
    groups: function () { return groups.slice(); }
  };

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
