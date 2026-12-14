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
  var pendingTabOnHash = null;     // { sid: string, tab: string }
  var secTab = {};                 // sid → 현재 탭 (소단원 이동 시 기본 탭으로 초기화)
  var secConceptTab = {};          // sid → 마지막 개념 탭 ('video' | 'read')
  var CONCEPT_TABS = [
    { id: 'video', num: '01', icon: 'play', label: '이해 영상' },
    { id: 'read', num: '02', icon: 'book', label: '개념 읽기' }
  ];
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

  function allGroups() {
    var out = [];
    taxonomy().forEach(function (p) {
      (p.groups || []).forEach(function (g) { out.push(g); });
    });
    return out;
  }

  function nextGroupOf(grp) {
    if (!grp) return null;
    var gs = allGroups();
    for (var i = 0; i < gs.length - 1; i++) {
      if (gs[i].id === grp.id) return gs[i + 1];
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
        var curT = secTab[sec.id] || sec.getAttribute('data-sf-tab') || DEFAULT_TAB;
        var crumbs = [root, { label: partLabel(c2), level: 'part', act: actHub(c2) }];
        if (grp) {
          crumbs.push({
            label: grp.name,
            level: 'group',
            act: (curT === 'memo' || curT === 'practice')
              ? function () {
                  var firstId = grp.secs[0];
                  if (firstId === sec.id) setTab(sec, DEFAULT_TAB, true);
                  else go(firstId);
                }
              : actGroup(grp)
          });
        }
        if (curT === 'memo') {
          crumbs.push({ label: '★ 이건 외우자 !', level: 'sec', act: function () { setTab(sec, 'memo', true); } });
        } else if (curT === 'practice') {
          crumbs.push({ label: '☑ 연습 문제', level: 'sec', act: function () { setTab(sec, 'practice', true); } });
        } else {
          crumbs.push({ label: secTitle(sec), level: 'sec', act: actSec(sec.id) });
        }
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

  function pickForSection(sid, limit) {
    var pool = quizBank[sid] || [];
    if (!pool.length) return [];
    var concepts = shuffleCopy(pool.filter(function (q) { return q.kind === '개념'; }));
    var applied = shuffleCopy(pool.filter(function (q) { return q.kind !== '개념'; }));
    var chosen = [];
    if (concepts.length) chosen.push(concepts.shift());
    while (chosen.length < limit && applied.length) chosen.push(applied.shift());
    while (chosen.length < limit && concepts.length) chosen.push(concepts.shift());
    return chosen.slice(0, limit);
  }

  function pickGroupGateQuestions(grp, fallbackSid) {
    var sids = (grp && grp.secs && grp.secs.length) ? grp.secs : [fallbackSid];
    var perSec = sids.length <= 2 ? 3 : 2;
    var out = [];
    sids.forEach(function (sid) {
      var tSec = doc.getElementById(sid);
      var rLbl = roomShort(sid) + ' ' + (tSec ? secTitle(tSec) : sid);
      pickForSection(sid, perSec).forEach(function (q) {
        var copy = {};
        Object.keys(q).forEach(function (k) { copy[k] = q[k]; });
        copy._sid = sid;
        copy._roomLabel = rLbl;
        out.push(copy);
      });
    });
    return out;
  }

  function markSectionDone(sec) {
    if (!sec) return;
    var btn = sec.querySelector('.sec-bar .b-done');
    if (btn && !btn.classList.contains('done-on')) {
      try { btn.click(); } catch (e) { /* noop */ }
    }
  }

  function markGroupDone(grp, fallbackSec) {
    if (grp && grp.secs && grp.secs.length) {
      grp.secs.forEach(function (sid) { markSectionDone(doc.getElementById(sid)); });
    } else if (fallbackSec) {
      markSectionDone(fallbackSec);
    }
  }

  function renderGateQuiz(sec) {
    var pane = sec && sec.querySelector('.sf-pane-practice');
    if (!pane) return;
    var body = pane.querySelector('.sf-gate-body');
    var status = pane.querySelector('.sf-gate-status');
    var lead = pane.querySelector('.sf-practice-lead');
    var hdTxt = pane.querySelector('.sf-pane-hd-txt');
    if (!body) return;
    while (body.firstChild) body.removeChild(body.firstChild);

    var grp = findGroupBySec(sec.id);
    var gateKey = grp ? grp.id : sec.id;
    var qs = pickGroupGateQuestions(grp, sec.id);
    var saved = readGateStore()[gateKey];

    if (hdTxt && grp) {
      hdTxt.textContent = ' ' + grp.name + ' — 중단원 연습 문제';
    }
    if (lead && grp && grp.secs.length) {
      var passMin = Math.ceil(qs.length * (GATE_PASS_SCORE / 100));
      lead.textContent =
        roomShort(grp.secs[0]) + ' ~ ' + roomShort(grp.secs[grp.secs.length - 1]) +
        ' (' + grp.secs.length + '개 소단원) 핵심 ' + (qs.length || 6) +
        '문제를 풀어 80점(' + (passMin || 5) + '문제) 이상이면 이 중단원을 완주하고 다음 중단원으로 넘어갑니다.';
    }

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

  var STEM_ITEM_RE = /^((?:[가-하]\.|[ㄱ-ㅎ]\.|\([가-하]\)|\([A-Za-z]\)|[①-⑮]|[㉠-㉤](?=\s)|[0-9]+\.|[A-Za-z]\.|[•·▪◦\-]))\s*(.+)$/;
  var STEM_SUBHD_RE = /^(?:<보기(?:\s*\d+)?>|\[보기(?:\s*\d+)?\]|제\d+조(?:의\d+)?(?:\([^)]*\))?)$/;
  var STEM_LEGEND_RE = /^(?:[㉠-㉤](?:\s*[-·,]?\s*[㉠-㉤])+|\([가-하]\)(?:\s*[-·,]?\s*\([가-하]\))+|[가-하](?:\s+[가-하]){1,4}|(?:공개키|개인키)=.+)$/;

  function splitInlineBlanks(str) {
    return str.replace(/([.?!])\s+(?=\(\s*[가-하㉠-㉤]\s*\))/g, '$1\n').split('\n');
  }

  function normalizeStemLines(rawStem) {
    var raw = String(rawStem || '').replace(/\r\n?/g, '\n').split('\n');
    var merged = [];
    for (var i = 0; i < raw.length; i++) {
      var line = raw[i].trim();
      if (!line) continue;
      if (!merged.length) {
        merged.push(line);
        continue;
      }
      var prev = merged[merged.length - 1];
      var isHardNew = STEM_ITEM_RE.test(line) || STEM_SUBHD_RE.test(line) || STEM_LEGEND_RE.test(line) || /^\(단[,:\s]/.test(line) || (STEM_ITEM_RE.test(prev) && /\?/.test(line)) || STEM_SUBHD_RE.test(prev);
      var openParens = (prev.match(/\(/g) || []).length - (prev.match(/\)/g) || []).length;
      var prevEnded = openParens <= 0 && (/[?.!)」』>]$/.test(prev) || /(?:것은\?|다\.|함|음|요|까\?)$/.test(prev));
      if (!isHardNew && !prevEnded) {
        merged[merged.length - 1] = prev + ' ' + line;
      } else {
        merged.push(line);
      }
    }

    var expanded = [];
    for (var j = 0; j < merged.length; j++) {
      var cur = merged[j];
      if (j > 0) {
        var trailLegend = cur.match(/^(.+[.?!])\s+([가-하](?:\s+[가-하]){1,4}|[㉠-㉤](?:\s+[㉠-㉤]){1,4})$/);
        if (trailLegend) {
          var partsA = splitInlineBlanks(trailLegend[1].trim());
          for (var pa = 0; pa < partsA.length; pa++) expanded.push(partsA[pa].trim());
          expanded.push(trailLegend[2].trim());
          continue;
        }
        if (/\(\s*[가-하㉠-㉤]\s*\)/.test(cur)) {
          var partsB = splitInlineBlanks(cur);
          if (partsB.length > 1) {
            for (var pb = 0; pb < partsB.length; pb++) expanded.push(partsB[pb].trim());
            continue;
          }
        }
        if (/^[㉠-㉤]\s/.test(cur) && /\s{2,}[㉠-㉤]\s/.test(cur)) {
          var partsC = cur.split(/\s{2,}(?=[㉠-㉤]\s)/);
          for (var pc = 0; pc < partsC.length; pc++) expanded.push(partsC[pc].trim());
          continue;
        }
      }
      expanded.push(cur);
    }
    return expanded;
  }

  function formatLegend(legend) {
    if (legend.indexOf('=') >= 0) return legend;
    if (legend.indexOf('-') >= 0) return '순서: ' + legend;
    return '순서: ' + legend.split(/\s+/).join('  ·  ');
  }

  function buildQuizStem(rawStem) {
    var wrap = el('div', 'sf-gq-stem');
    var lines = normalizeStemLines(rawStem);
    if (!lines.length) return wrap;

    if (lines.length === 1) {
      wrap.appendChild(el('p', 'sf-gq-lead', lines[0]));
      return wrap;
    }

    wrap.appendChild(el('p', 'sf-gq-lead', lines[0]));

    var rest = lines.slice(1);
    var legend = null;
    var tailQ = null;

    if (rest.length && STEM_LEGEND_RE.test(rest[rest.length - 1])) {
      legend = rest.pop();
    }
    if (rest.length > 1 && !STEM_ITEM_RE.test(rest[rest.length - 1]) && !STEM_SUBHD_RE.test(rest[rest.length - 1]) && /\?/.test(rest[rest.length - 1])) {
      tailQ = rest.pop();
    }

    if (rest.length) {
      var box = el('div', 'sf-gq-box');
      for (var i = 0; i < rest.length; i++) {
        var line = rest[i];
        if (STEM_SUBHD_RE.test(line)) {
          box.appendChild(el('div', 'sf-gq-subhd', line));
          continue;
        }
        var m = line.match(STEM_ITEM_RE);
        if (m) {
          var row = el('div', 'sf-gq-item');
          row.appendChild(el('span', 'sf-gq-mk', m[1]));
          row.appendChild(el('span', 'sf-gq-tx', m[2]));
          box.appendChild(row);
        } else {
          box.appendChild(el('p', 'sf-gq-line', line));
        }
      }
      wrap.appendChild(box);
    }

    if (tailQ) {
      wrap.appendChild(el('p', 'sf-gq-tail', tailQ));
    }
    if (legend) {
      wrap.appendChild(el('div', 'sf-gq-legend', formatLegend(legend)));
    }
    return wrap;
  }

    qs.forEach(function (q, idx) {
      var card = el('div', 'sf-gq');
      var top = el('div', 'sf-gq-top');
      top.appendChild(el('span', 'sf-gq-num', 'Q' + (idx + 1)));
      if (q._roomLabel) top.appendChild(el('span', 'sf-gq-room', q._roomLabel));
      top.appendChild(el('span', 'sf-gq-kind', q.kind || '개념'));
      card.appendChild(top);
      card.appendChild(buildQuizStem(q.stem));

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
      saveGateResult(gateKey, score, passed);
      if (grp && grp.secs) {
        grp.secs.forEach(function (s) { saveGateResult(s, score, passed); });
      }
      if (passed) {
        markGroupDone(grp, sec);
        refreshCourseNav(sec);
      }

      while (resultBox.firstChild) resultBox.removeChild(resultBox.firstChild);
      resultBox.className = 'sf-gate-result ' + (passed ? 'is-pass' : 'is-fail');
      resultBox.hidden = false;

      resultBox.appendChild(el('div', 'sf-gate-score',
        (passed ? '중단원 완주 통과 · ' : '재도전 권장 · ') + score + '점 (' + state.correct + ' / ' + total + ' 정답)'));
      resultBox.appendChild(el('p', 'sf-gate-msg', passed
        ? '80점 통과 기준을 넘었습니다! 이 중단원의 모든 소단원이 외움(✓) 완료 처리되었습니다.'
        : '통과 기준(80점) 미만입니다. ★ 이건 외우자 ! 통합표에서 헷갈린 개념을 한 번 더 확인하고 재도전해 보세요.'));

      var actions = el('div', 'sf-gate-actions');
      if (passed) {
        var nGrp = nextGroupOf(grp);
        var nFirstSid = (nGrp && nGrp.secs && nGrp.secs[0]) ? nGrp.secs[0] : null;
        var nextBtn = el(
          'button',
          'sf-go is-primary',
          nFirstSid ? ('다음 중단원으로 넘어가기 → ' + nGrp.name + ' (' + roomShort(nFirstSid) + ')') : '전체 지도로 돌아가기 →'
        );
        nextBtn.type = 'button';
        nextBtn.addEventListener('click', function () { go(nFirstSid || ''); });
        actions.appendChild(nextBtn);
      } else {
        var bMemo = el('button', 'sf-go is-primary', '★ 이건 외우자 ! 다시 보기');
        bMemo.type = 'button';
        bMemo.addEventListener('click', function () { setTab(sec, 'memo', true); });
        var firstSid = (grp && grp.secs && grp.secs[0]) ? grp.secs[0] : sec.id;
        var bRead = el('button', 'sf-go', roomShort(firstSid) + ' 첫 개념부터 다시 보기');
        bRead.type = 'button';
        bRead.addEventListener('click', function () {
          if (firstSid === sec.id) setTab(sec, 'read', true);
          else { pendingTabOnHash = { sid: firstSid, tab: 'read' }; go(firstSid); }
        });
        actions.appendChild(bMemo);
        actions.appendChild(bRead);
      }
      var retryBtn = el('button', 'sf-go', '새 문제로 다시 풀기');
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
    var grp = findGroupBySec(sec.id);
    var pane = el('div', 'sf-pane sf-pane-practice');
    pane.setAttribute('data-pane', 'practice');

    var hdRow = el('div', 'sf-gate-hd');
    var hdTitle = el('h4', 'sf-pane-hd');
    hdTitle.appendChild(svgIcon('check', 15));
    hdTitle.appendChild(el('span', 'sf-pane-hd-txt', ' ' + (grp ? grp.name + ' — 중단원 연습 문제' : '연습 문제 · 80점 통과 관문')));
    hdRow.appendChild(hdTitle);
    hdRow.appendChild(el('span', 'sf-gate-status', '진행 0 / 6'));
    pane.appendChild(hdRow);
    pane.appendChild(el('p', 'sf-practice-lead', '이 중단원의 핵심 문제를 풀어 80점 이상이면 다음 중단원으로 넘어갑니다.'));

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

  function buildCourseNav(sec) {
    var grp = findGroupBySec(sec.id);
    if (!grp || !grp.secs || !grp.secs.length) return null;
    var nav = el('div', 'sf-course-nav');
    nav.setAttribute('aria-label', grp.name + ' 중단원 학습 코스');
    nav.setAttribute('data-cnt', String(grp.secs.length));

    var row = el('div', 'sf-grp-chips');
    var doneMap = readDoneMap();
    grp.secs.forEach(function (sid) {
      var target = doc.getElementById(sid);
      var title = target ? secTitle(target) : sid;
      var shortT = title.replace(/^\d+-\d+\.\s*/, '').replace(/\s*\([^)]*\)\s*/g, ' ').trim();
      if (shortT.length > 20) shortT = shortT.slice(0, 19) + '…';
      var isNow = sid === sec.id;
      var isDone = !!doneMap[sid];
      var btn = el('button', 'sf-grp-chip' + (isNow ? ' is-now' : '') + (isDone ? ' is-done' : ''));
      btn.type = 'button';
      if (isNow) btn.setAttribute('aria-current', 'step');
      var code = roomShort(sid);
      btn.setAttribute('data-sid', sid);
      btn.appendChild(el('span', 'sf-grp-step', isDone ? ('✓ ' + code) : code));
      btn.appendChild(el('span', 'sf-grp-lbl', shortT));
      btn.addEventListener('click', function () {
        if (sid === sec.id) {
          var cur = secTab[sec.id] || DEFAULT_TAB;
          var targetTab = (cur === 'memo' || cur === 'practice')
            ? (secConceptTab[sec.id] || DEFAULT_TAB)
            : cur;
          setTab(sec, targetTab, true);
        } else {
          go(sid);
        }
      });
      row.appendChild(btn);
    });
    nav.appendChild(row);

    var sep = el('span', 'sf-course-sep', '›');
    sep.setAttribute('aria-hidden', 'true');
    nav.appendChild(sep);

    var wrap = el('div', 'sf-course-wrap');
    wrap.setAttribute('role', 'group');
    wrap.setAttribute('aria-label', grp.name + ' 중단원 마무리');

    var memoBtn = el('button', 'sf-wrap-btn is-memo');
    memoBtn.type = 'button';
    memoBtn.setAttribute('data-tab', 'memo');
    var mIco = el('span', 'sf-wrap-ico');
    mIco.appendChild(svgIcon('star', 13));
    memoBtn.appendChild(mIco);
    memoBtn.appendChild(el('span', 'sf-wrap-lbl', '이건 외우자 !'));
    memoBtn.addEventListener('click', function () { setTab(sec, 'memo', true); });
    wrap.appendChild(memoBtn);

    var gateRec = readGateStore()[grp.id];
    var isPassed = !!(gateRec && gateRec.passed);
    var pracBtn = el('button', 'sf-wrap-btn is-practice' + (isPassed ? ' is-done' : ''));
    pracBtn.type = 'button';
    pracBtn.setAttribute('data-tab', 'practice');
    var pIco = el('span', 'sf-wrap-ico');
    pIco.appendChild(svgIcon('check', 13));
    pracBtn.appendChild(pIco);
    pracBtn.appendChild(el('span', 'sf-wrap-lbl', isPassed ? '연습 문제 ✓' : '연습 문제'));
    pracBtn.addEventListener('click', function () { setTab(sec, 'practice', true); });
    wrap.appendChild(pracBtn);

    nav.appendChild(wrap);
    return nav;
  }

  function refreshCourseNav(sec) {
    var nav = sec && sec.querySelector('.sf-course-nav');
    if (!nav) return;
    var curTab = secTab[sec.id] || DEFAULT_TAB;
    var isConcept = (curTab === 'video' || curTab === 'read');
    var doneMap = readDoneMap();
    var grp = findGroupBySec(sec.id);
    var gateRec = grp ? readGateStore()[grp.id] : null;
    var isPassed = !!(gateRec && gateRec.passed);

    [].slice.call(nav.querySelectorAll('.sf-grp-chip')).forEach(function (b) {
      var sid = b.getAttribute('data-sid');
      var isDone = !!doneMap[sid];
      var isNow = isConcept && sid === sec.id;
      b.classList.toggle('is-done', isDone);
      b.classList.toggle('is-now', isNow);
      if (isNow) b.setAttribute('aria-current', 'step');
      else b.removeAttribute('aria-current');
      var st = b.querySelector('.sf-grp-step');
      var code = roomShort(sid);
      if (st) st.textContent = isDone ? ('✓ ' + code) : code;
    });

    var memoBtn = nav.querySelector('.sf-wrap-btn[data-tab="memo"]');
    if (memoBtn) {
      var onM = curTab === 'memo';
      memoBtn.classList.toggle('is-now', onM);
      if (onM) memoBtn.setAttribute('aria-current', 'step');
      else memoBtn.removeAttribute('aria-current');
    }

    var pracBtn = nav.querySelector('.sf-wrap-btn[data-tab="practice"]');
    if (pracBtn) {
      var onP = curTab === 'practice';
      pracBtn.classList.toggle('is-now', onP);
      pracBtn.classList.toggle('is-done', isPassed);
      if (onP) pracBtn.setAttribute('aria-current', 'step');
      else pracBtn.removeAttribute('aria-current');
      var pLbl = pracBtn.querySelector('.sf-wrap-lbl');
      if (pLbl) pLbl.textContent = isPassed ? '연습 문제 ✓' : '연습 문제';
    }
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

  function focusTableColumnInMemo(th) {
    var table = th && th.closest ? th.closest('table') : null;
    if (!table || !th.parentNode) return;
    var tr = th.parentNode;
    var idx = [].indexOf.call(tr.children, th);
    if (idx <= 0) {
      table.removeAttribute('data-ux-col');
      [].slice.call(table.querySelectorAll('.ux-dimcol, .ux-focuscol')).forEach(function (c) {
        c.classList.remove('ux-dimcol', 'ux-focuscol');
      });
      return;
    }
    var same = table.getAttribute('data-ux-col') === String(idx);
    [].slice.call(table.querySelectorAll('tr')).forEach(function (row) {
      [].slice.call(row.children).forEach(function (cell, j) {
        cell.classList.toggle('ux-dimcol', !same && j > 0 && j !== idx);
        cell.classList.toggle('ux-focuscol', !same && j === idx);
      });
    });
    if (same) table.removeAttribute('data-ux-col');
    else table.setAttribute('data-ux-col', String(idx));
  }

  function syncGroupMemoClozeUI(pane) {
    if (!pane) return;
    var on = pane.classList.contains('ux-cloze');
    var marks = pane.querySelectorAll('mark');
    var rev = pane.querySelectorAll('mark.ux-rev').length;
    var total = marks.length;
    var btn = pane.querySelector('.sf-gm-cloze-btn');
    var stat = pane.querySelector('.sf-gm-cloze-stat');
    var reset = pane.querySelector('.sf-gm-cloze-reset');
    if (btn) {
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.textContent = on ? '🧠 빈칸 가리기 ON (모두 보기)' : '🧠 핵심 빈칸 가리기';
    }
    if (stat) {
      stat.textContent = on
        ? ('확인 ' + rev + ' / ' + total)
        : ('핵심 빈칸 ' + total + '개');
    }
    if (reset) {
      reset.hidden = !(on && rev > 0);
    }
  }

  function cloneCleanWithTooltips(origNode) {
    var origAnchors = origNode.querySelectorAll('.ex-a');
    var clone = origNode.cloneNode(true);
    var cloneAnchors = clone.querySelectorAll('.ex-a');
    for (var i = 0; i < origAnchors.length && i < cloneAnchors.length; i++) {
      if (origAnchors[i].__ex) cloneAnchors[i].__ex = origAnchors[i].__ex;
      if (origAnchors[i].__srcSec) cloneAnchors[i].__srcSec = origAnchors[i].__srcSec;
      if (origAnchors[i].__srcPath) cloneAnchors[i].__srcPath = origAnchors[i].__srcPath;
    }
    if (clone.hasAttribute && clone.hasAttribute('id')) clone.removeAttribute('id');
    [].slice.call(clone.querySelectorAll('[id]')).forEach(function (n) { n.removeAttribute('id'); });
    [].slice.call(clone.querySelectorAll('.ux-fold-btn, .ux-cloze-btn, .ex')).forEach(function (n) {
      if (n.parentNode) n.parentNode.removeChild(n);
    });
    clone.classList.remove('ux-folded', 'ux-cloze', 'ux-hide');
    [].slice.call(clone.querySelectorAll('.ux-folded, .ux-cloze, .ux-hide')).forEach(function (n) {
      n.classList.remove('ux-folded', 'ux-cloze', 'ux-hide');
    });
    [].slice.call(clone.querySelectorAll('mark.ux-rev')).forEach(function (m) {
      m.classList.remove('ux-rev');
    });
    return clone;
  }

  function buildGroupMemoPane() {
    var pane = el('div', 'sf-pane sf-pane-gmemo');
    pane.setAttribute('data-pane', 'memo');
    pane.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var th = t.closest('table th');
      if (th && pane.contains(th)) focusTableColumnInMemo(th);
    });
    return pane;
  }

  function clearGroupMemoPane(sec) {
    var pane = sec && sec.querySelector('.sf-pane-gmemo');
    if (!pane) return;
    pane.classList.remove('ux-cloze');
    pane.removeAttribute('data-rendered');
    while (pane.firstChild) pane.removeChild(pane.firstChild);
  }

  function renderGroupMemoPane(sec) {
    var pane = sec && sec.querySelector('.sf-pane-gmemo');
    if (!pane) return;
    clearGroupMemoPane(sec);

    var grp = findGroupBySec(sec.id) || { id: sec.id, name: secTitle(sec), secs: [sec.id] };
    var firstCode = roomShort(grp.secs[0]);
    var lastCode = roomShort(grp.secs[grp.secs.length - 1]);
    var rangeLabel = grp.secs.length > 1
      ? (firstCode + ' ~ ' + lastCode + ' (' + grp.secs.length + '개 소단원)')
      : firstCode;

    // 1) 상단 헤더 + 중단원 전체 빈칸 인출 바 + 빠른 섹션 점프
    var head = el('div', 'sf-gm-head');
    var topRow = el('div', 'sf-gm-top');
    topRow.appendChild(el('span', 'sf-gmemo-badge', '★ 중단원 총정리'));
    topRow.appendChild(el('h3', 'sf-gm-main-title', grp.name + ' — 이건 외우자 !'));
    head.appendChild(topRow);
    head.appendChild(el('p', 'sf-gm-lead',
      rangeLabel + '에서 학습한 개념의 통합 비교표와 단원별 핵심 암기표를 한곳에서 정리합니다.'));

    var clozeBar = el('div', 'sf-gm-cloze-bar');
    var clozeLeft = el('div', 'sf-gm-cloze-left');
    var clozeBtn = el('button', 'sf-gm-cloze-btn', '🧠 핵심 빈칸 가리기');
    clozeBtn.type = 'button';
    clozeBtn.setAttribute('aria-pressed', 'false');
    var clozeStat = el('span', 'sf-gm-cloze-stat', '');
    var clozeReset = el('button', 'sf-gm-cloze-reset', '↺ 다시 가리기');
    clozeReset.type = 'button';
    clozeReset.hidden = true;

    clozeBtn.addEventListener('click', function () {
      var nextOn = !pane.classList.contains('ux-cloze');
      pane.classList.toggle('ux-cloze', nextOn);
      [].slice.call(pane.querySelectorAll('mark.ux-rev')).forEach(function (m) {
        m.classList.remove('ux-rev');
      });
      syncGroupMemoClozeUI(pane);
    });
    clozeReset.addEventListener('click', function () {
      pane.classList.add('ux-cloze');
      [].slice.call(pane.querySelectorAll('mark.ux-rev')).forEach(function (m) {
        m.classList.remove('ux-rev');
      });
      syncGroupMemoClozeUI(pane);
    });

    clozeLeft.appendChild(clozeBtn);
    clozeLeft.appendChild(clozeStat);
    clozeLeft.appendChild(clozeReset);
    clozeBar.appendChild(clozeLeft);
    clozeBar.appendChild(el('span', 'sf-gm-cloze-hint', '표 머리칸(열 제목)을 누르면 해당 열만 집중 비교할 수 있습니다.'));
    head.appendChild(clozeBar);

    var jumps = el('div', 'sf-gm-jumps');
    pane.appendChild(head);

    // 2) 중단원 한눈 통합 비교표 (group_memo_tables.json)
    var gm = groupMemos[grp.id];
    if (gm && Array.isArray(gm.tables) && gm.tables.length) {
      var intSec = el('section', 'sf-gm-integrated');
      var intHd = el('div', 'sf-gm-int-hd');
      intHd.appendChild(el('span', 'sf-gm-int-tag', '한눈 통합 비교'));
      intHd.appendChild(el('h4', 'sf-gmemo-title', gm.title || (grp.name + ' 핵심 비교표')));
      intSec.appendChild(intHd);
      if (gm.subtitle) intSec.appendChild(el('p', 'sf-gmemo-sub', gm.subtitle));

      gm.tables.forEach(function (t) {
        if (t.caption) intSec.appendChild(el('div', 'sf-gmemo-cap', t.caption));
        var wrap = el('div', 'sf-gmemo-wrap');
        var tbl = el('table', 'sf-gmemo-tbl');
        if (Array.isArray(t.headers) && t.headers.length) {
          var thead = el('thead');
          var hr = el('tr');
          t.headers.forEach(function (h, hi) {
            var th = el('th', hi > 0 ? 'ux-th' : '', h);
            if (hi > 0) th.title = '이 열만 집중해서 보기 (다시 누르면 해제)';
            hr.appendChild(th);
          });
          thead.appendChild(hr);
          tbl.appendChild(thead);
        }
        var tbody = el('tbody');
        (t.rows || []).forEach(function (r) {
          var tr = el('tr');
          r.forEach(function (cell, idx) {
            tr.appendChild(el(idx === 0 ? 'th' : 'td', idx === 0 ? 'is-key' : '', cell));
          });
          tbody.appendChild(tr);
        });
        tbl.appendChild(tbody);
        wrap.appendChild(tbl);
        intSec.appendChild(wrap);
      });

      var jInt = el('button', 'sf-gm-jump is-int', '통합 비교표');
      jInt.type = 'button';
      jInt.addEventListener('click', function () {
        try { intSec.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { /* noop */ }
      });
      jumps.appendChild(jInt);
      pane.appendChild(intSec);
    }

    // 3) 소단원별 세부 암기표 & 핵심 정리 (01 → 02 → 03 순서)
    grp.secs.forEach(function (sid) {
      var tSec = doc.getElementById(sid);
      if (!tSec) return;
      var origMemo = tSec.querySelector('.fz.body .cols > .g.ux-memo');
      var origTip = tSec.querySelector(':scope > .fused > .fz.tip');
      if (!origMemo && !origTip) return;

      var code = roomShort(sid);
      var cleanT = secTitle(tSec).replace(/^\d+-\d+\.\s*/, '').trim();

      var secCard = el('section', 'sf-gm-sec');
      secCard.setAttribute('data-gm-sid', sid);

      var sHd = el('div', 'sf-gm-sec-hd');
      var sLeft = el('div', 'sf-gm-sec-left');
      sLeft.appendChild(el('span', 'sf-gm-sec-code', code));
      sLeft.appendChild(el('h4', 'sf-gm-sec-title', cleanT));
      sHd.appendChild(sLeft);

      var backBtn = el('button', 'sf-gm-back-read', '📖 개념 다시 보기 →');
      backBtn.type = 'button';
      backBtn.addEventListener('click', function () {
        if (sid === sec.id) {
          setTab(sec, 'read', true);
        } else {
          pendingTabOnHash = { sid: sid, tab: 'read' };
          go(sid);
        }
      });
      sHd.appendChild(backBtn);
      secCard.appendChild(sHd);

      if (origMemo) {
        var memoClone = cloneCleanWithTooltips(origMemo);
        var topH4 = memoClone.firstElementChild;
        if (topH4 && topH4.tagName === 'H4') memoClone.removeChild(topH4);
        secCard.appendChild(memoClone);
      }

      if (origTip) {
        var tipClone = cloneCleanWithTooltips(origTip);
        var tipHd = tipClone.querySelector(':scope > .fz-hd');
        if (tipHd) tipHd.textContent = '핵심 정리';
        secCard.appendChild(tipClone);
      }

      var jSec = el('button', 'sf-gm-jump', code + ' ' + (cleanT.length > 14 ? cleanT.slice(0, 13) + '…' : cleanT));
      jSec.type = 'button';
      jSec.addEventListener('click', function () {
        try { secCard.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { /* noop */ }
      });
      jumps.appendChild(jSec);

      pane.appendChild(secCard);
    });

    if (jumps.children.length > 1) head.appendChild(jumps);

    pane.setAttribute('data-rendered', grp.id);
    syncGroupMemoClozeUI(pane);
  }

  function ensureSection(sec) {
    if (!sec || sec.getAttribute('data-sf') === '1') return;
    var fused = sec.querySelector('.fused');
    var bar = sec.querySelector('.sec-bar');
    if (!fused || !bar) return;
    sec.setAttribute('data-sf', '1');

    // 정방향 위계: GPS(숲) → 중단원 1줄 학습 코스(.sf-course-nav: [01 · 02 · 03] › [★ 이건 외우자 ! · ☑ 연습 문제]) → 현재 소단원 제목(.sec-bar) → 2모드 전환(.sf-submode)
    var courseNav = buildCourseNav(sec);
    if (courseNav) bar.parentNode.insertBefore(courseNav, bar);

    // 소단원 내부 학습 방식 2모드 스위치 (이해 영상 | 개념 읽기)
    var nav = el('div', 'sf-submode');
    nav.setAttribute('role', 'tablist');
    nav.setAttribute('aria-label', '소단원 학습 방식');
    CONCEPT_TABS.forEach(function (t) {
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
    bar.parentNode.insertBefore(nav, bar.nextSibling);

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

    // ③ 핵심 정리 라벨 정리 ("3. (Tip) 핵심 정리" → "3. 핵심 정리")
    var tipHd = fused.querySelector(':scope > .fz.tip > .fz-hd');
    if (tipHd && /Tip/.test(tipHd.textContent)) tipHd.textContent = tipHd.textContent.replace(/\s*\(Tip\)\s*/, ' ').replace(/\s+/g, ' ').trim();

    // ③ 중단원 통합 '이건 외우자 !' 칸 (탭 활성화 시에만 지연 렌더 → 평소 mark/ex 수 불변)
    fused.appendChild(buildGroupMemoPane());

    // ④ 중단원 종합 '연습 문제' 칸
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
    return -1;
  }

  function updateNextButtonLabel(sec, id) {
    var nb = sec && sec.querySelector('.sf-next-btn');
    if (!nb) return;
    var grp = findGroupBySec(sec.id);
    if (id === 'video') {
      nb.textContent = '다음 단계 → 개념 읽기';
      return;
    }
    if (id === 'read') {
      var idx = grp ? grp.secs.indexOf(sec.id) : -1;
      if (grp && idx >= 0 && idx < grp.secs.length - 1) {
        var nSid = grp.secs[idx + 1];
        var nSec = doc.getElementById(nSid);
        var nShort = nSec ? secTitle(nSec).replace(/^\d+-\d+\.\s*/, '').trim() : nSid;
        nb.textContent = '다음 개념 → ' + roomShort(nSid) + ' ' + nShort;
      } else {
        nb.textContent = '개념 완주! → ★ 이건 외우자 ! 총정리';
      }
      return;
    }
    if (id === 'memo') {
      nb.textContent = '다음 단계 → ☑ 중단원 연습 문제';
      return;
    }
    var nGrp = nextGroupOf(grp);
    var nFirst = nGrp && nGrp.secs && nGrp.secs[0];
    nb.textContent = nFirst
      ? ('다음 중단원 → ' + nGrp.name + ' (' + roomShort(nFirst) + ')')
      : '전체 지도로 돌아가기 →';
  }

  function setTab(sec, id, scroll) {
    if (!sec) return;
    ensureSection(sec);
    if (tabIndex(id) < 0) id = DEFAULT_TAB;
    secTab[sec.id] = id;
    if (id === 'video' || id === 'read') secConceptTab[sec.id] = id;
    sec.setAttribute('data-sf-tab', id);
    [].slice.call(sec.querySelectorAll('.sf-tab')).forEach(function (b) {
      var on = b.getAttribute('data-tab') === id;
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.classList.toggle('is-on', on);
      b.tabIndex = on ? 0 : -1;
    });
    updateNextButtonLabel(sec, id);
    if (id === 'video') adoptShorts(sec);
    if (id !== 'video') pauseVideos(sec);
    if (id === 'read') placeMapBtn(sec);
    if (id === 'memo') renderGroupMemoPane(sec);
    else clearGroupMemoPane(sec);
    refreshCourseNav(sec);
    if (id === 'practice') {
      var gb = sec.querySelector('.sf-gate-body');
      if (gb && !gb.querySelector('.sf-gq') && Object.keys(quizBank).length) renderGateQuiz(sec);
    }
    if (doc.body.classList.contains('v-rd') && sec.classList.contains('on') && curHash() === sec.id) {
      updateGps();
    }
    if (scroll) {
      var nav = sec.querySelector('.sf-course-nav') || sec.querySelector('.sf-submode');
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
    var cur = secTab[sec.id] || DEFAULT_TAB;
    var grp = findGroupBySec(sec.id);
    if (cur === 'video') {
      setTab(sec, 'read', true);
      return;
    }
    if (cur === 'read') {
      var idx = grp ? grp.secs.indexOf(sec.id) : -1;
      if (grp && idx >= 0 && idx < grp.secs.length - 1) {
        go(grp.secs[idx + 1]);
        return;
      }
      setTab(sec, 'memo', true);
      return;
    }
    if (cur === 'memo') {
      setTab(sec, 'practice', true);
      return;
    }
    var nGrp = nextGroupOf(grp);
    var nFirst = nGrp && nGrp.secs && nGrp.secs[0];
    go(nFirst || '');
  }

  function stickyOffset() {
    var g = doc.querySelector('.sf-gps');
    var top = parseFloat(getComputedStyle(doc.documentElement).getPropertyValue('--sf-top')) || 0;
    return top + (g ? g.offsetHeight : 0);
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
    // 비활성 섹션의 지연 렌더 메모를 정리해 전역 mark/ex 수를 원본 그대로 유지
    [].slice.call(doc.querySelectorAll('section.sec[data-sf="1"]:not(.on)')).forEach(clearGroupMemoPane);
    var h = curHash();
    // 구 허브 화면(#hub-p1~p7) 요청 시 즉시 마인드맵 대단원으로 우회
    var hm = h.match(/^hub-(p\d+b?)$/);
    if (hm) {
      jumpToMindmap('part', hm[1] === 'p2b' ? 'p2' : hm[1]);
      return;
    }
    if (doc.body.classList.contains('v-toc')) {
      [].slice.call(doc.querySelectorAll('section.sec[data-sf="1"]')).forEach(clearGroupMemoPane);
      if (pendingMindmapTarget) {
        var pt = pendingMindmapTarget;
        pendingMindmapTarget = null;
        global.setTimeout(function () { applyMindmapTarget(pt); }, 60);
      }
    }
    var on = [].slice.call(doc.querySelectorAll('section.sec.on'));
    on.forEach(function (sec) {
      var targetTab = DEFAULT_TAB;
      if (pendingTabOnHash && pendingTabOnHash.sid === sec.id) {
        targetTab = pendingTabOnHash.tab || DEFAULT_TAB;
        pendingTabOnHash = null;
      }
      setTab(sec, targetTab, false);
    });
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
        if (!Object.keys(quizBank).length) return;
        [].slice.call(doc.querySelectorAll('section.sec[data-sf="1"]')).forEach(function (sec) {
          var gb = sec.querySelector('.sf-gate-body');
          if (gb && !gb.querySelector('.sf-gq')) renderGateQuiz(sec);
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
        [].slice.call(doc.querySelectorAll('section.sec[data-sf="1"][data-sf-tab="memo"]')).forEach(renderGroupMemoPane);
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
    // study-ux.js의 document capture 클릭 핸들러(stopPropagation)와 동일 레벨에서 빈칸 공개 카운터 갱신
    doc.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var m = t.closest('.sf-pane-gmemo.ux-cloze mark');
      if (!m) return;
      var pane = m.closest('.sf-pane-gmemo');
      if (pane) global.requestAnimationFrame(function () { syncGroupMemoClozeUI(pane); });
    }, true);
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
