/*
 * 과목 스위처 바 렌더러
 * - 마크업: <nav id="subj-bar" data-current="<과목 id | overview>" data-root="./|../">
 * - 동기 실행(파싱 중 즉시 렌더) → 첫 화면에서 깜빡임 없이 표시
 * - 좌측 로고 → overview/ (3과목 학습 현황), 과목 탭 → 각 과목 경로 (준비 중 과목은 안내 페이지)
 * - 학습 앱 본체 스크립트와 전역 이름이 겹치지 않도록 IIFE 로 격리
 */
(function () {
  'use strict';
  var bar = document.getElementById('subj-bar');
  if (!bar) return;

  var subjects = Array.isArray(window.STUDY_SUBJECTS) ? window.STUDY_SUBJECTS : [];
  var overview = typeof window.STUDY_OVERVIEW_PATH === 'string' ? window.STUDY_OVERVIEW_PATH : 'overview/';
  var current = bar.getAttribute('data-current') || '';
  var root = bar.getAttribute('data-root') || './';

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var items = subjects.map(function (s) {
    var cls = 'sb-item' + (s.id === current ? ' on' : '') + (s.ready ? '' : ' off');
    var cur = s.id === current ? ' aria-current="page"' : '';
    var tip = s.ready ? '' : ' title="' + esc(s.name) + ' — 준비 중 안내"';
    return '<a class="' + cls + '" role="listitem" href="' + esc(root + s.path) + '"' + cur + tip + '>' +
      '<span class="sb-full">' + esc(s.name) + '</span><span class="sb-short">' + esc(s.short || s.name) + '</span>' +
      (s.ready ? '' : '<span class="sb-soon">준비중</span>') + '</a>';
  }).join('');

  bar.innerHTML =
    '<a class="sb-brand" href="' + esc(root + overview) + '" title="3과목 학습 현황"' +
      (current === 'overview' ? ' aria-current="page"' : '') + '>' +
      '<img src="' + esc(root) + 'assets/icons/icon.svg" width="18" height="18" alt="">' +
      '<span class="sb-brand-t">study-island</span></a>' +
    '<div class="sb-list" role="list">' + items + '</div>';
})();
