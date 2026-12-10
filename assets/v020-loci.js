/*!
 * v020-loci.js — Study Island v0.2.0 뇌과학 · 자리법(Method of Loci) 공간 학습 엔진
 *
 * 설계 원칙
 *  1. 해마 장소세포(Place Cells) 자극: 7동 건축 랜드마크 시그니처 조명 + 호실 코드(1-01호~7-06호) 일관 유지
 *  2. 공간 연속성(Spatial Continuity): GPS 7점 미니 레이더 + 7동 기억 궁전 미니맵 팝오버 + 좌측 방 자리 레일
 *  3. 이중 부호화 & 정교화 부호화: 55개 전 단원 일상 비유 · 왜 그럴까?(원리) · 1줄 공식 · 3초 인출 통합 히어로
 *  4. 능동 인출(Active Recall): '02 개념 읽기' 및 '03 이건 외우자 !' 1클릭 빈칸 인출 스튜디오
 *  5. 외부 라이브러리 0개 · innerHTML/eval/inline 핸들러 0개 (CSP 'self' 100% 준수) · 금지 표현 0건
 */
(function (global) {
  'use strict';

  var doc = global.document;
  if (!doc) return;

  var VERSION = 'v0.2.0';
  var LOCI_URL = './assets/loci_55.json';
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var CIRCLED = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩'];

  var LANDMARKS = {
    p1: { id: 'p1', dong: '1동', shortPalace: '등대 전망대', palace: '중앙 등대 전망대', name: '정보보호 개론', color: '#38BDF8', dot: [11, 5], side: 'left' },
    p2: { id: 'p2', dong: '2동', shortPalace: '황금 금고', palace: '황금 금고 공방', name: '암호학', color: '#E5C169', dot: [8, 11], side: 'left' },
    p3: { id: 'p3', dong: '3동', shortPalace: '검문 성문', palace: '에메랄드 검문 성문', name: '인증과 접근통제', color: '#34D399', dot: [11, 17], side: 'left' },
    p4: { id: 'p4', dong: '4동', shortPalace: '코어 기관실', palace: '코어 엔진 기관실', name: '시스템 보안', color: '#FB7185', dot: [35, 4], side: 'right' },
    p5: { id: 'p5', dong: '5동', shortPalace: '터널 관제탑', palace: '해저 터널 관제탑', name: '네트워크 보안', color: '#A78BFA', dot: [39, 9], side: 'right' },
    p6: { id: 'p6', dong: '6동', shortPalace: '상점가 광장', palace: '항구 상점가 광장', name: '애플리케이션 보안', color: '#2DD4BF', dot: [39, 14], side: 'right' },
    p7: { id: 'p7', dong: '7동', shortPalace: '기록보관소', palace: '사령부 기록보관소', name: '보안 관리와 법규', color: '#F472B6', dot: [35, 19], side: 'right' }
  };

  var ZONE_ORDER = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'];

  var lociData = { zones: {}, corridors: {}, rooms: {} };
  var lociLoaded = false;

  var radarBtn = null;
  var radarDots = {};
  var radarHalo = null;
  var compassPop = null;
  var railEl = null;
  var railObserver = null;

  /* ------------------------------------------------------------------------
   * 기본 DOM / 상태 유틸 (순수 DOM API 전용)
   * ------------------------------------------------------------------------ */
  function el(tag, cls, txt) {
    var n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (txt !== undefined && txt !== null) n.textContent = String(txt);
    return n;
  }

  function svgEl(tag, attrs) {
    var n = doc.createElementNS(SVG_NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (attrs[k] !== undefined && attrs[k] !== null) n.setAttribute(k, String(attrs[k]));
      });
    }
    return n;
  }

  function clearNode(n) {
    while (n && n.firstChild) n.removeChild(n.firstChild);
  }

  function normPart(raw) {
    if (!raw) return 'p1';
    return raw === 'p2b' ? 'p2' : raw;
  }

  function formatRoom(secId) {
    var m = String(secId || '').match(/^p(\d+)-(\d+)$/);
    if (!m) return String(secId || '');
    return m[1] + '-' + (m[2].length === 1 ? ('0' + m[2]) : m[2]) + '호';
  }

  function curHash() {
    return decodeURIComponent((global.location.hash || '').replace(/^#/, ''));
  }

  function readDoneMap() {
    try {
      var raw = JSON.parse(global.localStorage.getItem('srv5') || '{}');
      return (raw && raw.done && typeof raw.done === 'object') ? raw.done : {};
    } catch (e) { return {}; }
  }

  function getTaxonomy() {
    if (global.StudyMindmap && Array.isArray(global.StudyMindmap.TAXONOMY)) {
      return global.StudyMindmap.TAXONOMY;
    }
    return [];
  }

  function findGroupForSec(sid) {
    var tax = getTaxonomy();
    for (var i = 0; i < tax.length; i++) {
      var gs = tax[i].groups || [];
      for (var j = 0; j < gs.length; j++) {
        if (gs[j].secs && gs[j].secs.indexOf(sid) !== -1) {
          return { part: tax[i], group: gs[j] };
        }
      }
    }
    return null;
  }

  function activeSingleSection() {
    if (!doc.body.classList.contains('v-rd')) return null;
    var h = curHash();
    var sec = h ? doc.getElementById(h) : null;
    if (sec && sec.classList.contains('sec') && sec.classList.contains('on')) return sec;
    var on = doc.querySelectorAll('section.sec.on');
    return on.length === 1 ? on[0] : null;
  }

  function detectActivePart() {
    if (doc.body.classList.contains('v-toc')) return null;
    var h = curHash();
    var sec = h ? doc.getElementById(h) : null;
    if (sec && sec.classList && sec.classList.contains('sec')) {
      return normPart(sec.getAttribute('data-c') || sec.id.split('-')[0]);
    }
    var m = h.match(/^(?:study-|quiz-|exam-|hub-)?(p\d+b?)$/);
    if (m) return normPart(m[1]);
    var firstOn = doc.querySelector('section.sec.on');
    if (firstOn) return normPart(firstOn.getAttribute('data-c') || firstOn.id.split('-')[0]);
    return null;
  }

  /* ------------------------------------------------------------------------
   * 1. Spatial GPS 7점 미니 아키펠라고 레이더 & 7동 궁전 미니맵 팝오버
   * ------------------------------------------------------------------------ */
  function buildRadarButton() {
    var btn = el('button', 'loci-minimap-btn');
    btn.type = 'button';
    btn.title = '7동 기억의 궁전 미니맵 열기 (현위치 및 구역 이동)';
    btn.setAttribute('aria-label', '7동 기억의 궁전 미니맵 열기');
    btn.setAttribute('aria-expanded', 'false');

    var svg = svgEl('svg', {
      'class': 'loci-minimap-svg',
      viewBox: '0 0 46 22',
      'aria-hidden': 'true',
      focusable: 'false'
    });

    // 중앙 섬 허브에서 7동으로 뻗는 마이크로 가지선
    ZONE_ORDER.forEach(function (pid) {
      var lm = LANDMARKS[pid];
      svg.appendChild(svgEl('line', {
        x1: 23, y1: 11, x2: lm.dot[0], y2: lm.dot[1],
        stroke: 'rgba(148,163,184,0.28)', 'stroke-width': '0.9'
      }));
    });

    // 중앙 섬 코어
    svg.appendChild(svgEl('circle', {
      cx: 23, cy: 11, r: 2.3,
      fill: '#1e293b', stroke: '#94a3b8', 'stroke-width': '1'
    }));

    // 현재 구역 외곽 링
    radarHalo = svgEl('circle', {
      cx: 11, cy: 5, r: 5.2,
      fill: 'none', stroke: '#38BDF8', 'stroke-width': '1.1', 'stroke-opacity': '0.65'
    });
    svg.appendChild(radarHalo);

    // 7동 구역 도트
    ZONE_ORDER.forEach(function (pid) {
      var lm = LANDMARKS[pid];
      var c = svgEl('circle', {
        cx: lm.dot[0], cy: lm.dot[1], r: 2.1,
        fill: lm.color, opacity: '0.52'
      });
      radarDots[pid] = c;
      svg.appendChild(c);
    });

    btn.appendChild(svg);
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      toggleCompassPopover();
    });
    return btn;
  }

  function ensureRadarMounted() {
    var gps = doc.querySelector('.sf-gps');
    if (!gps) return;
    if (!radarBtn) radarBtn = buildRadarButton();
    if (!gps.contains(radarBtn)) {
      var up = gps.querySelector('.sf-up');
      if (up && up.nextSibling) gps.insertBefore(radarBtn, up.nextSibling);
      else gps.insertBefore(radarBtn, gps.firstChild);
    }
  }

  function updateRadarState(partId) {
    ensureRadarMounted();
    if (!radarBtn) return;
    var active = normPart(partId || 'p1');
    ZONE_ORDER.forEach(function (pid) {
      var c = radarDots[pid];
      if (!c) return;
      var on = pid === active;
      c.setAttribute('r', on ? '3.2' : '2.0');
      c.setAttribute('opacity', on ? '1' : '0.45');
    });
    var lm = LANDMARKS[active] || LANDMARKS.p1;
    if (radarHalo) {
      radarHalo.setAttribute('cx', lm.dot[0]);
      radarHalo.setAttribute('cy', lm.dot[1]);
      radarHalo.setAttribute('stroke', lm.color);
    }
  }

  function closeCompassPopover() {
    if (!compassPop) return;
    compassPop.hidden = true;
    if (radarBtn) radarBtn.setAttribute('aria-expanded', 'false');
  }

  function jumpMindmap(kind, id) {
    closeCompassPopover();
    if (global.StudyFocus && typeof global.StudyFocus.jumpToMindmap === 'function') {
      global.StudyFocus.jumpToMindmap(kind, id);
      return;
    }
    global.location.hash = '';
  }

  function renderCompassPopover() {
    if (!compassPop) {
      compassPop = el('div', 'loci-compass-pop');
      compassPop.setAttribute('role', 'dialog');
      compassPop.setAttribute('aria-label', '7동 기억의 궁전 미니맵');
      compassPop.hidden = true;
      doc.body.appendChild(compassPop);
    }
    clearNode(compassPop);

    var activePart = detectActivePart() || 'p1';
    var curSec = activeSingleSection();
    var lmNow = LANDMARKS[activePart] || LANDMARKS.p1;
    var doneMap = readDoneMap();
    var tax = getTaxonomy();

    var hd = el('div', 'loci-pop-hd');
    hd.appendChild(el('span', 'loci-pop-title', '🏛️ 보안 섬 7동 기억의 궁전'));
    var hereTxt = '📍 현위치: ' + lmNow.dong + ' ' + lmNow.shortPalace + (curSec ? (' · ' + formatRoom(curSec.id)) : '');
    hd.appendChild(el('span', 'loci-pop-here', hereTxt));
    compassPop.appendChild(hd);

    var grid = el('div', 'loci-pop-grid');
    var leftCol = el('div', 'loci-pop-col');
    var rightCol = el('div', 'loci-pop-col');

    ZONE_ORDER.forEach(function (pid) {
      var lm = LANDMARKS[pid];
      var tPart = null;
      for (var i = 0; i < tax.length; i++) {
        if (tax[i].id === pid) { tPart = tax[i]; break; }
      }
      var tot = 0;
      var dn = 0;
      if (tPart && tPart.groups) {
        tPart.groups.forEach(function (g) {
          (g.secs || []).forEach(function (s) {
            tot++;
            if (doneMap[s]) dn++;
          });
        });
      }

      var b = el('button', 'loci-pop-zone' + (pid === activePart ? ' is-here' : ''));
      b.type = 'button';
      b.style.setProperty('--zone-c', lm.color);

      var zl = el('span', 'loci-pop-zleft');
      zl.appendChild(el('span', 'loci-pop-zdong', lm.dong + ' · ' + lm.palace));
      zl.appendChild(el('span', 'loci-pop-zname', lm.name));
      b.appendChild(zl);
      b.appendChild(el('span', 'loci-pop-zstat', (dn > 0 ? '✓ ' : '') + dn + '/' + tot));

      b.addEventListener('click', function () {
        jumpMindmap('part', pid);
      });

      if (lm.side === 'left') leftCol.appendChild(b);
      else rightCol.appendChild(b);
    });

    grid.appendChild(leftCol);
    grid.appendChild(rightCol);
    compassPop.appendChild(grid);

    var ft = el('div', 'loci-pop-ft');
    if (curSec) {
      var found = findGroupForSec(curSec.id);
      if (found && found.group) {
        var grpBtn = el('button', 'loci-pop-act', '🗺️ 현재 복도 지도 (' + found.group.name + ')');
        grpBtn.type = 'button';
        grpBtn.addEventListener('click', function () {
          jumpMindmap('group', found.group.id);
        });
        ft.appendChild(grpBtn);
      }
    }
    var rootBtn = el('button', 'loci-pop-act is-ghost', '섬 전체 마인드맵 →');
    rootBtn.type = 'button';
    rootBtn.addEventListener('click', function () {
      closeCompassPopover();
      global.location.hash = '';
    });
    ft.appendChild(rootBtn);
    compassPop.appendChild(ft);
  }

  function toggleCompassPopover() {
    if (compassPop && !compassPop.hidden) {
      closeCompassPopover();
      return;
    }
    renderCompassPopover();
    compassPop.hidden = false;
    if (radarBtn) radarBtn.setAttribute('aria-expanded', 'true');
  }

  /* ------------------------------------------------------------------------
   * 2. 방 안의 기억 자리(Station) 추출 & 제목 정제
   * ------------------------------------------------------------------------ */
  function trimDashOutsideParens(s) {
    var depth = 0;
    for (var i = 0; i < s.length - 2; i++) {
      var c = s.charAt(i);
      if (c === '(' || c === '[') depth++;
      else if ((c === ')' || c === ']') && depth > 0) depth--;
      else if (depth === 0 && s.slice(i, i + 3) === ' — ' && i > 2) {
        return s.slice(0, i).trim();
      }
    }
    return s;
  }

  function cleanStationHeading(h4) {
    if (!h4) return '';
    var clone = h4.cloneNode(true);
    [].slice.call(clone.querySelectorAll('.loci-station-pin, .ux-fold-btn, .ux-cloze-btn, .ux-en, .ux-memo-tag, button')).forEach(function (n) {
      if (n.parentNode) n.parentNode.removeChild(n);
    });
    var s = (clone.textContent || '').replace(/\s+/g, ' ').trim();
    s = s.replace(/^(?:🧱\s*)?[①②③④⑤⑥⑦⑧⑨⑩]?\s*/, '');
    return trimDashOutsideParens(s);
  }

  function stripLeadingNumInH4(targetNode) {
    if (!targetNode) return;
    var walker = doc.createTreeWalker(targetNode, 4, null, false);
    var firstTxt = walker.nextNode();
    while (firstTxt && !firstTxt.nodeValue.trim()) firstTxt = walker.nextNode();
    if (firstTxt) {
      firstTxt.nodeValue = firstTxt.nodeValue.replace(/^\s*(?:🧱\s*)?[①②③④⑤⑥⑦⑧⑨⑩]\s*/, '')
                                             .replace(/^\s*🧱\s*/, '');
    }
  }

  function decorateStations(sec) {
    var stations = [];
    var mainIdx = 0;
    var blocks = [].slice.call(sec.querySelectorAll('.fused .cols > .ux-found, .fused .cols > .g:not(.ux-memo)'));

    blocks.forEach(function (g) {
      var h4 = g.querySelector(':scope > h4');
      if (!h4) return;

      var rawTxt = (h4.textContent || '').trim();
      var isFound = g.classList.contains('ux-found') || rawTxt.indexOf('먼저 알고 가기') >= 0 || rawTxt.indexOf('필수 기본 연산') >= 0 || rawTxt.indexOf('🧱') >= 0;
      var pinLabel;
      var shortPin;

      if (isFound) {
        pinLabel = '선행 기초';
        shortPin = '기초';
      } else {
        var cMatch = rawTxt.match(/([①②③④⑤⑥⑦⑧⑨⑩])/);
        var sym = cMatch ? cMatch[1] : (CIRCLED[mainIdx] || String(mainIdx + 1));
        mainIdx++;
        pinLabel = '자리 ' + sym;
        shortPin = sym;
      }

      if (!h4.querySelector('.loci-station-pin')) {
        var pin = el('span', 'loci-station-pin', pinLabel);
        var bodySpan = h4.querySelector('.ux-h4-body');
        stripLeadingNumInH4(bodySpan || h4);
        if (bodySpan) h4.insertBefore(pin, bodySpan);
        else h4.insertBefore(pin, h4.firstChild);
      }

      var title = cleanStationHeading(h4);
      if (title) {
        stations.push({
          pin: pinLabel,
          shortPin: shortPin,
          title: title,
          el: g
        });
      }
    });

    return stations;
  }

  function jumpToStation(targetEl) {
    if (!targetEl) return;
    if (targetEl.classList.contains('ux-folded')) {
      var fb = targetEl.querySelector('.ux-fold-btn');
      if (fb) fb.click();
      else targetEl.classList.remove('ux-folded');
    }
    try {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) {
      var r = targetEl.getBoundingClientRect();
      global.scrollTo(0, Math.max(0, global.pageYOffset + r.top - 96));
    }
    targetEl.classList.add('sf-leaf-flash');
    global.setTimeout(function () { targetEl.classList.remove('sf-leaf-flash'); }, 1300);
  }

  /* ------------------------------------------------------------------------
   * 3. 능동 빈칸 인출 엔진 ('02 개념 읽기' & '03 이건 외우자 !' 공용)
   * ------------------------------------------------------------------------ */
  function readClozeTargets(sec) {
    return [].slice.call(sec.querySelectorAll('.fused .cols > .g:not(.ux-memo)')).filter(function (g) {
      return !!g.querySelector('mark');
    });
  }

  function memoClozeTargets(sec) {
    var list = [];
    [].slice.call(sec.querySelectorAll('.fused .cols > .g.ux-memo')).forEach(function (g) {
      if (g.querySelector('mark')) list.push(g);
    });
    var tip = sec.querySelector('.fused > .fz.tip');
    if (tip && tip.querySelector('mark')) list.push(tip);
    return list;
  }

  function countMarksInList(nodes) {
    var tot = 0;
    var rev = 0;
    nodes.forEach(function (n) {
      tot += n.querySelectorAll('mark').length;
      rev += n.querySelectorAll('mark.ux-rev').length;
    });
    return { total: tot, revealed: rev };
  }

  function syncGroupClozeChip(g, on) {
    var cb = g.querySelector(':scope > h4 .ux-cloze-btn');
    if (!cb) return;
    var tot = g.querySelectorAll('mark').length;
    var rev = g.querySelectorAll('mark.ux-rev').length;
    cb.textContent = on ? ('확인 ' + rev + '/' + tot) : '가리기';
    cb.setAttribute('aria-pressed', on ? 'true' : 'false');
    cb.classList.toggle('is-on', on);
  }

  function syncSectionRecallUI(sec) {
    if (!sec) return;

    // 1) '02 개념 읽기' 상단 본문 빈칸 버튼 동기화
    var rBtn = sec.querySelector('.loci-hero .loci-blank-btn');
    if (rBtn) {
      var rTargets = readClozeTargets(sec);
      var rOn = rTargets.length > 0 && rTargets.some(function (g) { return g.classList.contains('ux-cloze'); });
      var rCnt = countMarksInList(rTargets.filter(function (g) { return g.classList.contains('ux-cloze'); }));
      rBtn.classList.toggle('is-on', rOn);
      rBtn.setAttribute('aria-pressed', rOn ? 'true' : 'false');
      rBtn.textContent = rOn
        ? ('🧠 빈칸 인출 ' + rCnt.revealed + '/' + rCnt.total + ' (해제)')
        : ('🧠 본문 빈칸 인출' + (rTargets.length ? '' : ''));
    }

    // 2) '03 이건 외우자 !' 인출 스튜디오 동기화
    var mBar = sec.querySelector('.loci-recall-bar');
    if (mBar) {
      var mBtn = mBar.querySelector('.loci-blank-btn');
      var mStat = mBar.querySelector('.loci-rb-stat');
      var mReset = mBar.querySelector('.loci-rb-reset');
      var mTargets = memoClozeTargets(sec);
      var mOn = mTargets.length > 0 && mTargets.every(function (n) { return n.classList.contains('ux-cloze'); });
      var mCnt = countMarksInList(mTargets);

      if (mBtn) {
        mBtn.classList.toggle('is-on', mOn);
        mBtn.setAttribute('aria-pressed', mOn ? 'true' : 'false');
        mBtn.textContent = mOn ? '🧠 빈칸 인출 ON (모두 보기)' : '🧠 핵심 빈칸 가리기';
      }
      if (mStat) {
        mStat.textContent = mOn
          ? ('인출 확인 ' + mCnt.revealed + ' / ' + mCnt.total)
          : ('핵심 빈칸 ' + mCnt.total + '개 대기');
      }
      if (mReset) {
        mReset.hidden = !(mOn && mCnt.revealed > 0);
      }
    }
  }

  function toggleReadCloze(sec) {
    var targets = readClozeTargets(sec);
    if (!targets.length) return;
    var nextOn = !targets.every(function (g) { return g.classList.contains('ux-cloze'); });
    targets.forEach(function (g) {
      g.classList.toggle('ux-cloze', nextOn);
      [].slice.call(g.querySelectorAll('mark.ux-rev')).forEach(function (m) { m.classList.remove('ux-rev'); });
      if (nextOn && g.classList.contains('ux-folded')) {
        var fb = g.querySelector('.ux-fold-btn');
        if (fb) fb.click();
        else g.classList.remove('ux-folded');
      }
      syncGroupClozeChip(g, nextOn);
    });
    syncSectionRecallUI(sec);
  }

  function toggleMemoCloze(sec, forceRehide) {
    var targets = memoClozeTargets(sec);
    if (!targets.length) return;
    var curOn = targets.every(function (n) { return n.classList.contains('ux-cloze'); });
    var nextOn = forceRehide ? true : !curOn;
    targets.forEach(function (n) {
      n.classList.toggle('ux-cloze', nextOn);
      [].slice.call(n.querySelectorAll('mark.ux-rev')).forEach(function (m) { m.classList.remove('ux-rev'); });
      if (n.classList.contains('g')) syncGroupClozeChip(n, nextOn);
    });
    syncSectionRecallUI(sec);
  }

  /* ------------------------------------------------------------------------
   * 4. 단원별 자리법 컴포넌트 마운트 & 데이터 바인딩
   *    (A) .loci-video-banner   (B) .loci-hero   (C) .loci-recall-bar
   * ------------------------------------------------------------------------ */
  function fallbackDefText(sec) {
    var def = sec.querySelector('.fused > .fz.def .fz-txt');
    if (!def) return '';
    var clone = def.cloneNode(true);
    [].slice.call(clone.querySelectorAll('.ex')).forEach(function (n) {
      if (n.parentNode) n.parentNode.removeChild(n);
    });
    return (clone.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function populateSectionLoci(sec) {
    if (!sec || sec.getAttribute('data-loci-mounted') !== '1') return;

    var sid = sec.id;
    var partId = normPart(sec.getAttribute('data-c') || sid.split('-')[0]);
    var lm = LANDMARKS[partId] || LANDMARKS.p1;
    var room = (lociData.rooms && lociData.rooms[sid]) || null;
    var found = findGroupForSec(sid);
    var grpName = (found && found.group) ? found.group.name : '';
    var corr = (found && found.group && lociData.corridors && lociData.corridors[found.group.id]) || null;
    var roomCode = (room && room.room) ? room.room : formatRoom(sid);
    var spotTxt = (room && room.spot) ? ('📍 ' + room.spot) : sec.querySelector('.sec-bar h3').textContent;
    var analogyTxt = (room && room.analogy) ? room.analogy : fallbackDefText(sec);

    // (A) 01 이해 영상 상단 슬림 배너 갱신
    var vbBadge = sec.querySelector('.loci-vb-room');
    var vbSpot = sec.querySelector('.loci-vb-spot');
    var vbScene = sec.querySelector('.loci-vb-scene');
    if (vbBadge) vbBadge.textContent = '🏛️ ' + lm.dong + ' ' + lm.shortPalace + ' · ' + roomCode;
    if (vbSpot) vbSpot.textContent = spotTxt;
    if (vbScene) vbScene.textContent = analogyTxt;

    // (B) 02 개념 읽기 히어로 카드 갱신
    var hBadge = sec.querySelector('.loci-hero .loci-room-badge');
    var hSpot = sec.querySelector('.loci-hero .loci-spot-title');
    if (hBadge) {
      var wingTxt = corr ? corr.wing : grpName;
      hBadge.textContent = '🏛️ ' + lm.dong + ' ' + lm.palace + (wingTxt ? (' · ' + wingTxt) : '') + ' · ' + roomCode;
    }
    if (hSpot) hSpot.textContent = spotTxt;

    var storyCol = sec.querySelector('.loci-story-col');
    if (storyCol) {
      clearNode(storyCol);

      if (analogyTxt) {
        var r1 = el('div', 'loci-row');
        r1.appendChild(el('span', 'loci-row-k is-analogy', '일상 비유'));
        r1.appendChild(el('p', 'loci-row-v', analogyTxt));
        storyCol.appendChild(r1);
      }

      if (room && room.why) {
        var r2 = el('div', 'loci-row');
        r2.appendChild(el('span', 'loci-row-k is-why', '왜 그럴까'));
        r2.appendChild(el('p', 'loci-row-v is-why', room.why));
        storyCol.appendChild(r2);
      }

      if (room && room.anchor) {
        var r3 = el('div', 'loci-row');
        r3.appendChild(el('span', 'loci-row-k is-formula', '1줄 공식'));
        r3.appendChild(el('p', 'loci-formula-box', room.anchor));
        storyCol.appendChild(r3);
      }

      if (room && room.q && room.a) {
        var qBox = el('div', 'loci-quiz-box');
        var qBtn = el('button', 'loci-quiz-btn');
        qBtn.type = 'button';
        qBtn.setAttribute('aria-expanded', 'false');

        var qWrap = el('span', 'loci-quiz-qwrap');
        qWrap.appendChild(el('span', 'loci-quiz-tag', '🧠 3초 기억 인출 — 머릿속으로 먼저 떠올려 보세요'));
        qWrap.appendChild(el('span', 'loci-quiz-q', 'Q. ' + room.q));

        var cta = el('span', 'loci-quiz-cta', '정답 확인 ▾');
        qBtn.appendChild(qWrap);
        qBtn.appendChild(cta);

        var ans = el('div', 'loci-quiz-ans', '✓ ' + room.a);

        qBtn.addEventListener('click', function () {
          var open = !qBox.classList.contains('is-open');
          qBox.classList.toggle('is-open', open);
          qBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
          cta.textContent = open ? '접기 ▴' : '정답 확인 ▾';
        });

        qBox.appendChild(qBtn);
        qBox.appendChild(ans);
        storyCol.appendChild(qBox);
      }
    }

    // 우측 평면도 하단 실무 사용처 & 앞 방 연결고리 동기화
    var fpMeta = sec.querySelector('.loci-fp-meta');
    if (fpMeta) {
      clearNode(fpMeta);
      var ctxVal = sec.querySelector('.sf-ctx-v');
      var brFrom = sec.querySelector('.sf-bridge-from');
      var brTo = sec.querySelector('.sf-bridge-to');

      if (ctxVal && ctxVal.textContent) {
        var mRow1 = el('div', 'loci-fp-meta-row');
        mRow1.appendChild(el('strong', '', '실무 활용 · '));
        mRow1.appendChild(doc.createTextNode(ctxVal.textContent));
        fpMeta.appendChild(mRow1);
      }
      if ((brFrom && brFrom.textContent) || (brTo && brTo.textContent)) {
        var mRow2 = el('div', 'loci-fp-meta-row');
        mRow2.appendChild(el('strong', '', '앞 방 연결 · '));
        var bTxt = ((brFrom ? brFrom.textContent : '') + ' ' + (brTo ? brTo.textContent : '')).replace(/\s+/g, ' ').trim();
        mRow2.appendChild(doc.createTextNode(bTxt));
        fpMeta.appendChild(mRow2);
      }
      fpMeta.hidden = !fpMeta.firstChild;
    }

    // (C) 03 이건 외우자 ! 상단 1줄 공식 리마인더 갱신
    var rbAnchor = sec.querySelector('.loci-rb-anchor');
    if (rbAnchor) {
      if (room && room.anchor) {
        rbAnchor.textContent = '🎯 이 방 1줄 공식: ' + room.anchor;
        rbAnchor.hidden = false;
      } else {
        rbAnchor.hidden = true;
      }
    }

    syncSectionRecallUI(sec);
    refreshNextPortalButton(sec);
  }

  function enhanceSection(sec) {
    if (!sec || sec.getAttribute('data-sf') !== '1') return;
    if (sec.getAttribute('data-loci-mounted') === '1') {
      populateSectionLoci(sec);
      return;
    }
    var fused = sec.querySelector('.fused');
    if (!fused) return;
    sec.setAttribute('data-loci-mounted', '1');

    // 1) 방 안의 기억 자리 핀(자리 ①~④) 부착
    var stations = decorateStations(sec);

    // 2) '01 이해 영상' 상단 슬림 방 문패 배너 마운트
    var vPane = fused.querySelector(':scope > .sf-pane-video');
    if (vPane && !vPane.querySelector('.loci-video-banner')) {
      var vb = el('div', 'loci-video-banner');
      var vbTop = el('div', 'loci-vb-top');
      var vbBadges = el('div', 'loci-vb-badges');
      vbBadges.appendChild(el('span', 'loci-room-badge loci-vb-room', ''));
      vbBadges.appendChild(el('span', 'loci-vb-spot', ''));
      vbTop.appendChild(vbBadges);

      var vbGo = el('button', 'loci-vb-go', '📖 비유·개념 읽기 →');
      vbGo.type = 'button';
      vbGo.addEventListener('click', function () {
        if (global.StudyFocus && typeof global.StudyFocus.setTab === 'function') {
          global.StudyFocus.setTab(sec.id, 'read');
        }
      });
      vbTop.appendChild(vbGo);

      vb.appendChild(vbTop);
      vb.appendChild(el('p', 'loci-vb-scene', ''));
      vPane.insertBefore(vb, vPane.firstChild);
    }

    // 3) '02 개념 읽기' 통합 자리법 기억 앵커 & 비유 히어로 카드 마운트
    var hero = el('div', 'loci-hero');
    var hTop = el('div', 'loci-hero-top');
    var hId = el('div', 'loci-hero-id');
    hId.appendChild(el('span', 'loci-room-badge', ''));
    hId.appendChild(el('span', 'loci-spot-title', ''));
    hTop.appendChild(hId);

    var hActs = el('div', 'loci-hero-actions');
    if (readClozeTargets(sec).length > 0) {
      var rBlankBtn = el('button', 'loci-blank-btn', '🧠 본문 빈칸 인출');
      rBlankBtn.type = 'button';
      rBlankBtn.setAttribute('aria-pressed', 'false');
      rBlankBtn.addEventListener('click', function () { toggleReadCloze(sec); });
      hActs.appendChild(rBlankBtn);
    }
    hTop.appendChild(hActs);
    hero.appendChild(hTop);

    var hGrid = el('div', 'loci-hero-grid');
    var storyCol = el('div', 'loci-story-col');
    var fp = el('div', 'loci-floorplan');

    var fpHd = el('div', 'loci-fp-hd');
    fpHd.appendChild(el('span', 'loci-fp-title', '📍 이 방의 기억 자리 (' + stations.length + '곳)'));
    var mapBtn = sec.querySelector('.sf-tree-card .sf-map-btn');
    if (mapBtn) fpHd.appendChild(mapBtn);
    fp.appendChild(fpHd);

    var slotList = el('div', 'loci-fp-slots');
    stations.forEach(function (st) {
      var sb = el('button', 'loci-fp-slot');
      sb.type = 'button';
      sb.appendChild(el('span', 'loci-slot-pin', st.pin));
      sb.appendChild(el('span', 'loci-slot-lbl', st.title));
      sb.addEventListener('click', function () { jumpToStation(st.el); });
      slotList.appendChild(sb);
    });
    fp.appendChild(slotList);

    var fpMeta = el('div', 'loci-fp-meta');
    fpMeta.hidden = true;
    fp.appendChild(fpMeta);

    hGrid.appendChild(storyCol);
    hGrid.appendChild(fp);
    hero.appendChild(hGrid);

    var firstReadAnchor =
      fused.querySelector(':scope > .vc-strip') ||
      fused.querySelector(':scope > .sf-tree-card') ||
      fused.querySelector(':scope > .fz.def') ||
      fused.querySelector(':scope > .fz.body');
    if (firstReadAnchor) fused.insertBefore(hero, firstReadAnchor);
    else fused.appendChild(hero);

    // 4) '03 이건 외우자 !' 상단 능동 인출 컨트롤 바 마운트
    var rBar = el('div', 'loci-recall-bar');
    var rbTop = el('div', 'loci-rb-top');
    var rbLeft = el('div', 'loci-rb-left');

    var mBlankBtn = el('button', 'loci-blank-btn', '🧠 핵심 빈칸 가리기');
    mBlankBtn.type = 'button';
    mBlankBtn.setAttribute('aria-pressed', 'false');
    mBlankBtn.addEventListener('click', function () { toggleMemoCloze(sec, false); });
    rbLeft.appendChild(mBlankBtn);

    var rbStat = el('span', 'loci-rb-stat', '');
    rbLeft.appendChild(rbStat);

    var rbReset = el('button', 'loci-rb-reset', '↺ 다시 가리기');
    rbReset.type = 'button';
    rbReset.hidden = true;
    rbReset.addEventListener('click', function () { toggleMemoCloze(sec, true); });
    rbLeft.appendChild(rbReset);

    rbTop.appendChild(rbLeft);
    rbTop.appendChild(el('span', 'loci-rb-hint', '표 머리글(열 제목)을 누르면 해당 열만 집중 비교할 수 있습니다'));
    rBar.appendChild(rbTop);

    var rbAnchor = el('p', 'loci-rb-anchor', '');
    rbAnchor.hidden = true;
    rBar.appendChild(rbAnchor);

    fused.insertBefore(rBar, firstReadAnchor || fused.firstChild);

    sec.__lociStations = stations;
    populateSectionLoci(sec);
  }

  /* ------------------------------------------------------------------------
   * 5. 하단 '옆 방 문 열기' 공간 동선 포털 & 좌측 플로팅 방 자리 레일
   * ------------------------------------------------------------------------ */
  function refreshNextPortalButton(sec) {
    if (!sec) return;
    var tab = sec.getAttribute('data-sf-tab') || '';
    if (tab !== 'practice') return;
    var nb = sec.querySelector('.sf-next-btn');
    if (!nb) return;
    var all = [].slice.call(doc.querySelectorAll('section.sec'));
    var idx = all.indexOf(sec);
    var ns = (idx >= 0 && idx < all.length - 1) ? all[idx + 1] : null;
    if (!ns) return;
    var nRoom = lociData.rooms && lociData.rooms[ns.id];
    var nTitleEl = ns.querySelector('.sec-bar h3');
    var nTitle = nTitleEl ? nTitleEl.textContent.trim() : ns.id;
    var code = nRoom && nRoom.room ? nRoom.room : formatRoom(ns.id);
    var spot = nRoom && nRoom.spot ? (' · ' + nRoom.spot) : '';
    nb.textContent = '옆 방 문 열기 → ' + code + ' ' + nTitle + spot;
  }

  function ensureRail() {
    if (railEl) return railEl;
    railEl = el('aside', 'loci-rail');
    railEl.setAttribute('aria-label', '이 방의 기억 자리 빠른 이동');
    doc.body.appendChild(railEl);
    return railEl;
  }

  function updateRail(sec) {
    var rail = ensureRail();
    if (railObserver) {
      railObserver.disconnect();
      railObserver = null;
    }
    clearNode(rail);

    var tab = sec ? (sec.getAttribute('data-sf-tab') || 'video') : '';
    if (!sec || tab !== 'read' || !sec.__lociStations || !sec.__lociStations.length) {
      rail.classList.remove('has-slots');
      return;
    }

    var partId = normPart(sec.getAttribute('data-c') || sec.id.split('-')[0]);
    var lm = LANDMARKS[partId] || LANDMARKS.p1;
    var room = (lociData.rooms && lociData.rooms[sec.id]) || null;
    var roomCode = (room && room.room) ? room.room : formatRoom(sec.id);

    rail.appendChild(el('div', 'loci-rail-room', lm.dong + ' · ' + roomCode));
    rail.appendChild(el('div', 'loci-rail-spot', (room && room.spot) ? room.spot : lm.shortPalace));

    var btnMap = [];
    sec.__lociStations.forEach(function (st, i) {
      var b = el('button', 'loci-rail-item' + (i === 0 ? ' is-active' : ''));
      b.type = 'button';
      b.appendChild(el('span', 'loci-rail-num', st.shortPin));
      var shortLbl = st.title.length > 12 ? (st.title.slice(0, 11) + '…') : st.title;
      b.appendChild(el('span', 'loci-rail-lbl', shortLbl));
      b.title = st.pin + ' · ' + st.title;
      b.addEventListener('click', function () { jumpToStation(st.el); });
      rail.appendChild(b);
      btnMap.push({ el: st.el, btn: b });
    });

    rail.classList.add('has-slots');

    if (global.IntersectionObserver && btnMap.length > 1) {
      railObserver = new IntersectionObserver(function (entries) {
        var best = null;
        entries.forEach(function (en) {
          if (en.isIntersecting) best = en.target;
        });
        if (!best) return;
        btnMap.forEach(function (item) {
          item.btn.classList.toggle('is-active', item.el === best);
        });
      }, { rootMargin: '-18% 0px -62% 0px', threshold: 0.05 });

      btnMap.forEach(function (item) { railObserver.observe(item.el); });
    }
  }

  /* ------------------------------------------------------------------------
   * 6. 라우팅 · 탭 전환 · 비동기 메타데이터 동기화
   * ------------------------------------------------------------------------ */
  function syncEnvironment() {
    closeCompassPopover();
    var pid = detectActivePart();
    if (pid) {
      doc.body.setAttribute('data-loci-part', pid);
      updateRadarState(pid);
    } else {
      doc.body.removeAttribute('data-loci-part');
    }

    var onSecs = [].slice.call(doc.querySelectorAll('section.sec.on'));
    onSecs.forEach(function (sec) {
      enhanceSection(sec);
      refreshNextPortalButton(sec);
    });

    var single = activeSingleSection();
    if (single) {
      var curTab = single.getAttribute('data-sf-tab') || 'video';
      doc.body.setAttribute('data-loci-tab', curTab);
      updateRail(single);
      var chips = single.querySelector('.sf-grp-chips');
      var nowChip = chips && chips.querySelector('.sf-grp-chip.is-now');
      if (chips && nowChip && chips.scrollWidth > chips.clientWidth) {
        chips.scrollLeft = Math.max(0, nowChip.offsetLeft - chips.offsetLeft - 12);
      }
    } else {
      doc.body.removeAttribute('data-loci-tab');
      updateRail(null);
    }
  }

  function loadLociJson() {
    if (!global.fetch) return;
    global.fetch(LOCI_URL, { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        if (!data || typeof data !== 'object') return;
        lociData = data;
        lociLoaded = true;
        [].slice.call(doc.querySelectorAll('section.sec[data-loci-mounted="1"]')).forEach(populateSectionLoci);
        var single = activeSingleSection();
        if (single) updateRail(single);
      })
      .catch(function () { /* 폴백(.fz.def + LANDMARKS)으로 안전 동작 */ });
  }

  function bindGlobalListeners() {
    global.addEventListener('hashchange', function () {
      global.setTimeout(syncEnvironment, 16);
    });

    // study-ux.js의 빈칸(<mark>) 클릭 및 그룹 '가리기' 클릭 직후 진행 카운터 동기화
    doc.addEventListener('click', function (e) {
      var t = e.target;
      if (!t) return;

      if (compassPop && !compassPop.hidden) {
        if (!compassPop.contains(t) && (!radarBtn || !radarBtn.contains(t))) {
          closeCompassPopover();
        }
      }

      if (t.closest && (t.closest('.sf-tab') || t.closest('.loci-vb-go') || t.closest('.sf-grp-chip'))) {
        global.requestAnimationFrame(syncEnvironment);
      }

      if (t.closest && (t.closest('.ux-cloze mark') || t.closest('.ux-cloze-btn'))) {
        global.requestAnimationFrame(function () {
          var s = activeSingleSection();
          if (s) syncSectionRecallUI(s);
        });
      }
    }, true);

    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && compassPop && !compassPop.hidden) {
        closeCompassPopover();
      }
    });

    // 탭 전환(data-sf-tab) 및 실무/연결고리 비동기 채움(data-ready) 감지
    var obsRoot = doc.body;
    if (obsRoot && global.MutationObserver) {
      var scheduled = false;
      var mo = new MutationObserver(function (muts) {
        for (var i = 0; i < muts.length; i++) {
          var m = muts[i];
          if (m.type === 'attributes') {
            var attr = m.attributeName;
            if (attr === 'data-sf-tab' || attr === 'data-sf') {
              if (!scheduled) {
                scheduled = true;
                global.requestAnimationFrame(function () {
                  scheduled = false;
                  syncEnvironment();
                });
              }
              return;
            }
            if (attr === 'data-ready') {
              var sec = m.target && m.target.closest ? m.target.closest('section.sec') : null;
              if (sec && sec.getAttribute('data-loci-mounted') === '1') {
                populateSectionLoci(sec);
              }
            }
          }
        }
      });
      mo.observe(obsRoot, {
        attributes: true,
        subtree: true,
        attributeFilter: ['data-sf-tab', 'data-sf', 'data-ready']
      });
    }
  }

  function init() {
    if (!doc.querySelector('section.sec')) return;
    doc.body.classList.add('loci-v020');
    loadLociJson();
    bindGlobalListeners();
    global.setTimeout(syncEnvironment, 20);
  }

  global.StudyLoci = {
    version: VERSION,
    LANDMARKS: LANDMARKS,
    formatRoom: formatRoom,
    data: function () { return lociData; },
    isLoaded: function () { return lociLoaded; },
    refresh: syncEnvironment,
    toggleReadCloze: function (sid) {
      var s = doc.getElementById(sid) || activeSingleSection();
      if (s) toggleReadCloze(s);
    },
    toggleMemoCloze: function (sid) {
      var s = doc.getElementById(sid) || activeSingleSection();
      if (s) toggleMemoCloze(s, false);
    }
  };

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
