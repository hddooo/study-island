/*
 * study-island — 암호학 6종 단계별 SVG 회로·흐름도 애니메이션
 *  - 순수 바닐라 JS, CSP 준수(inline 핸들러·eval 없음)
 *  - 6종: p2-4(Feistel/SPN) · p2-5(DES S-Box/AES 4x4) · p2-6(운용모드 5종)
 *         p2-7(RSA/DH) · p2-10(SHA-3 스펀지) · p2-14(커버로스)
 */
(function (global) {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  var SPEED = { normal: 1800, slow: 2800 };

  function h(tag, cls, txt) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt != null) n.textContent = txt;
    return n;
  }

  function s(tag, attrs, txt) {
    var n = document.createElementNS(NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) { n.setAttribute(k, String(attrs[k])); });
    }
    if (txt != null) n.textContent = txt;
    return n;
  }

  function makeSvg(w, ht, reg) {
    var svg = s('svg', { viewBox: '0 0 ' + w + ' ' + ht, class: 'ca-svg', role: 'img' });
    var defs = s('defs');
    function mkMarker(id, color) {
      var m = s('marker', { id: id, viewBox: '0 0 10 10', refX: '8.5', refY: '5', markerWidth: '6.5', markerHeight: '6.5', orient: 'auto-start-reverse' });
      m.appendChild(s('path', { d: 'M0,1 L9,5 L0,9 z', fill: color }));
      return m;
    }
    var uid = 'ca' + (++makeSvg.seq);
    defs.appendChild(mkMarker(uid + '-dim', '#4b556b'));
    defs.appendChild(mkMarker(uid + '-sky', '#38bdf8'));
    defs.appendChild(mkMarker(uid + '-ok', '#34d399'));
    defs.appendChild(mkMarker(uid + '-gold', '#f0ca72'));
    svg.appendChild(defs);
    svg.__uid = uid;
    svg.__reg = reg;
    return svg;
  }
  makeSvg.seq = 0;

  function addBox(svg, id, x, y, w, ht, label, val, opts) {
    opts = opts || {};
    var g = s('g', { class: 'ca-box' + (opts.cls ? ' ' + opts.cls : '') });
    g.appendChild(s('rect', { x: x, y: y, width: w, height: ht, rx: opts.rx || 8 }));
    var cy = val != null ? y + ht * 0.36 : y + ht * 0.52;
    if (label) {
      g.appendChild(s('text', { x: x + w / 2, y: cy, 'text-anchor': 'middle', 'dominant-baseline': 'middle', class: 'ca-lbl' }, label));
    }
    var valEl = null;
    if (val != null) {
      var vy = label ? y + ht * 0.72 : y + ht * 0.53;
      valEl = s('text', { x: x + w / 2, y: vy, 'text-anchor': 'middle', 'dominant-baseline': 'middle', class: 'ca-val' }, val);
      g.appendChild(valEl);
    }
    svg.appendChild(g);
    svg.__reg[id] = { el: g, val: valEl, init: val };
    return g;
  }

  function addCircle(svg, id, cx, cy, r, txt) {
    var g = s('g', { class: 'ca-box ca-xor' });
    g.appendChild(s('circle', { cx: cx, cy: cy, r: r }));
    g.appendChild(s('text', { x: cx, y: cy + 1, 'text-anchor': 'middle', 'dominant-baseline': 'middle', class: 'ca-val' }, txt));
    svg.appendChild(g);
    svg.__reg[id] = { el: g, val: null, init: txt };
    return g;
  }

  function addWire(svg, id, d, opts) {
    opts = opts || {};
    var p = s('path', { d: d, class: 'ca-arrow' + (opts.dash ? ' ca-dash' : '') });
    p.__arrow = opts.arrow !== false;
    p.__uid = svg.__uid;
    if (p.__arrow) p.setAttribute('marker-end', 'url(#' + svg.__uid + '-dim)');
    svg.appendChild(p);
    var lblEl = null;
    if (opts.label) {
      lblEl = s('text', { x: opts.lx, y: opts.ly, 'text-anchor': opts.anchor || 'middle', 'dominant-baseline': 'middle', class: 'ca-wlbl' }, opts.label);
      svg.appendChild(lblEl);
    }
    svg.__reg[id] = { el: p, lbl: lblEl, wire: true, uid: svg.__uid, arrow: p.__arrow };
    return p;
  }

  function addText(svg, id, x, y, txt, cls, anchor) {
    var t = s('text', { x: x, y: y, 'text-anchor': anchor || 'middle', 'dominant-baseline': 'middle', class: cls || 'ca-note' }, txt);
    svg.appendChild(t);
    if (id) svg.__reg[id] = { el: t, val: t, init: txt };
    return t;
  }

  /* =========================================================================
   * 6개 암호학 시각화 빌더
   * ========================================================================= */
  var DEFS = {
    /* 1. Feistel vs SPN (p2-4) */
    feistel: {
      title: 'Feistel · SPN — 블록 암호 동작 원리',
      tabs: [
        {
          name: 'Feistel (암호 → 복호)',
          build: function (reg) {
            var svg = makeSvg(660, 355, reg);
            addBox(svg, 'L0', 55, 16, 160, 48, '왼쪽 절반 L₀', '1010');
            addBox(svg, 'R0', 445, 16, 160, 48, '오른쪽 절반 R₀', '1100');

            addBox(svg, 'K1', 285, 72, 90, 34, '라운드 키 K₁', null, { rx: 17 });
            addBox(svg, 'F', 255, 134, 150, 50, '라운드 함수 F(R₀, K₁)', '?');
            addCircle(svg, 'XOR', 135, 159, 19, '⊕');

            // Wires
            addWire(svg, 'wL', 'M135,64 L135,140');
            addWire(svg, 'wK', 'M330,106 L330,134');
            addWire(svg, 'wRF', 'M525,64 L525,159 L405,159', { label: 'R₀ 복사 입력', lx: 465, ly: 147 });
            addWire(svg, 'wFX', 'M255,159 L154,159', { label: '0111', lx: 205, ly: 147 });
            addWire(svg, 'wRpass', 'M525,64 L525,212 L135,260', { label: 'R₀는 안 건드리고 그대로 L₁로 ↓', lx: 438, ly: 205 });
            addWire(svg, 'wXout', 'M135,178 L135,212 L525,260', { label: 'L₀ ⊕ F 결과를 R₁로 ↓', lx: 222, ly: 205 });

            addBox(svg, 'L1', 55, 260, 160, 48, '다음 왼쪽 L₁ (= R₀)', '?');
            addBox(svg, 'R1', 445, 260, 160, 48, '다음 오른쪽 R₁ (= L₀⊕F)', '?');

            addBox(svg, 'DEC', 55, 318, 550, 30, '', '복호 대기 중 — 다음 단계에서 그대로 복원됩니다', { cls: 'ca-banner', rx: 6 });
            return svg;
          },
          steps: [
            { on: ['L0', 'R0'], txt: '평문 8비트를 반으로 나눠 왼쪽 L₀=1010, 오른쪽 R₀=1100으로 둡니다.' },
            { on: ['wRpass', 'L1'], set: { L1: '1100' }, txt: '핵심! 오른쪽 R₀(1100)는 손대지 않고 그대로 복사해 왼쪽 아래 L₁으로 내려보냅니다.' },
            { on: ['K1', 'wK', 'wRF', 'F'], set: { F: '0111' }, txt: '동시에 R₀와 라운드 키 K₁을 함수 F에 넣어 섞은 값 0111을 만듭니다.' },
            { on: ['wL', 'wFX', 'XOR', 'wXout', 'R1'], set: { R1: '1101' }, acc: ['R1'], txt: 'L₀(1010) ⊕ F(0111) = 1101! 좌우를 맞바꿔 오른쪽 아래 R₁에 넣으면 1라운드 완료.' },
            { on: ['L1', 'F', 'DEC'], set: { DEC: '복호 ①: 안 건드린 L₁(=R₀=1100)을 F에 다시 넣으면 똑같이 0111 생성!' }, txt: '복호 시작! 아까 R₀를 안 건드리고 L₁에 내려뒀기 때문에, 똑같은 F(R₀, K₁)=0111을 다시 만들 수 있습니다.' },
            { on: ['R1', 'XOR', 'L0', 'DEC'], set: { DEC: '복호 ②: R₁(1101) ⊕ F(0111) = 1010 = 원래 L₀ 원상복구 ✓ (F 역산 불필요!)' }, acc: ['DEC', 'L0'], txt: 'R₁(1101)에 0111을 한 번 더 XOR하면 원래 L₀(1010) 복구! 그래서 Feistel은 암·복호 회로가 같습니다.' }
          ]
        },
        {
          name: 'SPN (치환-전치)',
          build: function (reg) {
            var svg = makeSvg(660, 310, reg);
            var xs = [40, 198, 356, 514], inV = ['1010', '1100', '0011', '0101'], sV = ['1111', '0100', '1011', '0000'], kV = ['1100', '1111', '0011', '1111'];
            for (var i = 0; i < 4; i++) {
              addBox(svg, 'i' + i, xs[i], 14, 106, 42, '평문 블록 ' + (i + 1), inV[i]);
              addWire(svg, 'wi' + i, 'M' + (xs[i] + 53) + ',56 L' + (xs[i] + 53) + ',88');
              addBox(svg, 's' + i, xs[i], 88, 106, 42, 'S-Box ' + (i + 1), '?');
              addBox(svg, 'o' + i, xs[i], 208, 106, 42, '⊕ 라운드 키', '?');
            }
            // P-Box criss-crossing permutation wires
            var pairs = [[0,1],[0,2],[1,0],[1,3],[2,0],[2,3],[3,1],[3,2]];
            pairs.forEach(function (pr, idx) {
              var x1 = xs[pr[0]] + 53, x2 = xs[pr[1]] + 53;
              addWire(svg, 'wp' + idx, 'M' + x1 + ',130 L' + x2 + ',208', { arrow: true });
            });
            addText(svg, 'plbl', 330, 169, 'P-Box 비트 자리 섞기 (확산)', 'ca-pill');
            addBox(svg, 'SPN_DEC', 40, 266, 580, 30, '', 'SPN은 블록 전체를 한 번에 처리 — 빠르지만 복호 시 역 S-Box·역 P-Box 회로 필요', { cls: 'ca-banner', rx: 6 });
            return svg;
          },
          steps: [
            { on: ['i*'], txt: '평문 16비트를 반으로 자르지 않고 4칸 전체(1010·1100·0011·0101)로 나란히 넣습니다.' },
            { on: ['wi*', 's*'], set: { s0: '1111', s1: '0100', s2: '1011', s3: '0000' }, txt: 'S-Box(혼돈): 4개 블록 모두 동시에 치환표를 보고 전혀 다른 값으로 바꿉니다.' },
            { on: ['wp*', 'plbl'], txt: 'P-Box(확산): 각 S-Box에서 나온 비트들을 다른 칸으로 교차 배선해 1비트 변화를 전체로 퍼뜨립니다.' },
            { on: ['o*'], set: { o0: '1100', o1: '1111', o2: '0011', o3: '1111' }, acc: ['o*'], txt: '라운드 키를 전체에 XOR하면 1라운드 끝! 블록 전체를 병렬로 섞어 라운드 수가 적습니다.' },
            { on: ['SPN_DEC', 's*', 'wp*'], acc: ['SPN_DEC'], txt: '복호 시에는 키 XOR → 역 P-Box → 역 S-Box로 되돌려야 해서 암·복호 회로가 다릅니다.' }
          ]
        }
      ]
    },

    /* 2. DES S-Box & AES 4x4 (p2-5) */
    'des-aes': {
      title: 'DES S-Box 조회 · AES 4단계 변환',
      tabs: [
        {
          name: 'DES S-Box (6→4비트)',
          build: function (reg) {
            var svg = makeSvg(660, 295, reg);
            addBox(svg, 'bL', 180, 14, 54, 44, '1번째', '1');
            addBox(svg, 'bM', 246, 14, 168, 44, '가운데 4비트 (2~5번째)', '0 1 1 1');
            addBox(svg, 'bR', 426, 14, 54, 44, '6번째', '1');

            addWire(svg, 'wRowL', 'M207,58 L207,74 L125,74 L125,92');
            addWire(svg, 'wRowR', 'M453,58 L453,74 L125,74 L125,92');
            addWire(svg, 'wCol', 'M330,58 L330,92');

            addBox(svg, 'ROW', 35, 92, 180, 44, '양 끝 2비트 = 행', '?');
            addBox(svg, 'COL', 240, 92, 180, 44, '가운데 4비트 = 열', '?');

            // Row 3 S-Box strip (cols 0..15)
            var row3 = ['01','10','13','00','06','09','08','07','04','15','14','03','11','05','02','12'];
            addText(svg, 'rlbl', 30, 184, '3행', 'ca-wlbl', 'start');
            for (var c = 0; c < 16; c++) {
              var cx = 64 + c * 36;
              addText(svg, null, cx + 17, 158, String(c), 'ca-colnum');
              addBox(svg, 'c' + c, cx, 168, 34, 32, null, row3[c], { rx: 4, cls: 'ca-mini' });
            }
            addWire(svg, 'wHit', 'M333,200 L333,236');
            addBox(svg, 'OUT', 215, 236, 236, 44, '4비트 출력 (2진수 변환)', '?');
            return svg;
          },
          steps: [
            { on: ['bL', 'bM', 'bR'], txt: '6비트 입력 101111₂를 양 끝 1비트씩(1, 1)과 가운데 4비트(0111)로 나눕니다.' },
            { on: ['bL', 'bR', 'wRowL', 'wRowR', 'ROW', 'rlbl'], set: { ROW: '11₂ = 3행' }, acc: ['ROW'], txt: '양 끝 두 비트 1과 1을 붙이면 11₂ = 3 → S-Box의 3행을 고릅니다.' },
            { on: ['bM', 'wCol', 'COL', 'c*'], set: { COL: '0111₂ = 7열' }, acc: ['c7'], txt: '가운데 4비트 0111₂ = 7 → 3행의 7열 칸을 찾으면 값 07이 나옵니다.' },
            { on: ['c7', 'wHit', 'OUT'], set: { OUT: '07 → 0111₂' }, acc: ['c7', 'OUT'], txt: '07을 4비트 2진수로 바꾸면 0111₂! 이렇게 6비트가 4비트로 비선형 치환됩니다.' }
          ]
        },
        {
          name: 'AES 4×4 라운드',
          build: function (reg) {
            var box = h('div', 'ca-aes-wrap');
            var badge = h('div', 'ca-aes-stage', '입력 16바이트 (4×4 행렬)');
            reg.stage = { el: badge, val: badge, init: '입력 16바이트 (4×4 행렬)' };
            var grid = h('div', 'ca-grid4');
            var init = ['A0','A1','A2','A3','B0','B1','B2','B3','C0','C1','C2','C3','D0','D1','D2','D3'];
            var cells = [];
            for (var i = 0; i < 16; i++) {
              var cell = h('div', 'ca-cell ca-r' + Math.floor(i / 4), init[i]);
              grid.appendChild(cell);
              cells.push(cell);
            }
            reg.G = { el: grid, cells: cells, init: init };
            var legend = h('div', 'ca-aes-note', '각 행 색상으로 ShiftRows 왼쪽 이동을 한눈에 확인하세요');
            box.appendChild(badge);
            box.appendChild(grid);
            box.appendChild(legend);
            return box;
          },
          steps: [
            { on: ['stage', 'G'], txt: 'AES는 128비트(16바이트) 평문을 4×4 바이트 판으로 배치해 한꺼번에 처리합니다.' },
            { on: ['stage', 'G'], set: { stage: '① SubBytes — 칸마다 S-Box 치환 (혼돈)' }, grid: { G: ['S0','S1','S2','S3','T0','T1','T2','T3','U0','U1','U2','U3','V0','V1','V2','V3'] }, txt: '① SubBytes: 16개 칸의 바이트를 각각 S-Box 표로 다른 값으로 바꿉니다(유일한 비선형 단계).' },
            { on: ['stage', 'G'], set: { stage: '② ShiftRows — 0·1·2·3행 왼쪽으로 0·1·2·3칸 밀기' }, grid: { G: ['S0','S1','S2','S3','T1','T2','T3','T0','U2','U3','U0','U1','V3','V0','V1','V2'] }, acc: ['stage'], txt: '② ShiftRows: 0행 그대로, 1행 1칸, 2행 2칸, 3행 3칸 왼쪽으로 회전시켜 가로로 섞습니다.' },
            { on: ['stage', 'G'], set: { stage: '③ MixColumns — 세로 4칸을 행렬 곱으로 혼합 (확산)' }, grid: { G: ['M0','M1','M2','M3','M4','M5','M6','M7','M8','M9','MA','MB','MC','MD','ME','MF'] }, txt: '③ MixColumns: 세로 열 4바이트를 섞어 1바이트 변화가 열 전체로 번지게 합니다(마지막 라운드 생략).' },
            { on: ['stage', 'G'], set: { stage: '④ AddRoundKey — 128비트 라운드 키 XOR' }, grid: { G: ['K0','K1','K2','K3','K4','K5','K6','K7','K8','K9','KA','KB','KC','KD','KE','KF'] }, acc: ['G'], txt: '④ AddRoundKey: 128비트 라운드 키를 16칸에 XOR하면 1라운드 완료(키가 들어가는 유일한 단계).' }
          ]
        }
      ]
    },

    /* 3. 블록 운용모드 5종 (p2-6) */
    modes: {
      title: '블록 암호 운용 모드 — 평문 2블록 연결 방식 비교',
      tabs: [
        {
          name: 'ECB',
          build: function (reg) {
            var svg = makeSvg(660, 240, reg);
            addBox(svg, 'P1', 90, 16, 130, 40, '평문 P₁', '"HELLO"');
            addWire(svg, 'w1', 'M155,56 L155,94');
            addBox(svg, 'E1', 90, 94, 130, 42, '암호화 E_K', '블록 1');
            addWire(svg, 'w2', 'M155,136 L155,174');
            addBox(svg, 'C1', 90, 174, 130, 42, '암호문 C₁', 'X9F2');

            addBox(svg, 'P2', 440, 16, 130, 40, '평문 P₂', '"HELLO"');
            addWire(svg, 'w3', 'M505,56 L505,94');
            addBox(svg, 'E2', 440, 94, 130, 42, '암호화 E_K', '블록 2');
            addWire(svg, 'w4', 'M505,136 L505,174');
            addBox(svg, 'C2', 440, 174, 130, 42, '암호문 C₂', 'X9F2');

            addText(svg, 'mid', 330, 115, '연결 없음 (독립 처리)', 'ca-pill');
            return svg;
          },
          steps: [
            { on: ['P1', 'P2'], txt: '같은 내용("HELLO")의 평문 P₁, P₂ 두 블록을 준비합니다.' },
            { on: ['w1', 'E1', 'w3', 'E2', 'mid'], txt: '앞 블록 결과를 전혀 섞지 않고 각 블록을 독립적으로 E_K 암호화합니다(병렬 처리 가능).' },
            { on: ['w2', 'C1', 'w4', 'C2'], acc: ['C1', 'C2'], txt: '결과: C₁=X9F2, C₂=X9F2로 똑같이 나와 패턴이 노출됩니다(펭귄 그림 윤곽이 그대로 보임!).' }
          ]
        },
        {
          name: 'CBC',
          build: function (reg) {
            var svg = makeSvg(660, 260, reg);
            addBox(svg, 'IV', 20, 74, 68, 36, 'IV', '랜덤');
            addBox(svg, 'P1', 120, 14, 116, 38, '평문 P₁', '"HELLO"');
            addWire(svg, 'wP1', 'M178,52 L178,74');
            addWire(svg, 'wIV', 'M88,92 L160,92');
            addCircle(svg, 'X1', 178, 92, 18, '⊕');
            addWire(svg, 'wE1', 'M178,110 L178,136');
            addBox(svg, 'E1', 120, 136, 116, 40, '암호화 E_K', '순차 1');
            addWire(svg, 'wC1', 'M178,176 L178,204');
            addBox(svg, 'C1', 120, 204, 116, 40, '암호문 C₁', 'A7K1');

            // Chain wire C1 -> X2
            addWire(svg, 'wChain', 'M236,224 L330,224 L330,92 L462,92', { label: 'C₁을 다음 블록에 체인 연결!', lx: 330, ly: 80 });

            addBox(svg, 'P2', 422, 14, 116, 38, '평문 P₂', '"HELLO"');
            addWire(svg, 'wP2', 'M480,52 L480,74');
            addCircle(svg, 'X2', 480, 92, 18, '⊕');
            addWire(svg, 'wE2', 'M480,110 L480,136');
            addBox(svg, 'E2', 422, 136, 116, 40, '암호화 E_K', '순차 2');
            addWire(svg, 'wC2', 'M480,176 L480,204');
            addBox(svg, 'C2', 422, 204, 116, 40, '암호문 C₂', 'Q3M8');
            return svg;
          },
          steps: [
            { on: ['IV', 'P1', 'wIV', 'wP1', 'X1'], txt: '첫 블록 P₁에 랜덤 시작값 IV를 먼저 XOR해서 매번 다르게 출발합니다.' },
            { on: ['wE1', 'E1', 'wC1', 'C1'], txt: 'E_K로 암호화하면 첫 암호문 C₁(A7K1)이 나옵니다.' },
            { on: ['wChain', 'P2', 'wP2', 'X2'], acc: ['wChain'], txt: '체인 핵심! 방금 나온 C₁이 다음 평문 P₂에 XOR되므로 암호화는 병렬이 불가합니다.' },
            { on: ['wE2', 'E2', 'wC2', 'C2'], acc: ['C1', 'C2'], txt: '같은 "HELLO"라도 C₁(A7K1) ≠ C₂(Q3M8)! 복호 때는 C₁·C₂를 다 아니까 병렬 복호가 가능합니다(복호 시 D_K 사용).' }
          ]
        },
        {
          name: 'CFB',
          build: function (reg) {
            var svg = makeSvg(660, 260, reg);
            addBox(svg, 'IV', 110, 14, 120, 38, 'IV', '초기값');
            addWire(svg, 'w1', 'M170,52 L170,82');
            addBox(svg, 'E1', 110, 82, 120, 40, '암호화 E_K', '키스트림 1');
            addWire(svg, 'w2', 'M170,122 L170,152');
            addBox(svg, 'P1', 18, 152, 82, 36, '평문 P₁', null);
            addWire(svg, 'wP1', 'M100,170 L152,170');
            addCircle(svg, 'X1', 170, 170, 18, '⊕');
            addWire(svg, 'w3', 'M170,188 L170,212');
            addBox(svg, 'C1', 110, 212, 120, 36, '암호문 C₁', null);

            addWire(svg, 'wFB', 'M230,230 L335,230 L335,33 L420,33', { label: 'C₁을 다음 E_K 입력으로 피드백', lx: 335, ly: 20 });

            addBox(svg, 'IN2', 420, 14, 120, 38, '입력 (= C₁)', null);
            addWire(svg, 'w4', 'M480,52 L480,82');
            addBox(svg, 'E2', 420, 82, 120, 40, '암호화 E_K', '키스트림 2');
            addWire(svg, 'w5', 'M480,122 L480,152');
            addBox(svg, 'P2', 562, 152, 82, 36, '평문 P₂', null);
            addWire(svg, 'wP2', 'M562,170 L498,170');
            addCircle(svg, 'X2', 480, 170, 18, '⊕');
            addWire(svg, 'w6', 'M480,188 L480,212');
            addBox(svg, 'C2', 420, 212, 120, 36, '암호문 C₂', null);
            return svg;
          },
          steps: [
            { on: ['IV', 'w1', 'E1'], txt: '평문이 아니라 IV를 E_K에 넣어 키스트림을 만듭니다(자기동기식 스트림 암호처럼 동작).' },
            { on: ['P1', 'wP1', 'w2', 'X1', 'w3', 'C1'], txt: 'E_K 출력과 P₁을 XOR해 C₁ 생성 → 패딩이 필요 없고, 복호 때도 같은 E_K 출력을 C₁에 다시 XOR합니다!' },
            { on: ['wFB', 'IN2', 'w4', 'E2', 'P2', 'wP2', 'w5', 'X2', 'w6', 'C2'], acc: ['wFB', 'E1', 'E2'], txt: 'C₁이 다음 E_K 입력으로 피드백되므로 암호화는 순차, 복호화는 C₁을 아니까 병렬 가능(복호도 E_K 사용!).' }
          ]
        },
        {
          name: 'OFB',
          build: function (reg) {
            var svg = makeSvg(660, 260, reg);
            addBox(svg, 'IV', 110, 14, 120, 38, 'IV', '초기값');
            addWire(svg, 'w1', 'M170,52 L170,82');
            addBox(svg, 'E1', 110, 82, 120, 40, '암호화 E_K', '출력 O₁');
            addWire(svg, 'w2', 'M170,122 L170,152');
            addBox(svg, 'P1', 18, 152, 82, 36, '평문 P₁', null);
            addWire(svg, 'wP1', 'M100,170 L152,170');
            addCircle(svg, 'X1', 170, 170, 18, '⊕');
            addWire(svg, 'w3', 'M170,188 L170,212');
            addBox(svg, 'C1', 110, 212, 120, 36, '암호문 C₁', null);

            // Wire taps BEFORE XOR!
            addWire(svg, 'wFB', 'M230,102 L335,102 L335,33 L420,33', { label: 'XOR 전 출력 O₁을 바로 다음 E_K로!', lx: 335, ly: 20 });

            addBox(svg, 'IN2', 420, 14, 120, 38, '입력 (= O₁)', null);
            addWire(svg, 'w4', 'M480,52 L480,82');
            addBox(svg, 'E2', 420, 82, 120, 40, '암호화 E_K', '출력 O₂');
            addWire(svg, 'w5', 'M480,122 L480,152');
            addBox(svg, 'P2', 562, 152, 82, 36, '평문 P₂', null);
            addWire(svg, 'wP2', 'M562,170 L498,170');
            addCircle(svg, 'X2', 480, 170, 18, '⊕');
            addWire(svg, 'w6', 'M480,188 L480,212');
            addBox(svg, 'C2', 420, 212, 120, 36, '암호문 C₂', null);
            return svg;
          },
          steps: [
            { on: ['IV', 'w1', 'E1'], txt: 'IV를 E_K에 넣어 첫 키스트림 O₁을 만듭니다.' },
            { on: ['wFB', 'IN2', 'w4', 'E2'], acc: ['wFB'], txt: 'CFB와 결정적 차이! C₁이 아니라 XOR 이전 출력 O₁을 다음 E_K로 넘깁니다.' },
            { on: ['P1', 'wP1', 'w2', 'X1', 'w3', 'C1', 'P2', 'wP2', 'w5', 'X2', 'w6', 'C2'], acc: ['E1', 'E2'], txt: '암호문 C₁이 다음 블록에 안 들어가므로 1비트 깨져도 오류 전파 없음! 복호 때도 E_K만 사용.' }
          ]
        },
        {
          name: 'CTR',
          build: function (reg) {
            var svg = makeSvg(660, 255, reg);
            addBox(svg, 'N1', 100, 14, 130, 38, 'Nonce + 카운터 0', 'Ctr 0');
            addWire(svg, 'w1', 'M165,52 L165,82');
            addBox(svg, 'E1', 100, 82, 130, 40, '암호화 E_K', '키스트림 0');
            addWire(svg, 'w2', 'M165,122 L165,152');
            addBox(svg, 'P1', 14, 152, 74, 36, 'P₁', null);
            addWire(svg, 'wP1', 'M88,170 L147,170');
            addCircle(svg, 'X1', 165, 170, 18, '⊕');
            addWire(svg, 'w3', 'M165,188 L165,212');
            addBox(svg, 'C1', 100, 212, 130, 36, '암호문 C₁', null);

            addText(svg, 'mid', 330, 102, '완전 독립 · 암/복호 모두 병렬!', 'ca-pill');

            addBox(svg, 'N2', 430, 14, 130, 38, 'Nonce + 카운터 1', 'Ctr 1');
            addWire(svg, 'w4', 'M495,52 L495,82');
            addBox(svg, 'E2', 430, 82, 130, 40, '암호화 E_K', '키스트림 1');
            addWire(svg, 'w5', 'M495,122 L495,152');
            addBox(svg, 'P2', 572, 152, 74, 36, 'P₂', null);
            addWire(svg, 'wP2', 'M572,170 L513,170');
            addCircle(svg, 'X2', 495, 170, 18, '⊕');
            addWire(svg, 'w6', 'M495,188 L495,212');
            addBox(svg, 'C2', 430, 212, 130, 36, '암호문 C₂', null);
            return svg;
          },
          steps: [
            { on: ['N1', 'N2'], txt: '블록마다 1씩 증가하는 번호표(Ctr 0, Ctr 1…)를 입력으로 씁니다.' },
            { on: ['w1', 'E1', 'w4', 'E2', 'mid'], acc: ['mid'], txt: '앞 블록을 기다릴 필요가 없어 암호화·복호화 모두 완전 병렬 처리 + 임의 블록 즉시 접근 가능!' },
            { on: ['P1', 'wP1', 'w2', 'X1', 'w3', 'C1', 'P2', 'wP2', 'w5', 'X2', 'w6', 'C2'], acc: ['C1', 'C2'], txt: 'XOR만 쓰므로 패딩 불필요, 오류 전파 없음, 복호 때도 E_K만 사용 (GCM·CCM의 기반).' }
          ]
        }
      ]
    },

    /* 4. RSA & Diffie-Hellman (p2-7) */
    'rsa-dh': {
      title: 'RSA · Diffie-Hellman — 실제 숫자로 보는 공개키 원리',
      tabs: [
        {
          name: 'RSA 손풀이',
          build: function (reg) {
            var svg = makeSvg(660, 250, reg);
            addText(svg, null, 24, 22, '① 키 생성', 'ca-wlbl', 'start');
            addBox(svg, 'PQ', 24, 38, 165, 50, '두 소수 선택', 'p = 3, q = 11');
            addWire(svg, 'w1', 'M189,63 L235,63');
            addBox(svg, 'NF', 235, 38, 185, 50, 'n = p×q · φ = (p−1)(q−1)', '?');
            addWire(svg, 'w2', 'M420,63 L465,63');
            addBox(svg, 'ED', 465, 38, 172, 50, 'e×d ≡ 1 (mod 20)', '?');

            addText(svg, null, 24, 130, '② 암호화 & 복호화', 'ca-wlbl', 'start');
            addBox(svg, 'M', 24, 146, 118, 52, '평문 M', '2');
            addWire(svg, 'w3', 'M142,172 L198,172', { label: '공개키 e=3', lx: 170, ly: 158 });
            addBox(svg, 'ENC', 198, 146, 128, 52, 'C = 2³ mod 33', '?');
            addWire(svg, 'w4', 'M326,172 L386,172', { label: '개인키 d=7', lx: 356, ly: 158 });
            addBox(svg, 'DEC', 386, 146, 128, 52, 'M = 8⁷ mod 33', '?');
            addWire(svg, 'w5', 'M514,172 L548,172');
            addBox(svg, 'RES', 548, 146, 89, 52, '복원', '?');

            addBox(svg, 'NOTE', 24, 212, 613, 28, '', '소인수분해 난제: n=33이 2048비트(617자리)면 p·q를 못 쪼개 d를 못 구함', { cls: 'ca-banner', rx: 6 });
            return svg;
          },
          steps: [
            { on: ['PQ'], txt: '큰 소수 2개를 고릅니다(이해를 위해 작은 소수 p=3, q=11 사용).' },
            { on: ['w1', 'NF'], set: { NF: 'n = 33, φ(33) = 20' }, txt: 'n = 3×11 = 33을 공개하고, 비밀값 φ(n) = (3−1)(11−1) = 20을 계산합니다.' },
            { on: ['w2', 'ED'], set: { ED: '공개키 e=3 / 개인키 d=7' }, acc: ['ED'], txt: '20과 서로소인 e=3을 고르고, 3×d ≡ 1 (mod 20)을 만족하는 역원 d=7(3×7=21)을 개인키로 삼습니다.' },
            { on: ['M', 'w3', 'ENC'], set: { ENC: 'C = 8' }, acc: ['ENC'], txt: '암호화: 평문 M=2를 공개키 e=3으로 거듭제곱 → 2³ mod 33 = 8(암호문).' },
            { on: ['w4', 'DEC', 'w5', 'RES', 'NOTE'], set: { DEC: '2097152 mod 33', RES: '2 ✓' }, acc: ['RES'], txt: '복호화: 8⁷ mod 33 = 2로 원문 M=2 완벽 복구! (e·d=21이라 φ=20바퀴 돌고 1칸 제자리)' }
          ]
        },
        {
          name: 'Diffie-Hellman 키 교환',
          build: function (reg) {
            var svg = makeSvg(660, 270, reg);
            addBox(svg, 'PUB', 190, 10, 280, 34, '공개값 (모두가 앎): p = 23, g = 5', null, { rx: 17 });

            addBox(svg, 'A1', 30, 62, 180, 44, 'Alice 비밀값 (비공개)', 'a = 6');
            addBox(svg, 'B1', 450, 62, 180, 44, 'Bob 비밀값 (비공개)', 'b = 4');

            addWire(svg, 'wA1', 'M120,106 L120,130');
            addWire(svg, 'wB1', 'M540,106 L540,130');
            addBox(svg, 'A2', 30, 130, 180, 44, 'A 공개값: 5⁶ mod 23', '?');
            addBox(svg, 'B2', 450, 130, 180, 44, 'B 공개값: 5⁴ mod 23', '?');

            addWire(svg, 'wAB', 'M210,145 L450,145', { label: 'A → B : 8 전송', lx: 330, ly: 134 });
            addWire(svg, 'wBA', 'M450,163 L210,163', { label: 'B → A : 4 전송', lx: 330, ly: 176 });

            addWire(svg, 'wA2', 'M120,174 L120,206');
            addWire(svg, 'wB2', 'M540,174 L540,206');
            addBox(svg, 'A3', 30, 206, 180, 46, 'Alice 계산: 4⁶ mod 23', '?');
            addBox(svg, 'B3', 450, 206, 180, 46, 'Bob 계산: 8⁴ mod 23', '?');

            addText(svg, 'SAME', 330, 229, '같은 키 = 2 ✓', 'ca-pill');
            return svg;
          },
          steps: [
            { on: ['PUB', 'A1', 'B1'], txt: '공개값 p=23, g=5는 모두가 알고, Alice(a=6)와 Bob(b=4)은 각자 비밀 지수를 숨깁니다.' },
            { on: ['wA1', 'A2', 'wB1', 'B2'], set: { A2: '8', B2: '4' }, txt: '각자 g^(비밀) mod p를 계산합니다: Alice는 5⁶ mod 23 = 8, Bob은 5⁴ mod 23 = 4.' },
            { on: ['wAB', 'wBA'], acc: ['wAB', 'wBA'], txt: '공개망으로 8과 4를 교환합니다. 도청자는 8·4만 볼 뿐 이산대수 난제 때문에 a·b를 모릅니다.' },
            { on: ['wA2', 'A3', 'wB2', 'B3', 'SAME'], set: { A3: '공유키 = 2 ✓', B3: '공유키 = 2 ✓' }, acc: ['A3', 'B3', 'SAME'], txt: '받은 값에 자기 비밀 지수를 올리면 (5⁴)⁶ = (5⁶)⁴ = 5²⁴ mod 23 = 2! 비밀키 없이 같은 키 완성.' }
          ]
        }
      ]
    },

    /* 5. SHA-3 스펀지 (p2-10) */
    sha3: {
      title: 'SHA-3 (Keccak) — 스펀지 구조 (흡수 → 추출)',
      tabs: [
        {
          name: '스펀지 2단계',
          build: function (reg) {
            var svg = makeSvg(660, 240, reg);
            addText(svg, 'ph1', 210, 18, '① 흡수 단계 (Absorbing — 입력 길이 제한 없음)', 'ca-wlbl');
            addText(svg, 'ph2', 520, 18, '② 추출 단계 (Squeezing)', 'ca-wlbl');

            addBox(svg, 'P1', 28, 36, 68, 36, '블록 P₁', null);
            addBox(svg, 'P2', 208, 36, 68, 36, '블록 P₂', null);
            addWire(svg, 'wP1', 'M62,72 L62,102');
            addWire(svg, 'wP2', 'M242,72 L242,102');

            addCircle(svg, 'X1', 62, 120, 18, '⊕');
            addWire(svg, 'w1', 'M80,120 L114,120');
            addBox(svg, 'F1', 114, 96, 68, 80, 'f 변환', '섞기');
            addWire(svg, 'w2', 'M182,120 L224,120');
            addCircle(svg, 'X2', 242, 120, 18, '⊕');
            addWire(svg, 'w3', 'M260,120 L294,120');
            addBox(svg, 'F2', 294, 96, 68, 80, 'f 변환', '섞기');

            // Capacity rail underneath
            addWire(svg, 'wC1', 'M44,158 L114,158', { dash: true, label: 'c (용량·내부)', lx: 78, ly: 170 });
            addWire(svg, 'wC2', 'M182,158 L294,158', { dash: true });
            addWire(svg, 'wC3', 'M362,158 L478,158', { dash: true });

            addWire(svg, 'w4', 'M362,120 L424,120', { arrow: false });
            addWire(svg, 'wZ1', 'M424,120 L424,78');
            addBox(svg, 'Z1', 382, 34, 84, 44, '출력 Z₁', '?');
            addWire(svg, 'w5', 'M424,120 L478,120');
            addBox(svg, 'F3', 478, 96, 68, 80, 'f 변환', '섞기');
            addWire(svg, 'w6', 'M546,120 L594,120', { arrow: false });
            addWire(svg, 'wZ2', 'M594,120 L594,78');
            addBox(svg, 'Z2', 552, 34, 84, 44, '출력 Z₂', '?');

            addBox(svg, 'BAN', 28, 198, 604, 28, '', 'r(비트율)로 입출력하고 c(용량)는 내부에서만 섞어 보안 강도 유지', { cls: 'ca-banner', rx: 6 });
            return svg;
          },
          steps: [
            { on: ['P1', 'wP1', 'X1', 'wC1', 'ph1'], txt: '① 흡수 시작: 첫 평문 블록 P₁을 내부 상태의 r(비트율) 영역에 XOR로 스며들게 합니다.' },
            { on: ['w1', 'F1', 'wC2'], txt: '치환 함수 f가 r과 c(용량) 전체를 강하게 뒤섞습니다.' },
            { on: ['P2', 'wP2', 'w2', 'X2', 'w3', 'F2'], txt: '두 번째 블록 P₂도 같은 방식으로 XOR → f 변환 반복 (입력이 아무리 길어도 2⁶⁴−1 제한 없음!).' },
            { on: ['ph2', 'w4', 'wZ1', 'Z1'], set: { Z1: '해시 앞부분' }, acc: ['Z1'], txt: '② 추출 시작: 스펀지를 짜내듯 r 영역에서 첫 해시 출력 Z₁을 뽑아냅니다.' },
            { on: ['w5', 'wC3', 'F3', 'w6', 'wZ2', 'Z2', 'BAN'], set: { Z2: '해시 뒷부분' }, acc: ['Z1', 'Z2'], txt: '원하는 해시 길이(224/256/384/512비트)가 채워질 때까지 f 변환과 추출을 반복하면 완성!' }
          ]
        }
      ]
    },

    /* 6. 커버로스 (p2-14) */
    kerberos: {
      title: '커버로스 (Kerberos) — 티켓 기반 중앙집중 SSO 3단계',
      tabs: [
        {
          name: '티켓 발급 3단계',
          build: function (reg) {
            var svg = makeSvg(660, 290, reg);
            var cols = [
              { id: 'CL', x: 25, w: 120, lbl: '사용자', val: 'Client' },
              { id: 'AS', x: 188, w: 124, lbl: 'KDC ①', val: 'AS (인증)' },
              { id: 'TGS', x: 354, w: 124, lbl: 'KDC ②', val: 'TGS (티켓)' },
              { id: 'SRV', x: 518, w: 118, lbl: '목적지', val: '서비스 서버' }
            ];
            cols.forEach(function (c) {
              var cx = c.x + c.w / 2;
              svg.appendChild(s('line', { x1: cx, y1: 58, x2: cx, y2: 274, class: 'ca-lane' }));
              addBox(svg, c.id, c.x, 12, c.w, 46, c.lbl, c.val);
            });

            addWire(svg, 'm1', 'M85,92 L250,92', { label: '① ID 로그인 요청', lx: 168, ly: 80 });
            addWire(svg, 'm2', 'M250,132 L85,132', { label: '② TGT 발급 (자유이용권 교환권)', lx: 168, ly: 120 });
            addWire(svg, 'm3', 'M85,172 L416,172', { label: '③ TGT + 타임스탬프 제시 (서버 이용 요청)', lx: 250, ly: 160 });
            addWire(svg, 'm4', 'M416,212 L85,212', { label: '④ 서비스 티켓 발급 (해당 서버 전용 입장권)', lx: 250, ly: 200 });
            addWire(svg, 'm5', 'M85,252 L577,252', { label: '⑤ 서비스 티켓 제시 → 접속 승인 ✓ (SSO)', lx: 330, ly: 240 });
            return svg;
          },
          steps: [
            { on: ['CL', 'AS', 'm1'], txt: '① 사용자가 인증 서버(AS)에 ID로 로그인을 요청합니다(비밀번호는 네트워크로 직접 안 보냄).' },
            { on: ['AS', 'CL', 'm2'], acc: ['m2'], txt: '② AS가 신원을 확인하고 TGT(티켓을 받기 위한 티켓)를 발급합니다.' },
            { on: ['CL', 'TGS', 'm3'], txt: '③ 사용자가 티켓 발급 서버(TGS)에 TGT와 타임스탬프(재전송 방지)를 내밀며 서버 이용을 요청합니다.' },
            { on: ['TGS', 'CL', 'm4'], acc: ['m4'], txt: '④ TGS가 요청한 서버 전용 서비스 티켓을 발급합니다(다른 서버 쓸 때도 비밀번호 재입력 없이 반복=SSO).' },
            { on: ['CL', 'SRV', 'm5'], acc: ['SRV', 'm5'], txt: '⑤ 서비스 티켓을 서버에 제시해 접속 완료! 타임스탬프 때문에 시간 동기화 필수, KDC 장애=SPOF.' }
          ]
        }
      ]
    }
  };

  function expand(list, reg) {
    var out = [];
    (list || []).forEach(function (k) {
      if (k.slice(-1) === '*') {
        var pre = k.slice(0, -1);
        Object.keys(reg).forEach(function (rk) { if (rk.indexOf(pre) === 0) out.push(rk); });
      } else if (reg[k]) out.push(k);
    });
    return out;
  }

  function Player(wrap, key) {
    this.wrap = wrap;
    this.def = DEFS[key];
    this.tab = 0;
    this.step = 0;
    this.playing = false;
    this.slow = false;
    this.timer = null;
    this.reg = {};
    this.build();
  }

  Player.reduced = function () {
    return !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
  };

  Player.prototype.build = function () {
    var self = this, w = this.wrap;
    w.textContent = '';

    var top = h('div', 'ca-top');
    top.appendChild(h('div', 'ca-title', this.def.title));
    var tabs = h('div', 'ca-tabs');
    tabs.setAttribute('role', 'tablist');
    this.tabBtns = this.def.tabs.map(function (t, i) {
      var b = h('button', 'ca-tab', t.name);
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.addEventListener('click', function () { self.selectTab(i, true); });
      tabs.appendChild(b);
      return b;
    });
    top.appendChild(tabs);

    this.stage = h('div', 'ca-stage');

    var cap = h('div', 'ca-cap');
    cap.setAttribute('aria-live', 'polite');
    this.noEl = h('span', 'ca-step-no');
    this.txtEl = h('span', 'ca-step-txt');
    cap.appendChild(this.noEl);
    cap.appendChild(this.txtEl);

    var ctrl = h('div', 'ca-ctrl');
    this.btnPrev = h('button', 'ca-btn ca-prev', '◀ 이전');
    this.btnPlay = h('button', 'ca-btn ca-play', '▶ 재생');
    this.btnNext = h('button', 'ca-btn ca-next', '다음 ▶');
    this.btnReset = h('button', 'ca-btn ca-reset', '↺ 처음');
    this.btnSpd = h('button', 'ca-btn ca-spd', '1x');
    [this.btnPrev, this.btnPlay, this.btnNext, this.btnReset, this.btnSpd].forEach(function (b) {
      b.type = 'button';
      ctrl.appendChild(b);
    });
    this.btnPlay.setAttribute('aria-pressed', 'false');
    this.btnSpd.setAttribute('aria-pressed', 'false');

    this.btnPrev.addEventListener('click', function () { self.pause(); self.go(self.step - 1); });
    this.btnNext.addEventListener('click', function () { self.pause(); self.go(self.step + 1); });
    this.btnReset.addEventListener('click', function () { self.pause(); self.go(0); });
    this.btnPlay.addEventListener('click', function () { self.playing ? self.pause() : self.play(); });
    this.btnSpd.addEventListener('click', function () { self.setSlow(!self.slow); });

    w.addEventListener('keydown', function (e) {
      if (e.key === ' ' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') e.stopPropagation();
    });

    w.appendChild(top);
    w.appendChild(this.stage);
    w.appendChild(cap);
    w.appendChild(ctrl);
    w.setAttribute('data-ca-mounted', '1');
    this.selectTab(0, false);
  };

  Player.prototype.selectTab = function (i, autoPlay) {
    this.pause();
    this.tab = i;
    var t = this.def.tabs[i];
    this.tabBtns.forEach(function (b, j) {
      b.classList.toggle('is-active', j === i);
      b.setAttribute('aria-selected', j === i ? 'true' : 'false');
    });
    this.stage.textContent = '';
    this.reg = {};
    this.stage.appendChild(t.build(this.reg));
    this.go(0);
    if (autoPlay && !Player.reduced()) this.play();
  };

  Player.prototype.render = function () {
    var t = this.def.tabs[this.tab], reg = this.reg, i = this.step;
    var last = {}, accent = {}, vals = {}, grids = {};
    for (var sIdx = 0; sIdx <= i; sIdx++) {
      var st = t.steps[sIdx];
      expand(st.on, reg).forEach(function (k) { last[k] = sIdx; });
      expand(st.acc, reg).forEach(function (k) { accent[k] = true; });
      if (st.set) Object.keys(st.set).forEach(function (k) { vals[k] = st.set[k]; });
      if (st.grid) Object.keys(st.grid).forEach(function (k) { grids[k] = st.grid[k]; });
    }
    Object.keys(reg).forEach(function (k) {
      var r = reg[k], c = r.el.classList;
      c.remove('is-active', 'is-done', 'is-accent', 'is-dim');
      var state = !(k in last) ? 'dim' : (last[k] === i ? 'active' : 'done');
      c.add('is-' + state);
      if (accent[k]) c.add('is-accent');
      if (r.wire && r.arrow) {
        var mk = accent[k] ? 'gold' : (state === 'active' ? 'sky' : (state === 'done' ? 'ok' : 'dim'));
        r.el.setAttribute('marker-end', 'url(#' + r.uid + '-' + mk + ')');
      }
      if (r.lbl) {
        r.lbl.classList.remove('is-active', 'is-done', 'is-accent', 'is-dim');
        r.lbl.classList.add('is-' + state);
        if (accent[k]) r.lbl.classList.add('is-accent');
      }
      if (r.val) r.val.textContent = (k in vals) ? vals[k] : r.init;
      if (r.cells) {
        var src = grids[k] || r.init;
        r.cells.forEach(function (cell, j) { cell.textContent = src[j]; });
      }
    });
    var n = t.steps.length;
    this.noEl.textContent = (i + 1) + ' / ' + n;
    this.txtEl.textContent = t.steps[i].txt;
    this.btnPrev.disabled = i === 0;
    this.btnNext.disabled = i === n - 1;
  };

  Player.prototype.go = function (i) {
    var n = this.def.tabs[this.tab].steps.length;
    this.step = Math.max(0, Math.min(n - 1, i));
    this.render();
  };

  Player.prototype.play = function () {
    var self = this;
    var n = this.def.tabs[this.tab].steps.length;
    if (this.step >= n - 1) this.go(0);
    this.playing = true;
    this.btnPlay.textContent = '⏸ 정지';
    this.btnPlay.setAttribute('aria-pressed', 'true');
    this.btnPlay.classList.add('is-playing');
    clearTimeout(this.timer);
    (function tick() {
      self.timer = setTimeout(function () {
        if (!self.playing) return;
        if (self.step >= n - 1) { self.pause(); return; }
        self.go(self.step + 1);
        if (self.step >= n - 1) { self.pause(); return; }
        tick();
      }, self.slow ? SPEED.slow : SPEED.normal);
    })();
  };

  Player.prototype.pause = function () {
    this.playing = false;
    clearTimeout(this.timer);
    if (this.btnPlay) {
      this.btnPlay.textContent = '▶ 재생';
      this.btnPlay.setAttribute('aria-pressed', 'false');
      this.btnPlay.classList.remove('is-playing');
    }
  };

  Player.prototype.setSlow = function (v) {
    this.slow = v;
    this.btnSpd.textContent = v ? '0.6x' : '1x';
    this.btnSpd.setAttribute('aria-pressed', v ? 'true' : 'false');
    this.btnSpd.classList.toggle('is-active', v);
  };

  var STUDY_MAP = { 'p2-4': 'feistel', 'p2-5': 'des-aes', 'p2-6': 'modes', 'p2-7': 'rsa-dh', 'p2-10': 'sha3', 'p2-14': 'kerberos' };

  function mount(wrap) {
    if (!wrap || wrap.getAttribute('data-ca-mounted')) return wrap && wrap.__ca;
    var key = wrap.getAttribute('data-ca');
    if (!DEFS[key]) return null;
    wrap.__ca = new Player(wrap, key);
    return wrap.__ca;
  }

  function init() {
    Object.keys(STUDY_MAP).forEach(function (sid) {
      var sec = document.getElementById(sid);
      if (!sec || sec.querySelector('.ca-wrap')) return;
      var wrap = h('div', 'ca-wrap');
      wrap.setAttribute('data-ca', STUDY_MAP[sid]);
      var slot = sec.querySelector('.ca-slot[data-ca="' + STUDY_MAP[sid] + '"]');
      var body = sec.querySelector('.fused > .fz.body');
      var hd = body && body.querySelector(':scope > .fz-hd');
      var cols = sec.querySelector('.cols');
      if (slot) slot.parentNode.replaceChild(wrap, slot);
      else if (hd) hd.parentNode.insertBefore(wrap, hd.nextSibling);
      else if (cols) cols.parentNode.insertBefore(wrap, cols);
      else sec.appendChild(wrap);
      mount(wrap);
    });
  }

  global.CryptoAnim = { version: '2.0.0', DEFS: DEFS, STUDY_MAP: STUDY_MAP, mount: mount, init: init };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
