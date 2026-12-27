/* ==========================================================================
 * Study Island v4.1.1 — Clean Stateless Textbook & Mock Exam Engine
 * - Top Nav: 이론 학습 | 모의고사 (Zero DB / Progress / Wrong-note Bloat)
 * - Hierarchy: 전체(7 PART 긴 카드 + 직행 목록) → 단원(개념 학습 · 연습 문제)
 * - Mock Exam: Unified 모의고사 1회 ~ 5회 (Zero artificial splits)
 * ========================================================================== */
(() => {
  'use strict';

  const THEME_KEY = 'si_theme';
  const FS_KEY = 'si_fs';
  const CIRC = ['①', '②', '③', '④'];
  const SUBJECT_NAMES = {
    1: '시스템 보안',
    2: '네트워크 보안',
    3: '애플리케이션 보안',
    4: '정보보안 일반',
    5: '정보보안 관리 및 법규',
  };

  let DB = { curriculum: null, glossary: [], quizzes: {}, cbtSets: [] };
  let GLOSSARY_MAP = new Map();
  let GLOSSARY_REGEX = null;
  let GLOSSARY_STRICT = new Map(); // 짧은 대문자 약어(SET·ST·CA …)는 대소문자까지 일치할 때만 연결
  let ACTIVE_CBT = null;
  let resultSequence = 0;
  let CBT_TIMER = null;
  let homeQuery = '';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Split prose only at sentence ends. Keep step numbers, operators and code intact.
  const sentenceBreak = /(?<=[다요함됨임][.!?])\s+(?=\S)|(?<=\S)\s+(?=[①-⑳]\s*\S)/u;
  function fmtLines(s) {
    return String(s ?? '').trim().split(/\n+/).flatMap(line => line.split(sentenceBreak))
      .map(line => `<span class="ln-p">${esc(line)}</span>`).join('');
  }

  function separateProse(root) {
    for (const p of $$('.sub-txt, .li-body, .tb-ch-body p', root)) {
      if (p.querySelector('.sub-steps') || p.textContent.length < 48 || p.closest('pre, table, svg')) continue;
      const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
      const nodes = [];
      while (walker.nextNode()) {
        if (!walker.currentNode.parentElement.closest('code, pre, svg, table')) nodes.push(walker.currentNode);
      }
      for (const node of nodes) {
        const lines = node.data.split(sentenceBreak);
        if (lines.length < 2) continue;
        const fragment = document.createDocumentFragment();
        lines.forEach((line, i) => {
          if (i) fragment.append(document.createElement('br'));
          fragment.append(line);
        });
        node.replaceWith(fragment);
      }
    }
  }

  // Tooltip (530+ Glossary Terms — Click/Tap + Desktop Hover)
  const tipEl = $('#si-tooltip');
  let tipPinned = false;
  let tipHoverTimer = null;
  let tipScrollY = 0;
  let tipCloseTimer;

  function cancelTipClose() {
    clearTimeout(tipCloseTimer);
  }

  function hideTooltip(force = true) {
    cancelTipClose();
    if (tipHoverTimer) { clearTimeout(tipHoverTimer); tipHoverTimer = null; }
    if (!force && tipPinned) return;
    tipPinned = false;
    if (tipEl) tipEl.hidden = true;
  }

  function showTooltip(anchor, title, body, pinned = false) {
    if (!tipEl) return;
    cancelTipClose();
    tipPinned = pinned;
    tipScrollY = window.scrollY;
    tipEl.innerHTML = (title ? `<div class="tt-title">${esc(title)}</div>` : '') + `<div>${fmtLines(body)}</div>`;
    tipEl.hidden = false;
    tipEl.scrollTop = 0;
    const rect = anchor.getBoundingClientRect();
    const tw = tipEl.offsetWidth || 300;
    const th = tipEl.offsetHeight || 90;
    let left = rect.left;
    if (left + tw > window.innerWidth - 12) left = window.innerWidth - tw - 12;
    if (left < 12) left = 12;
    let top = rect.bottom;
    if (top + th > window.innerHeight - 12) top = rect.top - th;
    top = Math.max(8, Math.min(top, window.innerHeight - th - 12));
    tipEl.style.left = `${left}px`;
    tipEl.style.top = `${top}px`;
  }

  document.addEventListener('click', (e) => {
    const a = e.target.closest('.tip-anchor');
    if (a) {
      e.preventDefault();
      e.stopPropagation();
      showTooltip(a, a.dataset.ttTitle || '', a.dataset.ttBody || '', true);
      return;
    }
    if (!e.target.closest('#si-tooltip')) hideTooltip(true);
  });

  // Moving from a term to its definition must not dismiss the definition.
  document.addEventListener('pointerenter', (e) => {
    if (e.pointerType !== 'mouse' || tipPinned) return;
    if (e.target === tipEl) { cancelTipClose(); return; }
    const a = e.target;
    if (!a.matches?.('.tip-anchor')) return;
    cancelTipClose();
    clearTimeout(tipHoverTimer);
    tipHoverTimer = setTimeout(() => {
      if (a.isConnected && !tipPinned) showTooltip(a, a.dataset.ttTitle, a.dataset.ttBody);
    }, 110);
  }, true);

  document.addEventListener('pointerleave', (e) => {
    if (e.pointerType !== 'mouse' || tipPinned) return;
    if (e.target !== tipEl && !e.target.matches?.('.tip-anchor')) return;
    clearTimeout(tipHoverTimer);
    cancelTipClose();
    tipCloseTimer = setTimeout(() => hideTooltip(false), 200);
  }, true);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') hideTooltip();
    if (e.target.matches('.tip-anchor') && ['Enter', ' '].includes(e.key)) {
      e.preventDefault();
      e.target.click();
    }
  });
  document.addEventListener('focusout', e => {
    if (!e.target.matches('.tip-anchor') || tipEl.contains(e.relatedTarget)) return;
    if (e.relatedTarget || !tipEl.matches(':hover')) hideTooltip();
  });
  window.addEventListener('scroll', () => {
    if (Math.abs(window.scrollY - tipScrollY) > 24) hideTooltip(true);
  }, { passive: true });

  $('.skip').addEventListener('click', e => {
    e.preventDefault();
    $('#app').focus({ preventScroll: true });
    window.scrollTo(0, 0);
  });

  // Theme & Font Size (UI preference only)
  let fontSize = Number(localStorage.getItem(FS_KEY)) || 17;
  function applyPrefs() {
    const savedTheme = localStorage.getItem(THEME_KEY) || 'dark';
    const light = savedTheme === 'light';
    if (light) document.documentElement.setAttribute('data-theme', 'light');
    else document.documentElement.removeAttribute('data-theme');
    const label = light ? '다크 테마로 전환' : '라이트 테마로 전환';
    $('#btn-theme').title = label;
    $('#btn-theme').setAttribute('aria-label', label);
    document.documentElement.style.setProperty('--fs', `${fontSize}px`);
  }

  $('#btn-theme').addEventListener('click', () => {
    const isLight = document.documentElement.getAttribute('data-theme') === 'light';
    localStorage.setItem(THEME_KEY, isLight ? 'dark' : 'light');
    applyPrefs();
  });
  $('#btn-font-m').addEventListener('click', () => {
    fontSize = Math.max(13, +(fontSize - 0.8).toFixed(1));
    localStorage.setItem(FS_KEY, String(fontSize));
    applyPrefs();
  });
  $('#btn-font-p').addEventListener('click', () => {
    fontSize = Math.min(20, +(fontSize + 0.8).toFixed(1));
    localStorage.setItem(FS_KEY, String(fontSize));
    applyPrefs();
  });

  $$('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.route === 'home') {
        homeQuery = '';
        if (DB.curriculum && (location.hash === '#/' || !location.hash)) {
          renderHome();
          window.scrollTo(0, 0);
          return;
        }
      }
      location.hash = btn.dataset.route === 'home' ? '#/' : `#/${btn.dataset.route}`;
    });
  });

  function setActiveNav(routeKey) {
    $$('.nav-btn').forEach((b) => {
      const selected = b.dataset.route === routeKey;
      b.classList.toggle('on', selected);
      b.setAttribute('aria-pressed', String(selected));
    });
  }

  function getPart(partId) {
    return DB.curriculum.parts.find((p) => p.id === Number(partId)) || DB.curriculum.parts[0];
  }
  function getSection(secId) {
    return DB.curriculum.sections.find((s) => s.id === secId) || DB.curriculum.sections[0];
  }

  // 앞글자는 맞지만 뜻이 다른 단어 ('로그'인, '비트'코인)
  const TIP_NOT_BEFORE = { '로그': '인|온|아웃', '비트': '코인' };

  function lookupTerm(text) {
    const low = text.trim().toLowerCase();
    const strict = GLOSSARY_STRICT.get(low);
    if (strict && strict !== text.trim()) return undefined;
    return GLOSSARY_MAP.get(low);
  }

  function buildGlossaryMatcher(glossary) {
    GLOSSARY_MAP = new Map();
    GLOSSARY_STRICT = new Map();
    const patterns = [];
    const seenPat = new Set();
    const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    const rawTerms = [];
    for (const t of glossary) {
      rawTerms.push([t.key, t]);
      for (const al of t.aliases || []) rawTerms.push([al, t]);
    }
    // Longest-first so "확장 유클리드 호제법" matches before "유클리드 호제법", "소인수분해 난제" before "소인수분해"
    rawTerms.sort((a, b) => b[0].length - a[0].length);

    for (const [term, obj] of rawTerms) {
      const clean = String(term || '').trim();
      if (clean.length < 2) continue;
      const low = clean.toLowerCase();
      if (!GLOSSARY_MAP.has(low)) GLOSSARY_MAP.set(low, obj);
      if (seenPat.has(low)) continue;
      seenPat.add(low);
      if (/^[A-Z]{2,4}$/.test(clean)) GLOSSARY_STRICT.set(low, clean);

      const escaped = escRe(clean);
      // ASCII-only terms need strict alphanumeric boundary so "CA" doesn't match inside "SCADA" or "IP" inside "RIP"
      if (/^[A-Za-z0-9_./\-+ ]+$/.test(clean)) {
        patterns.push(`(?<![A-Za-z0-9_])${escaped}(?![A-Za-z0-9_])`);
      } else {
        // 한글 용어는 단어 중간에서 시작하지 않게 한다 ('프로그램' 속 '로그', '패스워드' 속 '워드' 방지)
        const head = /^[가-힣]/.test(clean) ? '(?<![가-힣])' : '';
        const tail = TIP_NOT_BEFORE[clean] ? `(?!${TIP_NOT_BEFORE[clean]})` : '';
        patterns.push(`${head}${escaped}${tail}`);
      }
    }
    GLOSSARY_REGEX = patterns.length ? new RegExp(patterns.join('|'), 'gi') : null;
  }

  const TIP_SKIP_TAGS = new Set(['PRE', 'CODE', 'SVG', 'A', 'BUTTON', 'H1', 'H2', 'H3', 'H4', 'H5', 'SCRIPT', 'STYLE']);

  function linkTextNodesInScope(scopeEl, seenKeys) {
    if (!GLOSSARY_REGEX) return;
    const walker = document.createTreeWalker(scopeEl, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        let p = node.parentElement;
        while (p && p !== scopeEl) {
          // SVG 요소의 tagName은 소문자이므로 대문자로 맞춰 비교 (SVG 안에 span을 넣으면 글자가 사라짐)
          if (TIP_SKIP_TAGS.has(p.tagName.toUpperCase())) return NodeFilter.FILTER_REJECT;
          if (p !== scopeEl && p.classList.contains('tb-story')) return NodeFilter.FILTER_REJECT;
          if (p.classList.contains('tip-anchor') || p.classList.contains('box-hd') || p.classList.contains('aside-hd') || p.classList.contains('tb-story-hd') || p.classList.contains('tb-ex-hd') || p.classList.contains('memo-tbl-cap')) {
            return NodeFilter.FILTER_REJECT;
          }
          p = p.parentElement;
        }
        return NodeFilter.FILTER_ACCEPT;
      },
    });

    const nodes = [];
    let cur;
    while ((cur = walker.nextNode())) nodes.push(cur);

    for (const node of nodes) {
      const text = node.nodeValue;
      GLOSSARY_REGEX.lastIndex = 0;
      let match;
      let lastIdx = 0;
      let frag = null;

      while ((match = GLOSSARY_REGEX.exec(text)) !== null) {
        const hit = lookupTerm(match[0]);
        if (!hit || seenKeys.has(hit.key)) continue;
        seenKeys.add(hit.key);

        if (!frag) frag = document.createDocumentFragment();
        if (match.index > lastIdx) {
          frag.appendChild(document.createTextNode(text.slice(lastIdx, match.index)));
        }
        const span = document.createElement('span');
        span.className = 'tip-anchor';
        span.setAttribute('tabindex', '0');
        span.dataset.ttTitle = hit.key;
        span.dataset.ttBody = hit.short;
        span.textContent = match[0];
        frag.appendChild(span);
        lastIdx = match.index + match[0].length;
      }

      if (frag) {
        if (lastIdx < text.length) frag.appendChild(document.createTextNode(text.slice(lastIdx)));
        node.parentNode.replaceChild(frag, node);
      }
    }
  }

  function wireContent(container) {
    separateProse(container);
    // 1. Exact <mark>/<strong> matches first, tracking per-scope seen keys
    const scopes = $$('.tb-chapter, .card-box, .aside-card, .tb-story', container);
    const targets = scopes.length ? scopes : [container];

    for (const scope of targets) {
      const seenKeys = new Set();
      $$('mark, strong', scope).forEach((el) => {
        if (el.closest('.tip-anchor, pre, code, h1, h2, h3, h4, h5')) return;
        const hit = lookupTerm(el.textContent);
        if (hit && (!seenKeys.has(hit.key) || el.closest('table'))) {
          seenKeys.add(hit.key);
          el.classList.add('tip-anchor');
          el.setAttribute('tabindex', '0');
          el.dataset.ttTitle = hit.key;
          el.dataset.ttBody = hit.short;
        }
      });
      // 2. Auto-link first occurrence of every remaining glossary term in plain text inside this chapter/box
      linkTextNodesInScope(scope, seenKeys);
    }

    $$('.tip-anchor', container).forEach(a => {
      a.setAttribute('role', 'button');
      a.setAttribute('aria-label', `${a.textContent} 뜻 보기`);
      a.setAttribute('aria-description', a.dataset.ttBody);
    });

    $$('table', container).forEach((tbl) => {
      if (tbl.parentElement?.classList.contains('table-wrap')) return;
      const w = document.createElement('div');
      w.className = 'table-wrap';
      tbl.parentNode.insertBefore(w, tbl);
      w.appendChild(tbl);
      if (tbl.rows[0]?.cells.length === 2) tbl.classList.add('two-columns');
      // 긴 글이 든 칸은 좁은 화면에서도 읽을 수 있는 최소 폭을 준다 (CSS .td-long)
      $$('td', tbl).forEach((td) => {
        if (td.textContent.trim().length > 14) td.classList.add('td-long');
      });
      $$('thead th', tbl).forEach(cell => cell.scope = 'col');
    });
    $$('svg.si-svg', container).forEach((svg) => {
      if (svg.parentElement?.classList.contains('tb-diagram')) return;
      const w = document.createElement('div');
      w.className = 'tb-diagram';
      svg.parentNode.insertBefore(w, svg);
      w.appendChild(svg);
    });
  }

  // Search what the reader sees, without matching HTML tags or SVG attributes.
  const normalize = value => value.toLowerCase().replace(/\s+/g, '');
  function searchField(text) {
    return { compact: normalize(text), words: new Set(text.toLowerCase().match(/[a-z0-9]+/g)) };
  }

  function matchesField(field, key) {
    // CIA must not match "social". Keep the original word breaks in "as a Service".
    return /^[a-z]{2,5}$/.test(key) ? field.words.has(key) : field.compact.includes(key);
  }

  let index;
  function searchIndex() {
    if (index) return index;
    const fragment = document.createElement('template');
    index = DB.curriculum.sections.map(sec => {
      const rows = sec.chapters.map((ch, i) => {
        fragment.innerHTML = [ch.bodyHtml, ch.diagramSvg].join(' ')
          .replace(/<\/(?:td|th|li|div|p|h[1-6]|text)>/gi, '$& ');
        return {
          id: i + 1, label: ch.label, intro: ch.intro,
          title: searchField([ch.label, ch.heading].join(' ')),
          text: searchField([ch.intro, ch.distinction, ch.story?.title,
            ch.story?.body, fragment.content.textContent].join(' ')),
        };
      });
      const tables = sec.memoTables.map(t => [t.caption, ...t.headers, ...t.rows.flat()].join(' '));
      rows.push({ id: 'memo', label: '핵심 정리표', title: searchField(''), text: searchField(tables.join(' ')) });
      rows.push({ id: 'notes', label: '시험 포인트와 용어 비교', title: searchField(''),
        text: searchField([sec.mentor, ...sec.checks, ...sec.similarTerms.flat()].join(' ')) });
      return { sec, rows, text: searchField([sec.title, ...sec.subtopics, sec.scope, sec.definition, ...sec.cautions].join(' ')) };
    });
    return index;
  }

  function searchResults(q) {
    const terms = DB.glossary.filter(t => [t.key, ...t.aliases].some(a => normalize(a) === q));
    const keys = [...new Set([q, ...terms.map(t => normalize(t.key))])];
    const hits = [];
    for (const {sec, rows, text} of searchIndex()) {
      const matches = rows.filter(row => keys.some(k => matchesField(row.title, k) || matchesField(row.text, k)));
      if (!matches.length && !keys.some(k => matchesField(text, k))) continue;
      const titleMatch = matchesField(searchField(sec.title), q);
      const best = matches.find(row => matchesField(row.title, q)) || (titleMatch ? null : matches[0]);
      const score = titleMatch ? 2 : best && matchesField(best.title, q) ? 1 : 0;
      hits.push({ sec, best, score });
    }
    hits.sort((a, b) => b.score - a.score);
    return `
      ${terms.map(t => `<div class="card-box def-box"><strong>${esc(t.key)}</strong>${fmtLines(t.short)}</div>`).join('')}
      <div class="search-summary" role="status">${hits.length ? `관련 단원 ${hits.length}개` : '일치하는 단원이 없습니다. 다른 용어나 약어를 입력해 보세요.'}</div>
      <div class="sec-grid">
        ${hits.map(({sec, best}) => `
          <a class="sec-card" href="#/sec/${sec.id}${best ? `?ch=${best.id}` : ''}">
            <div class="sec-card-num">${esc(getPart(sec.part).code)} · ${esc(sec.title)}</div>
            <h2 class="sec-card-title">${esc(best?.label || sec.title)} →</h2>
            <p class="sec-card-def">${esc(best?.intro || sec.definition)}</p>
          </a>`).join('')}
      </div>`;
  }

  // =========================================================================
  // Keep the part and chapter navigation in sync with the visible heading.
  // Cache positions until the reading area resizes (font, viewport, details).
  let stopTracking;
  function trackHeadings(nav, article, targets) {
    const links = $$('a', nav);
    let positions = [];
    let active = -1;
    function update() {
      const cursor = window.scrollY + Math.min(210, window.innerHeight * .35);
      let next = 0;
      positions.forEach((top, i) => { if (top <= cursor) next = i; });
      if (window.scrollY + innerHeight >= document.documentElement.scrollHeight - 2) next = links.length - 1;
      if (next === active) return;
      links[active]?.removeAttribute('aria-current');
      links[next]?.setAttribute('aria-current', 'location');
      active = next;
    }
    function measure() {
      positions = targets.map(el => el.getBoundingClientRect().top + window.scrollY);
      update();
    }
    const observer = new ResizeObserver(measure);
    observer.observe(article);
    window.addEventListener('scroll', update, { passive: true });
    measure();
    stopTracking = () => {
      observer.disconnect();
      window.removeEventListener('scroll', update);
      stopTracking = null;
    };
  }

  // VIEW 1: HOME — 7 PART 긴 카드 + 직행 항목 리스트 (하위 세부목차 제거)
  // =========================================================================
  function renderHome(scrollToPartId = null) {
    stopCbtTimer();
    setActiveNav('home');
    const app = $('#app');
    app.className = 'app-main';

    app.innerHTML = `
      <section class="hero-strip library-head">
        <div>
          <h1 class="hero-title">정보보안 통합 학습</h1>
          <p class="hero-sub">${DB.curriculum.parts.length}개 파트 · ${DB.curriculum.sections.length}개 단원 · ${DB.curriculum.sections.reduce((n, sec) => n + sec.chapters.length, 0)}개 소주제</p>
        </div>
        <div class="library-search">
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/>
          </svg>
          <input type="search" class="search-input" id="toc-search" aria-label="단원, 용어, 본문 검색" placeholder="단원·용어 검색 (CIA, AES)" value="${esc(homeQuery)}">
        </div>
      </section>
      <div id="home-body"></div>
    `;

    const searchEl = $('#toc-search');
    searchEl.addEventListener('input', () => {
      homeQuery = searchEl.value.trim();
      renderHomeBody();
    });
    if (scrollToPartId) homeQuery = searchEl.value = '';
    renderHomeBody();

    if (scrollToPartId) {
      const target = document.getElementById(`part-${scrollToPartId}`);
      if (target) {
        target.querySelector('a').focus({ preventScroll: true });
        target.scrollIntoView({ block: 'start' });
      }
    }
  }

  function getPartBullets(part, secs) {
    // 단일 섹션 PART(PART 1 정보보호 개요)는 핵심 장(CIA 등)을 직접 직행 목록으로 표시
    if (secs.length === 1) {
      const sec = secs[0];
      const chs = sec.chapters || [];
      if (chs.length > 1) {
        return chs.map((ch, idx) => ({
          number: idx + 1,
          label: idx === 0 && sec.id === 's01' ? 'CIA · 정보보호 3대 목표' : ch.label,
          href: `#/sec/${sec.id}?ch=${idx + 1}`,
        }));
      }
    }
    return secs.map((s) => ({
      number: s.secNum,
      label: s.title,
      href: `#/sec/${s.id}`,
    }));
  }

  function renderPartCardHtml(part) {
    const secs = DB.curriculum.sections.filter((s) => s.part === part.id);
    const firstSec = secs[0];
    const items = getPartBullets(part, secs);
    return `
      <article class="part-card" id="part-${part.id}">
        <a class="part-card-head" href="#/sec/${firstSec ? firstSec.id : 's01'}">
          <div class="part-card-top">
            <span class="part-code">${esc(part.code)}</span>
            <span class="part-cnt">${items.length}개 ${secs.length === 1 ? '소주제' : '단원'}</span>
          </div>
          <h2 class="part-name">${esc(part.title)}</h2>
        </a>
        <ul class="part-bullet-list">
          ${items.map((it) => `
            <li>
              <a class="part-bullet-link" href="${it.href}">
                <span class="part-dash" aria-hidden="true">${secs.length === 1 ? '1.' : ''}${String(it.number).padStart(secs.length === 1 ? 1 : 2, '0')}</span>
                <span class="part-bullet-text">${esc(it.label)}</span>
                <span class="part-bullet-arrow" aria-hidden="true">›</span>
              </a>
            </li>
          `).join('')}
        </ul>
      </article>
    `;
  }

  function renderHomeBody() {
    stopTracking?.();
    const body = $('#home-body');
    if (!body) return;
    if (homeQuery) {
      body.innerHTML = searchResults(normalize(homeQuery));
      return;
    }

    const parts = DB.curriculum.parts;
    body.innerHTML = `
      <div class="catalog">
        <nav class="part-index" aria-label="파트 바로 가기">
          <h2>전체 목차</h2>
          ${parts.map(p => `<a href="#/part/${p.id}"><span>${String(p.id).padStart(2, '0')}</span>${esc(p.title)}</a>`).join('')}
        </nav>
        <div class="part-columns">${parts.map(renderPartCardHtml).join('')}</div>
      </div>
    `;
    trackHeadings($('.part-index'), $('.part-columns'), $$('.part-card'));
  }

  // =========================================================================
  // VIEW 2: SECTION — 영상 학습 | 개념 학습 | 연습 문제 (1화면 1목적)
  // =========================================================================
  function renderSection(secId, activeTab = 'concept', jumpCh = null) {
    stopCbtTimer();
    setActiveNav('home');
    const sec = getSection(secId);
    const part = getPart(sec.part);
    const videos = sec.videos || [];
    const tab = activeTab === 'quiz'
      ? 'quiz'
      : (activeTab === 'video' && videos.length ? 'video' : 'concept');

    const idx = DB.curriculum.sections.findIndex((s) => s.id === sec.id);
    const prevSec = idx > 0 ? DB.curriculum.sections[idx - 1] : null;
    const nextSec = idx < DB.curriculum.sections.length - 1 ? DB.curriculum.sections[idx + 1] : null;
    const secQuizzes = DB.quizzes[sec.id] || [];

    const app = $('#app');
    app.className = 'app-main';

    app.classList.add('section-view', `view-${tab}`);
    const tabCnt = 2 + (videos.length ? 1 : 0);

    app.innerHTML = `
      <div class="gps-bar">
        <div class="gps-in">
          <button type="button" class="gps-back" id="gps-home">← 전체 단원</button>
          <div class="gps-crumb">

            <a href="#/part/${part.id}">${esc(part.code)} ${esc(part.title)}</a> ›
            <strong>${esc(sec.title)}</strong>
          </div>
          <div class="adjacent">
            ${prevSec ? `<a href="#/sec/${prevSec.id}" title="이전 단원 · ${esc(prevSec.title)}" aria-label="이전 단원 · ${esc(prevSec.title)}">‹</a>` : ''}
            <span>${sec.secNum} / ${DB.curriculum.sections.length}</span>
            ${nextSec ? `<a href="#/sec/${nextSec.id}" title="다음 단원 · ${esc(nextSec.title)}" aria-label="다음 단원 · ${esc(nextSec.title)}">›</a>` : ''}
          </div>
          ${tab === 'concept' ? `
            <select id="chapter-index" aria-label="이 단원의 목차">
              <option value="">목차</option>
              <option value="start">핵심 정의</option>
              ${sec.chapters.map((ch, i) => `<option value="${i + 1}">${i + 1}. ${esc(ch.label)}</option>`).join('')}
              <option value="memo">핵심 정리표</option>
              <option value="notes">시험 포인트와 용어 비교</option>
            </select>` : ''}
        </div>
      </div>

      <div class="sec-hero">
        <div class="sec-eyebrow">${esc(part.code)} · ${esc(part.title)} <span>${sec.secNum}단원</span></div>
        <h1 class="sec-h1">${esc(sec.title)}</h1>
      </div>

      <div class="stage-tabs cols-${tabCnt}" role="group" aria-label="단원 자료">
        ${videos.length ? `<button type="button" class="stage-tab ${tab === 'video' ? 'on' : ''}" data-tab="video">영상 학습 (${videos.length})</button>` : ''}
        <button type="button" class="stage-tab ${tab === 'concept' ? 'on' : ''}" data-tab="concept">개념 학습</button>
        <button type="button" class="stage-tab ${tab === 'quiz' ? 'on' : ''}" data-tab="quiz">연습 문제 (${secQuizzes.length})</button>
      </div>

      <div id="stage-body"></div>

      <div class="sec-footer-nav">
        ${prevSec ? `<a class="btn" href="#/sec/${prevSec.id}"><small>← 이전 단원</small>${esc(prevSec.title)}</a>` : '<span></span>'}
        ${nextSec ? `<a class="btn btn-primary" href="#/sec/${nextSec.id}"><small>다음 단원 →</small>${esc(nextSec.title)}</a>` : '<a class="btn btn-primary" href="#/cbt">모의고사 풀기 →</a>'}
      </div>
    `;

    $('#gps-home').addEventListener('click', () => { homeQuery = ''; location.hash = '#/'; });
    $$('.stage-tab', app).forEach((t) => {
      t.setAttribute('aria-pressed', String(t.dataset.tab === tab));
      t.addEventListener('click', () => {
        location.hash = `#/sec/${sec.id}?tab=${t.dataset.tab}`;
      });
    });

    const body = $('#stage-body');
    if (tab === 'video') {
      renderVideoStage(sec, videos, body);
    } else if (tab === 'concept') {
      renderConceptStage(sec, body);
      trackHeadings($('.side-index'), $('.tb-main'), $$('.tb-chapter, #ch-memo'));
      const jump = id => {
        const target = document.getElementById(`ch-${id}`);
        if (!target) return;
        target.tabIndex = -1;
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: 'start' });
      };
      $('#chapter-index').addEventListener('change', e => {
        const id = e.target.value;
        e.target.value = '';
        if (id) jump(id);
      });
      $$('[data-jump]', body).forEach(a => {
        a.addEventListener('click', e => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          jump(a.dataset.jump);
        });
      });
      if (jumpCh) requestAnimationFrame(() => { if (body.isConnected) jump(jumpCh); });
    } else {
      renderQuizStage(sec, secQuizzes, body);
    }
  }

  function renderVideoStage(sec, videos, body) {
    if (!videos.length) {
      body.innerHTML = `<div class="empty-box">등록된 영상이 없습니다.</div>`;
      return;
    }
    let curIdx = 0;
    let speed = 1;
    const isMobile = window.innerWidth <= 640;

    function draw() {
      const v = videos[curIdx];
      const usePortrait = isMobile && v.hasMobile;
      const srcSlug = usePortrait ? `${v.slug}-m` : v.slug;
      const srcUrl = `./assets/videos/${srcSlug}.mp4`;
      const posterUrl = `./assets/videos/posters/${srcSlug}.jpg`;

      body.innerHTML = `
        <div class="video-layout"><div class="video-card">
          <div class="video-head">
            <div>
              <div class="video-eyebrow">핵심 요약 영상 ${videos.length > 1 ? `${curIdx + 1} / ${videos.length}` : ''}</div>
              <h2 class="video-title">${esc(v.title)}</h2>
            </div>
            <span class="duration">${esc(v.duration)}</span>
          </div>

          <div class="video-frame ${usePortrait ? 'portrait' : ''}">
            <video id="si-video" controls playsinline preload="metadata" poster="${posterUrl}" src="${srcUrl}"></video>
          </div>

          <div class="video-controls">
            <span class="video-speed-label">재생 속도</span>
            ${[1, 1.25, 1.5].map((r) => `
              <button type="button" class="pill-btn ${speed === r ? 'on' : ''}" data-rate="${r}">${r}x</button>
            `).join('')}
          </div>
        </div>

        ${videos.length > 1 ? `
          <div class="video-list-box">
            <div class="aside-hd" style="margin-bottom:10px">이 단원 영상 목록 (${videos.length}편)</div>
            <div class="video-list">
              ${videos.map((item, i) => `
                <button type="button" class="video-item ${i === curIdx ? 'on' : ''}" data-vi="${i}">
                  <img class="video-thumb" src="./assets/videos/posters/${esc(item.slug)}.jpg" alt="${esc(item.title)}" loading="lazy">
                  <div class="video-item-meta">
                    <div class="video-item-title">${esc(item.title)}</div>
                    <div class="video-item-dur">${esc(item.duration)}${i === curIdx ? ' · 선택됨' : ''}</div>
                  </div>
                </button>
              `).join('')}
            </div>
          </div>
        ` : ''}

        </div>
        <div style="display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap;margin-top:18px">
          <a class="btn btn-primary" href="#/sec/${sec.id}?tab=concept">개념 학습 읽기 →</a>
        </div>
      `;

      const vidEl = $('#si-video', body);
      if (vidEl) vidEl.playbackRate = speed;

      $$('[data-rate]', body).forEach((b) => {
        b.addEventListener('click', () => {
          speed = Number(b.dataset.rate);
          if (vidEl) vidEl.playbackRate = speed;
          $$('[data-rate]', body).forEach((x) => x.classList.toggle('on', Number(x.dataset.rate) === speed));
        });
      });

      $$('[data-vi]', body).forEach((b) => {
        b.addEventListener('click', () => {
          curIdx = Number(b.dataset.vi);
          draw();
          const video = $('#si-video');
          video.focus({ preventScroll: true });
          if (video.getBoundingClientRect().top < 0) video.scrollIntoView({ block: 'center' });
        });
      });
    }

    draw();
  }

  // The scroll hint changes the region's height. Apply it after the observer
  // has finished measuring this frame, and skip regions removed by a route.
  const overflowObserver = new ResizeObserver(entries => {
    requestAnimationFrame(() => {
      const regions = entries.filter(({ target }) => target.isConnected).map(({ target }) => {
        const scrolls = target.scrollWidth > target.clientWidth + 3;
        const first = target.querySelector('tbody tr > :first-child');
        const pinned = scrolls && first && first.offsetWidth <= target.clientWidth * .42;
        return { target, scrolls, inset: pinned ? first.offsetWidth : 0 };
      });
      for (const { target, scrolls, inset } of regions) {
        target.classList.toggle('pin-column', inset > 0);
        target.classList.toggle('is-scroll', scrolls);
        target.style.scrollPaddingInlineStart = (inset + 6) + 'px';
        target.tabIndex = scrolls ? 0 : -1;
      }
    });
  });

  // A sticky row header can conceal a focused term after native Tab scrolling.
  function revealTableTerm(term, wrap) {
    if (term !== document.activeElement || !wrap.isConnected) return;
    const cell = term.closest('th,td');
    if (!cell) return;
    const first = cell.parentElement.cells[0];
    const bounds = wrap.getBoundingClientRect();
    const rect = term.getBoundingClientRect();
    const inset = wrap.classList.contains('pin-column') && cell !== first ? first.offsetWidth : 0;
    const unpin = inset > 0 && rect.width + inset + 12 > wrap.clientWidth;
    wrap.classList.toggle('unpin-focus', unpin);
    const left = bounds.left + (unpin ? 0 : inset) + 6;
    const right = bounds.left + wrap.clientWidth - 6;
    if (rect.left < left) wrap.scrollLeft += Math.floor(rect.left - left);
    else if (rect.right > right) wrap.scrollLeft += Math.ceil(rect.right - right);
    const bar = $('.gps-bar');
    if (rect.top < (bar?.getBoundingClientRect().bottom || 0) + 6 || rect.bottom > innerHeight - 56) {
      term.scrollIntoView({ block: 'center', inline: 'nearest' });
    }
  }

  document.addEventListener('focusin', e => {
    const wrap = e.target.closest('.table-wrap');
    if (!wrap || !e.target.matches('.tip-anchor')) return;
    revealTableTerm(e.target, wrap);
    requestAnimationFrame(() => revealTableTerm(e.target, wrap));
  });
  document.addEventListener('focusout', e => {
    e.target.closest('.unpin-focus')?.classList.remove('unpin-focus');
  });

  function renderConceptStage(sec, body) {
    const chapters = sec.chapters || [];
    const checks = sec.checks || [];
    const simTerms = sec.similarTerms || [];

    const chaptersHtml = chapters.map((ch, ci) => `
      <section class="tb-chapter" id="ch-${ci + 1}">
        <div class="tb-ch-hd">
          <span class="tb-ch-num">${esc(ch.num || String(ci + 1))}</span>
          <div>
            <h2 class="tb-ch-title">${esc(ch.label)}</h2>
            <div class="chapter-subject">${ch.heading === ch.label ? '' : esc(ch.heading)}</div>
          </div>
        </div>
        <div class="chapter-intro">${fmtLines(ch.intro)}</div>
        <div class="distinction"><strong>구분 포인트</strong>${fmtLines(ch.distinction)}</div>
        ${ch.story && ch.story.body ? `
          <details class="tb-story">
            <summary class="tb-story-hd">예시로 이해하기 · ${esc(ch.story.title || '쉬운 비유')}</summary>
            <div class="tb-story-body">${fmtLines(ch.story.body)}</div>
          </details>
        ` : ''}
        <div class="tb-ch-body">${(ch.bodyHtml || '').replace(/<(\/?)h4>/g, '<$1h3>')}</div>
        ${ch.diagramSvg ? `<div class="tb-diagram">${ch.diagramSvg}</div>` : ''}
      </section>
    `).join('');

    body.innerHTML = `
      <div class="tb-layout">
        <div class="tb-main">
          <div class="card-box def-box" id="ch-start">
            <h2 class="box-hd">핵심 정의</h2>
            <div style="line-height:1.82">${fmtLines(sec.definition)}</div>
          </div>

          ${chaptersHtml}

          <div class="card-box memo-box" id="ch-memo">
            <h2 class="box-hd">핵심 정리표</h2>
            ${sec.memoTables && sec.memoTables.length ? sec.memoTables.map((t) => `
              <div class="memo-tbl-block">
                <table class="memo-tbl">
                  ${t.caption ? `<caption class="memo-tbl-cap">${esc(t.caption)}</caption>` : ''}
                  <thead>
                    <tr>${(t.headers || []).map((h) => `<th>${esc(h)}</th>`).join('')}</tr>
                  </thead>
                  <tbody>
                    ${(t.rows || []).map((row) => `
                      <tr>${row.map((cell, ci) => ci === 0 ? `<th scope="row">${esc(cell)}</th>` : `<td>${esc(cell)}</td>`).join('')}</tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            `).join('') : `
              <ul class="clean-list">
                ${(sec.memo || []).map((m) => `<li>${esc(m)}</li>`).join('')}
              </ul>
            `}
          </div>

          ${sec.cautions && sec.cautions.length ? `
            <div class="card-box">
              <div class="box-hd" style="color:var(--ink-strong)">주의 포인트</div>
              <ul class="clean-list">
                ${sec.cautions.map((c) => `<li>${fmtLines(c)}</li>`).join('')}
              </ul>
            </div>
          ` : ''}

          <div style="display:flex;justify-content:flex-end;margin-top:16px">
            <a class="btn btn-primary" href="#/sec/${sec.id}?tab=quiz">연습 문제 풀기 →</a>
          </div>
        </div>

        <aside class="tb-aside" aria-label="단원 안내">
          <nav class="aside-card side-index" aria-label="소주제 바로 가기">
            <h2 class="aside-hd">이 단원의 목차</h2>
            <ol class="aside-toc">
              ${chapters.map((ch, i) => `<li><a href="#/sec/${sec.id}?ch=${i+1}" data-jump="${i+1}">${i+1}. ${esc(ch.label)}</a></li>`).join('')}
              <li><a href="#/sec/${sec.id}?ch=memo" data-jump="memo">핵심 정리표 →</a></li>
            </ol>
          </nav>
          <div id="ch-notes">
          <details class="aside-card">
            <summary>단원 범위</summary>
            ${fmtLines(sec.scope)}
          </details>
          ${sec.mentor ? `
            <div class="aside-card mentor">
              <div class="aside-hd">학습 안내</div>
              <div>${fmtLines(sec.mentor)}</div>
            </div>
          ` : ''}
          ${checks.length ? `
            <div class="aside-card checks">
              <div class="aside-hd">시험 포인트</div>
              <ul class="clean-list" style="gap:7px">
                ${checks.map((c) => `<li>${fmtLines(c)}</li>`).join('')}
              </ul>
            </div>
          ` : ''}
          ${simTerms.length ? `
            <div class="aside-card">
              <div class="aside-hd" style="color:var(--def-hd)">헷갈리는 용어 비교</div>
              <div class="aside-terms">
                ${simTerms.map(([k, v]) => `
                  <div>
                    <div class="aside-term-k">${esc(k)}</div>
                    <div class="aside-term-v">${fmtLines(v)}</div>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}
          </div>
        </aside>
      </div>
    `;

    wireContent(body);
    let tableNumber = 0;
    let exampleNumber = 0;
    for (const el of $$('.table-wrap, .tb-diagram, .tb-code', body)) {
      el.tabIndex = 0;
      el.setAttribute('role', 'region');
      const chapter = el.closest('.tb-chapter')?.querySelector('h2')?.textContent || sec.title;
      const table = el.querySelector('table');
      if (table) {
        const label = table.caption?.textContent || chapter + ' 비교표 ' + (++tableNumber);
        if (!table.caption) table.setAttribute('aria-label', label);
        el.setAttribute('aria-label', label);
      } else {
        el.setAttribute('aria-label', el.querySelector('svg')?.getAttribute('aria-label') || chapter + ' 예시 ' + (++exampleNumber));
      }
      overflowObserver.observe(el);
    }
  }

  function questionContext(q) {
    return q.basis ? `<p class="question-basis" id="basis-${q.id}">${esc(q.basis)}</p>` : '';
  }

  function renderQuizStage(sec, quizzes, body) {
    if (!quizzes.length) {
      body.innerHTML = `<div class="empty-box">등록된 연습 문제가 없습니다.</div>`;
      return;
    }
    const answers = {};
    let score = 0;

    body.innerHTML = `
      <div class="q-bar">
        <div id="sq-stat" role="status">총 ${quizzes.length}문제 <span>선택하면 정답과 해설이 열립니다.</span></div>
        <button type="button" class="btn" id="sq-reset">다시 풀기</button>
      </div>
      <div>
        ${quizzes.map((q, qi) => `
          <article class="q-card" data-qi="${qi}">
            <div class="q-meta">
              <span>문제 ${qi + 1} / ${quizzes.length}</span>
              <span id="qs-${qi}"></span>
            </div>
            ${questionContext(q)}
            <p class="q-stem" id="stem-${qi}">${esc(q.stem)}</p>
            <div class="choices" role="group" aria-labelledby="${q.basis ? `basis-${q.id} ` : ''}stem-${qi}">
              ${q.choices.map((c, ci) => `
                <button type="button" class="choice-btn" data-qi="${qi}" data-ci="${ci}">
                  <span class="c-num">${ci + 1}</span>
                  <span>${esc(c)}</span>
                </button>
              `).join('')}
            </div>
            <div class="q-exp" id="qe-${qi}" hidden>
              <strong>정답: ${CIRC[q.answer]}</strong><br>${fmtLines(q.exp || '개념 학습 탭에서 관련 내용을 확인해 보세요.')}
            </div>
          </article>
        `).join('')}
      </div>
    `;

    $$('.choice-btn', body).forEach((btn) => {
      btn.addEventListener('click', () => {
        const qi = Number(btn.dataset.qi);
        const ci = Number(btn.dataset.ci);
        if (answers[qi] !== undefined) return;
        const q = quizzes[qi];
        answers[qi] = ci;
        const isOk = ci === q.answer;
        if (isOk) score += 1;

        const card = $(`[data-qi="${qi}"]`, body);
        $$('.choice-btn', card).forEach((cb) => {
          const idx = Number(cb.dataset.ci);
          cb.setAttribute('aria-disabled', 'true');
          cb.setAttribute('aria-pressed', String(idx === ci));
          if (idx === q.answer) cb.classList.add('ok');
          else if (idx === ci && !isOk) cb.classList.add('ng');
        });
        const st = $(`#qs-${qi}`, body);
        st.textContent = isOk ? '정답 ✓' : '오답';
        st.style.color = isOk ? 'var(--ok-ink)' : 'var(--ng-ink)';
        st.style.fontWeight = '700';
        $(`#qe-${qi}`, body).hidden = false;

        const solved = Object.keys(answers).length;
        $('#sq-stat').textContent = `풀이 ${solved} / ${quizzes.length} · 정답 ${score}개 (${Math.round((score / solved) * 100)}%)`;
      });
    });

    $('#sq-reset').addEventListener('click', () => {
      renderQuizStage(sec, quizzes, body);
      $('#sq-reset').focus({ preventScroll: true });
    });
  }

  // =========================================================================
  // VIEW 4: 모의고사 — 단일화된 모의고사 1회 ~ 5회 목록 + OMR 응시
  // =========================================================================
  function stopCbtTimer() {
    if (CBT_TIMER) { clearInterval(CBT_TIMER); CBT_TIMER = null; }
    window.removeEventListener('beforeunload', warnOnUnload);
    document.removeEventListener('visibilitychange', syncExamTime);
    window.removeEventListener('pageshow', syncExamTime);
  }

  function warnOnUnload(event) {
    event.preventDefault();
    event.returnValue = true;
  }

  // Derive the display from the deadline even when a native dialog or an
  // inactive browser tab delays a tick. An expired attempt is graded once.
  function syncExamTime() {
    const exam = ACTIVE_CBT;
    if (!exam || exam.submitted) return;
    exam.remainingSec = Math.max(0, Math.ceil((exam.deadline - Date.now()) / 1000));
    const clock = $('#cbt-timer');
    if (clock) clock.textContent = formatTime(exam.remainingSec);
    if (!exam.remainingSec) submitCbt();
  }

  function leaveExam() {
    if (!ACTIVE_CBT || ACTIVE_CBT.submitted) return true;
    const focus = document.activeElement;
    const leave = confirm('모의고사를 종료할까요? 나가면 답안과 검토 표시가 사라집니다.');
    syncExamTime();
    if (!leave || ACTIVE_CBT.submitted) {
      if (focus.isConnected) focus.focus({ preventScroll: true });
      return false;
    }
    stopCbtTimer();
    ACTIVE_CBT = null;
    return true;
  }

  // Ask before internal navigation so cancellation leaves the history intact.
  document.addEventListener('click', event => {
    if (!ACTIVE_CBT || ACTIVE_CBT.submitted) return;
    const link = event.target.closest('.brand, [data-route="home"]');
    if (link?.matches('a') && (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) return;
    syncExamTime();
    if (ACTIVE_CBT.submitted || (link && !leaveExam())) {
      event.preventDefault();
      event.stopPropagation();
    }
  }, true);

  function installExamTimer() {
    window.addEventListener('beforeunload', warnOnUnload);
    document.addEventListener('visibilitychange', syncExamTime);
    window.addEventListener('pageshow', syncExamTime);
    CBT_TIMER = setInterval(syncExamTime, 1000);
  }

  function renderCbtHub() {
    stopCbtTimer();
    ACTIVE_CBT = null;
    setActiveNav('cbt');
    const app = $('#app');
    app.className = 'app-main';

    app.classList.add('exam-list');
    window.scrollTo(0, 0);
    const totalQ = DB.cbtSets.reduce((acc, s) => acc + s.questions.length, 0);

    app.innerHTML = `
      <section class="exam-header">
        <div>
          <h1 class="hero-title">모의고사</h1>
          <p class="hero-sub">총 ${DB.cbtSets.length}회 · ${totalQ}문제</p>
        </div>
        <p>5과목 × 20문제 · OMR 답안판 · 제출 후 채점 및 해설</p>
      </section>
      <div class="cbt-grid">
        ${DB.cbtSets.map((s, idx) => `
          <article class="cbt-card">
            <span class="exam-number" aria-hidden="true">${String(idx + 1).padStart(2, '0')}</span>
            <h2>모의고사 ${idx + 1}회</h2>
            <span class="exam-info">${s.questions.length}문제 · ${s.timeMinutes}분</span>
            <button type="button" class="btn btn-primary" aria-label="모의고사 ${idx + 1}회 응시 시작" data-start-idx="${idx}">응시 시작 <span aria-hidden="true">→</span></button>
          </article>
        `).join('')}
      </div>
    `;

    $$('[data-start-idx]', app).forEach((b) => {
      b.addEventListener('click', () => {
        const idx = Number(b.dataset.startIdx);
        const setObj = DB.cbtSets[idx];
        if (setObj) startCbtSession(`모의고사 ${idx + 1}회`, setObj.questions, setObj.timeMinutes);
      });
    });
  }

  function startCbtSession(title, questions, minutes) {
    stopCbtTimer();
    ACTIVE_CBT = {
      title,
      questions,
      answers: {},
      bookmarks: {},
      cur: 0,
      remainingSec: minutes * 60,
      deadline: Date.now() + minutes * 60000,
      submitted: false,
      result: null,
    };
    installExamTimer();
    renderCbtRunner();
  }

  function formatTime(sec) {
    const s = Math.max(0, sec);
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  function renderCbtRunner() {
    if (!ACTIVE_CBT) { renderCbtHub(); return; }
    if (ACTIVE_CBT.submitted) { renderCbtResult(); return; }

    const app = $('#app');
    const c = ACTIVE_CBT;
    const q = c.questions[c.cur];
    const sel = c.answers[c.cur];
    const answeredCnt = Object.keys(c.answers).length;
    app.className = 'app-main exam-run';

    const oldScroll = $('.omr-grid', app)?.scrollTop || 0;

    app.innerHTML = `
      <div class="exam-bar">
        <div>
          <h1>${esc(c.title)}</h1>
          <button type="button" class="exam-status" aria-controls="omr-grid">답안판 <span>${answeredCnt} / ${c.questions.length}</span> ↓</button>
        </div>
        <div class="time-box"><span>남은 시간</span><strong class="omr-timer" id="cbt-timer">${formatTime(c.remainingSec)}</strong></div>
        <button type="button" class="btn" id="cbt-exit">목록으로</button>
      </div>
      <div class="cbt-runner" data-question="${c.cur}">
        <div>
          <article class="q-card">
            <div class="q-meta">
              <span><strong>${c.cur + 1}번</strong> / ${c.questions.length}</span>
              <button type="button" class="flag-btn ${c.bookmarks[c.cur] ? 'mark-on' : ''}" id="cbt-bm" aria-pressed="${Boolean(c.bookmarks[c.cur])}">${c.bookmarks[c.cur] ? '★ 검토 표시됨' : '☆ 검토 표시'}</button>
            </div>
            ${questionContext(q)}
            <p class="q-stem" id="exam-stem" tabindex="-1"${q.basis ? ` aria-describedby="basis-${q.id}"` : ''}>${esc(q.stem)}</p>
            <div class="choices" role="group" aria-labelledby="${q.basis ? `basis-${q.id} ` : ''}exam-stem">
              ${q.choices.map((ch, ci) => `
                <button type="button" class="choice-btn ${sel === ci ? 'sel' : ''}" aria-pressed="${sel === ci}" data-ci="${ci}">
                  <span class="c-num">${ci + 1}</span>
                  <span>${esc(ch)}</span>
                </button>
              `).join('')}
            </div>
          </article>

          <div style="display:flex;justify-content:space-between;gap:8px;margin-top:12px">
            <button type="button" class="btn" id="cbt-prev" ${c.cur === 0 ? 'disabled' : ''}>← 이전</button>
            ${c.cur < c.questions.length - 1
              ? `<button type="button" class="btn btn-primary" id="cbt-next">다음 문제 →</button>`
              : `<button type="button" class="btn btn-primary" id="cbt-submit-inline">채점 및 제출</button>`}
          </div>
        </div>

        <aside class="omr-panel">
          <div class="omr-head"><strong>OMR 답안판</strong><span>${answeredCnt} / ${c.questions.length}</span></div>
          <div class="omr-key"><span>● 답변</span><span>★ 검토</span></div>
          <div class="omr-grid" id="omr-grid">
            ${c.questions.map((_, i) => `
              <button type="button" class="omr-cell ${i === c.cur ? 'cur' : ''} ${c.answers[i] !== undefined ? 'ans' : ''} ${c.bookmarks[i] ? 'mark' : ''}" data-go="${i}" aria-current="${i === c.cur ? 'step' : 'false'}"
                aria-label="${i + 1}번, ${c.answers[i] !== undefined ? '답변 완료' : '미답'}${c.bookmarks[i] ? ', 검토 표시' : ''}">${i + 1}</button>
            `).join('')}
          </div>
          <button type="button" class="btn btn-primary" style="width:100%" id="cbt-submit">채점 및 제출</button>
        </aside>
      </div>
    `;

    const grid = $('#omr-grid');
    grid.scrollTop = oldScroll;
    const current = $('.omr-cell.cur', grid);
    const delta = current.getBoundingClientRect().top - grid.getBoundingClientRect().top;
    if (delta < 0 || delta + current.offsetHeight > grid.clientHeight) {
      grid.scrollTop += delta - grid.clientHeight / 2 + current.offsetHeight / 2;
    }
    window.scrollTo(0, 0);
    $('#exam-stem').focus({ preventScroll: true });
    $('.exam-status').addEventListener('click', () => {
      current.focus({ preventScroll: true });
      current.scrollIntoView({ block: 'center' });
    });
    $('#cbt-exit').addEventListener('click', () => {
      if (leaveExam()) renderCbtHub();
    });
    $('#cbt-bm').addEventListener('click', () => { c.bookmarks[c.cur] = !c.bookmarks[c.cur]; updateResponse(c); });
    $$('.choice-btn', app).forEach((b) => {
      b.addEventListener('click', () => { c.answers[c.cur] = Number(b.dataset.ci); updateResponse(c); });
    });
    $('#cbt-prev')?.addEventListener('click', () => { if (c.cur > 0) { c.cur -= 1; renderCbtRunner(); } });
    $('#cbt-next')?.addEventListener('click', () => { if (c.cur < c.questions.length - 1) { c.cur += 1; renderCbtRunner(); } });
    $$('[data-go]', app).forEach((b) => {
      b.addEventListener('click', () => { c.cur = Number(b.dataset.go); renderCbtRunner(); });
    });
    $('#cbt-submit').addEventListener('click', () => {
      const unanswered = c.questions.length - Object.keys(c.answers).length;
      if (unanswered > 0 && !confirm(`아직 풀지 않은 문제가 ${unanswered}개 있습니다. 그대로 채점할까요?`)) return;
      submitCbt();
    });
    $('#cbt-submit-inline')?.addEventListener('click', () => $('#cbt-submit').click());
  }

  // Keep the focused button, question and OMR scroll positions mounted.
  function updateResponse(c) {
    const selected = c.answers[c.cur];
    const marked = Boolean(c.bookmarks[c.cur]);
    const count = Object.keys(c.answers).length;
    const flag = $('#cbt-bm');
    flag.classList.toggle('mark-on', marked);
    flag.setAttribute('aria-pressed', String(marked));
    flag.textContent = marked ? '★ 검토 표시됨' : '☆ 검토 표시';
    $$('.cbt-runner .choice-btn').forEach(btn => {
      const chosen = Number(btn.dataset.ci) === selected;
      btn.classList.toggle('sel', chosen);
      btn.setAttribute('aria-pressed', String(chosen));
    });
    const cell = $('.omr-cell.cur');
    cell.classList.toggle('mark', marked);
    cell.classList.toggle('ans', selected !== undefined);
    cell.setAttribute('aria-label', `${c.cur + 1}번, ${selected !== undefined ? '답변 완료' : '미답'}${marked ? ', 검토 표시' : ''}`);
    $$('.exam-status span, .omr-head span').forEach(el => {
      el.textContent = `${count} / ${c.questions.length}`;
    });
  }

  function submitCbt() {
    if (!ACTIVE_CBT || ACTIVE_CBT.submitted) return;
    stopCbtTimer();
    const c = ACTIVE_CBT;
    c.submitted = true;

    let correct = 0;
    const bySubj = {};
    c.questions.forEach((q, i) => {
      const sid = q.subjectId;
      if (!bySubj[sid]) bySubj[sid] = { name: SUBJECT_NAMES[sid], total: 0, correct: 0 };
      bySubj[sid].total += 1;
      if (c.answers[i] === q.answer) {
        correct += 1;
        bySubj[sid].correct += 1;
      }
    });

    const score = Math.round((correct / c.questions.length) * 100);
    const subjList = Object.entries(bySubj).map(([sid, v]) => ({
      sid: Number(sid),
      name: v.name,
      total: v.total,
      correct: v.correct,
      score: Math.round((v.correct / v.total) * 100),
    }));
    const hasLow = subjList.some((s) => s.score < 40);
    const passed = score >= 60 && !hasLow;
    c.result = { score, correct, total: c.questions.length, passed, hasLow, subjList };
    c.onlyWrong = true;
    c.entry = ++resultSequence;
    // History stores only an entry number. Answers and the score stay in memory.
    history.replaceState({ ...history.state, siResult: c.entry }, '');
    renderCbtResult();
    window.scrollTo(0, 0);
    $('#score-title').focus({ preventScroll: true });
  }

  function renderCbtResult() {
    setActiveNav('cbt');
    const app = $('#app');
    const c = ACTIVE_CBT;
    const r = c.result;

    app.className = 'app-main exam-results';
    const reviewItems = c.questions
      .map((q, i) => ({ q, i, picked: c.answers[i], ok: c.answers[i] === q.answer }))
      .filter((x) => (!c.onlyWrong || !x.ok));

    app.innerHTML = `
      <div class="card-box" style="border-left:4px solid ${r.passed ? 'var(--ok-ink)' : 'var(--ng-ink)'}">
        <h1 id="score-title" tabindex="-1">${esc(c.title)} · 채점 완료</h1>
        <div style="display:flex;align-items:baseline;gap:14px;flex-wrap:wrap;margin:6px 0 12px">
          <span style="font-size:34px;font-weight:900;color:${r.passed ? 'var(--ok-ink)' : 'var(--ng-ink)'}">${r.score}점</span>
          <span style="font-size:15px;font-weight:700;color:var(--ink-strong)">${r.correct} / ${r.total} 정답</span>
          <span class="chip" style="color:${r.passed ? 'var(--ok-ink)' : 'var(--ng-ink)'};border-color:${r.passed ? 'var(--ok-bd)' : 'var(--ng-bd)'}">
            ${r.passed ? '기준 충족 (평균 60↑ · 영역 40↑)' : (r.hasLow ? '기준 미달 (40점 미만 영역 존재)' : '기준 미달 (평균 60점 미만)')}
          </span>
        </div>

        <div style="display:flex;flex-direction:column;gap:10px;margin-top:12px">
          ${r.subjList.map((s) => `
            <div>
              <div class="score-row">
                <span><strong>${esc(s.name)}</strong> (${s.correct}/${s.total})</span>
                <span style="font-weight:800;color:${s.score < 40 ? 'var(--ng-ink)' : 'var(--ok-ink)'}">${s.score}점</span>
              </div>
              <div class="prog-track"><div class="prog-fill ${s.score < 40 ? 'ng' : 'ok'}" style="width:${s.score}%"></div></div>
            </div>
          `).join('')}
        </div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:18px">
          <button type="button" class="btn btn-primary" id="res-hub">모의고사 목록으로</button>
          <button type="button" class="pill-btn ${c.onlyWrong ? 'on' : ''}" id="res-toggle-wrong" style="margin-left:auto">
            ${c.onlyWrong ? `전체 보기 (${r.total})` : `오답만 보기 (${r.total - r.correct})`}
          </button>
        </div>
      </div>

      <div>
        ${reviewItems.length ? reviewItems.map(({ q, i, picked, ok }) => {
          const sec = getSection(q.sectionId);
          return `
            <article class="q-card">
              <div class="q-meta">
                <span><strong>${i + 1}번</strong> · <strong style="color:${ok ? 'var(--ok-ink)' : 'var(--ng-ink)'}">${ok ? '정답' : (picked === undefined ? '미답' : '오답')}</strong></span>
                <a class="btn" data-review="${i}" href="#/sec/${sec.id}">${esc(sec.title)} 복습 →</a>
              </div>
              ${questionContext(q)}
              <p class="q-stem">${esc(q.stem)}</p>
              <div class="choices">
                ${q.choices.map((ch, ci) => `
                  <div class="choice-btn ${ci === q.answer ? 'ok' : (ci === picked && !ok ? 'ng' : '')}" style="cursor:default">
                    <span class="c-num">${ci + 1}</span>
                    <span>${esc(ch)}</span>
                  </div>
                `).join('')}
              </div>
              ${q.exp ? `<div class="q-exp"><strong>해설:</strong> ${fmtLines(q.exp)}</div>` : ''}
            </article>
          `;
        }).join('') : `<div class="empty-box">모든 문제를 맞혔습니다!</div>`}
      </div>
    `;

    $('#res-hub').addEventListener('click', () => {
      history.replaceState(null, '');
      renderCbtHub();
    });
    $('#res-toggle-wrong').addEventListener('click', () => {
      c.onlyWrong = !c.onlyWrong;
      renderCbtResult();
      $('#res-toggle-wrong').focus({ preventScroll: true });
    });
    $$('[data-review]', app).forEach(link => link.addEventListener('click', e => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      c.review = { question: link.dataset.review, offset: link.getBoundingClientRect().top };
    }));
  }

  function restoreCbtResult() {
    const review = ACTIVE_CBT.review;
    renderCbtResult();
    if (!review) return;
    const link = $(`[data-review="${review.question}"]`);
    if (!link) return;
    link.focus({ preventScroll: true });
    const offset = Math.max($('.topbar').offsetHeight + 8,
      Math.min(review.offset, innerHeight - link.offsetHeight - 12));
    window.scrollBy(0, link.getBoundingClientRect().top - offset);
  }

  // Keyboard shortcuts during Mock Exam Runner (1-4 answer, ArrowLeft/ArrowRight nav)
  document.addEventListener('keydown', (e) => {
    if (!ACTIVE_CBT || ACTIVE_CBT.submitted || !$('#cbt-timer')) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    syncExamTime();
    if (ACTIVE_CBT.submitted) return;
    if (['1', '2', '3', '4'].includes(e.key)) {
      if (!e.target.closest('#exam-stem, .cbt-runner .choice-btn') || e.isComposing) return;
      ACTIVE_CBT.answers[ACTIVE_CBT.cur] = Number(e.key) - 1;
      updateResponse(ACTIVE_CBT);
    } else if (e.key === 'ArrowRight' && ACTIVE_CBT.cur < ACTIVE_CBT.questions.length - 1) {
      ACTIVE_CBT.cur += 1;
      renderCbtRunner();
    } else if (e.key === 'ArrowLeft' && ACTIVE_CBT.cur > 0) {
      ACTIVE_CBT.cur -= 1;
      renderCbtRunner();
    }
  });

  // Floating Scroll-to-Top Button
  const topBtn = document.createElement('button');
  topBtn.type = 'button';
  topBtn.tabIndex = -1;
  topBtn.className = 'scroll-top-btn';
  topBtn.setAttribute('aria-label', '맨 위로 이동');
  topBtn.title = '맨 위로';
  topBtn.textContent = '↑';
  document.body.appendChild(topBtn);
  topBtn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }));
  window.addEventListener('scroll', () => {
    topBtn.tabIndex = window.scrollY > 480 ? 0 : -1;
    topBtn.classList.toggle('show', window.scrollY > 480);
  }, { passive: true });

  // =========================================================================
  // ROUTER & BOOTSTRAP
  // =========================================================================
  function route() {
    // Back/Forward has already changed the URL. Keep the mounted runner and
    // restore its entry on cancel, including answers, focus and question.
    if (ACTIVE_CBT && !ACTIVE_CBT.submitted && !leaveExam()) {
      history.pushState(null, '', '#/cbt');
      return;
    }
    stopTracking?.();
    overflowObserver.disconnect();
    hideTooltip();
    window.scrollTo(0, 0);
    const raw = (location.hash || '#/').replace(/^#\/?/, '');
    const [path, qs] = raw.split('?');
    const params = new URLSearchParams(qs || '');

    if (!path) { renderHome(); return; }
    if (path.startsWith('part/')) { renderHome(path.slice(5)); return; }
    if (path.startsWith('sec/')) { renderSection(path.slice(4), params.get('tab') || 'concept', params.get('ch')); return; }
    if (path === 'cbt') {
      if (ACTIVE_CBT?.submitted && history.state?.siResult === ACTIVE_CBT.entry) restoreCbtResult();
      else renderCbtHub();
      return;
    }
    renderHome();
  }

  async function boot() {
    applyPrefs();
    try {
      const [curriculum, glossary, quizzes, cbtSets] = await Promise.all([
        fetch('./data/curriculum.json').then((r) => r.json()),
        fetch('./data/glossary.json').then((r) => r.json()),
        fetch('./data/section_quizzes.json').then((r) => r.json()),
        fetch('./data/cbt_sets.json').then((r) => r.json()),
      ]);
      DB = { curriculum, glossary, quizzes, cbtSets };
      buildGlossaryMatcher(glossary);
      window.addEventListener('hashchange', route);
      route();
    } catch (err) {
      $('#app').innerHTML = `<div class="empty-box">학습 자료를 불러오지 못했습니다. 로컬 HTTP 서버로 열어주세요.<br><small>${esc(err.message)}</small></div>`;
    }
  }

  boot();
})();
