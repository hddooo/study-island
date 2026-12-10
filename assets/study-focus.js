/*!
 * study-focus.js — v27 학습자 중심 1화면 1목적 UX (Study Island)
 *
 *  ① GPS 바 (항상 보이는 1줄)
 *     [← 한 칸 위로] 정보보호론 › 대단원 › 중단원 › 소단원
 *     - Part 2-1 · 2-2 는 모두 'Part 2. 암호학' 으로 표시
 *     - 어느 단계든 클릭 1번으로 그 단계로 복귀
 *  ② 소단원 4탭 (기본 = ② 개념 읽기)
 *     ① 🎬 30초 영상   : 숏츠 카드 + 주의 포인트
 *     ② 📖 개념 읽기   : 연결고리 + 정의 + 본문 카드 (+ '🗺️ 단원 구조' 토글)
 *     ③ ⭐ 이건 외우자 ! : .g.ux-memo + 핵심 정리
 *     ④ ✏️ 연습 문제   : 해당 파트 연습 문제로 바로 이동
 *     각 탭 하단 '다음 단계 →'
 *
 *  규칙: 외부 라이브러리 0 · innerHTML 0 · eval 0 · 인라인 핸들러 0 (CSP 'self' 호환)
 *        원본 본문은 지우거나 고치지 않는다 — 탭 전환은 클래스/속성으로 보이기만 바꾼다.
 *        (숏츠 카드만 같은 소단원 안의 영상 탭 칸으로 옮겨 담는다)
 *  공개 API: window.StudyFocus { version, setTab, currentTab, refresh, bridges }
 */
(function (global) {
  'use strict';

  var doc = global.document;
  var VERSION = 'v0.2.0';
  var ROOT_LABEL = '정보보호론';
  var BRIDGE_URL = './assets/bridges_55.json';
  var REALWORLD_URL = './assets/realworld_55.json';
  var QUIZ_BANK_URL = './assets/sec_quiz_bank.json';
  var GROUP_MEMO_URL = './assets/group_memo_tables.json';
  var GATE_STORE_KEY = 'si_gate';
  var GATE_SIZE = 5;
  var GATE_PASS_SCORE = 80;

  var TABS = [
    { id: 'video', num: '01', icon: 'play', label: '이해 영상' },
    { id: 'read', num: '02', icon: 'book', label: '개념 읽기' },
    { id: 'memo', num: '03', icon: 'star', label: '이건 외우자 !' },
    { id: 'practice', num: '04', icon: 'check', label: '연습 문제' }
  ];
  var DEFAULT_TAB = 'video';

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var ICON_PATHS = {
    play: [['polygon', { points: '6 4 20 12 6 20 6 4' }]],
    book: [
      ['path', { d: 'M2 5.5A2.5 2.5 0 0 1 4.5 3H11v17H4.5A2.5 2.5 0 0 0 2 22V5.5z' }],
      ['path', { d: 'M22 5.5A2.5 2.5 0 0 0 19.5 3H13v17h6.5a2.5 2.5 0 0 1 2.5 2V5.5z' }]
    ],
    star: [['polygon', { points: '12 2.5 14.9 8.4 21.4 9.3 16.7 13.9 17.8 20.4 12 17.3 6.2 20.4 7.3 13.9 2.6 9.3 9.1 8.4 12 2.5' }]],
    check: [
      ['rect', { x: '3', y: '3', width: '18', height: '18', rx: '3.5' }],
      ['path', { d: 'M8 12.2l2.8 2.8 5.4-5.6' }]
    ],
    sliders: [
      ['line', { x1: '4', y1: '7', x2: '20', y2: '7' }],
      ['circle', { cx: '9', cy: '7', r: '2.2' }],
      ['line', { x1: '4', y1: '17', x2: '20', y2: '17' }],
      ['circle', { cx: '15', cy: '17', r: '2.2' }]
    ],
    map: [
      ['polygon', { points: '3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21 3 6' }],
      ['line', { x1: '9', y1: '3', x2: '9', y2: '18' }],
      ['line', { x1: '15', y1: '6', x2: '15', y2: '21' }]
    ],
    layers: [
      ['polygon', { points: '12 3 21 7.5 12 12 3 7.5 12 3' }],
      ['polyline', { points: '3 12 12 16.5 21 12' }],
      ['polyline', { points: '3 16.5 12 21 21 16.5' }]
    ],
    bulb: [
      ['path', { d: 'M9 18h6M10 21h4' }],
      ['path', { d: 'M12 3a6 6 0 0 0-3.5 10.9c.7.5 1 1.2 1 2.1h5c0-.9.3-1.6 1-2.1A6 6 0 0 0 12 3z' }]
    ],
    link: [
      ['path', { d: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.5 1.5' }],
      ['path', { d: 'M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.5-1.5' }]
    ]
  };

  function svgIcon(name, size) {
    var sz = size || 14;
    var s = doc.createElementNS(SVG_NS, 'svg');
    s.setAttribute('class', 'sf-ico-svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('width', String(sz));
    s.setAttribute('height', String(sz));
    s.setAttribute('fill', 'none');
    s.setAttribute('stroke', 'currentColor');
    s.setAttribute('stroke-width', '1.85');
    s.setAttribute('stroke-linecap', 'round');
    s.setAttribute('stroke-linejoin', 'round');
    s.setAttribute('aria-hidden', 'true');
    (ICON_PATHS[name] || []).forEach(function (spec) {
      var n = doc.createElementNS(SVG_NS, spec[0]);
      var attrs = spec[1];
      Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
      s.appendChild(n);
    });
    return s;
  }

  // mindmap.js 가 없을 때를 위한 중단원 사본 (StudyMindmap.TAXONOMY 가 있으면 그쪽 우선)
  var FALLBACK_TAXONOMY = [
    { id: 'p1', groups: [
      { id: 'p1-g1', name: '원칙 · 위협', secs: ['p1-1', 'p1-2', 'p1-3'] },
      { id: 'p1-g2', name: '위험 · 프라이버시 · 트렌드', secs: ['p1-4', 'p1-5', 'p1-6'] }] },
    { id: 'p2', groups: [
      { id: 'p2-g1', name: '기초 원리 · 고전 암호', secs: ['p2-1', 'p2-2', 'p2-3'] },
      { id: 'p2-g2', name: '대칭키 암호', secs: ['p2-4', 'p2-5', 'p2-6'] },
      { id: 'p2-g3', name: '공개키 · 키 분배 · 해독', secs: ['p2-7', 'p2-8', 'p2-9'] },
      { id: 'p2-g4', name: '인증 및 무결성', secs: ['p2-10', 'p2-11', 'p2-12', 'p2-13', 'p2-14'] }] },
    { id: 'p3', groups: [
      { id: 'p3-g1', name: '식별 · 인증', secs: ['p3-1', 'p3-2', 'p3-3'] },
      { id: 'p3-g2', name: '인가 · 보안 모델', secs: ['p3-4', 'p3-5'] }] },
    { id: 'p4', groups: [
      { id: 'p4-g1', name: '운영체제 보안', secs: ['p4-1', 'p4-2', 'p4-3'] },
      { id: 'p4-g2', name: '악성 · 메모리 공격', secs: ['p4-4', 'p4-5'] },
      { id: 'p4-g3', name: '인프라 · 플랫폼', secs: ['p4-6', 'p4-7', 'p4-8'] }] },
    { id: 'p5', groups: [
      { id: 'p5-g1', name: '기초 · 정찰', secs: ['p5-1', 'p5-2', 'p5-3'] },
      { id: 'p5-g2', name: '네트워크 공격', secs: ['p5-4', 'p5-5', 'p5-6'] },
      { id: 'p5-g3', name: '방어 · 보안 통신', secs: ['p5-7', 'p5-8', 'p5-9', 'p5-10'] }] },
    { id: 'p6', groups: [
      { id: 'p6-g1', name: '웹 보안', secs: ['p6-1', 'p6-2', 'p6-3'] },
      { id: 'p6-g2', name: '서비스 · 전자상거래', secs: ['p6-4', 'p6-5', 'p6-6'] }] },
    { id: 'p7', groups: [
      { id: 'p7-g1', name: '관리 · 위험 · 연속성', secs: ['p7-1', 'p7-2', 'p7-3'] },
      { id: 'p7-g2', name: '포렌식 · 평가 · 법규', secs: ['p7-4', 'p7-5', 'p7-6'] }] }
  ];

  var bridges = {};
  var realworld = {};
  var quizBank = {};
  var groupMemos = {};
  var pendingMindmapTarget = null; // { kind: 'part'|'group', id: string }
  var secTab = {};          // sid → 현재 탭 (소단원 이동 시 기본 탭으로 초기화)
  var gpsEl = null;
  var observers = {};

  function readGateStore() {
    try { return JSON.parse(global.localStorage.getItem(GATE_STORE_KEY) || '{}') || {}; }
    catch (e) { return {}; }
  }
  function saveGateResult(sid, score, passed) {
    try {
      var st = readGateStore();
      var prev = st[sid] || { best: 0, passed: false };
      st[sid] = {
        best: Math.max(prev.best || 0, score),
        passed: !!(prev.passed || passed),
        last: score
      };
      global.localStorage.setItem(GATE_STORE_KEY, JSON.stringify(st));
    } catch (e) { /* noop */ }
  }

  // ------------------------------------------------------------------ 유틸
  function el(tag, cls, text) {
    var n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }

  function curHash() {
    try { return decodeURIComponent((global.location.hash || '').replace(/^#/, '')); }
    catch (e) { return (global.location.hash || '').replace(/^#/, ''); }
  }

  function go(hash) {
    var target = hash ? '#' + hash : '';
    if ((global.location.hash || '') === target || (!hash && !global.location.hash)) {
      render();
      return;
    }
    if (hash) global.location.hash = hash;
    else global.location.hash = '';
  }

  function taxonomy() {
    var mm = global.StudyMindmap;
    return (mm && Array.isArray(mm.TAXONOMY) && mm.TAXONOMY.length) ? mm.TAXONOMY : FALLBACK_TAXONOMY;
  }

  function findGroupBySec(sid) {
    var tax = taxonomy();
    for (var i = 0; i < tax.length; i++) {
      var gs = tax[i].groups || [];
      for (var j = 0; j < gs.length; j++) {
        if (gs[j].secs.indexOf(sid) !== -1) return gs[j];
      }
    }
    return null;
  }

  function findGroupById(gid) {
    var tax = taxonomy();
    for (var i = 0; i < tax.length; i++) {
      var gs = tax[i].groups || [];
      for (var j = 0; j < gs.length; j++) if (gs[j].id === gid) return gs[j];
    }
    return null;
  }

  function sections() { return [].slice.call(doc.querySelectorAll('section.sec')); }

  function secTitle(sec) {
    var h3 = sec && sec.querySelector('.sec-bar h3');
    return h3 ? h3.textContent.trim() : (sec ? sec.id : '');
  }

  var DONG_NAMES = {
    p1: '1동 · 정보보호 개론',
    p2: '2동 · 암호학',
    p2b: '2동 · 암호학',
    p3: '3동 · 인증과 접근통제',
    p4: '4동 · 시스템 보안',
    p5: '5동 · 네트워크 보안',
    p6: '6동 · 애플리케이션 보안',
    p7: '7동 · 보안 관리와 법규'
  };

  function roomShort(sid) {
    var m = String(sid || '').match(/^p(\d+)-(\d+)$/);
    if (!m) return String(sid || '');
    return m[1] + '-' + (m[2].length === 1 ? ('0' + m[2]) : m[2]);
  }

  function partLabel(c) {
    if (DONG_NAMES[c]) return DONG_NAMES[c];
    var ch = doc.querySelector('#toc .ch[data-c="' + c + '"]');
    if (ch) {
      var cn = ch.querySelector('.cn'), nm = ch.querySelector('.cname');
      if (cn && nm) return cn.textContent.trim() + '. ' + nm.textContent.trim();
    }
    var sec = doc.querySelector('section.sec[data-c="' + c + '"]');
    return sec ? (sec.getAttribute('data-ct') || c) : c;
  }

  // 중단원이 속한 '반 파트'(p2 / p2b) — 허브 이동용
  function hubOfGroup(g) {
    var first = g && g.secs && doc.getElementById(g.secs[0]);
    return first ? first.getAttribute('data-c') : null;
  }

  function pillCount(c, kind) {
    var a = doc.querySelector('#meta-' + c + ' a[href="#' + kind + '-' + c + '"]');
    var m = a && a.textContent.match(/(\d+)\s*$/);
    return m ? m[1] : '';
  }

  // ------------------------------------------------------------------ ① GPS 바
  function ensureGps() {
    if (gpsEl && gpsEl.isConnected) return gpsEl;
    var main = doc.querySelector('main');
    if (!main) return null;
    gpsEl = el('nav', 'sf-gps');
    gpsEl.setAttribute('aria-label', '현재 위치');
    var up = el('button', 'sf-up');
    up.type = 'button';
    up.setAttribute('aria-label', '한 칸 위로');
    up.appendChild(el('span', 'sf-up-ico', '←'));
    up.appendChild(el('span', 'sf-up-txt', ' 한 칸 위로'));
    up.addEventListener('click', function () {
      var t = gpsEl.__up;
      if (t) t();
    });
    var trail = el('ol', 'sf-trail');
    var toolsBtn = el('button', 'sf-tools-btn');
    toolsBtn.type = 'button';
    toolsBtn.setAttribute('aria-label', '보기 설정 열기');
    toolsBtn.setAttribute('aria-expanded', 'false');
    toolsBtn.appendChild(svgIcon('sliders', 13));
    toolsBtn.appendChild(el('span', 'sf-tools-txt', '보기'));
    toolsBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = !doc.body.classList.contains('sf-tools-open');
      doc.body.classList.toggle('sf-tools-open', open);
      toolsBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    doc.addEventListener('click', function (e) {
      if (!doc.body.classList.contains('sf-tools-open')) return;
      var hdr = doc.querySelector('body > header');
      if (toolsBtn.contains(e.target) || (hdr && hdr.contains(e.target))) return;
      doc.body.classList.remove('sf-tools-open');
      toolsBtn.setAttribute('aria-expanded', 'false');
    });
    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && doc.body.classList.contains('sf-tools-open')) {
        doc.body.classList.remove('sf-tools-open');
        toolsBtn.setAttribute('aria-expanded', 'false');
      }
    });
    gpsEl.appendChild(up);
    gpsEl.appendChild(trail);
    gpsEl.appendChild(toolsBtn);
    main.insertBefore(gpsEl, main.firstChild);
    return gpsEl;
  }

  // crumbs: [{label, act: fn|null}] (마지막 = 현재 위치)
  function paintGps(crumbs, upAct) {
    var g = ensureGps();
    if (!g) return;
    var trail = g.querySelector('.sf-trail');
    while (trail.firstChild) trail.removeChild(trail.firstChild);
    crumbs.forEach(function (c, i) {
      var li = el('li', 'sf-crumb' + (i === 0 ? ' is-root' : ''));
      var last = i === crumbs.length - 1;
      var b = el('button', 'sf-crumb-btn', c.label);
      b.type = 'button';
      b.setAttribute('data-level', c.level);
      if (last) {
        b.setAttribute('aria-current', 'location');
        li.classList.add('is-current');
      }
      b.addEventListener('click', function () { if (c.act) c.act(); });
      li.appendChild(b);
      trail.appendChild(li);
    });
    g.__up = upAct || null;
    var up = g.querySelector('.sf-up');
    up.disabled = !upAct;
    up.classList.toggle('is-hidden', !upAct);
    // 모바일: 현재 위치(끝)가 보이도록 오른쪽 끝으로
    trail.scrollLeft = trail.scrollWidth;
  }

  function applyMindmapTarget(target) {
    var mm = global.StudyMindmap;
    if (!mm || !target) return;
    if (target.kind === 'part' && typeof mm.openPart === 'function') mm.openPart(target.id);
    else if (target.kind === 'group' && typeof mm.openGroup === 'function') mm.openGroup(target.id);
  }

  function jumpToMindmap(kind, id) {
    pendingMindmapTarget = { kind: kind, id: id };
    if (!curHash()) {
      var t = pendingMindmapTarget;
      pendingMindmapTarget = null;
      applyMindmapTarget(t);
      return;
    }
    go('');
  }

  function actRoot() {
    pendingMindmapTarget = null;
    go('');
    global.setTimeout(function () {
      var mm = global.StudyMindmap;
      if (mm && typeof mm.goUp === 'function') {
        var st = mm.stats ? mm.stats() : null;
        if (st && st.depth > 0) {
          for (var i = 0; i < st.depth; i++) mm.goUp();
        }
      }
    }, 60);
  }
  function actHub(c) { return function () { jumpToMindmap('part', c === 'p2b' ? 'p2' : c); }; }
  function actGroup(g) { return function () { if (g) jumpToMindmap('group', g.id); }; }
  function actSec(sid) {
    return function () {
      if (curHash() === sid) {
        var sec = doc.getElementById(sid);
        if (sec) { setTab(sec, DEFAULT_TAB, true); global.scrollTo(0, 0); }
      } else go(sid);
    };
  }

  function updateGps() {
    var h = curHash();
    var B = doc.body;
    var root = { label: ROOT_LABEL, level: 'root', act: actRoot };
    var m;

    // 구 허브 화면(#hub-p1~p7) 완전 우회 → 마인드맵 해당 대단원(Depth 1)으로 직행
    if ((m = h.match(/^hub-(p\d+b?)$/))) {
      jumpToMindmap('part', m[1] === 'p2b' ? 'p2' : m[1]);
      return;
    }

    if (B.classList.contains('v-qe') && (m = h.match(/^(quiz|exam)-(p\d+b?)$/))) {
      paintGps([root, { label: partLabel(m[2]), level: 'part', act: actHub(m[2]) },
        { label: m[1] === 'quiz' ? '전체 퀴즈' : '전체 연습 문제', level: 'mode', act: function () { go(h); } }], actHub(m[2]));
      return;
    }
    if (B.classList.contains('v-rd')) {
      var sec = doc.getElementById(h);
      if (sec && sec.classList.contains('sec')) {
        var c2 = sec.getAttribute('data-c');
        var grp = findGroupBySec(sec.id);
        var crumbs = [root, { label: partLabel(c2), level: 'part', act: actHub(c2) }];
        if (grp) crumbs.push({ label: grp.name, level: 'group', act: actGroup(grp) });
        crumbs.push({ label: secTitle(sec), level: 'sec', act: actSec(sec.id) });
        paintGps(crumbs, grp ? actGroup(grp) : actHub(c2));
        return;
      }
      if ((m = h.match(/^(?:study-)?(p\d+b?)$/))) {
        paintGps([root, { label: partLabel(m[1]), level: 'part', act: actHub(m[1]) },
          { label: '전체 노트', level: 'mode', act: function () { go(h); } }], actHub(m[1]));
        return;
      }
    }
    paintGps([{ label: ROOT_LABEL, level: 'root', act: actRoot }], null);
  }

  // ------------------------------------------------------------------ ② 소단원 4탭
  function cautionNodes(sec) {
    var out = [];
    var seen = {};
    function push(node) {
      var key = node.textContent.replace(/\s+/g, ' ').trim();
      if (!key || seen[key]) return;
      seen[key] = 1;
      out.push(node);
    }
    [].slice.call(sec.querySelectorAll('.fz.body .li')).forEach(function (li) {
      var b = li.querySelector('b');
      if (b && /주의 포인트/.test(b.textContent)) push(li);
    });
    [].slice.call(sec.querySelectorAll('.fz.tip li')).forEach(function (li) {
      if (/^\s*주의 포인트/.test(li.textContent)) push(li);
    });
    return out;
  }

  function buildVideoPane(sec) {
    var pane = el('div', 'sf-pane sf-pane-video');
    pane.setAttribute('data-pane', 'video');
    pane.appendChild(el('h4', 'sf-pane-hd', '🎬 이해 영상'));
    var slot = el('div', 'sf-video-slot');
    pane.appendChild(slot);
    pane.appendChild(el('p', 'sf-video-empty', '이 소단원의 이해 영상은 준비 중입니다. 아래 주의 포인트부터 먼저 확인해 보세요.'));

    var nodes = cautionNodes(sec);
    if (nodes.length) {
      var box = el('div', 'sf-caution');
      box.appendChild(el('div', 'sf-caution-hd', '주의 포인트'));
      var list = el('div', 'sf-caution-list');
      nodes.forEach(function (n) {
        var c = n.cloneNode(true);
        [].slice.call(c.querySelectorAll('[id]')).forEach(function (x) { x.removeAttribute('id'); });
        var item = el('div', 'sf-caution-item');
        item.appendChild(c);
        list.appendChild(item);
      });
      box.appendChild(list);
      pane.appendChild(box);
    }
    return pane;
  }

  function shuffleCopy(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  }

  function pickGateQuestions(sid) {
    var pool = quizBank[sid] || [];
    if (!pool.length) return [];
    var concepts = shuffleCopy(pool.filter(function (q) { return q.kind === '개념'; }));
    var applied = shuffleCopy(pool.filter(function (q) { return q.kind !== '개념'; }));
    var chosen = [];
    // 개념 2 + 적용 3 비율 우선 선택
    while (chosen.length < 2 && concepts.length) chosen.push(concepts.shift());
    while (chosen.length < GATE_SIZE && applied.length) chosen.push(applied.shift());
    while (chosen.length < GATE_SIZE && concepts.length) chosen.push(concepts.shift());
    return chosen.slice(0, GATE_SIZE);
  }

  function markSectionDone(sec) {
    if (!sec) return;
    var btn = sec.querySelector('.sec-bar .b-done');
    if (btn && !btn.classList.contains('done-on')) {
      try { btn.click(); } catch (e) { /* noop */ }
    }
  }

  function renderGateQuiz(sec) {
    var pane = sec && sec.querySelector('.sf-pane-practice');
    if (!pane) return;
    var body = pane.querySelector('.sf-gate-body');
    var status = pane.querySelector('.sf-gate-status');
    if (!body) return;
    while (body.firstChild) body.removeChild(body.firstChild);

    var sid = sec.id;
    var qs = pickGateQuestions(sid);
    var saved = readGateStore()[sid];

    if (!qs.length) {
      body.appendChild(el('p', 'sf-practice-lead', '연습 문제를 불러오는 중입니다…'));
      return;
    }

    var total = qs.length;
    var state = { answered: 0, correct: 0 };

    function updateStatus() {
      if (!status) return;
      if (state.answered === total) {
        var sc = Math.round((state.correct / total) * 100);
        status.textContent = sc >= GATE_PASS_SCORE ? ('✓ 통과 (' + sc + '점)') : (sc + '점 · 재도전');
        status.className = 'sf-gate-status ' + (sc >= GATE_PASS_SCORE ? 'is-pass' : 'is-fail');
      } else if (saved && saved.passed) {
        status.textContent = '✓ 이전 통과 (최고 ' + saved.best + '점) · ' + state.answered + '/' + total;
        status.className = 'sf-gate-status is-pass';
      } else {
        status.textContent = '진행 ' + state.answered + ' / ' + total;
        status.className = 'sf-gate-status';
      }
    }
    updateStatus();

    var list = el('div', 'sf-gate-list');
    var resultBox = el('div', 'sf-gate-result');
    resultBox.hidden = true;
    var segs = [];
    var progBar = el('div', 'sf-gate-prog');
    progBar.setAttribute('aria-hidden', 'true');
    for (var si = 0; si < total; si++) {
      var seg = el('span', 'sf-gate-seg');
      segs.push(seg);
      progBar.appendChild(seg);
    }
    body.appendChild(progBar);
    var nums = ['①', '②', '③', '④', '⑤'];

    qs.forEach(function (q, idx) {
      var card = el('div', 'sf-gq');
      var top = el('div', 'sf-gq-top');
      top.appendChild(el('span', 'sf-gq-num', 'Q' + (idx + 1)));
      top.appendChild(el('span', 'sf-gq-kind', q.kind || '개념'));
      card.appendChild(top);
      card.appendChild(el('p', 'sf-gq-stem', q.stem));

      if (q.img) {
        var img = el('img', 'sf-gq-img');
        img.src = q.img;
        img.alt = '문제 참고 그림';
        img.loading = 'lazy';
        card.appendChild(img);
      }

      var chWrap = el('div', 'sf-gq-choices');
      var expBox = el('div', 'sf-gq-exp');
      expBox.hidden = true;
      var locked = false;

      (q.choices || []).forEach(function (chText, ci) {
        var btn = el('button', 'sf-gq-ch');
        btn.type = 'button';
        btn.appendChild(el('span', 'sf-gq-ci', String(ci + 1)));
        btn.appendChild(el('span', 'sf-gq-ct', chText));
        btn.addEventListener('click', function () {
          if (locked) return;
          locked = true;
          var isOk = (ci + 1) === q.answer;
          state.answered++;
          if (isOk) state.correct++;
          card.classList.add(isOk ? 'is-ok' : 'is-ng');
          if (segs[idx]) segs[idx].classList.add(isOk ? 'is-ok' : 'is-ng');

          [].slice.call(chWrap.querySelectorAll('.sf-gq-ch')).forEach(function (b, bi) {
            b.disabled = true;
            if (bi + 1 === q.answer) b.classList.add('is-correct');
            else if (bi === ci && !isOk) b.classList.add('is-wrong');
          });

          if (q.exp) {
            expBox.textContent = (isOk ? '✓ 정답 · ' : '✕ 오답 · ') + q.exp;
            expBox.className = 'sf-gq-exp ' + (isOk ? 'is-ok' : 'is-ng');
            expBox.hidden = false;
          }
          updateStatus();
          if (state.answered === total) showResult();
        });
        chWrap.appendChild(btn);
      });

      card.appendChild(chWrap);
      card.appendChild(expBox);
      list.appendChild(card);
    });

    function showResult() {
      var score = Math.round((state.correct / total) * 100);
      var passed = score >= GATE_PASS_SCORE;
      saveGateResult(sid, score, passed);
      if (passed) markSectionDone(sec);

      while (resultBox.firstChild) resultBox.removeChild(resultBox.firstChild);
      resultBox.className = 'sf-gate-result ' + (passed ? 'is-pass' : 'is-fail');
      resultBox.hidden = false;

      resultBox.appendChild(el('div', 'sf-gate-score',
        (passed ? '통과 · ' : '재도전 권장 · ') + score + '점 (' + state.correct + ' / ' + total + ' 정답)'));
      resultBox.appendChild(el('p', 'sf-gate-msg', passed
        ? '80점 통과 기준을 넘었습니다. 다음 단원으로 바로 넘어가세요!'
        : '통과 기준(80점) 미만입니다. 틀린 개념을 영상이나 암기표로 한 번 더 짚고 재도전해 보세요.'));

      var actions = el('div', 'sf-gate-actions');
      if (passed) {
        var ns = nextSection(sec);
        var nextBtn = el('button', 'sf-go is-primary', ns ? ('다음 단원으로 넘어가기 → ' + secTitle(ns)) : '전체 지도로 돌아가기 →');
        nextBtn.type = 'button';
        nextBtn.addEventListener('click', function () { go(ns ? ns.id : ''); });
        actions.appendChild(nextBtn);
      } else {
        var bVid = el('button', 'sf-go is-primary', '01 이해 영상 다시 보기');
        bVid.type = 'button';
        bVid.addEventListener('click', function () { setTab(sec, 'video', true); });
        var bRead = el('button', 'sf-go', '02 개념 읽기');
        bRead.type = 'button';
        bRead.addEventListener('click', function () { setTab(sec, 'read', true); });
        var bMemo = el('button', 'sf-go', '03 이건 외우자 !');
        bMemo.type = 'button';
        bMemo.addEventListener('click', function () { setTab(sec, 'memo', true); });
        actions.appendChild(bVid);
        actions.appendChild(bRead);
        actions.appendChild(bMemo);
      }
      var retryBtn = el('button', 'sf-go', '다시 풀기');
      retryBtn.type = 'button';
      retryBtn.addEventListener('click', function () { renderGateQuiz(sec); });
      actions.appendChild(retryBtn);
      resultBox.appendChild(actions);

      global.setTimeout(function () {
        try { resultBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) { /* noop */ }
      }, 60);
    }

    body.appendChild(list);
    body.appendChild(resultBox);
  }

  function buildPracticePane(sec) {
    var c = sec.getAttribute('data-c');
    var pane = el('div', 'sf-pane sf-pane-practice');
    pane.setAttribute('data-pane', 'practice');

    var hdRow = el('div', 'sf-gate-hd');
    var hdTitle = el('h4', 'sf-pane-hd');
    hdTitle.appendChild(svgIcon('check', 15));
    hdTitle.appendChild(doc.createTextNode(' 연습 문제 · 80점 통과 관문'));
    hdRow.appendChild(hdTitle);
    hdRow.appendChild(el('span', 'sf-gate-status', '진행 0 / 5'));
    pane.appendChild(hdRow);
    pane.appendChild(el('p', 'sf-practice-lead', '이 소단원의 핵심 5문제를 풀어 80점(4/5) 이상이면 다음 단원으로 넘어갑니다.'));

    var body = el('div', 'sf-gate-body');
    pane.appendChild(body);

    // 파트 전체 문제 보조 링크 (하단 슬림)
    var subRow = el('div', 'sf-gate-more');
    subRow.appendChild(el('span', 'sf-gate-more-lbl', partLabel(c) + ' 전체 문제 더 풀기:'));
    var qz = el('a', 'sf-gate-link');
    var qzN = pillCount(c, 'quiz');
    qz.href = '#quiz-' + c;
    qz.textContent = '개념 퀴즈' + (qzN ? ' (' + qzN + ')' : '') + ' →';
    var ex = el('a', 'sf-gate-link');
    var exN = pillCount(c, 'exam');
    ex.href = '#exam-' + c;
    ex.textContent = '적용 문제' + (exN ? ' (' + exN + ')' : '') + ' →';
    subRow.appendChild(qz);
    subRow.appendChild(ex);
    pane.appendChild(subRow);

    if (quizBank[sec.id]) renderGateQuiz(sec);
    return pane;
  }

  function fillBridge(sec) {
    var p = sec.querySelector('.sf-bridge');
    var b = bridges[sec.id];
    if (!p || !b || p.getAttribute('data-ready') === '1') return;
    var text = b.text || '';
    var parts = text.replace(/^🔗\s*앞 단원 연결고리:\s*/, '').split(/\s*→\s*/);
    var bk = el('span', 'sf-bridge-k');
    bk.appendChild(svgIcon('link', 13));
    bk.appendChild(doc.createTextNode(' 앞 단원 연결'));
    p.appendChild(bk);
    p.appendChild(el('span', 'sf-bridge-from', parts[0] || ''));
    if (parts[1]) p.appendChild(el('span', 'sf-bridge-to', '→ ' + parts[1]));
    p.setAttribute('data-ready', '1');
    var mc = p.closest && p.closest('.sf-meta-card');
    if (mc) mc.classList.add('has-content');
  }

  function fillRealworld(sec) {
    var box = sec.querySelector('.sf-ctx');
    var rw = realworld[sec.id];
    if (!box || !rw || box.getAttribute('data-ready') === '1') return;
    if (rw.whereUsed) {
      var use = el('span', 'sf-ctx-use');
      var ck = el('span', 'sf-ctx-k');
      ck.appendChild(svgIcon('bulb', 13));
      ck.appendChild(doc.createTextNode(' 어디에 쓰나'));
      use.appendChild(ck);
      use.appendChild(el('span', 'sf-ctx-v', rw.whereUsed));
      box.appendChild(use);
      var mc = box.closest && box.closest('.sf-meta-card');
      if (mc) mc.classList.add('has-content');
    }
    box.setAttribute('data-ready', '1');
  }

  function readDoneMap() {
    try {
      var raw = JSON.parse(global.localStorage.getItem('srv5') || '{}');
      return (raw && raw.done && typeof raw.done === 'object') ? raw.done : {};
    } catch (e) { return {}; }
  }

  function buildGroupStrip(sec) {
    var grp = findGroupBySec(sec.id);
    if (!grp || !grp.secs || !grp.secs.length) return null;
    var strip = el('div', 'sf-grp-strip');
    strip.setAttribute('aria-label', grp.name + ' 중단원 소단원 이동');
    var hd = el('div', 'sf-grp-hd');
    hd.appendChild(el('span', 'sf-grp-tag', '중단원'));
    hd.appendChild(el('span', 'sf-grp-name', grp.name));
    hd.appendChild(el('span', 'sf-grp-cnt', (grp.secs.indexOf(sec.id) + 1) + ' / ' + grp.secs.length));
    strip.appendChild(hd);

    var row = el('div', 'sf-grp-chips');
    var doneMap = readDoneMap();
    grp.secs.forEach(function (sid, idx) {
      var target = doc.getElementById(sid);
      var title = target ? secTitle(target) : sid;
      var shortT = title.replace(/^\d+-\d+\.\s*/, '').replace(/\s*\([^)]*\)\s*/g, ' ').trim();
      if (shortT.length > 22) shortT = shortT.slice(0, 21) + '…';
      var isNow = sid === sec.id;
      var isDone = !!doneMap[sid];
      var btn = el('button', 'sf-grp-chip' + (isNow ? ' is-now' : '') + (isDone ? ' is-done' : ''));
      btn.type = 'button';
      var code = roomShort(sid);
      btn.setAttribute('data-sid', sid);
      btn.appendChild(el('span', 'sf-grp-step', isDone ? ('✓ ' + code) : code));
      btn.appendChild(el('span', 'sf-grp-lbl', shortT));
      btn.addEventListener('click', function () {
        if (sid === sec.id) { setTab(sec, 'video', true); }
        else { go(sid); }
      });
      row.appendChild(btn);
    });
    strip.appendChild(row);
    return strip;
  }

  function refreshGroupStrip(sec) {
    var strip = sec && sec.querySelector('.sf-grp-strip');
    if (!strip) return;
    var doneMap = readDoneMap();
    [].slice.call(strip.querySelectorAll('.sf-grp-chip')).forEach(function (b, idx) {
      var sid = b.getAttribute('data-sid');
      var isDone = !!doneMap[sid];
      b.classList.toggle('is-done', isDone);
      var st = b.querySelector('.sf-grp-step');
      var code = roomShort(sid);
      if (st) st.textContent = isDone ? ('✓ ' + code) : code;
    });
  }

  function cleanTreeHeading(node) {
    if (!node) return '';
    var clone = node.cloneNode(true);
    [].slice.call(clone.querySelectorAll('.ux-en, .ux-memo-tag, .ux-fold-btn, button')).forEach(function (n) {
      if (n.parentNode) n.parentNode.removeChild(n);
    });
    var s = (clone.textContent || '').replace(/\s+/g, ' ').trim();
    s = s.replace(/\s*[—–]\s*.*$/, '').replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
    return s;
  }

  function extractTreeLeaves(sec) {
    var out = [];
    var seen = {};
    var body = sec.querySelector('.fz.body');
    if (!body) return out;
    function add(hdNode, targetEl) {
      var clean = cleanTreeHeading(hdNode);
      if (!clean || seen[clean] || /이건 외우자|핵심 정리/.test(clean)) return;
      if (clean.length > 26) clean = clean.slice(0, 25) + '…';
      seen[clean] = 1;
      out.push({ title: clean, targetEl: targetEl });
    }
    [].slice.call(body.querySelectorAll('.g:not(.ux-memo)')).forEach(function (g) {
      var techs = [].slice.call(g.querySelectorAll('.ux-tech'));
      if (techs.length) {
        techs.forEach(function (card) {
          var hd = card.querySelector('.ux-tech-hd');
          if (hd) add(hd, card);
        });
      } else {
        var hd = g.querySelector('.g-hd, h4');
        if (hd) add(hd, g);
      }
    });
    return out.slice(0, 12);
  }

  function buildTreeCard(sec, mapBtn) {
    var leaves = extractTreeLeaves(sec);
    var card = el('div', 'sf-tree-card');
    var hd = el('div', 'sf-tree-hd');
    var tt = el('span', 'sf-tree-title');
    tt.appendChild(svgIcon('layers', 13));
    tt.appendChild(doc.createTextNode(' 이 단원 핵심 개념'));
    hd.appendChild(tt);
    if (mapBtn) hd.appendChild(mapBtn);
    card.appendChild(hd);

    if (leaves.length) {
      var r4 = el('div', 'sf-tree-leaves');
      leaves.forEach(function (lf) {
        var btn = el('button', 'sf-tree-leaf', lf.title);
        btn.type = 'button';
        btn.addEventListener('click', function () {
          if (!lf.targetEl) return;
          var grpBox = lf.targetEl.closest && lf.targetEl.closest('.ux-folded');
          if (grpBox) {
            var fb = grpBox.querySelector('.ux-fold-btn');
            if (fb) fb.click();
            else grpBox.classList.remove('ux-folded');
          }
          try { lf.targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
          catch (e) { /* noop */ }
          lf.targetEl.classList.add('sf-leaf-flash');
          global.setTimeout(function () { lf.targetEl.classList.remove('sf-leaf-flash'); }, 1400);
        });
        r4.appendChild(btn);
      });
      card.appendChild(r4);
    }
    return card;
  }

  function fillGroupMemo(sec) {
    var box = sec && sec.querySelector('.sf-gmemo-card');
    if (!box || box.getAttribute('data-ready') === '1') return;
    var grp = findGroupBySec(sec.id);
    var data = grp ? groupMemos[grp.id] : null;
    if (!data || !Array.isArray(data.tables) || !data.tables.length) return;
    while (box.firstChild) box.removeChild(box.firstChild);

    var secs = (grp && Array.isArray(grp.secs)) ? grp.secs : [];
    var idxInGrp = secs.indexOf(sec.id);
    var isFinalRoom = secs.length <= 1 || idxInGrp === secs.length - 1;
    var remainCnt = (!isFinalRoom && idxInGrp >= 0) ? (secs.length - 1 - idxInGrp) : 0;
    var lastSid = secs.length ? secs[secs.length - 1] : sec.id;

    box.classList.toggle('is-folded', !isFinalRoom);

    var top = el('div', 'sf-gmemo-hd');
    var titleWrap = el('div', 'sf-gmemo-hd-main');
    titleWrap.appendChild(el('span', 'sf-gmemo-badge', isFinalRoom ? '복도 완주 통합 비교' : '복도 통합 비교 · 미리보기'));
    titleWrap.appendChild(el('h4', 'sf-gmemo-title', data.title));
    top.appendChild(titleWrap);

    var toggleBtn = el('button', 'sf-gmemo-toggle', isFinalRoom ? '접어 두기 ▴' : '미리 펼쳐 보기 ▾');
    toggleBtn.type = 'button';
    toggleBtn.setAttribute('aria-expanded', isFinalRoom ? 'true' : 'false');
    top.appendChild(toggleBtn);
    box.appendChild(top);

    if (!isFinalRoom) {
      var lockNote = el(
        'p',
        'sf-gmemo-lock-note',
        '아직 배우지 않은 뒤 단원(' + remainCnt + '개 방) 개념이 함께 포함된 복도 통합표라 기본으로 접어 두었습니다. 마지막 방(' + roomShort(lastSid) + ')에서 자동 펼쳐집니다.'
      );
      box.appendChild(lockNote);
    }

    var body = el('div', 'sf-gmemo-body');
    if (data.subtitle) body.appendChild(el('p', 'sf-gmemo-sub', data.subtitle));

    data.tables.forEach(function (tblData) {
      if (tblData.caption) body.appendChild(el('div', 'sf-gmemo-cap', tblData.caption));
      var wrap = el('div', 'sf-gmemo-wrap');
      var tbl = el('table', 'sf-gmemo-tbl');
      var thead = el('thead');
      var trH = el('tr');
      (tblData.headers || []).forEach(function (h) { trH.appendChild(el('th', '', h)); });
      thead.appendChild(trH);
      tbl.appendChild(thead);
      var tbody = el('tbody');
      (tblData.rows || []).forEach(function (row) {
        var tr = el('tr');
        row.forEach(function (cell, ci) {
          tr.appendChild(el(ci === 0 ? 'th' : 'td', ci === 0 ? 'is-key' : '', cell));
        });
        tbody.appendChild(tr);
      });
      tbl.appendChild(tbody);
      wrap.appendChild(tbl);
      body.appendChild(wrap);
    });
    box.appendChild(body);

    toggleBtn.addEventListener('click', function () {
      var folded = !box.classList.contains('is-folded');
      box.classList.toggle('is-folded', folded);
      toggleBtn.setAttribute('aria-expanded', folded ? 'false' : 'true');
      toggleBtn.textContent = folded ? (isFinalRoom ? '다시 펼치기 ▾' : '미리 펼쳐 보기 ▾') : '접어 두기 ▴';
    });

    box.setAttribute('data-ready', '1');
  }

  function ensureSection(sec) {
    if (!sec || sec.getAttribute('data-sf') === '1') return;
    var fused = sec.querySelector('.fused');
    var bar = sec.querySelector('.sec-bar');
    if (!fused || !bar) return;
    sec.setAttribute('data-sf', '1');

    // 중단원 연속 학습 스트립 (해당 중단원의 소단원 칩들)
    var strip = buildGroupStrip(sec);
    if (strip) bar.parentNode.insertBefore(strip, bar.nextSibling);

    // 탭 바
    var nav = el('div', 'sf-tabs');
    nav.setAttribute('role', 'tablist');
    nav.setAttribute('aria-label', '학습 단계');
    TABS.forEach(function (t) {
      var b = el('button', 'sf-tab');
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.setAttribute('data-tab', t.id);
      b.setAttribute('aria-selected', 'false');
      var icoWrap = el('span', 'sf-tab-ico');
      icoWrap.appendChild(svgIcon(t.icon, 14));
      b.appendChild(icoWrap);
      b.appendChild(el('span', 'sf-tab-lbl', t.label));
      b.addEventListener('click', function () { setTab(sec, t.id, true); });
      nav.appendChild(b);
    });
    var afterBar = strip || bar;
    afterBar.parentNode.insertBefore(nav, afterBar.nextSibling);

    // ① 영상 칸
    fused.insertBefore(buildVideoPane(sec), fused.firstChild);

    // ② 단원 구조(마인드맵) 토글 — 핵심 개념 카드 헤더 우측에 슬림 통합
    var mapBtn = el('button', 'sf-map-btn');
    mapBtn.type = 'button';
    mapBtn.setAttribute('aria-expanded', 'false');
    function paintMapBtn(open) {
      while (mapBtn.firstChild) mapBtn.removeChild(mapBtn.firstChild);
      mapBtn.appendChild(svgIcon('map', 13));
      mapBtn.appendChild(doc.createTextNode(open ? ' 구조도 닫기' : ' 구조도'));
    }
    paintMapBtn(false);
    mapBtn.addEventListener('click', function () {
      var open = !sec.classList.contains('sf-map-open');
      sec.classList.toggle('sf-map-open', open);
      mapBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      paintMapBtn(open);
      if (open) {
        global.setTimeout(function () {
          try { global.dispatchEvent(new Event('resize')); } catch (e) { /* noop */ }
        }, 30);
      }
    });

    // ② 핵심 개념 점프 카드 + 통합 컨텍스트/연결고리 카드
    var treeCard = buildTreeCard(sec, mapBtn);
    var metaCard = el('div', 'sf-meta-card');
    var ctx = el('div', 'sf-ctx');
    var bridge = el('p', 'sf-bridge');
    metaCard.appendChild(ctx);
    metaCard.appendChild(bridge);

    var def = fused.querySelector(':scope > .fz.def');
    var firstBody = def || fused.querySelector(':scope > .fz.body');
    fused.insertBefore(treeCard, firstBody);
    fused.insertBefore(metaCard, firstBody);
    fillRealworld(sec);
    fillBridge(sec);
    placeMapBtn(sec);

    // ③ 중단원 통합 동등 비교 암기표 컨테이너 (memo 탭 최상단)
    var gmemo = el('div', 'sf-gmemo-card');
    fused.insertBefore(gmemo, firstBody);
    fillGroupMemo(sec);

    // ③ 핵심 정리 라벨 정리 ("3. (Tip) 핵심 정리" → "3. 핵심 정리")
    var tipHd = fused.querySelector(':scope > .fz.tip > .fz-hd');
    if (tipHd && /Tip/.test(tipHd.textContent)) tipHd.textContent = tipHd.textContent.replace(/\s*\(Tip\)\s*/, ' ').replace(/\s+/g, ' ').trim();

    // ④ 연습 문제 칸
    fused.appendChild(buildPracticePane(sec));

    // 다음 단계 버튼
    var next = el('div', 'sf-next');
    var nb = el('button', 'sf-next-btn');
    nb.type = 'button';
    nb.addEventListener('click', function () { nextStep(sec); });
    next.appendChild(nb);
    fused.appendChild(next);

    adoptShorts(sec);
    watch(sec);
  }

  // 숏츠 카드를 같은 소단원의 영상 칸으로 옮긴다 (숏츠 모듈이 늦게 붙여도 따라감)
  function adoptShorts(sec) {
    var slot = sec.querySelector('.sf-video-slot');
    if (!slot) return;
    [].slice.call(sec.querySelectorAll('.sp-slot, .sp-card')).forEach(function (n) {
      if (slot.contains(n)) return;
      if (n.classList.contains('sp-card') && n.closest('.sp-slot')) return;
      slot.appendChild(n);
    });
    var pane = sec.querySelector('.sf-pane-video');
    if (pane) pane.classList.toggle('has-video', !!slot.querySelector('.sp-card'));
  }

  function watch(sec) {
    if (observers[sec.id] || !global.MutationObserver) return;
    var queued = false;
    var mo = new MutationObserver(function (recs) {
      if (queued) return;
      for (var i = 0; i < recs.length; i++) {
        var added = recs[i].addedNodes;
        for (var j = 0; j < added.length; j++) {
          var n = added[j];
          if (n.nodeType !== 1) continue;
          if ((n.matches && n.matches('.sp-slot, .sp-card, .mm-sec-wrap')) ||
              (n.querySelector && n.querySelector('.sp-slot, .sp-card'))) {
            queued = true;
            global.requestAnimationFrame(function () {
              queued = false;
              adoptShorts(sec);
              placeMapBtn(sec);
            });
            return;
          }
        }
      }
    });
    mo.observe(sec, { childList: true, subtree: true });
    observers[sec.id] = mo;
  }

  // 마인드맵이 나중에 붙으면 토글 버튼을 노출한다 (위치는 .sf-tree-hd 우측 고정)
  function placeMapBtn(sec) {
    var btn = sec.querySelector('.sf-map-btn');
    var wrap = sec.querySelector('.mm-sec-wrap');
    if (btn) btn.hidden = !wrap;
  }

  function tabIndex(id) {
    for (var i = 0; i < TABS.length; i++) if (TABS[i].id === id) return i;
    return 1;
  }

  function nextSection(sec) {
    var all = sections();
    var i = all.indexOf(sec);
    return i >= 0 && i < all.length - 1 ? all[i + 1] : null;
  }

  function setTab(sec, id, scroll) {
    if (!sec) return;
    ensureSection(sec);
    if (tabIndex(id) < 0) id = DEFAULT_TAB;
    secTab[sec.id] = id;
    sec.setAttribute('data-sf-tab', id);
    [].slice.call(sec.querySelectorAll('.sf-tab')).forEach(function (b) {
      var on = b.getAttribute('data-tab') === id;
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.classList.toggle('is-on', on);
      b.tabIndex = on ? 0 : -1;
    });
    var nb = sec.querySelector('.sf-next-btn');
    if (nb) {
      var i = tabIndex(id);
      if (i < TABS.length - 1) {
        var t = TABS[i + 1];
        nb.textContent = '다음 단계 → ' + t.label;
      } else {
        var ns = nextSection(sec);
        nb.textContent = ns ? '다음 소단원 → ' + secTitle(ns) : '목차로 돌아가기 →';
      }
    }
    if (id === 'video') adoptShorts(sec);
    if (id !== 'video') pauseVideos(sec);
    if (id === 'read') placeMapBtn(sec);
    if (id === 'memo') fillGroupMemo(sec);
    refreshGroupStrip(sec);
    if (id === 'practice') {
      var gb = sec.querySelector('.sf-gate-body');
      if (gb && !gb.querySelector('.sf-gq') && quizBank[sec.id]) renderGateQuiz(sec);
    }
    if (scroll) {
      var nav = sec.querySelector('.sf-tabs');
      var top = (nav || sec).getBoundingClientRect().top + global.pageYOffset - stickyOffset() - 8;
      if (global.pageYOffset > top) global.scrollTo(0, Math.max(0, top));
    }
  }

  function pauseVideos(sec) {
    [].slice.call(sec.querySelectorAll('.sf-pane-video video')).forEach(function (v) {
      try { if (!v.paused) v.pause(); } catch (e) { /* noop */ }
    });
  }

  function nextStep(sec) {
    var i = tabIndex(secTab[sec.id] || DEFAULT_TAB);
    if (i < TABS.length - 1) { setTab(sec, TABS[i + 1].id, true); return; }
    var ns = nextSection(sec);
    go(ns ? ns.id : '');
  }

  function stickyOffset() {
    var g = doc.querySelector('.sf-gps');
    var top = parseFloat(getComputedStyle(doc.documentElement).getPropertyValue('--sf-top')) || 0;
    var tabs = doc.querySelector('section.sec.on .sf-tabs');
    var tabH = tabs && getComputedStyle(tabs).position === 'sticky' ? tabs.offsetHeight : 0;
    return top + (g ? g.offsetHeight : 0) + tabH;
  }

  function syncTop() {
    var sb = doc.getElementById('subj-bar');
    var bottom = 0;
    if (sb) {
      var sr = sb.getBoundingClientRect();
      if (sr.height) bottom = Math.max(0, sr.bottom);
    }
    if (!bottom) {
      var header = doc.querySelector('header');
      if (header) {
        var hs = getComputedStyle(header);
        var r = header.getBoundingClientRect();
        if (hs.display !== 'none' && hs.position === 'fixed' && r.height) {
          bottom = Math.max(0, r.bottom);
        }
      }
    }
    doc.documentElement.style.setProperty('--sf-top', Math.round(bottom) + 'px');
    var gps = doc.querySelector('.sf-gps');
    if (gps && gps.offsetHeight > 0) {
      doc.documentElement.style.setProperty('--sf-gps-h', Math.round(gps.offsetHeight) + 'px');
    }
  }

  // ------------------------------------------------------------------ 라우팅 연동
  function render() {
    syncTop();
    var h = curHash();
    // 구 허브 화면(#hub-p1~p7) 요청 시 즉시 마인드맵 대단원으로 우회
    var hm = h.match(/^hub-(p\d+b?)$/);
    if (hm) {
      jumpToMindmap('part', hm[1] === 'p2b' ? 'p2' : hm[1]);
      return;
    }
    if (doc.body.classList.contains('v-toc') && pendingMindmapTarget) {
      var pt = pendingMindmapTarget;
      pendingMindmapTarget = null;
      global.setTimeout(function () { applyMindmapTarget(pt); }, 60);
    }
    var on = [].slice.call(doc.querySelectorAll('section.sec.on'));
    on.forEach(function (sec) { setTab(sec, DEFAULT_TAB, false); });
    updateGps();
    syncTop();
    // 단일 소단원 화면에서 브라우저 해시 앵커 스크롤이 GPS 바 아래로 파고드는 현상 방지
    if (doc.body.classList.contains('v-rd') && doc.body.classList.contains('one') && on.length === 1) {
      global.requestAnimationFrame(function () {
        if (global.pageYOffset > 0 && global.pageYOffset < 260) {
          global.scrollTo(0, 0);
        }
      });
    }
  }

  function onHash() {
    // 앱 route() → 다른 모듈(setTimeout 0) 다음에 실행
    global.setTimeout(render, 0);
  }

  function loadBridges() {
    if (global.STUDY_BRIDGES && typeof global.STUDY_BRIDGES === 'object') {
      bridges = global.STUDY_BRIDGES;
      sections().forEach(fillBridge);
      return;
    }
    if (!global.fetch) return;
    global.fetch(BRIDGE_URL, { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : {}; })
      .then(function (data) {
        bridges = data || {};
        sections().forEach(fillBridge);
      })
      .catch(function () { /* 연결고리 없이도 동작 */ });
  }

  function loadRealworld() {
    if (global.STUDY_REALWORLD && typeof global.STUDY_REALWORLD === 'object') {
      realworld = global.STUDY_REALWORLD;
      sections().forEach(fillRealworld);
      return;
    }
    if (!global.fetch) return;
    global.fetch(REALWORLD_URL, { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : {}; })
      .then(function (data) {
        realworld = data || {};
        sections().forEach(fillRealworld);
      })
      .catch(function () { /* 실무 용도 없이도 동작 */ });
  }

  function loadQuizBank() {
    if (!global.fetch) return;
    global.fetch(QUIZ_BANK_URL, { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : {}; })
      .then(function (data) {
        quizBank = data || {};
        [].slice.call(doc.querySelectorAll('section.sec[data-sf="1"]')).forEach(function (sec) {
          var gb = sec.querySelector('.sf-gate-body');
          if (gb && !gb.querySelector('.sf-gq') && quizBank[sec.id]) renderGateQuiz(sec);
        });
      })
      .catch(function () { /* 문제 은행 없이도 폴백 링크 동작 */ });
  }

  function loadGroupMemos() {
    if (!global.fetch) return;
    global.fetch(GROUP_MEMO_URL, { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : {}; })
      .then(function (data) {
        groupMemos = data || {};
        [].slice.call(doc.querySelectorAll('section.sec[data-sf="1"]')).forEach(fillGroupMemo);
      })
      .catch(function () { /* 비교표 없이도 기존 암기표 동작 */ });
  }

  var started = false;
  function init() {
    if (started || !doc.querySelector('section.sec')) return;
    started = true;
    doc.body.classList.add('sf-on');
    ensureGps();
    loadBridges();
    loadRealworld();
    loadQuizBank();
    loadGroupMemos();
    global.addEventListener('hashchange', onHash);
    var rt = null;
    global.addEventListener('resize', function () {
      if (rt) global.clearTimeout(rt);
      rt = global.setTimeout(syncTop, 120);
    });
    render();
    // 글자 크기(A-/A+) 버튼 등으로 헤더 높이가 바뀌는 경우
    global.setTimeout(syncTop, 400);
  }

  global.StudyFocus = {
    version: VERSION,
    setTab: function (sid, id) { setTab(doc.getElementById(sid), id, true); },
    currentTab: function (sid) { return secTab[sid] || null; },
    jumpToMindmap: jumpToMindmap,
    refresh: render,
    bridges: function () { return bridges; }
  };

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
