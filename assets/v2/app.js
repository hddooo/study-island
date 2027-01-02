/* Study Island v4.5.4 — Information security lessons and practice. */
(() => {
  'use strict';

  const sync = typeof studySync === 'undefined' ? null : studySync;
  const THEME_KEY = 'si_theme';
  const FS_KEY = 'si_fs';
  const CIRC = ['①', '②', '③', '④'];

  let DB = { curriculum: null, glossary: [], quizzes: {}, cbtSets: [], emphasis: null };
  let GLOSSARY_MAP = new Map();
  const glossaryPatterns = new Map();
  let GLOSSARY_STRICT = new Map(); // 짧은 대문자 약어(SET·ST·CA …)는 대소문자까지 일치할 때만 연결
  let ACTIVE_CBT = null;
  let resultSequence = 0;
  let selectedSubject = '';
  let homeQuery = '', searchJump;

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
  let tipAnchor;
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
    tipAnchor = null;
    if (tipEl) tipEl.hidden = true;
  }

  function showTooltip(anchor, title, body, pinned = false) {
    if (!tipEl) return;
    cancelTipClose();
    tipPinned = pinned;
    tipAnchor = anchor;
    tipScrollY = window.scrollY;
    tipEl.innerHTML = `<div class="tt-title">${esc(title)}</div><div>${fmtLines(body)}</div>`;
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
  document.addEventListener('focusin', e => {
    if (e.target !== tipAnchor && !tipEl.contains(e.target)) hideTooltip();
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
  // Browsers can reject localStorage access in restrictive privacy modes.
  const transientPrefs = new Map();
  function pref(key) {
    if (transientPrefs.has(key)) return transientPrefs.get(key);
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function setPref(key,value) {
    transientPrefs.set(key,value);
    try { localStorage.setItem(key,value); } catch { /* This page only. */ }
  }
  let fontSize = Number(pref(FS_KEY)) || 17;
  function applyPrefs() {
    const savedTheme = pref(THEME_KEY) || 'dark';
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
    setPref(THEME_KEY, isLight ? 'dark' : 'light');
    applyPrefs();
  });
  $('#btn-font-m').addEventListener('click', () => {
    fontSize = Math.max(13, +(fontSize - 0.8).toFixed(1));
    setPref(FS_KEY, String(fontSize));
    applyPrefs();
  });
  $('#btn-font-p').addEventListener('click', () => {
    fontSize = Math.min(20, +(fontSize + 0.8).toFixed(1));
    setPref(FS_KEY, String(fontSize));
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

  // 앞글자는 맞지만 뜻이 다른 단어 ('로그'인, '비트'코인, '합동'조사단)
  const TIP_NOT_BEFORE = { '로그': '인|온|아웃', '비트': '코인', '합동': '조사|대응|점검|훈련' };

  function lookupTerm(text) {
    const low = text.trim().toLowerCase();
    const strict = GLOSSARY_STRICT.get(low);
    if (strict && strict !== text.trim()) return undefined;
    return GLOSSARY_MAP.get(low);
  }

  // 신호·패킷·이해 충돌에는 '해시 충돌' 뜻을 붙이지 않는다. 같은 줄에 해시 이야기가 있을 때만 연결한다.
  function lookupTermIn(text, el) {
    const hit = lookupTerm(text);
    if (hit?.key !== '해시 충돌' || !/^(?:충돌|collision)$/i.test(text.trim())) return hit;
    const line = el.closest('.ln-p, .li-body, .sub-txt, li, p, th, td, dd, dt') || el;
    return /해시|역상|일방향|지문|MD5|SHA-/.test(line.textContent) ? hit : undefined;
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
        const hit = lookupTermIn(match[0], node.parentElement);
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
        const hit = lookupTermIn(el.textContent, el);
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
      // An explicit one-time pad reference overrides the usual password meaning.
      if (a.textContent === 'OTP') {
        const line = a.closest('.ln-p, .li-body, .sub-txt, li, p, th, td');
        const pad = lookupTerm('일회용 패드');
        if (pad && /(?:일회용|원타임)\s*패드|One-Time Pad|OTP\s*완전 비밀성/.test(line?.textContent || '')) {
          a.dataset.ttTitle = pad.key;
          a.dataset.ttBody = pad.short;
        }
      }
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
  // Keep acronym boundaries (CIA ≠ social), but accept MLKEM, X509 and SHA-256.
  const separators = /\s+|(?<=[a-z0-9])[._‐‑–-](?=[a-z0-9])/g;
  const normalize = value => value.normalize('NFC').toLowerCase().replace(separators, '');
  const acronym = key => /^[a-z]{2,5}$/.test(key);
  function searchField(text) {
    const raw = text.normalize('NFC').replace(/\s+/g, ' ').trim();
    const lower = raw.toLowerCase();
    const words = new Set(lower.match(/[a-z0-9]+/g));
    for (const word of lower.match(/[a-z0-9]+(?:[._‐‑–-][a-z0-9]+)+/g) || []) words.add(normalize(word));
    return { raw, compact: normalize(raw), words };
  }

  function matchesField(field, key) {
    return acronym(key) ? field.words.has(key) : field.compact.includes(key);
  }

  // Resolve offsets only for the winning excerpt. Never render a search string as HTML.
  function excerpt(field, key, fallback) {
    if (!key) return esc(fallback);
    const { raw, compact } = field;
    const offsets = [];
    raw.toLowerCase().replace(separators, (v, at) => {
      offsets.push([at, v.length]);
      return '';
    });
    function sourceOffset(i) {
      for (const [at, length] of offsets) {
        if (at > i) break;
        i += length;
      }
      return i;
    }
    for (let i = compact.indexOf(key); i !== -1; i = compact.indexOf(key, i + 1)) {
      const start = sourceOffset(i);
      const end = sourceOffset(i + key.length - 1) + 1;
      if (acronym(key) && /[a-z0-9]/i.test((raw[start - 1] || '') + (raw[end] || ''))) continue;
      // Prefer a whole sentence, then a word boundary for longer examples.
      const boundary = raw.lastIndexOf('. ', start - 1);
      const stop = raw.indexOf('. ', end);
      const left = Math.max(boundary < 0 ? 0 : boundary + 2, raw.lastIndexOf(' ', start - 32) + 1, start - 55);
      const cut = raw.indexOf(' ', end + 49);
      const right = stop >= 0 && stop <= end + 75 ? stop + 1
        : Math.min(cut < 0 ? raw.length : cut, end + 75);
      const before = left && left !== boundary + 2 ? '…' : '';
      const after = right < raw.length && right !== stop + 1 ? '…' : '';
      return before + esc(raw.slice(left, start)) + `<mark>${esc(raw.slice(start, end))}</mark>` +
        esc(raw.slice(end, right)) + after;
    }
    return esc(fallback);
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
          brief: searchField([ch.label, ...lessonText[sec.id+'-'+(i+1)][0],
            ...shortTopics[sec.id+'-'+(i+1)].slice(1,-1).flatMap(row=>row.slice(0,2))].join(' ')),
          title: searchField([ch.label, ch.heading,
            ...Array.from(fragment.content.querySelectorAll('h4'), el => el.textContent)].join(' ')),
          text: searchField([...lessonText[sec.id+'-'+(i+1)][0], ch.intro, ch.distinction, ch.story?.title,
            ch.story?.body, fragment.content.textContent, ...(shortTopics[sec.id+'-'+(i+1)]?.slice(1,-1).map(
              row=>Array.isArray(row) ? row.slice(0,2).join(' ') : row) || [])].join(' ')),
        };
      });
      const tables = sec.memoTables.map(t => [t.caption, ...t.headers, ...t.rows.flat()].join(' '));
      rows.push({ id: 'memo', label: '핵심 정리표', title: searchField(''), text: searchField(tables.join(' ')) });
      rows.push({ id: 'notes', label: '핵심 포인트와 용어 비교', title: searchField(''),
        text: searchField([sec.mentor, ...sec.checks, ...sec.cautions, ...sec.similarTerms.flat()].join(' ')) });
      return { sec, rows, title: searchField(sec.title), text: searchField([sec.definition, sec.scope, ...sec.subtopics].join(' ')) };
    });
    return index;
  }

  // One search result per part, linked to the most relevant passage.
  function searchResults(q) {
    const terms = DB.glossary.filter(t => [t.key, ...t.aliases].some(a => normalize(a) === q));
    const keys = [...new Set([q, ...terms.map(t => normalize(t.key))])];
    const hits = new Map();
    for (const part of DB.curriculum.parts) {
      if (matchesField(searchField(part.title), q)) hits.set(part.id, { part, score: 8 });
    }
    for (const {sec, rows, text, title} of searchIndex()) {
      function consider(score, best, field, key) {
        if (score <= (hits.get(sec.part)?.score ?? -1)) return;
        hits.set(sec.part, { part: getPart(sec.part), sec, best, score, field, key });
      }
      for (const key of keys) {
        const direct = key === q ? 4 : 0;
        if (matchesField(title, key)) consider(direct + 2, null, text, key);
        for (const row of rows) {
          if (matchesField(row.title, key)) consider(direct + 3, row, row.text, key);
          else if (matchesField(row.text, key)) consider(direct + 1, row, row.text, key);
        }
        if (matchesField(text, key)) consider(direct, null, text, key);
      }
    }
    return `
      ${terms.map(t => `<div class="card-box def-box"><strong>${esc(t.key)}</strong>${fmtLines(t.short)}</div>`).join('')}
      <p class="search-summary" role="status">${hits.size ? `관련 중단원 ${hits.size}개` : '일치하는 중단원이 없습니다. 다른 용어나 약어를 입력해 보세요.'}</p>
      ${resumeReading()}<div class="catalog">
        ${[...hits.values()].sort((a, b) => b.score - a.score).map(({part, sec, best, field, key}) =>
          renderPartCardHtml(part, sec, best, field, key)).join('')}
      </div>`;
  }

  function renderHome() {
    window.removeEventListener('beforeunload', warnOnUnload);
    setActiveNav('home');
    const app = $('#app');
    app.className = 'app-main';
    app.innerHTML = `
      <section class="library-head">
        <div>
          <h1 class="hero-title">정보보안 통합 학습</h1>
          <p class="hero-sub">중단원 ${DB.curriculum.parts.length}개 · 하위 단원 ${DB.curriculum.sections.length}개 · 4지선다 ${partQuestions(DB.curriculum.sections).length}문제</p>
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

  // The catalog and in-book picker share the same links and source order.
  function sectionList(sections, prefix, current) {
    return `<ol class="section-list">
      ${sections.map(sec => {
        const label = `<span class="section-no">${esc(sec.secNum)}</span><span>${esc(sec.title)}</span>`;
        return `<li>${sec === current
          ? `<span class="section-link" aria-current="page">${label}<span class="here">읽는 중</span></span>`
          : `<a class="section-link" id="${prefix}-${sec.id}" href="${bookLink(sec)}">${label}<span aria-hidden="true">›</span></a>`
        }</li>`;
      }).join('')}
    </ol>`;
  }

  // The introductory part has one section and already lists its four topics.
  function partOutline(sections) {
    const list = sectionList(sections, 'unit');
    if (sections.length !== 1) return list;
    const [sec] = sections;
    return `<div>${list}
      <ol class="intro-topics">${sec.chapters.map((ch, i) => `
        <li><a id="topic-${sec.id}-${i + 1}" href="${bookLink(sec, i + 1)}">${esc(ch.label)}</a></li>`).join('')}
      </ol>
    </div>`;
  }

  function renderPartCardHtml(part, match, topic, field, key) {
    const sections = partSections(part);
    // A search hit found only in the reference goes to that passage directly.
    const reference = topic?.brief && key && !matchesField(topic.brief,key);
    const href = match ? bookLink(match, topic?.id) + (reference ? '&amp;full=1' : '') : `#/part/${part.id}`;
    return `
      <article class="part-card" id="part-${part.id}">
        <h2>
          <a class="part-card-head" id="part-link-${part.id}" ${key ? `data-find="${esc(key)}"` : ''} href="${href}">
            <span class="part-card-top">
              <span class="part-code">${esc(part.code)}</span>
              <span class="part-cnt">${partQuestions(sections).length}문제</span>
            </span>
            <span class="part-name">${esc(part.title)}
              <span class="part-action">${match ? '본문 보기' : '전체 읽기'} <span aria-hidden="true">→</span></span>
            </span>
          </a>
        </h2>
        ${match ? `
          <div class="search-excerpt">
            <strong>${esc(match.title)}${topic ? ` · ${esc(topic.label)}` : ''}</strong>
            <p>${excerpt(field, key, topic?.intro || match.definition)}</p>
          </div>` : partOutline(sections)}
      </article>`;
  }

  function renderHomeBody() {
    $('#home-body').innerHTML = homeQuery ? searchResults(normalize(homeQuery)) : `
      ${resumeReading()}<div class="catalog">${DB.curriculum.parts.map(p => renderPartCardHtml(p)).join('')}</div>`;
  }

  // Resolve existing chapter, summary and direct section URLs within their own part.
  function readingSection(sections, at) {
    const [id] = (at || '').split('-');
    const sec = sections.find(s => s.id === id);
    if (!sec) return null;
    if (at === id || at === id + '-memo' || at === id + '-notes') return sec;
    return sec.chapters.some((_, i) => at === `${id}-${i + 1}`) ? sec : null;
  }

  function neighbors(sections, current) {
    const i = sections.indexOf(current);
    if (i < 0 || sections.length < 2) return '';
    const prev = sections[i - 1], next = sections[i + 1];
    return `<nav class="neighbors" aria-label="앞뒤 단원">
      ${prev ? `<a id="unit-prev" rel="prev" href="${bookLink(prev)}"><span>← 이전 단원</span>${esc(prev.secNum)}. ${esc(prev.title)}</a>` : ''}
      ${next ? `<a id="unit-next" rel="next" href="${bookLink(next)}"><span>다음 단원 →</span>${esc(next.secNum)}. ${esc(next.title)}</a>` : ''}
    </nav>`;
  }

  const readingKey = 'si_sections_v1';
  let memoryProgress = { topics:{} }, inMemoryOnly = false;
  function localProgress() {
    if (inMemoryOnly) return memoryProgress;
    try {
      const saved = JSON.parse(localStorage.getItem(readingKey));
      if (saved?.topics && typeof saved.topics === 'object') memoryProgress = saved;
    } catch { /* Reading is still available in a private or restricted tab. */ }
    return memoryProgress;
  }
  function progress() {
    const local=localProgress();
    return sync?.reading(local) || local;
  }
  function keepProgress(fields) {
    const state = Object.assign(localProgress(),fields);
    try { localStorage.setItem(readingKey,JSON.stringify(state)); inMemoryOnly=false; return true; }
    catch { inMemoryOnly=true; return false; }
  }
  function lessonKeys(sec) { return sec.chapters.map((_,i)=>sec.id+'-'+(i+1)); }
  function resumeReading() {
    const state = progress(), all = DB.curriculum.sections.flatMap(lessonKeys);
    let id = state.last;
    if (!id || !all.includes(id)) return '';
    if (state.topics[id]) {
      const i = all.indexOf(id);
      id = all.slice(i+1).concat(all.slice(0,i)).find(k=>!state.topics[k]) || id;
    }
    const ref = lessonRef(id), done = all.filter(k=>state.topics[k]==='done').length;
    const [sid,no] = id.split('-');
    return `<div class="continue-line"><a id="continue-last" href="${bookLink(getSection(sid),no)}">${done === all.length ? '다시 보기' : '이어서 읽기'} · ${esc(ref.title)} →</a><span>${done}/${all.length} 완료</span></div>`;
  }
  function topicList(sec, active) {
    const state = progress();
    return `<ol class="topic-index">${sec.chapters.map((ch,i)=>{
      const id = sec.id+'-'+(i+1), f = state.topics[id];
      const label = f==='done' ? '완료' : f==='skip' ? '건너뜀' : id===state.last ? '읽는 중' : '';
      return `<li><a class="topic-link" id="choose-${id}" href="${bookLink(sec,i+1)}" ${id===active?'aria-current="page"':''}>
        <span class="topic-n">${i+1}</span><span>${esc(ch.label)}</span>
        <span class="topic-state">${label} <span aria-hidden="true">›</span></span></a></li>`;
    }).join('')}</ol>`;
  }
  function guideMap(id) {
    const guide = shortTopics[id];
    if (!guide) return '';
    const rows = guide.slice(1,-1), flow = guide[0]==='flow';
    return `<div class="brief-map ${flow?'brief-flow':'brief-compare'}">
      <dl aria-label="${flow?'동작 순서':'개념 비교'}">${rows.map(([term,meaning,key],i)=>{
        const count = key && DB.emphasis?.counts.get(key);
        const name = count ? `<span class="exam-term${count>=3?' exam-frequent':''}" data-count="${count}" data-concept="${esc(key)}" aria-label="${esc(term)} · ${count}문항">${esc(term)}</span>` : esc(term);
        return `<div><dt>${flow?`<span class="step-n">${i+1}</span>`:''}${name}</dt><dd>${esc(meaning)}</dd></div>`;
      }).join('')}</dl>
      </div>`;
  }
  function quickLink(id) {
    if (!examAccess.check()) return '';
    const n = basicCounts[id] || 0;
    return `<div class="quick-actions">
      ${n?`<a class="btn btn-primary" id="quick-start" href="#/cbt?basic=${id}">${n}문제 풀기</a>`:
        '<span class="no-quick">이 범위에 맞는 기초 문항이 없습니다.</span>'}
      <span class="quick-private" data-for="${id}" hidden></span>
    </div>`;
  }
  function clearPrivateHints() {
    for (const el of $$('.quick-private')) { el.hidden = true; el.replaceChildren(); }
  }
  function privateHints(id,body) {
    if (!DB.cbtSets.length || !examAccess.check()) return;
    engineer.insights(id).then(stats=>{
      if (!stats || !body.isConnected || !examAccess.check()) return;
      const hint = $('.quick-private',body);
      if (!hint) return;
      const sec = getSection(id.split('-')[0]);
      const focus = id.includes('-');
      const related = focus ? [id] : lessonKeys(sec);
      const marked = related.reduce((n,k)=>n+(stats.marked.get(k)||0),0);
      const choose = related.filter(k=>stats.counts.has(k)).sort((a,b)=>
        stats.counts.get(b)-stats.counts.get(a) || (stats.marked.get(b)||0)-(stats.marked.get(a)||0))[0];
      const info = [];
      if (stats.attempted) info.push(`최근 답 기준 ${stats.attempted}문항 중 오답·미답 ${stats.wrong}개`);
      if (marked) info.push(`교재 빈출 표시 ${marked}개`);
      if (!info.length) return;
      hint.replaceChildren(document.createTextNode(info.join(' · ')));
      if (!focus && choose) {
        const link = document.createElement('a');
        link.href = bookLink(sec,choose.split('-')[1]);
        link.textContent = `먼저 보기 · ${lessonRef(choose).title} (오답·미답 ${stats.counts.get(choose)}개)`;
        hint.append(link);
      }
      const lock = document.createElement('button');
      lock.type='button';
      lock.dataset.examLock='';
      lock.textContent='잠그기';
      hint.append(lock);
      hint.hidden = false;
    }).catch(()=>{ /* The public guide never depends on the protected set. */ });
  }
  function lessonNav(sec,index,practice,hasBasic) {
    const all = DB.curriculum.sections, si = all.indexOf(sec);
    const prev = index>1 ? [sec,index-1] : si>0 && [all[si-1],all[si-1].chapters.length];
    const next = index<sec.chapters.length ? [sec,index+1] : si+1<all.length && [all[si+1],1];
    const link = (row,rel,text) => row ? `<a id="topic-${rel}" rel="${rel}" href="${bookLink(...row)}" aria-label="${rel==='prev'?'이전':'다음'} 소주제 · ${esc(row[0].chapters[row[1]-1].label)}">${text}</a>` : '<span></span>';
    const id = sec.id+'-'+index;
    const quiz = hasBasic ? `<a class="btn btn-primary" id="quick-start" href="#/cbt?basic=${id}">${basicCounts[id]}문제 풀기</a>` : practice;
    return `<nav class="lesson-dock" aria-label="소주제 이동과 문제 풀이">
      ${link(prev,'prev','← 이전')}${quiz}${link(next,'next','다음 →')}</nav>`;
  }

  function mountReader(body,sec,slot,practice) {
    const id = slot ? sec.id+'-'+slot : sec.id;
    const title = $('.section-title',body);
    if (!slot) {
      const holder=title.parentElement;
      const intro=$('.definition',holder);
      holder.replaceChildren(title);
      holder.insertAdjacentHTML('beforeend',topicList(sec)+quickLink(id));
      holder.append(intro);
      holder.insertAdjacentHTML('beforeend',`<a class="unit-notes" href="${bookLink(sec,'memo')}">단원 정리표와 핵심 포인트 →</a>`);
      privateHints(id,body);
      return;
    }

    const hasBasic = examAccess.check() && basicCounts[id];
    keepProgress({last:id});
    sync?.read(id);
    const current=document.getElementById(id);
    // Reuse the source figures after their exact, source-relative annotations.
    const figures = $$('.tb-diagram, .os-figure, .tb-ch-body > svg',current);
    for (const figure of figures) if (figure instanceof SVGElement) {
      const wrap=document.createElement('div');
      wrap.className='tb-diagram';
      wrap.tabIndex=0;
      wrap.setAttribute('role','region');
      wrap.setAttribute('aria-label',figure.getAttribute('aria-label'));
      figure.before(wrap);
      wrap.append(figure);
      overflowObserver.observe(wrap);
      for (const label of $$('text',figure)) overflowObserver.observe(label);
    }
    const heading=$('h3',current);
    heading.textContent=sec.chapters[slot-1].label;
    const media=$$('.tb-diagram, .os-figure',current);
    current.replaceChildren(heading,...media);
    title.innerHTML=`<a href="${bookLink(sec)}">${esc(sec.secNum)}. ${esc(sec.title)}</a> <small>${slot} / ${sec.chapters.length}</small>`;
    title.classList.add('topic-crumb');
    title.parentElement.replaceChildren(title,current);
    const [lines,marks]=lessonText[id];
    current.insertAdjacentHTML('beforeend',guideMap(id)+`<div class="lesson-copy">${lines.map(line=>`<p>${esc(line)}</p>`).join('')}</div>`);
    const map=$('.brief-map',current), copy=$('.lesson-copy',current);
    wireContent(map);
    wireContent(copy);
    if (DB.emphasis) markPassages(copy,marks,DB.emphasis.counts);
    for (const tag of $$('.exam-term',map)) {
      const control=$('.tip-anchor',tag);
      if (control) control.setAttribute('aria-description',control.dataset.ttBody+' · 기출 '+tag.dataset.count+'문항');
    }
    current.insertAdjacentHTML('beforeend',`<div class="lesson-controls">
        <button type="button" id="complete-topic"></button><button type="button" id="skip-topic"></button>
        ${hasBasic ? practice : ''}
      </div><span class="saved-note" role="status"></span>
      <span class="quick-private" data-for="${id}" hidden></span>`);
    body.insertAdjacentHTML('beforeend',lessonNav(sec,slot,practice,hasBasic));
    const complete=$('#complete-topic'), skip=$('#skip-topic');
    function setStatus(action) {
      const topics = progress().topics;
      if (action) {
        if (topics[id]===action) delete topics[id]; else topics[id]=action;
        const local=localProgress().topics;
        if (topics[id]) local[id]=topics[id]; else delete local[id];
        sync?.read(id,topics[id] || '');
        $('.saved-note',current).textContent=keepProgress({last:id,topics:local})?'':'저장할 수 없어 이 탭에서만 표시합니다.';
      }
      complete.textContent=topics[id]==='done'?'✓ 읽기 완료':'읽기 완료';
      complete.setAttribute('aria-pressed',String(topics[id]==='done'));
      skip.textContent=topics[id]==='skip'?'건너뜀 취소':'건너뛰기';
      skip.setAttribute('aria-pressed',String(topics[id]==='skip'));
    }
    complete.onclick=()=>setStatus('done');
    skip.onclick=()=>{
      const undo=skip.getAttribute('aria-pressed')==='true';
      setStatus('skip');
      if (!undo) location.hash=$('#topic-next')?.hash || bookLink(sec);
    };
    setStatus();
    privateHints(id,body);
  }

  function renderPart(part, params) {
    window.removeEventListener('beforeunload', warnOnUnload);
    setActiveNav('home');
    const sections = partSections(part);
    const routeId = params.get('at') || params.get('video') || '';
    const current = readingSection(sections, routeId);
    const slot = current && /^s\d\d-\d+$/.test(routeId) ? Number(routeId.split('-')[1]) : 0;
    const reference = slot && params.get('full')==='1';
    const focused = !reference && Boolean(current && (!routeId.includes('-') || slot));
    const questionReturn = current ? bookLink(current,slot) : `#/part/${part.id}`;
    // A selection narrows the reader only. Practice stays part-wide.
    const reading = current ? [current] : sections;
    const quizzes = partQuestions(sections);
    const practice = params.get('tab') === 'quiz';
    const title = part.title + (practice ? ' 4지선다' : '');
    const partHref = `#/part/${part.id}`;
    const app = $('#app');
    document.title = `${current && !practice ? current.title + ' · ' : ''}${title} — Study Island`;
    app.className = `app-main section-view ${practice ? 'view-quiz' : 'view-concept'}`;
    app.innerHTML = `
      <div class="gps-bar">
        <div class="gps-in">
          ${practice ? `<a class="gps-back" href="${questionReturn}">← 본문</a>`
            : `<a class="gps-back" id="gps-home" href="#/${current ? '?at=' + current.id : ''}">← 전체 목차</a>`}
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

    const single = current && sections.length > 1;
    const quizLabel = `${single ? '중단원 전체 ' : ''}4지선다 ${quizzes.length}문제 풀기`;
    if (focused && !slot) app.classList.add('unit-menu');
    if (slot && focused) {
      app.classList.add('one-topic');
      document.title = current.chapters[slot-1].label + ' · ' + title + ' — Study Island';
    }
    body.innerHTML = `
      ${slot && focused ? '' : `<div class="book-tools">
        ${sections.length > 1 && !focused ? `<details name="book-tools" class="book-picker">
          <summary>단원 선택${current ? ` <span>${sections.indexOf(current)+1}/${sections.length}</span>` : ''}</summary>
          ${sectionList(sections, 'pick', slot ? null : current)}
        </details>` : ''}
        ${current ? `<a id="part-all" href="${partHref}" aria-label="${esc(part.title)} 전체 읽기">전체 읽기</a>` : ''}
      </div>`}
      <article class="tb-main">${reading.map(sectionHtml).join('')}</article>
      ${slot && focused ? '' : `${neighbors(sections,current)}
      <footer class="book-end">
        <a class="btn ${slot ? '' : 'btn-primary'}" id="part-quiz" href="${partHref}?tab=quiz${current?'&amp;at='+routeId:''}" aria-label="${esc(part.title)} ${quizLabel}">${quizLabel} <span aria-hidden="true">→</span></a>
      </footer>`}`;
    if (focused) {
      for (const ch of $$('.tb-chapter',body)) if (ch.id !== routeId) ch.remove();
      if (slot) for (const node of $$('.section-intro, .memo-box, .section-notes',body)) node.remove();
    }
    wireBook($('.tb-main', body));
    if (focused) mountReader(body,current,slot,`<a id="part-quiz" href="${partHref}?tab=quiz&amp;at=${routeId}">중단원 ${quizzes.length}문제</a>`);
    if ($('.exam-term',body)) {
      const end = slot && focused ? $('.lesson-controls',body) : $('.tb-main',body);
      end.insertAdjacentHTML('beforebegin', `<div class="exam-key" aria-label="기출 표시 기준">
        <span>기출</span><b>1~2회</b><b class="key-high">3회 이상</b></div>`);
    }
    if (current && searchJump?.route===location.hash) {
      const key=searchJump.key;
      const area=document.getElementById(routeId) || body;
      const hit=$$('h3,h4,.chapter-intro,.sub-txt,.li-body,p,li,dt,dd,th,td,pre,.definition,.scope',area)
        .find(el=>matchesField(searchField(el.textContent),key));
      if (hit) requestAnimationFrame(()=>{
        if (!hit.isConnected) return;
        hit.tabIndex=-1;
        hit.focus({preventScroll:true});
        hit.scrollIntoView({block:'center',behavior:'instant'});
      });
    }
    searchJump=null;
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
  // Wider glyphs (including custom text spacing) may extend past a diagram's viewBox.
  // Grow its local scroll surface by the same ratio so glyphs keep their original size.
  const originalViews = new WeakMap();
  function fitDiagram(svg) {
    if (!originalViews.has(svg)) {
      const { x, y, width, height } = svg.viewBox.baseVal;
      originalViews.set(svg, { x, y, width, height });
    }
    const base = originalViews.get(svg);
    const box = svg.getBBox();
    const left = box.x < base.x ? Math.floor(box.x) - 4 : base.x;
    const end = base.x + base.width;
    const right = box.x + box.width > end ? Math.ceil(box.x + box.width) + 4 : end;
    const width = right - left;
    const view = svg.viewBox.baseVal;
    if (view.x === left && view.width === width) return;
    svg.setAttribute('viewBox', [left, base.y, width, base.height].join(' '));
    svg.style.setProperty('--diagram-scale', width / base.width);
  }

  const overflowObserver = new ResizeObserver(entries => {
    requestAnimationFrame(() => {
      const regions = new Set(), diagrams = new Set();
      for (const { target } of entries) {
        if (!target.isConnected) continue;
        if (target instanceof SVGElement) diagrams.add(target.ownerSVGElement);
        else regions.add(target);
      }
      for (const svg of diagrams) {
        fitDiagram(svg);
        regions.add(svg.closest('.tb-diagram'));
      }
      updateOverflow([...regions]);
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
          ${pointsHtml('핵심 포인트', 'checks', sec.checks)}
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

  // Each concept is backed by distinct question IDs, never word hits or chapter totals.
  function indexEmphasis(source, examIds) {
    if (!source?.evidence || !source.passages) return null;
    const valid = new Set(examIds);
    const counts = new Map();
    for (const [key, ids] of Object.entries(source.evidence)) {
      if (!Array.isArray(ids) || !ids.every(id => valid.has(id))) continue;
      counts.set(key, new Set(ids).size);
    }
    return { counts, passages: source.passages };
  }

  function styleExamTerm(el, key, count) {
    el.classList.add('exam-term');
    if (count >= 3) el.classList.add('exam-frequent');
    el.dataset.concept = key;
    el.dataset.count = count;
  }

  // Ranges are relative to a single rendered topic, intro, summary or notes block.
  // Verify the exact UTF-16 text before styling, and keep existing glossary controls intact.
  function markPassages(scope, rows, counts) {
    const text = scope.textContent;
    const ranges = [];
    let last = 0;
    for (const row of rows) {
      if (!Array.isArray(row)) continue;
      const [start, literal, key] = row;
      const count = counts.get(key);
      if (!count || !Number.isInteger(start) || start < last ||
          typeof literal !== 'string' || !literal || !text.startsWith(literal, start)) continue;
      last = start + literal.length;
      ranges.push({ start, end: last, key, count });
    }

    // A phrase can cross a <code> or a term boundary. Split only the text inside each node.
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
    const edits = [];
    let pos = 0, i = 0;
    while (i < ranges.length && walker.nextNode()) {
      const node = walker.currentNode;
      const end = pos + node.length;
      // A space between two term controls needs no separate emphasis element.
      if (!node.data.trim()) { pos = end; continue; }
      let at = 0, fragment;
      while (i < ranges.length && ranges[i].start < end) {
        const range = ranges[i];
        const from = Math.max(0, range.start - pos);
        const to = Math.min(node.length, range.end - pos);
        if (!fragment) fragment = document.createDocumentFragment();
        if (from > at) fragment.append(node.data.slice(at, from));
        const svg = node.parentElement instanceof SVGElement;
        const el = svg ? document.createElementNS(node.parentElement.namespaceURI, 'tspan')
          : document.createElement('strong');
        styleExamTerm(el, range.key, range.count);
        el.textContent = node.data.slice(from, to);
        fragment.append(el);
        at = to;
        if (range.end > end) break;
        i++;
      }
      if (fragment) {
        if (at < node.length) fragment.append(node.data.slice(at));
        edits.push([node, fragment]);
      }
      pos = end;
    }
    for (const [node, fragment] of edits) node.replaceWith(fragment);
  }

  function emphasizeBook(body) {
    if (!DB.emphasis) return;
    const { counts, passages } = DB.emphasis;
    for (const scope of $$('.section-intro, .tb-chapter, .memo-box, .section-notes', body)) {
      const rows = passages[scope.id || scope.closest('.book-section').id];
      if (Array.isArray(rows)) markPassages(scope, rows, counts);
    }
  }

  // Insert after annotation so these diagrams cannot shift the source text offsets.
  // Keep labels as HTML so they can wrap and scale with the reader's text size.
  function systemFigures(body) {
    const topic = $('#s12-1 .tb-ch-body', body);
    if (!topic) return;
    const modes = $('.tb-ex', topic);
    const threads = $('[data-concept="스레드공유"]', topic)?.closest('p')
      || $$('.tb-sub > p', topic).find(p => p.textContent.startsWith('스레드는'));
    modes?.insertAdjacentHTML('afterend', `<figure class="os-figure" id="os-call">
        <figcaption>앱이 파일을 열 때</figcaption>
        <div role="img" aria-label="사용자 모드의 앱이 시스템 호출로 파일 열기를 요청합니다. 커널 모드에서 접근 권한을 검사하고 성공 또는 오류를 앱에 돌려줍니다.">
          <div class="os-node os-band"><span data-concept="이중모드">사용자 모드</span><span>앱에서 파일 열기 요청</span></div>
          <div class="os-arrows"><span>↓ <span data-concept="시스템호출">시스템 호출</span></span><span>↑ 결과 반환</span></div>
          <div class="os-node os-band os-highlight"><span data-concept="이중모드">커널 모드</span><span>권한 검사 후 처리 또는 거부</span></div>
        </div>
        <p>윈도우 드라이버는 종류에 따라 <span data-concept="이중모드">커널 모드</span>나 <span data-concept="이중모드">사용자 모드</span>로 실행됩니다.</p>
      </figure>`);
    threads?.insertAdjacentHTML('beforebegin', `<figure class="os-figure" id="os-states">
        <figcaption>입출력을 기다리는 프로세스의 상태 변화</figcaption>
        <div role="img" class="os-cycle" aria-label="준비 상태에서 CPU를 배정받으면 실행, 입출력을 기다리면 대기, 입출력이 끝나면 다시 준비 상태로 돌아갑니다.">
          <span class="os-node" data-concept="준비상태">준비</span>
          <span class="os-edge">CPU 배정</span>
          <span class="os-node os-highlight">실행</span>
          <span class="os-edge">I/O 요청</span>
          <span class="os-node">대기</span>
          <span class="os-return"><span>입출력 완료</span></span>
        </div>
        <p>다시 실행하려면 CPU를 배정받아야 합니다.</p>
      </figure>`);
    threads?.insertAdjacentHTML('afterend', `<figure class="os-figure" id="os-threads">
        <figcaption>한 프로세스 안의 두 스레드</figcaption>
        <div class="os-split" role="img" aria-label="스레드 A와 B는 코드, 전역 데이터, 힙을 공유합니다. 각 스레드에는 별도의 스택과 레지스터 값이 있습니다.">
          <div class="os-node os-highlight">공유 영역 · <span data-concept="스레드공유">코드, 전역 데이터, 힙</span></div>
          ${['A', 'B'].map(id => `<div class="os-node">
            <span><span data-concept="스레드">스레드</span> ${id}</span>
            <span data-concept="스레드공유">스택 ${id}</span>
            <span data-concept="스레드공유">레지스터 값 ${id}</span>
          </div>`).join('')}
        </div>
      </figure>`);
    for (const el of $$('.os-figure [data-concept]', topic)) {
      const key = el.dataset.concept;
      const count = DB.emphasis?.counts.get(key);
      if (count) styleExamTerm(el, key, count);
    }
  }

  function wireBook(body) {
    wireContent(body);
    emphasizeBook(body);
    systemFigures(body);
    for (const label of $$('.tb-diagram .si-svg text', body)) overflowObserver.observe(label);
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

  // Local practice stays in this tab. Opted-in updates use stable IDs only.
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
            ${q.table ? examTable(q.table, qi + 1) : ''}
            ${q.figure ? examFigure(q.figure, qi + 1) : ''}
            <div class="choices" role="group" aria-labelledby="${q.basis ? `basis-${q.id} ` : ''}stem-${qi}">
              ${q.choices.map((c, ci) => `
                <button type="button" class="choice-btn" data-qi="${qi}" data-ci="${ci}" aria-pressed="false">
                  <span class="c-num">${ci + 1}</span>
                  ${examChoice(q, c)}
                </button>
              `).join('')}
            </div>
            <div class="q-exp" id="qe-${qi}" hidden>
              <strong>정답: ${CIRC[q.answer]}</strong><br>${fmtLines(q.exp || '본문에서 관련 내용을 확인해 보세요.')}
            </div>
          </article>
        `).join('')}
      </div>`;

    observeExamMedia(body);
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

    const previous = key => sync ? sync.practicePick(key,practiceAnswers.get(key)) : practiceAnswers.get(key);
    quizzes.forEach((q, qi) => {
      if (previous(q.id)!=null) showResult(qi, previous(q.id));
    });
    updateScore();

    $('.question-list', body).addEventListener('click', e => {
      const button = e.target.closest('.choice-btn');
      if (!button) return;
      const qi = Number(button.dataset.qi);
      const ci = Number(button.dataset.ci);
      const q = quizzes[qi];
      if (previous(q.id)!=null) return;
      practiceAnswers.set(q.id, ci);
      sync?.quiz([q.id],ci);
      showResult(qi, ci);
      updateScore();
    });

    $('#sq-reset').addEventListener('click', () => {
      if (!solved || !confirm('이 중단원에서 고른 답을 모두 지우고 다시 풀까요?')) return;
      quizzes.forEach(q => practiceAnswers.delete(q.id));
      sync?.quiz(quizzes.map(q=>q.id),null);
      renderQuizStage(quizzes, body);
      $('#sq-reset').focus({ preventScroll: true });
    });
  }


  // =========================================================================
  // 과목별 모의고사
  // =========================================================================
  function warnOnUnload(event) {
    event.preventDefault();
    event.returnValue = true;
  }

  function leaveExam() {
    if (!ACTIVE_CBT || ACTIVE_CBT.submitted) return true;
    const focus = document.activeElement;
    const leave = confirm(ACTIVE_CBT.syncRun && sync?.enabled() ? '풀이를 중단할까요? 동기화 목록에서 계속할 수 있습니다.' : ACTIVE_CBT.set.step ? '여기까지 풀까요? 채점한 문항의 기록은 남고, 확인하지 않은 선택은 사라집니다.' : ACTIVE_CBT.set.basic ? '기초 확인을 마칠까요? 확인한 문항은 이미 채점했습니다.' : '모의고사를 종료할까요? 나가면 답안과 검토 표시가 사라집니다.');
    if (!leave) {
      if (focus.isConnected) focus.focus({ preventScroll: true });
      return false;
    }
    window.removeEventListener('beforeunload', warnOnUnload);
    ACTIVE_CBT = null;
    return true;
  }

  // Ask before internal navigation so cancellation leaves the history intact.
  document.addEventListener('click', event => {
    if (!ACTIVE_CBT || ACTIVE_CBT.submitted) return;
    const link = event.target.closest('.brand, [data-route="home"]');
    if (link?.matches('a') && (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) return;
    if (link && !leaveExam()) {
      event.preventDefault();
      event.stopPropagation();
    }
  }, true);

  // The default same-tab lock seals the draft. Never persist a question,
  // result, file handle or unfinished answer in history or localStorage.
  let paused, bankDraft;
  function sealDraft(cipher) {
    const c = ACTIVE_CBT;
    if (!c || c.submitted) return;
    const snapshot = { cur:c.cur, answers:c.answers, bookmarks:c.bookmarks, id:c.set.id,
      slot:c.set.slot, bank:c.set.bank, key:c.set.key, pending:c.pending, first:c.set.first, subject:c.set.subject, lesson:c.set.lesson, retry:c.set.retry, title:c.set.title, ids:c.questions.map(q=>q.id) };
    paused = examAccess.progress(snapshot,'si-exam-paused',false,cipher).catch(()=>null);
  }
  document.addEventListener('click', event => {
    if (event.target.closest('[data-exam-lock]')) examAccess.lock();
  });
  function showExamGate() {
    setActiveNav('cbt');
    window.scrollTo(0, 0);
    const isBook = !paused && new URLSearchParams(location.hash.split('?')[1]).get('book') === '1';
    examAccess.gate($('#app'), async sets => {
      let draft;
      const sealed = await paused;
      if (sealed) {
        try { draft = await examAccess.progress(sealed,'si-exam-paused',true); }
        catch { /* A replaced key cannot recover this tab's draft. */ }
      }
      if (!examAccess.check()) return;
      DB.cbtSets = sets;
      paused = null;
      if (!/^#\/?cbt(?:\?|$)/.test(location.hash)) return;
      if (draft?.bank) { selectedSubject = engineer.label; bankDraft = draft; }
      else if (draft) {
        const paper = annualRef(String(draft.slot));
        if (paper) {
          history.replaceState(null, '', '#/cbt');
          return openExtra(paper, draft);
        }
        const original = sets.find(s=>s.id === draft.id);
        if (original && original.questions.every((q,i)=>q.id === draft.ids[i])) {
          selectedSubject = original.subject;
          startCbtSession(original,draft);
          return;
        }
      }
      renderCbtHub();
    }, cipher => {
      penObserver.disconnect();
      sealDraft(cipher);
      bankDraft = null;
      window.removeEventListener('beforeunload', warnOnUnload);
      DB.cbtSets = [];
      ACTIVE_CBT = null;
      engineer.clear(cipher);
      clearPrivateHints();
      selectedSubject = '';
      if (/^#\/?cbt(?:\?|$)/.test(location.hash)) {
        overflowObserver.disconnect();
        if (topBtn.parentNode !== document.body) document.body.append(topBtn);
        history.replaceState(null, '', '#/cbt?book=1');
        showExamGate();
      }
    }, isBook);
  }

  function lessonRef(id) {
    if (!/^s\d\d(-[1-9]\d?)?$/.test(id)) return null;
    const [key,slot] = id.split('-'), sec = getSection(key);
    if (!sec || (slot && !sec.chapters[Number(slot)-1])) return null;
    return { id, title:slot ? sec.chapters[Number(slot)-1].label : sec.title };
  }

  function lessonActions(lesson) {
    if (!lesson) return '';
    const [key,slot] = lesson.id.split('-'), sec = getSection(key);
    const list = DB.curriculum.sections, i = list.indexOf(sec);
    const next = slot && sec.chapters[+slot] ? bookLink(sec,+slot+1) :
      list[i+1] ? bookLink(list[i+1],slot ? 1 : null) : null;
    return `<a class="btn" href="${bookLink(sec,slot)}">본문으로</a>
      <a class="btn" id="lesson-mock" href="#/cbt?book=1&mock=1">실전 모의 20문항</a>
      ${next ? `<a class="btn btn-primary" href="${next}">다음 ${slot ? '소주제' : '단원'} →</a>` : ''}`;
  }
  // Only the previously public annual papers are fetched before authentication.
  const LAW = '정보보안관리 및 법규';
  const additions = [
    ...[2018, 2019, 2020, 2021, 2022, 2023, 2023, 2024, 2025, 2026].map((year, index) =>
      ({ slot:1501 + index, subject:LAW, year, firstHalf:index === 5 })),
    { slot:1511, subject:'정보보호론', year:2023, firstHalf:true },
    { slot:1512, subject:'시스템·네트워크보안', year:2023, firstHalf:true },
  ];
  const annualRef = value => additions.find(s => String(s.slot) === value);

  async function openExtra(paper, draft) {
    if (!examAccess.check()) {
      location.hash = '#/cbt?annual=' + paper.slot;
      return;
    }
    selectedSubject = paper.subject;
    const app = $('#app');
    app.className = 'app-main exam-list';
    app.innerHTML = '<p class="empty-box" role="status">시험지를 불러오는 중입니다…</p>';
    const loading = app.firstElementChild;
    try {
      const original = await examAccess.annual(paper.slot);
      if (!loading.isConnected || !examAccess.check()) return;
      if (original.subject !== paper.subject || original.year !== paper.year ||
          (draft && !original.questions.every((q,i) => q.id === draft.ids[i]))) throw Error('paper');
      startCbtSession(original, draft);
    } catch {
      if (!loading.isConnected) return;
      app.innerHTML = '<p role="alert">시험지를 불러오지 못했습니다.</p><button class="btn" id="paper-retry">다시 시도</button> <button class="btn" id="paper-list">목록으로</button>';
      $('#paper-retry').onclick = () => openExtra(paper, draft);
      $('#paper-list').onclick = renderCbtHub;
    }
  }

  async function openAnnualExams() {
    const app = $('#app');
    setActiveNav('cbt');
    app.className = 'app-main exam-list';
    app.innerHTML = '<p class="empty-box" role="status">모의고사를 불러오는 중입니다…</p>';
    const loading = app.firstElementChild;
    try {
      const response = await fetch('./data/public-exams.json?v=4.5.4');
      if (!response.ok) throw Error('papers');
      const sets = await response.json();
      if (!loading.isConnected) return;
      DB.cbtSets = sets;
      renderCbtHub();
    } catch {
      if (loading.isConnected) loading.textContent = '모의고사를 불러오지 못했습니다. 새로고침해 주세요.';
    }
  }

  function resumeSynced(draft) {
    if (!sync?.enabled() || ACTIVE_CBT || !examAccess.check()) return;
    if (draft.bank) {
      selectedSubject=engineer.label;
      draft.lesson=lessonRef(draft.lessonId);
      bankDraft=draft;
      renderCbtHub();
      return;
    }
    if (draft.slot) return openExtra(annualRef(String(draft.slot)),draft);
    const original=DB.cbtSets.find(p=>p.id===draft.id);
    if (!original || original.questions.length!==draft.ids.length || original.questions.some((q,i)=>q.id!==draft.ids[i])) {
      $('#sync-tools [role=status]').textContent='시험지 판본이 달라서 불러오지 않았습니다.';
      return;
    }
    selectedSubject=original.subject;
    startCbtSession(original,draft);
  }

  function renderCbtHub() {
    if (!DB.cbtSets.length) { openAnnualExams(); return; }
    overflowObserver.disconnect();
    ACTIVE_CBT = null;
    setActiveNav('cbt');
    penObserver.disconnect();
    const app = $('#app');
    if (topBtn.parentNode !== document.body) document.body.append(topBtn);
    const subjects = [...new Set(DB.cbtSets.map(set => set.subject))];
    const personal = examAccess.check();
    subjects.push(LAW, engineer.label);
    const query = new URLSearchParams(location.hash.split('?')[1]);
    const requested = annualRef(query.get('annual'));
    if (requested) {
      history.replaceState(null,'','#/cbt');
      return openExtra(requested);
    }
    let lesson = lessonRef(query.get('basic'));
    let practice = query.get('book') === '1' && (query.get('mock') === '1' ? 'mock' : 'full');
    if (personal && (lesson || practice)) {
      selectedSubject = engineer.label;
      history.replaceState(null,'','#/cbt');
    }
    if (!subjects.includes(selectedSubject)) selectedSubject = subjects[0];
    app.className = 'app-main exam-list';
    window.scrollTo(0, 0);
    app.innerHTML = `
      <header class="exam-header">
        <div class="exam-heading"><h1 class="hero-title" tabindex="-1">모의고사</h1>
          <span class="exam-info" id="exam-size" aria-live="polite"></span></div>
        <img class="exam-notebook" src="./assets/icons/exam-notebook.jpg" width="96" height="96" alt="">
        ${personal ? '<button type="button" class="btn" id="exam-lock">잠그기</button>' : ''}
      </header>
      <div class="exam-subjects" role="group" aria-label="과목 선택">
        ${subjects.map(subject => `
          <button type="button" data-subject="${esc(subject)}" aria-pressed="${selectedSubject === subject}"
            aria-controls="exam-years">${esc(subject)}</button>`).join('')}
      </div>
      ${personal && sync ? '<section id="sync-tools" aria-label="기기 간 동기화"></section>' : ''}
      <div class="cbt-grid" id="exam-years"></div>`;

    $('#exam-lock')?.addEventListener('click', examAccess.lock);
    function showYears() {
      const bank = selectedSubject === engineer.label;
      const years = $('#exam-years');
      years.className = bank ? 'bank-hub' : 'cbt-grid';
      if (personal && bank) {
        $('#exam-size').textContent = '본편 1,200제 · 부록 300제';
        engineer.render(years, startCbtSession, esc, bankDraft, lesson, practice);
        practice = false;
        lesson = null;
        return;
      }
      const rounds = DB.cbtSets.concat(additions).filter(s => s.subject === selectedSubject)
        .sort((a,b) => a.year - b.year || Number(!!b.firstHalf) - Number(!!a.firstHalf));
      $('#exam-size').textContent = `${rounds.length}회 · 회차당 20문항 · 100점`;
      years.innerHTML = rounds.map((set, index) => {
        const twice = rounds.some(s => s !== set && s.year === set.year);
        const half = twice ? (set.firstHalf ? ' 상' : ' 하') : '';
        const label = `${index + 1}회차 (${set.year}${half})`;
        const locked = set.slot && !personal;
        const action = set.slot ? `data-annual="${set.slot}"` : `data-start-idx="${DB.cbtSets.indexOf(set)}"`;
        return `<button type="button" class="cbt-card" ${action}
            aria-label="${label} ${locked ? '개인 인증 후 ' : ''}문제 풀기">
          <strong>${index+1}회차 <span>(${set.year}${half})</span></strong>
          <span class="start-label">${locked ? '<svg class="paper-lock" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="4" y="8" width="12" height="10" rx="2"/><path d="M6 8V6a4 4 0 0 1 8 0v2"/></svg>' : ''}<span class="start-name">문제 풀기</span><svg class="start-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7"/></svg></span>
        </button>`;
      }).join('');
    }
    showYears();
    if (personal && sync) sync.mount($('#sync-tools'),()=>{
      if (!ACTIVE_CBT && !bankDraft && $('#exam-years') && !$('#bank-options button:disabled')) showYears();
    },resumeSynced,r=>{
      const p = r.slot ? annualRef(String(r.slot)) : DB.cbtSets.find(p=>p.id===r.paper);
      return p && p.year+'년 '+p.subject+(p.firstHalf?' (상)':'');
    });
    $('.hero-title', app).focus({ preventScroll: true });
    $$('.exam-subjects button', app).forEach(btn => btn.addEventListener('click', () => {
      if (btn.dataset.subject === engineer.label && !personal) {
        location.hash = '#/cbt?book=1';
        return;
      }
      selectedSubject = btn.dataset.subject;
      for (const option of $$('.exam-subjects button', app)) {
        option.setAttribute('aria-pressed', String(option === btn));
      }
      showYears();
    }));
    $('#exam-years').addEventListener('click', e => {
      const paper = annualRef(e.target.closest('[data-annual]')?.dataset.annual);
      if (paper) return openExtra(paper);
      const button = e.target.closest('[data-start-idx]');
      if (button) startCbtSession(DB.cbtSets[button.dataset.startIdx]);
    });
  }

  function noLongerActive(c) {
    return c !== ACTIVE_CBT || c.submitted || ((c.set.bank || c.set.slot) && !examAccess.check());
  }

  function startCbtSession(set, draft) {
    if (!DB.cbtSets.length || !set?.questions?.length || ACTIVE_CBT || ((set.bank || set.slot) && !examAccess.check())) return;
    bankDraft = null;
    ACTIVE_CBT = {
      set, pending: draft?.pending || {},
      questions: set.questions,
      answers: draft?.answers || {},
      bookmarks: draft?.bookmarks || {},
      cur: draft?.cur || 0,
      submitted: false,
      result: null,
    };
    sync?.enter(ACTIVE_CBT,draft);
    if (draft?.synced && draft.review) return submitCbt(true);
    window.addEventListener('beforeunload', warnOnUnload);
    renderCbtRunner();
  }

  // Use exactly the same stem, source material and four choices before and after grading.
  // Text in the paper includes markup, entities and program fragments. Escape it once.
  function examTable(rows, number) {
    const [header, ...body] = rows;
    return `<div class="table-wrap exam-table" role="region" aria-label="${number}번 문제 표">
      <table>
        <thead><tr>${header.map(cell => `<th scope="col"${cell ? '' : ' aria-label="구분"'}>${esc(cell)}</th>`).join('')}</tr></thead>
        <tbody>${body.map(row => `<tr>${row.map(cell => `<td>${esc(cell)}</td>`).join('')}</tr>`).join('')}</tbody>
      </table></div>`;
  }

  function examFigure(f, number) {
    if (f.paper) return `<div class="annual-scan"><img src="${esc(f.src)}" width="${f.width}" height="${f.height}" alt="${esc(f.alt)}"></div>`;
    return `<div class="exam-figure" role="region" aria-label="${number}번 문제 그림">
        <img src="${esc(f.src)}" width="${f.width}" height="${f.height}" alt="${esc(f.alt)}">
      </div>`;
  }

  function examPassage(text) {
    if (!text) return '';
    return `<div class="exam-passage">${text.split('\n').map(line => {
      if (/^<보기(?: \d+)?>$/.test(line)) return `<strong>${esc(line)}</strong>`;
      return `<p>${esc(line)}</p>`;
    }).join('')}</div>`;
  }

  function examChoice(q, choice) {
    if (!q.labels) return `<span>${esc(choice)}</span>`;
    // Keep each label with its value even if columns have to wrap on a phone.
    const longest = Math.max(...q.choices.flatMap(s => s.split('\t')).map(v => v.length));
    const compact = longest <= 3 && q.labels.every(label => label.length <= 3);
    const style = compact ? ' short' : longest > 12 ? ' long' : '';
    return `<span class="choice-pairs${style}">${choice.split('\t').map((value, i) =>
      `<span class="choice-pair"><span>${esc(q.labels[i])}</span> <span>${esc(value)}</span></span>`
    ).join('')}</span>`;
  }

  // Keep the original paper and key intact. Only the examples in these two
  // questions use neutral names, identically during the exam and after grading.
  function displayExample(q) {
    if (q.id === 'police-system-2022-q04') {
      const choices = q.choices.map(choice => choice
        .replace(/“[^”]+ 시험”/g, '“정보보안 교육”')
        .replace(/“[^”]+ 채용”/g, '“정보보안 강좌”')
        .replaceAll('“채용”', '“강좌”')
        .replaceAll('www.police.go.kr', 'www.example.org')
        .replaceAll('공채', '특강'));
      return { ...q, choices, note: '검색어와 주소는 학습용 예시로 바꿨습니다.' };
    }
    if (q.id === 'police-system-2023-q19') {
      return { ...q, code: q.code.replace(/^police:/, 'reader:'), note: '계정명은 학습용 예시로 바꿨습니다.' };
    }
    if (q.id === 'annual-l21-q20') {
      return { ...q, stem:q.stem.replaceAll('경찰관 A','담당자 A'), note:'사례의 인물은 중립적으로 표시했습니다.' };
    }
    return q;
  }

  function examQuestion(source, picked, review = false) {
    const q = source.bank ? source : displayExample(source);
    const f = q.figure;
    const numbersOnly = q.scan && !q.hasText;
    const stem = esc(q.stem)
      .replace(/&lt;보기 \d+&gt;/g, '<span class="view-label">$&</span>')
      .replace(/(않은|틀린|아닌|잘못된|올바르지 않은)(?=\s*것)/g, '<u>$1</u>');
    const heading = review ? '' : ' id="exam-stem" tabindex="-1"';
    const image = q.scan ? engineer.media(q.scan, q.qnum, false, q.hasText, review) : '';
    const question = q.bank && numbersOnly
      ? `<div class="scan-print"><p class="exam-example"${heading}>${esc(q.sourceLabel)}</p>${image}</div>`
      : `${q.note ? `<p class="exam-example" id="example-${q.qnum}">${esc(q.note)}</p>` : ''}
         <p class="q-stem"${heading}${q.note ? ` aria-describedby="example-${q.qnum}"` : ''}>${stem}</p>${image}`;
    return `
      ${question}
      ${examPassage(q.passage)}
      ${q.code ? `<pre class="exam-code">${esc(q.code)}</pre>` : ''}
      ${q.table ? examTable(q.table, q.qnum) : ''}
      ${f ? examFigure(f, q.qnum) : ''}
      ${examPassage(q.after)}
      <div class="choices${numbersOnly ? ' scan-choices' : ''}"${review ? '' : ' role="group" aria-labelledby="exam-stem"'}>
        ${q.choices.map((choice, i) => {
          const value = `<span class="c-num">${i + 1}</span>${numbersOnly ? '<span>번</span>' : examChoice(q, choice)}`;
          if (review) {
            const state = i === q.answer ? ' ok' : i === picked ? ' ng' : '';
            return `<div class="choice-btn${state}">${value}</div>`;
          }
          return `<button type="button" class="choice-btn${picked === i ? ' sel' : ''}"
            aria-pressed="${picked === i}" data-ci="${i}">${value}</button>`;
        }).join('')}
      </div>`;
  }

  // Reserve image space and scroll hints before restoring the reader's position.
  function observeExamMedia(app) {
    overflowObserver.disconnect();
    const media = $$('.exam-table, .exam-figure', app);
    updateOverflow(media);
    media.forEach(el => overflowObserver.observe(el));
  }

  // Each stroke starts once as the marked item enters the viewport. The
  // text and answer are available immediately, independent of animation.
  const penObserver = new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) {
      entry.target.classList.replace('waiting','inked');
      penObserver.unobserve(entry.target);
    }
  });
  function markAnswers(root) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (const mark of root.querySelectorAll('.pen-mark')) {
      mark.classList.add('waiting');
      penObserver.observe(mark);
    }
  }
  function verdict(ok) {
    const strokes = ok
      ? '<path pathLength="1" d="M35 7C22 -1 3 12 5 28C7 45 36 46 42 24C47 8 32 3 17 8"/>'
      : '<path pathLength="1" d="M8 7Q26 22 39 40"/><path pathLength="1" d="M40 6Q26 21 8 41"/>';
    return `<span class="grade-mark ${ok?'grade-ok':'grade-no'}">
      <svg class="pen-mark" aria-hidden="true" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="4.4" stroke-linecap="round">${strokes}</svg>${ok?'정답':'오답'}</span>`;
  }

  function examExplanation(q, picked, lazy = false) {
    const paragraphs = q.exp.split('\n').filter(Boolean).map(line =>
      `<p>${esc(line).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')}</p>`
    ).join('');
    return `<section class="q-exp" aria-label="${q.qnum}번 해설">
      <h3>${lazy ? '해설' : verdict(picked === q.answer)} <span>${q.bank ? '인쇄 답' : '정답'} ${CIRC[q.answer]}</span><span>내 답 ${CIRC[picked] || '미답'}</span></h3>
      ${q.bank ? `<p class="exam-example">${esc(q.type)} · 해설 PDF ${q.explanationPage}${q.endExplanation > q.explanationPage ? '–'+q.endExplanation : ''}쪽</p>` : ''}
      ${q.bank ? engineer.commentary(q,esc) : ''}
      ${q.solution ? engineer.media(q.solution, q.qnum, true, Boolean(q.exp), lazy) : ''}
      ${paragraphs}
    </section>`;
  }

  function answerLabel(c, i) {
    const answer = c.answers[i];
    const state = answer === undefined ? (c.pending[i] === undefined ? '미답' : `${c.pending[i]+1}번 선택, 제출 전`)
      : c.set.step ? (answer===c.questions[i].answer ? '정답' : '오답') : `답변 완료, ${answer + 1}번 선택`;
    return `${i + 1}번, ${state}${c.bookmarks[i] ? ', 검토 표시' : ''}`;
  }

  function renderCbtRunner() {
    if (!ACTIVE_CBT) { renderCbtHub(); return; }
    if (ACTIVE_CBT.submitted) { renderCbtResult(); return; }

    const app = $('#app');
    const c = ACTIVE_CBT;
    if (noLongerActive(c)) return;
    const q = c.questions[c.cur];
    sync?.step(c,'move');
    if (c.set.bank) engineer.noteExposure(c);
    const graded = c.answers[c.cur] != null;
    const sel = c.answers[c.cur] ?? c.pending[c.cur];
    penObserver.disconnect();
    app.className = 'app-main exam-run';

    const oldScroll = $('.omr-grid', app)?.scrollTop || 0;

    app.innerHTML = `
      <div class="exam-bar">
        <div>
          <h1>${esc(c.set.title)}</h1>
          <button type="button" class="exam-status" aria-controls="omr-grid">
            <span>현재 ${c.cur + 1}번</span> · 답안판 <span id="remaining"></span> <span class="omr-direction" aria-hidden="true">→</span>
          </button>
        </div>
        <div class="exam-actions">
          <span role="status" aria-live="polite" aria-atomic="true" class="exam-response">
            <span class="response-context">${q.qnum}번 문항, </span><span id="current-pick"></span>
          </span>
          <button type="button" class="btn" id="cbt-exit">목록으로</button>
        </div>
        <progress class="exam-track" aria-label="풀이 진행도" max="${c.questions.length}" value="0"></progress>
      </div>
      <div class="cbt-runner" data-question="${c.cur}">
        <div>
          <article class="q-card" data-exam-question="${q.id}">
            <div class="q-meta">
              <span><strong>${c.cur + 1}번</strong> / ${c.questions.length}${c.set.provisional ? ' · 가답안 기준' : ''}</span>
              <button type="button" class="flag-btn ${c.bookmarks[c.cur] ? 'mark-on' : ''}" id="cbt-bm" aria-pressed="${Boolean(c.bookmarks[c.cur])}">
                <span aria-hidden="true">${c.bookmarks[c.cur] ? '★' : '☆'}</span> 검토 표시
              </button>
            </div>
            ${c.cur === 0 && c.set.subject === LAW ? '<p class="exam-example">법령은 출제 당시 기준으로 채점합니다.</p>' : ''}
            ${examQuestion(q, sel)}
            ${c.set.step && !graded ? `<button class="btn btn-primary" id="cbt-check" type="button" aria-controls="quick-result" ${sel==null?'disabled':''}>정답 확인</button>` : ''}
            ${c.set.basic ? '<div id="quick-result" tabindex="-1"></div>' : ''}
          </article>

          <div class="exam-steps">
            <button type="button" class="btn" id="cbt-prev" ${c.cur === 0 ? 'disabled' : ''}>← 이전</button>
            ${c.cur < c.questions.length - 1
              ? `<button type="button" class="btn btn-primary" id="cbt-next">다음 문제 →</button>`
              : `<button type="button" class="btn btn-primary" id="cbt-submit-inline">${c.set.step ? '결과 보기' : '채점하기'}</button>`}
          </div>
        </div>

        <aside class="omr-panel" aria-label="문항 이동">
          <div class="omr-head"><strong>답안판</strong><span id="answer-tally"></span></div>
          <progress id="answer-progress" max="${c.questions.length}" aria-label="답한 문항 수"></progress>
          <div class="omr-key"><span>현재 ${c.cur + 1}번</span><span>${c.set.step ? 'O 정답 · X 오답' : '✓ 답변'}</span><span id="flag-tally"></span></div>
          <div class="omr-grid" id="omr-grid">
            ${c.questions.map((_, i) => `
              <button type="button" class="omr-cell ${i === c.cur ? 'cur' : ''} ${cellState(c,i)} ${c.bookmarks[i] ? 'mark' : ''}" data-go="${i}" aria-current="${i === c.cur ? 'step' : 'false'}"
                aria-label="${answerLabel(c, i)}">${i + 1}</button>
            `).join('')}
          </div>
          <button type="button" class="btn btn-primary" style="width:100%" id="cbt-submit">${c.set.step ? '결과 보기' : '채점하기'}</button>
          ${examAccess.check() ? '<button type="button" class="btn exam-pause" data-exam-lock>잠시 잠그기</button>' : ''}
        </aside>
      </div>
    `;

    observeExamMedia(app);
    updateTally(c);
    if (c.set.step && !graded) $('.exam-steps .btn:last-child').classList.remove('btn-primary');
    if (c.set.basic && graded) showQuickResult(c);
    $('#cbt-check')?.addEventListener('click', () => {
      if (noLongerActive(c) || c.pending[c.cur] == null || c.answers[c.cur] != null) return;
      c.answers[c.cur] = c.pending[c.cur];
      delete c.pending[c.cur];
      engineer.instant(c);
      updateResponse(c);
      showQuickResult(c, true);
    });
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
    grid.addEventListener('keydown', e => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const i = Number(e.target.dataset.go);
      const last = c.questions.length - 1;
      const columns = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
      const next = { ArrowLeft: i - 1, ArrowRight: i + 1, ArrowUp: i - columns, ArrowDown: i + columns,
        Home: 0, End: last }[e.key];
      if (next === undefined) return;
      e.preventDefault();
      e.stopPropagation();
      grid.children[Math.min(last, Math.max(0, next))].focus();
    });
    $('#cbt-exit').addEventListener('click', () => {
      if (leaveExam()) renderCbtHub();
    });
    $('#cbt-bm').addEventListener('click', () => { c.bookmarks[c.cur] = !c.bookmarks[c.cur]; updateResponse(c,'flag'); });
    $$('.choice-btn', app).forEach((b) => {
      b.addEventListener('click', () => chooseAnswer(c,Number(b.dataset.ci)));
    });
    $('#cbt-prev')?.addEventListener('click', () => { if (c.cur > 0) { c.cur -= 1; renderCbtRunner(); } });
    $('#cbt-next')?.addEventListener('click', () => { if (c.cur < c.questions.length - 1) { c.cur += 1; renderCbtRunner(); } });
    $$('[data-go]', app).forEach((b) => {
      b.addEventListener('click', () => { c.cur = Number(b.dataset.go); renderCbtRunner(); });
    });
    $('#cbt-submit').addEventListener('click', () => {
      if (c.set.step && Object.keys(c.pending).length) {
        c.cur = Number(Object.keys(c.pending)[0]);
        renderCbtRunner();
        const check = $('#cbt-check');
        check.textContent = '제출 전 · 정답 확인';
        check.focus();
        return;
      }
      const unanswered = c.questions.length - Object.keys(c.answers).length;
      if (unanswered > 0 && !confirm(`아직 풀지 않은 문제가 ${unanswered}개 있습니다. 그대로 채점할까요?`)) return;
      submitCbt();
    });
    $('#cbt-submit-inline')?.addEventListener('click', () => $('#cbt-submit').click());
  }

  // Keep the focused button, question and OMR scroll positions mounted.
  function chooseAnswer(c,answer) {
    if (noLongerActive(c)) return;
    if (c.set.basic && c.answers[c.cur] != null) return;
    if (c.set.step) {
      c.pending[c.cur] = answer;
      $('#cbt-check').disabled = false;
      updateResponse(c);
      return;
    }
    c.answers[c.cur] = answer;
    updateResponse(c);
    if (!c.set.basic) return;
    engineer.instant(c);
    showQuickResult(c);
  }
  function cellState(c,i) {
    if (c.answers[i] == null) return c.pending[i] == null ? '' : 'unconfirmed';
    if (!c.set.step) return 'ans';
    return c.answers[i] === c.questions[i].answer ? 'ans right' : 'ans wrong';
  }
  function showQuickResult(c, userAction=false) {
    const q = c.questions[c.cur], chosen = c.answers[c.cur];
    $$('.cbt-runner .choice-btn').forEach(b=>{
      const i = Number(b.dataset.ci);
      b.setAttribute('aria-disabled','true');
      if (i === q.answer || i === chosen) b.classList.add(i === q.answer ? 'ok' : 'ng');
    });
    $('#cbt-check')?.remove();
    if (c.set.step) $('.exam-steps .btn:last-child').classList.add('btn-primary');
    const result = $('#quick-result');
    result.innerHTML = examExplanation(q,chosen);
    if (c.set.step) {
      const next = document.createElement('button');
      next.type = 'button';
      next.className = 'btn quick-next';
      next.textContent = c.cur < c.questions.length-1 ? '다음 문제 →' : '결과 보기';
      next.onclick = () => ($('#cbt-next') || $('#cbt-submit-inline')).click();
      result.querySelector('h3').append(next);
    }
    markAnswers(result);
    if (userAction) {
      result.focus({ preventScroll:true });
      const rect = result.getBoundingClientRect();
      if (rect.top + Math.min(300,innerHeight * .44) > innerHeight || rect.top < $('.exam-bar').getBoundingClientRect().bottom) {
        result.scrollIntoView({block:'start',behavior:'instant'});
      }
    }
  }

  function updateResponse(c,action='pick') {
    sync?.step(c,action);
    const selected = c.answers[c.cur] ?? c.pending[c.cur];
    const marked = Boolean(c.bookmarks[c.cur]);
    const flag = $('#cbt-bm');
    flag.classList.toggle('mark-on', marked);
    flag.setAttribute('aria-pressed', String(marked));
    flag.querySelector('span').textContent = marked ? '★' : '☆';
    $$('.cbt-runner .choice-btn').forEach(btn => {
      const chosen = Number(btn.dataset.ci) === selected;
      btn.classList.toggle('sel', chosen);
      btn.setAttribute('aria-pressed', String(chosen));
    });
    const cell = $('.omr-cell.cur');
    cell.classList.toggle('mark', marked);
    cell.classList.remove('ans','unconfirmed','right','wrong');
    const state = cellState(c,c.cur);
    if (state) cell.classList.add(...state.split(' '));
    cell.setAttribute('aria-label', answerLabel(c, c.cur));
    updateTally(c);
  }

  function updateTally(c) {
    const count = Object.keys(c.answers).length;
    const remaining = c.questions.length - count;
    const picked = c.answers[c.cur];
    const response = $('#current-pick');
    const label = c.pending[c.cur] != null ? `${c.pending[c.cur]+1}번 · 제출 전` : picked === undefined ? '미답' : c.set.basic
      ? (picked === c.questions[c.cur].answer ? '정답 ' : '오답 · 정답 ') + CIRC[c.questions[c.cur].answer]
      : `${picked + 1}번 선택`;
    if (response.textContent !== label) response.textContent = label;
    $('#remaining').textContent = `미답 ${remaining}`;
    $('#answer-tally').textContent = `답변 ${count} · 미답 ${remaining}`;
    $('#answer-progress').value = count;
    $('.exam-track').value = count;
    $('#flag-tally').textContent = `★ 검토 ${Object.values(c.bookmarks).filter(Boolean).length}`;
  }

  function submitCbt(review=false) {
    if (!ACTIVE_CBT || ACTIVE_CBT.submitted || ((ACTIVE_CBT.set.bank || ACTIVE_CBT.set.slot) && !examAccess.check())) return;
    window.removeEventListener('beforeunload', warnOnUnload);
    const c = ACTIVE_CBT;
    c.submitted = true;

    const total = c.questions.length;
    const correct = c.questions.filter((q, i) => c.answers[i] === q.answer).length;
    const blank = total - Object.keys(c.answers).length;
    c.result = { total, correct, blank, score: Math.round(correct * 100 / total) };
    c.onlyWrong = correct < total;
    if (!review) {
      sync?.finish(c);
      if (c.set.bank) engineer.record(c);
    }
    c.entry = ++resultSequence;
    // Browser history stores only an entry number.
    history.replaceState({ ...history.state, siResult: c.entry }, '');
    renderCbtResult();
    window.scrollTo(0, 0);
    $('#score-title').focus({ preventScroll: true });
  }

  // Use an existing heading in the continuous book. Older paper data still
  // resolves to its original section if the specific target is unavailable.
  function reviewLink(q, i) {
    const [id, chapter] = (q.reviewTarget || '').split('-');
    const target = getSection(id);
    const label = target && (chapter === 'notes'
      ? target.title + ' 핵심 포인트'
      : target.chapters[Number(chapter) - 1]?.label);
    const sec = label ? target : getSection(q.sectionId);
    if (!sec) return '';
    return `<a class="review-topic" data-review="${i}" href="${bookLink(sec, label ? chapter : null)}">
      ${esc(label || sec.title)} 본문 보기 <span aria-hidden="true">→</span>
    </a>`;
  }

  function renderCbtResult() {
    setActiveNav('cbt');
    const app = $('#app');
    const c = ACTIVE_CBT;
    const r = c.result;

    app.className = 'app-main exam-results';
    const reviewItems = c.questions
      .map((q, i) => ({ q, i, picked: c.answers[i], ok: c.answers[i] === q.answer,
        state: c.answers[i] === q.answer ? '정답' : c.answers[i] === undefined ? '미답' : '오답' }))
      .filter((x) => (!c.onlyWrong || !x.ok));

    app.innerHTML = `
      <header class="card-box exam-score">
        <h1 id="score-title" tabindex="-1">${esc(c.set.title)} · 채점 완료</h1>
        <div class="score-summary">
          <strong>${r.score}점</strong>
          <span>${r.correct} / ${r.total} 정답</span>
          <span>오답 ${r.total - r.correct - r.blank} · 미답 ${r.blank}</span>
          ${c.set.provisional ? '<span>가답안 기준</span>' : ''}
        </div>
        ${c.set.subject === LAW ? '<p class="exam-example">출제 당시 법령 기준입니다. 현행 규정과 다를 수 있습니다.</p>' : ''}
        ${c.set.bank ? engineer.summary(c, esc) : ''}
        <div class="result-actions">
          ${lessonActions(c.set.lesson)}
          <button type="button" class="btn" id="res-hub">모의고사 목록으로</button>
          ${examAccess.check() ? '<button type="button" class="btn" data-exam-lock>잠그기</button>' : ''}
          ${r.correct > 0 && r.correct < r.total ? `<button type="button" class="btn btn-primary" id="res-toggle-wrong">
            ${c.onlyWrong ? `전체 보기 (${r.total})` : `오답·미답 보기 (${r.total - r.correct})`}
          </button>` : ''}
        </div>
      </header>
      ${reviewItems.length > 1 ? `
        <details class="review-jump">
          <summary>문항별 결과로 이동</summary>
          <div>${reviewItems.map(({ q, i, state }) => `
            <button type="button" data-jump="${i}">${q.qnum}번 <span>${state}</span></button>`).join('')}
          </div>
        </details>` : ''}
      <div class="result-title">
        <h2>${c.onlyWrong ? '오답·미답 해설' : '전체 해설'} <span>${reviewItems.length}문항</span></h2>
      </div>
      <div>
        ${reviewItems.map(({ q, i, picked, ok, state }) => {
          return `
            <article class="q-card" data-review-item="${i}" data-exam-question="${q.id}" tabindex="-1" aria-label="${q.qnum}번 ${state}">
              <div class="q-meta">
                <span class="review-verdict"><strong>${q.qnum}번</strong>${picked === undefined ? '<span>미답</span>' : verdict(ok)}</span>
                ${c.bookmarks[i] ? '<strong class="review-flag">★ 검토 표시</strong>' : ''}
              </div>
              ${examQuestion(q, picked, true)}
              ${examExplanation(q, picked, true)}
              ${reviewLink(q, i)}
            </article>
          `;
        }).join('')}
      </div>
    `;
    observeExamMedia(app);

    penObserver.disconnect();
    markAnswers(app);
    $('.result-title').append(topBtn);
    $('.review-jump')?.addEventListener('click', e => {
      const jump = e.target.closest('[data-jump]');
      if (!jump) return;
      const card = $(`[data-review-item="${jump.dataset.jump}"]`);
      card.focus({ preventScroll: true });
      card.scrollIntoView({ block: 'start' });
    });
    $('#res-hub').addEventListener('click', () => {
      history.replaceState(null, '');
      renderCbtHub();
    });
    $('#res-toggle-wrong')?.addEventListener('click', () => {
      c.onlyWrong = !c.onlyWrong;
      c.review = null;
      renderCbtResult();
      $('#res-toggle-wrong').focus({ preventScroll: true });
    });
    $$('[data-review]', app).forEach(link => link.addEventListener('click', e => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      c.review = { question: link.dataset.review, expanded: $('.review-jump')?.open, offset: link.getBoundingClientRect().top };
    }));
  }

  function restoreCbtResult() {
    const review = ACTIVE_CBT.review;
    renderCbtResult();
    if (!review) return;
    if (review.expanded) $('.review-jump').open = true;
    const link = $(`[data-review="${review.question}"]`);
    if (!link) return;
    link.focus({ preventScroll: true });
    const offset = Math.max($('.topbar').offsetHeight + 8,
      Math.min(review.offset, innerHeight - link.offsetHeight - 12));
    window.scrollBy(0, link.getBoundingClientRect().top - offset);
  }

  // Keyboard shortcuts during Mock Exam Runner (1-4 answer, ArrowLeft/ArrowRight nav)
  document.addEventListener('keydown', (e) => {
    if (!ACTIVE_CBT || ACTIVE_CBT.submitted || !$('#exam-stem')) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (!e.target.closest('#exam-stem, .cbt-runner .choice-btn') || e.isComposing) return;
    if (['1', '2', '3', '4'].includes(e.key)) {
      chooseAnswer(ACTIVE_CBT,Number(e.key) - 1);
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
  // Remember the initiating link on the current entry, never in persistent storage.
  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const link = e.target.closest('a');
    if (!link) return;
    if (link.id === 'gps-home') homeQuery = '';
    searchJump = link.dataset.find ? { route:link.hash, key:link.dataset.find } : null;
    if (link.matches('.part-card-head, .section-link, .intro-topics a, .neighbors a, .lesson-dock a, .topic-link, #quick-start, #continue-last, #part-all, #part-quiz')) {
      history.replaceState({ ...history.state, siReturn: link.id }, '');
    }
  });

  function restoreStudyPosition() {
    const app = $('#app');
    const params = new URLSearchParams(location.hash.split('?')[1]);
    const targetId = history.state?.siReturn;
    let target = targetId && document.getElementById(targetId);
    // A link inside the reader's folded outline must be visible before refocusing it.
    const picker = target?.closest('.book-picker');
    if (picker) picker.open = true;
    if (!target && $('#toc-search', app)) {
      target = document.getElementById('unit-' + params.get('at'));
    }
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
    // Show the picker together with the heading on focused entry.
    if (target.matches('.book-section, .one-topic .tb-chapter')) return;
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
      // Keep the section's parent heading visible when it and the link fit together.
      const group = target.closest('.book-picker, .part-card');
      const room = innerHeight - parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) - 64;
      const showGroup = group && target.getBoundingClientRect().bottom - group.getBoundingClientRect().top < room;
      (showGroup ? group : target).scrollIntoView({ block: 'start', behavior: 'instant' });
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
    penObserver.disconnect();
    if (topBtn.parentNode !== document.body) document.body.append(topBtn);
    hideTooltip();
    window.scrollTo(0, 0);
    document.title = 'Study Island — 정보보안 통합 학습';
    const raw = (location.hash || '#/').replace(/^#\/?/, '');
    const [path, qs] = raw.split('?');
    const params = new URLSearchParams(qs || '');

    if (path === 'cbt') {
      if ((params.get('book') === '1' || lessonRef(params.get('basic')) || annualRef(params.get('annual'))) && !examAccess.check()) {
        showExamGate();
        return;
      }
      if (ACTIVE_CBT?.submitted && history.state?.siResult === ACTIVE_CBT.entry) restoreCbtResult();
      else renderCbtHub();
      return;
    }
    // Resolve old bookmarks into the reader without an extra Back step.
    const legacy = path.startsWith('sec/') && getSection(path.slice(4));
    if (legacy) {
      const tab = params.get('tab');
      const ch = params.get('ch');
      const isChapter = /^[1-9]\d*$/.test(ch) && Number(ch) <= legacy.chapters.length;
      const suffix = isChapter || ch === 'memo' || ch === 'notes' ? ch : null;
      let href = bookLink(legacy, suffix);
      if (tab === 'quiz') href = `#/part/${legacy.part}?tab=quiz`;
      if (tab === 'video') href = bookLink(legacy);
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
      const [curriculum, glossary, quizzes, examIds, source] = await Promise.all([
        fetch('./data/curriculum.json?v=4.5.4').then((r) => r.json()),
        fetch('./data/glossary.json?v=4.5.4').then((r) => r.json()),
        fetch('./data/section_quizzes.json?v=4.5.4').then((r) => r.json()),
        fetch('./data/exam-ids.json?v=4.5.4').then((r) => r.json()),
        fetch('./data/emphasis.json?v=4.5.4').then(r => r.ok ? r.json() : null).catch(() => null),
      ]);
      DB = { curriculum, glossary, quizzes, cbtSets: [], emphasis: indexEmphasis(source, examIds) };
      buildGlossaryMatcher(glossary);
      window.addEventListener('hashchange', route);
      route();
    } catch (err) {
      $('#app').innerHTML = `<div class="empty-box">학습 자료를 불러오지 못했습니다. 로컬 HTTP 서버로 열어주세요.<br><small>${esc(err.message)}</small></div>`;
    }
  }

  boot();
})();
