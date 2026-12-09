/*
 * 인라인 풀이(.ex) → 클릭 툴팁
 * - 본문 옆에 붙어 있던 `.fused .ex` 보충 설명은 숨기고(switcher.css), 바로 앞 낱말/구절을 '앵커'로 만든다.
 *     앞이 요소(<mark>, <b>, .dt 등)면 그 요소, 앞이 글자면 마지막 구절(, : — / → 뒤)만 <span class="ex-a">로 감싼다.
 * - 앵커를 클릭(탭)하면 커서 옆에 툴팁으로 설명 표시, 같은 앵커를 다시 누르면 닫힘.
 *   다른 곳 클릭 · Esc · 화면 전환 시 닫힘. 키보드: Tab 으로 이동 후 Enter.
 * - '풀이:표시/숨김'(#ezb → body.hide-ez) 이 '숨김'이면 앵커 표시·툴팁 모두 끔.
 * - 암기모드에서 아직 가려진 빈칸(<mark>)은 기존 동작(빈칸 공개)을 우선한다.
 */
(function () {
  'use strict';
  var BOUNDARY = /[,:—\/→]|\s-\s/g;
  var tip = null, current = null;

  // 글자 노드 끝의 마지막 구절 [start, end) — 경계( , : — / → ) 뒤, 앞뒤 공백·짝 없는 괄호·마침표 제외
  function lastPhrase(text) {
    var t = text.replace(/\s+$/, ''), cut = 0, m;
    BOUNDARY.lastIndex = 0;
    while ((m = BOUNDARY.exec(t))) cut = m.index + m[0].length;
    var start = cut, end = t.length;
    while (start < end && /\s/.test(t[start])) start++;
    var seg = function () { return t.slice(start, end); };
    if (/^[(\[]/.test(seg()) && !/[)\]]/.test(seg())) start++;          // 짝 없는 여는 괄호
    while (start < end && /\s/.test(t[start])) start++;
    if (/[)\]]$/.test(seg()) && !/[(\[]/.test(seg())) end--;            // 짝 없는 닫는 괄호
    while (end > start && /[\s.]/.test(t[end - 1])) end--;
    if (end - start < 1) { start = t.length - t.replace(/^\s+/, '').length; end = t.length; }
    return [start, end, cut];
  }

  function anchorFor(ex) {
    var n = ex.previousSibling;
    while (n && n.nodeType === 3 && !n.textContent.trim()) n = n.previousSibling;
    if (!n) return ex.parentElement;
    if (n.nodeType === 1) return n.classList.contains('sep') ? null : n;
    if (n.nodeType !== 3) return null;
    var orig = n.textContent, prevEl = n.previousSibling;
    var r = lastPhrase(orig);
    var after = n.splitText(r[0]);
    after.splitText(r[1] - r[0]);
    var span = document.createElement('span');
    span.className = 'ex-a-txt';
    after.parentNode.insertBefore(span, after);
    span.appendChild(after);
    // '<mark>참조 모니터</mark>를 …' 처럼 앞 용어에 공백 없이 이어진 구절이면 그 용어까지 앵커에 포함
    if (r[0] === 0 && r[2] === 0 && prevEl && prevEl.nodeType === 1 && !prevEl.classList.contains('sep') && !/^\s/.test(orig)) {
      span.insertBefore(prevEl, span.firstChild);
      if (!n.textContent) n.remove();
    }
    return span;
  }

  function setup() {
    var list = document.querySelectorAll('.fused .ex');
    for (var i = 0; i < list.length; i++) {
      var ex = list[i], a = anchorFor(ex);
      if (!a) continue;
      a.classList.add('ex-a');
      a.setAttribute('tabindex', '0');
      a.setAttribute('aria-expanded', 'false');
      a.setAttribute('aria-describedby', 'ex-tip');
      a.__ex = ex.textContent.trim();
    }
    tip = document.createElement('div');
    tip.id = 'ex-tip';
    tip.setAttribute('role', 'tooltip');
    tip.hidden = true;
    document.body.appendChild(tip);
  }

  function hide() {
    if (!tip || tip.hidden) return;
    tip.hidden = true;
    if (current) current.setAttribute('aria-expanded', 'false');
    current = null;
  }

  function show(a, x, y) {
    tip.textContent = a.__ex;
    if (a.__srcSec && a.__srcPath) {
      var curSec = a.closest && a.closest('section.sec[id]');
      if (!curSec || curSec.id !== a.__srcSec) {
        var foot = document.createElement('div');
        foot.className = 'gl-src-foot';
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'gl-src-link';
        btn.setAttribute('data-gl-src-sec', a.__srcSec);
        btn.textContent = '📍 출처: ' + a.__srcPath + ' →';
        btn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          var targetSec = a.__srcSec;
          hide();
          window.location.hash = '#' + targetSec;
        });
        foot.appendChild(btn);
        tip.appendChild(foot);
      }
    }
    tip.hidden = false;
    var vw = document.documentElement.clientWidth, sx = window.scrollX, sy = window.scrollY;
    var w = tip.offsetWidth, h = tip.offsetHeight, gap = 14;
    var left = Math.min(Math.max(8, x + gap), vw - w - 8);
    var top = y + gap;
    if (top + h > window.innerHeight - 8 && y - gap - h > 8) top = y - gap - h; // 아래 공간 부족 → 위로
    tip.style.left = (left + sx) + 'px';
    tip.style.top = (top + sy) + 'px';
    if (current) current.setAttribute('aria-expanded', 'false');
    current = a;
    a.setAttribute('aria-expanded', 'true');
  }

  function toggle(a, x, y) {
    if (current === a && !tip.hidden) hide();
    else show(a, x, y);
  }

  function usable(a, target) {
    var b = document.body;
    if (b.classList.contains('hide-ez')) return false;
    // 암기모드에서 빈칸(<mark>)을 누른 경우엔 빈칸 공개/가림(기존 동작)만 하고 툴팁은 띄우지 않음
    if (b.classList.contains('quiz') && target && target.closest && target.closest('mark')) return false;
    return true;
  }

  function init() {
    setup();
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('.ex-a');
      if (a && usable(a, e.target)) {
        var x = e.clientX, y = e.clientY;
        if (!x && !y) { var r = a.getBoundingClientRect(); x = r.left; y = r.bottom; }
        toggle(a, x, y);
        return;
      }
      if (!tip.contains(e.target)) hide();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { if (!tip.hidden) { hide(); e.stopPropagation(); } return; }
      var a = e.target.closest && e.target.closest('.ex-a');
      if (a && (e.key === 'Enter' || e.key === ' ') && usable(a, null)) {
        e.preventDefault(); e.stopPropagation(); // 앱의 Space(암기모드) 단축키와 충돌 방지
        var r = a.getBoundingClientRect();
        toggle(a, r.left, r.bottom);
      }
    }, true);
    window.addEventListener('hashchange', hide);
    window.addEventListener('resize', hide);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
