/*!
 * shorts-player.js — study-island 90점+ AI 숏츠 경량 MP4 플레이어 & 도식 탭 통합 모듈 (v1.0.0)
 *
 * 설계 원칙
 *  - CSP 100% 준수: inline 핸들러 · eval · new Function · innerHTML 미사용
 *    (createElement / textContent / addEventListener 만 사용)
 *  - 상태 저장 분리: 앱('srv5')·UX('si_ux') 키 미침범, 자체 키 'si_shorts' 만 사용
 *  - 경량 로딩: <video controls playsinline preload="metadata">
 *  - 6개 .ca-wrap 단원(p2-4, p2-5, p2-6, p2-7, p2-10, p2-14):
 *      기본 탭 '🎬 이해 영상' + 보조 탭 '🎛 인터랙티브 도식(.ca-wrap)' 통합 카드
 *  - 확장성: .ca-slot 없는 단원도 assets/videos/<id>.mp4 + CATALOG 항목 1개 추가만으로 자동 마운트
 */
(function (global) {
  'use strict';

  var VERSION = '2.0.0';
  var ASSET_VER = '0.16.0';
  var STORE_KEY = 'si_shorts';
  var RATES = [1, 1.25, 1.5, 1.75, 2];
  var COMPLETE_RATIO = 0.85;
  var doc = global.document;
  var SVG_NS = 'http://www.w3.org/2000/svg';

  function withVer(url) {
    if (!url) return '';
    return url + (url.indexOf('?') >= 0 ? '&v=' : '?v=') + ASSET_VER;
  }

  function mIcon(kind) {
    var svg = doc.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.classList.add('sp-ico');
    function add(tag, attrs) {
      var n = doc.createElementNS(SVG_NS, tag);
      Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
      svg.appendChild(n);
    }
    if (kind === 'play') {
      add('path', { d: 'M8 6.82v10.36c0 .79.87 1.27 1.54.84l8.14-5.18a1 1 0 0 0 0-1.69L9.54 5.98A.998.998 0 0 0 8 6.82z', fill: 'currentColor' });
    } else if (kind === 'pause') {
      add('rect', { x: '6.5', y: '5.5', width: '4', height: '13', rx: '1.5', fill: 'currentColor' });
      add('rect', { x: '13.5', y: '5.5', width: '4', height: '13', rx: '1.5', fill: 'currentColor' });
    } else if (kind === 'replay10') {
      add('path', { d: 'M12 5V2.21c0-.45-.54-.67-.85-.35l-3.8 3.79c-.2.2-.2.51 0 .71l3.79 3.79c.32.31.86.09.86-.36V7c3.73 0 6.68 3.42 5.86 7.29-.47 2.27-2.31 4.1-4.57 4.57-3.57.75-6.75-1.7-7.23-5.01a1 1 0 0 0-.99-.85c-.6 0-1.08.53-1 1.13.62 4.39 4.8 7.64 9.53 6.72 3.12-.61 5.63-3.12 6.24-6.24C20.84 9.48 16.94 5 12 5z', fill: 'currentColor' });
      var t1 = doc.createElementNS(SVG_NS, 'text');
      t1.setAttribute('x', '12'); t1.setAttribute('y', '15.2');
      t1.setAttribute('text-anchor', 'middle'); t1.setAttribute('font-size', '7.2');
      t1.setAttribute('font-weight', '800'); t1.setAttribute('fill', 'currentColor');
      t1.textContent = '10';
      svg.appendChild(t1);
    } else if (kind === 'forward10') {
      add('path', { d: 'M18 13c0 3.31-2.69 6-6 6s-6-2.69-6-6 2.69-6 6-6v2.79c0 .45.54.67.85.35l3.79-3.79c.2-.2.2-.51 0-.71l-3.79-3.79a.5.5 0 0 0-.85.35V5c-4.94 0-8.84 4.48-7.84 9.61.61 3.12 3.12 5.63 6.24 6.24 4.73.92 8.91-2.33 9.53-6.72.08-.6-.4-1.13-1-1.13-.5 0-.92.37-.99.85-.01.05-.01.1-.01.15z', fill: 'currentColor' });
      var t2 = doc.createElementNS(SVG_NS, 'text');
      t2.setAttribute('x', '12'); t2.setAttribute('y', '15.2');
      t2.setAttribute('text-anchor', 'middle'); t2.setAttribute('font-size', '7.2');
      t2.setAttribute('font-weight', '800'); t2.setAttribute('fill', 'currentColor');
      t2.textContent = '10';
      svg.appendChild(t2);
    } else if (kind === 'volOn') {
      add('path', { d: 'M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 7.97v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z', fill: 'currentColor' });
    } else if (kind === 'volOff') {
      add('path', { d: 'M16.5 12A4.5 4.5 0 0 0 14 7.97v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51A8.796 8.796 0 0 0 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3 3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06a8.99 8.99 0 0 0 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4 9.91 6.09 12 8.18V4z', fill: 'currentColor' });
    } else if (kind === 'pip') {
      add('path', { d: 'M19 11h-8v6h8v-6zm4 8V4.98C23 3.88 22.1 3 21 3H3c-1.1 0-2 .88-2 1.98V19c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2zm-2 .02H3V4.97h18v14.05z', fill: 'currentColor' });
    } else if (kind === 'full') {
      add('path', { d: 'M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z', fill: 'currentColor' });
    } else if (kind === 'fullExit') {
      add('path', { d: 'M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z', fill: 'currentColor' });
    } else if (kind === 'info') {
      add('path', { d: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z', fill: 'currentColor' });
    } else if (kind === 'check') {
      add('path', { d: 'M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z', fill: 'currentColor' });
    }
    return svg;
  }

  function fmtClock(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    var s = Math.floor(sec);
    var m = Math.floor(s / 60);
    var r = s % 60;
    return m + ':' + (r < 10 ? '0' : '') + r;
  }

  /* =========================================================================
   * 숏츠 카탈로그 — Part 1~7 전 55/55 소단원 100% 완주 (+ 7대 파트 개요 7편 = 62편)
   * ========================================================================= */
  var CATALOG = [
    /* Part 1 (6/6) */
    {
      id: 'cia-triad',
      sec: 'p1-1',
      part: 'p1',
      title: '정보보호 3대 목표 (CIA) — 단계별 포인팅 계좌 송금 애니메이션',
      tier: 'A',
      exams: 5,
      dur: 175,
      hasVertical: true,
      trap: "'신뢰성'은 정보보호 3대 목표(CIA)가 아니며, 부인(Repudiation)과 재전송(Replaying)은 적극적 공격으로 무결성 위협에 포함된다."
    },
    {
      id: 'attack-types',
      sec: 'p1-2',
      part: 'p1',
      title: '소극적 공격 vs 적극적 공격 — 엿보기와 건드리기',
      tier: 'B',
      exams: 3,
      dur: 92,
      trap: '트래픽 분석은 데이터를 변조하지 않는 소극적 공격(예방 중심)이며, 변조·위조·가로막기 같은 적극적 공격은 탐지와 복구 중심이다.'
    },
    {
      id: 'x800-sec',
      sec: 'p1-3',
      part: 'p1',
      title: 'ITU-T X.800 — 보안 서비스(목표) vs 메커니즘(도구)',
      tier: 'B',
      exams: 3,
      dur: 95,
      trap: 'X.800 5대 보안 서비스에 가용성은 포함되지 않으며, 라우팅 제어는 보안 메커니즘이고 기밀성은 수동적 공격 방어에 해당한다.'
    },
    {
      id: 'risk-basics',
      sec: 'p1-4',
      part: 'p1',
      title: '위험 관리 기본 용어 — 집과 보석으로 끝내는 5개 개념',
      tier: 'B',
      exams: 3,
      dur: 92,
      trap: '위협은 손실을 일으키는 원인, 취약점은 시스템의 약점, 위험은 손실 발생 가능성(위협×취약점)이며 보호대책은 기술·물리·관리 3대 축으로 나뉜다.'
    },
    {
      id: 'oecd-privacy',
      sec: 'p1-5',
      part: 'p1',
      title: 'OECD 프라이버시 8원칙 — 앱 회원가입 스토리로 암기',
      tier: 'B',
      exams: 3,
      dur: 93,
      trap: '목적 명확화 원칙은 수집 시점에 이용 목적을 미리 알리는 것이고, 이용 제한 원칙은 고지한 목적 외 사용 금지, 개인 참가 원칙은 열람·정정·삭제 권리다.'
    },
    {
      id: 'zero-trust',
      sec: 'p1-6',
      part: 'p1',
      title: '제로 트러스트(Zero Trust) & 공급망 보안 — 성벽의 붕괴',
      tier: 'A',
      exams: 4,
      dur: 92,
      trap: '제로 트러스트(ZTA)는 중앙집중 정책 결정 지점(PDP = PE + PA)이 핵심이며, PEP는 실제 접근을 시행·차단하고 PIP는 컨텍스트 정보를 제공한다.'
    },
    /* Part 2 (14/14 전 단원) */
    {
      id: 'crypto-basics',
      sec: 'p2-1',
      part: 'p2',
      title: '암호학의 출발 — 자물쇠 원리 · XOR 마법 · 혼돈과 확산',
      tier: 'A',
      exams: 5,
      dur: 100,
      trap: '워터마킹은 저작권자(판매자) 정보, 핑거프린팅은 불법 유출자 추적용 구매자 정보를 삽입하며 키 공간은 충분히 크게 설계한다.'
    },
    {
      id: 'classical',
      sec: 'p2-2',
      part: 'p2',
      title: '고전 암호 — 글자 바꾸기(치환) vs 자리 섞기(전치)',
      tier: 'B',
      exams: 2,
      dur: 91,
      trap: '시저·아핀(ax+b mod 26)은 단일 치환이라 빈도 분석에 취약하며, 비즈네르는 트리테미우스 표의 행을 키워드마다 바꾸는 다중 치환이다.'
    },
    {
      id: 'sym-asym',
      sec: 'p2-3',
      part: 'p2',
      title: '대칭키 vs 공개키 — 열쇠 전달 문제와 숫자 비교',
      tier: 'B',
      exams: 4,
      dur: 99,
      trap: 'n명 통신 시 대칭키는 n(n-1)/2개, 공개키는 2n개가 필요하며 대칭키는 본문 고속 암호화·공개키는 키 교환과 전자서명에 쓴다.'
    },
    {
      id: 'feistel',
      sec: 'p2-4',
      part: 'p2',
      title: '스트림 vs 블록 · Feistel vs SPN — 단계별 포인팅 애니메이션',
      tier: 'A',
      exams: 6,
      dur: 307,
      hasVertical: true,
      trap: 'RC4·A5/1·AES-CFB는 스트림, RC5·IDEA·Blowfish는 블록 암호이며 모든 블록 암호가 Feistel은 아니다(AES·ARIA는 SPN).'
    },
    {
      id: 'des-aes',
      sec: 'p2-5',
      part: 'p2',
      title: 'DES → 3DES → AES 세대교체 & 국산 암호 4형제',
      tier: 'S',
      exams: 11,
      dur: 105,
      trap: 'AES 라운드키는 키 길이(128/192/256)와 무관하게 항상 128비트이고, 마지막 라운드에서 MixColumns를 생략하며 RC4만 스트림 암호다.'
    },
    {
      id: 'modes',
      sec: 'p2-6',
      part: 'p2',
      title: '블록 암호 운용 모드 — 단계별 포인팅 ECB·CBC·CTR 애니메이션',
      tier: 'S',
      exams: 10,
      dur: 189,
      hasVertical: true,
      trap: 'CFB·OFB·CTR은 복호화에도 복호 함수(DK)가 아닌 암호화 함수(EK)를 쓰며, CCM은 CTR+CBC-MAC에 동일한 키 1개를 사용한다.'
    },
    {
      id: 'rsa-dh',
      sec: 'p2-7',
      part: 'p2b',
      title: '공개키 3대장 — 단계별 포인팅 RSA·DH 물감·ECC 애니메이션',
      tier: 'S',
      exams: 19,
      dur: 230,
      hasVertical: true,
      trap: 'Diffie-Hellman은 키 교환 전용이라 전자서명 불가 + 상대 인증이 없어 MITM에 취약하다.'
    },
    {
      id: 'hybrid-prng',
      sec: 'p2-8',
      part: 'p2b',
      title: '하이브리드 암호 · PBE(KEK) · 종단 간 vs 링크 암호화',
      tier: 'S',
      exams: 9,
      dur: 92,
      trap: '종단 간 암호화는 라우팅을 위해 헤더는 평문·페이로드만 암호화하며, PBE는 KDF로 KEK를 생성해 세션키를 잠근다.'
    },
    {
      id: 'cryptanalysis',
      sec: 'p2-9',
      part: 'p2b',
      title: '암호 해독 4대 공격 모델 & 차분 · 선형 · 부채널 공격',
      tier: 'B',
      exams: 4,
      dur: 100,
      trap: '선형 해독은 기지 평문 공격(KPA), 차분 해독은 선택 평문 공격(CPA)이며 재전송 공격은 타임스탬프·순서번호·비표(nonce)로 방어한다.'
    },
    {
      id: 'sha3',
      sec: 'p2-10',
      part: 'p2b',
      title: '해시 함수 — 데이터의 지문 · 생일 공격 · SHA-3 스펀지',
      tier: 'S',
      exams: 7,
      dur: 100,
      trap: '생일 공격(2^(n/2))은 강한 충돌 저항성을 위협하며, SHA-1(80단계)·SHA-256(64단계)·SHA-512(80단계)와 SHA-3 입력 무제한을 구분한다.'
    },
    {
      id: 'mac-hmac',
      sec: 'p2-11',
      part: 'p2b',
      title: '해시 vs MAC(HMAC) vs 전자서명 — 3형제 완벽 구분',
      tier: 'A',
      exams: 6,
      dur: 90,
      trap: 'MAC은 대칭키 공유로 부인방지가 불가능하며, HMAC(RFC 2104)은 SHA 계열뿐 아니라 MD5 등 어떤 반복 해시든 수정 없이 교체 가능하다.'
    },
    {
      id: 'digital-sig',
      sec: 'p2-12',
      part: 'p2b',
      title: '전자서명 — 나만의 인감도장 & 특수 전자서명 5종',
      tier: 'A',
      exams: 6,
      dur: 99,
      trap: '전자서명은 송신자 개인키로 서명·송신자 공개키로 검증하며 기밀성은 제공하지 않는다(은닉=내용 미열람, 부인방지 서명=서명자 협조 필요).'
    },
    {
      id: 'pki-x509',
      sec: 'p2-13',
      part: 'p2b',
      title: 'PKI & X.509 인증서 — 동사무소 인감증명서 비유로 끝내기',
      tier: 'A',
      exams: 6,
      dur: 97,
      trap: 'RA는 신원 확인만 하며 인증서·CRL을 직접 발행하지 않고, X.509 인증서에 개인키는 절대 없으며 한국거래소(KRX)는 CA가 아니다.'
    },
    {
      id: 'kerberos',
      sec: 'p2-14',
      part: 'p2b',
      title: '커버로스(Kerberos) — 놀이공원 자유이용권으로 6단계 정복',
      tier: 'B',
      exams: 2,
      dur: 103,
      trap: '커버로스는 공개키가 아닌 대칭키 기반 중앙집중 SSO(KDC=AS+TGS)이며, 시간 동기화가 필수이고 KDC는 단일 실패 지점(SPOF)이다.'
    },
    /* Part 3 (5/5) */
    {
      id: 'ac-basics',
      sec: 'p3-1',
      part: 'p3',
      title: '접근통제 기본 — 4단계 절차 · 주체/객체 · 3대 원칙',
      tier: 'B',
      exams: 3,
      dur: 42,
      trap: 'Authentication(인증)은 신원 확인, Authorization(인가)은 권한 부여이며 주체는 접근을 요청하는 능동 개체, 객체는 보호 대상인 수동 자원이다.'
    },
    {
      id: 'user-auth',
      sec: 'p3-2',
      part: 'p3',
      title: '사용자 인증 3요소 · 솔팅 · 생체 FAR/FRR/EER',
      tier: 'S',
      exams: 9,
      dur: 35,
      trap: '솔팅(Salting)은 레인보우·사전 공격은 막지만 단일 계정 전수(Brute-force) 공격까지 완전히 차단하진 못하며, 지문·망막·얼굴·정맥은 모두 생리학적 특성이다.'
    },
    {
      id: 'otp-sso-oauth',
      sec: 'p3-3',
      part: 'p3',
      title: 'OTP · 영지식 증명 · SSO · SAML · OAuth 2.0 · OIDC',
      tier: 'A',
      exams: 4,
      dur: 40,
      trap: 'OAuth 2.0은 인가(권한 위임) 전용이고 OIDC(JSON)·SAML(XML)이 인증 프로토콜이며, 영지식 증명(ZKP)은 반복 수행이 필수다.'
    },
    {
      id: 'access-control',
      sec: 'p3-4',
      part: 'p3',
      title: '접근통제 4모델 — DAC · MAC · RBAC · ABAC',
      tier: 'A',
      exams: 5,
      dur: 30,
      trap: "'중앙 강제·보안 레이블·구현 어려움'은 DAC가 아니라 MAC의 특징이며, 시간·위치 등 속성 조합 통제는 ABAC, 객체 내용 기준 통제는 문맥 의존 접근통제다."
    },
    {
      id: 'security-models',
      sec: 'p3-5',
      part: 'p3',
      title: '보안 모델 4대장 — BLP · Biba · Clark-Wilson · 만리장성',
      tier: 'A',
      exams: 5,
      dur: 35,
      trap: "BLP는 기밀성(No Read Up·No Write Down), Biba는 무결성(정반대)이며, 클락-윌슨도 상업용 '무결성' 모델이다."
    },
    /* Part 4 (8/8) */
    {
      id: 'os-sec-basics',
      sec: 'p4-1',
      part: 'p4',
      title: '운영체제 보안 기초 — 참조 모니터 · 이중 모드 · 설계 원칙',
      tier: 'B',
      exams: 3,
      dur: 43,
      trap: "안전한 기본값 원칙은 '기본 거부(Default Deny)'가 기준이며, 참조 모니터는 추상 개념이고 이를 실제 OS에 구현한 것이 보안 커널이다."
    },
    {
      id: 'windows-sec',
      sec: 'p4-2',
      part: 'p4',
      title: '윈도우 보안 — FAT vs NTFS · 인증 구조 · 백업 · RAID',
      tier: 'B',
      exams: 3,
      dur: 42,
      trap: '호환성 위주는 FAT·보안/권한 관리는 NTFS이며, 증분 백업은 백업 속도가 가장 빠르지만 복구가 느리고 RAID 1은 실시간 복제(미러링)다.'
    },
    {
      id: 'unix-linux',
      sec: 'p4-3',
      part: 'p4',
      title: '리눅스 실무 3종 — chmod/SetUID · crontab · 5대 로그',
      tier: 'A',
      exams: 6,
      dur: 40,
      trap: "SetUID 실행 시 ruid는 실행자·euid는 파일 소유자이며, crontab 순서는 '분 시 일 월 요일(0=일)', utmp는 바이너리라 cat이 아닌 who/w로 조회한다."
    },
    {
      id: 'malware',
      sec: 'p4-4',
      part: 'p4',
      title: '악성코드 5종 (바이러스·웜·트로이·랜섬웨어·루트킷)',
      tier: 'B',
      exams: 4,
      dur: 30,
      trap: '매스메일러형 웜(Bagle·Netsky·Sobig)은 버퍼 오버플로우가 아니라 이메일·주소록으로 확산되며, 트로이목마는 자가 복제 능력이 없다.'
    },
    {
      id: 'memory-attacks',
      sec: 'p4-5',
      part: 'p4',
      title: '메모리 공격 — BOF · 포맷스트링 · 레이스컨디션 · 방어 3총사',
      tier: 'A',
      exams: 5,
      dur: 43,
      trap: 'Canary는 버퍼와 복귀 주소(RET) 사이에 삽입하고, DEP/NX는 스택·힙 코드 실행 금지, ASLR은 메모리 주소를 실행마다 무작위화한다.'
    },
    {
      id: 'db-security',
      sec: 'p4-6',
      part: 'p4',
      title: 'DB 보안 — 추론 · 집성 · GRANT/REVOKE · 암호화 방식',
      tier: 'A',
      exams: 4,
      dur: 38,
      trap: '추론은 통계·오류 메시지로 비밀을 유추(대응: 다중 인스턴스화), 집성은 낮은 등급 조각을 모아 비밀을 도출하며 View는 접근 제어와 논리적 독립성을 제공한다.'
    },
    {
      id: 'mobile-iot',
      sec: 'p4-7',
      part: 'p4',
      title: '모바일(안드로이드 vs iOS) & IoT(Mirai · 블루투스 공격)',
      tier: 'B',
      exams: 5,
      dur: 35,
      trap: 'IoT 봇넷 대표는 Mirai(Dyre는 PC 뱅킹 트로이목마)이며, 블루투스 파일 무단 탈취는 블루스나핑(블루재킹은 메시지 전송, 블루버깅은 원격 제어)이다.'
    },
    {
      id: 'cloud-container',
      sec: 'p4-8',
      part: 'p4',
      title: '클라우드 IaaS·PaaS·SaaS · 가상화 vs 컨테이너(K8s)',
      tier: 'A',
      exams: 6,
      dur: 35,
      trap: 'Hyper-V는 리눅스가 아닌 MS 윈도우 하이퍼바이저이며, 컨테이너는 게스트 OS 없이 호스트 OS 커널을 공유해 오버헤드가 적다.'
    },
    /* Part 5 */
    {
      id: 'osi-tcpip',
      sec: 'p5-1',
      part: 'p5',
      title: 'OSI 7계층별 보안 기술 & Well-Known 포트 1컷',
      tier: 'A',
      exams: 5,
      dur: 35,
      trap: 'IPSec은 3계층(네트워크), PPTP·L2TP는 2계층, SSL/TLS는 전송~응용, Kerberos·SET은 응용 계층이며 네트워크 장비 SW 가상화는 NFV다.'
    },
    {
      id: 'net-commands',
      sec: 'p5-2',
      part: 'p5',
      title: '네트워크 명령어 — ping · traceroute · netstat · ifconfig',
      tier: 'B',
      exams: 3,
      dur: 41,
      trap: '리눅스 ifconfig는 PROMISC 플래그로 스니핑 여부를 감지할 수 있지만 윈도우 ipconfig는 감지하지 못하며, netstat는 열린 포트와 연결 상태를 조회한다.'
    },
    {
      id: 'recon-scan',
      sec: 'p5-3',
      part: 'p5',
      title: '정보 수집 — 풋프린팅 · TCP Connect · SYN · 스텔스 스캔',
      tier: 'B',
      exams: 3,
      dur: 43,
      trap: 'SYN 스캔은 SYN+ACK 수신 후 RST를 보내 로그를 회피하고, FIN·Xmas·Null 스텔스 스캔은 포트가 열려 있으면 무응답·닫혀 있으면 RST를 받는다.'
    },
    {
      id: 'sniffing-spoofing',
      sec: 'p5-4',
      part: 'p5',
      title: '스니핑 · 스푸핑 — ARP · DNS 스푸핑 · 세션 하이재킹',
      tier: 'A',
      exams: 5,
      dur: 43,
      trap: "ARP 스푸핑은 정상 IP에 '공격자 MAC'을 매핑(정적 arp -s로 대응)하며, TCP 세션 하이재킹 대표 징후는 시퀀스 불일치로 인한 ACK Storm이다."
    },
    {
      id: 'dos-ddos',
      sec: 'p5-5',
      part: 'p5',
      title: 'DoS · DDoS — SYN Flooding · Smurf · Land · DRDoS · Slowloris',
      tier: 'A',
      exams: 6,
      dur: 36,
      trap: 'Land 공격은 출발지와 목적지 IP를 같게 위조하고, Teardrop은 단편 오프셋을 겹치게 조작하며, DRDoS는 좀비 에이전트 없이 정상 서버 반사 증폭을 악용한다.'
    },
    {
      id: 'apt-social',
      sec: 'p5-6',
      part: 'p5',
      title: '사회공학 4종(피싱·스미싱·파밍·웨일링) & APT 킬체인',
      tier: 'B',
      exams: 5,
      dur: 30,
      trap: '파밍은 PC가 DNS 서버보다 로컬 Hosts 파일을 먼저 조회하는 원리를 악용하며, 고위 임원·고위직 표적 공격은 웨일링(Whaling)이다.'
    },
    {
      id: 'firewall',
      sec: 'p5-7',
      part: 'p5',
      title: '방화벽 — 패킷필터링 · 상태기반 · 프록시 · DMZ · 베스천호스트',
      tier: 'A',
      exams: 5,
      dur: 36,
      trap: '스크린드 서브넷은 라우터 2대 사이에 DMZ를 두는 가장 안전한 구조이며, 기본 정책은 화이트리스트(기본 차단)지만 내부자 위협은 방화벽만으로 막지 못한다.'
    },
    {
      id: 'ids-ips-fw',
      sec: 'p5-8',
      part: 'p5',
      title: 'IDS vs IPS(오용·이상탐지) · WAF · ESM · DLP',
      tier: 'B',
      exams: 4,
      dur: 35,
      trap: "ESM에서 데이터 분석과 정책 적용은 에이전트가 아니라 '매니저(서버)' 몫이며, SQLi·XSS 등 7계층 웹 공격 전담 장비는 WAF다."
    },
    {
      id: 'vpn-ipsec',
      sec: 'p5-9',
      part: 'p5',
      title: 'IPSec 완벽 정리 — AH vs ESP · 전송 vs 터널 · IKE',
      tier: 'A',
      exams: 5,
      dur: 35,
      trap: 'AH는 기밀성(암호화)을 제공하지 않고 ESP만 암호화를 지원하며, IPSec 재전송 방지는 Authentication Data가 아니라 순서번호(Sequence Number) 필드가 담당한다.'
    },
    {
      id: 'wireless-sec',
      sec: 'p5-10',
      part: 'p5',
      title: '무선랜 보안 — WEP · WPA · WPA2 · WPA3 · 802.1X · 4-Way',
      tier: 'A',
      exams: 5,
      dur: 38,
      trap: 'WEP와 WPA(TKIP)는 RC4 기반이고 WPA2(CCMP)부터 AES를 쓰며, WPA3는 SAE 핸드셰이크로 오프라인 사전 공격을 막고 전방향 비밀성(PFS)을 제공한다.'
    },
    /* Part 6 (6/6) */
    {
      id: 'web-basics',
      sec: 'p6-1',
      part: 'p6',
      title: '웹 보안 기초 — HTTP · 쿠키/세션 · OWASP · 시큐어 코딩',
      tier: 'B',
      exams: 3,
      dur: 40,
      trap: 'HTTP는 평문·무상태(Stateless) 프로토콜이며 쿠키는 클라이언트·세션은 서버에 저장되고, 상태코드 403은 접근 금지(Forbidden)·404는 리소스 없음이다.'
    },
    {
      id: 'web-attacks',
      sec: 'p6-2',
      part: 'p6',
      title: '웹 4대 공격 1초 구분 — SQLi · XSS · CSRF · 파일업로드',
      tier: 'S',
      exams: 7,
      dur: 40,
      trap: '< > & 특수문자 인코딩은 XSS 대책이고 SQL 인젝션 핵심 대책은 PreparedStatement(바인드 변수)이며, 로그인 세션을 악용한 위조 요청은 CSRF다.'
    },
    {
      id: 'ssl-tls',
      sec: 'p6-3',
      part: 'p6',
      title: 'SSL/TLS 4대 하위 프로토콜 & 핸드셰이크 순서',
      tier: 'S',
      exams: 7,
      dur: 35,
      trap: '데이터 단편화·압축·MAC(HMAC, CBC-MAC 아님)·암호화를 수행하는 것은 Record 프로토콜이며, 핸드셰이크에서 서버 인증이 클라이언트 인증보다 먼저다.'
    },
    {
      id: 'ssh-ftp',
      sec: 'p6-4',
      part: 'p6',
      title: '원격 접속과 파일 전송 — Telnet · SSH · FTP · SFTP · FTPS',
      tier: 'B',
      exams: 3,
      dur: 41,
      trap: 'SSH는 TCP 22번, FTP는 20(데이터)·21(제어), TFTP는 UDP 69번(인증 없음)이며 방화벽 환경에서는 클라이언트가 데이터 연결을 여는 Passive 모드를 쓴다.'
    },
    {
      id: 'email-sec',
      sec: 'p6-5',
      part: 'p6',
      title: '이메일 보안 — PGP(신뢰의 그물) vs S/MIME(CA 계층)',
      tier: 'A',
      exams: 5,
      dur: 35,
      trap: "PGP는 중앙 CA가 아닌 '신뢰의 그물(Web of Trust)'이 기본이고, 세션키는 AES가 아니라 수신자 공개키로 암호화하며 S/MIME도 전자서명으로 부인방지를 제공한다."
    },
    {
      id: 'ecommerce-set',
      sec: 'p6-6',
      part: 'p6',
      title: 'SET 이중서명(OI·PI 분리) & 블록체인 합의(PoW·BFT)',
      tier: 'S',
      exams: 10,
      dur: 35,
      trap: "SET 이중서명은 카드사용자의 '개인키'로 서명하며, 절차가 복잡해 널리 보급되지 못했고 BFT 계열 합의는 분기(Fork)가 없다."
    },
    /* Part 7 */
    {
      id: 'isms-p-risk',
      sec: 'p7-1',
      part: 'p7',
      title: 'ISMS-P 인증 주기·의무대상 & 위험 관리 4대 대응',
      tier: 'B',
      exams: 4,
      dur: 35,
      trap: "ISMS-P 유효기간은 3년(매년 1회 이상 사후 심사)이며 직무 분리는 '정책·조직·자산 관리' 분야이고, 관리등급 심사기준에 '수립·운영 방법과 절차'는 포함되지 않는다."
    },
    {
      id: 'risk-process',
      sec: 'p7-2',
      part: 'p7',
      title: '위험 관리 — 5단계 절차 · 4대 접근법 · 정량 vs 정성 분석',
      tier: 'B',
      exams: 3,
      dur: 41,
      trap: 'ALE(SLE×ARO)는 금액으로 계산하는 정량적 분석, 델파이·시나리오법은 등급 기반 정성적 분석이며 실무에서는 핵심 자산만 정밀 평가하는 복합 접근법을 쓴다.'
    },
    {
      id: 'bcp-drs',
      sec: 'p7-3',
      part: 'p7',
      title: 'BCP · BIA · RTO vs RPO · 재해복구센터 4종 (Mirror~Cold)',
      tier: 'A',
      exams: 4,
      dur: 39,
      trap: "RTO는 복구 완료까지 허용 '시간', RPO는 허용 데이터 손실 '시점'이며, 복구 속도·비용 순서는 Mirror > Hot > Warm > Cold 사이트다."
    },
    {
      id: 'forensics',
      sec: 'p7-4',
      part: 'p7',
      title: '침해사고 대응 · 디지털 포렌식 5원칙 · 휘발성 수집 순서',
      tier: 'A',
      exams: 5,
      dur: 39,
      trap: "휘발성 데이터(레지스터·캐시·RAM) 우선 수집은 '신속성' 원칙이며, 해시 검증은 무결성·연계보관성(CoC), 삭제 파일 복구는 카빙(Carving)이다."
    },
    {
      id: 'cc-eval',
      sec: 'p7-5',
      part: 'p7',
      title: '보안 평가 기준 — TCSEC → ITSEC → CC(EAL1~7) · CMVP',
      tier: 'A',
      exams: 5,
      dur: 35,
      trap: 'CC Part 2는 보안 기능 요구사항, Part 3는 보증 요구사항(AVA 취약성 평가는 Part 3 보증 소속)이며, 국내 암호모듈 검증(KCMVP) 소관은 국가정보원장이다.'
    },
    {
      id: 'law-privacy',
      sec: 'p7-6',
      part: 'p7',
      title: '개보법 · 망법 · 클라우드법 핵심 숫자 7개 총정리',
      tier: 'S',
      exams: 15,
      dur: 40,
      trap: "개보법 유출 통지는 72시간(망법 침해사고 24시간)이며, 제3자 제공 고지에 '수집 출처'·유출 통지에 '운영 시스템 정보'는 포함되지 않는다."
    }
  ];

  /* =========================================================================
   * 7대 파트 개요 소개 영상 (part1-overview ~ part7-overview)
   * ========================================================================= */
  var PART_OVERVIEWS = {
    part1: {
      id: 'part1-overview',
      part: 'p1',
      title: 'Part 1 정보보호 개요 — 보안 목표부터 제로 트러스트까지',
      dur: 39,
      summary: 'CIA(목표) → 공격·X.800(분류·표준) → 위험·OECD(원칙) → 제로 트러스트(최신)'
    },
    part2: {
      id: 'part2-overview',
      part: 'p2',
      title: 'Part 2 암호학 — 기초 · 대칭키 · 공개키 · 무결성 · PKI',
      dur: 38,
      summary: '대칭키(기밀·속도) · 공개키(키교환·서명) · 해시/MAC(무결성) · PKI(인증서 신뢰)'
    },
    part3: {
      id: 'part3-overview',
      part: 'p3',
      title: 'Part 3 접근통제 — 식별 · 인증 · 인가 · 보안 모델',
      dur: 38,
      summary: '신원(인증·OTP·OIDC) → 권한(DAC·MAC·RBAC) → 규칙(BLP 기밀 · Biba 무결)'
    },
    part4: {
      id: 'part4-overview',
      part: 'p4',
      title: 'Part 4 시스템 보안 — OS · 악성/메모리 · 인프라',
      dur: 39,
      summary: 'OS 기초(윈도우·리눅스) → 위협(악성코드·BOF) → 인프라(DB·모바일·클라우드)'
    },
    part5: {
      id: 'part5-overview',
      part: 'p5',
      title: 'Part 5 네트워크 보안 — 기초/정찰 · 공격 · 방어/VPN/무선랜',
      dur: 39,
      summary: '계층·정찰(p5-1~3) → 공격(스푸핑·DoS·APT) → 다층 방어(방화벽·IPS·IPSec·WPA3)'
    },
    part6: {
      id: 'part6-overview',
      part: 'p6',
      title: 'Part 6 애플리케이션 보안 — 웹 · 프로토콜 · 메일 · 전자상거래',
      dur: 38,
      summary: '웹 공격 방어(SQLi~CSRF) · 통로 암호화(TLS·SSH) · 응용 보안(PGP/S-MIME·SET)'
    },
    part7: {
      id: 'part7-overview',
      part: 'p7',
      title: 'Part 7 관리 및 법규 — 거버넌스 · 대응 · 평가 · 법률',
      dur: 38,
      summary: '예방(ISMS-P·위험·BCP) → 대응(포렌식) → 검증·준수(CC 평가·개보법/망법)'
    }
  };

  function getPartOverview(partKey) {
    if (!partKey) return null;
    var k = String(partKey).toLowerCase().trim();
    if (k === 'p2b') k = 'part2';
    var m = k.match(/^(?:part|p)?([1-7])$/);
    if (m) k = 'part' + m[1];
    var item = PART_OVERVIEWS[k];
    if (!item) return null;
    var root = assetRoot();
    return {
      id: item.id,
      key: k,
      part: item.part,
      title: item.title,
      dur: item.dur,
      summary: item.summary,
      src: root + 'assets/videos/' + item.id + '.mp4',
      poster: root + 'assets/videos/posters/' + item.id + '.jpg'
    };
  }

  // ------------------------------------------------------------------ 경로 · 저장소
  function assetRoot() {
    var nav = doc.getElementById('subj-bar');
    if (nav && nav.getAttribute('data-root')) return nav.getAttribute('data-root');
    var scripts = doc.querySelectorAll('script[src]');
    for (var i = 0; i < scripts.length; i++) {
      var s = scripts[i].getAttribute('src') || '';
      var idx = s.indexOf('assets/shorts-player.js');
      if (idx >= 0) return s.slice(0, idx) || './';
    }
    return './';
  }

  function readStore() {
    try {
      var raw = JSON.parse(global.localStorage.getItem(STORE_KEY) || '{}');
      if (!raw || typeof raw !== 'object') raw = {};
      if (!raw.watched || typeof raw.watched !== 'object') raw.watched = {};
      var r = Number(raw.rate);
      raw.rate = RATES.indexOf(r) >= 0 ? r : 1;
      return raw;
    } catch (e) {
      return { rate: 1, watched: {} };
    }
  }

  var state = readStore();

  function saveStore() {
    try {
      global.localStorage.setItem(STORE_KEY, JSON.stringify(state));
    } catch (e) {
      /* 프라이빗 모드 등 저장 불가 환경 무시 */
    }
  }

  // ------------------------------------------------------------------ DOM 유틸
  function el(tag, cls, text) {
    var node = doc.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function tierClass(tier) {
    if (tier === 'S') return 'is-s';
    if (tier === 'A') return 'is-a';
    return 'is-b';
  }

  // ------------------------------------------------------------------ 레지스트리 · 진도율
  var players = [];
  var progressEls = [];
  var activeList = CATALOG.slice();

  function computeProgress() {
    var total = activeList.length;
    var watched = 0;
    var totalExams = 0;
    var coveredExams = 0;

    activeList.forEach(function (ep) {
      var ec = Number(ep.exams || ep.exam_count || 0);
      totalExams += ec;
      if (state.watched[ep.id]) {
        watched += 1;
        coveredExams += ec;
      }
    });

    var pct = total ? Math.round((watched / total) * 100) : 0;
    return {
      watched: watched,
      total: total,
      pct: pct,
      coveredExams: coveredExams,
      totalExams: totalExams
    };
  }

  function syncProgressUI() {
    var p = computeProgress();
    var label = '시청 완료 ' + p.watched + ' / ' + p.total;
    progressEls.forEach(function (ui) {
      ui.fill.style.width = p.pct + '%';
      ui.text.textContent = label;
      ui.bar.setAttribute('aria-valuenow', String(p.pct));
    });
  }

  function syncRateUI() {
    players.forEach(function (p) {
      if (p.video) {
        try { p.video.playbackRate = state.rate; } catch (e) { /* 무시 */ }
      }
      if (p.speedBtn) {
        p.speedBtn.textContent = state.rate + '×';
        p.speedBtn.setAttribute('data-rate', String(state.rate));
        p.speedBtn.classList.toggle('is-fast', state.rate !== 1);
      }
      p.rateBtns.forEach(function (btn) {
        var r = Number(btn.getAttribute('data-rate'));
        var on = r === state.rate;
        btn.classList.toggle('is-on', on);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    });
  }

  function syncWatchedUI(entry) {
    var done = !!state.watched[entry.id];
    entry.root.classList.toggle('is-watched', done);
    entry.doneBtn.classList.toggle('is-on', done);
    entry.doneBtn.setAttribute('aria-pressed', done ? 'true' : 'false');
    entry.doneBtn.textContent = done ? '시청 완료 ✓' : '완료 표시';
  }

  function setRate(rate) {
    if (RATES.indexOf(rate) < 0) return;
    state.rate = rate;
    saveStore();
    syncRateUI();
  }

  function setWatched(id, sec, watched) {
    if (watched) {
      state.watched[id] = { ts: Date.now(), sec: sec || '' };
    } else {
      delete state.watched[id];
    }
    saveStore();
    players.forEach(function (p) {
      if (p.id === id) syncWatchedUI(p);
    });
    syncProgressUI();
  }

  // ------------------------------------------------------------------ 카드 빌더
  function createProgressBlock() {
    var wrap = el('div', 'sp-prog');
    var top = el('div', 'sp-prog-top');
    var text = el('span', 'sp-prog-txt', '숏츠 진도 0/0편 (0%)');
    top.appendChild(text);

    var bar = el('div', 'sp-prog-bar');
    bar.setAttribute('role', 'progressbar');
    bar.setAttribute('aria-label', '핵심 숏츠 학습 진도율');
    bar.setAttribute('aria-valuemin', '0');
    bar.setAttribute('aria-valuemax', '100');
    bar.setAttribute('aria-valuenow', '0');

    var fill = el('span', 'sp-prog-fill');
    bar.appendChild(fill);

    wrap.appendChild(top);
    wrap.appendChild(bar);
    progressEls.push({ wrap: wrap, fill: fill, text: text, bar: bar });
    return wrap;
  }

  function buildCard(meta, existingCaWrap) {
    var rootPath = assetRoot();
    var hasVert = !!meta.hasVertical;
    var isVertical = !!(hasVert && global.innerWidth <= 768);

    function resolveMedia(vert) {
      var suffix = (vert && hasVert) ? '-m' : '';
      var rawSrc = meta.src || (rootPath + 'assets/videos/' + meta.id + suffix + '.mp4');
      var rawPoster = meta.poster !== undefined
        ? meta.poster
        : (rootPath + 'assets/videos/posters/' + meta.id + suffix + '.jpg');
      return { src: withVer(rawSrc), poster: withVer(rawPoster) };
    }

    var media = resolveMedia(isVertical);
    var srcUrl = media.src;
    var posterUrl = media.poster;

    var card = el('div', 'sp-card sp-g3' + (existingCaWrap ? ' has-ca' : '') + (isVertical ? ' is-vertical' : ''));
    card.setAttribute('data-sp-mounted', '1');
    card.setAttribute('data-short-id', meta.id);
    if (hasVert) card.setAttribute('data-orient', isVertical ? 'vertical' : 'landscape');

    function fmtDur(sec) {
      if (sec >= 60) {
        var m = Math.floor(sec / 60);
        var s = sec % 60;
        return s ? (m + '분 ' + s + '초') : (m + '분');
      }
      return sec + '초';
    }

    // 1. 구글 Material 3 미니멀 헤더 (하단 밑줄 탭 + 비율 전환 + 길이)
    var head = el('div', 'sp-head');
    var headLeft = el('div', 'sp-head-left');
    var tabShortsBtn = null;
    var tabCaBtn = null;

    if (existingCaWrap) {
      var tabs = el('div', 'sp-tabs');
      tabs.setAttribute('role', 'tablist');
      tabs.setAttribute('aria-label', '학습 미디어 전환');

      tabShortsBtn = el('button', 'sp-tab is-on', '이해 영상');
      tabShortsBtn.type = 'button';
      tabShortsBtn.setAttribute('role', 'tab');
      tabShortsBtn.setAttribute('data-sp-tab', 'shorts');
      tabShortsBtn.setAttribute('aria-selected', 'true');

      tabCaBtn = el('button', 'sp-tab', '인터랙티브 도식');
      tabCaBtn.type = 'button';
      tabCaBtn.setAttribute('role', 'tab');
      tabCaBtn.setAttribute('data-sp-tab', 'ca');
      tabCaBtn.setAttribute('aria-selected', 'false');

      tabs.appendChild(tabShortsBtn);
      tabs.appendChild(tabCaBtn);
      headLeft.appendChild(tabs);
    } else {
      headLeft.appendChild(el('span', 'sp-mode-tag', '이해 영상'));
    }

    var headRight = el('div', 'sp-head-meta');
    var orientVertBtn = null;
    var orientLandBtn = null;
    if (hasVert) {
      var orientGrp = el('div', 'sp-orient-grp');
      orientGrp.setAttribute('role', 'group');
      orientGrp.setAttribute('aria-label', '영상 화면 비율');
      orientVertBtn = el('button', 'sp-orient-btn' + (isVertical ? ' is-on' : ''), '세로 9:16');
      orientVertBtn.type = 'button';
      orientVertBtn.setAttribute('data-orient-btn', 'vertical');
      orientVertBtn.setAttribute('aria-pressed', isVertical ? 'true' : 'false');
      orientLandBtn = el('button', 'sp-orient-btn' + (!isVertical ? ' is-on' : ''), '가로 16:9');
      orientLandBtn.type = 'button';
      orientLandBtn.setAttribute('data-orient-btn', 'landscape');
      orientLandBtn.setAttribute('aria-pressed', !isVertical ? 'true' : 'false');
      orientGrp.appendChild(orientVertBtn);
      orientGrp.appendChild(orientLandBtn);
      headRight.appendChild(orientGrp);
    }
    var dur = Number(meta.dur || meta.duration_sec || 0);
    if (dur > 0) {
      headRight.appendChild(el('span', 'sp-dur-txt', fmtDur(dur)));
    }
    head.appendChild(headLeft);
    head.appendChild(headRight);
    card.appendChild(head);

    // 2. 패널 A: 커스텀 Google Material 3 / YouTube Studio 플레이어
    var paneShorts = el('div', 'sp-pane sp-pane-shorts');
    paneShorts.setAttribute('role', 'tabpanel');

    if (meta.title || meta.short_title) {
      paneShorts.appendChild(el('div', 'sp-title', meta.title || meta.short_title));
    }

    var playerShell = el('div', 'sp-player');
    playerShell.tabIndex = 0;
    playerShell.setAttribute('role', 'region');
    playerShell.setAttribute('aria-label', (meta.title || meta.id) + ' 영상 플레이어');

    var stage = el('div', 'sp-stage');
    var video = doc.createElement('video');
    video.className = 'sp-video';
    video.controls = false;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');
    video.preload = 'metadata';
    video.src = srcUrl;
    if (posterUrl) video.poster = posterUrl;
    video.setAttribute('aria-label', (meta.title || meta.id) + ' 이해 영상');

    // 일시정지 시 중앙 프로스트 글래스 재생 FAB + 더블탭 탐색 토스트
    var scrim = el('div', 'sp-scrim');
    var bigPlay = el('button', 'sp-big-play');
    bigPlay.type = 'button';
    bigPlay.setAttribute('aria-label', '영상 재생');
    bigPlay.appendChild(mIcon('play'));

    var seekToast = el('div', 'sp-seek-toast');
    seekToast.setAttribute('aria-hidden', 'true');
    var toastTimer = null;
    function flashToast(label, side) {
      seekToast.textContent = label;
      seekToast.className = 'sp-seek-toast is-show' + (side ? (' is-' + side) : '');
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(function () {
        seekToast.classList.remove('is-show');
      }, 560);
    }

    var fallback = el('div', 'sp-fallback');
    fallback.hidden = true;

    stage.appendChild(video);
    stage.appendChild(scrim);
    stage.appendChild(bigPlay);
    stage.appendChild(seekToast);
    stage.appendChild(fallback);
    playerShell.appendChild(stage);

    // 2-B. 영상 아래에 깔끔하게 분리 도킹되는 Google Material 3 컨트롤 독 (영상 화면 0% 가림!)
    var dock = el('div', 'sp-dock');

    // 타임라인 스크러버
    var scrub = el('div', 'sp-scrub');
    scrub.setAttribute('role', 'slider');
    scrub.setAttribute('aria-label', '재생 위치');
    scrub.setAttribute('aria-valuemin', '0');
    scrub.setAttribute('aria-valuemax', String(dur || 100));
    scrub.setAttribute('aria-valuenow', '0');
    scrub.tabIndex = 0;

    var scrubRail = el('div', 'sp-scrub-rail');
    var scrubBuf = el('div', 'sp-scrub-buf');
    var scrubFill = el('div', 'sp-scrub-fill');
    var scrubThumb = el('div', 'sp-scrub-thumb');
    var scrubTip = el('div', 'sp-scrub-tip', '0:00');
    scrubRail.appendChild(scrubBuf);
    scrubRail.appendChild(scrubFill);
    scrubRail.appendChild(scrubThumb);
    scrub.appendChild(scrubRail);
    scrub.appendChild(scrubTip);
    dock.appendChild(scrub);

    // 단일 행 Google 컨트롤 바
    var ctrlRow = el('div', 'sp-ctrl-row');
    var ctrlLeft = el('div', 'sp-ctrl-grp');
    var ctrlRight = el('div', 'sp-ctrl-grp');

    var playBtn = el('button', 'sp-icobtn sp-play-btn');
    playBtn.type = 'button';
    playBtn.title = '재생 / 일시정지 (Space)';
    playBtn.setAttribute('aria-label', '재생');
    playBtn.appendChild(mIcon('play'));

    var backBtn = el('button', 'sp-icobtn');
    backBtn.type = 'button';
    backBtn.title = '10초 뒤로 (J)';
    backBtn.setAttribute('aria-label', '10초 뒤로');
    backBtn.appendChild(mIcon('replay10'));

    var fwdBtn = el('button', 'sp-icobtn');
    fwdBtn.type = 'button';
    fwdBtn.title = '10초 앞으로 (L)';
    fwdBtn.setAttribute('aria-label', '10초 앞으로');
    fwdBtn.appendChild(mIcon('forward10'));

    var timeEl = el('div', 'sp-time');
    var curEl = el('span', 'sp-time-cur', '0:00');
    var sepEl = el('span', 'sp-time-sep', ' / ');
    var totEl = el('span', 'sp-time-tot', dur > 0 ? fmtClock(dur) : '0:00');
    timeEl.appendChild(curEl);
    timeEl.appendChild(sepEl);
    timeEl.appendChild(totEl);

    ctrlLeft.appendChild(playBtn);
    ctrlLeft.appendChild(backBtn);
    ctrlLeft.appendChild(fwdBtn);
    ctrlLeft.appendChild(timeEl);

    // 우측: 배속 칩(1×→2×) · 음소거/볼륨 · PiP · 전체화면
    var speedBtn = el('button', 'sp-chip-btn sp-speed-btn', state.rate + '×');
    speedBtn.type = 'button';
    speedBtn.title = '재생 배속 변경';
    speedBtn.setAttribute('aria-label', '재생 배속');
    speedBtn.setAttribute('data-rate', String(state.rate));
    speedBtn.addEventListener('click', function () {
      var idx = RATES.indexOf(state.rate);
      var next = RATES[(idx + 1) % RATES.length];
      setRate(next);
      flashToast(next + '× 배속', '');
    });

    var volWrap = el('div', 'sp-vol-wrap');
    var muteBtn = el('button', 'sp-icobtn');
    muteBtn.type = 'button';
    muteBtn.title = '음소거 (M)';
    muteBtn.setAttribute('aria-label', '음소거');
    muteBtn.appendChild(mIcon('volOn'));

    var volSlider = doc.createElement('input');
    volSlider.type = 'range';
    volSlider.className = 'sp-vol-range';
    volSlider.min = '0';
    volSlider.max = '1';
    volSlider.step = '0.05';
    volSlider.value = '1';
    volSlider.setAttribute('aria-label', '볼륨 조절');
    volWrap.appendChild(muteBtn);
    volWrap.appendChild(volSlider);

    var pipBtn = el('button', 'sp-icobtn sp-pip-btn');
    pipBtn.type = 'button';
    pipBtn.title = '작은 창(PiP)';
    pipBtn.setAttribute('aria-label', '작은 창으로 보기');
    pipBtn.appendChild(mIcon('pip'));
    if (!doc.pictureInPictureEnabled) pipBtn.hidden = true;

    var fullBtn = el('button', 'sp-icobtn');
    fullBtn.type = 'button';
    fullBtn.title = '전체 화면 (F)';
    fullBtn.setAttribute('aria-label', '전체 화면');
    fullBtn.appendChild(mIcon('full'));

    ctrlRight.appendChild(speedBtn);
    ctrlRight.appendChild(volWrap);
    ctrlRight.appendChild(pipBtn);
    ctrlRight.appendChild(fullBtn);

    ctrlRow.appendChild(ctrlLeft);
    ctrlRow.appendChild(ctrlRight);
    dock.appendChild(ctrlRow);
    playerShell.appendChild(dock);
    paneShorts.appendChild(playerShell);

    // 플레이어 상태 동기화
    function setPlayIcon(playing) {
      while (playBtn.firstChild) playBtn.removeChild(playBtn.firstChild);
      playBtn.appendChild(mIcon(playing ? 'pause' : 'play'));
      playBtn.setAttribute('aria-label', playing ? '일시정지' : '재생');
      playerShell.classList.toggle('is-playing', playing);
    }

    function setMuteIcon(muted) {
      while (muteBtn.firstChild) muteBtn.removeChild(muteBtn.firstChild);
      muteBtn.appendChild(mIcon(muted ? 'volOff' : 'volOn'));
      muteBtn.setAttribute('aria-label', muted ? '음소거 해제' : '음소거');
    }

    function setFullIcon(isFull) {
      while (fullBtn.firstChild) fullBtn.removeChild(fullBtn.firstChild);
      fullBtn.appendChild(mIcon(isFull ? 'fullExit' : 'full'));
      fullBtn.setAttribute('aria-label', isFull ? '전체 화면 종료' : '전체 화면');
    }

    function togglePlay() {
      if (video.paused || video.ended) {
        // 다른 재생 중인 영상은 자동 일시정지
        players.forEach(function (other) {
          if (other.video && other.video !== video && !other.video.paused) {
            try { other.video.pause(); } catch (e) { /* 무시 */ }
          }
        });
        var p = video.play();
        if (p && typeof p.catch === 'function') p.catch(function () {});
      } else {
        video.pause();
      }
    }

    function seekBy(delta) {
      var target = Math.max(0, Math.min((video.duration || dur || 0), (video.currentTime || 0) + delta));
      try { video.currentTime = target; } catch (e) { /* 무시 */ }
      flashToast((delta > 0 ? '+' : '') + delta + '초', delta < 0 ? 'left' : 'right');
      syncScrub();
    }

    function syncScrub() {
      var d = (video.duration && isFinite(video.duration)) ? video.duration : (dur || 0);
      var c = video.currentTime || 0;
      var pct = d > 0 ? Math.max(0, Math.min(100, (c / d) * 100)) : 0;
      scrubFill.style.width = pct + '%';
      scrubThumb.style.left = pct + '%';
      curEl.textContent = fmtClock(c);
      if (d > 0) {
        totEl.textContent = fmtClock(d);
        scrub.setAttribute('aria-valuemax', String(Math.floor(d)));
      }
      scrub.setAttribute('aria-valuenow', String(Math.floor(c)));
      try {
        if (video.buffered && video.buffered.length > 0 && d > 0) {
          var bEnd = video.buffered.end(video.buffered.length - 1);
          scrubBuf.style.width = Math.min(100, (bEnd / d) * 100) + '%';
        }
      } catch (e) { /* 무시 */ }
    }

    // 스크러버 포인터 드래그 + 호버 미리보기
    var scrubbing = false;
    function scrubRatioFromEvent(e) {
      var rect = scrubRail.getBoundingClientRect();
      if (!rect.width) return 0;
      return Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    }
    function applyScrubEvent(e, commit) {
      var ratio = scrubRatioFromEvent(e);
      var d = (video.duration && isFinite(video.duration)) ? video.duration : (dur || 0);
      scrubTip.style.left = (ratio * 100) + '%';
      scrubTip.textContent = fmtClock(ratio * d);
      if (commit && d > 0) {
        try { video.currentTime = ratio * d; } catch (err) { /* 무시 */ }
        syncScrub();
      }
    }
    scrub.addEventListener('pointerdown', function (e) {
      scrubbing = true;
      scrub.classList.add('is-drag');
      try { scrub.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
      applyScrubEvent(e, true);
    });
    scrub.addEventListener('pointermove', function (e) {
      applyScrubEvent(e, scrubbing);
    });
    scrub.addEventListener('pointerup', function (e) {
      if (!scrubbing) return;
      scrubbing = false;
      scrub.classList.remove('is-drag');
      try { scrub.releasePointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
    });
    scrub.addEventListener('pointercancel', function () {
      scrubbing = false;
      scrub.classList.remove('is-drag');
    });

    // 스테이지 클릭(재생/일시정지) + 좌우 더블탭(-10s/+10s)
    var lastTapTs = 0;
    var lastTapSide = '';
    var singleTapTimer = null;
    function handleStageClick(e) {
      var rect = stage.getBoundingClientRect();
      var relX = rect.width ? ((e.clientX - rect.left) / rect.width) : 0.5;
      var side = relX < 0.28 ? 'left' : (relX > 0.72 ? 'right' : 'center');
      var now = Date.now();
      if (side !== 'center' && side === lastTapSide && (now - lastTapTs) < 300) {
        if (singleTapTimer) { clearTimeout(singleTapTimer); singleTapTimer = null; }
        lastTapTs = 0;
        seekBy(side === 'left' ? -10 : 10);
        return;
      }
      lastTapTs = now;
      lastTapSide = side;
      if (side === 'center') {
        togglePlay();
      } else {
        if (singleTapTimer) clearTimeout(singleTapTimer);
        singleTapTimer = setTimeout(function () {
          singleTapTimer = null;
          togglePlay();
        }, 210);
      }
    }
    video.addEventListener('click', handleStageClick);
    scrim.addEventListener('click', togglePlay);
    bigPlay.addEventListener('click', function (e) { e.stopPropagation(); togglePlay(); });

    playBtn.addEventListener('click', togglePlay);
    backBtn.addEventListener('click', function () { seekBy(-10); });
    fwdBtn.addEventListener('click', function () { seekBy(10); });

    muteBtn.addEventListener('click', function () {
      video.muted = !video.muted;
      if (!video.muted && video.volume === 0) {
        video.volume = 1;
        volSlider.value = '1';
      }
      setMuteIcon(video.muted || video.volume === 0);
    });
    volSlider.addEventListener('input', function () {
      var v = parseFloat(volSlider.value);
      video.volume = isNaN(v) ? 1 : v;
      video.muted = video.volume === 0;
      setMuteIcon(video.muted);
    });

    pipBtn.addEventListener('click', function () {
      try {
        if (doc.pictureInPictureElement === video) doc.exitPictureInPicture();
        else if (video.requestPictureInPicture) video.requestPictureInPicture();
      } catch (e) { /* 무시 */ }
    });

    fullBtn.addEventListener('click', function () {
      try {
        if (doc.fullscreenElement === playerShell || doc.webkitFullscreenElement === playerShell) {
          if (doc.exitFullscreen) doc.exitFullscreen();
          else if (doc.webkitExitFullscreen) doc.webkitExitFullscreen();
        } else if (playerShell.requestFullscreen) {
          playerShell.requestFullscreen();
        } else if (playerShell.webkitRequestFullscreen) {
          playerShell.webkitRequestFullscreen();
        } else if (typeof video.webkitEnterFullscreen === 'function') {
          video.webkitEnterFullscreen();
        }
      } catch (e) { /* 무시 */ }
    });
    doc.addEventListener('fullscreenchange', function () {
      setFullIcon(doc.fullscreenElement === playerShell);
    });

    video.addEventListener('loadedmetadata', function () {
      try { video.playbackRate = state.rate; } catch (e) { /* 무시 */ }
      syncScrub();
    });
    video.addEventListener('play', function () {
      try { video.playbackRate = state.rate; } catch (e) { /* 무시 */ }
      setPlayIcon(true);
    });
    video.addEventListener('pause', function () {
      setPlayIcon(false);
    });
    video.addEventListener('progress', syncScrub);
    video.addEventListener('seeked', syncScrub);
    video.addEventListener('timeupdate', function () {
      syncScrub();
      if (!state.watched[meta.id] && video.duration > 0 && (video.currentTime / video.duration) >= COMPLETE_RATIO) {
        setWatched(meta.id, meta.sec, true);
      }
    });
    video.addEventListener('ended', function () {
      setPlayIcon(false);
      setWatched(meta.id, meta.sec, true);
    });
    video.addEventListener('error', function () {
      video.hidden = true;
      scrim.hidden = true;
      bigPlay.hidden = true;
      fallback.hidden = false;
      fallback.textContent = '영상을 불러올 수 없습니다 (' + meta.id + '.mp4)';
    });

    // 플레이어 포커스 시 YouTube 스타일 단축키 지원 + 앱 단축키 충돌 방지
    playerShell.addEventListener('keydown', function (e) {
      if (e.key === ' ' || e.key === 'k' || e.key === 'K') {
        e.preventDefault(); e.stopPropagation(); togglePlay();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault(); e.stopPropagation(); seekBy(-5);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault(); e.stopPropagation(); seekBy(5);
      } else if (e.key === 'j' || e.key === 'J') {
        e.preventDefault(); e.stopPropagation(); seekBy(-10);
      } else if (e.key === 'l' || e.key === 'L') {
        e.preventDefault(); e.stopPropagation(); seekBy(10);
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault(); e.stopPropagation(); muteBtn.click();
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault(); e.stopPropagation(); fullBtn.click();
      }
    });

    if (hasVert && orientVertBtn && orientLandBtn) {
      function setOrient(nextVert) {
        if (nextVert === isVertical) return;
        isVertical = nextVert;
        var savedTime = 0;
        var wasPlaying = false;
        try {
          savedTime = video.currentTime || 0;
          wasPlaying = !video.paused && !video.ended;
        } catch (e) { /* 무시 */ }
        var nextMedia = resolveMedia(isVertical);
        card.classList.toggle('is-vertical', isVertical);
        card.setAttribute('data-orient', isVertical ? 'vertical' : 'landscape');
        orientVertBtn.classList.toggle('is-on', isVertical);
        orientVertBtn.setAttribute('aria-pressed', isVertical ? 'true' : 'false');
        orientLandBtn.classList.toggle('is-on', !isVertical);
        orientLandBtn.setAttribute('aria-pressed', !isVertical ? 'true' : 'false');
        video.hidden = false;
        scrim.hidden = false;
        bigPlay.hidden = false;
        fallback.hidden = true;
        if (nextMedia.poster) video.poster = nextMedia.poster;
        video.src = nextMedia.src;
        video.load();
        var restore = function () {
          video.removeEventListener('loadedmetadata', restore);
          try {
            if (savedTime > 0 && video.duration && savedTime < video.duration) {
              video.currentTime = savedTime;
            }
            video.playbackRate = state.rate;
            syncScrub();
            if (wasPlaying) video.play();
          } catch (e) { /* 무시 */ }
        };
        video.addEventListener('loadedmetadata', restore);
      }
      orientVertBtn.addEventListener('click', function () { setOrient(true); });
      orientLandBtn.addEventListener('click', function () { setOrient(false); });
    }

    // 2-C. 구글 Material 3 차분한 핵심 포인트 콜아웃
    if (meta.trap || meta.trap_1line) {
      var trap = el('div', 'sp-trap');
      var trapHead = el('span', 'sp-trap-lbl');
      trapHead.appendChild(mIcon('info'));
      trapHead.appendChild(doc.createTextNode('핵심 포인트'));
      trap.appendChild(trapHead);
      trap.appendChild(el('span', 'sp-trap-txt', meta.trap || meta.trap_1line));
      paneShorts.appendChild(trap);
    }

    // 2-D. 깔끔한 단일 푸터 (진도율 + 완료 체크 + 연습 문제)
    var bar = el('div', 'sp-bar');
    bar.appendChild(createProgressBlock());

    var actions = el('div', 'sp-actions');
    var doneBtn = el('button', 'sp-btn sp-done', '완료 표시');
    doneBtn.type = 'button';
    doneBtn.setAttribute('aria-pressed', 'false');
    doneBtn.addEventListener('click', function () {
      setWatched(meta.id, meta.sec, !state.watched[meta.id]);
    });
    actions.appendChild(doneBtn);

    var examHash = meta.exam_jump_hash || (meta.part ? '#exam-' + meta.part : '#exam-p2');
    var jump = el('a', 'sp-btn sp-exam', '연습 문제 →');
    jump.href = examHash;
    if (meta.sec) jump.setAttribute('data-sec', meta.sec);
    jump.title = '관련 단원 연습 문제로 이동';
    actions.appendChild(jump);

    bar.appendChild(actions);
    paneShorts.appendChild(bar);
    card.appendChild(paneShorts);

    var rateBtns = [];

    // 3. 패널 B: 기존 인터랙티브 도식(.ca-wrap) — 탭 전환 시 표시
    var paneCa = null;
    if (existingCaWrap) {
      paneCa = el('div', 'sp-pane sp-pane-ca');
      paneCa.setAttribute('role', 'tabpanel');
      paneCa.hidden = true;
      existingCaWrap.classList.add('sp-embedded-ca');
      paneCa.appendChild(existingCaWrap);
      card.appendChild(paneCa);

      function switchTab(which) {
        var isShorts = which === 'shorts';
        paneShorts.hidden = !isShorts;
        paneCa.hidden = isShorts;
        tabShortsBtn.classList.toggle('is-on', isShorts);
        tabShortsBtn.setAttribute('aria-selected', isShorts ? 'true' : 'false');
        tabCaBtn.classList.toggle('is-on', !isShorts);
        tabCaBtn.setAttribute('aria-selected', !isShorts ? 'true' : 'false');
        if (!isShorts && video && !video.paused) {
          try { video.pause(); } catch (e) { /* 무시 */ }
        }
        if (isShorts && existingCaWrap.__ca && existingCaWrap.__ca.playing) {
          existingCaWrap.__ca.pause();
        }
      }

      tabShortsBtn.addEventListener('click', function () { switchTab('shorts'); });
      tabCaBtn.addEventListener('click', function () { switchTab('ca'); });
    }

    var entry = {
      id: meta.id,
      meta: meta,
      root: card,
      video: video,
      speedBtn: speedBtn,
      rateBtns: rateBtns,
      doneBtn: doneBtn,
      caWrap: existingCaWrap || null
    };
    players.push(entry);
    syncWatchedUI(entry);
    syncRateUI();
    syncProgressUI();
    return entry;
  }

  // ------------------------------------------------------------------ 마운트
  function mountItem(meta) {
    var sec = doc.getElementById(meta.sec);
    if (!sec || sec.querySelector('.sp-card[data-short-id="' + meta.id + '"]')) return null;

    // .ca-slot 이 아직 마운트되지 않았다면 CryptoAnim 먼저 초기화
    if (sec.querySelector('.ca-slot') && global.CryptoAnim && typeof global.CryptoAnim.init === 'function') {
      global.CryptoAnim.init();
    }

    var existingCa = sec.querySelector('.ca-wrap');
    if (existingCa && existingCa.parentNode) {
      var host = el('div', 'sp-slot');
      host.setAttribute('data-short', meta.id);
      existingCa.parentNode.insertBefore(host, existingCa);
      var entryWithCa = buildCard(meta, existingCa);
      host.appendChild(entryWithCa.root);
      return entryWithCa;
    }

    // .ca-wrap 이 없는 일반 단원: 명시적 .sp-slot 우선, 없으면 .g.ux-memo 직전에 자동 삽입
    var slot = sec.querySelector('.sp-slot[data-short="' + meta.id + '"]');
    if (!slot) {
      var cols = sec.querySelector('.fused .cols');
      if (!cols) return null;
      slot = el('div', 'sp-slot');
      slot.setAttribute('data-short', meta.id);
      var memo = cols.querySelector(':scope > .g.ux-memo');
      if (memo) cols.insertBefore(slot, memo);
      else cols.appendChild(slot);
    }
    var entry = buildCard(meta, null);
    while (slot.firstChild) slot.removeChild(slot.firstChild);
    slot.appendChild(entry.root);
    return entry;
  }

  function register(extraItems) {
    if (!Array.isArray(extraItems)) return;
    var existingIds = {};
    activeList.forEach(function (x) { existingIds[x.id] = true; });
    extraItems.forEach(function (item) {
      if (!item || !item.id || !item.sec || existingIds[item.id]) return;
      existingIds[item.id] = true;
      activeList.push(item);
      mountItem(item);
    });
    syncProgressUI();
  }

  var started = false;
  function init() {
    if (started || !doc.querySelector('section.sec')) return false;
    started = true;
    activeList.forEach(mountItem);
    if (Array.isArray(global.__STUDY_SHORTS_EXTRA__)) {
      register(global.__STUDY_SHORTS_EXTRA__);
    }
    syncProgressUI();
    global.addEventListener('storage', function (e) {
      if (e.key !== STORE_KEY) return;
      state = readStore();
      players.forEach(syncWatchedUI);
      syncRateUI();
      syncProgressUI();
    });
    return true;
  }

  global.StudyShorts = {
    version: VERSION,
    CATALOG: CATALOG,
    PART_OVERVIEWS: PART_OVERVIEWS,
    getPartOverview: getPartOverview,
    init: init,
    register: register,
    setRate: setRate,
    setWatched: setWatched,
    getProgress: computeProgress,
    players: function () { return players.slice(); }
  };

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
