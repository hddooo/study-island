/*!
 * crypto-lab.js — Study Island 단계별 암호 계산 튜터 (v2.3.0)
 *
 * 설계 원칙
 *  - 브릴리언트 / 듀오링고 스타일 '1단계 1빈칸' (Step 1/N → 맞추면 다음 단계 오픈)
 *  - 초등 산수 수준의 쉬운 한글 설명 우선 · 수학 기호(mod·φ·≡)는 괄호 보조만
 *  - 직접 입력 + 빠른 선택지 3개 + '💡 힌트' + '정답 채우고 다음 →' (절대 막히지 않는 UX)
 *  - 외부 라이브러리 0개 · innerHTML 0건 · CSP 'self' 100% 준수
 *  - AGENTS.md 가독성 5대 원칙 + 사내 공유용 중립 표현 원칙 100% 준수
 *  - StudyCryptoLab.open(tab) 및 CryptoLab.open(tab) 완전 호환
 */
(function (global) {
  'use strict';

  var VERSION = '2.3.0';
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var STORE_KEY = 'si_cl_v23';
  var doc = global.document;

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

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  /* =========================================================================
   * 미니 시각 컴포넌트 빌더 (순수 SVG / DOM)
   * ========================================================================= */
  function buildClockSvg(totalTicks, stepsToMove) {
    var svg = svgEl('svg', { viewBox: '0 0 240 132', width: 240, height: 132, role: 'img', 'aria-label': '5칸 시계 나머지 도식' });
    var cx = 68;
    var cy = 66;
    var r = 46;
    svg.appendChild(svgEl('circle', { cx: cx, cy: cy, r: r, fill: '#151b28', stroke: '#38bdf8', 'stroke-width': 2.2 }));
    for (var i = 0; i < totalTicks; i++) {
      var ang = (-Math.PI / 2) + (i * 2 * Math.PI / totalTicks);
      var tx = cx + Math.cos(ang) * (r - 13);
      var ty = cy + Math.sin(ang) * (r - 13) + 4;
      var isAns = i === (stepsToMove % totalTicks);
      if (isAns) {
        svg.appendChild(svgEl('circle', { cx: tx, cy: ty - 4, r: 11, fill: 'rgba(240,202,114,0.22)', stroke: '#f0ca72', 'stroke-width': 1.5 }));
      }
      svg.appendChild(svgEl('text', {
        x: tx, y: ty, 'text-anchor': 'middle', 'font-size': 12.5, 'font-weight': 800,
        fill: isAns ? '#fef3c7' : '#cbd5e1'
      }, String(i)));
    }
    svg.appendChild(svgEl('circle', { cx: cx, cy: cy, r: 3.5, fill: '#38bdf8' }));
    // 우측 쉬운 설명
    svg.appendChild(svgEl('text', { x: 132, y: 44, 'font-size': 12.5, 'font-weight': 800, fill: '#7dd3fc' }, '5칸 시계로 8칸 이동'));
    svg.appendChild(svgEl('text', { x: 132, y: 66, 'font-size': 12, 'font-weight': 600, fill: '#cbd5e1' }, '1바퀴(5칸) 돌고'));
    svg.appendChild(svgEl('text', { x: 132, y: 86, 'font-size': 12.5, 'font-weight': 800, fill: '#f6df9e' }, '남은 칸 = ?'));
    return svg;
  }

  function buildGcdChain(pairs, activeIdx) {
    var wrap = el('div', 'cl-actor-strip');
    pairs.forEach(function (label, idx) {
      var cls = 'cl-actor-tag' + (idx < activeIdx ? ' is-bob' : (idx === activeIdx ? ' is-alice' : ''));
      wrap.appendChild(el('span', cls, label));
      if (idx < pairs.length - 1) wrap.appendChild(el('span', '', '→'));
    });
    return wrap;
  }

  function buildXorBits() {
    var box = el('div', 'cl-bit-row');
    function row(lbl, bits) {
      var r = el('div', 'cl-bit-line');
      r.appendChild(el('span', 'cl-bit-lbl', lbl));
      var cs = el('div', 'cl-bit-cells');
      bits.split('').forEach(function (b) {
        cs.appendChild(el('span', 'cl-bit-cell', b));
      });
      r.appendChild(cs);
      return r;
    }
    box.appendChild(row('원래 글', '1010'));
    box.appendChild(row('열쇠 ⊕', '0110'));
    return box;
  }

  function buildSboxBits() {
    var box = el('div', 'cl-bit-row');
    var r = el('div', 'cl-bit-line');
    r.appendChild(el('span', 'cl-bit-lbl', '6비트'));
    var cs = el('div', 'cl-bit-cells');
    ['1', '0', '1', '1', '1', '1'].forEach(function (b, idx) {
      var isEdge = (idx === 0 || idx === 5);
      cs.appendChild(el('span', 'cl-bit-cell ' + (isEdge ? 'is-edge' : 'is-mid'), b));
    });
    r.appendChild(cs);
    box.appendChild(r);
    var cap = el('div', 'cl-choices-lbl', '노란색 양 끝 2비트(11) = 행 번호 · 파란색 가운데 4비트(0111) = 열 번호');
    box.appendChild(cap);
    return box;
  }

  function buildPentagonSvg() {
    var svg = svgEl('svg', { viewBox: '0 0 276 132', width: 276, height: 132, role: 'img', 'aria-label': '5명 악수 대칭키 연결 도식' });
    var cx = 68;
    var cy = 68;
    var r = 46;
    var pts = [];
    for (var i = 0; i < 5; i++) {
      var ang = (-Math.PI / 2) + (i * 2 * Math.PI / 5);
      pts.push({ x: cx + Math.cos(ang) * r, y: cy + Math.sin(ang) * r });
    }
    for (var a = 0; a < 5; a++) {
      for (var b = a + 1; b < 5; b++) {
        svg.appendChild(svgEl('line', {
          x1: pts[a].x, y1: pts[a].y, x2: pts[b].x, y2: pts[b].y,
          stroke: '#f0ca72', 'stroke-width': 1.4, opacity: 0.7
        }));
      }
    }
    pts.forEach(function (p, idx) {
      svg.appendChild(svgEl('circle', { cx: p.x, cy: p.y, r: 9, fill: '#161f30', stroke: '#38bdf8', 'stroke-width': 1.8 }));
      svg.appendChild(svgEl('text', { x: p.x, y: p.y + 3.5, 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 800, fill: '#f8fafc' }, String(idx + 1)));
    });
    svg.appendChild(svgEl('text', { x: 130, y: 52, 'font-size': 12.5, 'font-weight': 800, fill: '#f6df9e' }, '5명 모두 1:1 연결'));
    svg.appendChild(svgEl('text', { x: 130, y: 74, 'font-size': 12, 'font-weight': 600, fill: '#cbd5e1' }, '노란 연결선 = ?개'));
    svg.appendChild(svgEl('text', { x: 130, y: 94, 'font-size': 11.5, 'font-weight': 700, fill: '#7dd3fc' }, '(공개키는 2×5 = 10개)'));
    return svg;
  }

  /* =========================================================================
   * 4개 단계별 코스 데이터 (1단계 = 1빈칸 · 쉬운 한글 우선 · 기호는 괄호 보조)
   * ========================================================================= */
  var COURSES = [
    {
      id: 'lv1',
      lv: 'Lv.1',
      name: '시계 나머지 · GCD',
      completeTitle: '🎉 Lv.1 워밍업 완주!',
      completeDesc: '시계 나머지(mod)와 유클리드 최대공약수(GCD) 원리를 손으로 직접 익혔습니다. 이제 Alice·Bob·Trudy와 Diffie-Hellman 열쇠 교환을 해 볼까요?',
      nextCourse: 'lv2',
      steps: [
        {
          title: 'Step 1 · 시계 나머지 감각 잡기',
          prompt: '5칸짜리 시계에서 바늘이 8칸 앞으로 가면 몇 번 칸에 멈출까요? 암호학의 나머지는 시계가 한 바퀴 돌고 남은 숫자입니다.',
          formulaBefore: '8을 5로 나눈 나머지 = ',
          formulaAfter: '',
          symbolNote: '(기호 보조: 8 mod 5)',
          answer: '3',
          choices: ['2', '3', '4'],
          hint: '8 안에 5가 1번 들어가고, 8 − 5 = 3이 남아요!',
          okMsg: '정답 3! 8에서 한 바퀴(5)를 빼면 딱 3이 남습니다.',
          recap: '8 ÷ 5 나머지 → 3',
          renderVisual: function () { return buildClockSvg(5, 8); }
        },
        {
          title: 'Step 2 · 유클리드 최대공약수 첫 번째 나누기',
          prompt: '48과 18을 동시에 나누는 가장 큰 수(최대공약수)를 찾아요. 먼저 큰 수 48을 작은 수 18로 나눈 나머지를 구해 보세요.',
          formulaBefore: '48을 18로 나눈 나머지 = ',
          formulaAfter: '',
          symbolNote: '(계산 도움: 18 × 2 = 36 / 기호: 48 mod 18)',
          answer: '12',
          choices: ['6', '12', '14'],
          hint: '18이 2번 들어가면 36이에요. 48 − 36을 빼 보세요!',
          okMsg: '정답 12! 큰 수 48은 버리고 이제 (18, 12) 두 수만 이어서 나눠요.',
          recap: '48 ÷ 18 나머지 → 12',
          renderVisual: function () { return buildGcdChain(['48, 18', '18, ?', '다음 단계'], 0); }
        },
        {
          title: 'Step 3 · 남은 두 수로 한 번 더 나누기',
          prompt: '방금 남은 두 수 18과 12로 똑같이 나눠 봅시다. 18을 12로 나눈 나머지는 얼마일까요?',
          formulaBefore: '18을 12로 나눈 나머지 = ',
          formulaAfter: '',
          symbolNote: '(계산 도움: 12 × 1 = 12 / 기호: 18 mod 12)',
          answer: '6',
          choices: ['4', '6', '8'],
          hint: '18 안에 12가 1번 들어가고 18 − 12 = 6이 남아요!',
          okMsg: '정답 6! 이제 (12, 6)으로 마지막 한 번만 더 확인하면 끝납니다.',
          recap: '18 ÷ 12 나머지 → 6',
          renderVisual: function () { return buildGcdChain(['48 ÷ 18 → 12', '18 ÷ 12 → ?', '12 ÷ ?'], 1); }
        },
        {
          title: 'Step 4 · 나머지가 0! 직전 수가 최대공약수',
          prompt: '12를 6으로 나누면 딱 떨어져 나머지가 0이 돼요. 유클리드 방식에서는 0이 나오기 직전에 남았던 수가 바로 정답입니다!',
          formulaBefore: '12 ÷ 6 = 2 (나머지 0) → 최종 최대공약수 = ',
          formulaAfter: '',
          symbolNote: '(기호 보조: GCD(48, 18))',
          answer: '6',
          choices: ['2', '6', '12'],
          hint: '나머지가 0이 되는 순간, 방금 나눈 수인 6이 바로 두 수의 최대공약수예요!',
          okMsg: '완벽해요! 48과 18의 최대공약수는 6입니다.',
          recap: '12 ÷ 6 = 0 → GCD 6 완성',
          renderVisual: function () { return buildGcdChain(['48, 18', '18, 12', '12, 6', '나머지 0!'], 3); }
        }
      ]
    },
    {
      id: 'lv2',
      lv: 'Lv.2',
      name: 'Diffie-Hellman',
      completeTitle: '🎉 Alice 열쇠 4 == Bob 열쇠 4 완성!',
      completeDesc: 'Alice와 Bob은 자기 비밀 숫자(2와 3)를 한 번도 말하지 않고도, 공개 통로에서 같은 비밀 열쇠 4를 만들어 냈습니다.',
      nextCourse: 'lv3',
      hasMitm: true,
      steps: [
        {
          title: 'Step 1 · Alice가 공개 통로로 보낼 숫자 만들기',
          actors: [
            { text: '공개 약속: 밑수 2 · 시계 칸수 5', cls: '' },
            { text: 'Alice 비밀 = 2', cls: 'is-alice' }
          ],
          prompt: 'Alice는 공개 밑수 2를 자기 비밀 2번 곱한 뒤(2² = 4), 시계 칸수 5로 나눈 나머지를 Bob에게 보냅니다.',
          formulaBefore: '2 × 2 = 4 → 5로 나눈 나머지 = ',
          formulaAfter: '',
          symbolNote: '(기호 보조: A = 2² mod 5)',
          answer: '4',
          choices: ['2', '3', '4'],
          hint: '4는 5보다 작아서 시계가 한 바퀴도 안 돌아요. 그대로 4가 나머지예요!',
          okMsg: '정답 4! Alice가 공개 통로로 숫자 4를 보냈습니다.',
          recap: 'Alice 전송값 → 4'
        },
        {
          title: 'Step 2 · Bob이 보낼 숫자 만들기 (Trudy 도청 중!)',
          actors: [
            { text: '공개 약속: 밑수 2 · 시계 칸수 5', cls: '' },
            { text: 'Bob 비밀 = 3', cls: 'is-bob' },
            { text: 'Trudy 도청', cls: 'is-trudy' }
          ],
          trudyBubble: '🕵️ Trudy 엿듣기: "오호, Alice가 보낸 4는 잘 보았어! 이제 Bob이 보내는 숫자도 엿들어야지… 근데 둘의 비밀(2, 3)은 안 보이네?"',
          prompt: '이번엔 Bob 차례입니다. 공개 밑수 2를 자기 비밀 3번 곱한 뒤(2³ = 8), 5로 나눈 나머지를 Alice에게 보냅니다.',
          formulaBefore: '2 × 2 × 2 = 8 → 5로 나눈 나머지 = ',
          formulaAfter: '',
          symbolNote: '(기호 보조: B = 2³ mod 5)',
          answer: '3',
          choices: ['1', '3', '4'],
          hint: '8에서 5를 한 번 빼 보세요! 8 − 5 = 3이에요.',
          okMsg: '정답 3! Trudy는 4와 3을 엿들었지만 비밀 숫자를 몰라 열쇠를 못 만듭니다.',
          recap: 'Bob 전송값 → 3'
        },
        {
          title: 'Step 3 · Alice가 공통 비밀 열쇠 잠그기',
          actors: [
            { text: 'Alice가 받은 Bob의 숫자 = 3', cls: 'is-alice' },
            { text: 'Alice 비밀 = 2', cls: 'is-alice' }
          ],
          prompt: 'Alice는 Bob에게 받은 숫자 3을 자기 비밀 2번 곱한 뒤(3² = 9), 5로 나눈 나머지로 공통 열쇠를 계산합니다.',
          formulaBefore: '3 × 3 = 9 → 5로 나눈 나머지 = ',
          formulaAfter: '',
          symbolNote: '(기호 보조: K = 3² mod 5)',
          answer: '4',
          choices: ['1', '3', '4'],
          hint: '9 안에 5가 1번 들어가고 9 − 5 = 4가 남아요!',
          okMsg: 'Alice의 비밀 열쇠 4 완성! 이제 Bob도 똑같은 4가 나오는지 확인해 볼까요?',
          recap: 'Alice 열쇠 → 4'
        },
        {
          title: 'Step 4 · Bob이 공통 비밀 열쇠 맞추기',
          actors: [
            { text: 'Bob이 받은 Alice의 숫자 = 4', cls: 'is-bob' },
            { text: 'Bob 비밀 = 3', cls: 'is-bob' }
          ],
          prompt: '마지막 단계! Bob은 Alice에게 받은 숫자 4를 자기 비밀 3번 곱한 뒤(4³ = 64), 5로 나눈 나머지를 구합니다.',
          formulaBefore: '4 × 4 × 4 = 64 → 5로 나눈 나머지 = ',
          formulaAfter: '',
          symbolNote: '(기호 보조: K = 4³ mod 5)',
          answer: '4',
          choices: ['1', '2', '4'],
          hint: '5의 배수 중 64 바로 아래는 60이에요! 64 − 60 = 4!',
          okMsg: '🎉 Alice 4 == Bob 4 일치! 둘만의 공통 비밀 열쇠가 완성되었습니다.',
          recap: 'Bob 열쇠 → 4 (일치!)'
        }
      ]
    },
    {
      id: 'lv3',
      lv: 'Lv.3',
      name: 'RSA 암호화',
      completeTitle: '🎉 암호문 8 완성 & Alice 복호화 2 확인!',
      completeDesc: 'Bob이 공개 자물쇠(3, 33)로 잠근 원문 2는 암호문 8이 되어 전달됩니다. Trudy는 8만 보지만, Alice는 개인키 7로 8⁷을 33으로 나눠 원문 2를 정확히 되돌립니다!',
      nextCourse: 'lv4',
      steps: [
        {
          title: 'Step 1 · Alice의 시계 칸수 만들기',
          actors: [
            { text: 'Alice의 두 소수: 3과 11', cls: 'is-alice' },
            { text: '공개 지수 = 3', cls: '' }
          ],
          prompt: 'RSA는 두 소수를 곱해 커다란 시계 칸수(n)를 만드는 것으로 시작해요. 3과 11을 곱하면 얼마일까요?',
          formulaBefore: '시계 칸수 = 3 × 11 = ',
          formulaAfter: '',
          symbolNote: '(기호 보조: n = p × q)',
          answer: '33',
          choices: ['14', '30', '33'],
          hint: '3에 11을 곱하면 33이에요!',
          okMsg: '정답 33! 이 33은 누구나 쓸 수 있는 공개 자물쇠의 칸수입니다.',
          recap: '시계 칸수 n → 33'
        },
        {
          title: 'Step 2 · Alice 비밀 짝꿍 칸수 구하기',
          actors: [
            { text: '👩‍💻 Alice 비밀 계산: (3−1) × (11−1)', cls: 'is-alice' }
          ],
          prompt: '자물쇠를 풀 개인 열쇠를 만들려면 두 소수에서 각각 1씩 뺀 뒤 곱한 "짝꿍 칸수"가 필요해요. 2 × 10은 얼마일까요?',
          formulaBefore: '짝꿍 칸수 = 2 × 10 = ',
          formulaAfter: '',
          symbolNote: '(기호 보조: φ(n) = (p−1)(q−1))',
          answer: '20',
          choices: ['18', '20', '22'],
          hint: '(3−1)은 2, (11−1)은 10! 두 수를 곱해 보세요.',
          okMsg: '정답 20! 이 20은 Alice만 알고 Trudy는 절대 알 수 없는 비밀 값입니다.',
          recap: '짝꿍 칸수 φ → 20'
        },
        {
          title: 'Step 3 · Alice의 개인키(풀기 열쇠) 찾기',
          actors: [
            { text: '공개 지수 = 3', cls: '' },
            { text: '짝꿍 칸수 = 20', cls: 'is-alice' }
          ],
          prompt: '공개 지수 3에 어떤 숫자(개인키 d)를 곱해서 20으로 나눴을 때 나머지가 딱 1이 될까요? 21이 20으로 나누면 1이 남는 수예요!',
          formulaBefore: '3 × ',
          formulaAfter: ' 를 20으로 나눈 나머지 = 1',
          symbolNote: '(힌트: 21 = 3 × ? / 기호 보조: 3·d ≡ 1 mod 20)',
          answer: '7',
          choices: ['5', '7', '9'],
          hint: '21 ÷ 20 = 1(나머지 1)! 구구단 3단에서 21이 되는 수는 3 × 7 = 21이에요.',
          okMsg: '정답 7! Alice의 개인키 d = 7이 완성되었습니다.',
          recap: '개인키 d → 7'
        },
        {
          title: 'Step 4 · Bob이 원문 2를 암호문으로 잠그기',
          actors: [
            { text: '👨‍💻 Bob 원문 = 2', cls: 'is-bob' },
            { text: '🔓 Alice 공개 자물쇠 (지수 3, 칸수 33)', cls: 'is-alice' },
            { text: '🕵️ Trudy 도청', cls: 'is-trudy' }
          ],
          trudyBubble: '🕵️ Trudy 엿듣기: "암호문이 지나가지만 Alice의 개인키(7)를 모르니 원래 숫자 2로 되돌릴 수가 없네!"',
          prompt: 'Bob이 보낼 원문 2를 공개 지수 3번 곱한 뒤(2³), 시계 칸수 33으로 나눈 나머지를 구하면 암호문이 됩니다.',
          formulaBefore: '2 × 2 × 2 = 8 → 33으로 나눈 나머지 = ',
          formulaAfter: '',
          symbolNote: '(기호 보조: C = 2³ mod 33 | 복호화: 8⁷ mod 33 = 2)',
          answer: '8',
          choices: ['6', '8', '11'],
          hint: '2를 3번 곱하면 8이고, 8은 33보다 작아서 그대로 8이 암호문이에요!',
          okMsg: '🎉 암호문 8 완성! Alice는 개인키 7로 8⁷을 33으로 나눠 원문 2를 복원합니다.',
          recap: '암호문 8 → 복호화 2 ✓'
        }
      ]
    },
    {
      id: 'lv4',
      lv: 'Lv.4',
      name: 'XOR · S-Box · 키',
      completeTitle: '🎉 Lv.4 핵심 연산 3스텝 완주!',
      completeDesc: '대칭키 암호의 핵심 부품(XOR 복원 · S-Box 행열 조회)과 참여자 증가에 따른 키 개수 차이까지 모두 직접 계산해 보았습니다.',
      nextCourse: 'lv1',
      steps: [
        {
          title: 'Step 1 · XOR — 같으면 0, 다르면 1',
          prompt: 'XOR은 두 자리를 비교해 같으면 0, 다르면 1로 바꾸는 연산입니다. 1010과 열쇠 0110을 한 자리씩 비교하면 무엇이 될까요?',
          formulaBefore: '1010과 0110을 XOR 하면 = ',
          formulaAfter: '',
          symbolNote: '(기호 보조: 1010 ⊕ 0110)',
          answer: '1100',
          choices: ['1100', '1010', '0011'],
          hint: '1≠0(→1), 0≠1(→1), 1=1(→0), 0=0(→0)을 순서대로 적어 보세요!',
          okMsg: '정답 1100! 여기에 열쇠 0110을 한 번 더 XOR하면 원래 글 1010이 돌아옵니다.',
          recap: '1010 ⊕ 0110 → 1100',
          renderVisual: buildXorBits
        },
        {
          title: 'Step 2 · DES S-Box 6비트에서 행 번호 찾기',
          prompt: 'S-Box는 6비트를 4비트로 줄여 주는 치환 표예요. 입력 "1 0111 1"의 양 끝 두 자리 "11"은 가로 행 번호를 뜻합니다. 2진수 11은 숫자 몇일까요?',
          formulaBefore: '양 끝 2비트 "11" = ',
          formulaAfter: ' 번 행',
          symbolNote: '(참고: 00→0, 01→1, 10→2, 11→3 | 가운데 0111은 7번 열)',
          answer: '3',
          choices: ['1', '2', '3'],
          hint: '2진수 11은 (1×2) + (1×1) = 3이에요!',
          okMsg: '정답 3번 행! 양 끝 2비트로 행(0~3), 가운데 4비트로 열(0~15)을 찾습니다.',
          recap: 'S-Box 양 끝 11 → 3번 행',
          renderVisual: buildSboxBits
        },
        {
          title: 'Step 3 · 5명의 대칭키 총 개수 (악수 계산)',
          prompt: '5명이 서로 1:1 비밀 열쇠(대칭키)를 나눠 가지려면, 5명이 서로 한 번씩 악수하는 횟수만큼 열쇠가 필요해요. 총 몇 개일까요?',
          formulaBefore: '5 × 4 ÷ 2 = ',
          formulaAfter: ' 개',
          symbolNote: '(기호 보조: n(n−1)/2 | 공개키는 각자 2개씩 총 10개)',
          answer: '10',
          choices: ['5', '10', '20'],
          hint: '5명이 각자 나머지 4명과 짝을 짓고(5×4=20), 겹치는 짝을 2로 나누면 10개예요!',
          okMsg: '정답 10개! 20명으로 늘면 대칭키는 190개로 급증하지만 공개키는 40개뿐입니다.',
          recap: '5명 대칭키 → 10개',
          renderVisual: buildPentagonSvg
        }
      ]
    }
  ];

  /* 기존 StudyCryptoLab.open(tab) 탭 별칭 호환 맵 */
  var TAB_ALIAS = {
    mod: { course: 'lv1', step: 0 },
    gcd: { course: 'lv1', step: 0 },
    lv1: { course: 'lv1', step: 0 },
    dh:  { course: 'lv2', step: 0 },
    lv2: { course: 'lv2', step: 0 },
    rsa: { course: 'lv3', step: 0 },
    lv3: { course: 'lv3', step: 0 },
    xor: { course: 'lv4', step: 0 },
    sbox:{ course: 'lv4', step: 1 },
    keys:{ course: 'lv4', step: 2 },
    lv4: { course: 'lv4', step: 0 }
  };

  /* =========================================================================
   * 상태 관리 (localStorage 격리 저장)
   * ========================================================================= */
  function loadProgress() {
    try {
      var raw = JSON.parse(global.localStorage.getItem(STORE_KEY) || '{}');
      if (raw && typeof raw === 'object' && raw.solved && typeof raw.solved === 'object') {
        return raw;
      }
    } catch (e) { /* 무시 */ }
    return { solved: {} };
  }

  var saved = loadProgress();
  function persist() {
    try {
      global.localStorage.setItem(STORE_KEY, JSON.stringify(saved));
    } catch (e) { /* 무시 */ }
  }

  var state = {
    courseId: 'lv2',
    stepIdx: 0,
    inputVal: '',
    showHint: false,
    feedback: null,     // null | { ok: true|false, text: string }
    showComplete: false,
    showMitm: false
  };

  function getCourse(id) {
    for (var i = 0; i < COURSES.length; i++) {
      if (COURSES[i].id === id) return COURSES[i];
    }
    return COURSES[0];
  }

  function stepKey(cid, idx) {
    return cid + ':' + idx;
  }

  function isSolved(cid, idx) {
    return !!saved.solved[stepKey(cid, idx)];
  }

  function isCourseComplete(course) {
    for (var i = 0; i < course.steps.length; i++) {
      if (!isSolved(course.id, i)) return false;
    }
    return true;
  }

  function unlockedMaxStep(course) {
    var m = 0;
    for (var i = 0; i < course.steps.length; i++) {
      if (isSolved(course.id, i)) m = Math.min(course.steps.length - 1, i + 1);
      else break;
    }
    return m;
  }

  function selectCourse(cid, startStep) {
    var c = getCourse(cid);
    state.courseId = c.id;
    state.stepIdx = (typeof startStep === 'number' && startStep >= 0 && startStep < c.steps.length) ? startStep : 0;
    state.inputVal = '';
    state.showHint = false;
    state.feedback = null;
    state.showComplete = false;
    state.showMitm = false;
    renderBody();
  }

  function goToStep(idx) {
    var c = getCourse(state.courseId);
    if (idx < 0 || idx >= c.steps.length) return;
    state.stepIdx = idx;
    state.inputVal = isSolved(c.id, idx) ? c.steps[idx].answer : '';
    state.showHint = false;
    state.feedback = isSolved(c.id, idx) ? { ok: true, text: c.steps[idx].okMsg } : null;
    state.showComplete = false;
    renderBody();
  }

  /* =========================================================================
   * UI 렌더링 (1단계 = 1빈칸)
   * ========================================================================= */
  var modalEl = null;
  var bodyEl = null;
  var tabEls = {};

  function syncCourseTabs() {
    COURSES.forEach(function (c) {
      var btn = tabEls[c.id];
      if (!btn) return;
      var active = c.id === state.courseId;
      var done = isCourseComplete(c);
      btn.classList.toggle('is-active', active);
      btn.classList.toggle('is-done', done);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
      var lvEl = btn.querySelector('.cl-tab-lv');
      if (lvEl) lvEl.textContent = done ? (c.lv + ' ✓') : c.lv;
    });
  }

  function renderMitmPanel() {
    var box = el('div', 'cl-mitm-box');
    box.appendChild(el('div', 'cl-step-title', '🕵️ Trudy 중간자(MITM) 공격 한 컷 체험'));
    var row = el('div', 'cl-mitm-row');
    row.appendChild(el('div', 'cl-mitm-node', '👩‍💻 Alice\n열쇠 4 (Trudy와 공유)'));
    row.appendChild(el('div', 'cl-mitm-arr', '◀ 가로챔 ▶'));
    row.appendChild(el('div', 'cl-mitm-node is-trudy', '🕵️ Trudy (비밀 1)\n양쪽 대화 모두 해독!'));
    row.appendChild(el('div', 'cl-mitm-arr', '◀ 가로챔 ▶'));
    row.appendChild(el('div', 'cl-mitm-node', '👨‍💻 Bob\n열쇠 3 (Trudy와 공유)'));
    box.appendChild(row);
    box.appendChild(el('div', 'cl-mitm-note',
      'Diffie-Hellman은 상대가 진짜 Bob인지 확인(인증)하는 기능이 없어서, Trudy가 중간에 끼어들어 양쪽과 따로 열쇠를 맺을 수 있어요. 그래서 실무에서는 인증서·전자서명과 함께 사용합니다.'));
    return box;
  }

  function renderBody() {
    if (!bodyEl) return;
    syncCourseTabs();
    clear(bodyEl);

    var course = getCourse(state.courseId);
    var total = course.steps.length;
    var step = course.steps[state.stepIdx];
    var solvedNow = isSolved(course.id, state.stepIdx);
    var solvedCount = 0;
    for (var i = 0; i < total; i++) {
      if (isSolved(course.id, i)) solvedCount++;
    }

    // 1) 상단 진행바 (Step X / N)
    var progWrap = el('div', 'cl-prog-wrap');
    var progTop = el('div', 'cl-prog-top');
    var pillTxt = state.showComplete
      ? ('✓ ' + course.lv + ' 완주 (' + total + '/' + total + ')')
      : ('Step ' + (state.stepIdx + 1) + ' / ' + total);
    var pill = el('span', 'cl-step-pill' + (state.showComplete ? ' is-done' : ''), pillTxt);
    progTop.appendChild(pill);

    var dots = el('div', 'cl-step-dots');
    var maxOpen = unlockedMaxStep(course);
    course.steps.forEach(function (st, idx) {
      var dSolved = isSolved(course.id, idx);
      var dBtn = el('button', 'cl-dot-btn' + (dSolved ? ' is-solved' : '') + (!state.showComplete && idx === state.stepIdx ? ' is-now' : ''), dSolved ? '✓' : String(idx + 1));
      dBtn.type = 'button';
      dBtn.disabled = idx > maxOpen && !dSolved;
      dBtn.setAttribute('aria-label', 'Step ' + (idx + 1));
      dBtn.addEventListener('click', function () { goToStep(idx); });
      dots.appendChild(dBtn);
    });
    progTop.appendChild(dots);
    progWrap.appendChild(progTop);

    var track = el('div', 'cl-prog-track');
    var fill = el('div', 'cl-prog-fill');
    var pct = state.showComplete ? 100 : Math.round(((solvedCount > state.stepIdx ? solvedCount : state.stepIdx) / total) * 100);
    if (!state.showComplete && solvedNow && state.stepIdx === total - 1) pct = 100;
    fill.style.width = Math.max(12, pct) + '%';
    track.appendChild(fill);
    progWrap.appendChild(track);
    bodyEl.appendChild(progWrap);

    // 2) 이전 완료 단계 1줄 누적 요약
    var recapWrap = el('div', 'cl-recap');
    for (var ri = 0; ri < total; ri++) {
      if (isSolved(course.id, ri) && (state.showComplete || ri < state.stepIdx)) {
        recapWrap.appendChild(el('span', 'cl-recap-chip', '✓ Step ' + (ri + 1) + ': ' + course.steps[ri].recap));
      }
    }
    if (recapWrap.children.length) bodyEl.appendChild(recapWrap);

    // 3) 코스 완주 화면
    if (state.showComplete) {
      var comp = el('div', 'cl-complete-card');
      comp.appendChild(el('div', 'cl-complete-title', course.completeTitle));
      comp.appendChild(el('div', 'cl-complete-desc', course.completeDesc));

      var cActs = el('div', 'cl-actions');
      if (course.hasMitm) {
        var mitmBtn = el('button', 'cl-btn-hint', state.showMitm ? '🕵️ MITM 체험 접기' : '🕵️ Trudy MITM 한 컷 체험');
        mitmBtn.type = 'button';
        mitmBtn.setAttribute('data-cl-mitm', '1');
        mitmBtn.addEventListener('click', function () {
          state.showMitm = !state.showMitm;
          renderBody();
        });
        cActs.appendChild(mitmBtn);
      }

      var nextC = getCourse(course.nextCourse);
      var nextBtn = el('button', 'cl-btn-primary is-next', '다음 코스 (' + nextC.lv + ' ' + nextC.name + ') →');
      nextBtn.type = 'button';
      nextBtn.setAttribute('data-cl-next-course', nextC.id);
      nextBtn.addEventListener('click', function () { selectCourse(nextC.id, 0); });
      cActs.appendChild(nextBtn);

      var replayBtn = el('button', 'cl-btn-skip', '처음부터 다시 풀기');
      replayBtn.type = 'button';
      replayBtn.addEventListener('click', function () {
        for (var j = 0; j < course.steps.length; j++) delete saved.solved[stepKey(course.id, j)];
        persist();
        selectCourse(course.id, 0);
      });
      cActs.appendChild(replayBtn);

      comp.appendChild(cActs);
      if (course.hasMitm && state.showMitm) {
        comp.appendChild(renderMitmPanel());
      }
      bodyEl.appendChild(comp);
      return;
    }

    // 4) 현재 1단계 집중 카드
    var card = el('div', 'cl-stage-card');

    if (step.actors && step.actors.length) {
      var aStrip = el('div', 'cl-actor-strip');
      step.actors.forEach(function (a) {
        aStrip.appendChild(el('span', 'cl-actor-tag' + (a.cls ? ' ' + a.cls : ''), a.text));
      });
      card.appendChild(aStrip);
    }

    if (step.trudyBubble) {
      card.appendChild(el('div', 'cl-trudy-bubble', step.trudyBubble));
    }

    card.appendChild(el('div', 'cl-step-title', step.title));
    card.appendChild(el('div', 'cl-step-prompt', step.prompt));

    if (step.renderVisual) {
      var vis = el('div', 'cl-visual');
      vis.appendChild(step.renderVisual());
      card.appendChild(vis);
    }

    // 핵심 수식 + 빈칸 1개
    var fBox = el('div', 'cl-formula-box');
    var fMain = el('div', 'cl-formula-main');
    if (step.formulaBefore) fMain.appendChild(el('span', '', step.formulaBefore));

    var inp = el('input', 'cl-blank-input' + (state.feedback ? (state.feedback.ok ? ' is-ok' : ' is-ng') : ''));
    inp.type = 'text';
    inp.setAttribute('inputmode', 'numeric');
    inp.setAttribute('autocomplete', 'off');
    inp.setAttribute('aria-label', '정답 입력 빈칸');
    inp.setAttribute('data-cl-blank', '1');
    inp.placeholder = '?';
    inp.value = state.inputVal;
    inp.addEventListener('input', function () {
      state.inputVal = inp.value.trim();
    });
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (state.feedback && state.feedback.ok) advanceStep();
        else checkAnswer(inp.value);
      }
    });
    fMain.appendChild(inp);
    if (step.formulaAfter) fMain.appendChild(el('span', '', step.formulaAfter));
    fBox.appendChild(fMain);

    if (step.symbolNote) {
      fBox.appendChild(el('div', 'cl-formula-sym', step.symbolNote));
    }
    card.appendChild(fBox);

    // 빠른 선택지 버튼 3개
    var chWrap = el('div', 'cl-choices-wrap');
    chWrap.appendChild(el('div', 'cl-choices-lbl', '직접 숫자를 입력하거나 아래 빠른 선택지를 눌러 보세요'));
    var chRow = el('div', 'cl-choices');
    step.choices.forEach(function (val) {
      var cCls = 'cl-choice-btn';
      if (state.feedback && state.inputVal === val) {
        cCls += state.feedback.ok ? ' is-ok' : ' is-ng';
      }
      var cb = el('button', cCls, val);
      cb.type = 'button';
      cb.setAttribute('data-cl-choice', val);
      cb.addEventListener('click', function () {
        state.inputVal = val;
        checkAnswer(val);
      });
      chRow.appendChild(cb);
    });
    chWrap.appendChild(chRow);
    card.appendChild(chWrap);

    // 액션 버튼 행: 확인/다음 + 💡 힌트 + 정답 채우고 다음 →
    var acts = el('div', 'cl-actions');

    if (state.feedback && state.feedback.ok) {
      var isLast = state.stepIdx === total - 1;
      var advBtn = el('button', 'cl-btn-primary is-next', isLast ? '🎉 결과 확인하기 →' : ('다음 단계 (Step ' + (state.stepIdx + 2) + '/' + total + ') →'));
      advBtn.type = 'button';
      advBtn.setAttribute('data-cl-next', '1');
      advBtn.addEventListener('click', advanceStep);
      acts.appendChild(advBtn);
    } else {
      var chkBtn = el('button', 'cl-btn-primary', '확인하기');
      chkBtn.type = 'button';
      chkBtn.setAttribute('data-cl-check', '1');
      chkBtn.addEventListener('click', function () { checkAnswer(inp.value); });
      acts.appendChild(chkBtn);
    }

    var hintBtn = el('button', 'cl-btn-hint', state.showHint ? '힌트 숨기기' : '힌트 보기');
    hintBtn.type = 'button';
    hintBtn.setAttribute('data-cl-hint', '1');
    hintBtn.addEventListener('click', function () {
      state.showHint = !state.showHint;
      renderBody();
    });
    acts.appendChild(hintBtn);

    if (!(state.feedback && state.feedback.ok)) {
      var fillBtn = el('button', 'cl-btn-skip', '건너뛰기 · 정답 보기 →');
      fillBtn.type = 'button';
      fillBtn.setAttribute('data-cl-fill-next', '1');
      fillBtn.addEventListener('click', fillAndNext);
      acts.appendChild(fillBtn);
    }
    card.appendChild(acts);

    if (state.showHint) {
      card.appendChild(el('div', 'cl-hint-box', '💡 힌트: ' + step.hint));
    }

    if (state.feedback) {
      card.appendChild(el('div', 'cl-fb ' + (state.feedback.ok ? 'is-ok' : 'is-ng'), state.feedback.text));
    }

    bodyEl.appendChild(card);
  }

  function checkAnswer(rawVal) {
    var course = getCourse(state.courseId);
    var step = course.steps[state.stepIdx];
    var clean = String(rawVal || '').trim();
    state.inputVal = clean;
    if (!clean) {
      state.feedback = { ok: false, text: '빈칸에 숫자를 입력하거나 위 선택지 3개 중 하나를 눌러 보세요!' };
      renderBody();
      return;
    }
    if (clean === step.answer) {
      saved.solved[stepKey(course.id, state.stepIdx)] = 1;
      persist();
      state.feedback = { ok: true, text: '✓ ' + step.okMsg };
    } else {
      state.feedback = { ok: false, text: '아직 아니에요! 💡 힌트 버튼을 눌러 초등 산수 풀이를 보거나 다른 선택지를 눌러 보세요.' };
    }
    renderBody();
  }

  function advanceStep() {
    var course = getCourse(state.courseId);
    if (state.stepIdx < course.steps.length - 1) {
      goToStep(state.stepIdx + 1);
    } else {
      state.showComplete = true;
      renderBody();
    }
    if (bodyEl) bodyEl.scrollTop = 0;
  }

  function fillAndNext() {
    var course = getCourse(state.courseId);
    var step = course.steps[state.stepIdx];
    saved.solved[stepKey(course.id, state.stepIdx)] = 1;
    persist();
    state.inputVal = step.answer;
    advanceStep();
  }

  /* =========================================================================
   * 모달 셸 및 진입 동선 마운트 (StudyCryptoLab.open 호환)
   * ========================================================================= */
  function ensureModal() {
    if (modalEl) return modalEl;
    modalEl = el('div', '');
    modalEl.id = 'cl-modal';
    modalEl.hidden = true;
    modalEl.setAttribute('role', 'dialog');
    modalEl.setAttribute('aria-modal', 'true');
    modalEl.setAttribute('aria-label', '단계별 암호 계산 튜터');

    modalEl.addEventListener('click', function (e) {
      if (e.target === modalEl) closeLab();
    });

    var dialog = el('div', 'cl-dialog');

    var head = el('div', 'cl-head');
    var hl = el('div', 'cl-head-left');
    var hTitle = el('div', 'cl-head-title', '단계별 암호 계산 튜터');
    hTitle.setAttribute('role', 'heading');
    hTitle.setAttribute('aria-level', '2');
    hl.appendChild(hTitle);
    hl.appendChild(el('div', 'cl-head-sub', '한 번에 딱 1단계 · 빈칸 1개씩, 쉬운 한글 힌트로 끝까지 완주해요.'));
    var closeBtn = el('button', 'cl-close-btn', '✕ 닫기');
    closeBtn.type = 'button';
    closeBtn.addEventListener('click', closeLab);
    head.appendChild(hl);
    head.appendChild(closeBtn);
    dialog.appendChild(head);

    var tabs = el('div', 'cl-tabs');
    tabs.setAttribute('role', 'tablist');
    COURSES.forEach(function (c) {
      var b = el('button', 'cl-tab');
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.setAttribute('data-cl-course', c.id);
      b.appendChild(el('span', 'cl-tab-lv', c.lv));
      b.appendChild(el('span', 'cl-tab-name', c.name));
      b.addEventListener('click', function () {
        selectCourse(c.id, 0);
        if (bodyEl) bodyEl.scrollTop = 0;
      });
      tabEls[c.id] = b;
      tabs.appendChild(b);
    });
    dialog.appendChild(tabs);

    bodyEl = el('div', 'cl-body');
    dialog.appendChild(bodyEl);
    modalEl.appendChild(dialog);
    doc.body.appendChild(modalEl);
    return modalEl;
  }

  function openLab(tab) {
    ensureModal();
    var key = String(tab || 'lv2').toLowerCase();
    var target = TAB_ALIAS[key] || { course: 'lv2', step: 0 };
    modalEl.hidden = false;
    selectCourse(target.course, target.step);
    if (bodyEl) bodyEl.scrollTop = 0;
  }

  function closeLab() {
    if (modalEl) modalEl.hidden = true;
  }

  function mountHomeEntry() {
    if (doc.getElementById('cl-home-bar')) return;
    var anchor = doc.getElementById('mm-toc-shell') || doc.getElementById('toc');
    if (!anchor || !anchor.parentNode) return;

    var bar = el('div', '');
    bar.id = 'cl-home-bar';
    var info = el('div', 'cl-home-info');
    info.appendChild(el('div', 'cl-home-title', '🧮 단계별 암호 계산 튜터 (1단계 · 1빈칸)'));
    info.appendChild(el('div', 'cl-home-sub', '시계 나머지·GCD · Diffie-Hellman(+MITM) · RSA · XOR·S-Box·키 개수를 한 칸씩 눌러 완주해 보세요.'));
    bar.appendChild(info);

    var acts = el('div', 'cl-home-actions');
    var mainBtn = el('button', 'cl-open-btn', '🧮 1단계씩 계산 체험 시작');
    mainBtn.type = 'button';
    mainBtn.setAttribute('data-open-crypto-lab', 'dh');
    acts.appendChild(mainBtn);
    bar.appendChild(acts);

    anchor.parentNode.insertBefore(bar, anchor);
  }

  function mountPart2Entries() {
    // 각 기술 카드 헤더(.ux-tech-hd / h4) 우측에 슬림 '[🧮 실습하기]' 필 버튼 배치 (하단 별도 줄 제거)
    var cardSpecs = [
      { sec: 'p2-3', kind: 'tech', match: '대칭키 암호',    tab: 'keys', label: '키 개수 공식 1단계씩 실습' },
      { sec: 'p2-4', kind: 'tech', match: '스트림 암호',    tab: 'xor',  label: 'XOR 1단계씩 실습' },
      { sec: 'p2-4', kind: 'tech', match: 'S-Box',          tab: 'sbox', label: 'DES S-Box 1단계씩 실습' },
      { sec: 'p2-5', kind: 'tech', match: 'DES (1977)',     tab: 'sbox', label: 'DES S-Box 1단계씩 실습' },
      { sec: 'p2-7', kind: 'h4',   match: 'RSA',            tab: 'rsa',  label: 'RSA 1단계씩 실습' },
      { sec: 'p2-7', kind: 'tech', match: 'Diffie-Hellman', tab: 'dh',   label: 'Diffie-Hellman 1단계씩 실습' }
    ];
    cardSpecs.forEach(function (sp) {
      var sec = doc.getElementById(sp.sec);
      if (!sec) return;
      var nodes = sec.querySelectorAll(sp.kind === 'h4' ? '.cols > .g > h4' : '.ux-tech > .ux-tech-hd');
      for (var i = 0; i < nodes.length; i++) {
        var hd = nodes[i];
        if (!hd || hd.textContent.indexOf(sp.match) < 0) continue;
        if (hd.querySelector('.cl-hd-pill')) break;
        var pill = el('button', 'cl-hd-pill');
        pill.type = 'button';
        pill.setAttribute('data-open-crypto-lab', sp.tab);
        pill.title = sp.label;
        pill.setAttribute('aria-label', sp.label);
        var ico = svgEl('svg', {
          viewBox: '0 0 24 24', width: 13, height: 13, fill: 'none',
          stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
          'aria-hidden': 'true'
        });
        ico.appendChild(svgEl('polyline', { points: '4 17 10 11 4 5' }));
        ico.appendChild(svgEl('line', { x1: 12, y1: 19, x2: 20, y2: 19 }));
        pill.appendChild(ico);
        pill.appendChild(doc.createTextNode('실습하기'));
        var clozeBtn = hd.querySelector('.ux-cloze-btn');
        if (clozeBtn) hd.insertBefore(pill, clozeBtn);
        else hd.appendChild(pill);
        break;
      }
    });
  }

  var eventsBound = false;
  function bindGlobalEvents() {
    if (eventsBound) return;
    eventsBound = true;
    doc.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('[data-open-crypto-lab]') : null;
      if (!t) return;
      e.preventDefault();
      openLab(t.getAttribute('data-open-crypto-lab') || 'dh');
    });

    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && modalEl && !modalEl.hidden) {
        e.preventDefault();
        e.stopPropagation();
        closeLab();
      }
    }, true);
  }

  var started = false;
  function init() {
    if (started) return;
    started = true;
    // 홈 상단 중복 #cl-home-bar 배너는 마인드맵 헤더 우측 슬림 '🧮 계산 튜터' 버튼으로 통합
    mountPart2Entries();
    bindGlobalEvents();
    var api = {
      version: VERSION,
      open: openLab,
      close: closeLab,
      courses: COURSES.map(function (c) { return c.id; })
    };
    global.StudyCryptoLab = api;
    global.CryptoLab = api;
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
