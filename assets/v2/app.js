/* Study Island v4.2.0 — One textbook and one practice set per part. */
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
  const glossaryPatterns = new Map();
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
    return DB.curriculum.parts.find((p) => p.id === Number(partId));
  }
  function getSection(secId) {
    return DB.curriculum.sections.find((s) => s.id === secId);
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
    glossaryPatterns.clear();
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

      // A full part contains thousands of text nodes. Match only terms with
      // the same two-letter prefix, keeping longest-first and word boundaries.
      const prefix = low.slice(0, 2);
      if (!glossaryPatterns.has(prefix)) glossaryPatterns.set(prefix, []);
      const patterns = glossaryPatterns.get(prefix);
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
    for (const [prefix, patterns] of glossaryPatterns) {
      glossaryPatterns.set(prefix, new RegExp(patterns.join('|'), 'iy'));
    }
  }

  const TIP_SKIP_TAGS = new Set(['PRE', 'CODE', 'SVG', 'A', 'BUTTON', 'H1', 'H2', 'H3', 'H4', 'H5', 'SCRIPT', 'STYLE']);

  function linkTextNodesInScope(scopeEl, seenKeys) {
    if (!glossaryPatterns.size) return;
    const walker = document.createTreeWalker(scopeEl, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        let p = node.parentElement;
        while (p && p !== scopeEl) {
          // SVG 요소의 tagName은 소문자이므로 대문자로 맞춰 비교 (SVG 안에 span을 넣으면 글자가 사라짐)
          if (TIP_SKIP_TAGS.has(p.tagName.toUpperCase())) return NodeFilter.FILTER_REJECT;
          if (p.classList.contains('tb-story') || p.classList.contains('chapter-subject')) return NodeFilter.FILTER_REJECT;
          if (p.classList.contains('tip-anchor') || p.classList.contains('box-hd') || p.classList.contains('tb-story-hd') || p.classList.contains('tb-ex-hd') || p.classList.contains('memo-tbl-cap')) {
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
      const lower = text.toLowerCase();
      let lastIdx = 0;
      let frag = null;

      for (let i = 0; i + 1 < text.length; i++) {
        const pattern = glossaryPatterns.get(lower.slice(i, i + 2));
        if (!pattern) continue;
        pattern.lastIndex = i;
        const match = pattern.exec(text);
        if (!match) continue;
        i = pattern.lastIndex - 1;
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
        lastIdx = pattern.lastIndex;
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
    const scopes = $$('.tb-chapter, .study-block, .tb-story', container);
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

  // One search result per part. The outline is text, even for a precise match.
  function searchResults(q) {
    const terms = DB.glossary.filter(t => [t.key, ...t.aliases].some(a => normalize(a) === q));
    const keys = [...new Set([q, ...terms.map(t => normalize(t.key))])];
    const hits = new Map();
    for (const part of DB.curriculum.parts) {
      if (matchesField(searchField(part.title), q)) hits.set(part.id, { part, score: 3 });
    }
    for (const {sec, rows, text} of searchIndex()) {
      const matches = rows.filter(row => keys.some(k => matchesField(row.title, k) || matchesField(row.text, k)));
      if (!matches.length && !keys.some(k => matchesField(text, k))) continue;
      const titleMatch = matchesField(searchField(sec.title), q);
      const best = matches.find(row => matchesField(row.title, q)) || (titleMatch ? null : matches[0]);
      const score = titleMatch ? 2 : best && matchesField(best.title, q) ? 1 : 0;
      if (!hits.has(sec.part) || score > hits.get(sec.part).score) {
        hits.set(sec.part, { part: getPart(sec.part), sec, best, score });
      }
    }
    return `
      ${terms.map(t => `<div class="card-box def-box"><strong>${esc(t.key)}</strong>${fmtLines(t.short)}</div>`).join('')}
      <p class="search-summary" role="status">${hits.size ? `관련 중단원 ${hits.size}개` : '일치하는 중단원이 없습니다. 다른 용어나 약어를 입력해 보세요.'}</p>
      <div class="catalog">
        ${[...hits.values()].sort((a, b) => b.score - a.score).map(({part, sec, best}) =>
          renderPartCardHtml(part, sec, best)).join('')}
      </div>`;
  }

  function renderHome() {
    stopCbtTimer();
    setActiveNav('home');
    const app = $('#app');
    app.className = 'app-main';
    app.innerHTML = `
      <section class="library-head">
        <div>
          <h1 class="hero-title">정보보안 통합 학습</h1>
          <p class="hero-sub">중단원 ${DB.curriculum.parts.length}개 · 4지선다 ${partQuestions(DB.curriculum.sections).length}문제</p>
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
    $('#toc-search').addEventListener('input', e => {
      homeQuery = e.target.value.trim();
      renderHomeBody();
    });
    renderHomeBody();
  }

  function partSections(part) {
    return DB.curriculum.sections.filter(s => s.part === part.id);
  }

  function partQuestions(sections) {
    // Retain the source order and the original question objects, including IDs.
    return sections.flatMap(s => DB.quizzes[s.id] || []);
  }

  function bookLink(sec, chapter) {
    return `#/part/${sec.part}?at=${sec.id}${chapter ? '-' + chapter : ''}`;
  }

  function renderPartCardHtml(part, match, topic) {
    const sections = partSections(part);
    const items = sections.length === 1
      ? sections[0].chapters.map(ch => ch.label)
      : sections.map(s => s.title);
    const href = match ? bookLink(match, topic?.id) : `#/part/${part.id}`;
    return `
      <article class="part-card" id="part-${part.id}">
        <h2>
          <a class="part-card-head" id="part-link-${part.id}" href="${href}">
            <span class="part-card-top">
              <span class="part-code">${esc(part.code)}</span>
              <span class="part-cnt">${partQuestions(sections).length}문제</span>
            </span>
            <span class="part-name">${esc(part.title)} <span aria-hidden="true">→</span></span>
          </a>
        </h2>
        ${match ? `
          <div class="search-excerpt">
            <strong>${esc(match.title)}${topic ? ` · ${esc(topic.label)}` : ''}</strong>
            <p>${esc(topic?.intro || match.definition)}</p>
          </div>` : `
          <div class="part-outline">
            ${sections.length === 1 ? `<p>${esc(sections[0].title)}</p>` : ''}
            <ul class="part-bullet-list">${items.map(title => `<li>${esc(title)}</li>`).join('')}</ul>
          </div>`}
      </article>`;
  }

  function renderHomeBody() {
    $('#home-body').innerHTML = homeQuery ? searchResults(normalize(homeQuery)) : `
      <div class="catalog">${DB.curriculum.parts.map(p => renderPartCardHtml(p)).join('')}</div>`;
  }

  // The only two study views are the complete part and its combined practice.
  function renderPart(part, params) {
    stopCbtTimer();
    setActiveNav('home');
    const sections = partSections(part);
    const quizzes = partQuestions(sections);
    const practice = params.get('tab') === 'quiz';
    const title = part.title + (practice ? ' 4지선다' : '');
    const app = $('#app');
    document.title = `${title} — Study Island`;
    app.className = `app-main section-view ${practice ? 'view-quiz' : 'view-concept'}`;
    app.innerHTML = `
      <div class="gps-bar">
        <div class="gps-in">
          ${practice ? `<a class="gps-back" href="#/part/${part.id}">← 본문</a>`
            : '<a class="gps-back" id="gps-home" href="#/">← 전체 목차</a>'}
          <h1 class="part-title"><span class="part-code">${esc(part.code)}</span> ${esc(title)}</h1>
        </div>
      </div>
      <div id="stage-body"></div>
    `;
    $('.gps-in', app).append(topBtn);
    const body = $('#stage-body');
    if (practice) {
      renderQuizStage(quizzes, body);
      return;
    }

    // Some videos appear in several sections. List each once in this part.
    const videos = [...new Map(sections.flatMap(s => s.videos).map(v => [v.slug, v])).values()];
    const initialVideo = sections.find(s => s.id === params.get('video'))?.videos[0];
    body.innerHTML = `
      ${videos.length ? `<details class="book-videos" ${initialVideo ? 'open' : ''}>
        <summary>요약 영상 ${videos.length}편</summary><div class="video-content"></div>
      </details>` : ''}
      <article class="tb-main">${sections.map(sectionHtml).join('')}</article>
      <footer class="book-end">
        <a class="btn btn-primary" id="part-quiz" href="#/part/${part.id}?tab=quiz" aria-label="${esc(part.title)} 4지선다 ${quizzes.length}문제 풀기">4지선다 ${quizzes.length}문제 풀기 <span aria-hidden="true">→</span></a>
      </footer>`;
    if (videos.length) wireVideos($('.book-videos', body), videos, initialVideo);
    wireBook($('.tb-main', body));
  }

  // Supplemental media stays in the book. Do not fetch any videos while closed.
  function wireVideos(panel, videos, initialVideo) {
    const body = $('.video-content', panel);
    function toggle() {
      const mounted = $('video', body);
      if (!panel.open) { mounted?.pause(); return; }
      if (mounted) return;
      body.innerHTML = `
        <select aria-label="요약 영상 선택" id="video-select">
          ${videos.map(v => `<option value="${esc(v.slug)}">${esc(v.title)} (${esc(v.duration)})</option>`).join('')}
        </select>
        <div class="video-frame"><video id="si-video" controls playsinline preload="metadata"></video></div>
        <div class="video-controls">
          <span class="video-speed-label">재생 속도</span>
          ${[1, 1.25, 1.5].map(r => `<button type="button" class="pill-btn" aria-pressed="${r === 1}" data-rate="${r}">${r}x</button>`).join('')}
        </div>`;
      const select = $('#video-select', body);
      const player = $('#si-video', body);
      function loadVideo() {
        const video = videos[select.selectedIndex];
        const portrait = window.innerWidth <= 640 && video.hasMobile;
        const slug = video.slug + (portrait ? '-m' : '');
        player.parentElement.classList.toggle('portrait', portrait);
        player.setAttribute('aria-label', video.title);
        player.poster = `./assets/videos/posters/${slug}.jpg`;
        player.src = `./assets/videos/${slug}.mp4`;
      }
      if (initialVideo) select.value = initialVideo.slug;
      select.addEventListener('change', loadVideo);
      loadVideo();
      const speeds = $$('[data-rate]', body);
      speeds.forEach(btn => btn.addEventListener('click', () => {
        player.defaultPlaybackRate = player.playbackRate = Number(btn.dataset.rate);
        speeds.forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
      }));
    }
    panel.addEventListener('toggle', toggle);
    if (panel.open) toggle();
  }


  const bookRegions = '.table-wrap, .tb-diagram, .tb-code';
  // Batch the reads before adding scroll hints, which change the book's height.
  function updateOverflow(targets) {
    const regions = targets.filter(target => target.isConnected).map(target => {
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
  }
  const overflowObserver = new ResizeObserver(entries => {
    requestAnimationFrame(() => updateOverflow(entries.map(entry => entry.target)));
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

  function sectionHtml(sec) {
    return `
      <section class="book-section" id="${sec.id}" aria-labelledby="title-${sec.id}">
        <h2 class="section-title" id="title-${sec.id}"><span>${esc(sec.secNum)}</span> ${esc(sec.title)}</h2>
        <div class="study-block section-intro">
          <div class="definition">${fmtLines(sec.definition)}</div>
          <div class="scope">${fmtLines(sec.scope)}</div>
        </div>

        ${sec.chapters.map((ch, ci) => `
          <section class="tb-chapter" id="${sec.id}-${ci + 1}">
            <h3 class="tb-ch-title"><span>${esc(ch.num || ci + 1)}.</span> ${esc(ch.label)}</h3>
            ${ch.heading !== ch.label ? `<div class="chapter-subject">${esc(ch.heading)}</div>` : ''}
            <div class="chapter-intro">${fmtLines(ch.intro)}</div>
            <div class="distinction"><strong>구분 포인트</strong>${fmtLines(ch.distinction)}</div>
            ${ch.story?.body ? `
              <div class="tb-story">
                <div class="tb-story-hd">예시 · ${esc(ch.story.title || '쉬운 비유')}</div>
                <div class="tb-story-body">${fmtLines(ch.story.body)}</div>
              </div>` : ''}
            <div class="tb-ch-body">${ch.bodyHtml || ''}</div>
            ${ch.diagramSvg ? `<div class="tb-diagram">${ch.diagramSvg}</div>` : ''}
          </section>`).join('')}

        <div class="study-block memo-box" id="${sec.id}-memo">
          <h3 class="box-hd">핵심 정리표</h3>
          ${sec.memoTables.length ? sec.memoTables.map(t => `
            <div class="memo-tbl-block">
              <table class="memo-tbl">
                ${t.caption ? `<caption class="memo-tbl-cap">${esc(t.caption)}</caption>` : ''}
                <thead><tr>${t.headers.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead>
                <tbody>
                  ${t.rows.map(row => `
                    <tr>${row.map((cell, i) => i === 0 ? `<th scope="row">${esc(cell)}</th>` : `<td>${esc(cell)}</td>`).join('')}</tr>
                  `).join('')}
                </tbody>
              </table>
            </div>`).join('') : `
            <ul class="clean-list">${sec.memo.map(m => `<li>${esc(m)}</li>`).join('')}</ul>`}
        </div>

        <div class="section-notes" id="${sec.id}-notes">
          ${sec.mentor ? `
            <div class="study-block mentor">
              <h3 class="box-hd">학습 안내</h3>${fmtLines(sec.mentor)}
            </div>` : ''}
          ${pointsHtml('시험 포인트', 'checks', sec.checks)}
          ${pointsHtml('주의 포인트', 'cautions', sec.cautions)}
          ${sec.similarTerms.length ? `
            <div class="study-block terms">
              <h3 class="box-hd">헷갈리는 용어 비교</h3>
              <dl>${sec.similarTerms.map(([key, value]) => `
                <dt>${esc(key)}</dt><dd>${fmtLines(value)}</dd>`).join('')}</dl>
            </div>` : ''}
        </div>
      </section>`;
  }

  function pointsHtml(title, name, items) {
    if (!items.length) return '';
    return `
      <div class="study-block ${name}">
        <h3 class="box-hd">${title}</h3>
        <ul class="clean-list">${items.map(item => `<li>${fmtLines(item)}</li>`).join('')}</ul>
      </div>`;
  }

  function wireBook(body) {
    wireContent(body);
    let tableNumber = 0;
    let exampleNumber = 0;
    for (const el of $$(bookRegions, body)) {
      el.setAttribute('role', 'region');
      const chapter = el.closest('.tb-chapter')?.querySelector('h3')?.textContent ||
        el.closest('.book-section').querySelector('h2').textContent;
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

  // Same-tab practice only. Never use the merged list index as a stored key.
  const practiceAnswers = new Map();

  function renderQuizStage(quizzes, body) {
    if (!quizzes.length) {
      body.innerHTML = '<div class="empty-box">등록된 연습 문제가 없습니다.</div>';
      return;
    }
    let solved = 0;
    let score = 0;
    body.innerHTML = `
      <div class="q-bar">
        <div id="sq-stat" role="status">총 ${quizzes.length}문제 <span>보기를 고르면 정답과 해설이 나옵니다.</span></div>
        <button type="button" class="btn" id="sq-reset">다시 풀기</button>
      </div>
      <div class="question-list">
        ${quizzes.map((q, qi) => `
          <article class="q-card" id="practice-${q.id}" data-qid="${q.id}" data-qi="${qi}">
            <div class="q-meta">
              <span>문제 ${qi + 1} / ${quizzes.length}</span>
              <span id="qs-${qi}"></span>
            </div>
            ${questionContext(q)}
            <p class="q-stem" id="stem-${qi}">${esc(q.stem)}</p>
            <div class="choices" role="group" aria-labelledby="${q.basis ? `basis-${q.id} ` : ''}stem-${qi}">
              ${q.choices.map((c, ci) => `
                <button type="button" class="choice-btn" data-qi="${qi}" data-ci="${ci}" aria-pressed="false">
                  <span class="c-num">${ci + 1}</span>
                  <span>${esc(c)}</span>
                </button>
              `).join('')}
            </div>
            <div class="q-exp" id="qe-${qi}" hidden>
              <strong>정답: ${CIRC[q.answer]}</strong><br>${fmtLines(q.exp || '본문에서 관련 내용을 확인해 보세요.')}
            </div>
          </article>
        `).join('')}
      </div>`;

    const cards = $$('.q-card', body);
    function showResult(qi, ci) {
      const card = cards[qi];
      const correct = quizzes[qi].answer;
      const isOk = ci === correct;
      solved += 1;
      if (isOk) score += 1;
      $$('.choice-btn', card).forEach((button, idx) => {
        button.setAttribute('aria-disabled', 'true');
        button.setAttribute('aria-pressed', String(idx === ci));
        if (idx === correct) button.classList.add('ok');
        else if (idx === ci) button.classList.add('ng');
      });
      const status = $(`#qs-${qi}`, card);
      status.textContent = isOk ? '정답 ✓' : '오답';
      status.className = isOk ? 'correct' : 'incorrect';
      $(`#qe-${qi}`, card).hidden = false;
    }

    function updateScore() {
      if (solved) $('#sq-stat').textContent =
        `풀이 ${solved} / ${quizzes.length} · 정답 ${score}개 (${Math.round(score / solved * 100)}%)`;
    }

    quizzes.forEach((q, qi) => {
      if (practiceAnswers.has(q.id)) showResult(qi, practiceAnswers.get(q.id));
    });
    updateScore();

    $('.question-list', body).addEventListener('click', e => {
      const button = e.target.closest('.choice-btn');
      if (!button) return;
      const qi = Number(button.dataset.qi);
      const ci = Number(button.dataset.ci);
      const q = quizzes[qi];
      if (practiceAnswers.has(q.id)) return;
      practiceAnswers.set(q.id, ci);
      showResult(qi, ci);
      updateScore();
    });

    $('#sq-reset').addEventListener('click', () => {
      if (!solved || !confirm('이 중단원에서 고른 답을 모두 지우고 다시 풀까요?')) return;
      quizzes.forEach(q => practiceAnswers.delete(q.id));
      renderQuizStage(quizzes, body);
      $('#sq-reset').focus({ preventScroll: true });
    });
  }


  // =========================================================================
  // 모의고사 — 단일화된 모의고사 1회 ~ 5회 목록 + OMR 응시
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
                <span class="review-topic">${esc(sec.title)}</span>
                <a class="btn" data-review="${i}" href="${bookLink(sec)}" aria-label="본문 보기 · ${esc(getPart(sec.part).title)} · ${esc(sec.title)}">본문 보기 <span aria-hidden="true">→</span></a>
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

  // Keep the existing jump-to-top control off the reading column.
  const topBtn = document.createElement('button');
  topBtn.type = 'button';
  topBtn.tabIndex = -1;
  topBtn.className = 'scroll-top-btn';
  topBtn.setAttribute('aria-label', '맨 위로 이동');
  topBtn.title = '맨 위로';
  topBtn.textContent = '↑';
  document.body.appendChild(topBtn);
  topBtn.addEventListener('click', () => {
    $('#app').focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  });
  window.addEventListener('scroll', () => {
    topBtn.tabIndex = window.scrollY > 480 ? 0 : -1;
    topBtn.classList.toggle('show', window.scrollY > 480);
  }, { passive: true });

  // =========================================================================
  // ROUTER & BOOTSTRAP
  // =========================================================================
  // Save only an element ID on an existing entry. Back from a long book or
  // practice set should return to the part heading or the end-of-book link.
  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const link = e.target.closest('a');
    if (!link) return;
    if (link.id === 'gps-home') homeQuery = '';
    if (link.matches('.part-card-head, #part-quiz')) {
      history.replaceState({ ...history.state, siReturn: link.id }, '');
    }
  });

  function restoreStudyPosition() {
    const app = $('#app');
    const params = new URLSearchParams(location.hash.split('?')[1]);
    const targetId = history.state?.siReturn;
    let target = targetId && document.getElementById(targetId);
    if (!target && app.classList.contains('view-concept')) {
      const at = document.getElementById(params.get('at') || '');
      if (at?.matches('.book-section, .tb-chapter, .memo-box, .section-notes')) target = at;
    }
    if (app.classList.contains('view-quiz')) {
      for (const id of [...practiceAnswers.keys()].reverse()) {
        const question = document.getElementById(`practice-${id}`);
        if (question) { target = question; break; }
      }
    }
    if (!target) { app.focus({ preventScroll: true }); return; }
    if (!target.matches('a')) target.tabIndex = -1;
    target.focus({ preventScroll: true });
    // WebKit may deliver the first ResizeObserver batch after the scroll.
    // Include all hints before alignment and allow one correction for late fonts.
    const pending = new AbortController();
    const { signal } = pending;
    const stop = () => pending.abort();
    for (const event of ['wheel', 'touchstart', 'pointerdown', 'keydown', 'hashchange']) {
      window.addEventListener(event, stop, { capture: true, passive: true, signal });
    }
    target.addEventListener('blur', stop, { signal });
    function align() {
      if (signal.aborted || !target.isConnected) return;
      if (app.classList.contains('view-concept')) updateOverflow($$(bookRegions, app));
      target.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
    requestAnimationFrame(() => {
      align();
      if (signal.aborted || document.fonts.status !== 'loading') return stop();
      document.fonts.ready.then(() => requestAnimationFrame(() => {
        align();
        stop();
      }));
    });
  }

  function route() {
    // Back/Forward has already changed the URL. Keep the mounted runner and
    // restore its entry on cancel, including answers, focus and question.
    if (ACTIVE_CBT && !ACTIVE_CBT.submitted && !leaveExam()) {
      history.pushState(null, '', '#/cbt');
      return;
    }
    overflowObserver.disconnect();
    if (topBtn.parentNode !== document.body) document.body.append(topBtn);
    hideTooltip();
    window.scrollTo(0, 0);
    document.title = 'Study Island — 정보보안 통합 학습';
    const raw = (location.hash || '#/').replace(/^#\/?/, '');
    const [path, qs] = raw.split('?');
    const params = new URLSearchParams(qs || '');

    if (path === 'cbt') {
      if (ACTIVE_CBT?.submitted && history.state?.siResult === ACTIVE_CBT.entry) restoreCbtResult();
      else renderCbtHub();
      return;
    }
    // Resolve old bookmarks into the complete parent without an extra Back step.
    const legacy = path.startsWith('sec/') && getSection(path.slice(4));
    if (legacy) {
      const tab = params.get('tab');
      const ch = params.get('ch');
      const isChapter = /^[1-9]\d*$/.test(ch) && Number(ch) <= legacy.chapters.length;
      const suffix = isChapter || ch === 'memo' || ch === 'notes' ? ch : null;
      let href = bookLink(legacy, suffix);
      if (tab === 'quiz') href = `#/part/${legacy.part}?tab=quiz`;
      if (tab === 'video') href = `#/part/${legacy.part}?video=${legacy.id}`;
      history.replaceState(history.state, '', href);
      renderPart(getPart(legacy.part), new URLSearchParams(href.split('?')[1]));
    } else {
      const part = path.startsWith('part/') && getPart(path.slice(5));
      if (part) renderPart(part, params);
      else renderHome();
    }
    restoreStudyPosition();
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
