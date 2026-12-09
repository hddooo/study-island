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
