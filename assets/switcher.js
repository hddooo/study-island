/*
 * 과목 스위처 바 렌더러
 * - 마크업: <nav id="subj-bar" data-current="<과목 id>" data-root="./|../">
 * - 동기 실행(파싱 중 즉시 렌더) → 첫 화면에서 깜빡임 없이 표시
 * - 학습 앱 본체 스크립트와 전역 이름이 겹치지 않도록 IIFE 로 격리
 */
(function () {
  'use strict';
  var bar = document.getElementById('subj-bar');
  if (!bar) return;

  var subjects = Array.isArray(window.STUDY_SUBJECTS) ? window.STUDY_SUBJECTS : [];
  var current = bar.getAttribute('data-current') || '';
  var root = bar.getAttribute('data-root') || './';

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var items = subjects.map(function (s) {
    var label = '<span class="sb-full">' + esc(s.name) + '</span><span class="sb-short">' + esc(s.short || s.name) + '</span>';
    if (s.id === current) {
      return '<a class="sb-item on" href="' + esc(root + s.path) + '" aria-current="page">' + label + '</a>';
    }
    if (!s.ready) {
      return '<span class="sb-item off" aria-disabled="true" title="준비 중">' + label + '<span class="sb-soon">준비중</span></span>';
    }
    return '<a class="sb-item" href="' + esc(root + s.path) + '">' + label + '</a>';
  }).join('');

  bar.innerHTML =
    '<a class="sb-brand" href="' + esc(root) + '" title="study-island 홈">' +
      '<img src="' + esc(root) + 'assets/icons/icon.svg" width="18" height="18" alt="">' +
      '<span class="sb-brand-t">study-island</span></a>' +
    '<div class="sb-list" role="list">' + items + '</div>';

  // 각 항목에 listitem 역할 부여 (접근성)
  var nodes = bar.querySelectorAll('.sb-item');
  for (var i = 0; i < nodes.length; i++) nodes[i].setAttribute('role', 'listitem');
})();
