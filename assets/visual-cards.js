/*!
 * visual-cards.js — Study Island 경량 인포그래픽 카드 + 클릭 전체화면 라이트박스 (v1.0.0)
 *
 * - 외부 라이브러리 0개 · 순수 DOM API 전용 · CSP 'self' 100% 준수 (createElement / textContent / addEventListener)
 * - 6개 핵심 개념 카드 위치에 인포그래픽을 자동 마운트(loading="lazy")
 * - 카드 클릭 시 전체화면 라이트박스 확대 · ESC / 배경 클릭 / 닫기 버튼으로 복귀
 */
(function (global) {
  'use strict';

  var doc = global.document;
  if (!doc) return;

  var ITEMS = [
    {
      id: 'cia-story',
      sec: 'p1-1',
      src: './assets/img/cia_story.jpg',
      alt: '정보보호 3대 목표 기밀성·무결성·가용성의 공격과 방어 비유 만화',
      badge: '한눈에 그림',
      title: '정보보호 3대 목표 (CIA) — 공격과 방어 한눈에',
      caption: '기밀성(엿보기 차단→암호화·접근통제), 무결성(위변조 차단→해시·MAC·서명), 가용성(항상 접속→이중화·백업)을 비유로 한눈에 연결합니다.',
      mount: { kind: 'end-group', match: 'CIA' }
    },
    {
      id: 'zero-trust-story',
      sec: 'p1-6',
      src: './assets/img/zero_trust_story.jpg',
      alt: '기존 경계 성벽 보안과 제로 트러스트 내부 검증 모델 비교 만화',
      badge: '한눈에 비교',
      title: '경계 성벽 보안 vs 제로 트러스트 (Never Trust, Always Verify)',
      caption: '한 번 뚫리면 내부가 무방비인 성벽 모델과 달리, 제로 트러스트는 모든 문마다 신원·기기를 매번 검증하고 최소 권한만 부여합니다.',
      mount: { kind: 'end-group', match: '제로 트러스트' }
    },
    {
      id: 'xor-magic',
      sec: 'p2-1',
      src: './assets/img/xor_magic.jpg',
      alt: 'XOR 연산의 가역성(같은 키로 두 번 XOR하면 평문 복원) 인포그래픽',
      badge: '기초 원리',
      title: 'XOR 연산 가역성 — 같은 열쇠로 잠그고 풀기',
      caption: 'XOR은 두 비트가 같으면 0, 다르면 1이 나오며 암호문에 같은 키를 한 번 더 XOR하면 원래 평문이 그대로 복원됩니다.',
      mount: { kind: 'end-group', match: '혼돈 · 확산' }
    },
    {
      id: 'caesar-cipher-story',
      sec: 'p2-2',
      src: './assets/img/caesar_cipher_story.jpg',
      alt: '고전 암호 치환(카이사르 +3칸 밀기)과 전치(자리 섞기) 비교 그림',
      badge: '원리 그림',
      title: '치환 암호(글자 교체) vs 전치 암호(자리 섞기)',
      caption: '치환(HELLO→KHOOR)은 글자 자체를 바꿔 혼돈의 원형이 되고, 전치(SECURITY→SCRTEUIY)는 글자 자리만 섞어 확산의 원형이 됩니다.',
      mount: { kind: 'end-group', match: '전치' }
    },
    {
      id: 'sym-vs-asym-story',
      sec: 'p2-3',
      src: './assets/img/sym_vs_asym_story.jpg',
      alt: '대칭키(같은 열쇠 공유)와 공개키(우체통 자물쇠와 개인키) 비교 만화',
      badge: '한눈에 비교',
      title: '대칭키(같은 열쇠) vs 공개키(공개 자물쇠 · 개인 열쇠)',
      caption: '대칭키는 빠르지만 열쇠 전달이 위험하고, 공개키는 누구나 자물쇠로 잠그되 주인의 개인키만 열 수 있어 키 배송 문제를 해결합니다.',
      mount: { kind: 'end-group', match: '대칭키' }
    },
    {
      id: 'block-vs-stream-story',
      sec: 'p2-4',
      src: './assets/img/block_vs_stream_story.jpg',
      alt: '블록 암호(128비트 상자 포장)와 스트림 암호(1비트 실시간 XOR) 비교 만화',
      badge: '한눈에 비교',
      title: '블록 암호(상자 포장) vs 스트림 암호(1비트 실시간 XOR)',
      caption: '블록 암호는 고정 크기 상자(패딩 포함)로 포장해 파일·DB에, 스트림 암호는 1비트씩 실시간 XOR해 음성·스트리밍·TLS에 쓰입니다.',
      mount: { kind: 'after-tech', match: '스트림 암호' }
    },
    {
      id: 'feistel-vs-spn',
      sec: 'p2-4',
      src: './assets/img/feistel_vs_spn.jpg',
      alt: 'Feistel 네트워크(DES·SEED)와 SPN 구조(AES·ARIA) 비교 인포그래픽',
      badge: '한눈에 비교',
      title: 'Feistel 구조 vs SPN 구조 비교',
      caption: 'Feistel(DES·SEED)은 절반씩 교차해 암·복호 회로가 같고, SPN(AES·ARIA)은 블록 전체를 S-Box·P-Box로 동시에 섞어 더 빠르고 강합니다.',
      mount: { kind: 'after-tech', match: 'SPN 구조' }
    },
    {
      id: 'ecb-vs-cbc',
      sec: 'p2-6',
      src: './assets/img/ecb_vs_cbc.jpg',
      alt: 'ECB 모드와 CBC 모드의 암호화 패턴 비교 인포그래픽',
      badge: '한눈에 비교',
      title: 'ECB vs CBC — 패턴 노출과 사슬 연결',
      caption: 'ECB는 같은 블록이 같은 모양으로 드러나지만, CBC는 초기화 벡터(IV)와 앞 암호문을 사슬처럼 엮어 패턴을 완전히 숨깁니다.',
      mount: { kind: 'after-tech', match: 'CBC' }
    },
    {
      id: 'dh-paint-story',
      sec: 'p2-7',
      src: './assets/img/dh_paint_story.jpg',
      alt: 'Diffie-Hellman 물감 섞기 비유 키 교환 흐름도',
      badge: '원리 그림',
      title: 'Diffie-Hellman 물감 섞기 키 교환',
      caption: '공개 색(노랑)에 Alice·Bob이 각자 비밀 색을 섞어 교환한 뒤 내 비밀 색을 한 번 더 섞으면, Trudy가 도청해도 똑같은 공유키가 완성됩니다.',
      mount: { kind: 'inside-tech', match: 'Diffie-Hellman' }
    },
    {
      id: 'hybrid-crypto',
      sec: 'p2-8',
      src: './assets/img/hybrid_crypto.jpg',
      alt: '하이브리드 암호(대칭키 + 공개키 조합) 전송 구조도',
      badge: '구조 한눈에',
      title: '하이브리드 암호 — 대칭키 속도 + 공개키 키 전달',
      caption: '대용량 데이터는 빠른 대칭키(AES)로 암호화하고, 그 세션키만 수신자 공개키(RSA)로 잠가 함께 보내 속도와 안전을 동시에 잡습니다.',
      mount: { kind: 'end-group', match: '하이브리드 암호' }
    },
    {
      id: 'crypto-attacks-story',
      sec: 'p2-9',
      src: './assets/img/crypto_attacks_story.jpg',
      alt: '암호 해독 4단계 공격 모델 COA KPA CPA CCA 탐정 만화',
      badge: '4단계 그림',
      title: '암호 해독 4단계 (COA → KPA → CPA → CCA)',
      caption: '암호문만 보는 COA가 가장 어렵고, 원하는 평문(CPA)이나 암호문(CCA)을 기계에 직접 넣어 볼수록 해독이 쉬워집니다.',
      mount: { kind: 'end-group', match: 'COA' }
    },
    {
      id: 'hash-mac-sig',
      sec: 'p2-11',
      src: './assets/img/hash_mac_sig.jpg',
      alt: '해시 함수, MAC/HMAC, 전자서명의 무결성·인증·부인방지 비교 인포그래픽',
      badge: '한눈에 비교',
      title: '해시 vs MAC/HMAC vs 전자서명 — 3종 보안 목표 비교',
      caption: '해시는 키 없이 무결성만, MAC/HMAC은 공유 비밀키로 무결성·인증까지, 전자서명은 송신자 개인키로 부인방지까지 보장합니다.',
      mount: { kind: 'end-group', match: 'MAC(Message' }
    },
    {
      id: 'pki-crl-ocsp',
      sec: 'p2-13',
      src: './assets/img/pki_crl_ocsp.jpg',
      alt: 'PKI(RA, CA, Directory) 발급 흐름과 CRL·OCSP 폐지 확인 비교도',
      badge: '구조 한눈에',
      title: 'PKI 발급 흐름(RA · CA · LDAP) & 폐지 확인(CRL vs OCSP)',
      caption: 'RA가 신원을 확인하고 CA가 X.509 인증서를 발급·서명하며, 폐지 여부는 주기적 목록(CRL) 또는 실시간 조회(OCSP)로 확인합니다.',
      mount: { kind: 'end-group', match: '폐지 확인' }
    },
    {
      id: 'kerberos-sso',
      sec: 'p2-14',
      src: './assets/img/kerberos_sso.jpg',
      alt: '커버로스(Kerberos) AS·TGS 티켓 발급과 타임스탬프 기반 SSO 흐름도',
      badge: '흐름 한눈에',
      title: '커버로스 (Kerberos) 티켓 발급 · SSO 흐름',
      caption: '클라이언트가 AS에서 티켓 교환권(TGT)을 받아 TGS에서 서비스 티켓으로 바꾸고, 타임스탬프로 재전송 공격을 막으며 서버에 접속합니다.',
      mount: { kind: 'before-ca-in-group', match: '커버로스' }
    },
    {
      id: 'xss-vs-csrf',
      sec: 'p6-2',
      src: './assets/img/xss_vs_csrf.jpg',
      alt: 'XSS와 CSRF 공격 대상·경로·방어책 비교 인포그래픽',
      badge: '한눈에 비교',
      title: 'XSS vs CSRF — 공격 대상과 방어 핵심 비교',
      caption: 'XSS는 피해자 브라우저에서 악성 스크립트를 실행해 쿠키를 훔치고, CSRF는 피해자 세션을 빌려 웹 서버에 위조 요청을 보냅니다.',
      mount: { kind: 'end-group', match: 'CSRF' }
    }
  ];

  var lbEl = null;
  var lbImg = null;
  var lbTitle = null;
  var lbCap = null;
  var lastTrigger = null;

  function el(tag, cls, text) {
    var node = doc.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function ensureLightbox() {
    if (lbEl) return lbEl;

    lbEl = el('div', '');
    lbEl.id = 'vc-lightbox';
    lbEl.hidden = true;
    lbEl.setAttribute('role', 'dialog');
    lbEl.setAttribute('aria-modal', 'true');
    lbEl.setAttribute('aria-label', '인포그래픽 크게 보기');

    lbEl.addEventListener('click', function (e) {
      if (e.target === lbEl) closeLightbox();
    });

    var frame = el('div', 'vc-lb-frame');

    var top = el('div', 'vc-lb-head');
    lbTitle = el('div', 'vc-lb-title', '');
    var closeBtn = el('button', 'vc-lb-close', '✕ 닫기');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', '크게 보기 닫기');
    closeBtn.addEventListener('click', closeLightbox);
    top.appendChild(lbTitle);
    top.appendChild(closeBtn);
    frame.appendChild(top);

    var stage = el('div', 'vc-lb-stage');
    lbImg = doc.createElement('img');
    lbImg.className = 'vc-lb-img';
    lbImg.alt = '';
    stage.appendChild(lbImg);
    frame.appendChild(stage);

    lbCap = el('div', 'vc-lb-cap', '');
    frame.appendChild(lbCap);

    lbEl.appendChild(frame);
    doc.body.appendChild(lbEl);
    return lbEl;
  }

  function openLightbox(item, triggerEl) {
    if (!item) return;
    ensureLightbox();
    lastTrigger = triggerEl || null;
    lbImg.src = item.src;
    lbImg.alt = item.alt;
    lbTitle.textContent = item.title;
    lbCap.textContent = item.caption;
    lbEl.hidden = false;
    doc.body.classList.add('vc-lb-open');
    var closeBtn = lbEl.querySelector('.vc-lb-close');
    if (closeBtn) closeBtn.focus();
  }

  function closeLightbox() {
    if (!lbEl || lbEl.hidden) return;
    lbEl.hidden = true;
    doc.body.classList.remove('vc-lb-open');
    if (lastTrigger && typeof lastTrigger.focus === 'function') {
      try { lastTrigger.focus(); } catch (e) { /* ignore */ }
    }
    lastTrigger = null;
  }

  function buildCard(item) {
    var fig = el('figure', 'vc-card');
    fig.setAttribute('data-vc-id', item.id);

    var trigger = el('button', 'vc-trigger');
    trigger.type = 'button';
    trigger.setAttribute('aria-label', item.title + ' — 클릭해서 크게 보기');

    var img = doc.createElement('img');
    img.className = 'vc-img';
    img.src = item.src;
    img.alt = item.alt;
    img.loading = 'lazy';
    img.decoding = 'async';
    trigger.appendChild(img);

    trigger.addEventListener('click', function () {
      openLightbox(item, trigger);
    });

    fig.appendChild(trigger);

    var cap = el('figcaption', 'vc-cap');
    var capMain = el('div', 'vc-cap-main');
    capMain.appendChild(el('span', 'vc-cap-badge', item.badge));
    capMain.appendChild(el('span', 'vc-cap-text', item.caption));
    cap.appendChild(capMain);

    var capHint = el('button', 'vc-cap-btn', '🔍 클릭해서 크게 보기');
    capHint.type = 'button';
    capHint.addEventListener('click', function () {
      openLightbox(item, trigger);
    });
    cap.appendChild(capHint);

    fig.appendChild(cap);
    return fig;
  }

  function findTech(sec, match) {
    var list = sec.querySelectorAll('.ux-tech');
    for (var i = 0; i < list.length; i++) {
      var hd = list[i].querySelector('.ux-tech-hd');
      if (hd && hd.textContent.indexOf(match) !== -1) return list[i];
    }
    return null;
  }

  function findGroup(sec, match) {
    var list = sec.querySelectorAll('.g');
    for (var i = 0; i < list.length; i++) {
      var h4 = list[i].querySelector('h4');
      if (h4 && h4.textContent.indexOf(match) !== -1) return list[i];
    }
    return null;
  }

  function mountItem(item) {
    var sec = doc.getElementById(item.sec);
    if (!sec) return false;
    if (sec.querySelector('[data-vc-id="' + item.id + '"]')) return true;

    var card = buildCard(item);
    var m = item.mount;

    if (m.kind === 'after-tech') {
      var techAfter = findTech(sec, m.match);
      if (techAfter && techAfter.parentNode) {
        techAfter.parentNode.insertBefore(card, techAfter.nextSibling);
        return true;
      }
    } else if (m.kind === 'inside-tech') {
      var techIn = findTech(sec, m.match);
      if (techIn) {
        techIn.appendChild(card);
        return true;
      }
    } else if (m.kind === 'end-group') {
      var grp = findGroup(sec, m.match);
      if (grp) {
        grp.appendChild(card);
        return true;
      }
    } else if (m.kind === 'before-ca-in-group') {
      var grpCa = findGroup(sec, m.match);
      if (grpCa) {
        var anchor = grpCa.querySelector('.sp-wrap, .ca-wrap, .ca-slot');
        if (anchor && anchor.parentNode === grpCa) {
          grpCa.insertBefore(card, anchor);
        } else {
          grpCa.appendChild(card);
        }
        return true;
      }
    }
    return false;
  }

  function mountAll() {
    for (var i = 0; i < ITEMS.length; i++) {
      mountItem(ITEMS[i]);
    }
  }

  function bindKeys() {
    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && lbEl && !lbEl.hidden) {
        e.preventDefault();
        e.stopImmediatePropagation();
        closeLightbox();
      }
    }, true);
  }

  function init() {
    mountAll();
    bindKeys();
  }

  global.StudyVisualCards = {
    version: '1.0.0',
    items: ITEMS,
    open: function (id) {
      for (var i = 0; i < ITEMS.length; i++) {
        if (ITEMS[i].id === id) {
          openLightbox(ITEMS[i], null);
          return true;
        }
      }
      return false;
    },
    close: closeLightbox,
    mountAll: mountAll
  };

  if (doc.readyState === 'loading') {
    doc.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
