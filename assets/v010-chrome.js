/* ==========================================================================
 * Study Island v0.1.0 — Studio Chrome Module (v010-chrome.js)
 * --------------------------------------------------------------------------
 * - 외부 라이브러리 0개 · DOM createElement 전용 · CSP 'self' 100% 준수
 * - 단일 버전 상수: APP_VERSION = 'v0.1.0'
 * - 기능:
 *   (a) 상단 로고 옆 깔끔한 버전 배지 ('v0.1.0')
 *   (b) 페이지 하단 저작권 푸터 ('© 2026 blockmonkey. All rights reserved. · Study Island v0.1.0')
 *   (c) 마인드맵 Depth 1 (Part 1~7) 상단 슬림 '40초 파트 소개 영상' 버튼 및 모달 플레이어
 * ========================================================================== */
(function (global) {
  'use strict';

  var APP_VERSION = 'v0.17.0';
  var COPYRIGHT_TEXT = '© 2026 blockmonkey. All rights reserved.';

  var PART_OVERVIEWS = {
    p1: {
      num: 'Part 1',
      title: 'Part 1 정보보호 개요 — 전체 숲 지도',
      desc: 'CIA 목표 · 공격 유형 · X.800 · 위험 용어 · OECD 8원칙 · 제로 트러스트 40초 요약',
      file: 'part1-overview.mp4'
    },
    p2: {
      num: 'Part 2',
      title: 'Part 2 암호학 — 전체 숲 지도',
      desc: '암호 기초 · 대칭키(DES/AES/운용모드) · 공개키 · 해시 · 전자서명 · PKI · 커버로스 40초 요약',
      file: 'part2-overview.mp4'
    },
    p3: {
      num: 'Part 3',
      title: 'Part 3 접근통제 — 전체 숲 지도',
      desc: '식별·인증·OTP·통합인증(SSO/OAuth2/OIDC) · 접근통제·보안 모델(BLP/Biba) 40초 요약',
      file: 'part3-overview.mp4'
    },
    p4: {
      num: 'Part 4',
      title: 'Part 4 시스템 보안 — 전체 숲 지도',
      desc: 'OS 기초 · 윈도우/리눅스 · 악성코드 · 메모리 공격 방어 · DB · 모바일 · 클라우드 40초 요약',
      file: 'part4-overview.mp4'
    },
    p5: {
      num: 'Part 5',
      title: 'Part 5 네트워크 보안 — 전체 숲 지도',
      desc: 'OSI·명령어·정찰 · 스푸핑·DoS·APT · 방화벽·IDS/IPS·IPSec·무선랜 40초 요약',
      file: 'part5-overview.mp4'
    },
    p6: {
      num: 'Part 6',
      title: 'Part 6 애플리케이션 보안 — 전체 숲 지도',
      desc: '웹 기초 · 4대 웹 공격 · SSL/TLS · SSH/FTP · 이메일(PGP/S-MIME) · 전자상거래 40초 요약',
      file: 'part6-overview.mp4'
    },
    p7: {
      num: 'Part 7',
      title: 'Part 7 관리 및 법규 — 전체 숲 지도',
      desc: 'ISMS-P · 위험 관리 · BCP/DRS · 침해대응/포렌식 · 보안 평가(CC) · 핵심 법규 40초 요약',
      file: 'part7-overview.mp4'
    }
  };

  function el(tag, cls, txt) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (typeof txt === 'string') node.textContent = txt;
    return node;
  }

  function getRootPrefix() {
    var bar = document.getElementById('subj-bar');
    if (bar) {
      var r = bar.getAttribute('data-root');
      if (r) return r.endsWith('/') ? r : (r + '/');
    }
    return './';
  }

  /* ------------------------------------------------------------------------
   * (a) 상단 로고 옆 v0.1.0 버전 배지
   * ------------------------------------------------------------------------ */
  function mountVersionBadge() {
    var brand = document.querySelector('#subj-bar .sb-brand');
    if (!brand) return false;
    if (brand.querySelector('[data-v010-ver="1"]')) return true;

    var badge = el('span', 'v010-ver', APP_VERSION);
    badge.setAttribute('data-v010-ver', '1');
    badge.setAttribute('aria-label', '버전 ' + APP_VERSION);
    brand.appendChild(badge);
    return true;
  }

  /* ------------------------------------------------------------------------
   * (b) 페이지 하단 깔끔한 저작권 푸터
   * ------------------------------------------------------------------------ */
  function mountFooter() {
    if (document.getElementById('v010-footer')) return;

    var footer = el('footer', 'v010-footer');
    footer.id = 'v010-footer';
    footer.setAttribute('role', 'contentinfo');

    var inner = el('div', 'v010-footer-in');
    inner.appendChild(el('span', 'v010-footer-copy', COPYRIGHT_TEXT));
    inner.appendChild(el('span', 'v010-footer-sep', '·'));
    inner.appendChild(el('span', 'v010-footer-brand', 'Study Island ' + APP_VERSION));

    footer.appendChild(inner);
    document.body.appendChild(footer);
  }

  /* ------------------------------------------------------------------------
   * (c) 파트 소개 영상 모달 플레이어 & 마인드맵 Depth 1 버튼 연동
   * ------------------------------------------------------------------------ */
  var modalState = {
    backdrop: null,
    video: null,
    pill: null,
    title: null,
    desc: null,
    err: null,
    lastTrigger: null
  };

  function ensureModal() {
    if (modalState.backdrop) return modalState;

    var backdrop = el('div', 'v010-modal-backdrop');
    backdrop.id = 'v010-part-modal';
    backdrop.setAttribute('hidden', '');

    var dialog = el('div', 'v010-modal');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', 'v010-modal-title');

    var hd = el('div', 'v010-modal-hd');
    var hdL = el('div', 'v010-modal-hd-l');
    var pill = el('span', 'v010-modal-pill', 'Part');
    var title = el('h2', 'v010-modal-title', '');
    title.id = 'v010-modal-title';
    hdL.appendChild(pill);
    hdL.appendChild(title);

    var closeBtn = el('button', 'v010-modal-close', '✕');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', '파트 소개 영상 닫기');
    closeBtn.addEventListener('click', closePartModal);

    hd.appendChild(hdL);
    hd.appendChild(closeBtn);

    var body = el('div', 'v010-modal-body');
    var shell = el('div', 'v010-video-shell');
    var video = el('video', 'v010-video');
    video.setAttribute('controls', '');
    video.setAttribute('playsinline', '');
    video.setAttribute('preload', 'metadata');
    shell.appendChild(video);

    var err = el('div', 'v010-video-err', '소개 영상 파일을 불러올 수 없습니다. 잠시 후 다시 시도해 주세요.');
    video.addEventListener('error', function () {
      if (!backdrop.hasAttribute('hidden')) {
        err.classList.add('is-show');
      }
    });
    video.addEventListener('loadeddata', function () {
      err.classList.remove('is-show');
    });

    var ft = el('div', 'v010-modal-ft');
    var desc = el('span', 'v010-modal-desc', '');
    var hint = el('span', 'v010-modal-hint', 'ESC 키 또는 바깥 클릭으로 닫기');
    ft.appendChild(desc);
    ft.appendChild(hint);

    body.appendChild(shell);
    body.appendChild(err);
    body.appendChild(ft);

    dialog.appendChild(hd);
    dialog.appendChild(body);
    backdrop.appendChild(dialog);

    backdrop.addEventListener('click', function (ev) {
      if (ev.target === backdrop) closePartModal();
    });

    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && modalState.backdrop && !modalState.backdrop.hasAttribute('hidden')) {
        ev.preventDefault();
        ev.stopPropagation();
        closePartModal();
      }
    }, true);

    document.body.appendChild(backdrop);

    modalState.backdrop = backdrop;
    modalState.video = video;
    modalState.pill = pill;
    modalState.title = title;
    modalState.desc = desc;
    modalState.err = err;
    return modalState;
  }

  function openPartModal(partId, triggerEl) {
    var meta = PART_OVERVIEWS[partId];
    if (!meta) return false;

    var m = ensureModal();
    m.lastTrigger = triggerEl || document.activeElement;
    m.pill.textContent = meta.num + ' · 40초 소개';
    m.title.textContent = meta.title;
    m.desc.textContent = meta.desc;
    m.err.classList.remove('is-show');

    var verQ = '?v=' + APP_VERSION.replace(/^v/, '');
    var src = getRootPrefix() + 'assets/videos/' + meta.file + verQ;
    var poster = getRootPrefix() + 'assets/videos/posters/' + meta.file.replace(/\.mp4$/i, '.jpg') + verQ;
    if (m.video.getAttribute('poster') !== poster) {
      m.video.setAttribute('poster', poster);
    }
    if (m.video.getAttribute('src') !== src) {
      m.video.setAttribute('src', src);
    }
    m.video.currentTime = 0;

    m.backdrop.removeAttribute('hidden');
    requestAnimationFrame(function () {
      m.backdrop.classList.add('is-open');
    });

    var closeBtn = m.backdrop.querySelector('.v010-modal-close');
    if (closeBtn) closeBtn.focus();
    return true;
  }

  function closePartModal() {
    if (!modalState.backdrop || modalState.backdrop.hasAttribute('hidden')) return;
    try {
      modalState.video.pause();
    } catch (_) {}
    modalState.backdrop.classList.remove('is-open');
    modalState.backdrop.setAttribute('hidden', '');
    if (modalState.lastTrigger && typeof modalState.lastTrigger.focus === 'function') {
      try { modalState.lastTrigger.focus(); } catch (_) {}
    }
    modalState.lastTrigger = null;
  }

  function findHomeMindmapPanel() {
    var crumbs = document.querySelector('.mm-crumbs');
    if (!crumbs) return null;
    return crumbs.closest('.mm-panel, .mm-wrap') || crumbs.parentElement;
  }

  function detectDepth1PartId(panel) {
    if (!panel) return null;
    // Depth 1일 때만 data-mm-crumb="1"이 is-current이고 data-mm-crumb="2"가 없음
    var c2 = panel.querySelector('.mm-crumb[data-mm-crumb="2"]');
    if (c2) return null;
    var c1 = panel.querySelector('.mm-crumb[data-mm-crumb="1"].is-current');
    if (!c1) return null;

    var txt = (c1.textContent || '').trim();
    var m = txt.match(/Part\s*([1-7])\b/i);
    if (m) return 'p' + m[1];
    return null;
  }

  function syncMindmapPartOverviewBtn() {
    var panel = findHomeMindmapPanel();
    if (!panel) return;
    var hdRight = panel.querySelector('.mm-hd-right');
    if (!hdRight) return;

    var partId = detectDepth1PartId(panel);
    var existing = hdRight.querySelector('[data-v010-part-video]');

    if (!partId || !PART_OVERVIEWS[partId]) {
      if (existing) existing.remove();
      return;
    }

    if (existing && existing.getAttribute('data-v010-part-video') === partId) {
      return;
    }
    if (existing) existing.remove();

    var meta = PART_OVERVIEWS[partId];
    var btn = el('button', 'mm-btn v010-ov-btn');
    btn.type = 'button';
    btn.setAttribute('data-v010-part-video', partId);
    btn.setAttribute('title', meta.title + ' 재생');
    btn.appendChild(el('span', 'v010-ov-dot'));
    btn.appendChild(el('span', '', '40초 파트 소개 영상'));
    btn.addEventListener('click', function () {
      openPartModal(partId, btn);
    });

    hdRight.insertBefore(btn, hdRight.firstChild);
  }

  function startObservers() {
    var syncScheduled = false;
    function scheduleSync() {
      if (syncScheduled) return;
      syncScheduled = true;
      requestAnimationFrame(function () {
        syncScheduled = false;
        mountVersionBadge();
        syncMindmapPartOverviewBtn();
      });
    }

    var rootTarget = document.querySelector('main') || document.body;
    if (rootTarget && typeof MutationObserver === 'function') {
      var mainObs = new MutationObserver(function (muts) {
        for (var i = 0; i < muts.length; i++) {
          var t = muts[i].target;
          if (t && t.nodeType === 1 && t.closest && t.closest('#v010-part-modal')) continue;
          scheduleSync();
          break;
        }
      });
      mainObs.observe(rootTarget, { childList: true, subtree: true });
    }

    var bar = document.getElementById('subj-bar');
    if (bar && typeof MutationObserver === 'function') {
      var barObs = new MutationObserver(scheduleSync);
      barObs.observe(bar, { childList: true, subtree: true });
    }

    global.addEventListener('hashchange', scheduleSync);
    scheduleSync();
  }

  function init() {
    mountVersionBadge();
    mountFooter();
    startObservers();
  }

  global.STUDY_ISLAND_VERSION = APP_VERSION;
  global.StudyV010 = {
    version: APP_VERSION,
    openPartOverview: openPartModal,
    closePartOverview: closePartModal,
    sync: syncMindmapPartOverviewBtn
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
