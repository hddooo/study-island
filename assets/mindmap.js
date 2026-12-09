/*!
 * mindmap.js — Study Island 순수 SVG 인터랙티브 마인드맵 모듈 (v1.0.0)
 *
 * 설계 원칙
 *  - 외부 라이브러리 0개 · 순수 Vanilla JS + SVG (createElementNS)
 *  - CSP 'self' 100% 준수: inline 핸들러 · eval · new Function · innerHTML 일절 미사용
 *  - 기존 저장소 읽기 전용('srv5', 'si_shorts') · 자체 상태는 'si_mm' 키에만 격리 저장
 *  - 데스크톱(>640px) 방사형/좌우 계층 트리 ↔ 모바일(≤640px) 세로 스파인 트리 듀얼 SVG 지오메트리
 *    → 1280px·375px 모두 한글 라벨 겹침 0건 · 가로 오버플로우 0px 보장
 */
(function (global) {
  'use strict';

  var VERSION = '1.0.0';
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

  /* =========================================================================
   * 저장소 유틸 (앱 'srv5' · 숏츠 'si_shorts' 읽기 전용 / 자체 'si_mm')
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
  if (!mmStore.secFold || typeof mmStore.secFold !== 'object') mmStore.secFold = {};

  function saveStore() {
    try {
      global.localStorage.setItem(STORE_KEY, JSON.stringify(mmStore));
    } catch (e) {
      /* 프라이빗 모드 등 저장 불가 환경 무시 */
    }
  }

  function getShortsBySec() {
    var map = {};
    var k;
    for (k in FALLBACK_SHORTS) {
      if (Object.prototype.hasOwnProperty.call(FALLBACK_SHORTS, k)) {
        map[k] = FALLBACK_SHORTS[k];
      }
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
        var sid = secToShort[sec];
        if (watchedRaw[sid]) watchedSec[sec] = true;
      }
    }
    var wKey;
    for (wKey in watchedRaw) {
      if (Object.prototype.hasOwnProperty.call(watchedRaw, wKey)) {
        var entry = watchedRaw[wKey];
        if (entry && entry.sec) watchedSec[entry.sec] = true;
      }
    }
    return {
      done: done,
      hard: hard,
      watchedSec: watchedSec,
      secToShort: secToShort
    };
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
   * 한글 텍스트 정제 & 시각 폭 기반 충돌 없는 줄바꿈
   * ========================================================================= */
  function charUnits(ch) {
    var code = ch.charCodeAt(0);
    if (ch === ' ') return 0.30;
    if (code >= 0xAC00 && code <= 0xD7A3) return 1.00; // 완성형 한글
    if (code >= 0x3130 && code <= 0x318F) return 0.95; // 한글 자모
    if (code >= 0x2460 && code <= 0x2473) return 0.95; // 원문자 ①~⑳
    if (code >= 0x3000 && code <= 0x9FFF) return 1.00; // CJK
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
      if (u + cu + 0.8 > maxU) return out.replace(/[\s·,(\-–—]+$/, '') + '…';
      out += ch;
      u += cu;
    }
    return out;
  }

  function wrapKorean(text, maxUnits, maxLines) {
    var clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return [''];
    if (textUnits(clean) <= maxUnits) return [clean];

    // 공백 및 구분자(·, /, () 앞뒤)로 자연 토큰화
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
          // 단일 토큰이 너무 길면 강제 분할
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

  /* 요소에서 영문 부제(.ux-en)·접기/가리기 버튼·툴팁(.ex) 제외한 순수 한글 제목 추출 */
  function extractCleanTitle(node) {
    if (!node) return { num: '', title: '' };
    var parts = [];
    function walk(n) {
      if (!n) return;
      if (n.nodeType === 3) {
        parts.push(n.nodeValue || '');
        return;
      }
      if (n.nodeType !== 1) return;
      var cl = n.classList;
      if (cl && (
        cl.contains('ux-en') ||
        cl.contains('ux-fold-btn') ||
        cl.contains('ux-cloze-btn') ||
        cl.contains('ux-memo-tag') ||
        cl.contains('st-badge') ||
        cl.contains('st-done') ||
        cl.contains('st-hard') ||
        cl.contains('ex') ||
        cl.contains('tr')
      )) {
        return;
      }
      if (n.tagName === 'BUTTON') return;
      for (var i = 0; i < n.childNodes.length; i++) walk(n.childNodes[i]);
    }
    walk(node);
    var raw = parts.join(' ').replace(/\s+/g, ' ').trim();
    var num = '';
    var m = raw.match(/^([①②③④⑤⑥⑦⑧⑨⑩])\s*/);
    if (m) {
      num = m[1];
      raw = raw.slice(m[0].length).trim();
    }
    // 괄호 밖의 긴 부연 설명( — 뒤)만 분리해 괄호 잘림 방지
    var depth = 0;
    var splitAt = -1;
    for (var si = 0; si < raw.length - 2; si++) {
      var ch = raw.charAt(si);
      if (ch === '(') depth++;
      else if (ch === ')' && depth > 0) depth--;
      else if (depth === 0 && raw.slice(si, si + 3) === ' — ' && si > 4) {
        splitAt = si;
        break;
      }
    }
    if (splitAt > 4) {
      raw = raw.slice(0, splitAt).trim();
    }
    return { num: num, title: raw };
  }

  function hubShortTitle(text) {
    var s = String(text || '').trim();
    if (textUnits(s) > 9) {
      var noParen = s.replace(/\s*\([^)]*\)\s*$/, '').trim();
      if (noParen.length >= 2) s = noParen;
    }
    return s;
  }

  /* =========================================================================
   * SVG 공통 프리미티브 (도트 그리드 · 허브 원형 · 하단 컬러 포인트 노드 카드)
   * ========================================================================= */
  var patSeq = 0;

  function createSvgCanvas(vbW, vbH, ariaLabel) {
    var svg = svgEl('svg', {
      'class': 'mm-svg',
      viewBox: '0 0 ' + vbW + ' ' + vbH,
      role: 'group',
      'aria-label': ariaLabel
    });
    var pid = 'mm-grid-' + (++patSeq);
    var defs = svgEl('defs');
    var pat = svgEl('pattern', {
      id: pid,
      width: 24,
      height: 24,
      patternUnits: 'userSpaceOnUse'
    });
    pat.appendChild(svgEl('circle', {
      cx: 12,
      cy: 12,
      r: 0.9,
      fill: '#232938'
    }));
    defs.appendChild(pat);
    svg.appendChild(defs);
    svg.appendChild(svgEl('rect', {
      x: 0,
      y: 0,
      width: vbW,
      height: vbH,
      fill: 'url(#' + pid + ')'
    }));
    return svg;
  }

  function drawHubCircle(parent, cx, cy, r, color, titleLines, subText, fontSize) {
    var g = svgEl('g', { 'class': 'mm-hub' });
    g.appendChild(svgEl('circle', {
      'class': 'mm-hub-glow',
      cx: cx,
      cy: cy,
      r: r + 5,
      stroke: color
    }));
    g.appendChild(svgEl('circle', {
      'class': 'mm-hub-ring',
      cx: cx,
      cy: cy,
      r: r,
      stroke: color
    }));
    // 내부 은은한 링
    g.appendChild(svgEl('circle', {
      cx: cx,
      cy: cy,
      r: r - 5,
      fill: 'none',
      stroke: color,
      'stroke-width': 0.8,
      opacity: 0.25
    }));

    var fs = fontSize || 15;
    var lh = fs + 5;
    var totalTextH = titleLines.length * lh + (subText ? 18 : 0);
    var startY = cy - totalTextH / 2 + fs * 0.82;

    var t = svgEl('text', {
      'class': 'mm-hub-title',
      x: cx,
      y: startY,
      'text-anchor': 'middle',
      'font-size': fs
    });
    titleLines.forEach(function (line, i) {
      t.appendChild(svgEl('tspan', {
        x: cx,
        dy: i === 0 ? 0 : lh
      }, line));
    });
    g.appendChild(t);

    if (subText) {
      var subY = startY + (titleLines.length - 1) * lh + 18;
      g.appendChild(svgEl('text', {
        'class': 'mm-hub-sub',
        x: cx,
        y: subY,
        'text-anchor': 'middle',
        'font-size': 11,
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
    var r = Math.min(12, Math.abs(ty - sy), Math.abs(cx - tx) * 0.45);
    var dir = ty >= sy ? 1 : -1;
    if (r < 2) {
      return 'M ' + tx.toFixed(1) + ' ' + sy.toFixed(1) + ' L ' + cx.toFixed(1) + ' ' + ty.toFixed(1);
    }
    return 'M ' + tx.toFixed(1) + ' ' + sy.toFixed(1) +
      ' L ' + tx.toFixed(1) + ' ' + (ty - dir * r).toFixed(1) +
      ' Q ' + tx.toFixed(1) + ' ' + ty.toFixed(1) + ', ' + (tx + r).toFixed(1) + ' ' + ty.toFixed(1) +
      ' L ' + cx.toFixed(1) + ' ' + ty.toFixed(1);
  }

  function bindInteractive(g, onActivate) {
    g.setAttribute('tabindex', '0');
    g.setAttribute('role', 'button');
    g.addEventListener('click', function (e) {
      e.stopPropagation();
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

  /* 둥근 노드 카드 (하단 컬러 포인트 라인 + 상단 메타/배지 + 1~2줄 한글 라벨) */
  function drawNodeCard(parent, opts) {
    var x = opts.x;
    var y = opts.y;
    var w = opts.w;
    var h = opts.h;
    var color = opts.color;
    var lines = opts.lines || [''];
    var fontSize = opts.fontSize || 13;
    var lh = fontSize + 5;
    var metaLeft = opts.metaLeft || '';
    var badges = opts.badges || []; // [{ text, color, bg }]
    var progressRatio = opts.progressRatio; // 0..1 or undefined

    var g = svgEl('g', {
      'class': 'mm-node' + (opts.selected ? ' is-selected' : '') + (opts.dimmed ? ' is-dim' : ''),
      'aria-label': opts.ariaLabel || lines.join(' ')
    });
    g.style.setProperty('--mm-node-accent', color);

    // 카드 본체
    g.appendChild(svgEl('rect', {
      'class': 'mm-node-box',
      x: x,
      y: y,
      width: w,
      height: h,
      rx: 11,
      ry: 11
    }));

    // 하단 컬러 포인트 라인 (핵심 스타일 시그니처)
    g.appendChild(svgEl('rect', {
      x: x + 10,
      y: y + h - 4,
      width: Math.max(16, w - 20),
      height: 3.5,
      rx: 1.75,
      fill: color,
      opacity: opts.dimmed ? 0.45 : 0.92
    }));

    // 선택 시 상단 내부 하이라이트 바
    if (opts.selected) {
      g.appendChild(svgEl('rect', {
        x: x + 1,
        y: y + 1,
        width: w - 2,
        height: h - 2,
        rx: 10,
        ry: 10,
        fill: color,
        opacity: 0.08
      }));
    }

    var hasHeader = !!(metaLeft || badges.length);
    var padX = 13;

    if (hasHeader) {
      var hy = y + 18;
      if (metaLeft) {
        g.appendChild(svgEl('circle', {
          cx: x + padX + 3.5,
          cy: hy - 3.5,
          r: 3.5,
          fill: color
        }));
        g.appendChild(svgEl('text', {
          x: x + padX + 12,
          y: hy,
          'font-size': 11,
          'font-weight': 800,
          fill: color
        }, metaLeft));
      }
      // 우측 정렬 배지들
      var bx = x + w - padX;
      for (var bi = badges.length - 1; bi >= 0; bi--) {
        var b = badges[bi];
        var bw = Math.max(22, Math.round(textUnits(b.text) * 10.5 + 12));
        bx -= bw;
        g.appendChild(svgEl('rect', {
          x: bx,
          y: y + 7,
          width: bw,
          height: 16,
          rx: 8,
          fill: b.bg || 'rgba(255,255,255,0.07)',
          stroke: b.color || '#64748b',
          'stroke-width': 0.7,
          'stroke-opacity': 0.55
        }));
        g.appendChild(svgEl('text', {
          x: bx + bw / 2,
          y: y + 18.2,
          'text-anchor': 'middle',
          'font-size': 10.2,
          'font-weight': 700,
          fill: b.color || '#cbd5e1'
        }, b.text));
        bx -= 5;
      }
    }

    // 한글 라벨 본문 수직 정렬
    var bodyTop = hasHeader ? y + 26 : y + 7;
    var bodyBottom = (progressRatio !== undefined) ? (y + h - 13) : (y + h - 7);
    var bodyMid = (bodyTop + bodyBottom) / 2;
    var blockH = lines.length * lh;
    var firstY = bodyMid - blockH / 2 + fontSize * 0.82;

    var txt = svgEl('text', {
      'class': 'mm-node-title',
      x: x + padX,
      y: firstY,
      'font-size': fontSize
    });
    lines.forEach(function (ln, li) {
      txt.appendChild(svgEl('tspan', {
        x: x + padX,
        dy: li === 0 ? 0 : lh
      }, ln));
    });
    g.appendChild(txt);

    // 미니 진도율 바 (Part 카드 전용)
    if (progressRatio !== undefined) {
      var barW = w - padX * 2;
      var barY = y + h - 11.5;
      g.appendChild(svgEl('rect', {
        x: x + padX,
        y: barY,
        width: barW,
        height: 3,
        rx: 1.5,
        fill: '#232a3a'
      }));
      if (progressRatio > 0) {
        g.appendChild(svgEl('rect', {
          x: x + padX,
          y: barY,
          width: Math.max(4, Math.round(barW * Math.min(1, progressRatio))),
          height: 3,
          rx: 1.5,
          fill: color
        }));
      }
    }

    if (opts.onClick) bindInteractive(g, opts.onClick);
    parent.appendChild(g);
    return g;
  }

  /* =========================================================================
   * 1. 홈 목차(#toc) 인터랙티브 마인드맵 (8 Parts + 소단원 드릴다운)
   * ========================================================================= */
  var tocData = [];
  var tocShell = null;
  var tocState = {
    mode: mmStore.tocTab, // 'map' | 'list'
    drillPartId: null,    // null = 전체 지도, 'p2' 등 = 드릴다운
    filter: 'all'         // 'all' | 'hard' | 'todo'
  };
  var tocRefs = {};

  function parseTocData() {
    var toc = doc.getElementById('toc');
    if (!toc) return [];
    var parts = [];
    [].slice.call(toc.querySelectorAll('.ch[data-c]')).forEach(function (ch) {
      var pid = ch.getAttribute('data-c');
      var cn = ch.querySelector('.cn');
      var cname = ch.querySelector('.cname');
      var subs = [];
      [].slice.call(ch.querySelectorAll('.ch-sub li a[href^="#"]')).forEach(function (a) {
        var href = a.getAttribute('href') || '';
        var sid = href.replace(/^#/, '');
        var cleaned = extractCleanTitle(a);
        subs.push({
          id: sid,
          title: cleaned.title || sid
        });
      });
      parts.push({
        id: pid,
        num: cn ? cn.textContent.trim() : pid.toUpperCase(),
        name: cname ? cname.textContent.trim() : pid,
        color: PART_COLORS[pid] || '#38BDF8',
        subs: subs
      });
    });
    return parts;
  }

  function applyTocTabUI() {
    var isMap = tocState.mode === 'map';
    doc.body.classList.toggle('mm-toc-map', isMap);
    if (tocRefs.tabMap) tocRefs.tabMap.setAttribute('aria-selected', isMap ? 'true' : 'false');
    if (tocRefs.tabList) tocRefs.tabList.setAttribute('aria-selected', isMap ? 'false' : 'true');
    if (tocRefs.panel) tocRefs.panel.style.display = isMap ? '' : 'none';
  }

  function updateTocStatsChips(prog) {
    var totalSecs = 0;
    var doneCnt = 0;
    var hardCnt = 0;
    var shortTotal = 0;
    var shortWatched = 0;
    tocData.forEach(function (p) {
      p.subs.forEach(function (s) {
        totalSecs++;
        if (prog.done[s.id]) doneCnt++;
        if (prog.hard[s.id]) hardCnt++;
        if (prog.secToShort[s.id]) {
          shortTotal++;
          if (prog.watchedSec[s.id]) shortWatched++;
        }
      });
    });
    if (tocRefs.statDone) tocRefs.statDone.textContent = '✓ 외움 ' + doneCnt + '/' + totalSecs;
    if (tocRefs.statHard) tocRefs.statHard.textContent = '★ 헷갈림 ' + hardCnt;
    if (tocRefs.statShort) tocRefs.statShort.textContent = '▶ 숏츠 ' + shortWatched + '/' + shortTotal;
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

  function partMatchesFilter(part, prog) {
    if (tocState.filter === 'all') return true;
    if (tocState.filter === 'hard') {
      return part.subs.some(function (s) { return !!prog.hard[s.id]; });
    }
    if (tocState.filter === 'todo') {
      return part.subs.some(function (s) { return !prog.done[s.id]; });
    }
    return true;
  }

  function subMatchesFilter(sub, prog) {
    if (tocState.filter === 'all') return true;
    if (tocState.filter === 'hard') return !!prog.hard[sub.id];
    if (tocState.filter === 'todo') return !prog.done[sub.id];
    return true;
  }

  function buildPartBadges(st) {
    var badges = [];
    badges.push({
      text: '✓ ' + st.done + '/' + st.total,
      color: st.done > 0 ? '#86dfa1' : '#8490a4',
      bg: st.done > 0 ? 'rgba(52,211,153,0.14)' : 'rgba(255,255,255,0.04)'
    });
    if (st.hard > 0) {
      badges.push({
        text: '★ ' + st.hard,
        color: '#f6df9e',
        bg: 'rgba(240,202,114,0.15)'
      });
    }
    if (st.sTot > 0) {
      badges.push({
        text: '▶ ' + st.sDone + '/' + st.sTot,
        color: st.sDone > 0 ? '#7dd3fc' : '#6f7e96',
        bg: st.sDone > 0 ? 'rgba(56,189,248,0.14)' : 'rgba(255,255,255,0.03)'
      });
    }
    return badges;
  }

  function buildSubBadges(sub, prog) {
    var badges = [];
    if (prog.done[sub.id]) {
      badges.push({ text: '✓ 외움', color: '#86dfa1', bg: 'rgba(52,211,153,0.16)' });
    } else if (prog.hard[sub.id]) {
      badges.push({ text: '★ 헷갈림', color: '#f6df9e', bg: 'rgba(240,202,114,0.16)' });
    }
    if (prog.secToShort[sub.id]) {
      if (prog.watchedSec[sub.id]) {
        badges.push({ text: '▶ 완료', color: '#7dd3fc', bg: 'rgba(56,189,248,0.16)' });
      } else {
        badges.push({ text: '▷ 숏츠', color: '#8490a4', bg: 'rgba(255,255,255,0.04)' });
      }
    }
    return badges;
  }

  function renderTocOverview(stage, prog, compact) {
    clearNode(stage);
    var totalSecs = tocData.reduce(function (a, p) { return a + p.subs.length; }, 0);

    if (!compact) {
      /* 데스크톱: 840px 중앙 원형 허브 + 좌 4 / 우 4 방사형 트리 */
      var W = 840;
      var cardW = 286;
      var cardH = 84;
      var gapY = 20;
      var padTop = 26;
      var leftParts = tocData.slice(0, 4);
      var rightParts = tocData.slice(4);
      var rows = Math.max(leftParts.length, rightParts.length);
      var H = padTop * 2 + rows * cardH + (rows - 1) * gapY;
      var cx = W / 2;
      var cy = H / 2;
      var hubR = 64;

      var svg = createSvgCanvas(W, H, '정보보호론 전체 8개 파트 마인드맵');
      var branchLayer = svgEl('g');
      var nodeLayer = svgEl('g');
      svg.appendChild(branchLayer);
      svg.appendChild(nodeLayer);

      function renderCol(list, side) {
        var colH = list.length * cardH + (list.length - 1) * gapY;
        var y0 = (H - colH) / 2;
        list.forEach(function (part, idx) {
          var st = partStats(part, prog);
          var x = side === 'left' ? 18 : (W - 18 - cardW);
          var y = y0 + idx * (cardH + gapY);
          var anchorX = side === 'left' ? (x + cardW) : x;
          var anchorY = y + cardH / 2;
          var startX = side === 'left' ? (cx - hubR + 2) : (cx + hubR - 2);
          var dimmed = !partMatchesFilter(part, prog);

          var path = svgEl('path', {
            'class': 'mm-branch' + (dimmed ? ' is-dim' : ''),
            d: bezierH(startX, cy, anchorX, anchorY),
            stroke: part.color,
            'stroke-width': 3.2
          });
          branchLayer.appendChild(path);

          var nodeG = drawNodeCard(nodeLayer, {
            x: x,
            y: y,
            w: cardW,
            h: cardH,
            color: part.color,
            metaLeft: part.num,
            badges: buildPartBadges(st),
            lines: wrapKorean(part.name, 19.5, 2),
            fontSize: 13.5,
            progressRatio: st.total ? (st.done / st.total) : 0,
            dimmed: dimmed,
            ariaLabel: part.num + ' ' + part.name + ' (소단원 ' + st.total + '개, 클릭하여 펼치기)',
            onClick: function () {
              tocState.drillPartId = part.id;
              renderTocMindmap();
            }
          });
          nodeG.addEventListener('mouseenter', function () { path.classList.add('is-hi'); path.setAttribute('stroke-width', '4.4'); });
          nodeG.addEventListener('mouseleave', function () { path.classList.remove('is-hi'); path.setAttribute('stroke-width', '3.2'); });
        });
      }

      renderCol(leftParts, 'left');
      renderCol(rightParts, 'right');
      drawHubCircle(nodeLayer, cx, cy, hubR, '#38BDF8', ['정보보호론'], '8 Parts · ' + totalSecs + '단원', 16);
      stage.appendChild(svg);
    } else {
      /* 모바일(≤640px): 340px 1:1 네이티브 세로 스파인 트리 */
      var mW = 340;
      var hubR2 = 38;
      var hubCx = mW / 2;
      var hubCy = 48;
      var trunkX = 20;
      var mCardX = 42;
      var mCardW = mW - mCardX - 10;
      var mCardH = 78;
      var mGap = 12;
      var curY = hubCy + hubR2 + 24;
      var mH = curY + tocData.length * (mCardH + mGap) + 6;

      var mSvg = createSvgCanvas(mW, mH, '정보보호론 전체 8개 파트 마인드맵');
      var mBranches = svgEl('g');
      var mNodes = svgEl('g');
      mSvg.appendChild(mBranches);
      mSvg.appendChild(mNodes);

      // 허브 → 좌측 트렁크 연결
      mBranches.appendChild(svgEl('path', {
        'class': 'mm-branch',
        d: 'M ' + hubCx + ' ' + (hubCy + hubR2) +
          ' L ' + hubCx + ' ' + (hubCy + hubR2 + 10) +
          ' Q ' + hubCx + ' ' + (hubCy + hubR2 + 16) + ', ' + (hubCx - 8) + ' ' + (hubCy + hubR2 + 16) +
          ' L ' + (trunkX + 8) + ' ' + (hubCy + hubR2 + 16) +
          ' Q ' + trunkX + ' ' + (hubCy + hubR2 + 16) + ', ' + trunkX + ' ' + (hubCy + hubR2 + 24),
        stroke: '#38BDF8',
        'stroke-width': 2.8
      }));

      var prevTrunkY = hubCy + hubR2 + 20;
      tocData.forEach(function (part) {
        var st = partStats(part, prog);
        var midY = curY + mCardH / 2;
        var dimmed = !partMatchesFilter(part, prog);
        mBranches.appendChild(svgEl('path', {
          'class': 'mm-branch' + (dimmed ? ' is-dim' : ''),
          d: elbowV(trunkX, prevTrunkY, mCardX, midY),
          stroke: part.color,
          'stroke-width': 2.8
        }));
        prevTrunkY = midY - 6;

        drawNodeCard(mNodes, {
          x: mCardX,
          y: curY,
          w: mCardW,
          h: mCardH,
          color: part.color,
          metaLeft: part.num,
          badges: buildPartBadges(st),
          lines: wrapKorean(part.name, 19.5, 2),
          fontSize: 13.5,
          progressRatio: st.total ? (st.done / st.total) : 0,
          dimmed: dimmed,
          ariaLabel: part.num + ' ' + part.name,
          onClick: function () {
            tocState.drillPartId = part.id;
            renderTocMindmap();
          }
        });
        curY += mCardH + mGap;
      });

      drawHubCircle(mNodes, hubCx, hubCy, hubR2, '#38BDF8', ['정보보호론'], totalSecs + '단원', 13.5);
      stage.appendChild(mSvg);
    }
  }

  function renderTocDrill(stage, part, prog, compact) {
    clearNode(stage);
    var st = partStats(part, prog);
    var subs = part.subs;

    if (!compact) {
      /* 데스크톱: 중앙 Part 원형 허브 + 좌/우 소단원 방사형 드릴다운 */
      var W = 840;
      var cardW = 286;
      var cardH = 74;
      var gapY = 16;
      var padTop = 24;
      var half = Math.ceil(subs.length / 2);
      var leftSubs = subs.slice(0, half);
      var rightSubs = subs.slice(half);
      var rows = Math.max(leftSubs.length, rightSubs.length);
      var H = Math.max(360, padTop * 2 + rows * cardH + (rows - 1) * gapY);
      var cx = W / 2;
      var cy = H / 2;
      var hubR = 64;

      var svg = createSvgCanvas(W, H, part.num + ' ' + part.name + ' 소단원 마인드맵');
      var branchLayer = svgEl('g');
      var nodeLayer = svgEl('g');
      svg.appendChild(branchLayer);
      svg.appendChild(nodeLayer);

      function drawSide(list, side) {
        var colH = list.length * cardH + (list.length - 1) * gapY;
        var y0 = (H - colH) / 2;
        list.forEach(function (sub, idx) {
          var x = side === 'left' ? 18 : (W - 18 - cardW);
          var y = y0 + idx * (cardH + gapY);
          var anchorX = side === 'left' ? (x + cardW) : x;
          var anchorY = y + cardH / 2;
          var startX = side === 'left' ? (cx - hubR + 2) : (cx + hubR - 2);
          var dimmed = !subMatchesFilter(sub, prog);
          var lineCol = prog.done[sub.id] ? '#34D399' : (prog.hard[sub.id] ? '#F0CA72' : part.color);

          var path = svgEl('path', {
            'class': 'mm-branch' + (dimmed ? ' is-dim' : ''),
            d: bezierH(startX, cy, anchorX, anchorY),
            stroke: lineCol,
            'stroke-width': 3
          });
          branchLayer.appendChild(path);

          var nodeG = drawNodeCard(nodeLayer, {
            x: x,
            y: y,
            w: cardW,
            h: cardH,
            color: lineCol,
            metaLeft: sub.id,
            badges: buildSubBadges(sub, prog),
            lines: wrapKorean(sub.title, 19.5, 2),
            fontSize: 13.2,
            dimmed: dimmed,
            ariaLabel: sub.id + ' ' + sub.title + ' 바로가기',
            onClick: function () {
              global.location.hash = '#' + sub.id;
            }
          });
          nodeG.addEventListener('mouseenter', function () { path.classList.add('is-hi'); path.setAttribute('stroke-width', '4.2'); });
          nodeG.addEventListener('mouseleave', function () { path.classList.remove('is-hi'); path.setAttribute('stroke-width', '3'); });
        });
      }

      drawSide(leftSubs, 'left');
      drawSide(rightSubs, 'right');

      var hubTitleLines = wrapKorean(part.name.replace(/\s*\([^)]*\)/, ''), 7.5, 2);
      drawHubCircle(nodeLayer, cx, cy, hubR, part.color, [part.num].concat(hubTitleLines).slice(0, 2), '✓ ' + st.done + '/' + st.total + ' 완료', 14);
      stage.appendChild(svg);
    } else {
      /* 모바일: 상단 Part 허브 + 좌측 세로 트렁크 + 소단원 카드 */
      var mW = 340;
      var hubR2 = 38;
      var hubCx = mW / 2;
      var hubCy = 48;
      var trunkX = 20;
      var mCardX = 42;
      var mCardW = mW - mCardX - 10;
      var mCardH = 70;
      var mGap = 11;
      var curY = hubCy + hubR2 + 24;
      var mH = curY + subs.length * (mCardH + mGap) + 6;

      var mSvg = createSvgCanvas(mW, mH, part.num + ' ' + part.name + ' 소단원 마인드맵');
      var mBranches = svgEl('g');
      var mNodes = svgEl('g');
      mSvg.appendChild(mBranches);
      mSvg.appendChild(mNodes);

      mBranches.appendChild(svgEl('path', {
        'class': 'mm-branch',
        d: 'M ' + hubCx + ' ' + (hubCy + hubR2) +
          ' L ' + hubCx + ' ' + (hubCy + hubR2 + 10) +
          ' Q ' + hubCx + ' ' + (hubCy + hubR2 + 16) + ', ' + (hubCx - 8) + ' ' + (hubCy + hubR2 + 16) +
          ' L ' + (trunkX + 8) + ' ' + (hubCy + hubR2 + 16) +
          ' Q ' + trunkX + ' ' + (hubCy + hubR2 + 16) + ', ' + trunkX + ' ' + (hubCy + hubR2 + 24),
        stroke: part.color,
        'stroke-width': 2.8
      }));

      var prevY = hubCy + hubR2 + 20;
      subs.forEach(function (sub) {
        var midY = curY + mCardH / 2;
        var dimmed = !subMatchesFilter(sub, prog);
        var lineCol = prog.done[sub.id] ? '#34D399' : (prog.hard[sub.id] ? '#F0CA72' : part.color);

        mBranches.appendChild(svgEl('path', {
          'class': 'mm-branch' + (dimmed ? ' is-dim' : ''),
          d: elbowV(trunkX, prevY, mCardX, midY),
          stroke: lineCol,
          'stroke-width': 2.6
        }));
        prevY = midY - 6;

        drawNodeCard(mNodes, {
          x: mCardX,
          y: curY,
          w: mCardW,
          h: mCardH,
          color: lineCol,
          metaLeft: sub.id,
          badges: buildSubBadges(sub, prog),
          lines: wrapKorean(sub.title, 19.5, 2),
          fontSize: 13.2,
          dimmed: dimmed,
          ariaLabel: sub.id + ' ' + sub.title + ' 바로가기',
          onClick: function () {
            global.location.hash = '#' + sub.id;
          }
        });
        curY += mCardH + mGap;
      });

      drawHubCircle(mNodes, hubCx, hubCy, hubR2, part.color, [part.num], '✓ ' + st.done + '/' + st.total, 13.5);
      stage.appendChild(mSvg);
    }
  }

  function renderTocMindmap() {
    if (!tocShell || !tocRefs.stage) return;
    var prog = readProgress();
    updateTocStatsChips(prog);
    applyTocTabUI();
    if (tocState.mode !== 'map') return;

    var part = null;
    if (tocState.drillPartId) {
      for (var i = 0; i < tocData.length; i++) {
        if (tocData[i].id === tocState.drillPartId) { part = tocData[i]; break; }
      }
    }

    // 패널 헤더 갱신
    clearNode(tocRefs.hdLeft);
    clearNode(tocRefs.hdRight);

    if (!part) {
      var dot = el('span', 'mm-dot');
      dot.style.background = '#38BDF8';
      dot.style.color = '#38BDF8';
      tocRefs.hdLeft.appendChild(dot);
      tocRefs.hdLeft.appendChild(el('span', 'mm-hd-title', '정보보호론 전체 지식 지도'));
      tocRefs.hdLeft.appendChild(el('span', 'mm-hd-badge', '파트를 눌러 소단원 펼치기'));
    } else {
      var backBtn = el('button', 'mm-btn is-back', '← 전체 지도');
      backBtn.type = 'button';
      backBtn.addEventListener('click', function () {
        tocState.drillPartId = null;
        renderTocMindmap();
      });
      tocRefs.hdLeft.appendChild(backBtn);

      var pDot = el('span', 'mm-dot');
      pDot.style.background = part.color;
      pDot.style.color = part.color;
      tocRefs.hdLeft.appendChild(pDot);
      tocRefs.hdLeft.appendChild(el('span', 'mm-hd-title', part.num + ' · ' + part.name));

      var lStudy = el('a', 'mm-pill-link', '1. Research');
      lStudy.setAttribute('href', '#study-' + part.id);
      var lQuiz = el('a', 'mm-pill-link', '2. 퀴즈');
      lQuiz.setAttribute('href', '#quiz-' + part.id);
      var lExam = el('a', 'mm-pill-link', '3. 연습');
      lExam.setAttribute('href', '#exam-' + part.id);
      tocRefs.hdRight.appendChild(lStudy);
      tocRefs.hdRight.appendChild(lQuiz);
      tocRefs.hdRight.appendChild(lExam);
    }

    var compact = isCompactWidth(tocRefs.stage);
    if (!part) renderTocOverview(tocRefs.stage, prog, compact);
    else renderTocDrill(tocRefs.stage, part, prog, compact);
  }

  function mountTocMindmap() {
    var toc = doc.getElementById('toc');
    if (!toc || !toc.parentNode) return;
    tocData = parseTocData();
    if (!tocData.length) return;

    tocShell = el('section', 'mm-toc-shell');
    tocShell.id = 'mm-toc-shell';
    tocShell.setAttribute('aria-label', '목차 마인드맵 전환');

    // 상단 탭 + 진도 요약 바
    var bar = el('div', 'mm-toc-bar');
    var tabs = el('div', 'mm-tabs');
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', '목차 보기 형식');

    var tabMap = el('button', 'mm-tab', '🧠 마인드맵');
    tabMap.type = 'button';
    tabMap.setAttribute('role', 'tab');
    tabMap.setAttribute('data-mm-tab', 'map');
    tabMap.addEventListener('click', function () {
      tocState.mode = 'map';
      mmStore.tocTab = 'map';
      saveStore();
      renderTocMindmap();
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
    var sDone = el('span', 'mm-stat-chip is-ok', '✓ 외움 0/55');
    var sHard = el('span', 'mm-stat-chip is-hard', '★ 헷갈림 0');
    var sShort = el('span', 'mm-stat-chip is-short', '▶ 숏츠 0/33');
    stats.appendChild(sDone);
    stats.appendChild(sHard);
    stats.appendChild(sShort);

    bar.appendChild(tabs);
    bar.appendChild(stats);
    tocShell.appendChild(bar);

    // SVG 패널
    var panel = el('div', 'mm-panel');
    var hd = el('div', 'mm-panel-hd');
    var hdLeft = el('div', 'mm-hd-left');
    var hdRight = el('div', 'mm-hd-right');
    hd.appendChild(hdLeft);
    hd.appendChild(hdRight);

    var stage = el('div', 'mm-stage');

    var legend = el('div', 'mm-legend');
    var lgItems = el('div', 'mm-legend-items');
    lgItems.appendChild(el('span', 'mm-lg-ok', '✓ 외움 완료'));
    lgItems.appendChild(el('span', 'mm-lg-hard', '★ 헷갈림'));
    lgItems.appendChild(el('span', 'mm-lg-short', '▶ 숏츠 시청 완료'));
    legend.appendChild(lgItems);
    legend.appendChild(el('span', '', '카드 클릭으로 이동 · 키보드 Tab/Enter 지원'));

    panel.appendChild(hd);
    panel.appendChild(stage);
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
      stage: stage
    };

    toc.parentNode.insertBefore(tocShell, toc);
    renderTocMindmap();
  }

  /* =========================================================================
   * 2. 전 55개 소단원 내부 '개념 마인드맵' (DOM 자동 파싱 + 집중 필터)
   * ========================================================================= */
  var secControllers = {}; // secId -> controller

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
          branchIndex: gi,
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

  function scrollCardIntoView(targetEl) {
    if (!targetEl) return;
    var rect = targetEl.getBoundingClientRect();
    var offset = 108; // 상단 #subj-bar + header 여백
    var top = global.pageYOffset + rect.top - offset;
    try {
      global.scrollTo({
        top: Math.max(0, top),
        behavior: prefersReducedMotion() ? 'auto' : 'smooth'
      });
    } catch (e) {
      global.scrollTo(0, Math.max(0, top));
    }
  }

  function ensureUnfolded(groupEl) {
    if (!groupEl || !groupEl.classList.contains('ux-folded')) return;
    var foldBtn = groupEl.querySelector('.ux-fold-btn');
    if (foldBtn) foldBtn.click();
    else groupEl.classList.remove('ux-folded');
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
    focusBtn.setAttribute('title', '선택한 개념 가지의 카드만 집중해서 보기');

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
    legend.appendChild(el('span', '', totalTech > 0 ? '영역·세부 개념 모두 선택 가능' : '선택 가지만 보기로 집중 복습'));

    panel.appendChild(hd);
    panel.appendChild(stage);
    panel.appendChild(focusBar);
    panel.appendChild(legend);
    wrap.appendChild(panel);

    // 1. 정의(.fz.def) 아래 / 2. 내용(.fz.body) 상단에 정확히 삽입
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
      focusBtn: focusBtn,
      foldBtn: foldBtn,
      focusBar: focusBar,
      focusMsg: focusMsg,
      selectedId: null,     // 'g0' or 'g0-t1'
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

    function findNodeById(id) {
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
      var found = findNodeById(ctrl.selectedId);

      // 모든 숨김 초기화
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
        // 펄스 재트리거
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

    function isNodeActive(id, parentBranchId) {
      if (!ctrl.selectedId) return 'normal';
      if (ctrl.selectedId === id) return 'selected';
      if (parentBranchId && ctrl.selectedId === parentBranchId) return 'child-of-selected';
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

      if (branches.length === 1) {
        rightList = [branches[0]];
      } else {
        var half = Math.ceil(branches.length / 2);
        leftList = branches.slice(0, half);
        rightList = branches.slice(half);
      }

      function measureCol(list) {
        return list.map(function (b) {
          var lines = wrapKorean(b.title, 18.5, 2);
          var h = lines.length > 1 ? 74 : 58;
          return { b: b, lines: lines, h: h };
        });
      }

      var lM = measureCol(leftList);
      var rM = measureCol(rightList);
      function colHeight(m) {
        if (!m.length) return 0;
        return m.reduce(function (s, x) { return s + x.h; }, 0) + (m.length - 1) * gapY;
      }

      var H = Math.max(220, Math.max(colHeight(lM), colHeight(rM)) + padTop * 2);
      var hubR = 56;
      var cx = leftList.length ? W / 2 : 130;
      var cy = H / 2;

      var svg = createSvgCanvas(W, H, secTitle + ' 개념 마인드맵');
      var bLayer = svgEl('g');
      var nLayer = svgEl('g');
      svg.appendChild(bLayer);
      svg.appendChild(nLayer);

      function drawCol(items, side) {
        var ch = colHeight(items);
        var y = (H - ch) / 2;
        items.forEach(function (it) {
          var b = it.b;
          var x = side === 'left' ? 18 : (leftList.length ? W - 18 - cardW : 254);
          var ax = side === 'left' ? (x + cardW) : x;
          var ay = y + it.h / 2;
          var sx = side === 'left' ? (cx - hubR + 2) : (cx + hubR - 2);
          var st = isNodeActive(b.id, null);

          var path = svgEl('path', {
            'class': 'mm-branch' + (st === 'selected' ? ' is-hi' : (st === 'dim' ? ' is-dim' : '')),
            d: bezierH(sx, cy, ax, ay),
            stroke: b.color,
            'stroke-width': st === 'selected' ? 4.2 : 3
          });
          bLayer.appendChild(path);

          var gNode = drawNodeCard(nLayer, {
            x: x,
            y: y,
            w: leftList.length ? cardW : 540,
            h: it.h,
            color: b.color,
            metaLeft: '영역 ' + b.num,
            lines: it.lines,
            fontSize: 13.5,
            selected: st === 'selected',
            dimmed: st === 'dim',
            ariaLabel: b.title + ' 이동',
            onClick: function () { selectNode(b.id); }
          });
          gNode.addEventListener('mouseenter', function () { path.classList.add('is-hi'); path.setAttribute('stroke-width', '4.2'); });
          gNode.addEventListener('mouseleave', function () {
            if (st !== 'selected') { path.classList.remove('is-hi'); path.setAttribute('stroke-width', '3'); }
          });
          y += it.h + gapY;
        });
      }

      drawCol(lM, 'left');
      drawCol(rM, 'right');
      drawHubCircle(nLayer, cx, cy, hubR, partColor, wrapKorean(hubShortTitle(secTitle), 7.2, 2), secId, 13.5);
      return svg;
    }

    function renderTreeDesktop() {
      /* 2단 계층(.g > h4 + .ux-tech-hd): 좌→우 3열 충돌 0건 레이아웃 */
      var W = 840;
      var hubR = 54;
      var hubCx = 74;
      var col1X = 166;
      var col1W = 246;
      var col2X = 468;
      var col2W = 354;
      var leafGap = 11;
      var groupGap = 20;
      var padTop = 20;

      // 각 그룹 높이 사전 계산
      var layout = [];
      var curY = padTop;

      branches.forEach(function (b) {
        var bLines = wrapKorean(b.title, 16.5, 2);
        var bH = bLines.length > 1 ? 74 : 58;
        var childLayouts = b.children.map(function (ch) {
          var cLines = wrapKorean(ch.title, 24.5, 2);
          var cH = cLines.length > 1 ? 56 : 44;
          return { ch: ch, lines: cLines, h: cH };
        });

        var childrenTotalH = childLayouts.length
          ? (childLayouts.reduce(function (s, c) { return s + c.h; }, 0) + (childLayouts.length - 1) * leafGap)
          : 0;
        var blockH = Math.max(bH, childrenTotalH);
        var bY = curY + (blockH - bH) / 2;

        var cY = curY + (blockH - childrenTotalH) / 2;
        childLayouts.forEach(function (cl) {
          cl.y = cY;
          cY += cl.h + leafGap;
        });

        layout.push({
          b: b,
          lines: bLines,
          y: bY,
          h: bH,
          children: childLayouts
        });
        curY += blockH + groupGap;
      });

      var H = Math.max(240, curY - groupGap + padTop);
      var hubCy = H / 2;

      var svg = createSvgCanvas(W, H, secTitle + ' 2단 개념 마인드맵');
      var bLayer = svgEl('g');
      var nLayer = svgEl('g');
      svg.appendChild(bLayer);
      svg.appendChild(nLayer);

      layout.forEach(function (grp) {
        var b = grp.b;
        var bMidY = grp.y + grp.h / 2;
        var stB = isNodeActive(b.id, null);
        var bPathHi = (stB === 'selected' || stB === 'parent-of-selected');

        var p1 = svgEl('path', {
          'class': 'mm-branch' + (bPathHi ? ' is-hi' : (stB === 'dim' ? ' is-dim' : '')),
          d: bezierH(hubCx + hubR - 2, hubCy, col1X, bMidY),
          stroke: b.color,
          'stroke-width': bPathHi ? 4 : 3
        });
        bLayer.appendChild(p1);

        var gB = drawNodeCard(nLayer, {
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
        gB.addEventListener('mouseenter', function () { p1.classList.add('is-hi'); p1.setAttribute('stroke-width', '4'); });
        gB.addEventListener('mouseleave', function () { if (!bPathHi) { p1.classList.remove('is-hi'); p1.setAttribute('stroke-width', '3'); } });

        grp.children.forEach(function (cl) {
          var ch = cl.ch;
          var cMidY = cl.y + cl.h / 2;
          var stC = isNodeActive(ch.id, b.id);
          var cPathHi = (stC === 'selected' || stC === 'child-of-selected');

          var p2 = svgEl('path', {
            'class': 'mm-branch' + (cPathHi ? ' is-hi' : (stC === 'dim' ? ' is-dim' : '')),
            d: bezierH(col1X + col1W, bMidY, col2X, cMidY),
            stroke: b.color,
            'stroke-width': cPathHi ? 3.2 : 2.2
          });
          bLayer.appendChild(p2);

          var gC = drawNodeCard(nLayer, {
            x: col2X,
            y: cl.y,
            w: col2W,
            h: cl.h,
            color: b.color,
            lines: cl.lines,
            fontSize: 12.6,
            selected: stC === 'selected',
            dimmed: stC === 'dim',
            ariaLabel: ch.title + ' 이동',
            onClick: function () { selectNode(ch.id); }
          });
          gC.addEventListener('mouseenter', function () { p2.classList.add('is-hi'); p2.setAttribute('stroke-width', '3.4'); });
          gC.addEventListener('mouseleave', function () { if (!cPathHi) { p2.classList.remove('is-hi'); p2.setAttribute('stroke-width', '2.2'); } });
        });
      });

      drawHubCircle(nLayer, hubCx, hubCy, hubR, partColor, wrapKorean(hubShortTitle(secTitle), 6.8, 2), secId, 13);
      return svg;
    }

    function renderCompactMobile() {
      /* 모바일(≤640px): 340px 1:1 네이티브 세로 스파인 + 2단 들여쓰기 트리 */
      var W = 340;
      var hubR = 36;
      var hubCx = W / 2;
      var hubCy = 46;
      var trunkX = 18;
      var bX = 38;
      var bW = W - bX - 10;
      var cTrunkX = 52;
      var cX = 68;
      var cW = W - cX - 10;
      var curY = hubCy + hubR + 22;

      var items = [];
      branches.forEach(function (b) {
        var bLines = wrapKorean(b.title, 19.5, 2);
        var bH = bLines.length > 1 ? 68 : 54;
        var bEntry = { b: b, lines: bLines, y: curY, h: bH, children: [] };
        curY += bH + 9;
        b.children.forEach(function (ch) {
          var cLines = wrapKorean(ch.title, 18.2, 2);
          var cH = cLines.length > 1 ? 54 : 42;
          bEntry.children.push({ ch: ch, lines: cLines, y: curY, h: cH });
          curY += cH + 8;
        });
        curY += 5;
        items.push(bEntry);
      });

      var H = curY + 8;
      var svg = createSvgCanvas(W, H, secTitle + ' 모바일 개념 마인드맵');
      var bLayer = svgEl('g');
      var nLayer = svgEl('g');
      svg.appendChild(bLayer);
      svg.appendChild(nLayer);

      // 허브 → 좌측 트렁크
      bLayer.appendChild(svgEl('path', {
        'class': 'mm-branch',
        d: 'M ' + hubCx + ' ' + (hubCy + hubR) +
          ' L ' + hubCx + ' ' + (hubCy + hubR + 8) +
          ' Q ' + hubCx + ' ' + (hubCy + hubR + 14) + ', ' + (hubCx - 8) + ' ' + (hubCy + hubR + 14) +
          ' L ' + (trunkX + 8) + ' ' + (hubCy + hubR + 14) +
          ' Q ' + trunkX + ' ' + (hubCy + hubR + 14) + ', ' + trunkX + ' ' + (hubCy + hubR + 22),
        stroke: partColor,
        'stroke-width': 2.6
      }));

      var prevY = hubCy + hubR + 18;
      items.forEach(function (it) {
        var b = it.b;
        var bMidY = it.y + it.h / 2;
        var stB = isNodeActive(b.id, null);
        var bHi = (stB === 'selected' || stB === 'parent-of-selected');

        bLayer.appendChild(svgEl('path', {
          'class': 'mm-branch' + (bHi ? ' is-hi' : (stB === 'dim' ? ' is-dim' : '')),
          d: elbowV(trunkX, prevY, bX, bMidY),
          stroke: b.color,
          'stroke-width': bHi ? 3.4 : 2.6
        }));
        prevY = bMidY - 6;

        drawNodeCard(nLayer, {
          x: bX,
          y: it.y,
          w: bW,
          h: it.h,
          color: b.color,
          metaLeft: '영역 ' + b.num,
          badges: it.children.length ? [{ text: it.children.length + '개', color: b.color, bg: 'rgba(255,255,255,0.05)' }] : [],
          lines: it.lines,
          fontSize: 13.2,
          selected: stB === 'selected',
          dimmed: stB === 'dim',
          ariaLabel: b.title + ' 이동',
          onClick: function () { selectNode(b.id); }
        });

        var cPrevY = it.y + it.h;
        it.children.forEach(function (cl) {
          var ch = cl.ch;
          var cMidY = cl.y + cl.h / 2;
          var stC = isNodeActive(ch.id, b.id);
          var cHi = (stC === 'selected' || stC === 'child-of-selected');

          bLayer.appendChild(svgEl('path', {
            'class': 'mm-branch' + (cHi ? ' is-hi' : (stC === 'dim' ? ' is-dim' : '')),
            d: elbowV(cTrunkX, cPrevY, cX, cMidY),
            stroke: b.color,
            'stroke-width': cHi ? 2.8 : 2
          }));
          cPrevY = cMidY - 4;

          drawNodeCard(nLayer, {
            x: cX,
            y: cl.y,
            w: cW,
            h: cl.h,
            color: b.color,
            lines: cl.lines,
            fontSize: 12.6,
            selected: stC === 'selected',
            dimmed: stC === 'dim',
            ariaLabel: ch.title + ' 이동',
            onClick: function () { selectNode(ch.id); }
          });
        });
      });

      drawHubCircle(nLayer, hubCx, hubCy, hubR, partColor, wrapKorean(hubShortTitle(secTitle), 6.2, 2), secId, 12);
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
   * 3. 이벤트 연동 & 초기화
   * ========================================================================= */
  var resizeTimer = null;

  function handleResize() {
    if (resizeTimer) global.clearTimeout(resizeTimer);
    resizeTimer = global.setTimeout(function () {
      if (doc.body.classList.contains('v-toc')) renderTocMindmap();
      renderActiveSectionMindmaps(false);
    }, 120);
  }

  function wireAppEvents() {
    global.addEventListener('hashchange', function () {
      global.setTimeout(function () {
        if (doc.body.classList.contains('v-toc')) renderTocMindmap();
        renderActiveSectionMindmaps(false);
      }, 20);
    });

    global.addEventListener('resize', handleResize);

    // 앱 외움/헷갈림/숏츠 완료 버튼 클릭 시 진도 배지 자동 동기화
    doc.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      if (t.closest('.b-done') || t.closest('.b-hard') || t.closest('.sp-done-btn')) {
        global.setTimeout(function () {
          if (doc.body.classList.contains('v-toc')) renderTocMindmap();
        }, 40);
      }
      if (t.closest('#f-all')) { tocState.filter = 'all'; renderTocMindmap(); }
      else if (t.closest('#f-hard')) { tocState.filter = 'hard'; renderTocMindmap(); }
      else if (t.closest('#f-todo')) { tocState.filter = 'todo'; renderTocMindmap(); }
    });

    // 키워드 검색 입력 시 목록 보기로 자연스럽게 전환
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
        if (doc.body.classList.contains('v-toc')) renderTocMindmap();
      }
    });
  }

  var started = false;
  function init() {
    if (started) return false;
    if (!doc.getElementById('toc') && !doc.querySelector('section.sec')) return false;
    started = true;

    mountTocMindmap();

    // 모든 55개 소단원에 래퍼 구조 마운트 (SVG는 해당 단원 진입 시 지연 렌더링)
    [].slice.call(doc.querySelectorAll('section.sec')).forEach(function (sec) {
      if (!secControllers[sec.id]) {
        var ctrl = createSectionController(sec);
        if (ctrl) secControllers[sec.id] = ctrl;
      }
    });

    renderActiveSectionMindmaps(true);
    wireAppEvents();
    return true;
  }

  global.StudyMindmap = {
    version: VERSION,
    PART_COLORS: PART_COLORS,
    init: init,
    refresh: function () {
      renderTocMindmap();
      renderActiveSectionMindmaps(true);
    },
    setTocMode: function (mode) {
      tocState.mode = mode === 'list' ? 'list' : 'map';
      mmStore.tocTab = tocState.mode;
      saveStore();
      renderTocMindmap();
    },
    openPart: function (partId) {
      tocState.mode = 'map';
      tocState.drillPartId = partId || null;
      renderTocMindmap();
    },
    sectionCount: function () {
      return Object.keys(secControllers).length;
    },
    getController: function (secId) {
      return secControllers[secId] || null;
    }
  };

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
