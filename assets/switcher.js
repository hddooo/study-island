/*
 * Research — 상단 스위처 바 렌더러
 * - 마크업: <nav id="subj-bar" data-current="<트랙 id | overview>" data-root="./|../">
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
    var tip = s.ready ? '' : ' title="' + esc(s.name) + ' — Coming soon"';
    return '<a class="' + cls + '" role="listitem" href="' + esc(root + s.path) + '"' + cur + tip + '>' +
      '<span class="sb-full">' + esc(s.name) + '</span><span class="sb-short">' + esc(s.short || s.name) + '</span>' +
      (s.ready ? '' : '<span class="sb-soon">Soon</span>') + '</a>';
  }).join('');

  bar.innerHTML =
    '<a class="sb-brand" href="' + esc(root + overview) + '" title="Research Overview"' +
      (current === 'overview' ? ' aria-current="page"' : '') + '>' +
      '<img src="' + esc(root) + 'assets/icons/icon.svg" width="20" height="20" alt="">' +
      '<span class="sb-brand-t">Research</span></a>' +
    '<div class="sb-list" role="list">' + items + '</div>';
})();
