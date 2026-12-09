/*!
 * crypto-lab.js — Study Island 암호학 계산 실습실 (Alice · Bob · Trudy) (v1.0.0)
 *
 * 설계 원칙
 *  - CSP 100% 준수: innerHTML · eval · new Function · 인라인 핸들러 일절 미사용
 *    (createElement / createElementNS / textContent / addEventListener 만 사용)
 *  - AGENTS.md 가독성 5원칙 + 사내 공유용 중립 표현 원칙 100% 준수
 *  - 5개 인터랙티브 실습 탭 + 작은 숫자 프리셋 + 직접 입력 + 단계별 암산 풀이 + 즉시 채점
 */
(function (global) {
  'use strict';

  var doc = global.document;
  var SVG_NS = 'http://www.w3.org/2000/svg';

  // 실제 DES S1 테이블 (4행 × 16열)
  var DES_S1 = [
    [14, 4, 13, 1, 2, 15, 11, 8, 3, 10, 6, 12, 5, 9, 0, 7],
    [0, 15, 7, 4, 14, 2, 13, 1, 10, 6, 12, 11, 9, 5, 3, 8],
    [4, 1, 14, 8, 13, 6, 2, 11, 15, 12, 9, 7, 3, 10, 5, 0],
    [15, 12, 8, 2, 4, 9, 1, 7, 5, 11, 3, 14, 10, 0, 6, 13]
  ];

  var TABS = [
    { id: 'mod',  label: '① mod · GCD · 역원' },
    { id: 'xor',  label: '② XOR · S-Box' },
    { id: 'dh',   label: '③ Diffie-Hellman' },
    { id: 'rsa',  label: '④ RSA' },
    { id: 'keys', label: '⑤ 키 개수 공식' }
  ];

  // ------------------------------------------------------------------ 수학 유틸 (BigInt 안전 연산)
  function modPos(a, m) {
    if (m <= 0) return 0;
    return ((a % m) + m) % m;
  }

  function gcdSteps(a, b) {
    var x = Math.abs(Math.floor(a));
    var y = Math.abs(Math.floor(b));
    var steps = [];
    if (x === 0 && y === 0) return { gcd: 0, steps: [] };
    if (y === 0) return { gcd: x, steps: [] };
    while (y !== 0) {
      var q = Math.floor(x / y);
      var r = x % y;
      steps.push({ a: x, b: y, q: q, r: r });
      x = y;
      y = r;
    }
    return { gcd: x, steps: steps };
  }

  function gcd(a, b) {
    return gcdSteps(a, b).gcd;
  }

  function modInverse(e, phi) {
    if (phi <= 1) return null;
    var en = modPos(e, phi);
    if (en === 0 || gcd(en, phi) !== 1) return null;
    for (var d = 1; d < phi; d++) {
      if ((en * d) % phi === 1) return d;
    }
    return null;
  }

  function modPow(base, exp, mod) {
    var m = BigInt(mod);
    if (m <= 1n) return 0;
    var b = ((BigInt(base) % m) + m) % m;
    var e = BigInt(exp);
    var res = 1n;
    while (e > 0n) {
      if (e & 1n) res = (res * b) % m;
      e >>= 1n;
      b = (b * b) % m;
    }
    return Number(res);
  }

  function isPrime(n) {
    if (n < 2 || n !== Math.floor(n)) return false;
    if (n % 2 === 0) return n === 2;
    for (var i = 3; i * i <= n; i += 2) {
      if (n % i === 0) return false;
    }
    return true;
  }

  function toBin(n, width) {
    var s = (n >>> 0).toString(2);
    while (s.length < width) s = '0' + s;
    return s;
  }

  function euro(n) {
    var d = Math.abs(Math.floor(n)) % 10;
    return (d === 0 || d === 3 || d === 6) ? '으로' : '로';
  }

  // ------------------------------------------------------------------ DOM / SVG 유틸
  function el(tag, cls, text) {
    var e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = String(text);
    return e;
  }

  function svgEl(tag, attrs, text) {
    var e = doc.createElementNS(SVG_NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        e.setAttribute(k, String(attrs[k]));
      });
    }
    if (text !== undefined && text !== null) e.textContent = String(text);
    return e;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function clampInt(val, min, max, fallback) {
    var n = parseInt(val, 10);
    if (isNaN(n)) return fallback;
    if (n < min) return min;
    if (n > max) return max;
    return n;
  }

  function makeStep(numText, parts) {
    var row = el('div', 'cl-step');
    row.appendChild(el('span', 'cl-step-num', numText));
    var body = el('div');
    parts.forEach(function (p) {
      if (typeof p === 'string') {
        body.appendChild(doc.createTextNode(p));
      } else {
        body.appendChild(el('span', p.cls || 'cl-mono', p.t));
      }
    });
    row.appendChild(body);
    return row;
  }

  function makePresetRow(items, onPick, activeCheck) {
    var bar = el('div', 'cl-presets');
    bar.appendChild(el('span', 'cl-preset-lbl', '프리셋'));
    items.forEach(function (it) {
      var b = el('button', 'cl-chip' + (activeCheck && activeCheck(it) ? ' is-on' : ''), it.label);
      b.type = 'button';
      b.addEventListener('click', function () { onPick(it); });
      bar.appendChild(b);
    });
    return bar;
  }

  function makeNumField(label, value, min, max, onChange, wide) {
    var wrap = el('label', 'cl-field');
    wrap.appendChild(doc.createTextNode(label));
    var inp = el('input', 'cl-num' + (wide ? ' is-wide' : ''));
    inp.type = 'number';
    inp.min = String(min);
    inp.max = String(max);
    inp.value = String(value);
    inp.addEventListener('change', function () {
      var v = clampInt(inp.value, min, max, value);
      inp.value = String(v);
      onChange(v);
    });
    wrap.appendChild(inp);
    return wrap;
  }

  // ------------------------------------------------------------------ 상태
  var state = {
    tab: 'dh',
    mod:  { a: 15, m: 12, ga: 48, gb: 18, ie: 3, iphi: 20, qIdx: 0 },
    xor:  { p: [1, 0, 1, 0], k: [0, 1, 1, 0], s6: [1, 0, 1, 1, 1, 1], qIdx: 0 },
    dh:   { g: 2, p: 5, a: 2, b: 3, t: 1, mitm: false, qIdx: 0 },
    rsa:  { p: 3, q: 11, e: 3, m: 2, qIdx: 0 },
    keys: { n: 5, addK: 1, qIdx: 0 }
  };

  // ==================================================================
  // TAB 1: 시계 나머지(mod) · 유클리드 GCD · 모듈러 역원
  // ==================================================================
  var MOD_QUIZZES = [
    { a: 17, m: 5,  ga: 36, gb: 15, ie: 3, iphi: 10 },
    { a: 25, m: 7,  ga: 48, gb: 18, ie: 3, iphi: 20 },
    { a: 31, m: 12, ga: 56, gb: 21, ie: 4, iphi: 17 },
    { a: 29, m: 6,  ga: 42, gb: 18, ie: 7, iphi: 20 }
  ];

  function buildClockSvg(a, m, rem) {
    var box = el('div', 'cl-svg-box');
    var size = 180;
    var cx = 90, cy = 90, r = 68;
    var svg = svgEl('svg', { viewBox: '0 0 180 180', width: '164', height: '164', 'aria-label': '시계 나머지 도식' });
    svg.appendChild(svgEl('circle', { cx: cx, cy: cy, r: r, fill: '#141926', stroke: '#2d374e', 'stroke-width': '2' }));
    if (m <= 24) {
      for (var i = 0; i < m; i++) {
        var ang = (i / m) * Math.PI * 2 - Math.PI / 2;
        var x = cx + Math.cos(ang) * (r - 14);
        var y = cy + Math.sin(ang) * (r - 14);
        var isHit = i === rem;
        if (isHit) {
          svg.appendChild(svgEl('circle', { cx: x, cy: y, r: 11, fill: 'rgba(240,202,114,0.24)', stroke: '#f0ca72', 'stroke-width': '1.8' }));
        }
        svg.appendChild(svgEl('text', {
          x: x, y: y + 4, 'text-anchor': 'middle',
          fill: isHit ? '#fde68a' : '#8f9db3',
          'font-size': m > 16 ? '9.5' : '11', 'font-weight': isHit ? '800' : '600'
        }, String(i)));
      }
      var hitAng = (rem / m) * Math.PI * 2 - Math.PI / 2;
      svg.appendChild(svgEl('line', {
        x1: cx, y1: cy,
        x2: cx + Math.cos(hitAng) * (r - 27),
        y2: cy + Math.sin(hitAng) * (r - 27),
        stroke: '#38bdf8', 'stroke-width': '2.6', 'stroke-linecap': 'round'
      }));
      svg.appendChild(svgEl('circle', { cx: cx, cy: cy, r: 4, fill: '#38bdf8' }));
    } else {
      svg.appendChild(svgEl('text', { x: cx, y: cy - 6, 'text-anchor': 'middle', fill: '#94a3b8', 'font-size': '11' }, 'mod ' + m));
      svg.appendChild(svgEl('text', { x: cx, y: cy + 16, 'text-anchor': 'middle', fill: '#fde68a', 'font-size': '20', 'font-weight': '800' }, '= ' + rem));
    }
    box.appendChild(svg);
    return box;
  }

  function renderModTab(root) {
    var st = state.mod;

    // 1-1. 시계 나머지
    var c1 = el('div', 'cl-card');
    var hd1 = el('div', 'cl-card-hd');
    hd1.appendChild(el('h5', 'cl-card-title', '1) 시계 나머지 연산 (a mod m)'));
    c1.appendChild(hd1);
    c1.appendChild(el('p', 'cl-card-desc', '숫자가 시계 판(m)을 한 바퀴 넘으면 다시 0부터 돌아오는 나머지 연산입니다.'));
    c1.appendChild(makePresetRow([
      { label: '15 mod 12', a: 15, m: 12 },
      { label: '23 mod 5',  a: 23, m: 5 },
      { label: '56 mod 17', a: 56, m: 17 },
      { label: '200 mod 33', a: 200, m: 33 }
    ], function (p) { st.a = p.a; st.m = p.m; renderActiveTab(); }, function (p) { return st.a === p.a && st.m === p.m; }));

    var inp1 = el('div', 'cl-inputs');
    inp1.appendChild(makeNumField('숫자 a', st.a, 0, 9999, function (v) { st.a = v; renderActiveTab(); }));
    inp1.appendChild(makeNumField('시계 칸수(나눌 수) m', st.m, 2, 200, function (v) { st.m = v; renderActiveTab(); }));
    c1.appendChild(inp1);

    var q = Math.floor(st.a / st.m);
    var rem = modPos(st.a, st.m);
    var s1 = el('div', 'cl-steps');
    s1.appendChild(makeStep('1단계', ['나눗셈 분해: ', { t: st.a + ' ÷ ' + st.m + ' = 몫 ' + q + ', 나머지 ' + rem }]));
    s1.appendChild(makeStep('2단계', ['시계 바늘이 ' + q + '바퀴 돌고 멈춘 칸 (' + st.m + euro(st.m) + ' 나눈 나머지): ', { t: st.a + ' mod ' + st.m + ' = ' + rem }]));
    c1.appendChild(s1);
    c1.appendChild(buildClockSvg(st.a, st.m, rem));
    root.appendChild(c1);

    // 1-2. 유클리드 호제법 GCD
    var c2 = el('div', 'cl-card');
    var hd2 = el('div', 'cl-card-hd');
    hd2.appendChild(el('h5', 'cl-card-title', '2) 유클리드 호제법 — 최대공약수 GCD(a, b)'));
    c2.appendChild(hd2);
    c2.appendChild(el('p', 'cl-card-desc', '큰 수를 작은 수로 나눈 나머지를 반복해, 나머지가 0이 되기 직전 숫자가 최대공약수(GCD)입니다.'));
    c2.appendChild(makePresetRow([
      { label: 'GCD(48, 18)', a: 48, b: 18 },
      { label: 'GCD(56, 21)', a: 56, b: 21 },
      { label: 'GCD(20, 3) 서로소', a: 20, b: 3 },
      { label: 'GCD(1071, 462)', a: 1071, b: 462 }
    ], function (p) { st.ga = p.a; st.gb = p.b; renderActiveTab(); }, function (p) { return st.ga === p.a && st.gb === p.b; }));

    var inp2 = el('div', 'cl-inputs');
    inp2.appendChild(makeNumField('수 a', st.ga, 1, 9999, function (v) { st.ga = v; renderActiveTab(); }));
    inp2.appendChild(makeNumField('수 b', st.gb, 1, 9999, function (v) { st.gb = v; renderActiveTab(); }));
    c2.appendChild(inp2);

    var gr = gcdSteps(st.ga, st.gb);
    var s2 = el('div', 'cl-steps');
    gr.steps.forEach(function (step, i) {
      var tail = step.r === 0 ? '  ← 나머지 0! 직전 수 ' + step.b + ' 확정' : '  → 다음은 GCD(' + step.b + ', ' + step.r + ')';
      s2.appendChild(makeStep(String(i + 1), [{ t: step.a + ' = ' + step.b + ' × ' + step.q + ' + ' + step.r }, tail]));
    });
    c2.appendChild(s2);
    var gBanner = el('div', 'cl-result-banner',
      '결과: GCD(' + st.ga + ', ' + st.gb + ') = ' + gr.gcd +
      (gr.gcd === 1 ? '  (최대공약수가 1이므로 서로소 ✓ — RSA 공개키 e 조건 충족!)' : '  (1보다 크므로 서로소 아님)'));
    c2.appendChild(gBanner);
    root.appendChild(c2);

    // 1-3. 모듈러 역원
    var c3 = el('div', 'cl-card');
    var hd3 = el('div', 'cl-card-hd');
    hd3.appendChild(el('h5', 'cl-card-title', '3) 모듈러 역원 — e × ? 를 φ로 나눈 나머지가 1 되는 수'));
    c3.appendChild(hd3);
    c3.appendChild(el('p', 'cl-card-desc', 'RSA 개인키 d를 구하는 핵심 암산입니다. "시계 칸수(φ)의 배수 + 1" 중 e로 딱 나누어떨어지는 가장 작은 수를 찾습니다.'));
    c3.appendChild(makePresetRow([
      { label: '3×? ≡ 1 (mod 20)', e: 3, phi: 20 },
      { label: '4×? ≡ 1 (mod 17)', e: 4, phi: 17 },
      { label: '7×? ≡ 1 (mod 40)', e: 7, phi: 40 },
      { label: '5×? ≡ 1 (mod 12)', e: 5, phi: 12 }
    ], function (p) { st.ie = p.e; st.iphi = p.phi; renderActiveTab(); }, function (p) { return st.ie === p.e && st.iphi === p.phi; }));

    var inp3 = el('div', 'cl-inputs');
    inp3.appendChild(makeNumField('e', st.ie, 1, 500, function (v) { st.ie = v; renderActiveTab(); }));
    inp3.appendChild(makeNumField('mod φ', st.iphi, 2, 500, function (v) { st.iphi = v; renderActiveTab(); }));
    c3.appendChild(inp3);

    var inv = modInverse(st.ie, st.iphi);
    if (inv === null) {
      c3.appendChild(el('div', 'cl-result-banner is-warn',
        '역원이 존재하지 않습니다: GCD(' + st.ie + ', ' + st.iphi + ') = ' + gcd(st.ie, st.iphi) + ' ≠ 1 (서로소여야 역원 존재)'));
    } else {
      var s3 = el('div', 'cl-steps');
      var kFound = (st.ie * inv - 1) / st.iphi;
      s3.appendChild(makeStep('1단계', ['서로소 확인: ', { t: 'GCD(' + st.ie + ', ' + st.iphi + ') = 1 ✓' }]));
      var trials = [];
      for (var k = 1; k <= Math.min(kFound, 8); k++) {
        var target = st.iphi * k + 1;
        trials.push(target + (target % st.ie === 0 ? ' (÷' + st.ie + '=' + (target / st.ie) + ' ✓)' : ' (X)'));
      }
      if (kFound > 8) trials.push('... → ' + (st.iphi * kFound + 1) + ' (÷' + st.ie + '=' + inv + ' ✓)');
      s3.appendChild(makeStep('2단계', ['시계 칸수 배수 + 1 중 ' + st.ie + '의 배수 찾기: ', { t: trials.join(' · ') }]));
      s3.appendChild(makeStep('3단계', [
        '검산 (' + st.iphi + euro(st.iphi) + ' 나눈 나머지가 1인지 확인): ',
        { t: st.ie + ' × ' + inv + ' = ' + (st.ie * inv) + ' = ' + st.iphi + ' × ' + kFound + ' + 1' },
        ' (' + st.iphi + euro(st.iphi) + ' 나눈 나머지 1 ✓)'
      ]));
      c3.appendChild(s3);
      c3.appendChild(el('div', 'cl-result-banner is-gold', '정답 역원: d = ' + inv + ' (' + st.ie + ' × ' + inv + '을 ' + st.iphi + euro(st.iphi) + ' 나눈 나머지 = 1)'));
    }
    root.appendChild(c3);

    // 1-4. 직접 풀어보기
    var qz = MOD_QUIZZES[st.qIdx % MOD_QUIZZES.length];
    var ansMod = modPos(qz.a, qz.m);
    var ansGcd = gcd(qz.ga, qz.gb);
    var ansInv = modInverse(qz.ie, qz.iphi);

    var qBox = el('div', 'cl-quiz');
    var qHd = el('div', 'cl-quiz-hd');
    qHd.appendChild(el('span', 'cl-quiz-title', '✏️ 직접 풀어보기 (즉시 채점)'));
    var nextBtn = el('button', 'cl-btn-ghost', '다른 숫자 보기');
    nextBtn.type = 'button';
    nextBtn.addEventListener('click', function () { st.qIdx = (st.qIdx + 1) % MOD_QUIZZES.length; renderActiveTab(); });
    qHd.appendChild(nextBtn);
    qBox.appendChild(qHd);

    qBox.appendChild(el('div', 'cl-quiz-prompt',
      '① ' + qz.a + ' mod ' + qz.m + ' = ?   |   ② GCD(' + qz.ga + ', ' + qz.gb + ') = ?   |   ③ ' + qz.ie + ' × ? ≡ 1 (mod ' + qz.iphi + ')'));

    var qf = el('div', 'cl-quiz-fields');
    var i1 = el('input', 'cl-quiz-input'); i1.type = 'number'; i1.placeholder = '① mod'; i1.setAttribute('data-q', 'mod');
    var i2 = el('input', 'cl-quiz-input'); i2.type = 'number'; i2.placeholder = '② GCD'; i2.setAttribute('data-q', 'gcd');
    var i3 = el('input', 'cl-quiz-input'); i3.type = 'number'; i3.placeholder = '③ 역원'; i3.setAttribute('data-q', 'inv');
    qf.appendChild(i1); qf.appendChild(i2); qf.appendChild(i3);
    qBox.appendChild(qf);

    var fb = el('div', 'cl-fb');
    var chkBtn = el('button', 'cl-btn-primary', '채점하기');
    chkBtn.type = 'button';
    chkBtn.addEventListener('click', function () {
      var r1 = parseInt(i1.value, 10) === ansMod;
      var r2 = parseInt(i2.value, 10) === ansGcd;
      var r3 = parseInt(i3.value, 10) === ansInv;
      i1.className = 'cl-quiz-input ' + (r1 ? 'is-ok' : 'is-ng');
      i2.className = 'cl-quiz-input ' + (r2 ? 'is-ok' : 'is-ng');
      i3.className = 'cl-quiz-input ' + (r3 ? 'is-ok' : 'is-ng');
      if (r1 && r2 && r3) {
        fb.className = 'cl-fb is-ok';
        fb.textContent = '완벽합니다! ① ' + ansMod + ' · ② ' + ansGcd + ' · ③ ' + ansInv + ' 모두 정답입니다 ✓';
      } else {
        fb.className = 'cl-fb is-ng';
        fb.textContent = '다시 확인해 보세요 — 정답: ① ' + ansMod + ' · ② ' + ansGcd + ' · ③ ' + ansInv;
      }
    });
    var btnRow = el('div', 'cl-btn-row');
    btnRow.appendChild(chkBtn);
    qBox.appendChild(btnRow);
    qBox.appendChild(fb);
    root.appendChild(qBox);
  }

  // ==================================================================
  // TAB 2: XOR (4비트 토글) & DES S-Box (6비트 → 4비트)
  // ==================================================================
  var XOR_QUIZZES = [
    { p: '1100', k: '1010', s6: '101111' },
    { p: '1011', k: '0110', s6: '011010' },
    { p: '0110', k: '1111', s6: '100001' }
  ];

  function renderXorTab(root) {
    var st = state.xor;

    // 2-1. 4비트 XOR 토글
    var c1 = el('div', 'cl-card');
    var hd1 = el('div', 'cl-card-hd');
    hd1.appendChild(el('h5', 'cl-card-title', '1) 4비트 XOR 토글 — P ⊕ K = C, C ⊕ K = P 원문 복원'));
    c1.appendChild(hd1);
    c1.appendChild(el('p', 'cl-card-desc', '각 비트를 클릭해 0/1을 바꿔 보세요. 두 비트가 같으면 0, 다르면 1이며 같은 키로 한 번 더 XOR하면 원문이 그대로 돌아옵니다.'));
    c1.appendChild(makePresetRow([
      { label: '1010 ⊕ 0110', p: [1, 0, 1, 0], k: [0, 1, 1, 0] },
      { label: '1101 ⊕ 1011', p: [1, 1, 0, 1], k: [1, 0, 1, 1] },
      { label: '0101 ⊕ 1111 (반전)', p: [0, 1, 0, 1], k: [1, 1, 1, 1] }
    ], function (pr) { st.p = pr.p.slice(); st.k = pr.k.slice(); renderActiveTab(); }));

    var cBits = st.p.map(function (b, i) { return b ^ st.k[i]; });
    var rBits = cBits.map(function (b, i) { return b ^ st.k[i]; });

    function makeToggleRow(label, arr) {
      var row = el('div', 'cl-bit-row');
      row.appendChild(el('span', 'cl-bit-lbl', label));
      var wrap = el('div', 'cl-bits');
      arr.forEach(function (bit, idx) {
        var b = el('button', 'cl-bit-btn' + (bit ? ' is-1' : ''), String(bit));
        b.type = 'button';
        b.setAttribute('aria-label', label + ' 비트 ' + (idx + 1));
        b.addEventListener('click', function () {
          arr[idx] = arr[idx] ? 0 : 1;
          renderActiveTab();
        });
        wrap.appendChild(b);
      });
      row.appendChild(wrap);
      return row;
    }

    function makeOutRow(label, arr, okStyle) {
      var row = el('div', 'cl-bit-row');
      row.appendChild(el('span', 'cl-bit-lbl', label));
      var wrap = el('div', 'cl-bits');
      arr.forEach(function (bit) {
        wrap.appendChild(el('span', 'cl-bit-out' + (okStyle ? ' is-ok' : ''), String(bit)));
      });
      row.appendChild(wrap);
      return row;
    }

    c1.appendChild(makeToggleRow('평문 P', st.p));
    c1.appendChild(makeToggleRow('비밀키 K', st.k));
    c1.appendChild(makeOutRow('암호문 C', cBits, false));
    c1.appendChild(makeOutRow('복호 C⊕K', rBits, true));
    c1.appendChild(el('div', 'cl-result-banner',
      '암호화: ' + st.p.join('') + ' ⊕ ' + st.k.join('') + ' = ' + cBits.join('') +
      '   →   복호화: ' + cBits.join('') + ' ⊕ ' + st.k.join('') + ' = ' + rBits.join('') + ' (원문 P와 100% 일치 ✓)'));
    root.appendChild(c1);

    // 2-2. DES S-Box 6비트 → 4비트
    var c2 = el('div', 'cl-card');
    var hd2 = el('div', 'cl-card-hd');
    hd2.appendChild(el('h5', 'cl-card-title', '2) DES S-Box (6비트 → 4비트 비선형 치환)'));
    c2.appendChild(hd2);
    c2.appendChild(el('p', 'cl-card-desc', '양 끝 2비트(골드)로 행(0~3)을, 가운데 4비트(블루)로 열(0~15)을 선택해 DES S1 표에서 4비트 출력을 읽습니다.'));
    c2.appendChild(makePresetRow([
      { label: '1 0111 1 (기본)', bits: [1, 0, 1, 1, 1, 1] },
      { label: '0 1101 0', bits: [0, 1, 1, 0, 1, 0] },
      { label: '1 0000 1', bits: [1, 0, 0, 0, 0, 1] }
    ], function (pr) { st.s6 = pr.bits.slice(); renderActiveTab(); }, function (pr) { return pr.bits.join('') === st.s6.join(''); }));

    var sRow = el('div', 'cl-bit-row');
    sRow.appendChild(el('span', 'cl-bit-lbl', '6비트 입력'));
    var sWrap = el('div', 'cl-bits');
    st.s6.forEach(function (bit, idx) {
      var isOuter = idx === 0 || idx === 5;
      var b = el('button', 'cl-bit-btn ' + (isOuter ? 'is-row' : 'is-col'), String(bit));
      b.type = 'button';
      b.title = isOuter ? '양 끝 비트 (행 결정)' : '가운데 비트 (열 결정)';
      b.addEventListener('click', function () {
        st.s6[idx] = st.s6[idx] ? 0 : 1;
        renderActiveTab();
      });
      sWrap.appendChild(b);
    });
    sRow.appendChild(sWrap);
    c2.appendChild(sRow);

    var rowBin = '' + st.s6[0] + st.s6[5];
    var colBin = '' + st.s6[1] + st.s6[2] + st.s6[3] + st.s6[4];
    var rowVal = parseInt(rowBin, 2);
    var colVal = parseInt(colBin, 2);
    var outDec = DES_S1[rowVal][colVal];
    var outBin = toBin(outDec, 4);

    var sSteps = el('div', 'cl-steps');
    sSteps.appendChild(makeStep('행', ['양 끝 2비트(b₁·b₆) = ', { t: rowBin + '₂ = ' + rowVal + '행' }]));
    sSteps.appendChild(makeStep('열', ['가운데 4비트(b₂~b₅) = ', { t: colBin + '₂ = ' + colVal + '열' }]));
    sSteps.appendChild(makeStep('출력', ['DES S1[' + rowVal + '][' + colVal + '] = ', { t: outDec + ' → 4비트 ' + outBin + '₂' }]));
    c2.appendChild(sSteps);

    // DES S1 4x16 테이블
    var tWrap = el('div', 'cl-sbox-wrap');
    var tbl = el('table', 'cl-sbox-tbl');
    var htr = el('tr');
    htr.appendChild(el('th', '', '행\\열'));
    for (var col = 0; col < 16; col++) {
      htr.appendChild(el('th', col === colVal ? 'is-col-hi' : '', String(col)));
    }
    tbl.appendChild(htr);
    for (var r = 0; r < 4; r++) {
      var tr = el('tr');
      tr.appendChild(el('th', r === rowVal ? 'is-row-hi' : '', String(r)));
      for (var c = 0; c < 16; c++) {
        var cls = '';
        if (r === rowVal && c === colVal) cls = 'is-hit';
        else if (r === rowVal) cls = 'is-row-hi';
        else if (c === colVal) cls = 'is-col-hi';
        tr.appendChild(el('td', cls, String(DES_S1[r][c])));
      }
      tbl.appendChild(tr);
    }
    tWrap.appendChild(tbl);
    c2.appendChild(tWrap);
    root.appendChild(c2);

    // 2-3. 직접 풀어보기
    var qz = XOR_QUIZZES[st.qIdx % XOR_QUIZZES.length];
    var ansXor = '';
    for (var j = 0; j < 4; j++) ansXor += (qz.p[j] === qz.k[j] ? '0' : '1');
    var ansRow = parseInt(qz.s6[0] + qz.s6[5], 2);
    var ansCol = parseInt(qz.s6.slice(1, 5), 2);

    var qBox = el('div', 'cl-quiz');
    var qHd = el('div', 'cl-quiz-hd');
    qHd.appendChild(el('span', 'cl-quiz-title', '✏️ 직접 풀어보기 (즉시 채점)'));
    var nextBtn = el('button', 'cl-btn-ghost', '다른 숫자 보기');
    nextBtn.type = 'button';
    nextBtn.addEventListener('click', function () { st.qIdx = (st.qIdx + 1) % XOR_QUIZZES.length; renderActiveTab(); });
    qHd.appendChild(nextBtn);
    qBox.appendChild(qHd);

    qBox.appendChild(el('div', 'cl-quiz-prompt',
      '① XOR: ' + qz.p + ' ⊕ ' + qz.k + ' = ? (4비트)   |   ② S-Box 입력 "' + qz.s6[0] + ' ' + qz.s6.slice(1, 5) + ' ' + qz.s6[5] + '" 의 행·열 번호는?'));

    var qf = el('div', 'cl-quiz-fields');
    var ix = el('input', 'cl-quiz-input'); ix.type = 'text'; ix.maxLength = 4; ix.placeholder = '① 4비트'; ix.setAttribute('data-q', 'xor');
    var ir = el('input', 'cl-quiz-input'); ir.type = 'number'; ir.placeholder = '② 행(0~3)'; ir.setAttribute('data-q', 'srow');
    var ic = el('input', 'cl-quiz-input'); ic.type = 'number'; ic.placeholder = '② 열(0~15)'; ic.setAttribute('data-q', 'scol');
    qf.appendChild(ix); qf.appendChild(ir); qf.appendChild(ic);
    qBox.appendChild(qf);

    var fb = el('div', 'cl-fb');
    var chkBtn = el('button', 'cl-btn-primary', '채점하기');
    chkBtn.type = 'button';
    chkBtn.addEventListener('click', function () {
      var r1 = ix.value.trim() === ansXor;
      var r2 = parseInt(ir.value, 10) === ansRow;
      var r3 = parseInt(ic.value, 10) === ansCol;
      ix.className = 'cl-quiz-input ' + (r1 ? 'is-ok' : 'is-ng');
      ir.className = 'cl-quiz-input ' + (r2 ? 'is-ok' : 'is-ng');
      ic.className = 'cl-quiz-input ' + (r3 ? 'is-ok' : 'is-ng');
      if (r1 && r2 && r3) {
        fb.className = 'cl-fb is-ok';
        fb.textContent = '정답입니다! XOR = ' + ansXor + ', S-Box = ' + ansRow + '행 ' + ansCol + '열 ✓';
      } else {
        fb.className = 'cl-fb is-ng';
        fb.textContent = '다시 확인해 보세요 — 정답: XOR = ' + ansXor + ', 행 = ' + ansRow + ', 열 = ' + ansCol;
      }
    });
    var btnRow = el('div', 'cl-btn-row');
    btnRow.appendChild(chkBtn);
    qBox.appendChild(btnRow);
    qBox.appendChild(fb);
    root.appendChild(qBox);
  }

  // ==================================================================
  // TAB 3: Diffie-Hellman (Alice · Bob · Trudy + MITM 시뮬레이션)
  // ==================================================================
  var DH_QUIZZES = [
    { g: 2, p: 5,  a: 2, b: 3 },
    { g: 3, p: 7,  a: 2, b: 4 },
    { g: 5, p: 23, a: 6, b: 4 }
  ];

  function renderDhTab(root) {
    var st = state.dh;
    var c1 = el('div', 'cl-card');
    var hd1 = el('div', 'cl-card-hd');
    hd1.appendChild(el('h5', 'cl-card-title', 'Diffie-Hellman 키 교환 시뮬레이터 (Alice · Bob · Trudy)'));
    c1.appendChild(hd1);

    // 정상 교환 vs Trudy MITM 토글
    var modeBar = el('div', 'cl-mode-bar');
    var btnNorm = el('button', 'cl-mode-btn' + (!st.mitm ? ' is-on' : ''), '🛡️ 정상 교환 (도청만 존재)');
    btnNorm.type = 'button';
    btnNorm.setAttribute('data-dh-mode', 'normal');
    btnNorm.addEventListener('click', function () { st.mitm = false; renderActiveTab(); });
    var btnMitm = el('button', 'cl-mode-btn is-danger' + (st.mitm ? ' is-on' : ''), '🕵️ Trudy 중간자 공격 (MITM)');
    btnMitm.type = 'button';
    btnMitm.setAttribute('data-dh-mode', 'mitm');
    btnMitm.addEventListener('click', function () { st.mitm = true; renderActiveTab(); });
    modeBar.appendChild(btnNorm);
    modeBar.appendChild(btnMitm);
    c1.appendChild(modeBar);

    c1.appendChild(makePresetRow([
      { label: '기본 암산 (g=2, p=5, a=2, b=3)', g: 2, p: 5, a: 2, b: 3, t: 1 },
      { label: '중간 (g=3, p=7, a=2, b=4)',      g: 3, p: 7, a: 2, b: 4, t: 3 },
      { label: '표준 예시 (g=5, p=23, a=6, b=4)', g: 5, p: 23, a: 6, b: 4, t: 3 }
    ], function (pr) {
      st.g = pr.g; st.p = pr.p; st.a = pr.a; st.b = pr.b; st.t = pr.t;
      renderActiveTab();
    }, function (pr) { return st.g === pr.g && st.p === pr.p && st.a === pr.a && st.b === pr.b; }));

    var inps = el('div', 'cl-inputs');
    inps.appendChild(makeNumField('공개 밑수 g', st.g, 2, 100, function (v) { st.g = v; renderActiveTab(); }));
    inps.appendChild(makeNumField('시계 칸수(나눌 소수) p', st.p, 3, 500, function (v) { st.p = v; renderActiveTab(); }));
    inps.appendChild(makeNumField('Alice 비밀 a', st.a, 1, 50, function (v) { st.a = v; renderActiveTab(); }));
    inps.appendChild(makeNumField('Bob 비밀 b', st.b, 1, 50, function (v) { st.b = v; renderActiveTab(); }));
    if (st.mitm) {
      inps.appendChild(makeNumField('Trudy 비밀 t', st.t, 1, 50, function (v) { st.t = v; renderActiveTab(); }));
    }
    c1.appendChild(inps);

    var A = modPow(st.g, st.a, st.p);
    var B = modPow(st.g, st.b, st.p);
    var T = modPow(st.g, st.t, st.p);

    var trio = el('div', 'cl-trio');

    // Alice
    var alice = el('div', 'cl-actor is-alice');
    alice.appendChild(el('span', 'cl-role is-alice', 'Alice (송신자)'));
    alice.appendChild(el('div', 'cl-actor-line', '1단계 · 비밀 선택: a = ' + st.a + ' (외부 비공개)'));
    alice.appendChild(el('div', 'cl-actor-line', '2단계 · 1차 계산·전송: ' + st.g + '^' + st.a + '을 ' + st.p + euro(st.p) + ' 나눈 나머지 A = ' + A));
    if (!st.mitm) {
      var sA = modPow(B, st.a, st.p);
      alice.appendChild(el('div', 'cl-actor-line', '3단계 · Bob에게 받은 숫자: B = ' + B));
      alice.appendChild(el('div', 'cl-actor-line', '4단계 · 내 비밀 한 번 더 곱하기: ' + B + '^' + st.a + '을 ' + st.p + euro(st.p) + ' 나눈 나머지 = ' + sA));
    } else {
      var kAT = modPow(T, st.a, st.p);
      alice.appendChild(el('div', 'cl-actor-line', '3단계 · 받은 숫자(실제는 Trudy 위조값): T = ' + T));
      alice.appendChild(el('div', 'cl-actor-line', '4단계 · 계산 키(Alice↔Trudy): ' + T + '^' + st.a + '을 ' + st.p + euro(st.p) + ' 나눈 나머지 = ' + kAT));
    }
    trio.appendChild(alice);

    // Trudy
    var trudy = el('div', 'cl-actor is-trudy');
    trudy.appendChild(el('span', 'cl-role is-trudy', st.mitm ? 'Trudy (중간자 공격 중!)' : 'Trudy (도청자)'));
    trudy.appendChild(el('div', 'cl-actor-line', '공개 규칙 확인: 밑수 g = ' + st.g + ', 시계 칸수 p = ' + st.p));
    trudy.appendChild(el('div', 'cl-actor-line', '전선 도청 값: A = ' + A + ', B = ' + B));
    if (!st.mitm) {
      trudy.appendChild(el('div', 'cl-actor-line', '차단 원리: 큰 소수 p에서는 A에서 a를 역산하는 이산대수 문제가 극도로 어려워 공유키를 알 수 없습니다.'));
    } else {
      var kTA = modPow(A, st.t, st.p);
      var kTB = modPow(B, st.t, st.p);
      trudy.appendChild(el('div', 'cl-actor-line', '위조 전송: 자신의 T = ' + st.g + '^' + st.t + ' (' + st.p + euro(st.p) + ' 나눈 나머지 ' + T + ')를 양쪽에 대신 전달!'));
      trudy.appendChild(el('div', 'cl-actor-line', '양쪽 키 탈취: Alice키 = ' + kTA + ' / Bob키 = ' + kTB + ' (복호화 → 엿보기/변조 → 재암호화 전달)'));
    }
    trio.appendChild(trudy);

    // Bob
    var bob = el('div', 'cl-actor is-bob');
    bob.appendChild(el('span', 'cl-role is-bob', 'Bob (수신자)'));
    bob.appendChild(el('div', 'cl-actor-line', '1단계 · 비밀 선택: b = ' + st.b + ' (외부 비공개)'));
    bob.appendChild(el('div', 'cl-actor-line', '2단계 · 1차 계산·전송: ' + st.g + '^' + st.b + '을 ' + st.p + euro(st.p) + ' 나눈 나머지 B = ' + B));
    if (!st.mitm) {
      var sB = modPow(A, st.b, st.p);
      bob.appendChild(el('div', 'cl-actor-line', '3단계 · Alice에게 받은 숫자: A = ' + A));
      bob.appendChild(el('div', 'cl-actor-line', '4단계 · 내 비밀 한 번 더 곱하기: ' + A + '^' + st.b + '을 ' + st.p + euro(st.p) + ' 나눈 나머지 = ' + sB));
    } else {
      var kBT = modPow(T, st.b, st.p);
      bob.appendChild(el('div', 'cl-actor-line', '3단계 · 받은 숫자(실제는 Trudy 위조값): T = ' + T));
      bob.appendChild(el('div', 'cl-actor-line', '4단계 · 계산 키(Bob↔Trudy): ' + T + '^' + st.b + '을 ' + st.p + euro(st.p) + ' 나눈 나머지 = ' + kBT));
    }
    trio.appendChild(bob);
    c1.appendChild(trio);

    if (!st.mitm) {
      var sAlice = modPow(B, st.a, st.p);
      var sBob = modPow(A, st.b, st.p);
      var steps = el('div', 'cl-steps');
      steps.appendChild(makeStep('Alice', [
        '받은 숫자에 내 비밀 한 번 더 곱하기: ',
        { t: B + '^' + st.a + ' mod ' + st.p + ' = ' + sAlice },
        ' (' + st.p + euro(st.p) + ' 나눈 나머지 ' + sAlice + ')'
      ]));
      steps.appendChild(makeStep('Bob', [
        '받은 숫자에 내 비밀 한 번 더 곱하기: ',
        { t: A + '^' + st.b + ' mod ' + st.p + ' = ' + sBob },
        ' (' + st.p + euro(st.p) + ' 나눈 나머지 ' + sBob + ')'
      ]));
      c1.appendChild(steps);
      c1.appendChild(el('div', 'cl-result-banner',
        '최종 공유키 일치 확인: Alice(' + sAlice + ') == Bob(' + sBob + ') ✓   (비밀 a·b를 한 번도 보내지 않고 같은 열쇠 완성!)'));
    } else {
      var k1 = modPow(T, st.a, st.p);
      var k2 = modPow(T, st.b, st.p);
      c1.appendChild(el('div', 'cl-result-banner is-warn',
        'MITM 경고: Alice 공유키(' + k1 + ')와 Bob 공유키(' + k2 + ')가 Trudy를 거쳐 따로 생성되었습니다! ' +
        '해결책: 상대방 신원을 보증하는 CA 인증서·전자서명(TLS)을 함께 사용해야 합니다.'));
    }
    root.appendChild(c1);

    // DH 직접 풀어보기
    var qz = DH_QUIZZES[st.qIdx % DH_QUIZZES.length];
    var ansA = modPow(qz.g, qz.a, qz.p);
    var ansB = modPow(qz.g, qz.b, qz.p);
    var ansS = modPow(ansB, qz.a, qz.p);

    var qBox = el('div', 'cl-quiz');
    var qHd = el('div', 'cl-quiz-hd');
    qHd.appendChild(el('span', 'cl-quiz-title', '✏️ Diffie-Hellman 직접 풀어보기 (즉시 채점)'));
    var nextBtn = el('button', 'cl-btn-ghost', '다른 숫자 보기');
    nextBtn.type = 'button';
    nextBtn.addEventListener('click', function () { st.qIdx = (st.qIdx + 1) % DH_QUIZZES.length; renderActiveTab(); });
    qHd.appendChild(nextBtn);
    qBox.appendChild(qHd);

    qBox.appendChild(el('div', 'cl-quiz-prompt',
      '공개 g = ' + qz.g + ', p = ' + qz.p + ' 일 때 Alice 비밀 a = ' + qz.a + ', Bob 비밀 b = ' + qz.b + ' 를 선택했습니다. ' +
      'Alice 전송값 A, Bob 전송값 B, 최종 공유키 S 를 구하세요.'));

    var qf = el('div', 'cl-quiz-fields');
    var ia = el('input', 'cl-quiz-input'); ia.type = 'number'; ia.placeholder = 'A = g^a mod p'; ia.setAttribute('data-q', 'dhA');
    var ib = el('input', 'cl-quiz-input'); ib.type = 'number'; ib.placeholder = 'B = g^b mod p'; ib.setAttribute('data-q', 'dhB');
    var is = el('input', 'cl-quiz-input'); is.type = 'number'; is.placeholder = '공유키 S'; is.setAttribute('data-q', 'dhS');
    qf.appendChild(ia); qf.appendChild(ib); qf.appendChild(is);
    qBox.appendChild(qf);

    var fb = el('div', 'cl-fb');
    var chkBtn = el('button', 'cl-btn-primary', '채점하기');
    chkBtn.type = 'button';
    chkBtn.addEventListener('click', function () {
      var r1 = parseInt(ia.value, 10) === ansA;
      var r2 = parseInt(ib.value, 10) === ansB;
      var r3 = parseInt(is.value, 10) === ansS;
      ia.className = 'cl-quiz-input ' + (r1 ? 'is-ok' : 'is-ng');
      ib.className = 'cl-quiz-input ' + (r2 ? 'is-ok' : 'is-ng');
      is.className = 'cl-quiz-input ' + (r3 ? 'is-ok' : 'is-ng');
      if (r1 && r2 && r3) {
        fb.className = 'cl-fb is-ok';
        fb.textContent = '정답입니다! A = ' + ansA + ', B = ' + ansB + ', 최종 공유키 S = ' + ansS + ' ✓';
      } else {
        fb.className = 'cl-fb is-ng';
        fb.textContent = '다시 확인해 보세요 — 정답: A = ' + ansA + ', B = ' + ansB + ', 공유키 S = ' + ansS;
      }
    });
    var btnRow = el('div', 'cl-btn-row');
    btnRow.appendChild(chkBtn);
    qBox.appendChild(btnRow);
    qBox.appendChild(fb);
    root.appendChild(qBox);
  }

  // ==================================================================
  // TAB 4: RSA (Alice · Bob · Trudy)
  // ==================================================================
  var RSA_QUIZZES = [
    { p: 3, q: 11, e: 3, m: 2 },
    { p: 3, q: 5,  e: 3, m: 2 },
    { p: 5, q: 11, e: 7, m: 3 }
  ];

  function renderRsaTab(root) {
    var st = state.rsa;
    var c1 = el('div', 'cl-card');
    var hd1 = el('div', 'cl-card-hd');
    hd1.appendChild(el('h5', 'cl-card-title', 'RSA 공개키 암호·복호 시뮬레이터 (Alice · Bob · Trudy)'));
    c1.appendChild(hd1);

    c1.appendChild(makePresetRow([
      { label: '기본 암산 (p=3, q=11, e=3, M=2)', p: 3, q: 11, e: 3, m: 2 },
      { label: '초미니 (p=3, q=5, e=3, M=2)',     p: 3, q: 5,  e: 3, m: 2 },
      { label: '연습 (p=5, q=11, e=7, M=3)',      p: 5, q: 11, e: 7, m: 3 }
    ], function (pr) {
      st.p = pr.p; st.q = pr.q; st.e = pr.e; st.m = pr.m;
      renderActiveTab();
    }, function (pr) { return st.p === pr.p && st.q === pr.q && st.e === pr.e && st.m === pr.m; }));

    var inps = el('div', 'cl-inputs');
    inps.appendChild(makeNumField('소수 p', st.p, 2, 97, function (v) { st.p = v; renderActiveTab(); }));
    inps.appendChild(makeNumField('소수 q', st.q, 2, 97, function (v) { st.q = v; renderActiveTab(); }));
    inps.appendChild(makeNumField('공개키 e', st.e, 2, 997, function (v) { st.e = v; renderActiveTab(); }));
    inps.appendChild(makeNumField('평문 M', st.m, 1, 500, function (v) { st.m = v; renderActiveTab(); }));
    c1.appendChild(inps);

    var n = st.p * st.q;
    var phi = (st.p - 1) * (st.q - 1);
    var err = '';
    if (!isPrime(st.p) || !isPrime(st.q)) err = 'p와 q는 모두 소수여야 합니다 (예: 3, 5, 7, 11, 13).';
    else if (st.p === st.q) err = 'p와 q는 서로 다른 두 소수여야 합니다.';
    else if (st.e <= 1 || st.e >= phi || gcd(st.e, phi) !== 1) err = 'e는 1 < e < φ(n)=' + phi + ' 이면서 φ(n)과 서로소여야 합니다 (GCD=' + gcd(st.e, phi) + ').';
    else if (st.m < 1 || st.m >= n) err = '평문 M은 n(' + n + ')보다 작은 자연수여야 복원됩니다.';

    if (err) {
      c1.appendChild(el('div', 'cl-result-banner is-warn', '입력 조건 확인: ' + err));
    } else {
      var d = modInverse(st.e, phi);
      var C = modPow(st.m, st.e, n);
      var dec = modPow(C, d, n);

      var steps = el('div', 'cl-steps');
      steps.appendChild(makeStep('1단계', ['공개 시계 칸수(n) 만들기: ', { t: 'n = p × q = ' + st.p + ' × ' + st.q + ' = ' + n }]));
      steps.appendChild(makeStep('2단계', ['비밀 계산판 크기 φ(n): ', { t: '(p−1)(q−1) = ' + (st.p - 1) + ' × ' + (st.q - 1) + ' = ' + phi }]));
      steps.appendChild(makeStep('3단계', [
        'Alice 개인키 d 찾기 (' + phi + euro(phi) + ' 나눈 나머지가 1): ',
        { t: st.e + ' × d ≡ 1 (mod ' + phi + ')  →  d = ' + d },
        ' (' + st.e + '×' + d + '=' + (st.e * d) + ', ' + phi + euro(phi) + ' 나눈 나머지 1)'
      ]));
      c1.appendChild(steps);

      var trio = el('div', 'cl-trio');

      var bob = el('div', 'cl-actor is-bob');
      bob.appendChild(el('span', 'cl-role is-bob', 'Bob (암호화 전송)'));
      bob.appendChild(el('div', 'cl-actor-line', 'Alice 공개키 확인: (e=' + st.e + ', 시계 칸수 n=' + n + ')'));
      bob.appendChild(el('div', 'cl-actor-line', '원본 평문: M = ' + st.m));
      bob.appendChild(el('div', 'cl-actor-line', '암호화: ' + st.m + '^' + st.e + '을 ' + n + euro(n) + ' 나눈 나머지 C = ' + C));
      trio.appendChild(bob);

      var trudy = el('div', 'cl-actor is-trudy');
      trudy.appendChild(el('span', 'cl-role is-trudy', 'Trudy (도청자)'));
      trudy.appendChild(el('div', 'cl-actor-line', '도청한 정보: e=' + st.e + ', n=' + n + ', 암호문 C=' + C));
      trudy.appendChild(el('div', 'cl-actor-line', '차단 원리: 개인키 d를 찾으려면 n을 p×q로 소인수분해해야 하지만, 2048비트 큰 수에서는 현실적으로 불가능합니다.'));
      trio.appendChild(trudy);

      var alice = el('div', 'cl-actor is-alice');
      alice.appendChild(el('span', 'cl-role is-alice', 'Alice (개인키 복호화)'));
      alice.appendChild(el('div', 'cl-actor-line', '보관 중인 개인키: (d=' + d + ', 시계 칸수 n=' + n + ')'));
      alice.appendChild(el('div', 'cl-actor-line', '수신 암호문: C = ' + C));
      alice.appendChild(el('div', 'cl-actor-line', '복호화: ' + C + '^' + d + '을 ' + n + euro(n) + ' 나눈 나머지 M\' = ' + dec));
      trio.appendChild(alice);

      c1.appendChild(trio);
      c1.appendChild(el('div', 'cl-result-banner',
        '원문 복원 완료: Bob 평문(' + st.m + ') → 암호문(' + C + ') → Alice 복호화(' + dec + ') == ' + st.m + ' ✓'));
    }
    root.appendChild(c1);

    // RSA 직접 풀어보기
    var qz = RSA_QUIZZES[st.qIdx % RSA_QUIZZES.length];
    var qn = qz.p * qz.q;
    var qphi = (qz.p - 1) * (qz.q - 1);
    var qd = modInverse(qz.e, qphi);
    var qC = modPow(qz.m, qz.e, qn);

    var qBox = el('div', 'cl-quiz');
    var qHd = el('div', 'cl-quiz-hd');
    qHd.appendChild(el('span', 'cl-quiz-title', '✏️ RSA 직접 풀어보기 (즉시 채점)'));
    var nextBtn = el('button', 'cl-btn-ghost', '다른 숫자 보기');
    nextBtn.type = 'button';
    nextBtn.addEventListener('click', function () { st.qIdx = (st.qIdx + 1) % RSA_QUIZZES.length; renderActiveTab(); });
    qHd.appendChild(nextBtn);
    qBox.appendChild(qHd);

    qBox.appendChild(el('div', 'cl-quiz-prompt',
      'p = ' + qz.p + ', q = ' + qz.q + ', 공개키 e = ' + qz.e + ', 평문 M = ' + qz.m + ' 일 때 n, φ(n), 개인키 d, 암호문 C 를 구하세요.'));

    var qf = el('div', 'cl-quiz-fields');
    var inN = el('input', 'cl-quiz-input'); inN.type = 'number'; inN.placeholder = 'n'; inN.setAttribute('data-q', 'rsaN');
    var inP = el('input', 'cl-quiz-input'); inP.type = 'number'; inP.placeholder = 'φ(n)'; inP.setAttribute('data-q', 'rsaPhi');
    var inD = el('input', 'cl-quiz-input'); inD.type = 'number'; inD.placeholder = '개인키 d'; inD.setAttribute('data-q', 'rsaD');
    var inC = el('input', 'cl-quiz-input'); inC.type = 'number'; inC.placeholder = '암호문 C'; inC.setAttribute('data-q', 'rsaC');
    qf.appendChild(inN); qf.appendChild(inP); qf.appendChild(inD); qf.appendChild(inC);
    qBox.appendChild(qf);

    var fb = el('div', 'cl-fb');
    var chkBtn = el('button', 'cl-btn-primary', '채점하기');
    chkBtn.type = 'button';
    chkBtn.addEventListener('click', function () {
      var r1 = parseInt(inN.value, 10) === qn;
      var r2 = parseInt(inP.value, 10) === qphi;
      var r3 = parseInt(inD.value, 10) === qd;
      var r4 = parseInt(inC.value, 10) === qC;
      inN.className = 'cl-quiz-input ' + (r1 ? 'is-ok' : 'is-ng');
      inP.className = 'cl-quiz-input ' + (r2 ? 'is-ok' : 'is-ng');
      inD.className = 'cl-quiz-input ' + (r3 ? 'is-ok' : 'is-ng');
      inC.className = 'cl-quiz-input ' + (r4 ? 'is-ok' : 'is-ng');
      if (r1 && r2 && r3 && r4) {
        fb.className = 'cl-fb is-ok';
        fb.textContent = '완벽합니다! n=' + qn + ', φ(n)=' + qphi + ', d=' + qd + ', C=' + qC + ' 모두 정답입니다 ✓';
      } else {
        fb.className = 'cl-fb is-ng';
        fb.textContent = '다시 확인해 보세요 — 정답: n=' + qn + ', φ(n)=' + qphi + ', d=' + qd + ', C=' + qC;
      }
    });
    var btnRow = el('div', 'cl-btn-row');
    btnRow.appendChild(chkBtn);
    qBox.appendChild(btnRow);
    qBox.appendChild(fb);
    root.appendChild(qBox);
  }

  // ==================================================================
  // TAB 5: 키 개수 공식 (대칭키 n(n-1)/2 vs 공개키 2n)
  // ==================================================================
  var KEY_QUIZZES = [
    { n: 6 },
    { n: 10 },
    { n: 20 }
  ];

  function buildKeyGraphSvg(n) {
    var box = el('div', 'cl-svg-box');
    var showN = Math.min(n, 10);
    var svg = svgEl('svg', { viewBox: '0 0 360 170', width: '360', height: '170', 'aria-label': '대칭키 vs 공개키 연결 수 비교' });
    // 좌측: 대칭키 완전 연결 그래프
    var lcx = 92, cy = 88, rad = 54;
    svg.appendChild(svgEl('text', { x: lcx, y: 18, 'text-anchor': 'middle', fill: '#f6df9e', 'font-size': '11.5', 'font-weight': '700' },
      '대칭키 (' + showN + '명 = ' + (showN * (showN - 1) / 2) + '개)'));
    var pts = [];
    for (var i = 0; i < showN; i++) {
      var ang = (i / showN) * Math.PI * 2 - Math.PI / 2;
      pts.push([lcx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad]);
    }
    for (var a = 0; a < showN; a++) {
      for (var b = a + 1; b < showN; b++) {
        svg.appendChild(svgEl('line', {
          x1: pts[a][0], y1: pts[a][1], x2: pts[b][0], y2: pts[b][1],
          stroke: 'rgba(240,202,114,0.45)', 'stroke-width': '1.2'
        }));
      }
    }
    pts.forEach(function (pt) {
      svg.appendChild(svgEl('circle', { cx: pt[0], cy: pt[1], r: 5.5, fill: '#f0ca72', stroke: '#131722', 'stroke-width': '1.5' }));
    });

    // 우측: 공개키 각자 1쌍(2개)
    var rcx = 268;
    svg.appendChild(svgEl('text', { x: rcx, y: 18, 'text-anchor': 'middle', fill: '#7dd3fc', 'font-size': '11.5', 'font-weight': '700' },
      '공개키 (' + showN + '명 = ' + (2 * showN) + '개)'));
    for (var j = 0; j < showN; j++) {
      var ang2 = (j / showN) * Math.PI * 2 - Math.PI / 2;
      var px = rcx + Math.cos(ang2) * rad;
      var py = cy + Math.sin(ang2) * rad;
      svg.appendChild(svgEl('circle', { cx: px, cy: py, r: 10, fill: 'rgba(56,189,248,0.12)', stroke: 'rgba(56,189,248,0.65)', 'stroke-width': '1.2' }));
      svg.appendChild(svgEl('circle', { cx: px, cy: py, r: 4.5, fill: '#38bdf8' }));
    }
    if (n > 10) {
      svg.appendChild(svgEl('text', { x: 180, y: 162, 'text-anchor': 'middle', fill: '#8290a8', 'font-size': '10' },
        '※ 그래프는 최대 10명까지 시각화 (상단 수치는 ' + n + '명 기준)'));
    }
    box.appendChild(svg);
    return box;
  }

  function renderKeysTab(root) {
    var st = state.keys;
    var c1 = el('div', 'cl-card');
    var hd1 = el('div', 'cl-card-hd');
    hd1.appendChild(el('h5', 'cl-card-title', '인원 수(n)에 따른 필요 키 개수 비교 — 대칭키 vs 공개키'));
    c1.appendChild(hd1);
    c1.appendChild(el('p', 'cl-card-desc', '슬라이더로 통신 참여자 수(n)를 늘려 보세요. 대칭키는 악수 횟수처럼 제곱으로 폭발하지만, 공개키는 각자 1쌍(2개)씩만 늘어납니다.'));

    c1.appendChild(makePresetRow([
      { label: '5명', n: 5 },
      { label: '10명', n: 10 },
      { label: '20명 (190 vs 40)', n: 20 },
      { label: '30명', n: 30 }
    ], function (pr) { st.n = pr.n; renderActiveTab(); }, function (pr) { return st.n === pr.n; }));

    var ctrl = el('div', 'cl-inputs');
    var lbl = el('label', 'cl-field', '참여자 수 n = ' + st.n + '명');
    var slider = el('input', 'cl-slider');
    slider.type = 'range';
    slider.min = '2';
    slider.max = '30';
    slider.value = String(st.n);
    slider.addEventListener('input', function () {
      st.n = parseInt(slider.value, 10);
      renderActiveTab();
    });
    ctrl.appendChild(lbl);
    ctrl.appendChild(slider);
    c1.appendChild(ctrl);

    var sym = (st.n * (st.n - 1)) / 2;
    var asym = 2 * st.n;
    var maxVal = Math.max(sym, asym, 1);

    var grid = el('div', 'cl-key-grid');
    var g1 = el('div', 'cl-key-stat');
    g1.appendChild(el('div', 'cl-card-title', '대칭키  n(n−1)/2'));
    g1.appendChild(el('div', 'cl-key-val is-gold', sym + '개'));
    g1.appendChild(el('div', 'cl-actor-line', st.n + ' × ' + (st.n - 1) + ' ÷ 2 = ' + sym));
    var b1 = el('div', 'cl-bar-track');
    var bf1 = el('div', 'cl-bar-fill is-gold');
    bf1.style.width = Math.round((sym / maxVal) * 100) + '%';
    b1.appendChild(bf1);
    g1.appendChild(b1);
    grid.appendChild(g1);

    var g2 = el('div', 'cl-key-stat');
    g2.appendChild(el('div', 'cl-card-title', '공개키  2n'));
    g2.appendChild(el('div', 'cl-key-val is-sky', asym + '개'));
    g2.appendChild(el('div', 'cl-actor-line', '2 × ' + st.n + ' = ' + asym + ' (1인당 공개키 1 + 개인키 1)'));
    var b2 = el('div', 'cl-bar-track');
    var bf2 = el('div', 'cl-bar-fill is-sky');
    bf2.style.width = Math.round((asym / maxVal) * 100) + '%';
    b2.appendChild(bf2);
    g2.appendChild(b2);
    grid.appendChild(g2);
    c1.appendChild(grid);

    var addSym1 = st.n; // (n+1)n/2 - n(n-1)/2 = n
    var steps = el('div', 'cl-steps');
    steps.appendChild(makeStep('증가', [
      '여기서 1명이 새로 합류해 ', { t: (st.n + 1) + '명' },
      '이 되면: 대칭키는 ', { t: '+' + addSym1 + '개' },
      ' 추가(총 ' + (sym + addSym1) + '개), 공개키는 항상 ', { t: '+2개' }, '만 추가!'
    ]));
    c1.appendChild(steps);
    c1.appendChild(buildKeyGraphSvg(st.n));
    root.appendChild(c1);

    // 직접 풀어보기
    var qz = KEY_QUIZZES[st.qIdx % KEY_QUIZZES.length];
    var ansSym = (qz.n * (qz.n - 1)) / 2;
    var ansPub = 2 * qz.n;

    var qBox = el('div', 'cl-quiz');
    var qHd = el('div', 'cl-quiz-hd');
    qHd.appendChild(el('span', 'cl-quiz-title', '✏️ 키 개수 공식 직접 풀어보기 (즉시 채점)'));
    var nextBtn = el('button', 'cl-btn-ghost', '다른 숫자 보기');
    nextBtn.type = 'button';
    nextBtn.addEventListener('click', function () { st.qIdx = (st.qIdx + 1) % KEY_QUIZZES.length; renderActiveTab(); });
    qHd.appendChild(nextBtn);
    qBox.appendChild(qHd);

    qBox.appendChild(el('div', 'cl-quiz-prompt',
      '참여자가 n = ' + qz.n + '명일 때 필요한 대칭키 총 개수와 공개키 총 개수를 구하세요.'));

    var qf = el('div', 'cl-quiz-fields');
    var iSym = el('input', 'cl-quiz-input'); iSym.type = 'number'; iSym.placeholder = '대칭키 수'; iSym.setAttribute('data-q', 'kSym');
    var iPub = el('input', 'cl-quiz-input'); iPub.type = 'number'; iPub.placeholder = '공개키 수'; iPub.setAttribute('data-q', 'kPub');
    qf.appendChild(iSym); qf.appendChild(iPub);
    qBox.appendChild(qf);

    var fb = el('div', 'cl-fb');
    var chkBtn = el('button', 'cl-btn-primary', '채점하기');
    chkBtn.type = 'button';
    chkBtn.addEventListener('click', function () {
      var r1 = parseInt(iSym.value, 10) === ansSym;
      var r2 = parseInt(iPub.value, 10) === ansPub;
      iSym.className = 'cl-quiz-input ' + (r1 ? 'is-ok' : 'is-ng');
      iPub.className = 'cl-quiz-input ' + (r2 ? 'is-ok' : 'is-ng');
      if (r1 && r2) {
        fb.className = 'cl-fb is-ok';
        fb.textContent = '정답입니다! ' + qz.n + '명 기준 대칭키 ' + ansSym + '개 · 공개키 ' + ansPub + '개 ✓';
      } else {
        fb.className = 'cl-fb is-ng';
        fb.textContent = '다시 확인해 보세요 — 정답: 대칭키 ' + ansSym + '개, 공개키 ' + ansPub + '개';
      }
    });
    var btnRow = el('div', 'cl-btn-row');
    btnRow.appendChild(chkBtn);
    qBox.appendChild(btnRow);
    qBox.appendChild(fb);
    root.appendChild(qBox);
  }

  // ==================================================================
  // 모달 셸 및 진입 동선 마운트
  // ==================================================================
  var modalEl = null;
  var tabBtns = {};
  var bodyEl = null;

  function renderActiveTab() {
    if (!bodyEl) return;
    clear(bodyEl);
    Object.keys(tabBtns).forEach(function (id) {
      var active = id === state.tab;
      tabBtns[id].classList.toggle('is-active', active);
      tabBtns[id].setAttribute('aria-selected', active ? 'true' : 'false');
    });
    if (state.tab === 'mod') renderModTab(bodyEl);
    else if (state.tab === 'xor') renderXorTab(bodyEl);
    else if (state.tab === 'dh') renderDhTab(bodyEl);
    else if (state.tab === 'rsa') renderRsaTab(bodyEl);
    else if (state.tab === 'keys') renderKeysTab(bodyEl);
  }

  function ensureModal() {
    if (modalEl) return modalEl;
    modalEl = el('div', '');
    modalEl.id = 'cl-modal';
    modalEl.hidden = true;
    modalEl.setAttribute('role', 'dialog');
    modalEl.setAttribute('aria-modal', 'true');
    modalEl.setAttribute('aria-label', '암호학 계산 실습실');

    modalEl.addEventListener('click', function (e) {
      if (e.target === modalEl) closeLab();
    });

    var dialog = el('div', 'cl-dialog');

    var head = el('div', 'cl-head');
    var hl = el('div', 'cl-head-left');
    var hTitle = el('div', 'cl-head-title', '🧮 암호학 계산 실습실 (Alice · Bob · Trudy)');
    hTitle.setAttribute('role', 'heading');
    hTitle.setAttribute('aria-level', '2');
    hl.appendChild(hTitle);
    hl.appendChild(el('div', 'cl-head-sub', '작은 숫자로 직접 눌러 보고, 암산 단계와 즉시 채점으로 원리를 체득합니다.'));
    var closeBtn = el('button', 'cl-close-btn', '✕ 닫기');
    closeBtn.type = 'button';
    closeBtn.addEventListener('click', closeLab);
    head.appendChild(hl);
    head.appendChild(closeBtn);
    dialog.appendChild(head);

    var tabs = el('div', 'cl-tabs');
    tabs.setAttribute('role', 'tablist');
    TABS.forEach(function (t) {
      var b = el('button', 'cl-tab', t.label);
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.setAttribute('data-cl-tab', t.id);
      b.addEventListener('click', function () {
        state.tab = t.id;
        renderActiveTab();
        if (bodyEl) bodyEl.scrollTop = 0;
      });
      tabBtns[t.id] = b;
      tabs.appendChild(b);
    });
    dialog.appendChild(tabs);

    bodyEl = el('div', 'cl-body');
    dialog.appendChild(bodyEl);
    modalEl.appendChild(dialog);
    doc.body.appendChild(modalEl);
    return modalEl;
  }

  function openLab(tabId) {
    ensureModal();
    if (tabId && tabBtns[tabId]) state.tab = tabId;
    modalEl.hidden = false;
    renderActiveTab();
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
    info.appendChild(el('div', 'cl-home-title', '🧮 암호학 계산 실습실 (Alice · Bob · Trudy)'));
    info.appendChild(el('div', 'cl-home-sub', 'mod·GCD·역원 · XOR·S-Box · Diffie-Hellman(+MITM) · RSA · 키 개수 공식을 작은 숫자로 직접 계산해 보세요.'));
    bar.appendChild(info);

    var acts = el('div', 'cl-home-actions');
    var mainBtn = el('button', 'cl-open-btn', '🧮 암호 계산 실습 (Alice·Bob·Trudy)');
    mainBtn.type = 'button';
    mainBtn.setAttribute('data-open-crypto-lab', 'dh');
    acts.appendChild(mainBtn);
    bar.appendChild(acts);

    anchor.parentNode.insertBefore(bar, anchor);
  }

  function mountPart2Entries() {
    var specs = [
      {
        sec: 'p2-3',
        text: '참여자 수(n)를 직접 움직이며 대칭키 n(n−1)/2 와 공개키 2n 증가 차이를 확인해 보세요.',
        btns: [{ tab: 'keys', label: '🧮 키 개수 공식 실습' }]
      },
      {
        sec: 'p2-4',
        text: '4비트 XOR 복원(P⊕K⊕K=P)과 DES S-Box 6비트 행·열 선택을 직접 눌러 확인해 보세요.',
        btns: [{ tab: 'xor', label: '🧮 XOR · S-Box 실습' }]
      },
      {
        sec: 'p2-7',
        text: 'Alice · Bob · Trudy 시뮬레이터로 DH(+MITM) · RSA · mod·GCD·역원을 작은 숫자로 직접 풀어 보세요.',
        btns: [
          { tab: 'dh',  label: '🧮 DH (+MITM) 실습' },
          { tab: 'rsa', label: '🧮 RSA 실습' },
          { tab: 'mod', label: '🧮 mod · GCD · 역원' }
        ]
      }
    ];
    specs.forEach(function (sp) {
      var sec = doc.getElementById(sp.sec);
      if (!sec || sec.querySelector('.cl-sec-cta')) return;
      var memo = sec.querySelector('.g.ux-memo');
      if (!memo) return;
      var box = el('div', 'cl-sec-cta');
      box.appendChild(el('div', 'cl-sec-cta-txt', sp.text));
      var bRow = el('div', 'cl-sec-cta-btns');
      sp.btns.forEach(function (bi, idx) {
        var b = el('button', 'cl-open-btn' + (idx > 0 ? ' is-sm' : ''), bi.label);
        b.type = 'button';
        b.setAttribute('data-open-crypto-lab', bi.tab);
        bRow.appendChild(b);
      });
      box.appendChild(bRow);
      memo.appendChild(box);
    });

    // p2-7 상단 .sec-bar 에도 빠른 진입 버튼 배치
    var p27Bar = doc.querySelector('#p2-7 .sec-bar');
    if (p27Bar && !p27Bar.querySelector('[data-open-crypto-lab]')) {
      var topBtn = el('button', 'cl-open-btn is-sm', '🧮 암호 계산 실습');
      topBtn.type = 'button';
      topBtn.setAttribute('data-open-crypto-lab', 'dh');
      p27Bar.appendChild(topBtn);
    }
  }

  function bindGlobalEvents() {
    doc.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('[data-open-crypto-lab]') : null;
      if (!t) return;
      e.preventDefault();
      openLab(t.getAttribute('data-open-crypto-lab') || 'dh');
    });

    // Escape 는 캡처 단계에서 먼저 닫아 앱의 목차 복귀(resume-esc)와 충돌 방지
    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && modalEl && !modalEl.hidden) {
        e.preventDefault();
        e.stopPropagation();
        closeLab();
      }
    }, true);
  }

  function init() {
    mountHomeEntry();
    mountPart2Entries();
    bindGlobalEvents();
    global.CryptoLab = {
      version: '1.0.0',
      open: openLab,
      close: closeLab,
      tabs: TABS.map(function (t) { return t.id; })
    };
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
