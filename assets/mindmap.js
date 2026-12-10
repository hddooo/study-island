/*!
 * mindmap.js — Study Island 풀뷰포트 7대 영역 개념 계보 프레지 줌인 마인드맵 (v2.6.0)
 *
 * 설계 원칙
 *  - 7대 대영역(Part 2 암호학 통합) → 18개 중분류 개념 묶음 → 55개 소단원 → 세부 기술 리프
 *  - 풀뷰포트 단독 홈 캔버스 + '⛶ 전체화면' 토글 + 헤더 우측 슬림 '🧮 계산 튜터' 통합
 *  - 프레지식 260ms 줌인/줌아웃 + 280ms stroke-dashoffset 가지 펼침 & 스태거 카드 전개
 *  - 4단 연속 드릴다운: Depth 0(정보보호론) → Depth 1(7대 대영역) → Depth 2(중분류) → Depth 3(소단원·세부 기술)
 *  - 리프 클릭 시 우측 슬라이드 프리뷰 패널('개념·배경·강점·약점') + 본문/숏츠 바로가기
 *  - 숏츠 ▶ 아이콘: 보유 단원 전원 표시(미시청=연한 회색 ▶ / 시청 완료=선명한 블루 ▶, 미보유=미표시)
 *  - 브레드크럼 · '← 상위' · Esc 역방향 줌아웃 · 줌/팬 · 실시간 경로 검색
 *  - 전 55개 소단원 내부 개념 마인드맵('🎯 선택 가지만 보기') 유지
 *  - 외부 라이브러리 0개 · 순수 DOM API 전용 · CSP 'self' 100% · 금지 표현 0건
 */
(function (global) {
  'use strict';

  var VERSION = '2.6.0';
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var STORE_KEY = 'si_mm';
  var COMPACT_BP = 640;
  var doc = global.document;

  /* 7대 대영역 + 18개 중분류 개념 계보 정의 (Part 2-1/2-2 → Part 2 암호학 통합) */
  var TAXONOMY = [
    {
      id: 'p1', num: 'Part 1', name: '정보보호 개론', color: '#38BDF8', studyHref: '#study-p1',
      groups: [
        { id: 'p1-g1', name: '원칙 · 위협', secs: ['p1-1', 'p1-2', 'p1-3'] },
        { id: 'p1-g2', name: '위험 · 프라이버시 · 트렌드', secs: ['p1-4', 'p1-5', 'p1-6'] }
      ]
    },
    {
      id: 'p2', num: 'Part 2', name: '암호학', color: '#F0CA72', studyHref: '#study-p2',
      groups: [
        { id: 'p2-g1', name: '기초 원리 · 고전 암호', secs: ['p2-1', 'p2-2', 'p2-3'] },
        { id: 'p2-g2', name: '대칭키 암호', secs: ['p2-4', 'p2-5', 'p2-6'] },
        { id: 'p2-g3', name: '공개키 · 키 분배 · 해독', secs: ['p2-7', 'p2-8', 'p2-9'] },
        { id: 'p2-g4', name: '인증 및 무결성', secs: ['p2-10', 'p2-11', 'p2-12', 'p2-13', 'p2-14'] }
      ]
    },
    {
      id: 'p3', num: 'Part 3', name: '인증과 접근통제', color: '#34D399', studyHref: '#study-p3',
      groups: [
        { id: 'p3-g1', name: '식별 · 인증', secs: ['p3-1', 'p3-2', 'p3-3'] },
        { id: 'p3-g2', name: '인가 · 보안 모델', secs: ['p3-4', 'p3-5'] }
      ]
    },
    {
      id: 'p4', num: 'Part 4', name: '시스템 보안', color: '#FB7185', studyHref: '#study-p4',
      groups: [
        { id: 'p4-g1', name: '운영체제 보안', secs: ['p4-1', 'p4-2', 'p4-3'] },
        { id: 'p4-g2', name: '악성 · 메모리 공격', secs: ['p4-4', 'p4-5'] },
        { id: 'p4-g3', name: '인프라 · 플랫폼', secs: ['p4-6', 'p4-7', 'p4-8'] }
      ]
    },
    {
      id: 'p5', num: 'Part 5', name: '네트워크 보안', color: '#A78BFA', studyHref: '#study-p5',
      groups: [
        { id: 'p5-g1', name: '기초 · 정찰', secs: ['p5-1', 'p5-2', 'p5-3'] },
        { id: 'p5-g2', name: '네트워크 공격', secs: ['p5-4', 'p5-5', 'p5-6'] },
        { id: 'p5-g3', name: '방어 · 보안 통신', secs: ['p5-7', 'p5-8', 'p5-9', 'p5-10'] }
      ]
    },
    {
      id: 'p6', num: 'Part 6', name: '애플리케이션 보안', color: '#2DD4BF', studyHref: '#study-p6',
      groups: [
        { id: 'p6-g1', name: '웹 보안', secs: ['p6-1', 'p6-2', 'p6-3'] },
        { id: 'p6-g2', name: '서비스 · 전자상거래', secs: ['p6-4', 'p6-5', 'p6-6'] }
      ]
    },
    {
      id: 'p7', num: 'Part 7', name: '보안 관리와 법규', color: '#F472B6', studyHref: '#study-p7',
      groups: [
        { id: 'p7-g1', name: '관리 · 위험 · 연속성', secs: ['p7-1', 'p7-2', 'p7-3'] },
        { id: 'p7-g2', name: '포렌식 · 평가 · 법규', secs: ['p7-4', 'p7-5', 'p7-6'] }
      ]
    }
  ];

  var PART_COLORS = {
    p1: '#38BDF8',
    p2: '#F0CA72',
    p2b: '#F0CA72',
    p3: '#34D399',
    p4: '#FB7185',
    p5: '#A78BFA',
    p6: '#2DD4BF',
    p7: '#F472B6'
  };

  var LANDMARKS = {
    p1: { dong: '1동', shortPalace: '등대 전망대', tinyPalace: '등대', palace: '중앙 등대 전망대' },
    p2: { dong: '2동', shortPalace: '황금 금고', tinyPalace: '금고', palace: '황금 금고 공방' },
    p2b: { dong: '2동', shortPalace: '황금 금고', tinyPalace: '금고', palace: '황금 금고 공방' },
    p3: { dong: '3동', shortPalace: '검문 성문', tinyPalace: '성문', palace: '에메랄드 검문 성문' },
    p4: { dong: '4동', shortPalace: '코어 기관실', tinyPalace: '기관실', palace: '코어 엔진 기관실' },
    p5: { dong: '5동', shortPalace: '터널 관제탑', tinyPalace: '관제탑', palace: '해저 터널 관제탑' },
    p6: { dong: '6동', shortPalace: '상점가 광장', tinyPalace: '광장', palace: '항구 상점가 광장' },
    p7: { dong: '7동', shortPalace: '기록보관소', tinyPalace: '보관소', palace: '사령부 기록보관소' }
  };

  function partDongLabel(pid, tiny) {
    var lm = LANDMARKS[pid];
    if (!lm) return pid;
    return lm.dong + ' · ' + (tiny ? lm.tinyPalace : lm.shortPalace);
  }

  function roomCode(secId) {
    var m = String(secId || '').match(/^p(\d+)-(\d+)$/);
    if (!m) return String(secId || '');
    var n = m[2].length === 1 ? ('0' + m[2]) : m[2];
    return m[1] + '-' + n + '호';
  }

  var BRANCH_PALETTE = [
    '#38BDF8', '#F0CA72', '#34D399', '#A78BFA',
    '#FB7185', '#2DD4BF', '#FB923C', '#F472B6'
  ];

  var FALLBACK_SHORTS = {
    'p1-1': 'cia-triad', 'p1-2': 'attack-types', 'p1-3': 'x800-sec', 'p1-4': 'risk-basics',
    'p1-5': 'oecd-privacy', 'p1-6': 'zero-trust',
    'p2-1': 'crypto-basics', 'p2-2': 'classical', 'p2-3': 'sym-asym', 'p2-4': 'feistel',
    'p2-5': 'des-aes', 'p2-6': 'modes', 'p2-7': 'rsa-dh', 'p2-8': 'hybrid-prng',
    'p2-9': 'cryptanalysis', 'p2-10': 'sha3', 'p2-11': 'mac-hmac', 'p2-12': 'digital-sig',
    'p2-13': 'pki-x509', 'p2-14': 'kerberos',
    'p3-1': 'ac-basics', 'p3-2': 'user-auth', 'p3-3': 'otp-sso-oauth', 'p3-4': 'access-control',
    'p3-5': 'security-models',
    'p4-1': 'os-sec-basics', 'p4-2': 'windows-sec', 'p4-3': 'unix-linux', 'p4-4': 'malware',
    'p4-5': 'memory-attacks', 'p4-6': 'db-security', 'p4-7': 'mobile-iot', 'p4-8': 'cloud-container',
    'p5-1': 'osi-tcpip', 'p5-2': 'net-commands', 'p5-3': 'recon-scan', 'p5-4': 'sniffing-spoofing',
    'p5-5': 'dos-ddos', 'p5-6': 'apt-social', 'p5-7': 'firewall', 'p5-8': 'ids-ips-fw',
    'p5-9': 'vpn-ipsec', 'p5-10': 'wireless-sec',
    'p6-1': 'web-basics', 'p6-2': 'web-attacks', 'p6-3': 'ssl-tls', 'p6-4': 'ssh-ftp',
    'p6-5': 'email-sec', 'p6-6': 'ecommerce-set',
    'p7-1': 'isms-p-risk', 'p7-2': 'risk-process', 'p7-3': 'bcp-drs', 'p7-4': 'forensics',
    'p7-5': 'cc-eval', 'p7-6': 'law-privacy'
  };

  var ATTR_STOP = {
    '구분': 1, '항목': 1, '분류': 1, '특징': 1, '비교': 1, '요약': 1, '종류': 1, '단계': 1,
    '원칙': 1, '설명': 1, '비고': 1, '내용': 1, '기준': 1, '명칭': 1, '대상': 1, '유형': 1,
    '판단 기준': 1, '권한 부여': 1, '장점': 1, '단점': 1, '대표 예': 1, '원리': 1, '방식': 1,
    '목적': 1, '한계': 1, '대응': 1, '구성': 1, '정의': 1, '역할': 1, '적용': 1, '범위': 1,
    '효과': 1, '기반': 1, '동작': 1, '예시': 1, '장단점': 1, '핵심': 1, '주의': 1, '강점': 1,
    '약점': 1, '배경': 1, '개념': 1, '속도': 1, '안전성': 1, '보호 대상': 1, '전송': 1,
    '복호화': 1, '암호화': 1, '오류 전파': 1, '병렬 처리': 1, '패딩': 1, '키 개수': 1,
    '키 관리': 1, '사용 용도': 1, '장소': 1, '위치': 1, '시점': 1, '시기': 1, '주체': 1,
    '객체': 1, '처리': 1, '방어': 1, '공격 대상': 1, '실행 위치': 1, '접근 기준': 1,
    '관리 주체': 1, '유연성': 1, '구현 난도': 1, '신뢰 모델': 1, '프로토콜': 1,
    '2계층': 1, '3계층': 1, '4계층': 1, '7계층': 1, '전송~응용': 1, '적용 계층': 1,
    '동작 계층': 1, '대표 프로토콜': 1, '주요 특징': 1, '보안 목표': 1, '최초 심사': 1,
    '사후 심사': 1, '갱신 심사': 1, '관련 법령': 1, '과징금': 1, '신고 기한': 1,
    '통지 기한': 1, '보유 기간': 1, '의무 대상': 1, '알고리즘': 1, '도구': 1, '도구 명칭': 1
  };

  /* =========================================================================
   * 저장소 유틸 ('srv5', 'si_shorts' 읽기 전용 / 자체 'si_mm')
   * ========================================================================= */
  function readJSON(key) {
    try {
      var raw = global.localStorage.getItem(key);
      if (!raw) return {};
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (e) { return {}; }
  }

  var mmStore = readJSON(STORE_KEY);
  if (mmStore.overviewDepth !== 2 && mmStore.overviewDepth !== 3) mmStore.overviewDepth = 2;
  if (!mmStore.secFold || typeof mmStore.secFold !== 'object') mmStore.secFold = {};

  function saveStore() {
    try { global.localStorage.setItem(STORE_KEY, JSON.stringify(mmStore)); } catch (e) { /* 무시 */ }
  }

  function getShortsBySec() {
    var map = {};
    var k;
    for (k in FALLBACK_SHORTS) {
      if (Object.prototype.hasOwnProperty.call(FALLBACK_SHORTS, k)) map[k] = FALLBACK_SHORTS[k];
    }
    if (global.StudyShorts && Array.isArray(global.StudyShorts.CATALOG)) {
      global.StudyShorts.CATALOG.forEach(function (ep) {
        if (ep && ep.sec && ep.id) map[ep.sec] = ep.id;
      });
    }
    return map;
  }

  function readProgress() {
    var srv = readJSON('srv5');
    var done = (srv.done && typeof srv.done === 'object') ? srv.done : {};
    var hard = (srv.hard && typeof srv.hard === 'object') ? srv.hard : {};
    var sh = readJSON('si_shorts');
    var watchedRaw = (sh.watched && typeof sh.watched === 'object') ? sh.watched : {};
    var secToShort = getShortsBySec();
    var watchedSec = {};
    var sec;
    for (sec in secToShort) {
      if (Object.prototype.hasOwnProperty.call(secToShort, sec)) {
        if (watchedRaw[secToShort[sec]]) watchedSec[sec] = true;
      }
    }
    var wk;
    for (wk in watchedRaw) {
      if (Object.prototype.hasOwnProperty.call(watchedRaw, wk)) {
        if (watchedRaw[wk] && watchedRaw[wk].sec) watchedSec[watchedRaw[wk].sec] = true;
      }
    }
    return { done: done, hard: hard, watchedSec: watchedSec, secToShort: secToShort };
  }

  /* =========================================================================
   * DOM / SVG 유틸 (순수 DOM API · CSP 100%)
   * ========================================================================= */
  function el(tag, cls, text) {
    var node = doc.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function svgEl(tag, attrs, text) {
    var node = doc.createElementNS(SVG_NS, tag);
    if (attrs) {
      var k;
      for (k in attrs) {
        if (Object.prototype.hasOwnProperty.call(attrs, k) && attrs[k] !== undefined && attrs[k] !== null) {
          node.setAttribute(k, String(attrs[k]));
        }
      }
    }
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function clearNode(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function prefersReducedMotion() {
    return !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function isCompactWidth(container) {
    var w = container ? container.clientWidth : 0;
    if (!w) w = global.innerWidth || 1280;
    return w <= COMPACT_BP;
  }

  /* =========================================================================
   * 한글 텍스트 정제 · 중복 정규화 · 줄바꿈
   * ========================================================================= */
  function charUnits(ch) {
    var code = ch.charCodeAt(0);
    if (ch === ' ') return 0.30;
    if (code >= 0xAC00 && code <= 0xD7A3) return 1.00;
    if (code >= 0x3130 && code <= 0x318F) return 0.95;
    if (code >= 0x2460 && code <= 0x2473) return 0.95;
    if (code >= 0x3000 && code <= 0x9FFF) return 1.00;
    if (ch >= 'A' && ch <= 'Z') return 0.68;
    if ((ch >= 'a' && ch <= 'z') || (ch >= '0' && ch <= '9')) return 0.56;
    if ('·—–/()[]+-:'.indexOf(ch) >= 0) return 0.44;
    return 0.62;
  }

  function textUnits(str) {
    var sum = 0;
    for (var i = 0; i < str.length; i++) sum += charUnits(str.charAt(i));
    return sum;
  }

  function truncateUnits(str, maxU) {
    var u = 0;
    var out = '';
    for (var i = 0; i < str.length; i++) {
      var ch = str.charAt(i);
      var cu = charUnits(ch);
      if (u + cu + 0.85 > maxU) return out.replace(/[\s·,(\-–—]+$/, '') + '…';
      out += ch;
      u += cu;
    }
    return out;
  }

  function hubGroupLines(name, maxU) {
    var clean = String(name || '').trim();
    var pIdx = clean.indexOf('(');
    if (pIdx > 1 && textUnits(clean) > maxU) {
      return [clean.slice(0, pIdx).trim(), clean.slice(pIdx).trim()];
    }
    return wrapKorean(clean, maxU, 2);
  }

  function wrapKorean(text, maxUnits, maxLines) {
    var clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return [''];
    if (textUnits(clean) <= maxUnits) return [clean];

    var tokens = clean.match(/[^\s·/]+(?:\s*·\s*|\s*\/\s*|\s+|$)/g) || [clean];
    var lines = [];
    var cur = '';
    for (var i = 0; i < tokens.length; i++) {
      var tk = tokens[i];
      var candidate = (cur + tk).trim();
      if (textUnits(candidate) <= maxUnits) {
        cur = cur + tk;
      } else {
        if (cur.trim()) {
          lines.push(cur.trim());
          cur = tk.replace(/^\s+/, '');
        } else {
          var cut = '';
          var u = 0;
          for (var j = 0; j < tk.length; j++) {
            var c = tk.charAt(j);
            if (u + charUnits(c) > maxUnits && cut) break;
            cut += c;
            u += charUnits(c);
          }
          lines.push(cut.trim());
          cur = tk.slice(cut.length).replace(/^\s+/, '');
        }
        if (lines.length >= maxLines - 1) {
          var rest = (cur + tokens.slice(i + 1).join('')).trim();
          if (rest) lines.push(textUnits(rest) <= maxUnits ? rest : truncateUnits(rest, maxUnits));
          return lines.slice(0, maxLines);
        }
      }
    }
    if (cur.trim()) {
      var last = cur.trim();
      lines.push(textUnits(last) <= maxUnits ? last : truncateUnits(last, maxUnits));
    }
    return lines.slice(0, maxLines);
  }

  function extractNodeText(node, keepEn) {
    if (!node) return '';
    var parts = [];
    function walk(n) {
      if (!n) return;
      if (n.nodeType === 3) { parts.push(n.nodeValue || ''); return; }
      if (n.nodeType !== 1) return;
      var cl = n.classList;
      if (cl && (
        (!keepEn && cl.contains('ux-en')) ||
        cl.contains('ux-fold-btn') || cl.contains('ux-cloze-btn') ||
        cl.contains('ux-memo-tag') || cl.contains('st-badge') ||
        cl.contains('st-done') || cl.contains('st-hard') ||
        cl.contains('ex') || cl.contains('tr') ||
        cl.contains('vc-card') || cl.contains('cl-card-inline')
      )) return;
      if (n.tagName === 'BUTTON') return;
      for (var i = 0; i < n.childNodes.length; i++) walk(n.childNodes[i]);
    }
    walk(node);
    return parts.join('').replace(/\s+/g, ' ').trim();
  }

  function trimDashOutsideParens(s) {
    var depth = 0;
    for (var i = 0; i < s.length - 2; i++) {
      var c = s.charAt(i);
      if (c === '(') depth++;
      else if (c === ')' && depth > 0) depth--;
      else if (depth === 0 && s.slice(i, i + 3) === ' — ' && i > 2) return s.slice(0, i).trim();
    }
    return s;
  }

  function extractCleanTitle(node) {
    var raw = extractNodeText(node, false);
    var fullSearch = extractNodeText(node, true);
    var enEl = node && node.querySelector ? node.querySelector('.ux-en') : null;
    var enTxt = enEl ? enEl.textContent.replace(/\s+/g, ' ').trim() : '';
    var num = '';
    var m = raw.match(/^([①②③④⑤⑥⑦⑧⑨⑩])\s*/);
    if (m) {
      num = m[1];
      raw = raw.slice(m[0].length).trim();
    }
    raw = trimDashOutsideParens(raw);
    return { num: num, title: raw, en: enTxt, search: fullSearch };
  }

  function hubShortTitle(text) {
    var s = String(text || '').trim();
    if (textUnits(s) > 9.5) {
      var noP = s.replace(/\s*\([^)]*\)\s*$/, '').trim();
      if (noP.length >= 2) s = noP;
    }
    return s;
  }

  function normKey(s) {
    var base = String(s || '').replace(/\([^)]*\)/g, '').trim();
    if (base.length < 2) base = String(s || '');
    return base.replace(/[\s()·\-/:,&+→]/g, '').toLowerCase();
  }

  function tokenSetKey(s) {
    var base = String(s || '').replace(/\([^)]*\)/g, ' ').toLowerCase();
    var parts = base.split(/[\s·\/,&+→\-]+/).filter(function (x) { return x.length >= 2; });
    parts.sort();
    return parts.join('|');
  }

  /* =========================================================================
   * 1. 전 55개 소단원 7대 영역 · 18개 중분류 지식 그래프 자동 구축
   * ========================================================================= */
  var graph = {
    parts: [],
    partMap: {},
    groupMap: {},
    secMap: {},
    leafMap: {},
    totalGroups: 0,
    totalSubs: 0,
    totalLeaves: 0
  };

  function extractSectionLeaves(sec, partId, groupId, color) {
    var cols = sec.querySelector('.fused .cols');
    if (!cols) return [];

    var leaves = [];
    var seenKeys = [];
    var seenTokenSets = {};

    function isDup(lbl) {
      var k = normKey(lbl);
      if (k.length < 2) return true;
      var tk = tokenSetKey(lbl);
      if (tk && seenTokenSets[tk]) return true;
      for (var i = 0; i < seenKeys.length; i++) {
        var ex = seenKeys[i];
        if (k === ex) return true;
        var minL = Math.min(k.length, ex.length);
        if (minL >= 3 && (k.indexOf(ex) === 0 || ex.indexOf(k) === 0)) return true;
      }
      seenKeys.push(k);
      if (tk) seenTokenSets[tk] = true;
      return false;
    }

    function pushLeaf(info, src, targetEl, groupEl, areaIdx) {
      var lbl = trimDashOutsideParens(String(info.title || '').replace(/^[①②③④⑤⑥⑦⑧⑨⑩]\s*/, '').trim());
      if (!lbl || lbl.length < 2) return;
      if (ATTR_STOP[lbl]) return;
      if (/^(주의|핵심|참고|요약|정리)/.test(lbl)) return;
      if (/^\d+[계층단계년일시간]/.test(lbl)) return;
      if (isDup(lbl)) return;
      var lid = sec.id + '-l' + leaves.length;
      leaves.push({
        id: lid,
        partId: partId,
        groupId: groupId,
        secId: sec.id,
        areaIdx: areaIdx,
        title: lbl,
        en: info.en || '',
        searchText: (lbl + ' ' + (info.search || '')).toLowerCase(),
        source: src,
        color: color,
        targetEl: targetEl,
        groupEl: groupEl
      });
    }

    var gs = [].slice.call(cols.children).filter(function (c) { return c.classList && c.classList.contains('g'); });
    var nonMemoGs = gs.filter(function (g) { return !g.classList.contains('ux-memo'); });
    var memoGs = gs.filter(function (g) { return g.classList.contains('ux-memo'); });

    nonMemoGs.forEach(function (g, gi) {
      [].slice.call(g.querySelectorAll('.ux-tech')).forEach(function (techEl) {
        var hd = techEl.querySelector('.ux-tech-hd');
        if (!hd) return;
        pushLeaf(extractCleanTitle(hd), 'tech', techEl, g, gi);
      });
    });

    nonMemoGs.forEach(function (g, gi) {
      if (g.querySelector('.ux-tech-hd')) return;
      var h4 = null;
      for (var i = 0; i < g.children.length; i++) {
        if (g.children[i].tagName === 'H4') { h4 = g.children[i]; break; }
      }
      if (!h4) return;
      pushLeaf(extractCleanTitle(h4), 'h4', g, g, gi);
    });

    memoGs.forEach(function (mg) {
      [].slice.call(mg.querySelectorAll('table')).forEach(function (tbl) {
        var rows = [].slice.call(tbl.querySelectorAll('tr'));
        if (rows.length < 2) return;
        var ths = [].slice.call(rows[0].querySelectorAll('th'));
        var col0Rows = [];
        for (var r = 1; r < rows.length; r++) {
          var td = rows[r].querySelector('td');
          if (!td) continue;
          col0Rows.push({ info: extractCleanTitle(td), tr: rows[r] });
        }
        var attrHits = 0;
        col0Rows.forEach(function (it) { if (ATTR_STOP[it.info.title]) attrHits++; });
        if (col0Rows.length && attrHits >= Math.max(2, Math.floor(col0Rows.length / 2))) {
          for (var hi = 1; hi < ths.length; hi++) {
            var hInfo = extractCleanTitle(ths[hi]);
            if (hInfo.title.length <= 28) pushLeaf(hInfo, 'memo', mg, mg, -1);
          }
        } else {
          col0Rows.forEach(function (it) {
            if (it.info.title.length <= 30) pushLeaf(it.info, 'memo', it.tr, mg, -1);
          });
        }
      });
    });

    return leaves.slice(0, 8);
  }

  function extractSubAreas(sec, partColor) {
    var cols = sec.querySelector('.fused .cols');
    if (!cols) return [];
    var areas = [];
    var startIdx = Math.max(0, BRANCH_PALETTE.indexOf(partColor));
    var gs = [].slice.call(cols.children).filter(function (c) {
      return c.classList && c.classList.contains('g') && !c.classList.contains('ux-memo');
    });
    gs.forEach(function (g, gi) {
      var h4 = null;
      for (var i = 0; i < g.children.length; i++) {
        if (g.children[i].tagName === 'H4') { h4 = g.children[i]; break; }
      }
      if (!h4) return;
      var parsed = extractCleanTitle(h4);
      var col = BRANCH_PALETTE[(startIdx + gi) % BRANCH_PALETTE.length];
      var techs = [];
      [].slice.call(g.querySelectorAll('.ux-tech')).forEach(function (techEl, ti) {
        var hd = techEl.querySelector('.ux-tech-hd');
        if (!hd) return;
        var tp = extractCleanTitle(hd);
        techs.push({
          id: sec.id + '-a' + gi + '-t' + ti,
          title: tp.title,
          en: tp.en,
          color: col,
          secId: sec.id,
          targetEl: techEl,
          groupEl: g
        });
      });
      areas.push({
        id: sec.id + '-a' + gi,
        num: parsed.num || String(gi + 1),
        title: parsed.title,
        en: parsed.en,
        color: col,
        secId: sec.id,
        targetEl: g,
        groupEl: g,
        children: techs
      });
    });
    return areas;
  }

  function buildKnowledgeGraph() {
    var toc = doc.getElementById('toc');
    if (!toc) return;
    graph.parts = [];
    graph.partMap = {};
    graph.groupMap = {};
    graph.secMap = {};
    graph.leafMap = {};
    graph.totalGroups = 0;
    graph.totalSubs = 0;
    graph.totalLeaves = 0;

    // #toc 링크에서 소단원 제목 인덱싱
    var tocTitles = {};
    [].slice.call(toc.querySelectorAll('.ch-sub li a[href^="#"]')).forEach(function (a) {
      var sid = (a.getAttribute('href') || '').replace(/^#/, '');
      if (sid) tocTitles[sid] = extractCleanTitle(a);
    });

    TAXONOMY.forEach(function (spec) {
      var part = {
        id: spec.id,
        num: spec.num,
        name: spec.name,
        color: spec.color,
        studyHref: spec.studyHref,
        groups: [],
        subs: [],
        leafCount: 0,
        searchText: (spec.num + ' ' + spec.name + ' ' + spec.id).toLowerCase()
      };

      var startColorIdx = Math.max(0, BRANCH_PALETTE.indexOf(spec.color));

      spec.groups.forEach(function (gspec, gIdx) {
        var gColor = gIdx === 0 ? spec.color : BRANCH_PALETTE[(startColorIdx + gIdx) % BRANCH_PALETTE.length];
        var grp = {
          id: gspec.id,
          partId: spec.id,
          name: gspec.name,
          color: gColor,
          subs: [],
          leafCount: 0,
          searchText: (gspec.name + ' ' + spec.name + ' ' + gspec.id).toLowerCase()
        };

        gspec.secs.forEach(function (sid) {
          var secEl = doc.getElementById(sid);
          if (!secEl) return;
          var tInfo = tocTitles[sid] || null;
          var h3 = secEl.querySelector('.sec-bar h3');
          var title = (tInfo && tInfo.title) || (h3 ? h3.textContent.trim() : sid);
          var searchStr = (tInfo && tInfo.search) || title;
          var leaves = extractSectionLeaves(secEl, spec.id, gspec.id, gColor);
          var areas = extractSubAreas(secEl, gColor);
          var sub = {
            id: sid,
            partId: spec.id,
            groupId: gspec.id,
            title: title,
            color: gColor,
            leaves: leaves,
            areas: areas,
            searchText: (sid + ' ' + title + ' ' + searchStr + ' ' + gspec.name).toLowerCase()
          };
          leaves.forEach(function (lf) { graph.leafMap[lf.id] = lf; });
          grp.subs.push(sub);
          grp.leafCount += leaves.length;
          part.subs.push(sub);
          part.leafCount += leaves.length;
          graph.secMap[sid] = sub;
          graph.totalSubs++;
          graph.totalLeaves += leaves.length;
        });

        part.groups.push(grp);
        graph.groupMap[grp.id] = grp;
        graph.totalGroups++;
      });

      graph.parts.push(part);
      graph.partMap[spec.id] = part;
    });

    // p2b 호환 별칭 (기존 외부 호출 대응)
    if (graph.partMap.p2) graph.partMap.p2b = graph.partMap.p2;
  }

  /* =========================================================================
   * 2. 개념 프리뷰 콘텐츠 파싱 (짧막한 핵심 개념 + 키워드 + 핵심 포인트)
   * ========================================================================= */
  function shortSentence(txt, maxLen) {
    var s = String(txt || '').replace(/\s+/g, ' ').trim();
    if (!s) return '';
    if (s.length <= maxLen) return s;
    // 괄호 부가설명이 길면 먼저 정리
    var trimmed = s.replace(/\s*\([^)]{14,}\)/g, '').replace(/\s+/g, ' ').trim();
    if (trimmed.length >= 24 && trimmed.length <= maxLen) return trimmed;
    var base = trimmed.length >= 24 ? trimmed : s;
    // 첫 문장 경계에서 자연스럽게 끊기
    var cut = base.slice(0, maxLen);
    var mEnd = Math.max(cut.lastIndexOf('다. '), cut.lastIndexOf('요. '), cut.lastIndexOf('. '));
    if (mEnd >= Math.floor(maxLen * 0.48)) {
      return cut.slice(0, mEnd + (cut[mEnd] === '.' ? 1 : 2)).trim();
    }
    var sp = cut.lastIndexOf(' ');
    return (sp > 20 ? cut.slice(0, sp) : cut).replace(/[,·:;/\-]+$/, '').trim() + '…';
  }

  function extractKeyTerms(targetEl, title) {
    if (!targetEl || !targetEl.querySelectorAll) return [];
    var normTitle = String(title || '').toLowerCase();
    var seen = {};
    var out = [];
    [].slice.call(targetEl.querySelectorAll('mark, b, strong')).forEach(function (n) {
      if (out.length >= 4) return;
      if (n.closest && n.closest('.ux-tech-hd, .ux-4k, .ux-en, .ex')) return;
      var t = String(n.textContent || '').replace(/\s+/g, ' ').trim();
      if (!t || t.length < 2 || t.length > 14) return;
      var low = t.toLowerCase();
      if (seen[low] || low === normTitle || normTitle.indexOf(low) === 0 && low.length <= 4) return;
      if (/^(주의 포인트|핵심 포인트|한 줄 개념|개념|예시|쓰임|강점|약점|배경)$/.test(t)) return;
      seen[low] = 1;
      out.push(t);
    });
    return out;
  }

  function findMatchingSectionTip(secId, title) {
    if (!secId || !title) return '';
    var sec = doc.getElementById(secId);
    if (!sec) return '';
    var raw = String(title).replace(/\([^)]*\)/g, '').trim();
    var tokens = raw.split(/[\s·,/—\-]+/).filter(function (w) { return w.length >= 2; });
    var paren = String(title).match(/\(([^)]+)\)/);
    if (paren && paren[1]) {
      paren[1].split(/[\s·,/]+/).forEach(function (w) { if (w.length >= 2) tokens.push(w); });
    }
    if (!tokens.length) return '';

    // 1) 섹션 하단 3. 핵심 정리(.fz.tip li)에서 일치하는 항목 검색
    var tips = [].slice.call(sec.querySelectorAll('.fz.tip li'));
    for (var i = 0; i < tips.length; i++) {
      var txt = extractNodeText(tips[i], false).replace(/^주의 포인트\s*:\s*/, '').trim();
      if (!txt) continue;
      for (var k = 0; k < tokens.length; k++) {
        if (txt.toLowerCase().indexOf(tokens[k].toLowerCase()) !== -1) {
          return shortSentence(txt, 92);
        }
      }
    }
    return '';
  }

  function extractPreviewData(item) {
    var data = { concept: '', keywords: [], points: [] };
    if (!item) return data;
    if (item.isSub && item.secId) {
      var subObj = graph.secMap[item.secId];
      var secEl = doc.getElementById(item.secId);
      if (secEl) {
        var defP = secEl.querySelector('.fz.def p, .fz.def .li, .fz.def');
        if (defP) {
          var dTxt = extractNodeText(defP, false).replace(/^\s*1\.\s*정의\s*/, '').replace(/^(한 줄 개념|개념)\s*:\s*/, '').trim();
          data.concept = shortSentence(dTxt, 118);
        }
        if (subObj && subObj.leaves && subObj.leaves.length) {
          subObj.leaves.slice(0, 8).forEach(function (lf) {
            if (lf.title) data.keywords.push(lf.title);
          });
        }
        var tips = [].slice.call(secEl.querySelectorAll('.fz.tip li'));
        tips.slice(0, 2).forEach(function (li) {
          var tTxt = extractNodeText(li, false).replace(/^핵심 정리\s*:\s*/, '').replace(/^주의 포인트\s*:\s*/, '').trim();
          if (tTxt) {
            var isW = /주의|불가|없|취약|아닌|금지/.test(tTxt);
            data.points.push({ kind: isW ? 'warn' : 'pro', label: isW ? '주의' : '핵심', text: shortSentence(tTxt, 96) });
          }
        });
      }
      return data;
    }
    if (!item.targetEl) return data;
    var targetEl = item.targetEl;
    data.keywords = extractKeyTerms(targetEl, item.title);

    var childTechs = (!targetEl.classList.contains('ux-tech') && targetEl.querySelectorAll)
      ? [].slice.call(targetEl.querySelectorAll('.ux-tech'))
      : [];
    var fourRows = targetEl.querySelectorAll ? [].slice.call(targetEl.querySelectorAll('.ux-4s > .ux-4r')) : [];
    if (childTechs.length >= 2) {
      // 상위 묶음 노드(.g)가 여러 기술 카드를 포함할 때: 첫 자식 내용만 새지 않도록 묶음 개념 + 하위 핵심 목록으로 요약
      var gDef = targetEl.querySelector(':scope > .def');
      if (gDef) {
        data.concept = shortSentence(extractNodeText(gDef, false).replace(/^(한 줄 개념|개념)\s*:\s*/, '').trim(), 110);
      }
      var names = childTechs.map(function (ct) {
        var hd = ct.querySelector('.ux-tech-hd');
        return hd ? extractNodeText(hd, false).replace(/\s*\([^)]*\)\s*/g, ' ').trim() : '';
      }).filter(Boolean);
      if (names.length) {
        data.points.push({ kind: 'pro', label: '구성', text: names.join(' · ') });
      }
      var gTip = findMatchingSectionTip(item.secId, item.title);
      if (gTip) data.points.push({ kind: 'tip', label: '정리', text: gTip });
    } else if (fourRows.length) {
      var limit = targetEl.classList.contains('ux-tech') ? fourRows : fourRows.slice(0, 4);
      var defEl = targetEl.querySelector(':scope > .def');
      if (defEl) {
        data.concept = shortSentence(extractNodeText(defEl, false).replace(/^(한 줄 개념|개념)\s*:\s*/, '').trim(), 110);
      }
      var fallbackBg = '';
      limit.forEach(function (r) {
        var kEl = r.querySelector('.ux-4k');
        var vEl = r.querySelector('.ux-4v');
        if (!kEl || !vEl) return;
        var k = kEl.textContent.trim();
        var v = extractNodeText(vEl, false);
        if (!v) return;
        if (k === '개념' || k === '개념·배경') {
          if (!data.concept) data.concept = shortSentence(v, 110);
          return;
        }
        // 배경 보일러플레이트는 프리뷰 카드에서 생략 (개념 없을 때만 폴백)
        if (k === '배경') {
          if (!fallbackBg) fallbackBg = shortSentence(v, 95);
          return;
        }
        if (k === '약점') {
          data.points.push({ kind: 'warn', label: '주의', text: shortSentence(v, 94) });
        } else if (k === '강점' || k === '쓰임' || k === '사용처') {
          data.points.push({ kind: 'pro', label: k === '사용처' ? '사용처' : '핵심', text: shortSentence(v, 94) });
        } else {
          data.points.push({ kind: 'info', label: k, text: shortSentence(v, 90) });
        }
      });
      if (!data.concept && fallbackBg) data.concept = fallbackBg;
    } else if (targetEl.tagName === 'TR') {
      var tbl = targetEl.closest ? targetEl.closest('table') : null;
      var ths = tbl ? [].slice.call(tbl.querySelectorAll('tr:first-child th')) : [];
      var tds = [].slice.call(targetEl.querySelectorAll('td'));
      for (var i = 1; i < tds.length; i++) {
        var h = ths[i] ? extractNodeText(ths[i], false) : ('항목 ' + i);
        var val = extractNodeText(tds[i], false);
        if (!val) continue;
        if (!data.concept && i === 1) {
          data.concept = shortSentence(val, 110);
        } else {
          data.points.push({
            kind: /주의|약점|단점|한계|취약/.test(h) ? 'warn' : 'pro',
            label: truncateUnits(h, 4.2),
            text: shortSentence(val, 88)
          });
        }
      }
    } else {
      var dNode = targetEl.querySelector ? targetEl.querySelector('.def') : null;
      if (dNode) {
        data.concept = shortSentence(extractNodeText(dNode, false).replace(/^(한 줄 개념|개념)\s*:\s*/, '').trim(), 110);
      }
      var lis = targetEl.querySelectorAll ? [].slice.call(targetEl.querySelectorAll('.li')) : [];
      // <mark> 또는 주의 포인트가 있는 줄을 우선 추출
      lis.sort(function (a, b) {
        var sa = (a.querySelector('mark') ? 2 : 0) + (/주의 포인트/.test(a.textContent) ? 1 : 0);
        var sb = (b.querySelector('mark') ? 2 : 0) + (/주의 포인트/.test(b.textContent) ? 1 : 0);
        return sb - sa;
      });
      lis.slice(0, 3).forEach(function (li) {
        var lt = extractNodeText(li, false);
        if (!lt) return;
        var isWarn = /주의 포인트|약점|취약|한계|주의/.test(lt);
        lt = lt.replace(/^주의 포인트\s*:\s*/, '').trim();
        data.points.push({ kind: isWarn ? 'warn' : 'pro', label: isWarn ? '주의' : '핵심', text: shortSentence(lt, 92) });
      });
    }

    // 섹션 핵심 정리에서 해당 개념과 매칭되는 1줄 팁 추가 (중복 없고 포인트 여유 있을 때)
    if (data.points.length < 3) {
      var tip = findMatchingSectionTip(item.secId, item.title);
      if (tip) {
        var normTip = tip.slice(0, 18);
        var dup = data.points.some(function (p) { return p.text.indexOf(normTip) !== -1; }) || (data.concept.indexOf(normTip) !== -1);
        if (!dup) data.points.push({ kind: 'tip', label: '정리', text: tip });
      }
    }

    if (!data.concept && !data.points.length) {
      var fallback = extractNodeText(targetEl, false);
      if (fallback) data.concept = shortSentence(fallback, 110);
    }
    data.points = data.points.slice(0, 3);
    return data;
  }

  /* =========================================================================
   * 3. SVG 프리미티브 & 애니메이션 헬퍼
   * ========================================================================= */
  var patSeq = 0;

  function createSvgCanvas(vbW, vbH, ariaLabel, fixedSize) {
    var attrs = { 'class': 'mm-svg', viewBox: '0 0 ' + vbW + ' ' + vbH, role: 'group', 'aria-label': ariaLabel };
    if (fixedSize) { attrs.width = vbW; attrs.height = vbH; }
    var svg = svgEl('svg', attrs);
    var pid = 'mm-grid-' + (++patSeq);
    var defs = svgEl('defs');
    var pat = svgEl('pattern', { id: pid, width: 24, height: 24, patternUnits: 'userSpaceOnUse' });
    pat.appendChild(svgEl('circle', { cx: 12, cy: 12, r: 0.9, fill: '#222836' }));
    defs.appendChild(pat);
    svg.appendChild(defs);
    svg.appendChild(svgEl('rect', { x: 0, y: 0, width: vbW, height: vbH, fill: 'url(#' + pid + ')' }));
    return svg;
  }

  function drawHubCircle(parent, cx, cy, r, color, titleLines, subText, fontSize, animate) {
    var g = svgEl('g', { 'class': 'mm-hub' + (animate ? ' mm-hub-enter' : '') });
    g.appendChild(svgEl('circle', { 'class': 'mm-hub-glow', cx: cx, cy: cy, r: r + 5, stroke: color }));
    g.appendChild(svgEl('circle', { 'class': 'mm-hub-ring', cx: cx, cy: cy, r: r, stroke: color }));
    g.appendChild(svgEl('circle', { cx: cx, cy: cy, r: r - 5, fill: 'none', stroke: color, 'stroke-width': 0.8, opacity: 0.26 }));

    var fs = fontSize || 15;
    var lh = fs + 5;
    var totalH = titleLines.length * lh + (subText ? 17 : 0);
    var startY = cy - totalH / 2 + fs * 0.82;
    var t = svgEl('text', { 'class': 'mm-hub-title', x: cx, y: startY, 'text-anchor': 'middle', 'font-size': fs });
    titleLines.forEach(function (line, i) {
      t.appendChild(svgEl('tspan', { x: cx, dy: i === 0 ? 0 : lh }, line));
    });
    g.appendChild(t);
    if (subText) {
      g.appendChild(svgEl('text', {
        'class': 'mm-hub-sub', x: cx, y: startY + (titleLines.length - 1) * lh + 17,
        'text-anchor': 'middle', 'font-size': 10.8, fill: color
      }, subText));
    }
    parent.appendChild(g);
    return g;
  }

  function bezierH(x1, y1, x2, y2) {
    var dx = x2 - x1;
    var c1x = x1 + dx * 0.48;
    var c2x = x2 - dx * 0.42;
    return 'M ' + x1.toFixed(1) + ' ' + y1.toFixed(1) +
      ' C ' + c1x.toFixed(1) + ' ' + y1.toFixed(1) +
      ', ' + c2x.toFixed(1) + ' ' + y2.toFixed(1) +
      ', ' + x2.toFixed(1) + ' ' + y2.toFixed(1);
  }

  function elbowV(tx, sy, cx, ty) {
    var r = Math.min(11, Math.abs(ty - sy), Math.abs(cx - tx) * 0.45);
    var dir = ty >= sy ? 1 : -1;
    if (r < 2) return 'M ' + tx.toFixed(1) + ' ' + sy.toFixed(1) + ' L ' + cx.toFixed(1) + ' ' + ty.toFixed(1);
    return 'M ' + tx.toFixed(1) + ' ' + sy.toFixed(1) +
      ' L ' + tx.toFixed(1) + ' ' + (ty - dir * r).toFixed(1) +
      ' Q ' + tx.toFixed(1) + ' ' + ty.toFixed(1) + ', ' + (tx + r).toFixed(1) + ' ' + ty.toFixed(1) +
      ' L ' + cx.toFixed(1) + ' ' + ty.toFixed(1);
  }

  function drawBranchPath(parent, d, stroke, width, cls, animate) {
    var p = svgEl('path', {
      'class': 'mm-branch' + (cls ? ' ' + cls : '') + (animate ? ' mm-branch-enter' : ''),
      d: d,
      stroke: stroke,
      'stroke-width': width
    });
    parent.appendChild(p);
    if (animate && !prefersReducedMotion()) {
      try {
        var len = Math.ceil(p.getTotalLength() || 320);
        p.style.setProperty('--mm-path-len', String(len));
      } catch (e) {
        p.style.setProperty('--mm-path-len', '320');
      }
    }
    return p;
  }

  function bindNodeClick(g, onActivate, shouldIgnoreClick) {
    g.setAttribute('tabindex', '0');
    g.setAttribute('role', 'button');
    g.addEventListener('click', function (e) {
      e.stopPropagation();
      if (shouldIgnoreClick && shouldIgnoreClick()) return;
      onActivate(g);
    });
    g.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        onActivate(g);
      }
    });
  }

  function drawCard(parent, opts) {
    var x = opts.x;
    var y = opts.y;
    var w = opts.w;
    var h = opts.h;
    var color = opts.color;
    var lines = opts.lines || [''];
    var fs = opts.fontSize || 12.6;
    var lh = fs + 4.5;
    var metaLeft = opts.metaLeft || '';
    var badges = opts.badges || [];
    var isLeaf = !!opts.isLeaf;

    var cls = 'mm-node' +
      (isLeaf ? ' is-leaf' : '') +
      (opts.isGroup ? ' is-group' : '') +
      (opts.selected ? ' is-selected' : '') +
      (opts.matched ? ' is-match' : '') +
      (opts.dimmed ? ' is-dim' : '') +
      (opts.animate ? ' mm-node-enter' : '');

    var g = svgEl('g', {
      'class': cls,
      'aria-label': opts.ariaLabel || lines.join(' '),
      'data-mm-id': opts.nodeId || ''
    });
    g.style.setProperty('--mm-node-accent', color);
    if (opts.animate && opts.staggerMs !== undefined) {
      g.style.setProperty('--mm-stagger', Math.min(110, opts.staggerMs) + 'ms');
    }

    var rx = isLeaf ? 8 : 11;
    g.appendChild(svgEl('rect', { 'class': 'mm-node-box', x: x, y: y, width: w, height: h, rx: rx, ry: rx }));
    g.appendChild(svgEl('rect', {
      x: x + (isLeaf ? 8 : 10),
      y: y + h - (isLeaf ? 3.2 : 3.8),
      width: Math.max(12, w - (isLeaf ? 16 : 20)),
      height: isLeaf ? 2.6 : 3.2,
      rx: 1.5,
      fill: color,
      opacity: opts.dimmed ? 0.35 : 0.92
    }));

    if (opts.selected || opts.matched || opts.doneFill) {
      g.appendChild(svgEl('rect', {
        x: x + 1, y: y + 1, width: w - 2, height: h - 2, rx: rx - 1, ry: rx - 1, fill: color,
        opacity: (opts.selected || opts.matched) ? 0.12 : 0.075
      }));
    }

    var padX = isLeaf ? 10 : 12;
    var subText = opts.subText || '';
    var hasHeader = !!(metaLeft || badges.length);
    var inlineBadgesOnly = !metaLeft && badges.length > 0 && (h <= 38 || !!subText);

    if (hasHeader && !inlineBadgesOnly) {
      var hy = y + 16;
      if (metaLeft) {
        g.appendChild(svgEl('circle', { cx: x + padX + 3, cy: hy - 3.5, r: 3, fill: color }));
        g.appendChild(svgEl('text', { x: x + padX + 10, y: hy, 'font-size': 10.5, 'font-weight': 800, fill: color }, metaLeft));
      }
      var bx = x + w - padX;
      for (var bi = badges.length - 1; bi >= 0; bi--) {
        var b = badges[bi];
        var bw = Math.max(20, Math.round(textUnits(b.text) * 9.8 + 10));
        bx -= bw;
        var bgAttrs = { 'class': 'mm-badge-g' + (b.cls ? ' ' + b.cls : '') };
        if (b.shortsState) bgAttrs['data-mm-shorts-state'] = b.shortsState;
        var bg = svgEl('g', bgAttrs);
        bg.appendChild(svgEl('rect', {
          x: bx, y: y + 6, width: bw, height: 15, rx: 7.5,
          fill: b.bg || 'rgba(255,255,255,0.06)', stroke: b.stroke || b.color || '#64748b', 'stroke-width': 0.8, 'stroke-opacity': 0.65
        }));
        bg.appendChild(svgEl('text', {
          x: bx + bw / 2, y: y + 16.6, 'text-anchor': 'middle', 'font-size': 9.8, 'font-weight': 700, fill: b.color || '#cbd5e1'
        }, b.text));
        g.appendChild(bg);
        bx -= 4;
      }
    } else if (inlineBadgesOnly) {
      var ibx = x + w - padX;
      var iby = subText ? (y + 9) : (y + (h - 16) / 2);
      for (var ibi = badges.length - 1; ibi >= 0; ibi--) {
        var ib = badges[ibi];
        var ibw = Math.max(20, Math.round(textUnits(ib.text) * 9.8 + 10));
        ibx -= ibw;
        var ibgAttrs = { 'class': 'mm-badge-g' + (ib.cls ? ' ' + ib.cls : '') };
        if (ib.shortsState) ibgAttrs['data-mm-shorts-state'] = ib.shortsState;
        var ibg = svgEl('g', ibgAttrs);
        ibg.appendChild(svgEl('rect', {
          x: ibx, y: iby, width: ibw, height: 16, rx: 8,
          fill: ib.bg || 'rgba(255,255,255,0.06)', stroke: ib.stroke || ib.color || '#64748b', 'stroke-width': 0.8, 'stroke-opacity': 0.65
        }));
        ibg.appendChild(svgEl('text', {
          x: ibx + ibw / 2, y: iby + 11.2, 'text-anchor': 'middle', 'font-size': 9.8, 'font-weight': 700, fill: ib.color || '#cbd5e1'
        }, ib.text));
        g.appendChild(ibg);
        ibx -= 4;
      }
    }

    if (subText) {
      var titleY = y + 21.5;
      var tTop = svgEl('text', { 'class': 'mm-node-title', x: x + padX, y: titleY, 'font-size': fs });
      tTop.appendChild(svgEl('tspan', { x: x + padX, dy: 0 }, lines[0] || ''));
      g.appendChild(tTop);
      g.appendChild(svgEl('text', {
        'class': 'mm-node-sub', x: x + padX, y: y + 41.5,
        'font-size': 10.5, 'font-weight': 500, fill: '#94A3B8'
      }, subText));
    } else {
      var bodyTop = (hasHeader && !inlineBadgesOnly) ? y + 23 : y + 4;
      var bodyBottom = y + h - (isLeaf ? 5 : 6);
      var bodyMid = (bodyTop + bodyBottom) / 2;
      var blockH = lines.length * lh;
      var firstY = bodyMid - blockH / 2 + fs * 0.82;

      var txt = svgEl('text', { 'class': 'mm-node-title', x: x + padX, y: firstY, 'font-size': fs });
      lines.forEach(function (ln, li) {
        txt.appendChild(svgEl('tspan', { x: x + padX, dy: li === 0 ? 0 : lh }, ln));
      });
      g.appendChild(txt);
    }

    if (opts.onClick) bindNodeClick(g, opts.onClick, opts.shouldIgnoreClick);
    parent.appendChild(g);
    return g;
  }

  /* =========================================================================
   * 4. 본문 카드 직행 점프 (리프 / 숏츠)
   * ========================================================================= */
  var pendingJump = null;

  function scrollCardIntoView(targetEl) {
    if (!targetEl) return;
    try {
      targetEl.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
    } catch (e) {
      var rect = targetEl.getBoundingClientRect();
      global.scrollTo(0, Math.max(0, global.pageYOffset + rect.top - 120));
    }
  }

  function ensureUnfolded(groupEl) {
    if (!groupEl || !groupEl.classList.contains('ux-folded')) return;
    var foldBtn = groupEl.querySelector('.ux-fold-btn');
    if (foldBtn) foldBtn.click();
    else groupEl.classList.remove('ux-folded');
  }

  function executeJump(info) {
    if (!info) return;
    var sec = doc.getElementById(info.secId);
    if (!sec) return;

    var desiredTab = info.tab || (info.mode === 'shorts' ? 'video' : (info.targetEl ? 'read' : 'video'));
    if (global.StudyFocus && typeof global.StudyFocus.setTab === 'function') {
      global.StudyFocus.setTab(info.secId, desiredTab);
    }

    if (desiredTab === 'video' || info.mode === 'shorts') {
      global.scrollTo(0, 0);
      return;
    }

    var ctrl = secControllers[info.secId];
    if (ctrl && ctrl.focusOnly) ctrl.clearFocus();

    [].slice.call(sec.querySelectorAll('.mm-card-focus')).forEach(function (n) {
      n.classList.remove('mm-card-focus', 'mm-card-pulse');
    });
    if (info.groupEl) ensureUnfolded(info.groupEl);

    var target = info.targetEl;
    if (target) {
      target.style.setProperty('--mm-focus-color', info.color || '#38BDF8');
      target.classList.add('mm-card-focus');
      void target.offsetWidth;
      target.classList.add('mm-card-pulse');
      scrollCardIntoView(target);
    }
  }

  function launchGroupStudy(grp) {
    if (!grp || !grp.subs || !grp.subs.length) return;
    closePreviewDrawer();
    jumpToSectionTarget({ secId: grp.subs[0].id, tab: 'video' });
  }

  function openSubPreview(sub) {
    if (!sub) return;
    closePreviewDrawer();
    jumpToSectionTarget({ secId: sub.id, tab: 'video' });
  }

  function jumpToSectionTarget(info) {
    if (!info || !info.secId) return;
    exitFullscreen();
    var curHash = decodeURIComponent((global.location.hash || '').replace(/^#/, ''));
    if (curHash === info.secId) {
      executeJump(info);
      return;
    }
    pendingJump = info;
    global.location.hash = '#' + info.secId;
  }

  /* =========================================================================
   * 5. 홈 풀뷰포트 7대 영역 · 4단 프레지 줌인 마인드맵
   *    - Depth 0: 정보보호론 → 7대 대영역 → 18개 중분류 (또는 3단: 55 소단원 포함)
   *    - Depth 1: 대영역 집중 (예: Part 2 암호학 → 4대 중분류 → 14 소단원)
   *    - Depth 2: 중분류 집중 (예: 대칭키 암호 → 소단원 → 세부 기술 리프 + 우측 프리뷰)
   *    - Depth 3: 소단원 집중 (영역 → 세부 기술 리프 + 우측 프리뷰 + 본문/숏츠 바로가기)
   * ========================================================================= */
  var tocShell = null;
  var tocRefs = {};
  var tocState = {
    overviewDepth: mmStore.overviewDepth, // 2 = 대영역·중분류 | 3 = 소단원 전체
    depth: 0,                             // 0 = 루트 | 1 = 대영역 | 2 = 중분류 | 3 = 소단원
    partId: null,
    groupId: null,
    subId: null,
    selectedLeafId: null,
    drawerItem: null,
    filter: 'all',
    query: '',
    autoDepthBySearch: false,
    fullscreen: false,
    transitioning: false
  };

  var pz = {
    scale: 1, tx: 0, ty: 0, svgW: 1180, svgH: 720,
    dragging: false, startX: 0, startY: 0, origTx: 0, origTy: 0, moved: 0, justDragged: false
  };

  function clampScale(s) { return Math.max(0.22, Math.min(2.4, s)); }

  function applyTransform() {
    if (!tocRefs.panLayer) return;
    if (tocRefs.viewport) {
      if (tocRefs.viewport.scrollLeft) tocRefs.viewport.scrollLeft = 0;
      if (tocRefs.viewport.scrollTop) tocRefs.viewport.scrollTop = 0;
    }
    tocRefs.panLayer.style.transform =
      'translate(' + pz.tx.toFixed(1) + 'px, ' + pz.ty.toFixed(1) + 'px) scale(' + pz.scale.toFixed(4) + ')';
    if (tocRefs.zoomPct) tocRefs.zoomPct.textContent = Math.round(pz.scale * 100) + '%';
  }

  function fitViewport(mode) {
    if (!tocRefs.viewport) return;
    var vpW = tocRefs.viewport.clientWidth || 1200;
    var vpH = tocRefs.viewport.clientHeight || 640;
    var pad = 16;

    if (mode === 'fitAll') {
      var sAll = clampScale(Math.min(1.04, (vpW - pad * 2) / pz.svgW, (vpH - pad * 2) / pz.svgH));
      pz.scale = sAll;
      pz.tx = (vpW - pz.svgW * sAll) / 2;
      pz.ty = (vpH - pz.svgH * sAll) / 2;
    } else if (mode === 'compactTop') {
      var sMob = clampScale(Math.min(1, (vpW - 10) / pz.svgW));
      pz.scale = sMob;
      pz.tx = (vpW - pz.svgW * sMob) / 2;
      pz.ty = 10;
    } else if (mode === 'hubCenter') {
      var sW = clampScale(Math.min(1.04, (vpW - pad * 2) / pz.svgW, (vpH - pad * 2) / pz.svgH));
      pz.scale = sW;
      pz.tx = (vpW - pz.svgW * sW) / 2;
      pz.ty = (vpH - pz.svgH * sW) / 2;
    } else if (mode === 'universeCenter') {
      var sUni = clampScale(Math.min(0.88, (vpW - 28) / pz.svgW, (vpH - 28) / pz.svgH));
      pz.scale = sUni;
      pz.tx = (vpW - pz.svgW * sUni) / 2;
      pz.ty = (vpH - pz.svgH * sUni) / 2;
    }
    applyTransform();
  }

  function focusSvgPoint(svgX, svgY, targetScale) {
    if (!tocRefs.viewport) return;
    var vpW = tocRefs.viewport.clientWidth || 1200;
    var vpH = tocRefs.viewport.clientHeight || 640;
    var s = clampScale(targetScale || pz.scale);
    pz.scale = s;
    pz.tx = vpW / 2 - svgX * s;
    pz.ty = vpH / 2 - svgY * s;
    applyTransform();
  }

  function zoomAroundCenter(factor) {
    if (!tocRefs.viewport) return;
    var vpW = tocRefs.viewport.clientWidth || 1200;
    var vpH = tocRefs.viewport.clientHeight || 640;
    var cx = vpW / 2;
    var cy = vpH / 2;
    var oldS = pz.scale;
    var newS = clampScale(oldS * factor);
    pz.tx = cx - ((cx - pz.tx) / oldS) * newS;
    pz.ty = cy - ((cy - pz.ty) / oldS) * newS;
    pz.scale = newS;
    applyTransform();
  }

  function bindPanZoom(viewport) {
    viewport.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      pz.dragging = true;
      pz.startX = e.clientX;
      pz.startY = e.clientY;
      pz.origTx = pz.tx;
      pz.origTy = pz.ty;
      pz.moved = 0;
      viewport.classList.add('is-panning');
    });
    global.addEventListener('pointermove', function (e) {
      if (!pz.dragging) return;
      var dx = e.clientX - pz.startX;
      var dy = e.clientY - pz.startY;
      pz.moved = Math.max(pz.moved, Math.abs(dx) + Math.abs(dy));
      if (pz.moved >= 7) {
        pz.tx = pz.origTx + dx;
        pz.ty = pz.origTy + dy;
        applyTransform();
      }
    });
    function endPan() {
      if (!pz.dragging) return;
      pz.dragging = false;
      viewport.classList.remove('is-panning');
      if (pz.moved >= 6) {
        pz.justDragged = true;
        global.setTimeout(function () { pz.justDragged = false; }, 60);
      }
    }
    global.addEventListener('pointerup', endPan);
    global.addEventListener('pointercancel', endPan);
    viewport.addEventListener('wheel', function (e) {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoomAroundCenter(e.deltaY < 0 ? 1.14 : 0.88);
    }, { passive: false });
  }

  function ignoreClickAfterDrag() { return pz.justDragged; }

  /* 전체화면 토글 */
  function setFullscreen(on) {
    tocState.fullscreen = !!on;
    doc.body.classList.toggle('mm-is-fullscreen', tocState.fullscreen);
    if (tocRefs.fsBtn) {
      tocRefs.fsBtn.setAttribute('aria-pressed', tocState.fullscreen ? 'true' : 'false');
      tocRefs.fsBtn.textContent = tocState.fullscreen ? '✕ 전체화면 종료' : '⛶ 전체화면';
      tocRefs.fsBtn.classList.toggle('is-on', tocState.fullscreen);
    }
    global.setTimeout(function () { fitViewport(lastFitMode); }, 40);
  }

  function exitFullscreen() {
    if (tocState.fullscreen) setFullscreen(false);
  }

  /* 모든 노드 클릭 = 프리뷰 거치지 않고 바로 해당 학습 페이지로 직행 */
  function openPreviewDrawer(item) {
    if (!item || !item.secId) return;
    closePreviewDrawer();
    jumpToSectionTarget({
      secId: item.secId,
      targetEl: item.targetEl || null,
      groupEl: item.groupEl || null,
      tab: item.isSub ? 'video' : 'read'
    });
  }

  function _legacyOpenPreviewDrawerUnused(item) {
    if (!tocRefs.drawer || !item) return;
    tocState.drawerItem = item;
    tocState.selectedLeafId = item.nodeId || item.id || null;

    var sub = graph.secMap[item.secId];
    var grp = sub ? graph.groupMap[sub.groupId] : null;
    var part = sub ? graph.partMap[sub.partId] : null;

    clearNode(tocRefs.drawerMeta);
    var kickerTxt = (part ? (part.num + ' · ') : '') + (grp ? (grp.name + ' · ') : '') + (sub ? sub.id : '');
    var kicker = el('span', 'mm-drawer-kicker', kickerTxt);
    kicker.style.color = item.color || '#38BDF8';
    tocRefs.drawerMeta.appendChild(kicker);
    tocRefs.drawerMeta.appendChild(el('div', 'mm-drawer-title', item.title));
    if (item.en) tocRefs.drawerMeta.appendChild(el('div', 'mm-drawer-en', item.en));

    clearNode(tocRefs.drawerBody);
    var pv = extractPreviewData(item);

    // ① 한눈에 개념 (형식 박스 없이 짧고 또렷한 리드 문장)
    if (pv.concept) {
      var leadWrap = el('div', 'mm-pv-lead-wrap');
      leadWrap.appendChild(el('div', 'mm-pv-sec-lbl', '한 줄 개념'));
      leadWrap.appendChild(el('p', 'mm-pv-lead', pv.concept));
      tocRefs.drawerBody.appendChild(leadWrap);
    }

    // ② 핵심 키워드 칩 (0.5초 스캔)
    if (pv.keywords.length) {
      var tagsWrap = el('div', 'mm-pv-tags');
      pv.keywords.forEach(function (kw) {
        tagsWrap.appendChild(el('span', 'mm-pv-tag', kw));
      });
      tocRefs.drawerBody.appendChild(tagsWrap);
    }

    // ③ 핵심 포인트 (짧막한 불릿 2~3개)
    if (pv.points.length) {
      var ptSec = el('div', 'mm-pv-pts');
      ptSec.appendChild(el('div', 'mm-pv-sec-lbl is-gold', '핵심 포인트'));
      var ul = el('ul', 'mm-pv-list');
      pv.points.forEach(function (p) {
        var li = el('li', 'mm-pv-pt is-' + p.kind);
        li.appendChild(el('span', 'mm-pv-badge is-' + p.kind, p.label));
        li.appendChild(el('span', 'mm-pv-txt', p.text));
        ul.appendChild(li);
      });
      ptSec.appendChild(ul);
      tocRefs.drawerBody.appendChild(ptSec);
    }

    // 하단 버튼(소단원 미리보기 vs 세부 개념 리프 구분)
    if (tocRefs.drawerJump) {
      tocRefs.drawerJump.textContent = item.isSub ? '🎬 이해 영상으로 학습 →' : '해당 카드로 이동 →';
    }
    if (tocRefs.drawerShort) {
      var sMap = getShortsBySec();
      if (item.isSub) {
        tocRefs.drawerShort.textContent = '📖 개념 읽기';
        tocRefs.drawerShort.style.display = '';
      } else {
        tocRefs.drawerShort.textContent = '🎬 숏츠';
        tocRefs.drawerShort.style.display = (sub && sMap[sub.id]) ? '' : 'none';
      }
    }

    tocRefs.drawer.classList.add('is-open');
    tocRefs.drawer.setAttribute('aria-hidden', 'false');

    if (!isCompactWidth(tocRefs.viewport) && tocRefs.viewport) {
      var availW = Math.max(420, (tocRefs.viewport.clientWidth || 1200) - 392);
      var vpH = tocRefs.viewport.clientHeight || 640;
      var sFit = clampScale(Math.min(0.92, (availW - 24) / pz.svgW, (vpH - 28) / pz.svgH));
      pz.scale = sFit;
      pz.tx = (availW - pz.svgW * sFit) / 2;
      pz.ty = (vpH - pz.svgH * sFit) / 2;
      applyTransform();
    }

    [].slice.call(tocRefs.panLayer.querySelectorAll('.mm-node.is-selected')).forEach(function (n) {
      n.classList.remove('is-selected');
    });
    if (tocState.selectedLeafId) {
      var sel = tocRefs.panLayer.querySelector('[data-mm-id="' + tocState.selectedLeafId + '"]');
      if (sel) sel.classList.add('is-selected');
    }
  }

  function closePreviewDrawer() {
    if (!tocRefs.drawer) return;
    tocState.drawerItem = null;
    tocState.selectedLeafId = null;
    tocRefs.drawer.classList.remove('is-open');
    tocRefs.drawer.setAttribute('aria-hidden', 'true');
    if (tocRefs.panLayer) {
      [].slice.call(tocRefs.panLayer.querySelectorAll('.mm-node.is-selected')).forEach(function (n) {
        n.classList.remove('is-selected');
      });
    }
  }

  /* Prezi식 260ms 줌인 / 220ms 줌아웃 전환 오케스트레이터 */
  function transitionZoomIn(clickedNodeEl, coordKey, onCommit) {
    pz.dragging = false;
    closePreviewDrawer();
    if (prefersReducedMotion() || tocState.transitioning || !tocRefs.panLayer || !tocRefs.viewport) {
      onCommit();
      renderTocMindmap(true, true);
      return;
    }
    tocState.transitioning = true;
    var layer = tocRefs.panLayer;
    var vpW = tocRefs.viewport.clientWidth || 1200;
    var vpH = tocRefs.viewport.clientHeight || 640;

    [].slice.call(layer.querySelectorAll('.mm-node, .mm-branch')).forEach(function (n) {
      if (n !== clickedNodeEl) n.classList.add('mm-fade-out');
    });
    if (clickedNodeEl) clickedNodeEl.classList.add('mm-zoom-target');

    var pt = lastCoords[coordKey];
    layer.classList.add('is-zooming-in');
    if (pt) {
      var z2 = clampScale(pz.scale * 1.75);
      pz.tx = vpW / 2 - pt.cx * z2;
      pz.ty = vpH / 2 - pt.cy * z2;
      pz.scale = z2;
      applyTransform();
    }

    global.setTimeout(function () {
      layer.classList.remove('is-zooming-in');
      tocState.transitioning = false;
      onCommit();
      renderTocMindmap(true, true);
    }, 260);
  }

  function transitionZoomOut(onCommit) {
    pz.dragging = false;
    closePreviewDrawer();
    if (prefersReducedMotion() || tocState.transitioning || !tocRefs.panLayer || !tocRefs.viewport) {
      onCommit();
      renderTocMindmap(true, true);
      return;
    }
    tocState.transitioning = true;
    var layer = tocRefs.panLayer;
    var vpW = tocRefs.viewport.clientWidth || 1200;
    var vpH = tocRefs.viewport.clientHeight || 640;

    layer.classList.add('is-zooming-out');
    var zOut = clampScale(pz.scale * 0.68);
    pz.tx = vpW / 2 - (pz.svgW / 2) * zOut;
    pz.ty = vpH / 2 - (pz.svgH / 2) * zOut;
    pz.scale = zOut;
    applyTransform();

    global.setTimeout(function () {
      layer.classList.remove('is-zooming-out');
      tocState.transitioning = false;
      onCommit();
      renderTocMindmap(true, true);
    }, 220);
  }

  function goUpDepth() {
    if (tocState.depth === 3) {
      transitionZoomOut(function () {
        tocState.depth = 2;
        tocState.subId = null;
      });
    } else if (tocState.depth === 2) {
      transitionZoomOut(function () {
        tocState.depth = 1;
        tocState.groupId = null;
        tocState.subId = null;
      });
    } else if (tocState.depth === 1) {
      transitionZoomOut(function () {
        tocState.depth = 0;
        tocState.partId = null;
        tocState.groupId = null;
        tocState.subId = null;
      });
    }
  }

  /* 검색 매칭 계산 (대영역 · 중분류 · 소단원 · 세부 개념) */
  function computeSearchMatch(rawQuery) {
    var q = String(rawQuery || '').trim().toLowerCase();
    if (!q) return { active: false, parts: {}, groups: {}, subs: {}, leaves: {}, count: 0, subOrLeafHits: 0, firstKey: null };

    var parts = {};
    var groups = {};
    var subs = {};
    var leaves = {};
    var count = 0;
    var subOrLeafHits = 0;
    var firstKey = null;

    graph.parts.forEach(function (part) {
      if (part.searchText.indexOf(q) >= 0) {
        parts[part.id] = 'direct';
        count++;
        if (!firstKey) firstKey = 'part:' + part.id;
      }
      part.groups.forEach(function (grp) {
        if (grp.searchText.indexOf(q) >= 0) {
          groups[grp.id] = 'direct';
          if (!parts[part.id]) parts[part.id] = 'path';
          count++;
          if (!firstKey) firstKey = 'group:' + grp.id;
        }
        grp.subs.forEach(function (sub) {
          if (sub.searchText.indexOf(q) >= 0) {
            subs[sub.id] = 'direct';
            if (!groups[grp.id]) groups[grp.id] = 'path';
            if (!parts[part.id]) parts[part.id] = 'path';
            count++;
            subOrLeafHits++;
            if (!firstKey) firstKey = 'sub:' + sub.id;
          }
          sub.leaves.forEach(function (lf) {
            if (lf.searchText.indexOf(q) >= 0) {
              leaves[lf.id] = 'direct';
              if (!subs[sub.id]) subs[sub.id] = 'path';
              if (!groups[grp.id]) groups[grp.id] = 'path';
              if (!parts[part.id]) parts[part.id] = 'path';
              count++;
              subOrLeafHits++;
              if (!firstKey || firstKey.indexOf('leaf:') !== 0) firstKey = 'leaf:' + lf.id;
            }
          });
        });
      });
    });
    return { active: true, parts: parts, groups: groups, subs: subs, leaves: leaves, count: count, subOrLeafHits: subOrLeafHits, firstKey: firstKey };
  }

  function listStats(subs, prog) {
    var done = 0;
    var hard = 0;
    subs.forEach(function (s) {
      if (prog.done[s.id]) done++;
      if (prog.hard[s.id]) hard++;
    });
    return { total: subs.length, done: done, hard: hard };
  }

  /* 숏츠 ▶ 아이콘 규칙: 영상 보유 단원은 모두 표시(미시청=연한 회색, 완료=선명한 블루), 미보유 단원만 미표시 */
  function subStatusBadges(sub, prog) {
    var badges = [];
    if (prog.done[sub.id]) badges.push({ text: '✓', color: '#86dfa1', bg: 'rgba(52,211,153,0.18)', stroke: '#34d399' });
    else if (prog.hard[sub.id]) badges.push({ text: '★', color: '#f6df9e', bg: 'rgba(240,202,114,0.18)', stroke: '#f0ca72' });

    if (prog.secToShort[sub.id]) {
      if (prog.watchedSec[sub.id]) {
        badges.push({ text: '▶', cls: 'is-shorts-watched', shortsState: 'watched', color: '#38BDF8', bg: 'rgba(56,189,248,0.24)', stroke: '#38BDF8' });
      } else {
        badges.push({ text: '▶', cls: 'is-shorts-unwatched', shortsState: 'unwatched', color: '#94A3B8', bg: 'rgba(148,163,184,0.12)', stroke: '#64748B' });
      }
    }
    return badges;
  }

  function groupShortsBadge(grp, prog) {
    var total = 0;
    var watched = 0;
    grp.subs.forEach(function (s) {
      if (prog.secToShort[s.id]) {
        total++;
        if (prog.watchedSec[s.id]) watched++;
      }
    });
    if (!total) return null;
    if (watched === total) {
      return { text: '▶ ' + watched + '/' + total, cls: 'is-shorts-watched', shortsState: 'watched', color: '#38BDF8', bg: 'rgba(56,189,248,0.22)', stroke: '#38BDF8' };
    }
    if (watched > 0) {
      return { text: '▶ ' + watched + '/' + total, cls: 'is-shorts-watched', shortsState: 'watched', color: '#7dd3fc', bg: 'rgba(56,189,248,0.14)', stroke: '#38BDF8' };
    }
    return { text: '▶ ' + total, cls: 'is-shorts-unwatched', shortsState: 'unwatched', color: '#94A3B8', bg: 'rgba(148,163,184,0.10)', stroke: '#64748B' };
  }

  function updateTocStatsChips(prog) {
    var doneCnt = 0;
    var hardCnt = 0;
    var shortTot = 0;
    var shortDone = 0;
    graph.parts.forEach(function (p) {
      p.subs.forEach(function (s) {
        if (prog.done[s.id]) doneCnt++;
        if (prog.hard[s.id]) hardCnt++;
        if (prog.secToShort[s.id]) {
          shortTot++;
          if (prog.watchedSec[s.id]) shortDone++;
        }
      });
    });
    if (tocRefs.statDone) tocRefs.statDone.textContent = '✓ 외움 ' + doneCnt + '/' + graph.totalSubs;
    if (tocRefs.statHard) tocRefs.statHard.textContent = '★ 헷갈림 ' + hardCnt;
    if (tocRefs.statShort) tocRefs.statShort.textContent = '▶ 숏츠 ' + shortDone + '/' + shortTot;
  }

  /* -----------------------------------------------------------------------
   * Depth 0 데스크톱 (기본 2단: 정보보호론 → 7대 대영역 → 18개 중분류 개념 묶음)
   * ----------------------------------------------------------------------- */
  function groupSubPreviewText(grp, maxUnits) {
    if (!grp || !grp.subs || !grp.subs.length) return '';
    var show = grp.subs.slice(0, 3).map(function (s) {
      var m = s.id.match(/^p\d+-(\d+)$/);
      var num = m ? (m[1].length < 2 ? '0' + m[1] : m[1]) : '';
      var t = String(s.title || '').replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
      if (textUnits(t) > 7.4) t = truncateUnits(t, 7.1);
      return (num ? num + ' ' : '') + t;
    });
    var joined = show.join(' · ');
    if (grp.subs.length > 3) joined += ' 외 +' + (grp.subs.length - 3);
    return truncateUnits(joined, maxUnits || 26);
  }

  function buildDepth0Desktop2(prog, match, animate) {
    var W = 1300;
    var partW = 190;
    var partH = 64;
    var grpW = 296;
    var grpH = 56;
    var grpGap = 9;
    var partGap = 22;
    var padTop = 24;
    var hubR = 60;
    var cx = W / 2;

    // 좌측 3대 영역(Part 1·2·3 = 중분류 8개) / 우측 4대 영역(Part 4·5·6·7 = 중분류 10개) 균형 배치
    var leftParts = graph.parts.slice(0, 3);
    var rightParts = graph.parts.slice(3);

    function layoutSide(list) {
      var blocks = [];
      var y = padTop;
      list.forEach(function (p) {
        var grpsH = p.groups.length * grpH + Math.max(0, p.groups.length - 1) * grpGap;
        var bh = Math.max(partH, grpsH);
        var py = y + (bh - partH) / 2;
        var gItems = [];
        var gy = y + (bh - grpsH) / 2;
        p.groups.forEach(function (g) { gItems.push({ grp: g, y: gy, h: grpH }); gy += grpH + grpGap; });
        blocks.push({ part: p, py: py, ph: partH, groups: gItems });
        y += bh + partGap;
      });
      return { blocks: blocks, totalH: y - partGap + padTop };
    }

    var L = layoutSide(leftParts);
    var R = layoutSide(rightParts);
    var H = Math.max(L.totalH, R.totalH, 560);
    var cy = H / 2;

    var svg = createSvgCanvas(W, H, '정보보호론 7대 영역 · 18개 중분류 개념 계보 마인드맵', true);
    var bLayer = svgEl('g');
    var nLayer = svgEl('g');
    svg.appendChild(bLayer);
    svg.appendChild(nLayer);
    var coords = {};
    var nodeSeq = 0;

    function drawSide(layout, side) {
      var offsetY = (H - layout.totalH) / 2;
      var pX = side === 'left' ? (cx - hubR - 54 - partW) : (cx + hubR + 54);
      var gX = side === 'left' ? 18 : (W - 18 - grpW);

      layout.blocks.forEach(function (blk) {
        var p = blk.part;
        var st = listStats(p.subs, prog);
        var py = blk.py + offsetY;
        var pMidY = py + blk.ph / 2;
        var pMatch = match.active ? !!match.parts[p.id] : false;
        var pDim = match.active && !pMatch;

        var hStart = side === 'left' ? (cx - hubR + 2) : (cx + hubR - 2);
        var pIn = side === 'left' ? (pX + partW) : pX;
        var pOut = side === 'left' ? pX : (pX + partW);

        drawBranchPath(bLayer, bezierH(hStart, cy, pIn, pMidY), p.color, pMatch ? 4.2 : 3.2, pMatch ? 'is-hi' : (pDim ? 'is-dim' : ''), animate);
        coords['part:' + p.id] = { cx: pX + partW / 2, cy: pMidY };

        drawCard(nLayer, {
          nodeId: 'part:' + p.id,
          x: pX, y: py, w: partW, h: blk.ph, color: p.color,
          metaLeft: partDongLabel(p.id, false),
          badges: [{ text: st.done + '/' + st.total, color: st.done ? '#86dfa1' : '#8490a4', bg: 'rgba(255,255,255,0.05)' }],
          lines: wrapKorean(p.name, 13, 2),
          fontSize: 13.4, matched: pMatch, dimmed: pDim,
          doneFill: st.done > 0 && st.done === st.total,
          animate: animate, staggerMs: (nodeSeq++) * 20,
          ariaLabel: partDongLabel(p.id, false) + ' ' + p.name + ' 줌인 펼치기',
          shouldIgnoreClick: ignoreClickAfterDrag,
          onClick: function (gEl) {
            transitionZoomIn(gEl, 'part:' + p.id, function () {
              tocState.depth = 1;
              tocState.partId = p.id;
              tocState.groupId = null;
              tocState.subId = null;
            });
          }
        });

        blk.groups.forEach(function (gi) {
          var grp = gi.grp;
          var gy = gi.y + offsetY;
          var gMidY = gy + gi.h / 2;
          var gIn = side === 'left' ? (gX + grpW) : gX;
          var gMatch = match.active ? !!match.groups[grp.id] : false;
          var gDim = match.active && !gMatch;
          var gBadges = [{ text: grp.subs.length + '단원', color: '#cbd5e1', bg: 'rgba(255,255,255,0.05)', stroke: '#475569' }];
          var sBadge = groupShortsBadge(grp, prog);
          if (sBadge) gBadges.push(sBadge);

          drawBranchPath(bLayer, bezierH(pOut, pMidY, gIn, gMidY), p.color, gMatch ? 3.2 : 2.1, gMatch ? 'is-hi' : (gDim ? 'is-dim' : ''), animate);
          coords['group:' + grp.id] = { cx: gX + grpW / 2, cy: gMidY };

          drawCard(nLayer, {
            nodeId: 'group:' + grp.id,
            x: gX, y: gy, w: grpW, h: gi.h, color: p.color,
            isGroup: true,
            badges: gBadges,
            lines: [truncateUnits(grp.name, 14)],
            subText: groupSubPreviewText(grp, 26.8),
            fontSize: 12.6, isLeaf: false, matched: gMatch, dimmed: gDim,
            animate: animate, staggerMs: Math.min(200, (nodeSeq++) * 10),
            ariaLabel: grp.name + ' 하위 소단원 펼치기',
            shouldIgnoreClick: ignoreClickAfterDrag,
            onClick: function (gEl) {
              transitionZoomIn(gEl, 'group:' + grp.id, function () {
                tocState.depth = 2;
                tocState.partId = p.id;
                tocState.groupId = grp.id;
                tocState.subId = null;
              });
            }
          });
        });
      });
    }

    drawSide(L, 'left');
    drawSide(R, 'right');
    drawHubCircle(nLayer, cx, cy, hubR, '#38BDF8', ['정보보호론'], '7동 궁전 · ' + graph.totalSubs + '호실', 15.5, animate);
    return { svg: svg, w: W, h: H, coords: coords, fitMode: 'fitAll' };
  }

  /* -----------------------------------------------------------------------
   * Depth 0 데스크톱 (3단 전체: 정보보호론 → 7대 대영역 → 18개 중분류 → 55 소단원)
   * ----------------------------------------------------------------------- */
  function buildDepth0Desktop3(prog, match, animate) {
    var W = 1660;
    var hubR = 60;
    var cx = W / 2;
    var partW = 164;
    var partH = 60;
    var grpW = 198;
    var grpH = 44;
    var subW = 264;
    var subH = 32;
    var subGap = 5;
    var grpGap = 12;
    var partGap = 24;
    var padTop = 26;

    var leftParts = graph.parts.slice(0, 3);
    var rightParts = graph.parts.slice(3);

    function layoutSide(list) {
      var pBlocks = [];
      var y = padTop;
      list.forEach(function (p) {
        var gStartY = y;
        var gBlocks = [];
        p.groups.forEach(function (grp) {
          var sCnt = grp.subs.length;
          var sTotH = sCnt ? (sCnt * subH + (sCnt - 1) * subGap) : 0;
          var gBlockH = Math.max(grpH, sTotH);
          var gy = y + (gBlockH - grpH) / 2;
          var sy = y + (gBlockH - sTotH) / 2;
          var sItems = [];
          grp.subs.forEach(function (sub) { sItems.push({ sub: sub, y: sy, h: subH }); sy += subH + subGap; });
          gBlocks.push({ grp: grp, y: gy, h: grpH, subs: sItems });
          y += gBlockH + grpGap;
        });
        var pBlockH = Math.max(partH, (y - grpGap) - gStartY);
        var py = gStartY + (pBlockH - partH) / 2;
        pBlocks.push({ part: p, y: py, h: partH, groups: gBlocks });
        y = gStartY + pBlockH + partGap;
      });
      return { blocks: pBlocks, totalH: y - partGap + padTop };
    }

    var L = layoutSide(leftParts);
    var R = layoutSide(rightParts);
    var H = Math.max(L.totalH, R.totalH, 680);
    var cy = H / 2;

    var svg = createSvgCanvas(W, H, '정보보호론 전체 3단 개념 계보 마인드맵', true);
    var bLayer = svgEl('g');
    var nLayer = svgEl('g');
    svg.appendChild(bLayer);
    svg.appendChild(nLayer);
    var coords = {};

    function drawSide(layout, side) {
      var offsetY = (H - layout.totalH) / 2;
      var pX = side === 'left' ? (cx - hubR - 46 - partW) : (cx + hubR + 46);
      var gX = side === 'left' ? (pX - 48 - grpW) : (pX + partW + 48);
      var sX = side === 'left' ? (gX - 46 - subW) : (gX + grpW + 46);

      layout.blocks.forEach(function (pBlk) {
        var p = pBlk.part;
        var py = pBlk.y + offsetY;
        var pMidY = py + pBlk.h / 2;
        var pMatch = match.active ? !!match.parts[p.id] : false;
        var pDim = match.active && !pMatch;

        var hStart = side === 'left' ? (cx - hubR + 2) : (cx + hubR - 2);
        var pIn = side === 'left' ? (pX + partW) : pX;
        var pOut = side === 'left' ? pX : (pX + partW);

        drawBranchPath(bLayer, bezierH(hStart, cy, pIn, pMidY), p.color, pMatch ? 4.2 : 3.2, pMatch ? 'is-hi' : (pDim ? 'is-dim' : ''), false);
        coords['part:' + p.id] = { cx: pX + partW / 2, cy: pMidY };

        drawCard(nLayer, {
          nodeId: 'part:' + p.id, x: pX, y: py, w: partW, h: pBlk.h, color: p.color,
          metaLeft: partDongLabel(p.id, true), badges: [{ text: p.subs.length + '호실', color: p.color, bg: 'rgba(255,255,255,0.05)' }],
          lines: [truncateUnits(p.name, 10.5)], fontSize: 12.6, matched: pMatch, dimmed: pDim,
          shouldIgnoreClick: ignoreClickAfterDrag,
          onClick: function (gEl) {
            transitionZoomIn(gEl, 'part:' + p.id, function () {
              tocState.depth = 1; tocState.partId = p.id; tocState.groupId = null; tocState.subId = null;
            });
          }
        });

        pBlk.groups.forEach(function (gBlk) {
          var grp = gBlk.grp;
          var gy = gBlk.y + offsetY;
          var gMidY = gy + gBlk.h / 2;
          var gIn = side === 'left' ? (gX + grpW) : gX;
          var gOut = side === 'left' ? gX : (gX + grpW);
          var gMatch = match.active ? !!match.groups[grp.id] : false;
          var gDim = match.active && !gMatch;

          drawBranchPath(bLayer, bezierH(pOut, pMidY, gIn, gMidY), p.color, gMatch ? 3.2 : 2.1, gMatch ? 'is-hi' : (gDim ? 'is-dim' : ''), false);
          coords['group:' + grp.id] = { cx: gX + grpW / 2, cy: gMidY };

          drawCard(nLayer, {
            nodeId: 'group:' + grp.id, x: gX, y: gy, w: grpW, h: gBlk.h, color: p.color,
            isGroup: true,
            lines: [truncateUnits(grp.name, 13.5)], fontSize: 12.2, matched: gMatch, dimmed: gDim,
            shouldIgnoreClick: ignoreClickAfterDrag,
            onClick: function (gEl) {
              transitionZoomIn(gEl, 'group:' + grp.id, function () {
                tocState.depth = 2; tocState.partId = p.id; tocState.groupId = grp.id; tocState.subId = null;
              });
            }
          });

          gBlk.subs.forEach(function (sItem) {
            var s = sItem.sub;
            var sy = sItem.y + offsetY;
            var sMidY = sy + sItem.h / 2;
            var sIn = side === 'left' ? (sX + subW) : sX;
            var sMatch = match.active ? !!match.subs[s.id] : false;
            var sDim = match.active ? !sMatch : false;
            var sCol = prog.done[s.id] ? '#34D399' : (prog.hard[s.id] ? '#F0CA72' : p.color);
            var sBadges = subStatusBadges(s, prog);

            drawBranchPath(bLayer, bezierH(gOut, gMidY, sIn, sMidY), sCol, sMatch ? 2.8 : 1.6, sMatch ? 'is-hi' : (sDim ? 'is-dim' : ''), false);
            coords['sub:' + s.id] = { cx: sX + subW / 2, cy: sMidY };

            drawCard(nLayer, {
              nodeId: 'sub:' + s.id, x: sX, y: sy, w: subW, h: sItem.h, color: sCol,
              badges: sBadges,
              lines: [truncateUnits(s.title, sBadges.length ? 14.5 : 18)], fontSize: 11.8, isLeaf: true, matched: sMatch, dimmed: sDim,
              selected: tocState.selectedLeafId === ('sub:' + s.id),
              shouldIgnoreClick: ignoreClickAfterDrag,
              onClick: function () { openSubPreview(s); }
            });
          });
        });
      });
    }

    drawSide(L, 'left');
    drawSide(R, 'right');
    drawHubCircle(nLayer, cx, cy, hubR, '#38BDF8', ['정보보호론'], '7동 궁전 · ' + graph.totalSubs + '호실', 15, animate);
    return { svg: svg, w: W, h: H, coords: coords, fitMode: 'universeCenter' };
  }

  /* -----------------------------------------------------------------------
   * Depth 1 데스크톱: 대영역 집중 (예: Part 2 암호학 → 4대 중분류 → 14개 소단원)
   * ----------------------------------------------------------------------- */
  function buildDepth1Desktop(part, prog, match, animate) {
    var W = 1268;
    var hubR = 60;
    var cx = W / 2;
    var grpW = 212;
    var grpH = 58;
    var subW = 310;
    var subH = 44;
    var subGap = 8;
    var grpGap = 22;
    var padTop = 26;

    var half = Math.ceil(part.groups.length / 2);
    var leftGroups = part.groups.slice(0, half);
    var rightGroups = part.groups.slice(half);

    function layoutSide(list) {
      var blocks = [];
      var y = padTop;
      list.forEach(function (grp) {
        var sCnt = grp.subs.length;
        var sTotH = sCnt ? (sCnt * subH + (sCnt - 1) * subGap) : 0;
        var bh = Math.max(grpH, sTotH);
        var gy = y + (bh - grpH) / 2;
        var sy = y + (bh - sTotH) / 2;
        var sItems = [];
        grp.subs.forEach(function (sub) { sItems.push({ sub: sub, y: sy, h: subH }); sy += subH + subGap; });
        blocks.push({ grp: grp, gy: gy, gh: grpH, subs: sItems });
        y += bh + grpGap;
      });
      return { blocks: blocks, totalH: y - grpGap + padTop };
    }

    var L = layoutSide(leftGroups);
    var R = layoutSide(rightGroups);
    var H = Math.max(L.totalH, R.totalH, 480);
    var cy = H / 2;

    var svg = createSvgCanvas(W, H, part.num + ' ' + part.name + ' 개념 계보 드릴다운', true);
    var bLayer = svgEl('g');
    var nLayer = svgEl('g');
    svg.appendChild(bLayer);
    svg.appendChild(nLayer);
    var coords = {};
    var seq = 0;

    function drawSide(layout, side) {
      var offsetY = (H - layout.totalH) / 2;
      var gX = side === 'left' ? (cx - hubR - 46 - grpW) : (cx + hubR + 46);
      var sX = side === 'left' ? 16 : (W - 16 - subW);

      layout.blocks.forEach(function (blk) {
        var grp = blk.grp;
        var gy = blk.gy + offsetY;
        var gMidY = gy + blk.gh / 2;
        var gMatch = match.active ? !!match.groups[grp.id] : false;
        var gDim = match.active && !gMatch;

        var hStart = side === 'left' ? (cx - hubR + 2) : (cx + hubR - 2);
        var gIn = side === 'left' ? (gX + grpW) : gX;
        var gOut = side === 'left' ? gX : (gX + grpW);

        drawBranchPath(bLayer, bezierH(hStart, cy, gIn, gMidY), grp.color, gMatch ? 4 : 3.1, gMatch ? 'is-hi' : (gDim ? 'is-dim' : ''), animate);
        coords['group:' + grp.id] = { cx: gX + grpW / 2, cy: gMidY };

        drawCard(nLayer, {
          nodeId: 'group:' + grp.id, x: gX, y: gy, w: grpW, h: blk.gh, color: grp.color,
          isGroup: true,
          metaLeft: '중분류',
          badges: [{ text: grp.subs.length + '단원', color: grp.color, bg: 'rgba(255,255,255,0.05)' }],
          lines: wrapKorean(grp.name, 14, 2), fontSize: 13, matched: gMatch, dimmed: gDim,
          animate: animate, staggerMs: (seq++) * 22,
          ariaLabel: grp.name + ' 하위 소단원 펼치기',
          shouldIgnoreClick: ignoreClickAfterDrag,
          onClick: function (gEl) {
            transitionZoomIn(gEl, 'group:' + grp.id, function () {
              tocState.depth = 2; tocState.partId = part.id; tocState.groupId = grp.id; tocState.subId = null;
            });
          }
        });

        blk.subs.forEach(function (sItem) {
          var sub = sItem.sub;
          var sy = sItem.y + offsetY;
          var sMidY = sy + sItem.h / 2;
          var sIn = side === 'left' ? (sX + subW) : sX;
          var sMatch = match.active ? !!match.subs[sub.id] : false;
          var sDim = match.active ? !sMatch : false;
          var sCol = prog.done[sub.id] ? '#34D399' : (prog.hard[sub.id] ? '#F0CA72' : grp.color);
          var sBadges = subStatusBadges(sub, prog);

          drawBranchPath(bLayer, bezierH(gOut, gMidY, sIn, sMidY), sCol, sMatch ? 3.2 : 2, sMatch ? 'is-hi' : (sDim ? 'is-dim' : ''), animate);
          coords['sub:' + sub.id] = { cx: sX + subW / 2, cy: sMidY };

          var subNum = roomCode(sub.id);
          drawCard(nLayer, {
            nodeId: 'sub:' + sub.id, x: sX, y: sy, w: subW, h: sItem.h, color: sCol,
            metaLeft: subNum, badges: sBadges,
            lines: [truncateUnits(sub.title, 22.5)], fontSize: 12.2, isLeaf: true, matched: sMatch, dimmed: sDim,
            doneFill: !!prog.done[sub.id],
            selected: tocState.selectedLeafId === ('sub:' + sub.id),
            animate: animate, staggerMs: Math.min(220, (seq++) * 12),
            ariaLabel: subNum + ' ' + sub.title + ' 바로 학습 시작',
            shouldIgnoreClick: ignoreClickAfterDrag,
            onClick: function () { openSubPreview(sub); }
          });
        });
      });
    }

    drawSide(L, 'left');
    drawSide(R, 'right');
    drawHubCircle(nLayer, cx, cy, hubR, part.color, [partDongLabel(part.id, true)].concat(wrapKorean(part.name, 8, 1)), part.groups.length + ' 복도 · ' + part.subs.length + '호실', 13.6, animate);
    return { svg: svg, w: W, h: H, coords: coords, fitMode: 'fitAll' };
  }

  /* -----------------------------------------------------------------------
   * Depth 2 데스크톱: 중분류 집중 (예: 대칭키 암호 / 비대칭키(공개키) 암호 → 소단원 → 세부 기술 리프)
   * ----------------------------------------------------------------------- */
  function buildDepth2GroupDesktop(part, grp, prog, match, animate) {
    var W = 1140;
    var hubR = 64;
    var hubCx = 86;
    var subX = 204;
    var subW = 278;
    var subH = 58;
    var leafX = 556;
    var leafW = 556;
    var leafH = 38;
    var leafGap = 8;
    var subGap = 20;
    var padTop = 26;

    var blocks = [];
    var curY = padTop;
    grp.subs.forEach(function (sub) {
      var visLeaves = sub.leaves.filter(function (l) { return l.source !== 'memo'; }).slice(0, 4);
      if (!visLeaves.length) visLeaves = sub.leaves.slice(0, 4);
      var lCnt = visLeaves.length;
      var lTotH = lCnt ? (lCnt * leafH + (lCnt - 1) * leafGap) : 0;
      var blkH = Math.max(subH, lTotH);
      var sy = curY + (blkH - subH) / 2;
      var ly = curY + (blkH - lTotH) / 2;
      var lItems = [];
      visLeaves.forEach(function (lf) {
        lItems.push({ leaf: lf, y: ly, h: leafH });
        ly += leafH + leafGap;
      });
      blocks.push({ sub: sub, sy: sy, sh: subH, leaves: lItems });
      curY += blkH + subGap;
    });

    var H = Math.max(420, curY - subGap + padTop);
    var hubCy = H / 2;

    var svg = createSvgCanvas(W, H, grp.name + ' 중분류 세부 기술 마인드맵', true);
    var bL = svgEl('g');
    var nL = svgEl('g');
    svg.appendChild(bL);
    svg.appendChild(nL);
    var coords = {};
    var seq = 0;

    blocks.forEach(function (blk, idx) {
      var sub = blk.sub;
      var sMidY = blk.sy + blk.sh / 2;
      var col = BRANCH_PALETTE[(Math.max(0, BRANCH_PALETTE.indexOf(grp.color)) + idx) % BRANCH_PALETTE.length];
      var sMatch = match.active ? !!match.subs[sub.id] : false;
      var sDim = match.active && !sMatch;
      var sBadges = subStatusBadges(sub, prog);

      drawBranchPath(bL, bezierH(hubCx + hubR - 2, hubCy, subX, sMidY), col, sMatch ? 4 : 3.2, sMatch ? 'is-hi' : (sDim ? 'is-dim' : ''), animate);
      coords['sub:' + sub.id] = { cx: subX + subW / 2, cy: sMidY };

      drawCard(nL, {
        nodeId: 'sub:' + sub.id, x: subX, y: blk.sy, w: subW, h: blk.sh, color: col,
        metaLeft: roomCode(sub.id), badges: sBadges,
        lines: wrapKorean(sub.title, 18, 2), fontSize: 13.2, matched: sMatch, dimmed: sDim,
        doneFill: !!prog.done[sub.id],
        animate: animate, staggerMs: (seq++) * 24,
        ariaLabel: sub.id + ' ' + sub.title + ' 바로 학습 시작',
        shouldIgnoreClick: ignoreClickAfterDrag,
        onClick: function () { openSubPreview(sub); }
      });

      blk.leaves.forEach(function (lItem) {
        var lf = lItem.leaf;
        var lMidY = lItem.y + lItem.h / 2;
        var lMatch = match.active ? !!match.leaves[lf.id] : false;
        var lDim = match.active ? !lMatch : false;

        drawBranchPath(bL, bezierH(subX + subW, sMidY, leafX, lMidY), col, lMatch ? 3 : 2, lMatch ? 'is-hi' : (lDim ? 'is-dim' : ''), animate);
        coords['leaf:' + lf.id] = { cx: leafX + leafW / 2, cy: lMidY };

        var displayTitle = lf.en ? (lf.title + ' · ' + lf.en) : lf.title;
        drawCard(nL, {
          nodeId: 'leaf:' + lf.id, x: leafX, y: lItem.y, w: leafW, h: lItem.h, color: col,
          lines: [truncateUnits(displayTitle, 38)], fontSize: 12.8, isLeaf: true,
          selected: tocState.selectedLeafId === ('leaf:' + lf.id),
          matched: lMatch, dimmed: lDim,
          animate: animate, staggerMs: Math.min(220, (seq++) * 14),
          ariaLabel: lf.title + ' 우측 미리보기 열기',
          shouldIgnoreClick: ignoreClickAfterDrag,
          onClick: function () {
            openPreviewDrawer({
              nodeId: 'leaf:' + lf.id, secId: sub.id, title: lf.title, en: lf.en,
              color: col, targetEl: lf.targetEl, groupEl: lf.groupEl
            });
          }
        });
      });
    });

    drawHubCircle(nL, hubCx, hubCy, hubR, grp.color, hubGroupLines(grp.name, 7.6), grp.subs.length + '단원 · ' + grp.leafCount + '개념', 13.2, animate);
    return { svg: svg, w: W, h: H, coords: coords, fitMode: 'fitAll' };
  }

  /* -----------------------------------------------------------------------
   * Depth 3 데스크톱: 소단원 집중 (영역 → 세부 기술 리프 · 클릭 시 우측 프리뷰!)
   * ----------------------------------------------------------------------- */
  function buildDepth3SubDesktop(sub, animate) {
    var areas = sub.areas || [];
    var hasTechs = areas.some(function (a) { return a.children && a.children.length > 0; });
    var coords = {};
    var seq = 0;

    if (hasTechs) {
      var W = 1080;
      var hubR = 62;
      var hubCx = 84;
      var col1X = 198;
      var col1W = 292;
      var col2X = 564;
      var col2W = 490;
      var leafGap = 12;
      var groupGap = 24;
      var padTop = 26;

      var layout = [];
      var curY = padTop;
      areas.forEach(function (a) {
        var aLines = wrapKorean(a.title, 19.5, 2);
        var aH = aLines.length > 1 ? 76 : 58;
        var cLayouts = a.children.map(function (ch) {
          var cLines = wrapKorean(ch.title, 33, 2);
          return { ch: ch, lines: cLines, h: cLines.length > 1 ? 56 : 46 };
        });
        var cTot = cLayouts.length ? (cLayouts.reduce(function (s, c) { return s + c.h; }, 0) + (cLayouts.length - 1) * leafGap) : 0;
        var blkH = Math.max(aH, cTot);
        var aY = curY + (blkH - aH) / 2;
        var cY = curY + (blkH - cTot) / 2;
        cLayouts.forEach(function (cl) { cl.y = cY; cY += cl.h + leafGap; });
        layout.push({ a: a, lines: aLines, y: aY, h: aH, children: cLayouts });
        curY += blkH + groupGap;
      });

      var H = Math.max(380, curY - groupGap + padTop);
      var hubCy = H / 2;
      var svg = createSvgCanvas(W, H, sub.title + ' 세부 개념 마인드맵', true);
      var bL = svgEl('g');
      var nL = svgEl('g');
      svg.appendChild(bL);
      svg.appendChild(nL);

      layout.forEach(function (grp) {
        var a = grp.a;
        var aMidY = grp.y + grp.h / 2;
        drawBranchPath(bL, bezierH(hubCx + hubR - 2, hubCy, col1X, aMidY), a.color, 3.2, '', animate);
        coords[a.id] = { cx: col1X + col1W / 2, cy: aMidY };

        drawCard(nL, {
          nodeId: a.id, x: col1X, y: grp.y, w: col1W, h: grp.h, color: a.color,
          metaLeft: '영역 ' + a.num,
          badges: grp.children.length ? [{ text: grp.children.length + '개', color: a.color, bg: 'rgba(255,255,255,0.05)' }] : [],
          lines: grp.lines, fontSize: 13.8,
          selected: tocState.selectedLeafId === a.id,
          animate: animate, staggerMs: (seq++) * 26,
          ariaLabel: a.title + ' 개념 미리보기',
          shouldIgnoreClick: ignoreClickAfterDrag,
          onClick: function () { openPreviewDrawer({ nodeId: a.id, secId: sub.id, title: a.title, en: a.en, color: a.color, targetEl: a.targetEl, groupEl: a.groupEl }); }
        });

        grp.children.forEach(function (cl) {
          var ch = cl.ch;
          var cMidY = cl.y + cl.h / 2;
          drawBranchPath(bL, bezierH(col1X + col1W, aMidY, col2X, cMidY), a.color, 2.3, '', animate);
          coords[ch.id] = { cx: col2X + col2W / 2, cy: cMidY };

          drawCard(nL, {
            nodeId: ch.id, x: col2X, y: cl.y, w: col2W, h: cl.h, color: a.color,
            lines: cl.lines, fontSize: 13.4, isLeaf: true,
            selected: tocState.selectedLeafId === ch.id,
            animate: animate, staggerMs: (seq++) * 24,
            ariaLabel: ch.title + ' 개념 미리보기 열기',
            shouldIgnoreClick: ignoreClickAfterDrag,
            onClick: function () { openPreviewDrawer({ nodeId: ch.id, secId: sub.id, title: ch.title, en: ch.en, color: ch.color, targetEl: ch.targetEl, groupEl: ch.groupEl }); }
          });
        });
      });

      drawHubCircle(nL, hubCx, hubCy, hubR, sub.color, wrapKorean(hubShortTitle(sub.title), 7.2, 2), sub.id, 13.8, animate);
      return { svg: svg, w: W, h: H, coords: coords, fitMode: 'fitAll' };
    }

    var items = sub.leaves.length ? sub.leaves : areas.map(function (a) {
      return { id: a.id, secId: sub.id, title: a.title, en: a.en, color: a.color, targetEl: a.targetEl, groupEl: a.groupEl };
    });
    var W2 = 1040;
    var cardW = 340;
    var cardH = 58;
    var gapY = 16;
    var padT = 26;
    var half = Math.ceil(items.length / 2);
    var lList = items.slice(0, half);
    var rList = items.slice(half);
    var rows = Math.max(lList.length, rList.length, 1);
    var H2 = Math.max(360, padT * 2 + rows * cardH + (rows - 1) * gapY);
    var cx2 = W2 / 2;
    var cy2 = H2 / 2;
    var hubR2 = 62;

    var svg2 = createSvgCanvas(W2, H2, sub.title + ' 세부 개념 마인드맵', true);
    var bL2 = svgEl('g');
    var nL2 = svgEl('g');
    svg2.appendChild(bL2);
    svg2.appendChild(nL2);

    function drawSide2(list, side) {
      var colH = list.length * cardH + Math.max(0, list.length - 1) * gapY;
      var y = (H2 - colH) / 2;
      list.forEach(function (it, idx) {
        var col = BRANCH_PALETTE[(Math.max(0, BRANCH_PALETTE.indexOf(sub.color)) + idx) % BRANCH_PALETTE.length];
        var x = side === 'left' ? 24 : (W2 - 24 - cardW);
        var ax = side === 'left' ? (x + cardW) : x;
        var ay = y + cardH / 2;
        var sx = side === 'left' ? (cx2 - hubR2 + 2) : (cx2 + hubR2 - 2);
        drawBranchPath(bL2, bezierH(sx, cy2, ax, ay), col, 3, '', animate);
        coords[it.id] = { cx: x + cardW / 2, cy: ay };
        drawCard(nL2, {
          nodeId: it.id, x: x, y: y, w: cardW, h: cardH, color: col,
          lines: wrapKorean(it.title, 22, 2), fontSize: 13.4, isLeaf: true,
          selected: tocState.selectedLeafId === it.id,
          animate: animate, staggerMs: (seq++) * 26,
          ariaLabel: it.title + ' 개념 미리보기 열기',
          shouldIgnoreClick: ignoreClickAfterDrag,
          onClick: function () { openPreviewDrawer({ nodeId: it.id, secId: sub.id, title: it.title, en: it.en, color: col, targetEl: it.targetEl, groupEl: it.groupEl }); }
        });
        y += cardH + gapY;
      });
    }

    drawSide2(lList, 'left');
    drawSide2(rList, 'right');
    drawHubCircle(nL2, cx2, cy2, hubR2, sub.color, wrapKorean(hubShortTitle(sub.title), 7.2, 2), sub.id, 13.8, animate);
    return { svg: svg2, w: W2, h: H2, coords: coords, fitMode: 'fitAll' };
  }

  /* -----------------------------------------------------------------------
   * 모바일(≤640px) 1:1 네이티브 세로 스파인 (Depth 0 / 1 / 2 / 3)
   * ----------------------------------------------------------------------- */
  function buildMobileCanvas(prog, match, animate) {
    var W = 340;
    var hubR = 40;
    var hubCx = W / 2;
    var hubCy = 48;
    var coords = {};
    var seq = 0;

    // Depth 3 모바일: 소단원 집중
    if (tocState.depth === 3 && tocState.subId && graph.secMap[tocState.subId]) {
      var sub = graph.secMap[tocState.subId];
      var areas = sub.areas || [];
      var hasTech = areas.some(function (a) { return a.children && a.children.length > 0; });
      var tX = 16;
      var aX = 34;
      var aW = W - aX - 8;
      var cTX = 48;
      var cX = 64;
      var cW = W - cX - 8;
      var curY = hubCy + hubR + 20;
      var rows = [];

      if (hasTech) {
        areas.forEach(function (a) {
          var aLines = wrapKorean(a.title, 19, 2);
          var aH = aLines.length > 1 ? 62 : 48;
          var entry = { a: a, lines: aLines, y: curY, h: aH, children: [] };
          curY += aH + 7;
          a.children.forEach(function (ch) {
            var cLines = wrapKorean(ch.title, 18, 2);
            var cH = cLines.length > 1 ? 48 : 38;
            entry.children.push({ ch: ch, lines: cLines, y: curY, h: cH });
            curY += cH + 6;
          });
          curY += 5;
          rows.push(entry);
        });
      } else {
        sub.leaves.forEach(function (lf) {
          var lLines = wrapKorean(lf.title, 19, 2);
          var lH = lLines.length > 1 ? 52 : 42;
          rows.push({ leaf: lf, lines: lLines, y: curY, h: lH });
          curY += lH + 8;
        });
      }

      var H3 = curY + 14;
      var svg3 = createSvgCanvas(W, H3, sub.title + ' 모바일 마인드맵', true);
      var bL3 = svgEl('g');
      var nL3 = svgEl('g');
      svg3.appendChild(bL3);
      svg3.appendChild(nL3);

      drawBranchPath(bL3, 'M ' + hubCx + ' ' + (hubCy + hubR) + ' L ' + hubCx + ' ' + (hubCy + hubR + 8) +
        ' Q ' + hubCx + ' ' + (hubCy + hubR + 14) + ', ' + (hubCx - 8) + ' ' + (hubCy + hubR + 14) +
        ' L ' + (tX + 8) + ' ' + (hubCy + hubR + 14) + ' Q ' + tX + ' ' + (hubCy + hubR + 14) + ', ' + tX + ' ' + (hubCy + hubR + 20),
        sub.color, 2.5, '', animate);

      var prevY = hubCy + hubR + 16;
      rows.forEach(function (r) {
        if (r.a) {
          var a = r.a;
          var aMid = r.y + r.h / 2;
          drawBranchPath(bL3, elbowV(tX, prevY, aX, aMid), a.color, 2.5, '', animate);
          prevY = aMid - 4;
          coords[a.id] = { cx: aX + aW / 2, cy: aMid };
          drawCard(nL3, {
            nodeId: a.id, x: aX, y: r.y, w: aW, h: r.h, color: a.color,
            metaLeft: '영역 ' + a.num, lines: r.lines, fontSize: 12.6,
            selected: tocState.selectedLeafId === a.id,
            animate: animate, staggerMs: (seq++) * 22,
            shouldIgnoreClick: ignoreClickAfterDrag,
            onClick: function () { openPreviewDrawer({ nodeId: a.id, secId: sub.id, title: a.title, en: a.en, color: a.color, targetEl: a.targetEl, groupEl: a.groupEl }); }
          });
          var cPrev = r.y + r.h;
          r.children.forEach(function (cl) {
            var ch = cl.ch;
            var cMid = cl.y + cl.h / 2;
            drawBranchPath(bL3, elbowV(cTX, cPrev, cX, cMid), a.color, 1.9, '', animate);
            cPrev = cMid - 3;
            coords[ch.id] = { cx: cX + cW / 2, cy: cMid };
            drawCard(nL3, {
              nodeId: ch.id, x: cX, y: cl.y, w: cW, h: cl.h, color: a.color,
              lines: cl.lines, fontSize: 12.2, isLeaf: true,
              selected: tocState.selectedLeafId === ch.id,
              animate: animate, staggerMs: (seq++) * 18,
              shouldIgnoreClick: ignoreClickAfterDrag,
              onClick: function () { openPreviewDrawer({ nodeId: ch.id, secId: sub.id, title: ch.title, en: ch.en, color: ch.color, targetEl: ch.targetEl, groupEl: ch.groupEl }); }
            });
          });
        } else if (r.leaf) {
          var lf = r.leaf;
          var lMid = r.y + r.h / 2;
          drawBranchPath(bL3, elbowV(tX, prevY, aX, lMid), sub.color, 2.2, '', animate);
          prevY = lMid - 4;
          coords[lf.id] = { cx: aX + aW / 2, cy: lMid };
          drawCard(nL3, {
            nodeId: lf.id, x: aX, y: r.y, w: aW, h: r.h, color: sub.color,
            lines: r.lines, fontSize: 12.4, isLeaf: true,
            selected: tocState.selectedLeafId === lf.id,
            animate: animate, staggerMs: (seq++) * 22,
            shouldIgnoreClick: ignoreClickAfterDrag,
            onClick: function () { openPreviewDrawer({ nodeId: lf.id, secId: sub.id, title: lf.title, en: lf.en, color: sub.color, targetEl: lf.targetEl, groupEl: lf.groupEl }); }
          });
        }
      });

      drawHubCircle(nL3, hubCx, hubCy, hubR, sub.color, wrapKorean(hubShortTitle(sub.title), 6.2, 2), sub.id, 12, animate);
      return { svg: svg3, w: W, h: H3, coords: coords, fitMode: 'compactTop' };
    }

    // Depth 2 모바일: 중분류 집중 (소단원 + 세부 리프)
    if (tocState.depth === 2 && tocState.groupId && graph.groupMap[tocState.groupId]) {
      var grp = graph.groupMap[tocState.groupId];
      var part2 = graph.partMap[grp.partId];
      var sTX2 = 16; var sX2 = 34; var sW2 = W - sX2 - 8;
      var lTX2 = 46; var lX2 = 62; var lW2 = W - lX2 - 8;
      var curY2 = hubCy + hubR + 20;
      var sList2 = [];
      grp.subs.forEach(function (s) {
        var se = { sub: s, y: curY2, h: 46, leaves: [] };
        curY2 += se.h + 7;
        var visL2 = s.leaves.filter(function (l) { return l.source !== 'memo'; }).slice(0, 4);
        if (!visL2.length) visL2 = s.leaves.slice(0, 4);
        visL2.forEach(function (lf) {
          se.leaves.push({ leaf: lf, y: curY2, h: 34 });
          curY2 += 40;
        });
        curY2 += 6;
        sList2.push(se);
      });
      var H2m = curY2 + 14;
      var svg2m = createSvgCanvas(W, H2m, grp.name + ' 모바일 마인드맵', true);
      var bL2m = svgEl('g'); var nL2m = svgEl('g');
      svg2m.appendChild(bL2m); svg2m.appendChild(nL2m);

      drawBranchPath(bL2m, 'M ' + hubCx + ' ' + (hubCy + hubR) + ' L ' + hubCx + ' ' + (hubCy + hubR + 8) +
        ' Q ' + hubCx + ' ' + (hubCy + hubR + 14) + ', ' + (hubCx - 8) + ' ' + (hubCy + hubR + 14) +
        ' L ' + (sTX2 + 8) + ' ' + (hubCy + hubR + 14) + ' Q ' + sTX2 + ' ' + (hubCy + hubR + 14) + ', ' + sTX2 + ' ' + (hubCy + hubR + 20),
        grp.color, 2.5, '', animate);

      var prevS2 = hubCy + hubR + 16;
      sList2.forEach(function (se) {
        var s = se.sub;
        var sMid = se.y + se.h / 2;
        drawBranchPath(bL2m, elbowV(sTX2, prevS2, sX2, sMid), grp.color, 2.4, '', animate);
        prevS2 = sMid - 4;
        coords['sub:' + s.id] = { cx: sX2 + sW2 / 2, cy: sMid };
        drawCard(nL2m, {
          nodeId: 'sub:' + s.id, x: sX2, y: se.y, w: sW2, h: se.h, color: grp.color,
          metaLeft: roomCode(s.id), badges: subStatusBadges(s, prog),
          lines: [truncateUnits(s.title, 18)], fontSize: 12.2,
          doneFill: !!prog.done[s.id],
          animate: animate, staggerMs: Math.min(180, (seq++) * 16),
          shouldIgnoreClick: ignoreClickAfterDrag,
          onClick: function () { openSubPreview(s); }
        });
        var prevL2 = se.y + se.h;
        se.leaves.forEach(function (le) {
          var lf = le.leaf;
          var lMid = le.y + le.h / 2;
          drawBranchPath(bL2m, elbowV(lTX2, prevL2, lX2, lMid), grp.color, 1.7, '', false);
          prevL2 = lMid - 3;
          coords['leaf:' + lf.id] = { cx: lX2 + lW2 / 2, cy: lMid };
          drawCard(nL2m, {
            nodeId: 'leaf:' + lf.id, x: lX2, y: le.y, w: lW2, h: le.h, color: grp.color,
            lines: [truncateUnits(lf.title, 18)], fontSize: 11.8, isLeaf: true,
            selected: tocState.selectedLeafId === ('leaf:' + lf.id),
            shouldIgnoreClick: ignoreClickAfterDrag,
            onClick: function () {
              openPreviewDrawer({ nodeId: 'leaf:' + lf.id, secId: s.id, title: lf.title, en: lf.en, color: grp.color, targetEl: lf.targetEl, groupEl: lf.groupEl });
            }
          });
        });
      });

      drawHubCircle(nL2m, hubCx, hubCy, hubR, grp.color, hubGroupLines(grp.name, 6.8), grp.subs.length + '단원', 11.4, animate);
      return { svg: svg2m, w: W, h: H2m, coords: coords, fitMode: 'compactTop' };
    }

    // Depth 0 또는 Depth 1 모바일 세로 스파인 (7대 영역 → 18 중분류 → 소단원)
    var isDrill = (tocState.depth === 1 && tocState.partId && graph.partMap[tocState.partId]);
    var parts = isDrill ? [graph.partMap[tocState.partId]] : graph.parts;
    var showSubs = isDrill || (tocState.overviewDepth === 3);

    var pTX = 16; var pX = 34; var pW = W - pX - 8;
    var gTX = isDrill ? 16 : 42; var gX = isDrill ? 34 : 58; var gW = W - gX - 8;
    var sTX = isDrill ? 44 : 66; var sX = isDrill ? 60 : 82; var sW = W - sX - 8;

    var curY0 = hubCy + hubR + 20;
    var items = [];
    parts.forEach(function (part) {
      var pe = { part: part, y: curY0, h: 52, groups: [] };
      if (!isDrill) curY0 += pe.h + 8;
      part.groups.forEach(function (grp) {
        var ge = { grp: grp, y: curY0, h: showSubs ? 42 : 54, subs: [] };
        curY0 += ge.h + 6;
        if (showSubs) {
          grp.subs.forEach(function (sub) { ge.subs.push({ sub: sub, y: curY0, h: 38 }); curY0 += 44; });
          curY0 += 4;
        }
        pe.groups.push(ge);
      });
      curY0 += 8;
      items.push(pe);
    });

    var H0 = curY0 + 14;
    var svg0 = createSvgCanvas(W, H0, '모바일 7대 영역 개념 계보 마인드맵', true);
    var bL0 = svgEl('g');
    var nL0 = svgEl('g');
    svg0.appendChild(bL0);
    svg0.appendChild(nL0);

    var rootCol = isDrill ? parts[0].color : '#38BDF8';
    drawBranchPath(bL0, 'M ' + hubCx + ' ' + (hubCy + hubR) + ' L ' + hubCx + ' ' + (hubCy + hubR + 8) +
      ' Q ' + hubCx + ' ' + (hubCy + hubR + 14) + ', ' + (hubCx - 8) + ' ' + (hubCy + hubR + 14) +
      ' L ' + (pTX + 8) + ' ' + (hubCy + hubR + 14) + ' Q ' + pTX + ' ' + (hubCy + hubR + 14) + ', ' + pTX + ' ' + (hubCy + hubR + 20),
      rootCol, 2.5, '', animate);

    var prevP = hubCy + hubR + 16;
    items.forEach(function (pe) {
      var part = pe.part;
      var pMatch = match.active ? !!match.parts[part.id] : false;
      var pDim = match.active && !pMatch;

      if (!isDrill) {
        var pMid = pe.y + pe.h / 2;
        drawBranchPath(bL0, elbowV(pTX, prevP, pX, pMid), part.color, pMatch ? 3.2 : 2.4, pMatch ? 'is-hi' : (pDim ? 'is-dim' : ''), animate);
        prevP = pMid - 5;
        coords['part:' + part.id] = { cx: pX + pW / 2, cy: pMid };
        var st = listStats(part.subs, prog);
        drawCard(nL0, {
          nodeId: 'part:' + part.id, x: pX, y: pe.y, w: pW, h: pe.h, color: part.color,
          metaLeft: partDongLabel(part.id, false),
          badges: [{ text: '✓ ' + st.done + '/' + st.total, color: st.done ? '#86dfa1' : '#8490a4', bg: 'rgba(255,255,255,0.05)' }],
          lines: [truncateUnits(part.name, 18)], fontSize: 12.8, matched: pMatch, dimmed: pDim,
          doneFill: st.done > 0 && st.done === st.total,
          animate: animate, staggerMs: Math.min(180, (seq++) * 16),
          shouldIgnoreClick: ignoreClickAfterDrag,
          onClick: function (gEl) {
            transitionZoomIn(gEl, 'part:' + part.id, function () {
              tocState.depth = 1; tocState.partId = part.id; tocState.groupId = null; tocState.subId = null;
            });
          }
        });
      }

      var prevG = isDrill ? prevP : (pe.y + pe.h);
      pe.groups.forEach(function (ge) {
        var grp = ge.grp;
        var gMid = ge.y + ge.h / 2;
        var gMatch = match.active ? !!match.groups[grp.id] : false;
        var gDim = match.active && !gMatch;

        drawBranchPath(bL0, elbowV(gTX, prevG, gX, gMid), grp.color, gMatch ? 2.8 : 2, gMatch ? 'is-hi' : (gDim ? 'is-dim' : ''), animate);
        prevG = gMid - 4;
        if (isDrill) prevP = prevG;
        coords['group:' + grp.id] = { cx: gX + gW / 2, cy: gMid };
        var gBadges = [{ text: grp.subs.length + '단원', color: '#cbd5e1', bg: 'rgba(255,255,255,0.05)' }];
        var sb = groupShortsBadge(grp, prog);
        if (sb) gBadges.push(sb);

        drawCard(nL0, {
          nodeId: 'group:' + grp.id, x: gX, y: ge.y, w: gW, h: ge.h, color: grp.color,
          isGroup: true, badges: gBadges,
          lines: [truncateUnits(grp.name, 14)],
          subText: showSubs ? '' : groupSubPreviewText(grp, 24.5),
          fontSize: 12.2, matched: gMatch, dimmed: gDim,
          animate: animate, staggerMs: Math.min(200, (seq++) * 10),
          shouldIgnoreClick: ignoreClickAfterDrag,
          onClick: function (gEl) {
            transitionZoomIn(gEl, 'group:' + grp.id, function () {
              tocState.depth = 2; tocState.partId = part.id; tocState.groupId = grp.id; tocState.subId = null;
            });
          }
        });

        var prevS = ge.y + ge.h;
        ge.subs.forEach(function (se) {
          var sub = se.sub;
          var sMid = se.y + se.h / 2;
          var sMatch = match.active ? !!match.subs[sub.id] : false;
          var sDim = match.active ? !sMatch : false;

          drawBranchPath(bL0, elbowV(sTX, prevS, sX, sMid), grp.color, sMatch ? 2.4 : 1.6, sMatch ? 'is-hi' : (sDim ? 'is-dim' : ''), false);
          prevS = sMid - 3;
          coords['sub:' + sub.id] = { cx: sX + sW / 2, cy: sMid };
          var subBadges = subStatusBadges(sub, prog);

          drawCard(nL0, {
            nodeId: 'sub:' + sub.id, x: sX, y: se.y, w: sW, h: se.h, color: grp.color,
            badges: subBadges,
            lines: [truncateUnits(sub.title, subBadges.length ? 13 : 16.5)], fontSize: 11.8, isLeaf: true, matched: sMatch, dimmed: sDim,
            selected: tocState.selectedLeafId === ('sub:' + sub.id),
            shouldIgnoreClick: ignoreClickAfterDrag,
            onClick: function () { openSubPreview(sub); }
          });
        });
      });
    });

    if (isDrill) drawHubCircle(nL0, hubCx, hubCy, hubR, parts[0].color, [partDongLabel(parts[0].id, true), truncateUnits(parts[0].name, 6.8)], parts[0].groups.length + ' 복도 · ' + parts[0].subs.length + '호실', 11.4, animate);
    else drawHubCircle(nL0, hubCx, hubCy, hubR, '#38BDF8', ['정보보호론'], '7동 궁전 · ' + graph.totalSubs + '호실', 12.2, animate);
    return { svg: svg0, w: W, h: H0, coords: coords, fitMode: 'compactTop' };
  }

  var lastCoords = {};
  var lastFitMode = 'fitAll';

  function renderBreadcrumbs(part, grp, sub) {
    clearNode(tocRefs.hdLeft);
    clearNode(tocRefs.hdRight);

    if (tocState.depth > 0) {
      var upBtn = el('button', 'mm-btn is-back', '← 상위');
      upBtn.type = 'button';
      upBtn.setAttribute('data-mm-up', '1');
      upBtn.addEventListener('click', goUpDepth);
      tocRefs.hdLeft.appendChild(upBtn);
    }

    var dot = el('span', 'mm-dot');
    var dotCol = sub ? sub.color : (grp ? grp.color : (part ? part.color : '#38BDF8'));
    dot.style.background = dotCol;
    dot.style.color = dotCol;
    tocRefs.hdLeft.appendChild(dot);

    var crumbs = el('nav', 'mm-crumbs');
    crumbs.setAttribute('aria-label', '마인드맵 계층 경로');

    var c0 = el('button', 'mm-crumb' + (tocState.depth === 0 ? ' is-current' : ''), '정보보호론');
    c0.type = 'button';
    c0.setAttribute('data-mm-crumb', '0');
    if (tocState.depth > 0) {
      c0.addEventListener('click', function () {
        transitionZoomOut(function () { tocState.depth = 0; tocState.partId = null; tocState.groupId = null; tocState.subId = null; });
      });
    }
    crumbs.appendChild(c0);

    if (part) {
      crumbs.appendChild(el('span', 'mm-crumb-sep', '›'));
      var c1 = el('button', 'mm-crumb' + (tocState.depth === 1 ? ' is-current' : ''), partDongLabel(part.id, false) + ' · ' + part.name);
      c1.type = 'button';
      c1.setAttribute('data-mm-crumb', '1');
      if (tocState.depth > 1) {
        c1.addEventListener('click', function () {
          transitionZoomOut(function () { tocState.depth = 1; tocState.groupId = null; tocState.subId = null; });
        });
      }
      crumbs.appendChild(c1);
    }

    if (grp) {
      crumbs.appendChild(el('span', 'mm-crumb-sep', '›'));
      var c2 = el('button', 'mm-crumb' + (tocState.depth === 2 ? ' is-current' : ''), grp.name);
      c2.type = 'button';
      c2.setAttribute('data-mm-crumb', '2');
      if (tocState.depth > 2) {
        c2.addEventListener('click', function () {
          transitionZoomOut(function () { tocState.depth = 2; tocState.subId = null; });
        });
      }
      crumbs.appendChild(c2);
    }

    if (sub) {
      crumbs.appendChild(el('span', 'mm-crumb-sep', '›'));
      var c3 = el('button', 'mm-crumb is-current', sub.title);
      c3.type = 'button';
      c3.setAttribute('data-mm-crumb', '3');
      crumbs.appendChild(c3);
    }
    tocRefs.hdLeft.appendChild(crumbs);

    if (tocState.depth === 0) {
      tocRefs.hdLeft.appendChild(el('span', 'mm-hd-badge', '7동 기억 궁전 · ' + graph.totalGroups + ' 복도 · ' + graph.totalSubs + ' 호실'));
    } else if (tocState.depth === 1 && part) {
      tocRefs.hdLeft.appendChild(el('span', 'mm-hd-badge', part.groups.length + ' 복도 · ' + part.subs.length + ' 호실'));
    } else if (tocState.depth === 2 && grp) {
      tocRefs.hdLeft.appendChild(el('span', 'mm-hd-badge', grp.subs.length + ' 호실 · ' + grp.leafCount + ' 개념'));
    }

    // 우측 컨텍스트 액션 버튼
    if (tocState.depth === 2 && grp && grp.subs && grp.subs.length) {
      var startGrp = el('button', 'mm-btn is-accent', '▶ 이 중단원 처음부터 학습');
      startGrp.type = 'button';
      startGrp.setAttribute('data-mm-start-group', grp.id);
      startGrp.addEventListener('click', function () {
        exitFullscreen();
        global.location.hash = '#' + grp.subs[0].id;
      });
      tocRefs.hdRight.appendChild(startGrp);
    }

    if (tocState.depth === 3 && sub) {
      var openDoc = el('button', 'mm-btn is-accent', '📖 본문 열기');
      openDoc.type = 'button';
      openDoc.setAttribute('data-mm-open-sec', sub.id);
      openDoc.addEventListener('click', function () {
        exitFullscreen();
        global.location.hash = '#' + sub.id;
      });
      tocRefs.hdRight.appendChild(openDoc);

      var shortsMap = getShortsBySec();
      if (shortsMap[sub.id]) {
        var shortBtn = el('button', 'mm-btn is-on', '🎬 30초 숏츠');
        shortBtn.type = 'button';
        shortBtn.setAttribute('data-mm-open-shorts', sub.id);
        shortBtn.addEventListener('click', function () {
          jumpToSectionTarget({ secId: sub.id, mode: 'shorts' });
        });
        tocRefs.hdRight.appendChild(shortBtn);
      }
    }

    // 슬림 '계산 튜터' 버튼 1개 통합
    var labBtn = el('button', 'mm-btn is-lab', '계산 튜터');
    labBtn.type = 'button';
    labBtn.setAttribute('data-open-crypto-lab', 'dh');
    labBtn.setAttribute('data-mm-tutor', '1');
    tocRefs.hdRight.appendChild(labBtn);

    // 우측 상단 '⛶ 전체화면' 토글 버튼
    var fsBtn = el('button', 'mm-btn' + (tocState.fullscreen ? ' is-on' : ''), tocState.fullscreen ? '✕ 전체화면 종료' : '⛶ 전체화면');
    fsBtn.type = 'button';
    fsBtn.setAttribute('data-mm-fs', '1');
    fsBtn.setAttribute('aria-pressed', tocState.fullscreen ? 'true' : 'false');
    fsBtn.addEventListener('click', function () { setFullscreen(!tocState.fullscreen); });
    tocRefs.fsBtn = fsBtn;
    tocRefs.hdRight.appendChild(fsBtn);
  }

  function renderTocMindmap(resetCamera, animate) {
    if (!tocShell || !tocRefs.panLayer) return;
    doc.body.classList.add('mm-toc-map');

    var prog = readProgress();
    updateTocStatsChips(prog);

    var match = computeSearchMatch(tocState.query);
    if (match.active) {
      if (tocState.depth > 0 && match.count > 0) {
        if (tocState.partId && !match.parts[tocState.partId]) {
          tocState.depth = 0; tocState.partId = null; tocState.groupId = null; tocState.subId = null;
        }
      }
      if (tocState.depth === 0 && match.subOrLeafHits > 0 && tocState.overviewDepth === 2) {
        tocState.overviewDepth = 3;
        tocState.autoDepthBySearch = true;
      }
    } else if (tocState.autoDepthBySearch) {
      tocState.overviewDepth = mmStore.overviewDepth;
      tocState.autoDepthBySearch = false;
    }

    if (tocRefs.searchClear) tocRefs.searchClear.classList.toggle('is-show', !!tocState.query);
    if (tocRefs.matchChip) {
      tocRefs.matchChip.classList.toggle('is-show', match.active);
      tocRefs.matchChip.classList.toggle('is-empty', match.active && match.count === 0);
      tocRefs.matchChip.textContent = match.count > 0 ? ('경로 매칭 ' + match.count + '건') : '일치 개념 없음';
    }

    var part = tocState.partId ? graph.partMap[tocState.partId] : null;
    var grp = tocState.groupId ? graph.groupMap[tocState.groupId] : null;
    var sub = tocState.subId ? graph.secMap[tocState.subId] : null;
    renderBreadcrumbs(part, grp, sub);

    if (tocRefs.depthSeg) {
      tocRefs.depthSeg.style.display = tocState.depth === 0 ? '' : 'none';
      tocRefs.depth2Btn.classList.toggle('is-on', tocState.overviewDepth === 2);
      tocRefs.depth3Btn.classList.toggle('is-on', tocState.overviewDepth === 3);
    }

    var compact = isCompactWidth(tocRefs.viewport);
    var built;
    if (compact) {
      built = buildMobileCanvas(prog, match, !!animate);
    } else if (tocState.depth === 3 && sub) {
      built = buildDepth3SubDesktop(sub, !!animate);
    } else if (tocState.depth === 2 && part && grp) {
      built = buildDepth2GroupDesktop(part, grp, prog, match, !!animate);
    } else if (tocState.depth === 1 && part) {
      built = buildDepth1Desktop(part, prog, match, !!animate);
    } else if (tocState.overviewDepth === 3) {
      built = buildDepth0Desktop3(prog, match, !!animate);
    } else {
      built = buildDepth0Desktop2(prog, match, !!animate);
    }

    clearNode(tocRefs.panLayer);
    tocRefs.panLayer.appendChild(built.svg);
    pz.svgW = built.w;
    pz.svgH = built.h;
    lastCoords = built.coords;
    lastFitMode = built.fitMode;

    if (match.active && match.firstKey && lastCoords[match.firstKey]) {
      var pt = lastCoords[match.firstKey];
      focusSvgPoint(pt.cx, pt.cy, compact ? 1.0 : 0.95);
    } else if (resetCamera !== false) {
      fitViewport(built.fitMode);
    } else {
      applyTransform();
    }

    if (tocState.drawerItem) {
      openPreviewDrawer(tocState.drawerItem);
    } else {
      closePreviewDrawer();
    }
  }

  function mountTocMindmap() {
    var toc = doc.getElementById('toc');
    if (!toc || !toc.parentNode || !graph.parts.length) return;

    tocShell = el('section', 'mm-toc-shell');
    tocShell.id = 'mm-toc-shell';
    tocShell.setAttribute('aria-label', '정보보호론 7대 영역 개념 계보 마인드맵');

    // 단독 풀스크린 홈 패널 (중복 마인드맵/목록 전환 바 제거!)
    var panel = el('div', 'mm-panel');
    var hd = el('div', 'mm-panel-hd');
    var hdLeft = el('div', 'mm-hd-left');
    var hdRight = el('div', 'mm-hd-right');
    hd.appendChild(hdLeft);
    hd.appendChild(hdRight);

    // 서브 툴바: 깊이 토글 + 실시간 검색 + 진도 칩 + 줌 컨트롤
    var subbar = el('div', 'mm-subbar');
    var leftGrp = el('div', 'mm-ctrl-group');

    var depthSeg = el('div', 'mm-depth-seg');
    var depth2Btn = el('button', 'mm-depth-btn', '계보 요약 (중분류)');
    depth2Btn.type = 'button';
    depth2Btn.setAttribute('data-mm-depth', '2');
    depth2Btn.addEventListener('click', function () {
      tocState.overviewDepth = 2;
      tocState.autoDepthBySearch = false;
      mmStore.overviewDepth = 2;
      saveStore();
      renderTocMindmap(true, true);
    });

    var depth3Btn = el('button', 'mm-depth-btn', '전체 펼치기 (55단원)');
    depth3Btn.type = 'button';
    depth3Btn.setAttribute('data-mm-depth', '3');
    depth3Btn.addEventListener('click', function () {
      tocState.overviewDepth = 3;
      tocState.autoDepthBySearch = false;
      mmStore.overviewDepth = 3;
      saveStore();
      renderTocMindmap(true, false);
    });
    depthSeg.appendChild(depth2Btn);
    depthSeg.appendChild(depth3Btn);
    leftGrp.appendChild(depthSeg);

    var searchWrap = el('div', 'mm-search-wrap');
    var searchInput = el('input', 'mm-search');
    searchInput.type = 'search';
    searchInput.placeholder = '개념 검색 (예: AES, RSA, Kerberos, XSS)';
    searchInput.setAttribute('aria-label', '마인드맵 개념 검색');
    var searchClear = el('button', 'mm-search-clear', '×');
    searchClear.type = 'button';
    searchClear.setAttribute('aria-label', '검색어 지우기');
    searchWrap.appendChild(searchInput);
    searchWrap.appendChild(searchClear);

    var matchChip = el('span', 'mm-match-chip', '');

    var searchTimer = null;
    searchInput.addEventListener('input', function () {
      tocState.query = searchInput.value;
      if (searchTimer) global.clearTimeout(searchTimer);
      searchTimer = global.setTimeout(function () { renderTocMindmap(true, false); }, 90);
    });
    searchClear.addEventListener('click', function () {
      searchInput.value = '';
      tocState.query = '';
      renderTocMindmap(true, false);
      searchInput.focus();
    });

    var stats = el('div', 'mm-toc-stats');
    var sDone = el('span', 'mm-stat-chip is-ok', '');
    var sHard = el('span', 'mm-stat-chip is-hard', '');
    var sShort = el('span', 'mm-stat-chip is-short', '');
    stats.appendChild(sDone);
    stats.appendChild(sHard);
    stats.appendChild(sShort);

    var zoomBar = el('div', 'mm-zoom-bar');
    var zOut = el('button', 'mm-zbtn', '−');
    zOut.type = 'button'; zOut.title = '축소';
    zOut.addEventListener('click', function () { zoomAroundCenter(0.84); });
    var zPct = el('span', 'mm-zpct', '100%');
    var zIn = el('button', 'mm-zbtn', '+');
    zIn.type = 'button'; zIn.title = '확대';
    zIn.addEventListener('click', function () { zoomAroundCenter(1.18); });
    var zFit = el('button', 'mm-zbtn', '맞춤');
    zFit.type = 'button'; zFit.title = '화면 맞춤';
    zFit.addEventListener('click', function () { fitViewport('fitAll'); });
    zoomBar.appendChild(zOut);
    zoomBar.appendChild(zPct);
    zoomBar.appendChild(zIn);
    zoomBar.appendChild(zFit);

    var rightGrp = el('div', 'mm-ctrl-group');
    rightGrp.appendChild(matchChip);
    rightGrp.appendChild(stats);
    rightGrp.appendChild(zoomBar);

    subbar.appendChild(leftGrp);
    subbar.appendChild(searchWrap);
    subbar.appendChild(rightGrp);

    // 풀뷰포트 무대 셸 + 우측 슬라이드 개념 프리뷰 패널
    var stageShell = el('div', 'mm-stage-shell');
    var viewport = el('div', 'mm-viewport');
    var panLayer = el('div', 'mm-pan-layer');
    viewport.appendChild(panLayer);
    bindPanZoom(viewport);

    var drawer = el('aside', 'mm-drawer');
    drawer.setAttribute('aria-label', '개념 미리보기 패널');
    drawer.setAttribute('aria-hidden', 'true');
    var drawerHd = el('div', 'mm-drawer-hd');
    var drawerMeta = el('div', 'mm-drawer-meta');
    var drawerClose = el('button', 'mm-drawer-close', '✕');
    drawerClose.type = 'button';
    drawerClose.setAttribute('aria-label', '미리보기 닫기');
    drawerClose.addEventListener('click', closePreviewDrawer);
    drawerHd.appendChild(drawerMeta);
    drawerHd.appendChild(drawerClose);

    var drawerBody = el('div', 'mm-drawer-body');
    var drawerFt = el('div', 'mm-drawer-ft');
    var drawerJump = el('button', 'mm-drawer-jump', '해당 카드로 이동 →');
    drawerJump.type = 'button';
    drawerJump.setAttribute('data-mm-drawer-jump', '1');
    drawerJump.addEventListener('click', function () {
      if (!tocState.drawerItem) return;
      if (tocState.drawerItem.isSub) {
        jumpToSectionTarget({ secId: tocState.drawerItem.secId, tab: 'video' });
      } else {
        jumpToSectionTarget(tocState.drawerItem);
      }
    });
    var drawerShort = el('button', 'mm-drawer-short', '🎬 숏츠');
    drawerShort.type = 'button';
    drawerShort.setAttribute('data-mm-drawer-short', '1');
    drawerShort.addEventListener('click', function () {
      if (!tocState.drawerItem || !tocState.drawerItem.secId) return;
      if (tocState.drawerItem.isSub) {
        jumpToSectionTarget({ secId: tocState.drawerItem.secId, tab: 'read' });
      } else {
        jumpToSectionTarget({ secId: tocState.drawerItem.secId, mode: 'shorts' });
      }
    });
    drawerFt.appendChild(drawerJump);
    drawerFt.appendChild(drawerShort);

    drawer.appendChild(drawerHd);
    drawer.appendChild(drawerBody);
    drawer.appendChild(drawerFt);

    stageShell.appendChild(viewport);
    stageShell.appendChild(drawer);

    var legend = el('div', 'mm-legend');
    var lgItems = el('div', 'mm-legend-items');
    lgItems.appendChild(el('span', 'mm-lg-ok', '✓ 외움'));
    lgItems.appendChild(el('span', 'mm-lg-hard', '★ 헷갈림'));
    lgItems.appendChild(el('span', 'mm-lg-short-unwatched', '▶ 숏츠 미시청'));
    lgItems.appendChild(el('span', 'mm-lg-short', '▶ 숏츠 시청 완료'));
    legend.appendChild(lgItems);
    legend.appendChild(el('span', '', '대단원 · 중단원 클릭 = 하위 단원 펼치기 · 소단원 클릭 = 바로 학습 시작 · Esc 상위 복귀'));

    panel.appendChild(hd);
    panel.appendChild(subbar);
    panel.appendChild(stageShell);
    panel.appendChild(legend);
    tocShell.appendChild(panel);

    tocRefs = {
      statDone: sDone, statHard: sHard, statShort: sShort,
      panel: panel, hdLeft: hdLeft, hdRight: hdRight,
      depthSeg: depthSeg, depth2Btn: depth2Btn, depth3Btn: depth3Btn,
      searchInput: searchInput, searchClear: searchClear, matchChip: matchChip,
      zoomPct: zPct, viewport: viewport, panLayer: panLayer,
      drawer: drawer, drawerMeta: drawerMeta, drawerBody: drawerBody, drawerJump: drawerJump, drawerShort: drawerShort
    };

    toc.parentNode.insertBefore(tocShell, toc);
    renderTocMindmap(true, true);
  }

  /* =========================================================================
   * 6. 전 55개 소단원 내부 '개념 마인드맵' ('🎯 선택 가지만 보기' 유지)
   * ========================================================================= */
  var secControllers = {};

  function createSectionController(sec) {
    var secId = sec.id;
    var fused = sec.querySelector('.fused');
    var fzBody = fused ? fused.querySelector('.fz.body') : null;
    if (!fused || !fzBody) return null;

    var partColor = PART_COLORS[sec.getAttribute('data-c')] || '#38BDF8';
    var branches = extractSubAreas(sec, partColor);
    if (!branches.length) return null;

    var h3 = sec.querySelector('.sec-bar h3');
    var secTitle = h3 ? h3.textContent.trim() : secId;
    var totalTech = branches.reduce(function (acc, b) { return acc + b.children.length; }, 0);

    var wrap = el('div', 'mm-sec-wrap');
    wrap.setAttribute('data-mm-sec', secId);
    if (mmStore.secFold[secId]) wrap.classList.add('is-collapsed');

    var panel = el('div', 'mm-panel');
    var hd = el('div', 'mm-panel-hd');
    var hdLeft = el('div', 'mm-hd-left');
    var dot = el('span', 'mm-dot');
    dot.style.background = partColor;
    dot.style.color = partColor;
    hdLeft.appendChild(dot);
    hdLeft.appendChild(el('span', 'mm-hd-title', '개념 마인드맵'));
    hdLeft.appendChild(el('span', 'mm-hd-badge', totalTech > 0 ? (branches.length + '개 영역 · ' + totalTech + '개 세부 개념') : (branches.length + '개 핵심 개념')));

    var hdRight = el('div', 'mm-hd-right');
    var focusBtn = el('button', 'mm-btn', '🎯 선택 가지만 보기');
    focusBtn.type = 'button';
    focusBtn.setAttribute('aria-pressed', 'false');

    var foldBtn = el('button', 'mm-btn', wrap.classList.contains('is-collapsed') ? '펼치기 ▸' : '접기 ▾');
    foldBtn.type = 'button';
    foldBtn.setAttribute('aria-expanded', wrap.classList.contains('is-collapsed') ? 'false' : 'true');

    hdRight.appendChild(focusBtn);
    hdRight.appendChild(foldBtn);
    hd.appendChild(hdLeft);
    hd.appendChild(hdRight);

    var stage = el('div', 'mm-stage');
    var focusBar = el('div', 'mm-focus-bar');
    var focusMsg = el('span', '', '');
    var focusReset = el('button', 'mm-focus-reset', '전체 보기');
    focusReset.type = 'button';
    focusBar.appendChild(focusMsg);
    focusBar.appendChild(focusReset);

    var legend = el('div', 'mm-legend');
    legend.appendChild(el('span', '', '노드 클릭 → 아래 개념 카드로 이동 · 하이라이트'));
    legend.appendChild(el('span', '', totalTech > 0 ? '영역·세부 개념 모두 선택 가능' : '선택 가지만 보기로 집중 학습'));

    panel.appendChild(hd);
    panel.appendChild(stage);
    panel.appendChild(focusBar);
    panel.appendChild(legend);
    wrap.appendChild(panel);
    fused.insertBefore(wrap, fzBody);

    var ctrl = {
      sec: sec, secId: secId, branches: branches, totalTech: totalTech,
      wrap: wrap, stage: stage, selectedId: null, focusOnly: false, renderedCompact: null
    };

    function allColsGroups() {
      var cols = sec.querySelector('.fused .cols');
      return cols ? [].slice.call(cols.children).filter(function (c) { return c.classList && c.classList.contains('g'); }) : [];
    }

    function findNode(id) {
      if (!id) return null;
      for (var i = 0; i < branches.length; i++) {
        if (branches[i].id === id) return { kind: 'branch', branch: branches[i], target: branches[i] };
        for (var j = 0; j < branches[i].children.length; j++) {
          if (branches[i].children[j].id === id) return { kind: 'tech', branch: branches[i], target: branches[i].children[j] };
        }
      }
      return null;
    }

    function applyFilterAndHighlight(doScroll) {
      [].slice.call(sec.querySelectorAll('.mm-card-focus')).forEach(function (n) { n.classList.remove('mm-card-focus', 'mm-card-pulse'); });
      var allGs = allColsGroups();
      var found = findNode(ctrl.selectedId);
      allGs.forEach(function (g) {
        g.classList.remove('mm-filter-hide');
        [].slice.call(g.querySelectorAll('.ux-tech')).forEach(function (t) { t.classList.remove('mm-filter-hide'); });
      });

      focusBtn.classList.toggle('is-on', ctrl.focusOnly);
      focusBtn.setAttribute('aria-pressed', ctrl.focusOnly ? 'true' : 'false');

      if (ctrl.focusOnly && found) {
        allGs.forEach(function (g) { if (g !== found.branch.targetEl) g.classList.add('mm-filter-hide'); });
        if (found.kind === 'tech') {
          [].slice.call(found.branch.targetEl.querySelectorAll('.ux-tech')).forEach(function (t) {
            if (t !== found.target.targetEl) t.classList.add('mm-filter-hide');
          });
        }
        focusBar.classList.add('is-active');
        focusMsg.textContent = '🎯 집중 모드: 「' + found.target.title + '」 가지만 표시 중';
      } else if (ctrl.focusOnly && !found) {
        focusBar.classList.add('is-active');
        focusMsg.textContent = '🎯 집중 모드 켜짐 — 위 마인드맵에서 집중할 노드를 클릭하세요';
      } else {
        focusBar.classList.remove('is-active');
      }

      if (found) {
        ensureUnfolded(found.branch.targetEl);
        var targetEl = found.target.targetEl;
        targetEl.style.setProperty('--mm-focus-color', found.target.color || partColor);
        targetEl.classList.add('mm-card-focus');
        void targetEl.offsetWidth;
        targetEl.classList.add('mm-card-pulse');
        if (doScroll) scrollCardIntoView(targetEl);
      }
    }

    function selectNode(nodeId) {
      ctrl.selectedId = (ctrl.selectedId === nodeId) ? null : nodeId;
      applyFilterAndHighlight(!!ctrl.selectedId);
      ctrl.render(true);
    }

    focusBtn.addEventListener('click', function () { ctrl.focusOnly = !ctrl.focusOnly; applyFilterAndHighlight(false); });
    focusReset.addEventListener('click', function () { ctrl.focusOnly = false; ctrl.selectedId = null; applyFilterAndHighlight(false); ctrl.render(true); });
    foldBtn.addEventListener('click', function () {
      var collapsed = wrap.classList.toggle('is-collapsed');
      foldBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      foldBtn.textContent = collapsed ? '펼치기 ▸' : '접기 ▾';
      if (collapsed) mmStore.secFold[secId] = 1; else delete mmStore.secFold[secId];
      saveStore();
      if (!collapsed) ctrl.render(true);
    });

    function nodeState(id, parentId) {
      if (!ctrl.selectedId) return 'normal';
      if (ctrl.selectedId === id) return 'selected';
      if (parentId && ctrl.selectedId === parentId) return 'child';
      if (ctrl.selectedId.indexOf(id + '-') === 0) return 'parent';
      return 'dim';
    }

    ctrl.render = function (force) {
      if (wrap.classList.contains('is-collapsed')) return;
      var compact = isCompactWidth(stage);
      if (!force && ctrl.renderedCompact === compact && stage.firstChild) return;
      ctrl.renderedCompact = compact;
      clearNode(stage);

      var svg;
      if (compact) {
        var W = 340; var hubR = 35; var hCx = 170; var hCy = 44; var tX = 18; var bX = 36; var bW = 296; var cTX = 50; var cX = 66; var cW = 266;
        var curY = 100; var list = [];
        branches.forEach(function (b) {
          var bl = wrapKorean(b.title, 19, 2); var bh = bl.length > 1 ? 64 : 50;
          var be = { b: b, lines: bl, y: curY, h: bh, children: [] }; curY += bh + 8;
          b.children.forEach(function (ch) {
            var cl = wrapKorean(ch.title, 18, 2); var chH = cl.length > 1 ? 50 : 40;
            be.children.push({ ch: ch, lines: cl, y: curY, h: chH }); curY += chH + 7;
          });
          curY += 4; list.push(be);
        });
        svg = createSvgCanvas(W, curY + 8, secTitle + ' 개념 마인드맵', false);
        var bL = svgEl('g'); var nL = svgEl('g'); svg.appendChild(bL); svg.appendChild(nL);
        drawBranchPath(bL, 'M 170 79 L 170 87 Q 170 93, 162 93 L 26 93 Q 18 93, 18 99', partColor, 2.5, '', false);
        var py = 95;
        list.forEach(function (it) {
          var b = it.b; var bm = it.y + it.h / 2; var stB = nodeState(b.id, null);
          drawBranchPath(bL, elbowV(tX, py, bX, bm), b.color, stB === 'selected' ? 3.2 : 2.4, stB === 'dim' ? 'is-dim' : '', false);
          py = bm - 5;
          drawCard(nL, { x: bX, y: it.y, w: bW, h: it.h, color: b.color, metaLeft: '영역 ' + b.num, lines: it.lines, fontSize: 12.8, selected: stB === 'selected', dimmed: stB === 'dim', onClick: function () { selectNode(b.id); } });
          var cp = it.y + it.h;
          it.children.forEach(function (cl) {
            var cm = cl.y + cl.h / 2; var stC = nodeState(cl.ch.id, b.id);
            drawBranchPath(bL, elbowV(cTX, cp, cX, cm), b.color, stC === 'selected' ? 2.6 : 1.9, stC === 'dim' ? 'is-dim' : '', false);
            cp = cm - 4;
            drawCard(nL, { x: cX, y: cl.y, w: cW, h: cl.h, color: b.color, lines: cl.lines, fontSize: 12.2, isLeaf: true, selected: stC === 'selected', dimmed: stC === 'dim', onClick: function () { selectNode(cl.ch.id); } });
          });
        });
        drawHubCircle(nL, hCx, hCy, hubR, partColor, wrapKorean(hubShortTitle(secTitle), 6.2, 2), secId, 12, false);
      } else if (totalTech > 0) {
        var Wd = 840; var hR = 54; var hCx2 = 74; var c1X = 166; var c1W = 246; var c2X = 468; var c2W = 354;
        var y0 = 18; var ly = [];
        branches.forEach(function (b) {
          var bl = wrapKorean(b.title, 16.5, 2); var bh = bl.length > 1 ? 72 : 56;
          var cls = b.children.map(function (ch) { var cl = wrapKorean(ch.title, 24.5, 2); return { ch: ch, lines: cl, h: cl.length > 1 ? 54 : 42 }; });
          var cTot = cls.length ? cls.reduce(function (s, c) { return s + c.h; }, 0) + (cls.length - 1) * 10 : 0;
          var blk = Math.max(bh, cTot); var by = y0 + (blk - bh) / 2; var cy = y0 + (blk - cTot) / 2;
          cls.forEach(function (cl) { cl.y = cy; cy += cl.h + 10; });
          ly.push({ b: b, lines: bl, y: by, h: bh, children: cls }); y0 += blk + 18;
        });
        var Hd = Math.max(240, y0);
        svg = createSvgCanvas(Wd, Hd, secTitle + ' 개념 마인드맵', false);
        var bL2 = svgEl('g'); var nL2 = svgEl('g'); svg.appendChild(bL2); svg.appendChild(nL2);
        ly.forEach(function (grp) {
          var b = grp.b; var bm = grp.y + grp.h / 2; var stB = nodeState(b.id, null);
          drawBranchPath(bL2, bezierH(hCx2 + hR - 2, Hd / 2, c1X, bm), b.color, stB === 'selected' ? 4 : 3, stB === 'dim' ? 'is-dim' : '', false);
          drawCard(nL2, { x: c1X, y: grp.y, w: c1W, h: grp.h, color: b.color, metaLeft: '영역 ' + b.num, badges: grp.children.length ? [{ text: grp.children.length + '개', color: b.color, bg: 'rgba(255,255,255,0.05)' }] : [], lines: grp.lines, fontSize: 13.2, selected: stB === 'selected', dimmed: stB === 'dim', onClick: function () { selectNode(b.id); } });
          grp.children.forEach(function (cl) {
            var cm = cl.y + cl.h / 2; var stC = nodeState(cl.ch.id, b.id);
            drawBranchPath(bL2, bezierH(c1X + c1W, bm, c2X, cm), b.color, stC === 'selected' ? 3.2 : 2.1, stC === 'dim' ? 'is-dim' : '', false);
            drawCard(nL2, { x: c2X, y: cl.y, w: c2W, h: cl.h, color: b.color, lines: cl.lines, fontSize: 12.6, isLeaf: true, selected: stC === 'selected', dimmed: stC === 'dim', onClick: function () { selectNode(cl.ch.id); } });
          });
        });
        drawHubCircle(nL2, hCx2, Hd / 2, hR, partColor, wrapKorean(hubShortTitle(secTitle), 6.8, 2), secId, 13, false);
      } else {
        var Wf = 840; var cw = 278; var half = Math.ceil(branches.length / 2);
        var lf = branches.length === 1 ? [] : branches.slice(0, half);
        var rf = branches.length === 1 ? [branches[0]] : branches.slice(half);
        function meas(arr) { return arr.map(function (b) { var ls = wrapKorean(b.title, 18.5, 2); return { b: b, lines: ls, h: ls.length > 1 ? 74 : 58 }; }); }
        var lM = meas(lf); var rM = meas(rf);
        function cH(m) { return m.length ? m.reduce(function (s, x) { return s + x.h; }, 0) + (m.length - 1) * 16 : 0; }
        var Hf = Math.max(220, Math.max(cH(lM), cH(rM)) + 40);
        var cxf = lf.length ? 420 : 128; var cyf = Hf / 2;
        svg = createSvgCanvas(Wf, Hf, secTitle + ' 개념 마인드맵', false);
        var bLf = svgEl('g'); var nLf = svgEl('g'); svg.appendChild(bLf); svg.appendChild(nLf);
        function dC(arr, side) {
          var yy = (Hf - cH(arr)) / 2;
          arr.forEach(function (it) {
            var b = it.b; var xx = side === 'left' ? 18 : (lf.length ? Wf - 18 - cw : 254);
            var st = nodeState(b.id, null);
            drawBranchPath(bLf, bezierH(side === 'left' ? cxf - 52 : cxf + 52, cyf, side === 'left' ? xx + cw : xx, yy + it.h / 2), b.color, st === 'selected' ? 4 : 3, st === 'dim' ? 'is-dim' : '', false);
            drawCard(nLf, { x: xx, y: yy, w: lf.length ? cw : 540, h: it.h, color: b.color, metaLeft: '영역 ' + b.num, lines: it.lines, fontSize: 13.4, selected: st === 'selected', dimmed: st === 'dim', onClick: function () { selectNode(b.id); } });
            yy += it.h + 16;
          });
        }
        dC(lM, 'left'); dC(rM, 'right');
        drawHubCircle(nLf, cxf, cyf, 54, partColor, wrapKorean(hubShortTitle(secTitle), 7.2, 2), secId, 13.5, false);
      }
      stage.appendChild(svg);
    };

    ctrl.selectNode = selectNode;
    ctrl.clearFocus = function () { ctrl.focusOnly = false; ctrl.selectedId = null; applyFilterAndHighlight(false); ctrl.render(true); };
    return ctrl;
  }

  function renderActiveSectionMindmaps(force) {
    [].slice.call(doc.querySelectorAll('section.sec.on')).forEach(function (sec) {
      var ctrl = secControllers[sec.id];
      if (!ctrl) { ctrl = createSectionController(sec); if (ctrl) secControllers[sec.id] = ctrl; }
      if (ctrl) ctrl.render(!!force);
    });
  }

  /* =========================================================================
   * 7. 이벤트 연동 & 초기화
   * ========================================================================= */
  var resizeTimer = null;

  function wireEvents() {
    global.addEventListener('hashchange', function () {
      global.setTimeout(function () {
        if (doc.body.classList.contains('v-toc')) renderTocMindmap(false, false);
        else exitFullscreen();
        renderActiveSectionMindmaps(false);
        if (pendingJump) {
          var pj = pendingJump;
          pendingJump = null;
          var curH = decodeURIComponent((global.location.hash || '').replace(/^#/, ''));
          if (curH === pj.secId) global.setTimeout(function () { executeJump(pj); }, 95);
        }
      }, 45);
    });

    global.addEventListener('resize', function () {
      if (resizeTimer) global.clearTimeout(resizeTimer);
      resizeTimer = global.setTimeout(function () {
        if (doc.body.classList.contains('v-toc')) renderTocMindmap(true, false);
        renderActiveSectionMindmaps(false);
      }, 130);
    });

    // Esc 키: 프리뷰 닫기 → 전체화면 종료 → 상위 계층 줌아웃
    doc.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      var clModal = doc.getElementById('cl-modal');
      if (clModal && !clModal.hidden) return;
      var vcLb = doc.getElementById('vc-lightbox');
      if (vcLb && !vcLb.hidden) return;
      if (!doc.body.classList.contains('v-toc')) return;
      if (tocState.drawerItem) {
        e.preventDefault(); e.stopPropagation(); closePreviewDrawer(); return;
      }
      if (tocState.fullscreen) {
        e.preventDefault(); e.stopPropagation(); setFullscreen(false); return;
      }
      if (tocState.depth > 0) {
        e.preventDefault(); e.stopPropagation(); goUpDepth();
      }
    }, true);

    doc.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      if (t.closest('.b-done') || t.closest('.b-hard') || t.closest('.sp-done-btn')) {
        global.setTimeout(function () { if (doc.body.classList.contains('v-toc')) renderTocMindmap(false, false); }, 40);
      }
    });

    global.addEventListener('storage', function (e) {
      if (e.key === 'srv5' || e.key === 'si_shorts') {
        if (doc.body.classList.contains('v-toc')) renderTocMindmap(false, false);
      }
    });
  }

  var started = false;
  function init() {
    if (started || doc.getElementById('mm-toc-shell')) return false;
    if (!doc.getElementById('toc') && !doc.querySelector('section.sec')) return false;
    started = true;

    buildKnowledgeGraph();
    mountTocMindmap();
    [].slice.call(doc.querySelectorAll('section.sec')).forEach(function (sec) {
      if (!secControllers[sec.id]) {
        var ctrl = createSectionController(sec);
        if (ctrl) secControllers[sec.id] = ctrl;
      }
    });

    renderActiveSectionMindmaps(true);
    wireEvents();
    return true;
  }

  global.StudyMindmap = {
    version: VERSION,
    PART_COLORS: PART_COLORS,
    LANDMARKS: LANDMARKS,
    roomCode: roomCode,
    TAXONOMY: TAXONOMY,
    init: init,
    stats: function () {
      return {
        parts: graph.parts.length,
        groups: graph.totalGroups,
        subsections: graph.totalSubs,
        leaves: graph.totalLeaves,
        mountedSections: Object.keys(secControllers).length,
        depth: tocState.depth,
        partId: tocState.partId,
        groupId: tocState.groupId,
        subId: tocState.subId,
        fullscreen: tocState.fullscreen
      };
    },
    setDepth: function (d) { tocState.overviewDepth = d === 3 ? 3 : 2; mmStore.overviewDepth = tocState.overviewDepth; saveStore(); renderTocMindmap(true, false); },
    openPart: function (pid) {
      var target = pid === 'p2b' ? 'p2' : pid;
      if (!graph.partMap[target]) return;
      tocState.depth = 1; tocState.partId = target; tocState.groupId = null; tocState.subId = null;
      renderTocMindmap(true, true);
    },
    openGroup: function (gid) {
      var g = graph.groupMap[gid];
      if (!g) return;
      tocState.depth = 2; tocState.partId = g.partId; tocState.groupId = g.id; tocState.subId = null;
      renderTocMindmap(true, true);
    },
    openSub: function (sid) {
      var s = graph.secMap[sid];
      if (!s) return;
      tocState.depth = 3; tocState.partId = s.partId; tocState.groupId = s.groupId; tocState.subId = s.id;
      renderTocMindmap(true, true);
    },
    goUp: goUpDepth,
    setFullscreen: setFullscreen,
    closePreview: closePreviewDrawer,
    search: function (q) { tocState.query = String(q || ''); if (tocRefs.searchInput) tocRefs.searchInput.value = tocState.query; renderTocMindmap(true, false); },
    getController: function (secId) { return secControllers[secId] || null; }
  };

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
