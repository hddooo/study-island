/*!
 * crypto-anim.js — 암호학 6종 단계별 인터랙티브 애니메이션 엔진 (study-island v9)
 *
 *  - 순수 바닐라 JS · 외부 의존성 없음 · CSP 준수 (inline 핸들러/eval/new Function/innerHTML 미사용,
 *    이벤트는 addEventListener 만, 화면 상태는 클래스 토글과 textContent 로만 바꿈)
 *  - 공통 DOM 규격 (crypto-anim.css 와 맞물림)
 *      .ca-wrap[data-ca]
 *        .ca-top > .ca-title + .ca-tabs > .ca-tab(.is-active)
 *        .ca-stage > (.ca-row | .ca-lane) > .ca-box(.ca-val) / .ca-arrow / .ca-grid4 > .ca-cell
 *        .ca-cap > .ca-step-no + .ca-step-txt
 *        .ca-ctrl > .ca-btn.ca-prev / .ca-play / .ca-next / .ca-reset / .ca-spd
 *      상태 클래스: .is-active(지금 단계) .is-done(지난 단계) .is-accent(핵심 결과) .is-dim(아직 등장 전)
 *      구조 보조 클래스(규격 외 2종): .ca-row(가로 줄) .ca-lane(세로 줄)
 *  - 사용: <div class="ca-wrap" data-ca="feistel"></div> 만 두면 자동 마운트
 *      data-ca = feistel | des-aes | modes | rsa-dh | sha3 | kerberos
 *  - study-island: CryptoAnim.autoMountStudyIsland() 가 p2-4·p2-5·p2-6·p2-7·p2-10·p2-14 에 자동 삽입
 */
(function (global) {
  'use strict';

  var SPEED = { normal: 1800, slow: 2800 };
  var STATES = ['is-active', 'is-done', 'is-accent', 'is-dim'];

  // ------------------------------------------------------------------ 노드 생성 헬퍼 (정의용)
  function box(k, lbl, val) { return { t: 'box', k: k, lbl: lbl || '', val: val === undefined ? '' : val }; }
  function arrow(k, txt) { return { t: 'arrow', k: k, txt: txt }; }
  function grid(k, cells) { return { t: 'grid', k: k, cells: cells }; }
  function row() { return { t: 'row', items: [].slice.call(arguments) }; }
  function lane() { return { t: 'lane', items: [].slice.call(arguments) }; }
  function hex(list) { return list.split(' '); }

  // ------------------------------------------------------------------ 6종 정의
  var AES_IN = hex('19 a0 9a e9 3d f4 c6 f8 e3 e2 8d 48 be 2b 2a 08');
  var AES_SUB = hex('d4 e0 b8 1e 27 bf b4 41 11 98 5d 52 ae f1 e5 30');
  var AES_SHIFT = hex('d4 e0 b8 1e bf b4 41 27 5d 52 11 98 30 ae f1 e5');
  var AES_MIX = hex('04 e0 48 28 66 cb f8 06 81 19 d3 26 e5 9a 7a 4c');
  var AES_KEY = hex('a0 88 23 2a fa 54 a3 6c fe 2c 39 76 17 b1 39 05');
  var AES_ARK = hex('a4 68 6b 02 9c 9f 5b 6a 7f 35 ea 50 f2 2b 43 49');
  var DES_ROW3 = [1, 10, 13, 0, 6, 9, 8, 7, 4, 15, 14, 3, 11, 5, 2, 12].map(function (v, c) {
    return c + '열 ' + (v < 10 ? '0' : '') + v;
  });

  function modeLanes(l1, l2, link, dec) {
    return [row(lane.apply(null, l1), arrow(link[0], link[1]), lane.apply(null, l2)), row(dec)];
  }

  var DEFS = {
    feistel: {
      title: 'Feistel · SPN — 블록 암호의 두 뼈대',
      tabs: [
        {
          name: 'Feistel 암호→복호',
          stage: [
            row(box('L0', 'L0', '1010'), box('R0', 'R0', '1100')),
            row(arrow('aR', 'R0 그대로 ↓'), box('K1', '라운드 키', 'K1'), box('F', 'F(R0, K1)', '?'), box('X', 'L0 ⊕ F', '?')),
            row(box('L1', 'L1', '?'), box('R1', 'R1', '?')),
            row(box('DR0', '복호 ① R0 = L1', '?'), box('DF', '복호 ② F 재계산', '?'), box('DL0', '복호 ③ R1 ⊕ F', '?'))
          ],
          steps: [
            { on: ['L0', 'R0'], txt: '평문 8비트를 반으로 나눠 왼쪽 L0=1010, 오른쪽 R0=1100으로 둡니다.' },
            { on: ['aR', 'L1'], set: { L1: '1100' }, txt: '오른쪽 R0는 손대지 않고 그대로 다음 줄 왼쪽 L1(=1100)으로 내려갑니다.' },
            { on: ['K1', 'F'], set: { F: '0111' }, txt: 'R0와 라운드 키 K1을 F 함수에 넣으면 F(R0, K1) = 0111이 나옵니다.' },
            { on: ['X', 'R1'], set: { X: '1010 ⊕ 0111', R1: '1101' }, acc: ['R1'], txt: '왼쪽 L0와 F 결과를 XOR: 1010 ⊕ 0111 = 1101 → 새 오른쪽 R1이 됩니다.' },
            { on: ['L1', 'R1', 'DR0'], set: { DR0: '1100' }, txt: '복호: 암호문 (L1, R1)에서 L1이 곧 R0(1100)입니다 — 그대로 내려온 값이라 바로 꺼내 씁니다.' },
            { on: ['DF'], set: { DF: '0111' }, txt: '같은 K1로 F(R0, K1)를 다시 계산하면 똑같이 0111 — F는 거꾸로 풀 필요가 없습니다.' },
            { on: ['DL0'], set: { DL0: '1101 ⊕ 0111 = 1010' }, acc: ['DL0', 'L0'], txt: 'R1 ⊕ F = 1101 ⊕ 0111 = 1010 = L0 원상복구! 같은 값을 두 번 XOR하면 제자리입니다.' }
          ]
        },
        {
          name: 'SPN',
          stage: [
            row(box('i0', '블록1', '1010'), box('i1', '블록2', '1100'), box('i2', '블록3', '0011'), box('i3', '블록4', '0101')),
            row(arrow('aS', '↓ S-box 치환 (값 바꾸기)')),
            row(box('s0', '', '1111'), box('s1', '', '0100'), box('s2', '', '1011'), box('s3', '', '0000')),
            row(arrow('aP', '↓ P-box 자리 섞기')),
            row(box('p0', '', '1010'), box('p1', '', '1100'), box('p2', '', '1010'), box('p3', '', '1010')),
            row(arrow('aK', '↓ ⊕ 라운드 키 0110 0011 1001 0101')),
            row(box('k0', '', '1100'), box('k1', '', '1111'), box('k2', '', '0011'), box('k3', '', '1111')),
            row(arrow('aD', '복호: ⊕키 → 역 P-box → 역 S-box')),
            row(box('d0', '', '?'), box('d1', '', '?'), box('d2', '', '?'), box('d3', '', '?'))
          ],
          steps: [
            { on: ['i*'], txt: '평문 16비트를 4비트씩 4블록으로 나눕니다: 1010 1100 0011 0101.' },
            { on: ['aS', 's*'], txt: 'S-box: 4블록 모두 표를 보고 다른 값으로 바꿉니다(1010→1111) — 혼돈(Confusion).' },
            { on: ['aP', 'p*'], txt: 'P-box: 블록끼리 비트 자리를 섞어 한 비트 변화가 전체로 퍼지게 합니다 — 확산(Diffusion).' },
            { on: ['aK', 'k*'], acc: ['k*'], txt: '라운드 키를 XOR해 키를 섞으면 1라운드 끝 (실제로는 이 과정을 여러 라운드 반복).' },
            { on: ['aD', 'd*'], set: { d0: '1010', d1: '1100', d2: '1010', d3: '1010' }, txt: '복호 ①: 같은 라운드 키를 다시 XOR → 1010 1100 1010 1010.' },
            { on: ['d*'], set: { d0: '1111', d1: '0100', d2: '1011', d3: '0000' }, txt: '복호 ②: 역 P-box로 섞였던 비트 자리를 원래대로 되돌립니다.' },
            { on: ['d*'], set: { d0: '1010', d1: '1100', d2: '0011', d3: '0101' }, acc: ['d*'], txt: '복호 ③: 역 S-box로 값을 되돌리면 평문 복구 — SPN은 복호용 역회로가 따로 필요합니다.' }
          ]
        }
      ]
    },

    'des-aes': {
      title: 'DES S-Box · AES 4단계',
      tabs: [
        {
          name: 'DES S-Box',
          stage: [
            row(box('IN', '입력 6비트', '1 0111 1')),
            row(box('RW', '양 끝 비트', '?'), box('CL', '가운데 4비트', '?')),
            row(box('r0', '0행', ''), box('r1', '1행', ''), box('r2', '2행', ''), box('r3', '3행', '')),
            row(grid('G', DES_ROW3)),
            row(box('OUT', '출력 4비트', '?'))
          ],
          steps: [
            { on: ['IN'], txt: '입력 101111을 양 끝 1비트씩과 가운데 4비트로 나눠 "1 0111 1"로 봅니다.' },
            { on: ['RW', 'r*'], set: { RW: '1·1 → 11₂ = 3' }, acc: ['r3'], txt: '양 끝 비트 1과 1을 붙이면 11₂ = 3 → S-Box의 3행을 고릅니다.' },
            { on: ['CL', 'G', 'G.*'], set: { CL: '0111₂ = 7' }, txt: '가운데 0111₂ = 7 → 7열을 찾습니다. 3행에는 0~15열까지 16칸이 있습니다.' },
            { on: ['G.7'], acc: ['G.7'], txt: '3행과 7열이 만나는 칸의 값은 07입니다.' },
            { on: ['OUT'], set: { OUT: '07 → 0111' }, acc: ['OUT'], txt: '07을 4비트로 쓰면 0111 — 6비트가 들어가 4비트가 나옵니다(DES의 비선형 핵심 부품).' }
          ]
        },
        {
          name: 'AES 4단계',
          stage: [
            row(grid('A', AES_IN), grid('K', AES_KEY)),
            row(arrow('aA', 'State(4×4 바이트)'), arrow('aK', '라운드 키'))
          ],
          steps: [
            { on: ['A', 'A.*', 'aA'], txt: '128비트 블록을 4×4 = 16바이트 격자(State)에 채웁니다.' },
            { on: ['A.*'], grid: { A: AES_SUB }, txt: 'SubBytes: 16칸 모두 S-box 표로 값을 바꿉니다(19→d4). 자리는 그대로, 값만 변해요.' },
            { on: ['A.4', 'A.5', 'A.6', 'A.7', 'A.8', 'A.9', 'A.10', 'A.11', 'A.12', 'A.13', 'A.14', 'A.15'], grid: { A: AES_SHIFT }, txt: 'ShiftRows: 1행은 1칸, 2행은 2칸, 3행은 3칸 왼쪽으로 밀어 돌립니다(0행은 그대로).' },
            { on: ['A.*'], grid: { A: AES_MIX }, txt: 'MixColumns: 세로 한 열(4바이트)씩 섞어 열 안의 바이트가 서로 영향을 주게 합니다.' },
            { on: ['K', 'K.*', 'aK', 'A.*'], grid: { A: AES_ARK }, acc: ['A.*'], txt: 'AddRoundKey: 라운드 키와 칸끼리 XOR하면 1라운드 끝(04 ⊕ a0 = a4).' },
            { on: ['A'], txt: '이 4단계를 AES-128은 10라운드 반복하고, 마지막 라운드만 MixColumns를 뺍니다.' }
          ]
        }
      ]
    },

    modes: {
      title: '블록 암호 운용 모드 5종 — 평문 P1·P2가 내려가는 길',
      tabs: [
        {
          name: 'ECB',
          stage: modeLanes(
            [box('P1', '평문', 'P1'), arrow('a1', '↓'), box('E1', '암호화', 'E_K'), arrow('b1', '↓'), box('C1', '암호문', 'C1')],
            [box('P2', '평문', 'P2'), arrow('a2', '↓'), box('E2', '암호화', 'E_K'), arrow('b2', '↓'), box('C2', '암호문', 'C2')],
            ['L', '연결 없음'], box('DEC', '복호', 'C → D_K → P (블록마다 따로)')),
          steps: [
            { on: ['P1', 'P2'], txt: '평문을 같은 크기 블록 P1, P2로 자릅니다.' },
            { on: ['a1', 'E1', 'b1', 'C1'], txt: 'ECB: P1을 키 K로 그대로 암호화하면 C1입니다.' },
            { on: ['a2', 'E2', 'b2', 'C2', 'L'], txt: 'P2도 따로 암호화해 C2 — 블록끼리 전혀 연결되지 않습니다.' },
            { on: ['C1', 'C2'], acc: ['C1', 'C2'], txt: '그래서 같은 평문 블록이면 같은 암호문이 나와 무늬(패턴)가 그대로 드러납니다.' },
            { on: ['DEC'], txt: '복호는 각 블록을 D_K로 따로 풀면 끝 — 단순하지만 가장 취약한 모드입니다.' }
          ]
        },
        {
          name: 'CBC',
          stage: modeLanes(
            [box('P1', '평문', 'P1'), box('X1', '⊕', 'IV'), box('E1', '암호화', 'E_K'), box('C1', '암호문', 'C1')],
            [box('P2', '평문', 'P2'), box('X2', '⊕', 'C1'), box('E2', '암호화', 'E_K'), box('C2', '암호문', 'C2')],
            ['L', 'C1 → 다음 블록 ⊕'], box('DEC', '복호', 'C2 → D_K → ⊕ C1 → P2')),
          steps: [
            { on: ['P1', 'P2'], txt: '평문을 블록 P1, P2로 자릅니다.' },
            { on: ['X1'], txt: 'CBC: P1에 초기값 IV를 먼저 XOR합니다.' },
            { on: ['E1', 'C1'], txt: '그 결과를 E_K로 암호화하면 C1입니다.' },
            { on: ['L', 'X2'], txt: 'C1이 다음 블록으로 내려가 P2와 XOR됩니다 — 앞 블록이 뒤 블록에 사슬처럼 연결(Chaining).' },
            { on: ['E2', 'C2'], acc: ['C2'], txt: 'E_K로 암호화해 C2 — 앞 블록이 하나만 달라도 뒤 암호문이 전부 달라집니다.' },
            { on: ['DEC'], txt: '복호: C2를 D_K로 풀고 C1과 XOR하면 P2 — CBC 복호에는 D_K(복호 함수)가 필요합니다.' }
          ]
        },
        {
          name: 'CFB',
          stage: modeLanes(
            [box('I1', '입력', 'IV'), box('E1', '암호화', 'E_K(IV)'), box('X1', '⊕', 'P1'), box('C1', '암호문', 'C1')],
            [box('I2', '입력', 'C1'), box('E2', '암호화', 'E_K(C1)'), box('X2', '⊕', 'P2'), box('C2', '암호문', 'C2')],
            ['L', 'C1 → 다음 E_K 입력'], box('DEC', '복호', 'E_K(C1) ⊕ C2 → P2  (D_K 불필요)')),
          steps: [
            { on: ['I1'], txt: 'CFB는 평문이 아니라 IV를 먼저 E_K에 넣습니다.' },
            { on: ['E1'], txt: 'E_K(IV)로 키스트림(XOR용 비밀 값)을 만듭니다.' },
            { on: ['X1', 'C1'], txt: '키스트림 ⊕ P1 = C1.' },
            { on: ['L', 'I2', 'E2'], txt: '나온 암호문 C1을 다시 E_K에 넣어 다음 키스트림을 만듭니다(암호문 피드백).' },
            { on: ['X2', 'C2'], txt: '키스트림 ⊕ P2 = C2.' },
            { on: ['DEC', 'E2'], acc: ['E2'], txt: '복호: 받은 C1로 같은 E_K(C1)을 다시 만들어 C2와 XOR → P2. D_K 없이 E_K만 재사용!' }
          ]
        },
        {
          name: 'OFB',
          stage: modeLanes(
            [box('I1', '입력', 'IV'), box('E1', '암호화', 'O1 = E_K(IV)'), box('X1', '⊕', 'P1'), box('C1', '암호문', 'C1')],
            [box('I2', '입력', 'O1'), box('E2', '암호화', 'O2 = E_K(O1)'), box('X2', '⊕', 'P2'), box('C2', '암호문', 'C2')],
            ['L', 'O1 → 다음 E_K 입력'], box('DEC', '복호', '같은 O1·O2 ⊕ C → P  (D_K 불필요)')),
          steps: [
            { on: ['I1', 'E1'], txt: 'OFB: IV를 E_K로 암호화해 키스트림 O1을 만듭니다.' },
            { on: ['X1', 'C1'], txt: 'O1 ⊕ P1 = C1.' },
            { on: ['L', 'I2', 'E2'], txt: '암호문이 아니라 O1 자체를 다시 E_K에 넣어 O2를 만듭니다(출력 피드백).' },
            { on: ['X2', 'C2'], txt: 'O2 ⊕ P2 = C2 — 키스트림은 평문과 무관해 미리 계산해 둘 수 있습니다.' },
            { on: ['DEC', 'E1', 'E2'], acc: ['E1', 'E2'], txt: '복호: 같은 IV로 O1·O2를 다시 만들어 C와 XOR — E_K만 재사용, 비트 오류도 번지지 않습니다.' }
          ]
        },
        {
          name: 'CTR',
          stage: modeLanes(
            [box('I1', '입력', 'Nonce‖1'), box('E1', '암호화', 'E_K'), box('X1', '⊕', 'P1'), box('C1', '암호문', 'C1')],
            [box('I2', '입력', 'Nonce‖2'), box('E2', '암호화', 'E_K'), box('X2', '⊕', 'P2'), box('C2', '암호문', 'C2')],
            ['L', '블록끼리 연결 없음 → 병렬'], box('DEC', '복호', '같은 카운터 E_K ⊕ C → P  (D_K 불필요)')),
          steps: [
            { on: ['I1', 'I2'], txt: 'CTR: 고유값(Nonce) 뒤에 카운터 1, 2, …를 붙인 입력을 준비합니다.' },
            { on: ['E1', 'E2', 'L'], txt: '각 카운터를 E_K로 암호화해 키스트림을 만듭니다 — 블록끼리 독립이라 동시에(병렬) 계산 가능.' },
            { on: ['X1', 'C1', 'X2', 'C2'], txt: '키스트림 ⊕ P1 = C1, 키스트림 ⊕ P2 = C2.' },
            { on: ['DEC', 'E1', 'E2'], acc: ['E1', 'E2'], txt: '복호도 같은 카운터를 E_K로 암호화해 C와 XOR — 원하는 블록부터 바로 풀 수 있습니다.' }
          ]
        }
      ]
    },

    'rsa-dh': {
      title: 'RSA · Diffie-Hellman — 작은 숫자로 따라하기',
      tabs: [
        {
          name: 'RSA',
          stage: [
            row(box('P', '소수 p', '3'), box('Q', '소수 q', '11')),
            row(box('N', 'n = p × q', '?'), box('PHI', 'φ(n) = (p−1)(q−1)', '?')),
            row(box('E', '공개키 e', '?'), box('D', '개인키 d', '?')),
            row(box('M', '평문 M', '2'), arrow('AC', 'C = Mᵉ mod n →'), box('C', '암호문 C', '?'), arrow('AD', 'M = Cᵈ mod n →'), box('M2', '복원 M', '?'))
          ],
          steps: [
            { on: ['P', 'Q'], txt: '서로 다른 두 소수 p=3, q=11을 고릅니다(비밀).' },
            { on: ['N'], set: { N: '3 × 11 = 33' }, txt: 'n = 3 × 11 = 33 — 모두에게 공개되는 값입니다.' },
            { on: ['PHI'], set: { PHI: '2 × 10 = 20' }, txt: 'φ(n) = (3−1)×(11−1) = 20 — 키를 만들 때만 쓰는 비밀 값입니다.' },
            { on: ['E'], set: { E: '3' }, txt: '20과 서로소인 e=3을 고르면 공개키 (e, n) = (3, 33).' },
            { on: ['D'], set: { D: '7' }, acc: ['D'], txt: 'e×d를 20으로 나눈 나머지가 1이 되는 d=7(3×7=21) → 개인키 (7, 33).' },
            { on: ['M', 'AC', 'C'], set: { C: '2³ mod 33 = 8' }, txt: '평문 M=2를 공개키로 암호화: C = 2³ mod 33 = 8.' },
            { on: ['AD', 'M2'], set: { M2: '8⁷ mod 33 = 2' }, acc: ['M2'], txt: '개인키로 복호: 8⁷ mod 33 = 2 — d를 가진 사람만 원래 2로 되돌립니다.' }
          ]
        },
        {
          name: 'Diffie-Hellman',
          stage: [
            row(box('PUB', '공개값', 'p = 23, g = 5')),
            row(
              lane(box('A1', 'Alice 비밀', 'a = 6'), box('A2', 'Alice 계산', '?'), box('A3', 'Alice가 받은 값', '?'), box('A4', 'Alice 공유키', '?')),
              arrow('X', '공개 채널 교환'),
              lane(box('B1', 'Bob 비밀', 'b = 4'), box('B2', 'Bob 계산', '?'), box('B3', 'Bob이 받은 값', '?'), box('B4', 'Bob 공유키', '?'))
            )
          ],
          steps: [
            { on: ['PUB'], txt: '모두가 아는 공개값: 소수 p=23, 생성자 g=5.' },
            { on: ['A1', 'B1'], txt: 'Alice는 a=6, Bob은 b=4를 각자 비밀로 고르고 절대 보내지 않습니다.' },
            { on: ['A2', 'B2'], set: { A2: '5⁶ mod 23 = 8', B2: '5⁴ mod 23 = 4' }, txt: '각자 계산: Alice는 5⁶ mod 23 = 8, Bob은 5⁴ mod 23 = 4.' },
            { on: ['X', 'A3', 'B3'], set: { A3: 'B = 4', B3: 'A = 8' }, txt: '8과 4만 공개 채널로 맞바꿉니다 — 도청자도 보지만 a, b는 모릅니다.' },
            { on: ['A4', 'B4'], set: { A4: '4⁶ mod 23 = 2', B4: '8⁴ mod 23 = 2' }, acc: ['A4', 'B4'], txt: 'Alice 4⁶ mod 23 = 2, Bob 8⁴ mod 23 = 2 → 같은 비밀키 2를 공유!' },
            { on: ['X'], txt: '8·4에서 a·b를 거꾸로 구하기는 이산대수 문제라 어렵습니다(단, 인증이 없으면 중간자 공격에 취약).' }
          ]
        }
      ]
    },

    sha3: {
      title: 'SHA-3 스펀지 구조 — 흡수(Absorbing) → 짜내기(Squeezing)',
      tabs: [
        {
          name: 'SHA-3 스펀지',
          stage: [
            row(box('MSG', '메시지 + 패딩', 'P1 | P2')),
            row(box('SR', '상태 r (비트율)', '0…0'), box('SC', '상태 c (용량)', '0…0')),
            row(box('X1', '흡수 ①', 'P1 ⊕ r'), arrow('f1', '→'), box('F1', '섞기', 'f'), box('X2', '흡수 ②', 'P2 ⊕ r'), arrow('f2', '→'), box('F2', '섞기', 'f')),
            row(box('Z1', '짜내기 ①', 'Z1 = r'), box('F3', '섞기', 'f'), box('Z2', '짜내기 ②', 'Z2 = r')),
            row(box('OUT', '해시값', 'Z1‖Z2 앞부분'))
          ],
          steps: [
            { on: ['MSG'], txt: '메시지에 패딩을 붙여 r비트 크기 블록 P1, P2로 자릅니다.' },
            { on: ['SR', 'SC'], txt: '내부 상태는 r(비트율) + c(용량) 칸이고 처음엔 모두 0입니다.' },
            { on: ['X1', 'f1', 'F1'], txt: '흡수 ①: P1을 r 부분에 XOR하고 섞는 함수 f(Keccak-f)를 돌립니다.' },
            { on: ['X2', 'f2', 'F2'], txt: '흡수 ②: P2도 r에 XOR하고 f — 메시지를 스펀지처럼 다 빨아들였습니다.' },
            { on: ['Z1'], txt: '짜내기 ①: 상태의 r 부분을 그대로 꺼내 Z1로 씁니다.' },
            { on: ['F3', 'Z2'], txt: '짜내기 ②: f를 한 번 더 돌린 뒤 r 부분을 꺼내 Z2.' },
            { on: ['OUT'], acc: ['OUT', 'SC'], txt: 'Z1‖Z2를 원하는 길이로 잘라 해시값 완성 — c 부분은 밖으로 안 나가 안전성을 지킵니다.' }
          ]
        }
      ]
    },

    kerberos: {
      title: '커버로스 인증 흐름 — AS → TGS → 서버',
      tabs: [
        {
          name: 'Kerberos 3단계',
          stage: [
            row(box('CL', '사용자', 'Client'), box('AS', 'KDC', 'AS (인증 서버)'), box('TGS', 'KDC', 'TGS (티켓 발급)'), box('SV', '서비스', '서버')),
            lane(
              arrow('K1', '① Client → AS : 사용자 ID로 인증 요청'),
              arrow('K2', '② AS → Client : TGT + 세션키'),
              arrow('K3', '③ Client → TGS : TGT + 인증자, 서비스 요청'),
              arrow('K4', '④ TGS → Client : 서비스 티켓'),
              arrow('K5', '⑤ Client → 서버 : 서비스 티켓 + 인증자'),
              arrow('K6', '⑥ 서버 → Client : 확인 → 서비스 이용')
            )
          ],
          steps: [
            { on: ['CL', 'AS', 'K1'], txt: '로그인하면 Client가 AS(인증 서버)에 ID를 보냅니다 — 패스워드 자체는 네트워크로 보내지 않습니다.' },
            { on: ['AS', 'K2'], txt: 'AS가 TGT(티켓 발급용 티켓)와 세션키를 패스워드 기반 키로 잠가 돌려줍니다 — 본인만 열 수 있음.' },
            { on: ['TGS', 'K3'], txt: '서비스가 필요하면 TGT와 인증자(타임스탬프)를 TGS에 제출 — 패스워드를 다시 칠 필요 없음(SSO).' },
            { on: ['TGS', 'K4'], txt: 'TGS가 그 서버 전용 서비스 티켓을 발급합니다.' },
            { on: ['SV', 'K5'], txt: 'Client가 서비스 티켓과 인증자를 서버에 제출합니다.' },
            { on: ['SV', 'K6'], acc: ['K6'], txt: '서버가 티켓을 확인하면 이용 허용 — 티켓 유효기간으로 재전송을 막지만 시계(시간 동기화)가 맞아야 합니다.' }
          ]
        }
      ]
    }
  };

  // ------------------------------------------------------------------ DOM 유틸
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = text;
    return e;
  }

  function buildNode(n, reg) {
    var e;
    if (n.t === 'row' || n.t === 'lane') {
      e = el('div', n.t === 'row' ? 'ca-row' : 'ca-lane');
      n.items.forEach(function (c) { e.appendChild(buildNode(c, reg)); });
      return e;
    }
    if (n.t === 'box') {
      e = el('div', 'ca-box');
      if (n.lbl) e.appendChild(document.createTextNode(n.lbl));
      var v = el('span', 'ca-val', n.val);
      e.appendChild(v);
      reg[n.k] = { el: e, val: v, init: n.val };
      return e;
    }
    if (n.t === 'arrow') {
      e = el('div', 'ca-arrow', n.txt);
      e.setAttribute('aria-hidden', 'false');
      reg[n.k] = { el: e };
      return e;
    }
    if (n.t === 'grid') {
      e = el('div', 'ca-grid4');
      reg[n.k] = { el: e, cells: [], init: n.cells.slice() };
      n.cells.forEach(function (c, i) {
        var cell = el('div', 'ca-cell', c);
        e.appendChild(cell);
        reg[n.k].cells.push(cell);
        reg[n.k + '.' + i] = { el: cell };
      });
      return e;
    }
    throw new Error('crypto-anim: 알 수 없는 노드 ' + n.t);
  }

  function expand(keys, reg) {
    var out = [];
    (keys || []).forEach(function (k) {
      if (k.charAt(k.length - 1) === '*') {
        var pre = k.slice(0, -1);
        Object.keys(reg).forEach(function (r) { if (r.indexOf(pre) === 0 && r !== pre.replace(/\.$/, '')) out.push(r); });
      } else if (reg[k]) {
        out.push(k);
      }
    });
    return out;
  }

  // ------------------------------------------------------------------ 인스턴스
  function Player(wrap, def) {
    this.wrap = wrap;
    this.def = def;
    this.tab = 0;
    this.step = 0;
    this.timer = null;
    this.playing = false;
    this.slow = false;
    this.seen = false;
    this.ended = false;
    this.build();
  }

  Player.prototype.build = function () {
    var self = this, w = this.wrap, id = 'ca-' + (w.getAttribute('data-ca') || 'x') + '-' + (++Player.seq);
    while (w.firstChild) w.removeChild(w.firstChild);

    var top = el('div', 'ca-top');
    top.appendChild(el('div', 'ca-title', this.def.title));
    var tabs = el('div', 'ca-tabs');
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', this.def.title);
    this.tabBtns = this.def.tabs.map(function (t, i) {
      var b = el('button', 'ca-tab', t.name);
      b.type = 'button';
      b.id = id + '-tab' + i;
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-controls', id + '-stage');
      b.addEventListener('click', function () { self.selectTab(i, true); });
      tabs.appendChild(b);
      return b;
    });
    top.appendChild(tabs);

    this.stage = el('div', 'ca-stage');
    this.stage.id = id + '-stage';
    this.stage.setAttribute('role', 'tabpanel');

    var cap = el('div', 'ca-cap');
    cap.setAttribute('aria-live', 'polite');
    this.noEl = el('span', 'ca-step-no');
    this.txtEl = el('span', 'ca-step-txt');
    cap.appendChild(this.noEl);
    cap.appendChild(this.txtEl);

    var ctrl = el('div', 'ca-ctrl');
    this.btnPrev = el('button', 'ca-btn ca-prev', '◀ 이전');
    this.btnPlay = el('button', 'ca-btn ca-play', '▶ 재생');
    this.btnNext = el('button', 'ca-btn ca-next', '다음 ▶');
    this.btnReset = el('button', 'ca-btn ca-reset', '↺ 처음');
    this.btnSpd = el('button', 'ca-btn ca-spd', '느리게');
    [this.btnPrev, this.btnPlay, this.btnNext, this.btnReset, this.btnSpd].forEach(function (b) { b.type = 'button'; ctrl.appendChild(b); });
    this.btnPlay.setAttribute('aria-pressed', 'false');
    this.btnSpd.setAttribute('aria-pressed', 'false');
    this.btnSpd.title = '단계 간격 1.8초 ↔ 2.8초';

    this.btnPrev.addEventListener('click', function () { self.pause(); self.go(self.step - 1); });
    this.btnNext.addEventListener('click', function () { self.pause(); self.go(self.step + 1); });
    this.btnReset.addEventListener('click', function () { self.pause(); self.go(0); });
    this.btnPlay.addEventListener('click', function () { self.playing ? self.pause() : self.play(); });
    this.btnSpd.addEventListener('click', function () { self.setSlow(!self.slow); });

    // 키보드: 바깥 앱(study-island)의 Space=암기모드 · ←/→=소단원 이동 단축키와 충돌하지 않게 여기서 멈춤
    w.addEventListener('keydown', function (e) {
      var k = e.key;
      if (k !== ' ' && k !== 'Enter' && k !== 'ArrowLeft' && k !== 'ArrowRight' && k !== 'Home' && k !== 'End') return;
      e.stopPropagation();
      var tabIdx = self.tabBtns.indexOf(e.target);
      if (tabIdx >= 0 && (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'Home' || k === 'End')) {
        e.preventDefault();
        var n = self.tabBtns.length;
        var j = k === 'Home' ? 0 : k === 'End' ? n - 1 : (tabIdx + (k === 'ArrowRight' ? 1 : -1) + n) % n;
        self.selectTab(j, true);
        self.tabBtns[j].focus();
      } else if (tabIdx < 0 && (k === 'ArrowLeft' || k === 'ArrowRight')) {
        e.preventDefault();
        self.pause();
        self.go(self.step + (k === 'ArrowRight' ? 1 : -1));
      }
    });

    w.appendChild(top);
    w.appendChild(this.stage);
    w.appendChild(cap);
    w.appendChild(ctrl);
    w.setAttribute('data-ca-mounted', '1');
    this.selectTab(0, false);
  };

  Player.seq = 0;

  Player.prototype.selectTab = function (i, userAction) {
    this.pause();
    this.tab = i;
    var t = this.def.tabs[i];
    this.tabBtns.forEach(function (b, j) {
      b.classList.toggle('is-active', j === i);
      b.setAttribute('aria-selected', j === i ? 'true' : 'false');
      b.tabIndex = j === i ? 0 : -1;
    });
    this.stage.setAttribute('aria-labelledby', this.tabBtns[i].id);
    while (this.stage.firstChild) this.stage.removeChild(this.stage.firstChild);
    this.reg = {};
    var reg = this.reg, stage = this.stage;
    t.stage.forEach(function (n) { stage.appendChild(buildNode(n, reg)); });
    this.go(0);
    if (userAction && !Player.reduced()) this.play();
  };

  Player.prototype.render = function () {
    var t = this.def.tabs[this.tab], reg = this.reg, i = this.step, last = {}, accent = {}, vals = {}, grids = {};
    for (var s = 0; s <= i; s++) {
      var st = t.steps[s];
      expand(st.on, reg).forEach(function (k) { last[k] = s; });
      expand(st.acc, reg).forEach(function (k) { accent[k] = true; });
      if (st.set) Object.keys(st.set).forEach(function (k) { vals[k] = st.set[k]; });
      if (st.grid) Object.keys(st.grid).forEach(function (k) { grids[k] = st.grid[k]; });
    }
    Object.keys(reg).forEach(function (k) {
      var r = reg[k], c = r.el.classList;
      STATES.forEach(function (x) { c.remove(x); });
      if (k in last) c.add(last[k] === i ? 'is-active' : 'is-done');
      else c.add('is-dim');
      if (accent[k]) c.add('is-accent');
      if (r.val) r.val.textContent = k in vals ? vals[k] : r.init;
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
    this.ended = false;
    this.render();
  };

  Player.prototype.interval = function () { return this.slow ? SPEED.slow : SPEED.normal; };

  Player.prototype.schedule = function () {
    var self = this;
    clearTimeout(this.timer);
    this.timer = setTimeout(function () {
      var n = self.def.tabs[self.tab].steps.length;
      if (self.step >= n - 1) { self.pause(true); return; }
      self.go(self.step + 1);
      if (self.step >= n - 1) self.pause(true);
      else self.schedule();
    }, this.interval());
  };

  Player.prototype.play = function () {
    var n = this.def.tabs[this.tab].steps.length;
    if (this.step >= n - 1) this.go(0);   // 끝에서 재생 → 처음부터
    this.playing = true;
    this.wrap.classList.add('is-playing');
    this.btnPlay.textContent = '❚❚ 일시정지';
    this.btnPlay.setAttribute('aria-pressed', 'true');
    this.schedule();
  };

  Player.prototype.pause = function (ended) {
    clearTimeout(this.timer);
    this.timer = null;
    this.playing = false;
    this.ended = !!ended;
    this.wrap.classList.remove('is-playing');
    if (this.btnPlay) {
      this.btnPlay.textContent = ended ? '↻ 다시 재생' : '▶ 재생';
      this.btnPlay.setAttribute('aria-pressed', 'false');
    }
  };

  Player.prototype.setSlow = function (on) {
    this.slow = on;
    this.btnSpd.textContent = on ? '보통 속도' : '느리게';
    this.btnSpd.setAttribute('aria-pressed', on ? 'true' : 'false');
    this.btnSpd.classList.toggle('is-active', on);
    if (this.playing) this.schedule();   // 바뀐 간격으로 다음 단계 다시 예약
  };

  // 화면에 처음 보일 때 1회 자동재생, 화면 밖으로 나가면 일시정지
  Player.prototype.observe = function () {
    var self = this;
    if (!('IntersectionObserver' in global)) return;
    this.io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting && en.intersectionRatio >= 0.35) {
          if (!self.seen) { self.seen = true; if (!Player.reduced()) self.play(); }
        } else if (self.playing) {
          self.pause();
        }
      });
    }, { threshold: [0, 0.35] });
    this.io.observe(this.wrap);
  };

  Player.reduced = function () {
    return !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
  };

  // ------------------------------------------------------------------ 공개 API
  function mount(wrap) {
    if (!wrap || wrap.getAttribute('data-ca-mounted')) return wrap && wrap.__ca;
    var def = DEFS[wrap.getAttribute('data-ca')];
    if (!def) return null;
    var p = new Player(wrap, def);
    wrap.__ca = p;
    p.observe();
    return p;
  }

  function mountAll(root) {
    var list = (root || document).querySelectorAll('.ca-wrap[data-ca]');
    var out = [];
    for (var i = 0; i < list.length; i++) { var p = mount(list[i]); if (p) out.push(p); }
    return out;
  }

  // study-island: 소단원 id → 애니메이션 종류
  var STUDY_MAP = { 'p2-4': 'feistel', 'p2-5': 'des-aes', 'p2-6': 'modes', 'p2-7': 'rsa-dh', 'p2-10': 'sha3', 'p2-14': 'kerberos' };

  function autoMountStudyIsland(doc, map) {
    doc = doc || document;
    map = map || STUDY_MAP;
    var mounted = [];
    Object.keys(map).forEach(function (sid) {
      var sec = doc.getElementById(sid);
      if (!sec || sec.querySelector('.ca-wrap')) return;
      var wrap = el('div', 'ca-wrap');
      wrap.setAttribute('data-ca', map[sid]);
      // 3단 융합: '2. 내용' 제목 바로 아래 / v5: 본문(.cols) 앞 / 그 외: 소단원 끝
      var body = sec.querySelector('.fused > .fz.body');
      var hd = body && body.querySelector(':scope > .fz-hd');
      var cols = sec.querySelector('.cols');
      if (hd) hd.parentNode.insertBefore(wrap, hd.nextSibling);
      else if (cols) cols.parentNode.insertBefore(wrap, cols);
      else sec.appendChild(wrap);
      var p = mount(wrap);
      if (p) mounted.push(sid);
    });
    return mounted;
  }

  function init() {
    mountAll(document);
    if (document.querySelector('section.sec[id^="p2-"]')) autoMountStudyIsland(document);
  }

  global.CryptoAnim = {
    version: '1.0.0',
    SPEED: SPEED,
    DEFS: DEFS,
    STUDY_MAP: STUDY_MAP,
    mount: mount,
    mountAll: mountAll,
    autoMountStudyIsland: autoMountStudyIsland,
    init: init
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
