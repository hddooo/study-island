/*
 * Study Island 다크/라이트 테마 토글 (경량 무의존성)
 * - switcher.js 실행 직후 로드하면 #subj-bar 우측 끝에 토글 버튼을 자동 삽입
 * - localStorage('si_theme') 에 'dark' | 'light' 저장 (기본값 'dark')
 * - meta[name="theme-color"] 색상도 함께 동기화
 */
(function () {
  'use strict';

  var KEY = 'si_theme';
  var root = document.documentElement;
  var THEME_COLOR = { dark: '#111318', light: '#f7f6f2' };

  function readSaved() {
    try {
      var v = localStorage.getItem(KEY);
      if (v === 'light' || v === 'dark') return v;
    } catch (e) {}
    return root.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  }

  function applyTheme(mode, persist) {
    root.setAttribute('data-theme', mode);
    if (persist) {
      try { localStorage.setItem(KEY, mode); } catch (e) {}
    }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', THEME_COLOR[mode] || THEME_COLOR.dark);

    var btn = document.getElementById('si-theme-toggle');
    if (btn) {
      var isLight = mode === 'light';
      btn.setAttribute('aria-pressed', String(isLight));
      btn.setAttribute('title', isLight ? '다크 모드로 전환' : '라이트 모드로 전환');
      btn.innerHTML = isLight
        ? '<span aria-hidden="true">🌙</span><span class="si-theme-lbl">다크</span>'
        : '<span aria-hidden="true">☀️</span><span class="si-theme-lbl">라이트</span>';
    }
  }

  var initial = readSaved();
  applyTheme(initial, false);

  function mountButton() {
    var bar = document.getElementById('subj-bar');
    if (!bar || document.getElementById('si-theme-toggle')) return;
    var btn = document.createElement('button');
    btn.id = 'si-theme-toggle';
    btn.type = 'button';
    btn.className = 'si-theme-btn';
    btn.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
      applyTheme(next, true);
    });
    bar.appendChild(btn);
    applyTheme(root.getAttribute('data-theme') || initial, false);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountButton);
  } else {
    mountButton();
  }
})();
