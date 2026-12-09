/*!
 * mindmap.js — Study Island 3단 지식 마인드맵 순수 SVG 모듈 (v2.2.0)
 *
 * 설계 원칙
 *  - 외부 라이브러리 0개 · 순수 Vanilla JS + SVG (createElementNS)
 *  - CSP 'self' 100% 준수: inline 핸들러 · eval · new Function · innerHTML 일절 미사용
 *  - 기존 저장소 읽기 전용('srv5', 'si_shorts') · 자체 상태는 'si_mm' 키에만 격리 저장
 *  - 3단 계층 자동 구축: Level 1(8 Part) → Level 2(55 소단원) → Level 3(300+ 세부 기술·개념)
 *  - 데스크톱(>640px) 좌·우 대칭 방사형 2단/3단 트리 ↔ 모바일(≤640px) 1:1 네이티브 세로 스파인 트리
 *  - 줌/팬(버튼 + 드래그 + Ctrl/Cmd 휠) · 실시간 키워드 경로 하이라이트 검색 · 리프→카드 직행 점프
 */
(function (global) {
  'use strict';

  var VERSION = '2.2.0';
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var STORE_KEY = 'si_mm';
  var COMPACT_BP = 640;
  var doc = global.document;

  /* =========================================================================
   * 8개 Part 고유 컬러 팔레트 (Midnight Slate 다크 테마 WCAG AA+ 대비)
   * ========================================================================= */
  var PART_COLORS = {
    p1: '#38BDF8',
    p2: '#F0CA72',
    p2b: '#FB923C',
    p3: '#34D399',
    p4: '#FB7185',
    p5: '#A78BFA',
    p6: '#2DD4BF',
    p7: '#F472B6'
  };

  var BRANCH_PALETTE = [
    '#38BDF8',
    '#F0CA72',
    '#34D399',
    '#A78BFA',
    '#FB7185',
    '#2DD4BF',
    '#FB923C',
    '#F472B6'
  ];

  /* 33개 숏츠 기본 매핑 (StudyShorts.CATALOG 미로드 시 폴백) */
  var FALLBACK_SHORTS = {
    'p1-1': 'cia-triad',
    'p2-1': 'crypto-basics',
    'p2-2': 'classical',
    'p2-3': 'sym-asym',
    'p2-4': 'feistel',
    'p2-5': 'des-aes',
    'p2-6': 'modes',
    'p2-7': 'rsa-dh',
    'p2-8': 'hybrid-prng',
    'p2-9': 'cryptanalysis',
    'p2-10': 'sha3',
    'p2-11': 'mac-hmac',
    'p2-12': 'digital-sig',
    'p2-13': 'pki-x509',
    'p2-14': 'kerberos',
    'p3-2': 'user-auth',
    'p3-4': 'access-control',
    'p3-5': 'security-models',
    'p4-3': 'unix-linux',
    'p4-4': 'malware',
    'p4-7': 'mobile-iot',
    'p4-8': 'cloud-container',
    'p5-1': 'osi-tcpip',
    'p5-6': 'apt-social',
    'p5-8': 'ids-ips-fw',
    'p5-9': 'vpn-ipsec',
    'p6-2': 'web-attacks',
    'p6-3': 'ssl-tls',
    'p6-5': 'email-sec',
    'p6-6': 'ecommerce-set',
    'p7-1': 'isms-p-risk',
    'p7-5': 'cc-eval',
    'p7-6': 'law-privacy'
  };

  /* 비교표 1열 속성어(비기술 행) 필터 목록 */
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
    } catch (e) {
      return {};
    }
  }

  var mmStore = readJSON(STORE_KEY);
  if (mmStore.tocTab !== 'map' && mmStore.tocTab !== 'list') mmStore.tocTab = 'map';
  if (mmStore.depth !== 2 && mmStore.depth !== 3) mmStore.depth = 2;
  if (!mmStore.secFold || typeof mmStore.secFold !== 'object') mmStore.secFold = {};

  function saveStore() {
    try {
      global.localStorage.setItem(STORE_KEY, JSON.stringify(mmStore));
    } catch (e) {
      /* 저장 불가 환경 무시 */
    }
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
   * DOM / SVG 생성 유틸 (innerHTML 0% · CSP 100%)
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
   * 한글 텍스트 정제 · 중복 정규화 · 시각 폭 기반 줄바꿈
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
          if (rest) {
            lines.push(textUnits(rest) <= maxUnits ? rest : truncateUnits(rest, maxUnits));
          }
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
        cl.contains('ux-fold-btn') ||
        cl.contains('ux-cloze-btn') ||
        cl.contains('ux-memo-tag') ||
        cl.contains('st-badge') ||
        cl.contains('st-done') ||
        cl.contains('st-hard') ||
        cl.contains('ex') ||
        cl.contains('tr')
      )) return;
      if (n.tagName === 'BUTTON') return;
      for (var i = 0; i < n.childNodes.length; i++) walk(n.childNodes[i]);
    }
    walk(node);
    return parts.join(' ').replace(/\s+/g, ' ').trim();
  }

  function trimDashOutsideParens(s) {
    var depth = 0;
    for (var i = 0; i < s.length - 2; i++) {
      var c = s.charAt(i);
      if (c === '(') depth++;
      else if (c === ')' && depth > 0) depth--;
      else if (depth === 0 && s.slice(i, i + 3) === ' — ' && i > 2) {
        return s.slice(0, i).trim();
      }
    }
    return s;
  }

  function extractCleanTitle(node) {
    var raw = extractNodeText(node, false);
    var fullSearch = extractNodeText(node, true);
    var num = '';
    var m = raw.match(/^([①②③④⑤⑥⑦⑧⑨⑩])\s*/);
    if (m) {
      num = m[1];
      raw = raw.slice(m[0].length).trim();
    }
    raw = trimDashOutsideParens(raw);
    return { num: num, title: raw, search: fullSearch };
  }

  function hubShortTitle(text) {
    var s = String(text || '').trim();
    if (textUnits(s) > 9) {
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
   * 1. 전 55개 소단원 3단 지식 그래프 자동 구축 (Part → 소단원 → 세부 개념)
   * ========================================================================= */
  var graph = {
    parts: [],        // Level 1 (8)
    partMap: {},      // partId -> part
    secMap: {},       // secId -> sub
    leafMap: {},      // leafId -> leaf
    totalSubs: 0,
    totalLeaves: 0
  };

  function extractSectionLeaves(sec, partId, color) {
    var cols = sec.querySelector('.fused .cols');
    if (!cols) return [];

    var leaves = [];
    var seenKeys = [];
    var seenTokenSets = {};

    function isDuplicate(lbl) {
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

    function pushLeaf(title, searchExtra, src, targetEl, groupEl) {
      var lbl = trimDashOutsideParens(String(title || '').replace(/^[①②③④⑤⑥⑦⑧⑨⑩]\s*/, '').trim());
      if (!lbl || lbl.length < 2) return;
      if (ATTR_STOP[lbl]) return;
      if (/^(단골|주의|핵심|참고|요약|정리)/.test(lbl)) return;
      if (/^\d+[계층단계년일시간]/.test(lbl)) return;
      if (isDuplicate(lbl)) return;
      var lid = sec.id + '-l' + leaves.length;
      leaves.push({
        id: lid,
        partId: partId,
        secId: sec.id,
        title: lbl,
        searchText: (lbl + ' ' + (searchExtra || '')).toLowerCase(),
        source: src,
        color: color,
        targetEl: targetEl,
        groupEl: groupEl
      });
    }

    var gs = [].slice.call(cols.children).filter(function (c) {
      return c.classList && c.classList.contains('g');
    });
    var nonMemoGs = gs.filter(function (g) { return !g.classList.contains('ux-memo'); });
    var memoGs = gs.filter(function (g) { return g.classList.contains('ux-memo'); });

    // ① 최우선: .ux-tech > .ux-tech-hd (정확한 개별 기술 카드)
    nonMemoGs.forEach(function (g) {
      [].slice.call(g.querySelectorAll('.ux-tech')).forEach(function (techEl) {
        var hd = techEl.querySelector('.ux-tech-hd');
        if (!hd) return;
        var info = extractCleanTitle(hd);
        pushLeaf(info.title, info.search, 'tech', techEl, g);
      });
    });

    // ② 2순위: .ux-tech 가 없는 일반 .g > h4 핵심 영역명
    nonMemoGs.forEach(function (g) {
      if (g.querySelector('.ux-tech-hd')) return;
      var h4 = null;
      for (var i = 0; i < g.children.length; i++) {
        if (g.children[i].tagName === 'H4') { h4 = g.children[i]; break; }
      }
      if (!h4) return;
      var info = extractCleanTitle(h4);
      pushLeaf(info.title, info.search, 'h4', g, g);
    });

    // ③ 3순위: .ux-memo 요약 표의 실제 기술명 보강 (속성 행 필터링 + 중복 제거)
    memoGs.forEach(function (mg) {
      [].slice.call(mg.querySelectorAll('table')).forEach(function (tbl) {
        var rows = [].slice.call(tbl.querySelectorAll('tr'));
        if (rows.length < 2) return;
        var ths = [].slice.call(rows[0].querySelectorAll('th'));
        var col0Rows = [];
        for (var r = 1; r < rows.length; r++) {
          var firstTd = rows[r].querySelector('td');
          if (!firstTd) continue;
          var info = extractCleanTitle(firstTd);
          col0Rows.push({ info: info, tr: rows[r] });
        }
        var attrHits = 0;
        col0Rows.forEach(function (item) {
          if (ATTR_STOP[item.info.title]) attrHits++;
        });
        if (col0Rows.length && attrHits >= Math.max(2, Math.floor(col0Rows.length / 2))) {
          // 1열이 속성명인 비교표 → 헤더 열(th[1..n])에서 기술명 추출
          for (var hi = 1; hi < ths.length; hi++) {
            var hInfo = extractCleanTitle(ths[hi]);
            if (hInfo.title.length <= 28) {
              pushLeaf(hInfo.title, hInfo.search, 'memo', mg, mg);
            }
          }
        } else {
          col0Rows.forEach(function (item) {
            if (item.info.title.length <= 30) {
              pushLeaf(item.info.title, item.info.search, 'memo', item.tr, mg);
            }
          });
        }
      });
    });

    return leaves.slice(0, 8);
  }

  function buildKnowledgeGraph() {
    var toc = doc.getElementById('toc');
    if (!toc) return;
    graph.parts = [];
    graph.partMap = {};
    graph.secMap = {};
    graph.leafMap = {};
    graph.totalSubs = 0;
    graph.totalLeaves = 0;

    [].slice.call(toc.querySelectorAll('.ch[data-c]')).forEach(function (ch) {
      var pid = ch.getAttribute('data-c');
      var cn = ch.querySelector('.cn');
      var cname = ch.querySelector('.cname');
      var color = PART_COLORS[pid] || '#38BDF8';
      var part = {
        id: pid,
        num: cn ? cn.textContent.trim() : pid.toUpperCase(),
        name: cname ? cname.textContent.trim() : pid,
        color: color,
        subs: [],
        leafCount: 0,
        searchText: ''
      };
      part.searchText = (part.num + ' ' + part.name + ' ' + pid).toLowerCase();

      [].slice.call(ch.querySelectorAll('.ch-sub li a[href^="#"]')).forEach(function (a) {
        var sid = (a.getAttribute('href') || '').replace(/^#/, '');
        var secEl = doc.getElementById(sid);
        var tInfo = extractCleanTitle(a);
        var leaves = secEl ? extractSectionLeaves(secEl, pid, color) : [];
        var sub = {
          id: sid,
          partId: pid,
          title: tInfo.title || sid,
          color: color,
          leaves: leaves,
          searchText: (sid + ' ' + tInfo.title + ' ' + tInfo.search).toLowerCase()
        };
        leaves.forEach(function (lf) {
          graph.leafMap[lf.id] = lf;
        });
        part.subs.push(sub);
        part.leafCount += leaves.length;
        graph.secMap[sid] = sub;
        graph.totalSubs++;
        graph.totalLeaves += leaves.length;
      });

      graph.parts.push(part);
      graph.partMap[pid] = part;
    });
  }

  /* =========================================================================
   * SVG 프리미티브 (도트 그리드 · 허브 원형 · 곡선 가지 · 하단 포인트 라인 카드)
   * ========================================================================= */
  var patSeq = 0;

  function createSvgCanvas(vbW, vbH, ariaLabel, fixedSize) {
    var attrs = {
      'class': 'mm-svg',
      viewBox: '0 0 ' + vbW + ' ' + vbH,
      role: 'group',
      'aria-label': ariaLabel
    };
    if (fixedSize) {
      attrs.width = vbW;
      attrs.height = vbH;
    }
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

  function drawHubCircle(parent, cx, cy, r, color, titleLines, subText, fontSize) {
    var g = svgEl('g', { 'class': 'mm-hub' });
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
        'class': 'mm-hub-sub',
        x: cx,
        y: startY + (titleLines.length - 1) * lh + 17,
        'text-anchor': 'middle',
        'font-size': 10.8,
        fill: color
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

  function bindNodeClick(g, onActivate, shouldIgnoreClick) {
    g.setAttribute('tabindex', '0');
    g.setAttribute('role', 'button');
    g.addEventListener('click', function (e) {
      e.stopPropagation();
      if (shouldIgnoreClick && shouldIgnoreClick()) return;
      onActivate();
    });
    g.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        onActivate();
      }
    });
  }

  /* 둥근 노드 카드 (하단 컬러 포인트 라인 + 선택/매칭 하이라이트) */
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
      (opts.selected ? ' is-selected' : '') +
      (opts.matched ? ' is-match' : '') +
      (opts.dimmed ? ' is-dim' : '');

    var g = svgEl('g', {
      'class': cls,
      'aria-label': opts.ariaLabel || lines.join(' '),
      'data-mm-id': opts.nodeId || ''
    });
    g.style.setProperty('--mm-node-accent', color);

    var rx = isLeaf ? 8 : 11;
    g.appendChild(svgEl('rect', {
      'class': 'mm-node-box',
      x: x,
      y: y,
      width: w,
      height: h,
      rx: rx,
      ry: rx
    }));

    // 하단 컬러 포인트 라인
    g.appendChild(svgEl('rect', {
      x: x + (isLeaf ? 8 : 10),
      y: y + h - (isLeaf ? 3.2 : 3.8),
      width: Math.max(12, w - (isLeaf ? 16 : 20)),
      height: isLeaf ? 2.6 : 3.2,
      rx: 1.5,
      fill: color,
      opacity: opts.dimmed ? 0.35 : 0.92
    }));

    if (opts.selected || opts.matched) {
      g.appendChild(svgEl('rect', {
        x: x + 1,
        y: y + 1,
        width: w - 2,
        height: h - 2,
        rx: rx - 1,
        ry: rx - 1,
        fill: color,
        opacity: 0.11
      }));
    }

    var padX = isLeaf ? 10 : 12;
    var hasHeader = !!(metaLeft || badges.length);

    if (hasHeader) {
      var hy = y + 16;
      if (metaLeft) {
        g.appendChild(svgEl('circle', { cx: x + padX + 3, cy: hy - 3.5, r: 3, fill: color }));
        g.appendChild(svgEl('text', {
          x: x + padX + 10,
          y: hy,
          'font-size': 10.5,
          'font-weight': 800,
          fill: color
        }, metaLeft));
      }
      var bx = x + w - padX;
      for (var bi = badges.length - 1; bi >= 0; bi--) {
        var b = badges[bi];
        var bw = Math.max(20, Math.round(textUnits(b.text) * 9.8 + 10));
        bx -= bw;
        g.appendChild(svgEl('rect', {
          x: bx,
          y: y + 6,
          width: bw,
          height: 15,
          rx: 7.5,
          fill: b.bg || 'rgba(255,255,255,0.06)',
          stroke: b.color || '#64748b',
          'stroke-width': 0.7,
          'stroke-opacity': 0.55
        }));
        g.appendChild(svgEl('text', {
          x: bx + bw / 2,
          y: y + 16.6,
          'text-anchor': 'middle',
          'font-size': 9.8,
          'font-weight': 700,
          fill: b.color || '#cbd5e1'
        }, b.text));
        bx -= 4;
      }
    }

    var bodyTop = hasHeader ? y + 23 : y + 5;
    var bodyBottom = y + h - (isLeaf ? 5 : 6);
    var bodyMid = (bodyTop + bodyBottom) / 2;
    var blockH = lines.length * lh;
    var firstY = bodyMid - blockH / 2 + fs * 0.82;

    var txt = svgEl('text', {
      'class': 'mm-node-title',
      x: x + padX,
      y: firstY,
      'font-size': fs
    });
    lines.forEach(function (ln, li) {
      txt.appendChild(svgEl('tspan', { x: x + padX, dy: li === 0 ? 0 : lh }, ln));
    });
    g.appendChild(txt);

    if (opts.onClick) bindNodeClick(g, opts.onClick, opts.shouldIgnoreClick);
    parent.appendChild(g);
    return g;
  }

  /* =========================================================================
   * 2. 리프 → 소단원 내 해당 개념 카드 직행 스크롤 + 하이라이트 링
   * ========================================================================= */
  var pendingLeafJump = null;

  function scrollCardIntoView(targetEl) {
    if (!targetEl) return;
    try {
      targetEl.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        block: 'center'
      });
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

  function highlightAndScrollLeaf(leaf) {
    if (!leaf || !leaf.targetEl) return;
    var sec = doc.getElementById(leaf.secId);
    if (!sec) return;
    // 집중 필터가 걸려 있었다면 초기화
    var ctrl = secControllers[leaf.secId];
    if (ctrl && ctrl.focusOnly) ctrl.clearFocus();

    [].slice.call(sec.querySelectorAll('.mm-card-focus')).forEach(function (n) {
      n.classList.remove('mm-card-focus', 'mm-card-pulse');
    });
    ensureUnfolded(leaf.groupEl);

    var target = leaf.targetEl;
    target.style.setProperty('--mm-focus-color', leaf.color || '#38BDF8');
    target.classList.add('mm-card-focus');
    void target.offsetWidth;
    target.classList.add('mm-card-pulse');
    scrollCardIntoView(target);
  }

  function jumpToLeaf(leaf) {
    if (!leaf) return;
    var curHash = decodeURIComponent((global.location.hash || '').replace(/^#/, ''));
    if (curHash === leaf.secId) {
      highlightAndScrollLeaf(leaf);
      return;
    }
    pendingLeafJump = leaf;
    global.location.hash = '#' + leaf.secId;
  }

  /* =========================================================================
   * 3. 홈 목차 3단 마인드맵 (2단/3단 전환 · Part 3단 드릴다운 · 줌/팬 · 검색)
   * ========================================================================= */
  var tocShell = null;
  var tocRefs = {};
  var tocState = {
    mode: mmStore.tocTab,    // 'map' | 'list'
    depth: mmStore.depth,    // 2 | 3
    drillPartId: null,       // null = 전체 지도 | 'p2' 등 = 3단 드릴다운
    filter: 'all',           // 'all' | 'hard' | 'todo'
    query: '',               // 실시간 검색어
    autoDepthBySearch: false
  };

  /* 줌/팬 상태 */
  var pz = {
    scale: 1,
    tx: 0,
    ty: 0,
    svgW: 1120,
    svgH: 800,
    dragging: false,
    startX: 0,
    startY: 0,
    origTx: 0,
    origTy: 0,
    moved: 0,
    justDragged: false
  };

  function clampScale(s) {
    return Math.max(0.22, Math.min(2.2, s));
  }

  function applyTransform() {
    if (!tocRefs.panLayer) return;
    tocRefs.panLayer.style.transform =
      'translate(' + pz.tx.toFixed(1) + 'px, ' + pz.ty.toFixed(1) + 'px) scale(' + pz.scale.toFixed(4) + ')';
    if (tocRefs.zoomPct) {
      tocRefs.zoomPct.textContent = Math.round(pz.scale * 100) + '%';
    }
  }

  function fitViewport(mode) {
    if (!tocRefs.viewport) return;
    var vpW = tocRefs.viewport.clientWidth || 1080;
    var vpH = tocRefs.viewport.clientHeight || 620;
    var pad = 16;

    if (mode === 'fitAll') {
      var sAll = clampScale(Math.min((vpW - pad * 2) / pz.svgW, (vpH - pad * 2) / pz.svgH));
      pz.scale = sAll;
      pz.tx = (vpW - pz.svgW * sAll) / 2;
      pz.ty = (vpH - pz.svgH * sAll) / 2;
    } else if (mode === 'compactTop') {
      var sMob = clampScale(Math.min(1, (vpW - 12) / pz.svgW));
      pz.scale = sMob;
      pz.tx = (vpW - pz.svgW * sMob) / 2;
      pz.ty = 10;
    } else if (mode === 'hubCenter') {
      var sW = clampScale(Math.min(1, (vpW - pad * 2) / pz.svgW));
      pz.scale = sW;
      pz.tx = (vpW - pz.svgW * sW) / 2;
      pz.ty = (vpH - pz.svgH * sW) / 2;
    } else if (mode === 'universeCenter') {
      var sUni = clampScale(Math.min(0.72, (vpW - 24) / pz.svgW));
      pz.scale = sUni;
      pz.tx = (vpW - pz.svgW * sUni) / 2;
      pz.ty = vpH / 2 - (pz.svgH / 2) * sUni;
    }
    applyTransform();
  }

  function focusSvgPoint(svgX, svgY, targetScale) {
    if (!tocRefs.viewport) return;
    var vpW = tocRefs.viewport.clientWidth || 1080;
    var vpH = tocRefs.viewport.clientHeight || 620;
    var s = clampScale(targetScale || pz.scale);
    pz.scale = s;
    pz.tx = vpW / 2 - svgX * s;
    pz.ty = vpH / 2 - svgY * s;
    applyTransform();
  }

  function zoomAroundCenter(factor) {
    if (!tocRefs.viewport) return;
    var vpW = tocRefs.viewport.clientWidth || 1080;
    var vpH = tocRefs.viewport.clientHeight || 620;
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
      if (pz.moved >= 4) {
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

  function ignoreClickAfterDrag() {
    return pz.justDragged;
  }

  /* 실시간 검색 매칭 계산 */
  function computeSearchMatch(rawQuery) {
    var q = String(rawQuery || '').trim().toLowerCase();
    if (!q) return { active: false, parts: {}, subs: {}, leaves: {}, count: 0, leafHits: 0, firstKey: null };

    var parts = {};
    var subs = {};
    var leaves = {};
    var count = 0;
    var leafHits = 0;
    var firstKey = null;

    graph.parts.forEach(function (part) {
      var pDirect = part.searchText.indexOf(q) >= 0;
      if (pDirect) {
        parts[part.id] = 'direct';
        count++;
        if (!firstKey) firstKey = 'part:' + part.id;
      }
      part.subs.forEach(function (sub) {
        var sDirect = sub.searchText.indexOf(q) >= 0;
        if (sDirect) {
          subs[sub.id] = 'direct';
          if (!parts[part.id]) parts[part.id] = 'path';
          count++;
          if (!firstKey) firstKey = 'sub:' + sub.id;
        }
        sub.leaves.forEach(function (lf) {
          if (lf.searchText.indexOf(q) >= 0) {
            leaves[lf.id] = 'direct';
            if (!subs[sub.id]) subs[sub.id] = 'path';
            if (!parts[part.id]) parts[part.id] = 'path';
            count++;
            leafHits++;
            if (!firstKey || firstKey.indexOf('leaf:') !== 0) firstKey = 'leaf:' + lf.id;
          }
        });
      });
    });

    return {
      active: true,
      parts: parts,
      subs: subs,
      leaves: leaves,
      count: count,
      leafHits: leafHits,
      firstKey: firstKey
    };
  }

  function partStats(part, prog) {
    var done = 0;
    var hard = 0;
    var sTot = 0;
    var sDone = 0;
    part.subs.forEach(function (s) {
      if (prog.done[s.id]) done++;
      if (prog.hard[s.id]) hard++;
      if (prog.secToShort[s.id]) {
        sTot++;
        if (prog.watchedSec[s.id]) sDone++;
      }
    });
    return { total: part.subs.length, done: done, hard: hard, sTot: sTot, sDone: sDone };
  }

  function subStatusBadges(sub, prog) {
    var badges = [];
    if (prog.done[sub.id]) badges.push({ text: '✓', color: '#86dfa1', bg: 'rgba(52,211,153,0.18)' });
    else if (prog.hard[sub.id]) badges.push({ text: '★', color: '#f6df9e', bg: 'rgba(240,202,114,0.18)' });
    if (prog.secToShort[sub.id] && prog.watchedSec[sub.id]) {
      badges.push({ text: '▶', color: '#7dd3fc', bg: 'rgba(56,189,248,0.18)' });
    }
    return badges;
  }

  function subMatchesTopFilter(sub, prog) {
    if (tocState.filter === 'all') return true;
    if (tocState.filter === 'hard') return !!prog.hard[sub.id];
    if (tocState.filter === 'todo') return !prog.done[sub.id];
    return true;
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
   * 렌더러 A: 데스크톱 홈 2단 (중앙 허브 → 8 Part → 55 소단원 좌우 대칭 방사형)
   * ----------------------------------------------------------------------- */
  function buildOverview2Desktop(prog, match) {
    var W = 1120;
    var partW = 176;
    var partH = 66;
    var subW = 236;
    var subH = 34;
    var subGap = 6;
    var partGap = 20;
    var padTop = 24;
    var hubR = 58;
    var cx = W / 2;

    var leftParts = graph.parts.slice(0, 4);
    var rightParts = graph.parts.slice(4);

    function layoutSide(list) {
      var blocks = [];
      var y = padTop;
      list.forEach(function (p) {
        var subsH = p.subs.length * subH + Math.max(0, p.subs.length - 1) * subGap;
        var bh = Math.max(partH, subsH);
        var py = y + (bh - partH) / 2;
        var subItems = [];
        var sy = y + (bh - subsH) / 2;
        p.subs.forEach(function (s) {
          subItems.push({ sub: s, y: sy, h: subH });
          sy += subH + subGap;
        });
        blocks.push({ part: p, py: py, ph: partH, subs: subItems });
        y += bh + partGap;
      });
      return { blocks: blocks, totalH: y - partGap + padTop };
    }

    var L = layoutSide(leftParts);
    var R = layoutSide(rightParts);
    var H = Math.max(L.totalH, R.totalH, 520);
    var cy = H / 2;

    var svg = createSvgCanvas(W, H, '정보보호론 2단 전체 마인드맵', true);
    var bLayer = svgEl('g');
    var nLayer = svgEl('g');
    svg.appendChild(bLayer);
    svg.appendChild(nLayer);

    var coords = {};

    function drawSide(layout, side) {
      var offsetY = (H - layout.totalH) / 2;
      var pX = side === 'left' ? (cx - hubR - 54 - partW) : (cx + hubR + 54);
      var sX = side === 'left' ? 16 : (W - 16 - subW);

      layout.blocks.forEach(function (blk) {
        var p = blk.part;
        var st = partStats(p, prog);
        var py = blk.py + offsetY;
        var pMidY = py + blk.ph / 2;
        var pMatch = match.active ? !!match.parts[p.id] : false;
        var pDim = match.active && !pMatch;

        var hubStartX = side === 'left' ? (cx - hubR + 2) : (cx + hubR - 2);
        var pHubAnchorX = side === 'left' ? (pX + partW) : pX;
        var pOutAnchorX = side === 'left' ? pX : (pX + partW);

        var pPath = svgEl('path', {
          'class': 'mm-branch' + (pMatch ? ' is-hi' : (pDim ? ' is-dim' : '')),
          d: bezierH(hubStartX, cy, pHubAnchorX, pMidY),
          stroke: p.color,
          'stroke-width': pMatch ? 4.2 : 3.2
        });
        bLayer.appendChild(pPath);

        coords['part:' + p.id] = { cx: pX + partW / 2, cy: pMidY };

        drawCard(nLayer, {
          nodeId: 'part:' + p.id,
          x: pX,
          y: py,
          w: partW,
          h: blk.ph,
          color: p.color,
          metaLeft: p.num,
          badges: [{ text: st.done + '/' + st.total, color: st.done ? '#86dfa1' : '#8490a4', bg: 'rgba(255,255,255,0.05)' }],
          lines: wrapKorean(hubShortTitle(p.name), 11.5, 2),
          fontSize: 12.6,
          matched: pMatch,
          dimmed: pDim,
          ariaLabel: p.num + ' ' + p.name + ' 3단 세부 펼치기',
          shouldIgnoreClick: ignoreClickAfterDrag,
          onClick: function () {
            tocState.drillPartId = p.id;
            renderTocMindmap(true);
          }
        });

        blk.subs.forEach(function (si) {
          var s = si.sub;
          var sy = si.y + offsetY;
          var sMidY = sy + si.h / 2;
          var sInAnchorX = side === 'left' ? (sX + subW) : sX;
          var sMatch = match.active ? !!match.subs[s.id] : false;
          var sDim = (match.active && !sMatch) || (!match.active && !subMatchesTopFilter(s, prog));
          var sCol = prog.done[s.id] ? '#34D399' : (prog.hard[s.id] ? '#F0CA72' : p.color);

          bLayer.appendChild(svgEl('path', {
            'class': 'mm-branch' + (sMatch ? ' is-hi' : (sDim ? ' is-dim' : '')),
            d: bezierH(pOutAnchorX, pMidY, sInAnchorX, sMidY),
            stroke: sCol,
            'stroke-width': sMatch ? 2.8 : 1.9
          }));

          coords['sub:' + s.id] = { cx: sX + subW / 2, cy: sMidY };
          var sBadges = subStatusBadges(s, prog);
          var maxU = sBadges.length ? 12.2 : 15.8;

          drawCard(nLayer, {
            nodeId: 'sub:' + s.id,
            x: sX,
            y: sy,
            w: subW,
            h: si.h,
            color: sCol,
            badges: sBadges,
            lines: [truncateUnits(s.title, maxU)],
            fontSize: 12,
            isLeaf: true,
            matched: sMatch,
            dimmed: sDim,
            ariaLabel: s.id + ' ' + s.title + ' 이동',
            shouldIgnoreClick: ignoreClickAfterDrag,
            onClick: function () { global.location.hash = '#' + s.id; }
          });
        });
      });
    }

    drawSide(L, 'left');
    drawSide(R, 'right');
    drawHubCircle(nLayer, cx, cy, hubR, '#38BDF8', ['정보보호론'], '8 Part · ' + graph.totalSubs + '단원', 15);
    return { svg: svg, w: W, h: H, coords: coords, fitMode: 'hubCenter' };
  }

  /* -----------------------------------------------------------------------
   * 렌더러 B: 데스크톱 홈 3단 전체 (8 Part → 55 소단원 → 300+ 세부 기술 리프)
   * ----------------------------------------------------------------------- */
  function buildOverview3Desktop(prog, match) {
    var W = 1660;
    var hubR = 60;
    var cx = W / 2;
    var partW = 158;
    var partH = 60;
    var subW = 204;
    var subH = 42;
    var leafW = 246;
    var leafH = 30;
    var leafGap = 5;
    var subGap = 12;
    var partGap = 24;
    var padTop = 26;

    var leftParts = graph.parts.slice(0, 4);
    var rightParts = graph.parts.slice(4);

    function layoutSide(list) {
      var pBlocks = [];
      var y = padTop;
      list.forEach(function (p) {
        var sStartY = y;
        var sBlocks = [];
        p.subs.forEach(function (s) {
          var lCnt = s.leaves.length;
          var lTotH = lCnt ? (lCnt * leafH + (lCnt - 1) * leafGap) : 0;
          var sBlockH = Math.max(subH, lTotH);
          var sy = y + (sBlockH - subH) / 2;
          var ly = y + (sBlockH - lTotH) / 2;
          var lItems = [];
          s.leaves.forEach(function (lf) {
            lItems.push({ leaf: lf, y: ly, h: leafH });
            ly += leafH + leafGap;
          });
          sBlocks.push({ sub: s, y: sy, h: subH, leaves: lItems });
          y += sBlockH + subGap;
        });
        var pBlockH = Math.max(partH, (y - subGap) - sStartY);
        var py = sStartY + (pBlockH - partH) / 2;
        pBlocks.push({ part: p, y: py, h: partH, subs: sBlocks });
        y = sStartY + pBlockH + partGap;
      });
      return { blocks: pBlocks, totalH: y - partGap + padTop };
    }

    var L = layoutSide(leftParts);
    var R = layoutSide(rightParts);
    var H = Math.max(L.totalH, R.totalH, 680);
    var cy = H / 2;

    var svg = createSvgCanvas(W, H, '정보보호론 3단 전체 세부 개념 마인드맵', true);
    var bLayer = svgEl('g');
    var nLayer = svgEl('g');
    svg.appendChild(bLayer);
    svg.appendChild(nLayer);
    var coords = {};

    function drawSide(layout, side) {
      var offsetY = (H - layout.totalH) / 2;
      var pX = side === 'left' ? (cx - hubR - 50 - partW) : (cx + hubR + 50);
      var sX = side === 'left' ? (pX - 52 - subW) : (pX + partW + 52);
      var lX = side === 'left' ? (sX - 50 - leafW) : (sX + subW + 50);

      layout.blocks.forEach(function (pBlk) {
        var p = pBlk.part;
        var py = pBlk.y + offsetY;
        var pMidY = py + pBlk.h / 2;
        var pMatch = match.active ? !!match.parts[p.id] : false;
        var pDim = match.active && !pMatch;

        var hStart = side === 'left' ? (cx - hubR + 2) : (cx + hubR - 2);
        var pIn = side === 'left' ? (pX + partW) : pX;
        var pOut = side === 'left' ? pX : (pX + partW);

        bLayer.appendChild(svgEl('path', {
          'class': 'mm-branch' + (pMatch ? ' is-hi' : (pDim ? ' is-dim' : '')),
          d: bezierH(hStart, cy, pIn, pMidY),
          stroke: p.color,
          'stroke-width': pMatch ? 4.4 : 3.2
        }));
        coords['part:' + p.id] = { cx: pX + partW / 2, cy: pMidY };

        drawCard(nLayer, {
          nodeId: 'part:' + p.id,
          x: pX,
          y: py,
          w: partW,
          h: pBlk.h,
          color: p.color,
          metaLeft: p.num,
          badges: [{ text: p.leafCount + '개념', color: p.color, bg: 'rgba(255,255,255,0.05)' }],
          lines: [truncateUnits(hubShortTitle(p.name), 10.2)],
          fontSize: 12.2,
          matched: pMatch,
          dimmed: pDim,
          ariaLabel: p.num + ' ' + p.name + ' 집중 드릴다운',
          shouldIgnoreClick: ignoreClickAfterDrag,
          onClick: function () {
            tocState.drillPartId = p.id;
            renderTocMindmap(true);
          }
        });

        pBlk.subs.forEach(function (sBlk) {
          var s = sBlk.sub;
          var sy = sBlk.y + offsetY;
          var sMidY = sy + sBlk.h / 2;
          var sIn = side === 'left' ? (sX + subW) : sX;
          var sOut = side === 'left' ? sX : (sX + subW);
          var sMatch = match.active ? !!match.subs[s.id] : false;
          var sDim = (match.active && !sMatch) || (!match.active && !subMatchesTopFilter(s, prog));

          bLayer.appendChild(svgEl('path', {
            'class': 'mm-branch' + (sMatch ? ' is-hi' : (sDim ? ' is-dim' : '')),
            d: bezierH(pOut, pMidY, sIn, sMidY),
            stroke: p.color,
            'stroke-width': sMatch ? 3.2 : 2.1
          }));
          coords['sub:' + s.id] = { cx: sX + subW / 2, cy: sMidY };

          drawCard(nLayer, {
            nodeId: 'sub:' + s.id,
            x: sX,
            y: sy,
            w: subW,
            h: sBlk.h,
            color: p.color,
            metaLeft: s.id,
            badges: subStatusBadges(s, prog),
            lines: [truncateUnits(s.title, 13.5)],
            fontSize: 11.8,
            matched: sMatch,
            dimmed: sDim,
            ariaLabel: s.id + ' ' + s.title,
            shouldIgnoreClick: ignoreClickAfterDrag,
            onClick: function () { global.location.hash = '#' + s.id; }
          });

          sBlk.leaves.forEach(function (lItem) {
            var lf = lItem.leaf;
            var ly = lItem.y + offsetY;
            var lMidY = ly + lItem.h / 2;
            var lIn = side === 'left' ? (lX + leafW) : lX;
            var lMatch = match.active ? !!match.leaves[lf.id] : false;
            var lDim = match.active ? !lMatch : sDim;

            bLayer.appendChild(svgEl('path', {
              'class': 'mm-branch' + (lMatch ? ' is-hi' : (lDim ? ' is-dim' : '')),
              d: bezierH(sOut, sMidY, lIn, lMidY),
              stroke: p.color,
              'stroke-width': lMatch ? 2.8 : 1.5
            }));
            coords['leaf:' + lf.id] = { cx: lX + leafW / 2, cy: lMidY };

            drawCard(nLayer, {
              nodeId: 'leaf:' + lf.id,
              x: lX,
              y: ly,
              w: leafW,
              h: lItem.h,
              color: p.color,
              lines: [truncateUnits(lf.title, 17.5)],
              fontSize: 11.5,
              isLeaf: true,
              matched: lMatch,
              dimmed: lDim,
              ariaLabel: lf.title + ' (' + s.id + ' 카드로 이동)',
              shouldIgnoreClick: ignoreClickAfterDrag,
              onClick: function () { jumpToLeaf(lf); }
            });
          });
        });
      });
    }

    drawSide(L, 'left');
    drawSide(R, 'right');
    drawHubCircle(nLayer, cx, cy, hubR, '#38BDF8', ['정보보호론'], graph.totalSubs + '단원 · ' + graph.totalLeaves + '개념', 15);
    return { svg: svg, w: W, h: H, coords: coords, fitMode: 'universeCenter' };
  }

  /* -----------------------------------------------------------------------
   * 렌더러 C: 데스크톱 Part 3단 드릴다운 (중앙 Part 허브 → 소단원 → 세부 기술 리프)
   * ----------------------------------------------------------------------- */
  function buildPartDrill3Desktop(part, prog, match) {
    var W = 1120;
    var hubR = 56;
    var cx = W / 2;
    var subW = 192;
    var subH = 54;
    var leafW = 248;
    var leafH = 32;
    var leafGap = 6;
    var subGap = 16;
    var padTop = 22;

    var half = Math.ceil(part.subs.length / 2);
    var leftSubs = part.subs.slice(0, half);
    var rightSubs = part.subs.slice(half);

    function layoutSide(list) {
      var blocks = [];
      var y = padTop;
      list.forEach(function (s) {
        var lCnt = s.leaves.length;
        var lTotH = lCnt ? (lCnt * leafH + (lCnt - 1) * leafGap) : 0;
        var bh = Math.max(subH, lTotH);
        var sy = y + (bh - subH) / 2;
        var ly = y + (bh - lTotH) / 2;
        var lItems = [];
        s.leaves.forEach(function (lf) {
          lItems.push({ leaf: lf, y: ly, h: leafH });
          ly += leafH + leafGap;
        });
        blocks.push({ sub: s, sy: sy, sh: subH, leaves: lItems });
        y += bh + subGap;
      });
      return { blocks: blocks, totalH: y - subGap + padTop };
    }

    var L = layoutSide(leftSubs);
    var R = layoutSide(rightSubs);
    var H = Math.max(L.totalH, R.totalH, 460);
    var cy = H / 2;

    var svg = createSvgCanvas(W, H, part.num + ' ' + part.name + ' 3단 세부 마인드맵', true);
    var bLayer = svgEl('g');
    var nLayer = svgEl('g');
    svg.appendChild(bLayer);
    svg.appendChild(nLayer);
    var coords = {};

    function drawSide(layout, side) {
      var offsetY = (H - layout.totalH) / 2;
      var sX = side === 'left' ? (cx - hubR - 44 - subW) : (cx + hubR + 44);
      var lX = side === 'left' ? 14 : (W - 14 - leafW);

      layout.blocks.forEach(function (blk, idx) {
        var s = blk.sub;
        var sy = blk.sy + offsetY;
        var sMidY = sy + blk.sh / 2;
        var sMatch = match.active ? !!match.subs[s.id] : false;
        var sDim = (match.active && !sMatch) || (!match.active && !subMatchesTopFilter(s, prog));
        var branchCol = BRANCH_PALETTE[(BRANCH_PALETTE.indexOf(part.color) + idx) % BRANCH_PALETTE.length];

        var hStart = side === 'left' ? (cx - hubR + 2) : (cx + hubR - 2);
        var sIn = side === 'left' ? (sX + subW) : sX;
        var sOut = side === 'left' ? sX : (sX + subW);

        bLayer.appendChild(svgEl('path', {
          'class': 'mm-branch' + (sMatch ? ' is-hi' : (sDim ? ' is-dim' : '')),
          d: bezierH(hStart, cy, sIn, sMidY),
          stroke: branchCol,
          'stroke-width': sMatch ? 3.8 : 2.9
        }));
        coords['sub:' + s.id] = { cx: sX + subW / 2, cy: sMidY };

        drawCard(nLayer, {
          nodeId: 'sub:' + s.id,
          x: sX,
          y: sy,
          w: subW,
          h: blk.sh,
          color: branchCol,
          metaLeft: s.id,
          badges: subStatusBadges(s, prog),
          lines: wrapKorean(s.title, 12.6, 2),
          fontSize: 12.2,
          matched: sMatch,
          dimmed: sDim,
          ariaLabel: s.id + ' ' + s.title + ' 이동',
          shouldIgnoreClick: ignoreClickAfterDrag,
          onClick: function () { global.location.hash = '#' + s.id; }
        });

        blk.leaves.forEach(function (lItem) {
          var lf = lItem.leaf;
          var ly = lItem.y + offsetY;
          var lMidY = ly + lItem.h / 2;
          var lIn = side === 'left' ? (lX + leafW) : lX;
          var lMatch = match.active ? !!match.leaves[lf.id] : false;
          var lDim = match.active ? !lMatch : sDim;

          bLayer.appendChild(svgEl('path', {
            'class': 'mm-branch' + (lMatch ? ' is-hi' : (lDim ? ' is-dim' : '')),
            d: bezierH(sOut, sMidY, lIn, lMidY),
            stroke: branchCol,
            'stroke-width': lMatch ? 3 : 1.7
          }));
          coords['leaf:' + lf.id] = { cx: lX + leafW / 2, cy: lMidY };

          drawCard(nLayer, {
            nodeId: 'leaf:' + lf.id,
            x: lX,
            y: ly,
            w: leafW,
            h: lItem.h,
            color: branchCol,
            lines: [truncateUnits(lf.title, 17.6)],
            fontSize: 11.8,
            isLeaf: true,
            matched: lMatch,
            dimmed: lDim,
            ariaLabel: lf.title + ' 카드로 바로 이동',
            shouldIgnoreClick: ignoreClickAfterDrag,
            onClick: function () { jumpToLeaf(lf); }
          });
        });
      });
    }

    drawSide(L, 'left');
    drawSide(R, 'right');

    var st = partStats(part, prog);
    var hubLines = [part.num].concat(wrapKorean(hubShortTitle(part.name), 7.4, 1));
    drawHubCircle(nLayer, cx, cy, hubR, part.color, hubLines, st.total + '단원 · ' + part.leafCount + '개념', 13.5);
    return { svg: svg, w: W, h: H, coords: coords, fitMode: 'fitAll' };
  }

  /* -----------------------------------------------------------------------
   * 렌더러 D: 모바일(≤640px) 1:1 네이티브 세로 스파인 다단 트리 (홈 2단/3단 & 드릴다운)
   * ----------------------------------------------------------------------- */
  function buildMobileSpine(partsToRender, isDrill, showLeaves, prog, match) {
    var W = 340;
    var hubR = 36;
    var hubCx = W / 2;
    var hubCy = 46;
    var pTrunkX = 16;
    var pX = 34;
    var pW = W - pX - 8;
    var sTrunkX = isDrill ? 16 : 44;
    var sX = isDrill ? 34 : 60;
    var sW = W - sX - 8;
    var lTrunkX = isDrill ? 44 : 70;
    var lX = isDrill ? 60 : 86;
    var lW = W - lX - 8;

    var curY = hubCy + hubR + 20;
    var items = [];

    partsToRender.forEach(function (part) {
      var pEntry = { part: part, y: curY, h: 52, subs: [] };
      if (!isDrill) curY += pEntry.h + 8;

      part.subs.forEach(function (sub) {
        var sEntry = { sub: sub, y: curY, h: 42, leaves: [] };
        curY += sEntry.h + 6;
        if (showLeaves) {
          sub.leaves.forEach(function (lf) {
            sEntry.leaves.push({ leaf: lf, y: curY, h: 32 });
            curY += 32 + 5;
          });
          curY += 3;
        }
        pEntry.subs.push(sEntry);
      });
      curY += 8;
      items.push(pEntry);
    });

    var H = curY + 12;
    var svg = createSvgCanvas(W, H, '모바일 다단 지식 마인드맵', true);
    var bLayer = svgEl('g');
    var nLayer = svgEl('g');
    svg.appendChild(bLayer);
    svg.appendChild(nLayer);
    var coords = {};

    var rootColor = isDrill ? partsToRender[0].color : '#38BDF8';
    bLayer.appendChild(svgEl('path', {
      'class': 'mm-branch',
      d: 'M ' + hubCx + ' ' + (hubCy + hubR) +
        ' L ' + hubCx + ' ' + (hubCy + hubR + 8) +
        ' Q ' + hubCx + ' ' + (hubCy + hubR + 14) + ', ' + (hubCx - 8) + ' ' + (hubCy + hubR + 14) +
        ' L ' + (pTrunkX + 8) + ' ' + (hubCy + hubR + 14) +
        ' Q ' + pTrunkX + ' ' + (hubCy + hubR + 14) + ', ' + pTrunkX + ' ' + (hubCy + hubR + 20),
      stroke: rootColor,
      'stroke-width': 2.5
    }));

    var prevPY = hubCy + hubR + 16;
    items.forEach(function (pe) {
      var part = pe.part;
      var pMatch = match.active ? !!match.parts[part.id] : false;
      var pDim = match.active && !pMatch;

      if (!isDrill) {
        var pMid = pe.y + pe.h / 2;
        bLayer.appendChild(svgEl('path', {
          'class': 'mm-branch' + (pMatch ? ' is-hi' : (pDim ? ' is-dim' : '')),
          d: elbowV(pTrunkX, prevPY, pX, pMid),
          stroke: part.color,
          'stroke-width': pMatch ? 3.2 : 2.4
        }));
        prevPY = pMid - 5;
        coords['part:' + part.id] = { cx: pX + pW / 2, cy: pMid };

        var st = partStats(part, prog);
        drawCard(nLayer, {
          nodeId: 'part:' + part.id,
          x: pX,
          y: pe.y,
          w: pW,
          h: pe.h,
          color: part.color,
          metaLeft: part.num,
          badges: [
            { text: '✓ ' + st.done + '/' + st.total, color: st.done ? '#86dfa1' : '#8490a4', bg: 'rgba(255,255,255,0.05)' },
            { text: part.leafCount + '개념', color: part.color, bg: 'rgba(255,255,255,0.04)' }
          ],
          lines: [truncateUnits(hubShortTitle(part.name), 18.5)],
          fontSize: 12.6,
          matched: pMatch,
          dimmed: pDim,
          ariaLabel: part.num + ' ' + part.name + ' 3단 펼치기',
          shouldIgnoreClick: ignoreClickAfterDrag,
          onClick: function () {
            tocState.drillPartId = part.id;
            renderTocMindmap(true);
          }
        });
      }

      var prevSY = isDrill ? prevPY : (pe.y + pe.h);
      pe.subs.forEach(function (se) {
        var sub = se.sub;
        var sMid = se.y + se.h / 2;
        var sMatch = match.active ? !!match.subs[sub.id] : false;
        var sDim = (match.active && !sMatch) || (!match.active && !subMatchesTopFilter(sub, prog));

        bLayer.appendChild(svgEl('path', {
          'class': 'mm-branch' + (sMatch ? ' is-hi' : (sDim ? ' is-dim' : '')),
          d: elbowV(sTrunkX, prevSY, sX, sMid),
          stroke: part.color,
          'stroke-width': sMatch ? 2.8 : 2
        }));
        prevSY = sMid - 4;
        if (isDrill) prevPY = prevSY;
        coords['sub:' + sub.id] = { cx: sX + sW / 2, cy: sMid };

        drawCard(nLayer, {
          nodeId: 'sub:' + sub.id,
          x: sX,
          y: se.y,
          w: sW,
          h: se.h,
          color: part.color,
          metaLeft: sub.id,
          badges: subStatusBadges(sub, prog),
          lines: [truncateUnits(sub.title, 17.5)],
          fontSize: 12,
          matched: sMatch,
          dimmed: sDim,
          ariaLabel: sub.id + ' ' + sub.title,
          shouldIgnoreClick: ignoreClickAfterDrag,
          onClick: function () { global.location.hash = '#' + sub.id; }
        });

        var prevLY = se.y + se.h;
        se.leaves.forEach(function (le) {
          var lf = le.leaf;
          var lMid = le.y + le.h / 2;
          var lMatch = match.active ? !!match.leaves[lf.id] : false;
          var lDim = match.active ? !lMatch : sDim;

          bLayer.appendChild(svgEl('path', {
            'class': 'mm-branch' + (lMatch ? ' is-hi' : (lDim ? ' is-dim' : '')),
            d: elbowV(lTrunkX, prevLY, lX, lMid),
            stroke: part.color,
            'stroke-width': lMatch ? 2.4 : 1.5
          }));
          prevLY = lMid - 3;
          coords['leaf:' + lf.id] = { cx: lX + lW / 2, cy: lMid };

          drawCard(nLayer, {
            nodeId: 'leaf:' + lf.id,
            x: lX,
            y: le.y,
            w: lW,
            h: le.h,
            color: part.color,
            lines: [truncateUnits(lf.title, 17)],
            fontSize: 11.6,
            isLeaf: true,
            matched: lMatch,
            dimmed: lDim,
            ariaLabel: lf.title + ' 카드로 이동',
            shouldIgnoreClick: ignoreClickAfterDrag,
            onClick: function () { jumpToLeaf(lf); }
          });
        });
      });
    });

    if (isDrill) {
      var dp = partsToRender[0];
      drawHubCircle(nLayer, hubCx, hubCy, hubR, dp.color, [dp.num], dp.leafCount + '개 개념', 13);
    } else {
      drawHubCircle(nLayer, hubCx, hubCy, hubR, '#38BDF8', ['정보보호론'], graph.totalSubs + '단원', 13);
    }
    return { svg: svg, w: W, h: H, coords: coords, fitMode: 'compactTop' };
  }

  function applyTocTabUI() {
    var isMap = tocState.mode === 'map';
    doc.body.classList.toggle('mm-toc-map', isMap);
    if (tocRefs.tabMap) tocRefs.tabMap.setAttribute('aria-selected', isMap ? 'true' : 'false');
    if (tocRefs.tabList) tocRefs.tabList.setAttribute('aria-selected', isMap ? 'false' : 'true');
    if (tocRefs.panel) tocRefs.panel.style.display = isMap ? '' : 'none';
  }

  var lastCoords = {};

  function renderTocMindmap(resetCamera) {
    if (!tocShell || !tocRefs.panLayer) return;
    var prog = readProgress();
    updateTocStatsChips(prog);
    applyTocTabUI();
    if (tocState.mode !== 'map') return;

    var match = computeSearchMatch(tocState.query);

    // 검색 시 세부 리프가 매칭되면 자동으로 3단 전개 (현재 Part에 없으면 전체 3단으로)
    if (match.active) {
      if (tocState.drillPartId && !match.parts[tocState.drillPartId] && match.count > 0) {
        tocState.drillPartId = null;
      }
      if (!tocState.drillPartId && match.leafHits > 0 && tocState.depth === 2) {
        tocState.depth = 3;
        tocState.autoDepthBySearch = true;
      }
    } else if (tocState.autoDepthBySearch) {
      tocState.depth = mmStore.depth;
      tocState.autoDepthBySearch = false;
    }

    // 검색 상태 UI
    if (tocRefs.searchClear) tocRefs.searchClear.classList.toggle('is-show', !!tocState.query);
    if (tocRefs.matchChip) {
      tocRefs.matchChip.classList.toggle('is-show', match.active);
      tocRefs.matchChip.classList.toggle('is-empty', match.active && match.count === 0);
      tocRefs.matchChip.textContent = match.count > 0 ? ('경로 매칭 ' + match.count + '건') : '일치 개념 없음';
    }

    var part = tocState.drillPartId ? graph.partMap[tocState.drillPartId] : null;

    // 상단 헤더 갱신
    clearNode(tocRefs.hdLeft);
    clearNode(tocRefs.hdRight);

    if (!part) {
      var dot = el('span', 'mm-dot');
      dot.style.background = '#38BDF8';
      dot.style.color = '#38BDF8';
      tocRefs.hdLeft.appendChild(dot);
      tocRefs.hdLeft.appendChild(el('span', 'mm-hd-title', '정보보호론 3단 지식 지도'));
      tocRefs.hdLeft.appendChild(el('span', 'mm-hd-badge', '8 Part · ' + graph.totalSubs + ' 소단원 · ' + graph.totalLeaves + ' 세부 개념'));
    } else {
      var backBtn = el('button', 'mm-btn is-back', '← 전체 지도');
      backBtn.type = 'button';
      backBtn.addEventListener('click', function () {
        tocState.drillPartId = null;
        renderTocMindmap(true);
      });
      tocRefs.hdLeft.appendChild(backBtn);

      var pDot = el('span', 'mm-dot');
      pDot.style.background = part.color;
      pDot.style.color = part.color;
      tocRefs.hdLeft.appendChild(pDot);
      tocRefs.hdLeft.appendChild(el('span', 'mm-hd-title', part.num + ' · ' + part.name));
      tocRefs.hdLeft.appendChild(el('span', 'mm-hd-badge', part.subs.length + ' 소단원 · ' + part.leafCount + ' 세부 개념'));

      var lStudy = el('a', 'mm-pill-link', 'Research 노트');
      lStudy.setAttribute('href', '#study-' + part.id);
      var lQuiz = el('a', 'mm-pill-link', '개념 퀴즈');
      lQuiz.setAttribute('href', '#quiz-' + part.id);
      tocRefs.hdRight.appendChild(lStudy);
      tocRefs.hdRight.appendChild(lQuiz);
    }

    // 깊이 세그먼트 표시 상태
    if (tocRefs.depthSeg) {
      tocRefs.depthSeg.style.display = part ? 'none' : '';
      tocRefs.depth2Btn.classList.toggle('is-on', tocState.depth === 2);
      tocRefs.depth3Btn.classList.toggle('is-on', tocState.depth === 3);
    }

    // SVG 빌드
    var compact = isCompactWidth(tocRefs.viewport);
    var built;
    if (compact) {
      if (part) built = buildMobileSpine([part], true, true, prog, match);
      else built = buildMobileSpine(graph.parts, false, tocState.depth === 3, prog, match);
    } else {
      if (part) built = buildPartDrill3Desktop(part, prog, match);
      else if (tocState.depth === 3) built = buildOverview3Desktop(prog, match);
      else built = buildOverview2Desktop(prog, match);
    }

    clearNode(tocRefs.panLayer);
    tocRefs.panLayer.appendChild(built.svg);
    pz.svgW = built.w;
    pz.svgH = built.h;
    lastCoords = built.coords;

    // 카메라 포커스: 검색 매칭 시 첫 매칭 경로로 자동 포커스!
    if (match.active && match.firstKey && lastCoords[match.firstKey]) {
      var pt = lastCoords[match.firstKey];
      var zTarget = compact ? 1.0 : (part ? 0.92 : 0.95);
      focusSvgPoint(pt.cx, pt.cy, zTarget);
    } else if (resetCamera !== false) {
      fitViewport(built.fitMode);
    } else {
      applyTransform();
    }
  }

  function mountTocMindmap() {
    var toc = doc.getElementById('toc');
    if (!toc || !toc.parentNode || !graph.parts.length) return;

    tocShell = el('section', 'mm-toc-shell');
    tocShell.id = 'mm-toc-shell';
    tocShell.setAttribute('aria-label', '3단 지식 마인드맵');

    // 1) 최상단 탭 + 진도 요약 바
    var bar = el('div', 'mm-toc-bar');
    var tabs = el('div', 'mm-tabs');
    tabs.setAttribute('role', 'tablist');

    var tabMap = el('button', 'mm-tab', '🧠 마인드맵');
    tabMap.type = 'button';
    tabMap.setAttribute('role', 'tab');
    tabMap.setAttribute('data-mm-tab', 'map');
    tabMap.addEventListener('click', function () {
      tocState.mode = 'map';
      mmStore.tocTab = 'map';
      saveStore();
      renderTocMindmap(true);
    });

    var tabList = el('button', 'mm-tab', '📋 목록');
    tabList.type = 'button';
    tabList.setAttribute('role', 'tab');
    tabList.setAttribute('data-mm-tab', 'list');
    tabList.addEventListener('click', function () {
      tocState.mode = 'list';
      mmStore.tocTab = 'list';
      saveStore();
      applyTocTabUI();
    });

    tabs.appendChild(tabMap);
    tabs.appendChild(tabList);

    var stats = el('div', 'mm-toc-stats');
    var sDone = el('span', 'mm-stat-chip is-ok', '');
    var sHard = el('span', 'mm-stat-chip is-hard', '');
    var sShort = el('span', 'mm-stat-chip is-short', '');
    stats.appendChild(sDone);
    stats.appendChild(sHard);
    stats.appendChild(sShort);
    bar.appendChild(tabs);
    bar.appendChild(stats);
    tocShell.appendChild(bar);

    // 2) 마인드맵 패널
    var panel = el('div', 'mm-panel');
    var hd = el('div', 'mm-panel-hd');
    var hdLeft = el('div', 'mm-hd-left');
    var hdRight = el('div', 'mm-hd-right');
    hd.appendChild(hdLeft);
    hd.appendChild(hdRight);

    // 3) 서브 툴바: 깊이 전환 + 마인드맵 내 실시간 검색 + 줌 컨트롤
    var subbar = el('div', 'mm-subbar');
    var leftGrp = el('div', 'mm-ctrl-group');

    var depthSeg = el('div', 'mm-depth-seg');
    var depth2Btn = el('button', 'mm-depth-btn', '2단 (소단원)');
    depth2Btn.type = 'button';
    depth2Btn.setAttribute('data-mm-depth', '2');
    depth2Btn.addEventListener('click', function () {
      tocState.depth = 2;
      tocState.autoDepthBySearch = false;
      mmStore.depth = 2;
      saveStore();
      renderTocMindmap(true);
    });

    var depth3Btn = el('button', 'mm-depth-btn', '3단 (세부 개념 전체)');
    depth3Btn.type = 'button';
    depth3Btn.setAttribute('data-mm-depth', '3');
    depth3Btn.addEventListener('click', function () {
      tocState.depth = 3;
      tocState.autoDepthBySearch = false;
      mmStore.depth = 3;
      saveStore();
      renderTocMindmap(true);
    });
    depthSeg.appendChild(depth2Btn);
    depthSeg.appendChild(depth3Btn);
    leftGrp.appendChild(depthSeg);

    var searchWrap = el('div', 'mm-search-wrap');
    var searchInput = el('input', 'mm-search');
    searchInput.type = 'search';
    searchInput.placeholder = '개념 검색 (예: GCM, Kerberos, 스테가노그래피)';
    searchInput.setAttribute('aria-label', '마인드맵 개념 실시간 검색');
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
      searchTimer = global.setTimeout(function () {
        renderTocMindmap(true);
      }, 90);
    });

    searchClear.addEventListener('click', function () {
      searchInput.value = '';
      tocState.query = '';
      renderTocMindmap(true);
      searchInput.focus();
    });

    // 줌 컨트롤
    var zoomBar = el('div', 'mm-zoom-bar');
    var zOut = el('button', 'mm-zbtn', '−');
    zOut.type = 'button';
    zOut.title = '축소';
    zOut.addEventListener('click', function () { zoomAroundCenter(0.84); });

    var zPct = el('span', 'mm-zpct', '100%');

    var zIn = el('button', 'mm-zbtn', '+');
    zIn.type = 'button';
    zIn.title = '확대';
    zIn.addEventListener('click', function () { zoomAroundCenter(1.18); });

    var zFit = el('button', 'mm-zbtn', '맞춤');
    zFit.type = 'button';
    zFit.title = '화면 맞춤';
    zFit.addEventListener('click', function () { fitViewport('fitAll'); });

    zoomBar.appendChild(zOut);
    zoomBar.appendChild(zPct);
    zoomBar.appendChild(zIn);
    zoomBar.appendChild(zFit);

    var rightGrp = el('div', 'mm-ctrl-group');
    rightGrp.appendChild(matchChip);
    rightGrp.appendChild(zoomBar);

    subbar.appendChild(leftGrp);
    subbar.appendChild(searchWrap);
    subbar.appendChild(rightGrp);

    // 4) 줌/팬 뷰포트
    var viewport = el('div', 'mm-viewport');
    var panLayer = el('div', 'mm-pan-layer');
    viewport.appendChild(panLayer);
    bindPanZoom(viewport);

    // 5) 하단 범례
    var legend = el('div', 'mm-legend');
    var lgItems = el('div', 'mm-legend-items');
    lgItems.appendChild(el('span', 'mm-lg-ok', '✓ 외움 완료'));
    lgItems.appendChild(el('span', 'mm-lg-hard', '★ 헷갈림'));
    lgItems.appendChild(el('span', 'mm-lg-short', '▶ 숏츠 시청 완료'));
    legend.appendChild(lgItems);
    legend.appendChild(el('span', '', 'Part 클릭 → 3단 펼치기 · 세부 개념 클릭 → 해당 카드로 직행 · 드래그 이동'));

    panel.appendChild(hd);
    panel.appendChild(subbar);
    panel.appendChild(viewport);
    panel.appendChild(legend);
    tocShell.appendChild(panel);

    tocRefs = {
      tabMap: tabMap,
      tabList: tabList,
      statDone: sDone,
      statHard: sHard,
      statShort: sShort,
      panel: panel,
      hdLeft: hdLeft,
      hdRight: hdRight,
      depthSeg: depthSeg,
      depth2Btn: depth2Btn,
      depth3Btn: depth3Btn,
      searchInput: searchInput,
      searchClear: searchClear,
      matchChip: matchChip,
      zoomPct: zPct,
      viewport: viewport,
      panLayer: panLayer
    };

    toc.parentNode.insertBefore(tocShell, toc);
    renderTocMindmap(true);
  }

  /* =========================================================================
   * 4. 전 55개 소단원 내부 '개념 마인드맵' (고도화 + '🎯 선택 가지만 보기')
   * ========================================================================= */
  var secControllers = {};

  function parseSectionTree(sec) {
    var cols = sec.querySelector('.fused .cols');
    if (!cols) return [];
    var branches = [];
    var partColor = PART_COLORS[sec.getAttribute('data-c')] || '#38BDF8';
    var startIdx = BRANCH_PALETTE.indexOf(partColor);
    if (startIdx < 0) startIdx = 0;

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
      var color = BRANCH_PALETTE[(startIdx + gi) % BRANCH_PALETTE.length];
      var techNodes = [];
      [].slice.call(g.querySelectorAll('.ux-tech')).forEach(function (techEl, ti) {
        var hd = techEl.querySelector('.ux-tech-hd');
        if (!hd) return;
        var tParsed = extractCleanTitle(hd);
        techNodes.push({
          id: 'g' + gi + '-t' + ti,
          title: tParsed.title,
          el: techEl,
          parentGroupEl: g,
          color: color
        });
      });

      branches.push({
        id: 'g' + gi,
        num: parsed.num || String(gi + 1),
        title: parsed.title,
        el: g,
        color: color,
        children: techNodes
      });
    });
    return branches;
  }

  function createSectionController(sec) {
    var secId = sec.id;
    var fused = sec.querySelector('.fused');
    var fzBody = fused ? fused.querySelector('.fz.body') : null;
    if (!fused || !fzBody) return null;

    var branches = parseSectionTree(sec);
    if (!branches.length) return null;

    var h3 = sec.querySelector('.sec-bar h3');
    var secTitle = h3 ? h3.textContent.trim() : secId;
    var partColor = PART_COLORS[sec.getAttribute('data-c')] || '#38BDF8';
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
    var countText = totalTech > 0
      ? (branches.length + '개 영역 · ' + totalTech + '개 세부 개념')
      : (branches.length + '개 핵심 개념');
    hdLeft.appendChild(el('span', 'mm-hd-badge', countText));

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
      sec: sec,
      secId: secId,
      secTitle: secTitle,
      partColor: partColor,
      branches: branches,
      totalTech: totalTech,
      wrap: wrap,
      stage: stage,
      selectedId: null,
      focusOnly: false,
      renderedCompact: null
    };

    function allColsGroups() {
      var cols = sec.querySelector('.fused .cols');
      if (!cols) return [];
      return [].slice.call(cols.children).filter(function (c) {
        return c.classList && c.classList.contains('g');
      });
    }

    function clearCardFocus() {
      [].slice.call(sec.querySelectorAll('.mm-card-focus')).forEach(function (n) {
        n.classList.remove('mm-card-focus', 'mm-card-pulse');
      });
    }

    function findNode(id) {
      if (!id) return null;
      for (var i = 0; i < branches.length; i++) {
        if (branches[i].id === id) return { kind: 'branch', branch: branches[i], target: branches[i] };
        for (var j = 0; j < branches[i].children.length; j++) {
          if (branches[i].children[j].id === id) {
            return { kind: 'tech', branch: branches[i], target: branches[i].children[j] };
          }
        }
      }
      return null;
    }

    function applyFilterAndHighlight(doScroll) {
      clearCardFocus();
      var allGs = allColsGroups();
      var found = findNode(ctrl.selectedId);

      allGs.forEach(function (g) {
        g.classList.remove('mm-filter-hide');
        [].slice.call(g.querySelectorAll('.ux-tech')).forEach(function (t) {
          t.classList.remove('mm-filter-hide');
        });
      });

      focusBtn.classList.toggle('is-on', ctrl.focusOnly);
      focusBtn.setAttribute('aria-pressed', ctrl.focusOnly ? 'true' : 'false');

      if (ctrl.focusOnly && found) {
        allGs.forEach(function (g) {
          if (g !== found.branch.el) g.classList.add('mm-filter-hide');
        });
        if (found.kind === 'tech') {
          [].slice.call(found.branch.el.querySelectorAll('.ux-tech')).forEach(function (t) {
            if (t !== found.target.el) t.classList.add('mm-filter-hide');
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
        ensureUnfolded(found.branch.el);
        var targetEl = found.target.el;
        targetEl.style.setProperty('--mm-focus-color', found.target.color || partColor);
        targetEl.classList.add('mm-card-focus');
        void targetEl.offsetWidth;
        targetEl.classList.add('mm-card-pulse');
        if (doScroll) scrollCardIntoView(targetEl);
      }
    }

    function selectNode(nodeId) {
      if (ctrl.selectedId === nodeId) {
        ctrl.selectedId = null;
        applyFilterAndHighlight(false);
        ctrl.render(true);
        return;
      }
      ctrl.selectedId = nodeId;
      applyFilterAndHighlight(true);
      ctrl.render(true);
    }

    focusBtn.addEventListener('click', function () {
      ctrl.focusOnly = !ctrl.focusOnly;
      applyFilterAndHighlight(false);
    });

    focusReset.addEventListener('click', function () {
      ctrl.focusOnly = false;
      ctrl.selectedId = null;
      applyFilterAndHighlight(false);
      ctrl.render(true);
    });

    foldBtn.addEventListener('click', function () {
      var collapsed = wrap.classList.toggle('is-collapsed');
      foldBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      foldBtn.textContent = collapsed ? '펼치기 ▸' : '접기 ▾';
      if (collapsed) mmStore.secFold[secId] = 1;
      else delete mmStore.secFold[secId];
      saveStore();
      if (!collapsed) ctrl.render(true);
    });

    function nodeState(id, parentId) {
      if (!ctrl.selectedId) return 'normal';
      if (ctrl.selectedId === id) return 'selected';
      if (parentId && ctrl.selectedId === parentId) return 'child-of-selected';
      if (ctrl.selectedId.indexOf(id + '-') === 0) return 'parent-of-selected';
      return 'dim';
    }

    function renderFlatDesktop() {
      var W = 840;
      var cardW = 278;
      var padTop = 20;
      var gapY = 16;
      var leftList = [];
      var rightList = [];
      if (branches.length === 1) rightList = [branches[0]];
      else {
        var half = Math.ceil(branches.length / 2);
        leftList = branches.slice(0, half);
        rightList = branches.slice(half);
      }
      function measure(list) {
        return list.map(function (b) {
          var lines = wrapKorean(b.title, 18.5, 2);
          return { b: b, lines: lines, h: lines.length > 1 ? 74 : 58 };
        });
      }
      var lM = measure(leftList);
      var rM = measure(rightList);
      function cH(m) {
        return m.length ? m.reduce(function (s, x) { return s + x.h; }, 0) + (m.length - 1) * gapY : 0;
      }
      var H = Math.max(220, Math.max(cH(lM), cH(rM)) + padTop * 2);
      var hubR = 54;
      var cx = leftList.length ? W / 2 : 128;
      var cy = H / 2;

      var svg = createSvgCanvas(W, H, secTitle + ' 개념 마인드맵', false);
      var bL = svgEl('g');
      var nL = svgEl('g');
      svg.appendChild(bL);
      svg.appendChild(nL);

      function drawCol(items, side) {
        var y = (H - cH(items)) / 2;
        items.forEach(function (it) {
          var b = it.b;
          var x = side === 'left' ? 18 : (leftList.length ? W - 18 - cardW : 254);
          var ax = side === 'left' ? (x + cardW) : x;
          var ay = y + it.h / 2;
          var sx = side === 'left' ? (cx - hubR + 2) : (cx + hubR - 2);
          var st = nodeState(b.id, null);

          bL.appendChild(svgEl('path', {
            'class': 'mm-branch' + (st === 'selected' ? ' is-hi' : (st === 'dim' ? ' is-dim' : '')),
            d: bezierH(sx, cy, ax, ay),
            stroke: b.color,
            'stroke-width': st === 'selected' ? 4 : 3
          }));

          drawCard(nL, {
            x: x,
            y: y,
            w: leftList.length ? cardW : 540,
            h: it.h,
            color: b.color,
            metaLeft: '영역 ' + b.num,
            lines: it.lines,
            fontSize: 13.4,
            selected: st === 'selected',
            dimmed: st === 'dim',
            ariaLabel: b.title + ' 이동',
            onClick: function () { selectNode(b.id); }
          });
          y += it.h + gapY;
        });
      }

      drawCol(lM, 'left');
      drawCol(rM, 'right');
      drawHubCircle(nL, cx, cy, hubR, partColor, wrapKorean(hubShortTitle(secTitle), 7.2, 2), secId, 13.5);
      return svg;
    }

    function renderTreeDesktop() {
      var W = 840;
      var hubR = 54;
      var hubCx = 74;
      var col1X = 166;
      var col1W = 246;
      var col2X = 468;
      var col2W = 354;
      var leafGap = 10;
      var groupGap = 18;
      var padTop = 18;

      var layout = [];
      var curY = padTop;
      branches.forEach(function (b) {
        var bLines = wrapKorean(b.title, 16.5, 2);
        var bH = bLines.length > 1 ? 72 : 56;
        var childLayouts = b.children.map(function (ch) {
          var cLines = wrapKorean(ch.title, 24.5, 2);
          return { ch: ch, lines: cLines, h: cLines.length > 1 ? 54 : 42 };
        });
        var cTot = childLayouts.length
          ? childLayouts.reduce(function (s, c) { return s + c.h; }, 0) + (childLayouts.length - 1) * leafGap
          : 0;
        var blkH = Math.max(bH, cTot);
        var bY = curY + (blkH - bH) / 2;
        var cY = curY + (blkH - cTot) / 2;
        childLayouts.forEach(function (cl) { cl.y = cY; cY += cl.h + leafGap; });
        layout.push({ b: b, lines: bLines, y: bY, h: bH, children: childLayouts });
        curY += blkH + groupGap;
      });

      var H = Math.max(240, curY - groupGap + padTop);
      var hubCy = H / 2;
      var svg = createSvgCanvas(W, H, secTitle + ' 2단 개념 마인드맵', false);
      var bL = svgEl('g');
      var nL = svgEl('g');
      svg.appendChild(bL);
      svg.appendChild(nL);

      layout.forEach(function (grp) {
        var b = grp.b;
        var bMidY = grp.y + grp.h / 2;
        var stB = nodeState(b.id, null);
        var bHi = (stB === 'selected' || stB === 'parent-of-selected');

        bL.appendChild(svgEl('path', {
          'class': 'mm-branch' + (bHi ? ' is-hi' : (stB === 'dim' ? ' is-dim' : '')),
          d: bezierH(hubCx + hubR - 2, hubCy, col1X, bMidY),
          stroke: b.color,
          'stroke-width': bHi ? 4 : 3
        }));

        drawCard(nL, {
          x: col1X,
          y: grp.y,
          w: col1W,
          h: grp.h,
          color: b.color,
          metaLeft: '영역 ' + b.num,
          badges: grp.children.length ? [{ text: grp.children.length + '개', color: b.color, bg: 'rgba(255,255,255,0.05)' }] : [],
          lines: grp.lines,
          fontSize: 13.2,
          selected: stB === 'selected',
          dimmed: stB === 'dim',
          ariaLabel: b.title + ' 이동',
          onClick: function () { selectNode(b.id); }
        });

        grp.children.forEach(function (cl) {
          var ch = cl.ch;
          var cMidY = cl.y + cl.h / 2;
          var stC = nodeState(ch.id, b.id);
          var cHi = (stC === 'selected' || stC === 'child-of-selected');

          bL.appendChild(svgEl('path', {
            'class': 'mm-branch' + (cHi ? ' is-hi' : (stC === 'dim' ? ' is-dim' : '')),
            d: bezierH(col1X + col1W, bMidY, col2X, cMidY),
            stroke: b.color,
            'stroke-width': cHi ? 3.2 : 2.1
          }));

          drawCard(nL, {
            x: col2X,
            y: cl.y,
            w: col2W,
            h: cl.h,
            color: b.color,
            lines: cl.lines,
            fontSize: 12.6,
            isLeaf: true,
            selected: stC === 'selected',
            dimmed: stC === 'dim',
            ariaLabel: ch.title + ' 이동',
            onClick: function () { selectNode(ch.id); }
          });
        });
      });

      drawHubCircle(nL, hubCx, hubCy, hubR, partColor, wrapKorean(hubShortTitle(secTitle), 6.8, 2), secId, 13);
      return svg;
    }

    function renderCompactMobile() {
      var W = 340;
      var hubR = 35;
      var hubCx = W / 2;
      var hubCy = 44;
      var trunkX = 18;
      var bX = 36;
      var bW = W - bX - 8;
      var cTrunkX = 50;
      var cX = 66;
      var cW = W - cX - 8;
      var curY = hubCy + hubR + 20;

      var items = [];
      branches.forEach(function (b) {
        var bLines = wrapKorean(b.title, 19, 2);
        var bH = bLines.length > 1 ? 66 : 52;
        var bEntry = { b: b, lines: bLines, y: curY, h: bH, children: [] };
        curY += bH + 8;
        b.children.forEach(function (ch) {
          var cLines = wrapKorean(ch.title, 18, 2);
          var cH = cLines.length > 1 ? 52 : 40;
          bEntry.children.push({ ch: ch, lines: cLines, y: curY, h: cH });
          curY += cH + 7;
        });
        curY += 4;
        items.push(bEntry);
      });

      var H = curY + 8;
      var svg = createSvgCanvas(W, H, secTitle + ' 모바일 개념 마인드맵', false);
      var bL = svgEl('g');
      var nL = svgEl('g');
      svg.appendChild(bL);
      svg.appendChild(nL);

      bL.appendChild(svgEl('path', {
        'class': 'mm-branch',
        d: 'M ' + hubCx + ' ' + (hubCy + hubR) +
          ' L ' + hubCx + ' ' + (hubCy + hubR + 8) +
          ' Q ' + hubCx + ' ' + (hubCy + hubR + 14) + ', ' + (hubCx - 8) + ' ' + (hubCy + hubR + 14) +
          ' L ' + (trunkX + 8) + ' ' + (hubCy + hubR + 14) +
          ' Q ' + trunkX + ' ' + (hubCy + hubR + 14) + ', ' + trunkX + ' ' + (hubCy + hubR + 20),
        stroke: partColor,
        'stroke-width': 2.5
      }));

      var prevY = hubCy + hubR + 16;
      items.forEach(function (it) {
        var b = it.b;
        var bMidY = it.y + it.h / 2;
        var stB = nodeState(b.id, null);
        var bHi = (stB === 'selected' || stB === 'parent-of-selected');

        bL.appendChild(svgEl('path', {
          'class': 'mm-branch' + (bHi ? ' is-hi' : (stB === 'dim' ? ' is-dim' : '')),
          d: elbowV(trunkX, prevY, bX, bMidY),
          stroke: b.color,
          'stroke-width': bHi ? 3.2 : 2.4
        }));
        prevY = bMidY - 5;

        drawCard(nL, {
          x: bX,
          y: it.y,
          w: bW,
          h: it.h,
          color: b.color,
          metaLeft: '영역 ' + b.num,
          badges: it.children.length ? [{ text: it.children.length + '개', color: b.color, bg: 'rgba(255,255,255,0.05)' }] : [],
          lines: it.lines,
          fontSize: 13,
          selected: stB === 'selected',
          dimmed: stB === 'dim',
          ariaLabel: b.title + ' 이동',
          onClick: function () { selectNode(b.id); }
        });

        var cPrevY = it.y + it.h;
        it.children.forEach(function (cl) {
          var ch = cl.ch;
          var cMidY = cl.y + cl.h / 2;
          var stC = nodeState(ch.id, b.id);
          var cHi = (stC === 'selected' || stC === 'child-of-selected');

          bL.appendChild(svgEl('path', {
            'class': 'mm-branch' + (cHi ? ' is-hi' : (stC === 'dim' ? ' is-dim' : '')),
            d: elbowV(cTrunkX, cPrevY, cX, cMidY),
            stroke: b.color,
            'stroke-width': cHi ? 2.6 : 1.9
          }));
          cPrevY = cMidY - 4;

          drawCard(nL, {
            x: cX,
            y: cl.y,
            w: cW,
            h: cl.h,
            color: b.color,
            lines: cl.lines,
            fontSize: 12.4,
            isLeaf: true,
            selected: stC === 'selected',
            dimmed: stC === 'dim',
            ariaLabel: ch.title + ' 이동',
            onClick: function () { selectNode(ch.id); }
          });
        });
      });

      drawHubCircle(nL, hubCx, hubCy, hubR, partColor, wrapKorean(hubShortTitle(secTitle), 6.2, 2), secId, 12);
      return svg;
    }

    ctrl.render = function (force) {
      if (wrap.classList.contains('is-collapsed')) return;
      var compact = isCompactWidth(stage);
      if (!force && ctrl.renderedCompact === compact && stage.firstChild) return;
      ctrl.renderedCompact = compact;
      clearNode(stage);
      var svg = compact
        ? renderCompactMobile()
        : (totalTech > 0 ? renderTreeDesktop() : renderFlatDesktop());
      stage.appendChild(svg);
    };

    ctrl.selectNode = selectNode;
    ctrl.clearFocus = function () {
      ctrl.focusOnly = false;
      ctrl.selectedId = null;
      applyFilterAndHighlight(false);
      ctrl.render(true);
    };

    return ctrl;
  }

  function renderActiveSectionMindmaps(force) {
    [].slice.call(doc.querySelectorAll('section.sec.on')).forEach(function (sec) {
      var ctrl = secControllers[sec.id];
      if (!ctrl) {
        ctrl = createSectionController(sec);
        if (ctrl) secControllers[sec.id] = ctrl;
      }
      if (ctrl) ctrl.render(!!force);
    });
  }

  /* =========================================================================
   * 5. 이벤트 연동 & 초기화
   * ========================================================================= */
  var resizeTimer = null;

  function wireEvents() {
    global.addEventListener('hashchange', function () {
      global.setTimeout(function () {
        if (doc.body.classList.contains('v-toc')) renderTocMindmap(false);
        renderActiveSectionMindmaps(false);
        if (pendingLeafJump) {
          var lf = pendingLeafJump;
          pendingLeafJump = null;
          var curH = decodeURIComponent((global.location.hash || '').replace(/^#/, ''));
          if (curH === lf.secId) {
            global.setTimeout(function () { highlightAndScrollLeaf(lf); }, 90);
          }
        }
      }, 45);
    });

    global.addEventListener('resize', function () {
      if (resizeTimer) global.clearTimeout(resizeTimer);
      resizeTimer = global.setTimeout(function () {
        if (doc.body.classList.contains('v-toc')) renderTocMindmap(true);
        renderActiveSectionMindmaps(false);
      }, 130);
    });

    doc.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      if (t.closest('.b-done') || t.closest('.b-hard') || t.closest('.sp-done-btn')) {
        global.setTimeout(function () {
          if (doc.body.classList.contains('v-toc')) renderTocMindmap(false);
        }, 40);
      }
      if (t.closest('#f-all')) { tocState.filter = 'all'; renderTocMindmap(false); }
      else if (t.closest('#f-hard')) { tocState.filter = 'hard'; renderTocMindmap(false); }
      else if (t.closest('#f-todo')) { tocState.filter = 'todo'; renderTocMindmap(false); }
    });

    var qInput = doc.getElementById('q');
    if (qInput) {
      qInput.addEventListener('input', function () {
        if (qInput.value.trim() && tocState.mode === 'map') {
          tocState.mode = 'list';
          applyTocTabUI();
        }
      });
    }

    global.addEventListener('storage', function (e) {
      if (e.key === 'srv5' || e.key === 'si_shorts') {
        if (doc.body.classList.contains('v-toc')) renderTocMindmap(false);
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
    init: init,
    stats: function () {
      return {
        parts: graph.parts.length,
        subsections: graph.totalSubs,
        leaves: graph.totalLeaves,
        mountedSections: Object.keys(secControllers).length
      };
    },
    setTocMode: function (mode) {
      tocState.mode = mode === 'list' ? 'list' : 'map';
      mmStore.tocTab = tocState.mode;
      saveStore();
      renderTocMindmap(true);
    },
    setDepth: function (d) {
      tocState.depth = d === 3 ? 3 : 2;
      tocState.autoDepthBySearch = false;
      mmStore.depth = tocState.depth;
      saveStore();
      renderTocMindmap(true);
    },
    openPart: function (partId) {
      tocState.mode = 'map';
      tocState.drillPartId = partId || null;
      renderTocMindmap(true);
    },
    search: function (q) {
      tocState.query = String(q || '');
      if (tocRefs.searchInput) tocRefs.searchInput.value = tocState.query;
      renderTocMindmap(true);
    },
    fit: function () { fitViewport('fitAll'); },
    zoom: function (factor) { zoomAroundCenter(factor); },
    getController: function (secId) { return secControllers[secId] || null; }
  };

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
