/* ==========================================================================
 * Study Island v2.6 — Clean Stateless Textbook & Mock Exam Engine
 * - Top Nav: 이론 학습 | 모의고사 (Zero DB / Progress / Wrong-note Bloat)
 * - Hierarchy: 전체(7 PART 긴 카드 + 직행 목록) → 단원(개념 학습 · 연습 문제)
 * - Mock Exam: Unified 모의고사 1회 ~ 9회 (Zero artificial splits)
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

  let DB = { curriculum: null, glossary: [], quizzes: {}, blanks: {}, cbtSets: [] };
  let GLOSSARY_MAP = new Map();
  let ACTIVE_CBT = null;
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

  // Tooltip (207 Glossary Terms)
  const tipEl = $('#si-tooltip');
  function hideTooltip() { if (tipEl) tipEl.hidden = true; }
  function showTooltip(anchor, title, body) {
    if (!tipEl) return;
    tipEl.innerHTML = (title ? `<div class="tt-title">${esc(title)}</div>` : '') + `<div>${esc(body)}</div>`;
    tipEl.hidden = false;
    const rect = anchor.getBoundingClientRect();
    const tw = tipEl.offsetWidth || 300;
    const th = tipEl.offsetHeight || 90;
    let left = rect.left;
    if (left + tw > window.innerWidth - 12) left = window.innerWidth - tw - 12;
    if (left < 12) left = 12;
    let top = rect.bottom + 8;
    if (top + th > window.innerHeight - 12) top = Math.max(12, rect.top - th - 8);
    tipEl.style.left = `${left}px`;
    tipEl.style.top = `${top}px`;
  }

  document.addEventListener('click', (e) => {
    const a = e.target.closest('.tip-anchor');
    if (a) {
      e.preventDefault();
      e.stopPropagation();
      showTooltip(a, a.dataset.ttTitle || '', a.dataset.ttBody || '');
      return;
    }
    if (!e.target.closest('#si-tooltip')) hideTooltip();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideTooltip(); });
  window.addEventListener('scroll', hideTooltip, { passive: true });

  // Theme & Font Size (UI preference only)
  let fontSize = Number(localStorage.getItem(FS_KEY)) || 15.5;
  function applyPrefs() {
    const savedTheme = localStorage.getItem(THEME_KEY) || 'dark';
    if (savedTheme === 'light') {
      document.documentElement.setAttribute('data-theme', 'light');
      $('#btn-theme').textContent = '다크';
    } else {
      document.documentElement.removeAttribute('data-theme');
      $('#btn-theme').textContent = '라이트';
    }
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
      location.hash = btn.dataset.route === 'home' ? '#/' : `#/${btn.dataset.route}`;
    });
  });

  function setActiveNav(routeKey) {
    $$('.nav-btn').forEach((b) => b.classList.toggle('on', b.dataset.route === routeKey));
  }

  function getPart(partId) {
    return DB.curriculum.parts.find((p) => p.id === Number(partId)) || DB.curriculum.parts[0];
  }
  function getSection(secId) {
    return DB.curriculum.sections.find((s) => s.id === secId) || DB.curriculum.sections[0];
  }

  function wireContent(container) {
    $$('mark, strong', container).forEach((el) => {
      if (el.classList.contains('tip-anchor')) return;
      const hit = GLOSSARY_MAP.get(el.textContent.trim().toLowerCase());
      if (hit) {
        el.classList.add('tip-anchor');
        el.setAttribute('tabindex', '0');
        el.dataset.ttTitle = hit.key;
        el.dataset.ttBody = hit.short;
      }
    });
    $$('table', container).forEach((tbl) => {
      if (tbl.parentElement?.classList.contains('table-wrap')) return;
      const w = document.createElement('div');
      w.className = 'table-wrap';
      tbl.parentNode.insertBefore(w, tbl);
      w.appendChild(tbl);
    });
    $$('svg.si-svg', container).forEach((svg) => {
      if (svg.parentElement?.classList.contains('tb-diagram')) return;
      const w = document.createElement('div');
      w.className = 'tb-diagram';
      svg.parentNode.insertBefore(w, svg);
      w.appendChild(svg);
    });
  }

  // =========================================================================
  // VIEW 1: HOME — 7 PART 긴 카드 + 직행 항목 리스트 (하위 세부목차 제거)
  // =========================================================================
  function renderHome(scrollToPartId = null) {
    stopCbtTimer();
    setActiveNav('home');
    const app = $('#app');
    app.className = 'app-main';

    app.innerHTML = `
      <section class="hero-strip">
        <div>
          <h1 class="hero-title">정보보안 통합 학습</h1>
          <p class="hero-sub">7개 중단원 · 43개 핵심 주제 · 클릭 한 번으로 바로 학습</p>
        </div>
        <input type="search" class="search-input" id="toc-search" placeholder="단원 · 용어 검색 (예: CIA, AES, Snort)" value="${esc(homeQuery)}">
      </section>
      <div id="home-body"></div>
    `;

    const searchEl = $('#toc-search');
    searchEl.addEventListener('input', () => {
      homeQuery = searchEl.value.trim();
      renderHomeBody();
    });
    renderHomeBody();

    if (scrollToPartId) {
      const target = $(`#part-${scrollToPartId}`, app);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  function getPartBullets(part, secs) {
    // 단일 섹션 PART(PART 1 정보보호 개요)는 핵심 장(CIA 등)을 직접 직행 목록으로 표시
    if (secs.length === 1) {
      const sec = secs[0];
      const chs = sec.chapters || [];
      if (chs.length > 1) {
        return chs.map((ch, idx) => ({
          label: idx === 0 && sec.id === 's01' ? 'CIA · 정보보호 3대 목표' : ch.heading,
          href: `#/sec/${sec.id}?ch=${idx + 1}`,
        }));
      }
    }
    return secs.map((s) => ({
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
            <span class="part-cnt">${items.length}개 항목</span>
          </div>
          <h2 class="part-name">${esc(part.title)}</h2>
        </a>
        <ul class="part-bullet-list">
          ${items.map((it) => `
            <li>
              <a class="part-bullet-link" href="${it.href}">
                <span class="part-dash" aria-hidden="true">-</span>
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
    const body = $('#home-body');
    if (!body) return;
    const q = homeQuery.toLowerCase();

    if (q) {
      const hits = DB.curriculum.sections.filter((s) => {
        const hay = (
          s.title + ' ' + s.subtopics.join(' ') + ' ' + s.definition + ' ' +
          (s.chapters || []).map((c) => c.heading + ' ' + c.bodyHtml).join(' ')
        ).toLowerCase();
        return hay.includes(q);
      });
      body.innerHTML = hits.length ? `
        <div style="font-size:13.5px;color:var(--ink-muted);margin-bottom:12px">검색 결과 <strong>${hits.length}</strong>개 단원</div>
        <div class="sec-grid">
          ${hits.map((s) => {
            const p = getPart(s.part);
            return `
              <a class="sec-card" href="#/sec/${s.id}">
                <div class="sec-card-num">${esc(p.code)} · ${esc(p.title)}</div>
                <h2 class="sec-card-title">${esc(s.title)}</h2>
                <p class="sec-card-def">${esc(s.definition)}</p>
              </a>
            `;
          }).join('')}
        </div>
      ` : `<div class="empty-box">검색어와 일치하는 단원이 없습니다.</div>`;
      return;
    }

    const leftParts = DB.curriculum.parts.filter((p) => p.id <= 4);
    const rightParts = DB.curriculum.parts.filter((p) => p.id >= 5);

    body.innerHTML = `
      <div class="part-columns">
        <div class="part-col">
          ${leftParts.map(renderPartCardHtml).join('')}
        </div>
        <div class="part-col">
          ${rightParts.map(renderPartCardHtml).join('')}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // VIEW 2: SECTION — 개념 학습 | 영상 학습 | 빈칸 학습 | 연습 문제 (1화면 1목적)
  // =========================================================================
  function renderSection(secId, activeTab = 'concept', jumpCh = null) {
    stopCbtTimer();
    setActiveNav('home');
    const sec = getSection(secId);
    const part = getPart(sec.part);
    const videos = sec.videos || [];
    const secBlanks = DB.blanks[sec.id] || [];
    const tab = activeTab === 'quiz'
      ? 'quiz'
      : (activeTab === 'blank' && secBlanks.length
        ? 'blank'
        : (activeTab === 'video' && videos.length ? 'video' : 'concept'));

    const idx = DB.curriculum.sections.findIndex((s) => s.id === sec.id);
    const prevSec = idx > 0 ? DB.curriculum.sections[idx - 1] : null;
    const nextSec = idx < DB.curriculum.sections.length - 1 ? DB.curriculum.sections[idx + 1] : null;
    const secQuizzes = DB.quizzes[sec.id] || [];

    const app = $('#app');
    app.className = 'app-main';

    const tabCnt = 2 + (videos.length ? 1 : 0) + (secBlanks.length ? 1 : 0);

    app.innerHTML = `
      <div class="gps-bar">
        <div class="gps-in">
          <button type="button" class="gps-back" id="gps-home">← 전체 단원</button>
          <div class="gps-crumb">
            <a href="#/">전체</a> ›
            <a href="#/part/${part.id}">${esc(part.code)} ${esc(part.title)}</a> ›
            <strong>${esc(sec.title)}</strong>
          </div>
        </div>
      </div>

      <div class="sec-hero">
        <div class="sec-eyebrow">${esc(part.code)} · ${esc(part.title)}</div>
        <h1 class="sec-h1">${esc(sec.title)}</h1>
      </div>

      <div class="stage-tabs cols-${tabCnt}" role="tablist">
        <button type="button" class="stage-tab ${tab === 'concept' ? 'on' : ''}" data-tab="concept">개념 학습</button>
        ${videos.length ? `<button type="button" class="stage-tab ${tab === 'video' ? 'on' : ''}" data-tab="video">영상 학습 (${videos.length})</button>` : ''}
        ${secBlanks.length ? `<button type="button" class="stage-tab ${tab === 'blank' ? 'on' : ''}" data-tab="blank">빈칸 학습 (${secBlanks.length})</button>` : ''}
        <button type="button" class="stage-tab ${tab === 'quiz' ? 'on' : ''}" data-tab="quiz">연습 문제 (${secQuizzes.length})</button>
      </div>

      <div id="stage-body"></div>

      <div class="sec-footer-nav">
        ${prevSec ? `<a class="btn" href="#/sec/${prevSec.id}">← ${esc(prevSec.title)}</a>` : '<span></span>'}
        ${nextSec ? `<a class="btn btn-primary" href="#/sec/${nextSec.id}">${esc(nextSec.title)} →</a>` : '<a class="btn btn-primary" href="#/cbt">모의고사 풀기 →</a>'}
      </div>
    `;

    $('#gps-home').addEventListener('click', () => { location.hash = '#/'; });
    $$('.stage-tab', app).forEach((t) => {
      t.addEventListener('click', () => {
        location.hash = `#/sec/${sec.id}?tab=${t.dataset.tab}`;
      });
    });

    const body = $('#stage-body');
    if (tab === 'concept') {
      renderConceptStage(sec, body);
      if (jumpCh) {
        const chEl = $(`#ch-${jumpCh}`, body);
        if (chEl) requestAnimationFrame(() => chEl.scrollIntoView({ behavior: 'smooth', block: 'start' }));
      }
    } else if (tab === 'video') {
      renderVideoStage(sec, videos, body);
    } else if (tab === 'blank') {
      renderBlankStage(sec, secBlanks, body);
    } else {
      renderQuizStage(sec, secQuizzes, body);
    }
  }

  function renderBlankStage(sec, rawBlanks, body) {
    if (!rawBlanks.length) {
      body.innerHTML = `<div class="empty-box">등록된 빈칸 문제가 없습니다.</div>`;
      return;
    }

    const PAGE_SIZE = 20;
    let items = rawBlanks.map((b, i) => ({ ...b, _id: i }));
    let mode = 'tap'; // 'tap' | 'type'
    let page = 0; // -1 means ALL
    let revealAll = false;
    const state = {}; // key `${_id}-${slot}` -> { ok, revealed, val }

    const normAns = (s) => String(s || '').toLowerCase().replace(/[\s\-_·.,()]/g, '');

    function countDone() {
      let total = 0;
      let done = 0;
      for (const it of items) {
        for (let k = 0; k < it.answers.length; k++) {
          total++;
          const st = state[`${it._id}-${k}`];
          if (st && (st.ok || st.revealed)) done++;
        }
      }
      return { done, total };
    }

    function draw() {
      const totalPages = Math.ceil(items.length / PAGE_SIZE);
      const slice = page === -1
        ? items
        : items.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
      const startNum = page === -1 ? 1 : page * PAGE_SIZE + 1;
      const { done, total } = countDone();

      body.innerHTML = `
        <div class="q-bar">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <button type="button" class="pill-btn ${mode === 'tap' ? 'on' : ''}" id="bl-mode-tap">클릭 암기</button>
            <button type="button" class="pill-btn ${mode === 'type' ? 'on' : ''}" id="bl-mode-type">직접 입력</button>
            <span style="font-size:13px;color:var(--ink-muted);margin-left:6px" id="bl-stat">총 ${items.length}문제 · 빈칸 ${done}/${total} 확인</span>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <button type="button" class="btn" id="bl-shuffle">순서 섞기</button>
            <button type="button" class="btn" id="bl-toggle-all">${revealAll ? '전체 가리기' : '전체 정답 보기'}</button>
          </div>
        </div>

        ${totalPages > 1 ? `
          <div class="bl-pages">
            ${Array.from({ length: totalPages }, (_, pi) => {
              const s = pi * PAGE_SIZE + 1;
              const e = Math.min((pi + 1) * PAGE_SIZE, items.length);
              return `<button type="button" class="pill-btn ${page === pi ? 'on' : ''}" data-pg="${pi}">${s}~${e}</button>`;
            }).join('')}
            <button type="button" class="pill-btn ${page === -1 ? 'on' : ''}" data-pg="-1">전체 (${items.length})</button>
          </div>
        ` : ''}

        <div class="bl-list">
          ${slice.map((it, idx) => {
            const num = startNum + idx;
            const rendered = esc(it.template).replace(/\{\{(\d+)\}\}/g, (_, kStr) => {
              const k = Number(kStr);
              const ans = it.answers[k] || '';
              const hint = (it.hints && it.hints[k]) || '';
              const key = `${it._id}-${k}`;
              const st = state[key] || {};
              const isOpen = revealAll || st.revealed || st.ok;

              if (mode === 'tap') {
                return `<button type="button" class="bl-slot ${isOpen ? 'open' : ''}" data-slot="${key}" title="클릭해서 정답 확인">${isOpen ? esc(ans) : '빈칸 확인'}</button>`;
              }
              if (isOpen) {
                return `<span class="bl-slot open">${esc(ans)}</span>`;
              }
              return `<input type="text" class="bl-input ${st.wrong ? 'ng' : ''}" data-in="${key}" data-ans="${esc(ans)}" placeholder="${esc(hint || '입력')}" value="${esc(st.val || '')}" autocomplete="off">`;
            });

            return `
              <article class="bl-card">
                <div class="bl-card-top">
                  <span class="bl-num">#${num}</span>
                  <span class="bl-lbl">${esc(it.label || sec.title)}</span>
                  ${mode === 'type' ? `<button type="button" class="bl-peek" data-peek="${it._id}">정답 보기</button>` : ''}
                </div>
                <p class="bl-text">${rendered}</p>
              </article>
            `;
          }).join('')}
        </div>

        <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:18px">
          <a class="btn" href="#/sec/${sec.id}?tab=concept">← 개념 학습</a>
          <a class="btn btn-primary" href="#/sec/${sec.id}?tab=quiz">연습 문제 풀기 →</a>
        </div>
      `;

      $('#bl-mode-tap', body).addEventListener('click', () => { mode = 'tap'; draw(); });
      $('#bl-mode-type', body).addEventListener('click', () => { mode = 'type'; draw(); });
      $('#bl-shuffle', body).addEventListener('click', () => {
        for (let i = items.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [items[i], items[j]] = [items[j], items[i]];
        }
        page = 0;
        revealAll = false;
        draw();
      });
      $('#bl-toggle-all', body).addEventListener('click', () => {
        revealAll = !revealAll;
        if (!revealAll) Object.keys(state).forEach((k) => { delete state[k]; });
        draw();
      });
      $$('[data-pg]', body).forEach((b) => {
        b.addEventListener('click', () => { page = Number(b.dataset.pg); draw(); });
      });

      $$('[data-slot]', body).forEach((btn) => {
        btn.addEventListener('click', () => {
          const key = btn.dataset.slot;
          const cur = state[key] || {};
          state[key] = { revealed: !(revealAll || cur.revealed) };
          revealAll = false;
          draw();
        });
      });

      $$('[data-in]', body).forEach((inp, inpIdx) => {
        const focusNext = () => {
          requestAnimationFrame(() => {
            const nextInp = $$('[data-in]', body)[inpIdx] || $('[data-in]', body);
            if (nextInp) nextInp.focus();
          });
        };
        const check = () => {
          const key = inp.dataset.in;
          const expected = inp.dataset.ans;
          const val = inp.value.trim();
          if (!val) return;
          if (normAns(val) === normAns(expected)) {
            state[key] = { ok: true, val };
            draw();
            focusNext();
          } else {
            state[key] = { wrong: true, val };
            inp.classList.add('ng');
          }
        };
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') check(); });
        inp.addEventListener('input', () => {
          const expected = inp.dataset.ans;
          if (normAns(inp.value) === normAns(expected)) {
            state[inp.dataset.in] = { ok: true, val: inp.value };
            draw();
            focusNext();
          }
        });
      });

      $$('[data-peek]', body).forEach((b) => {
        b.addEventListener('click', () => {
          const id = Number(b.dataset.peek);
          const it = items.find((x) => x._id === id);
          if (!it) return;
          for (let k = 0; k < it.answers.length; k++) {
            state[`${id}-${k}`] = { revealed: true };
          }
          draw();
        });
      });
    }

    draw();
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
        <div class="video-card">
          <div class="video-head">
            <div>
              <div class="video-eyebrow">핵심 요약 영상 ${videos.length > 1 ? `${curIdx + 1} / ${videos.length}` : ''}</div>
              <h2 class="video-title">${esc(v.title)}</h2>
            </div>
            <span class="part-cnt">${esc(v.duration)}</span>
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
                    <div class="video-item-dur">${esc(item.duration)}${i === curIdx ? ' · 재생 중' : ''}</div>
                  </div>
                </button>
              `).join('')}
            </div>
          </div>
        ` : ''}

        <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:18px">
          <a class="btn" href="#/sec/${sec.id}?tab=concept">← 개념 학습 보기</a>
          <a class="btn btn-primary" href="#/sec/${sec.id}?tab=quiz">연습 문제 풀기 →</a>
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
        });
      });
    }

    draw();
  }

  function renderConceptStage(sec, body) {
    const chapters = sec.chapters || [];
    const checks = sec.checks || [];
    const simTerms = sec.similarTerms || [];

    const chaptersHtml = chapters.map((ch, ci) => `
      <section class="tb-chapter" id="ch-${ci + 1}">
        <div class="tb-ch-hd">
          <span class="tb-ch-num">${esc(ch.num || String(ci + 1))}</span>
          <h2 class="tb-ch-title">${esc(ch.heading)}</h2>
        </div>
        ${ch.story && ch.story.body ? `
          <div class="tb-story">
            <div class="tb-story-hd">보안이야기 · ${esc(ch.story.title || '쉬운 비유')}</div>
            <div class="tb-story-body">${esc(ch.story.body)}</div>
          </div>
        ` : ''}
        <div class="tb-ch-body">${ch.bodyHtml || ''}</div>
        ${ch.diagramSvg ? `<div class="tb-diagram">${ch.diagramSvg}</div>` : ''}
      </section>
    `).join('');

    body.innerHTML = `
      <div class="tb-layout">
        <div class="tb-main">
          <div class="card-box def-box">
            <div class="box-hd">핵심 정의</div>
            <div style="line-height:1.82">${esc(sec.definition)}</div>
          </div>

          ${chaptersHtml}

          <div class="card-box memo-box">
            <div class="box-hd">이건 외우자 !</div>
            ${sec.memoTables && sec.memoTables.length ? sec.memoTables.map((t) => `
              <div class="memo-tbl-block">
                ${t.caption ? `<div class="memo-tbl-cap">${esc(t.caption)}</div>` : ''}
                <table class="memo-tbl">
                  <thead>
                    <tr>${(t.headers || []).map((h) => `<th>${esc(h)}</th>`).join('')}</tr>
                  </thead>
                  <tbody>
                    ${(t.rows || []).map((row) => `
                      <tr>${row.map((cell, ci) => `<td>${ci === 0 ? `<strong>${esc(cell)}</strong>` : esc(cell)}</td>`).join('')}</tr>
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
                ${sec.cautions.map((c) => `<li>${esc(c)}</li>`).join('')}
              </ul>
            </div>
          ` : ''}

          <div style="display:flex;justify-content:flex-end;margin-top:16px">
            <a class="btn btn-primary" href="#/sec/${sec.id}?tab=quiz">연습 문제 풀기 →</a>
          </div>
        </div>

        <aside class="tb-aside" aria-label="교과서 보조 노트">
          ${sec.mentor ? `
            <div class="aside-card mentor">
              <div class="aside-hd">학습 멘토</div>
              <div>${esc(sec.mentor)}</div>
            </div>
          ` : ''}
          ${checks.length ? `
            <div class="aside-card checks">
              <div class="aside-hd">중요 Check!</div>
              <ul class="clean-list" style="gap:7px">
                ${checks.map((c) => `<li>${esc(c)}</li>`).join('')}
              </ul>
            </div>
          ` : ''}
          ${simTerms.length ? `
            <div class="aside-card">
              <div class="aside-hd" style="color:var(--def-hd)">유사 용어 정리</div>
              <div class="aside-terms">
                ${simTerms.map(([k, v]) => `
                  <div>
                    <div class="aside-term-k">${esc(k)}</div>
                    <div class="aside-term-v">${esc(v)}</div>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}
        </aside>
      </div>
    `;

    $$('[data-jump]', body).forEach((a) => {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        const target = $(`#${a.dataset.jump}`, body);
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
    wireContent(body);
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
        <div id="sq-stat" style="font-weight:700;color:var(--ink-strong)">총 ${quizzes.length}문제 · 선택 즉시 정답과 해설이 표시됩니다.</div>
        <button type="button" class="btn" id="sq-reset">다시 풀기</button>
      </div>
      <div>
        ${quizzes.map((q, qi) => `
          <article class="q-card" data-qi="${qi}">
            <div class="q-meta">
              <span>문제 ${qi + 1} / ${quizzes.length}</span>
              <span id="qs-${qi}"></span>
            </div>
            <p class="q-stem">${esc(q.stem)}</p>
            <div class="choices">
              ${q.choices.map((c, ci) => `
                <button type="button" class="choice-btn" data-qi="${qi}" data-ci="${ci}">
                  <span class="c-num">${ci + 1}</span>
                  <span>${esc(c)}</span>
                </button>
              `).join('')}
            </div>
            <div class="q-exp" id="qe-${qi}" hidden>
              <strong>정답: ${CIRC[q.answer]}</strong><br>${esc(q.exp || '개념 학습 탭에서 관련 내용을 확인해 보세요.')}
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

    $('#sq-reset').addEventListener('click', () => renderQuizStage(sec, quizzes, body));
  }

  // =========================================================================
  // VIEW 4: 모의고사 — 단일화된 모의고사 1회 ~ 9회 목록 + OMR 응시
  // =========================================================================
  function stopCbtTimer() {
    if (CBT_TIMER) { clearInterval(CBT_TIMER); CBT_TIMER = null; }
  }

  function renderCbtHub() {
    stopCbtTimer();
    ACTIVE_CBT = null;
    setActiveNav('cbt');
    const app = $('#app');
    app.className = 'app-main';

    const totalQ = DB.cbtSets.reduce((acc, s) => acc + s.questions.length, 0);

    app.innerHTML = `
      <section class="hero-strip">
        <div>
          <h1 class="hero-title">모의고사</h1>
          <p class="hero-sub">총 ${DB.cbtSets.length}회 · ${totalQ}문제 · 타이머 · OMR 답안판 · 즉시 채점 및 관련 단원 복습</p>
        </div>
      </section>

      <div class="cbt-grid">
        ${DB.cbtSets.map((s, idx) => `
          <article class="cbt-card">
            <div style="font-size:12px;font-weight:700;color:var(--accent)">${s.questions.length}문제 · ${s.timeMinutes}분</div>
            <h3>모의고사 ${idx + 1}회</h3>
            <p>5과목 × 20문제 균등 · 전 문제 해설 포함</p>
            <div style="margin-top:auto;padding-top:6px">
              <button type="button" class="btn btn-primary" style="width:100%" data-start-idx="${idx}">응시 시작</button>
            </div>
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
      submitted: false,
      result: null,
    };
    CBT_TIMER = setInterval(() => {
      if (!ACTIVE_CBT || ACTIVE_CBT.submitted) return;
      ACTIVE_CBT.remainingSec -= 1;
      const tEl = $('#cbt-timer');
      if (tEl) tEl.textContent = formatTime(ACTIVE_CBT.remainingSec);
      if (ACTIVE_CBT.remainingSec <= 0) submitCbt();
    }, 1000);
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
    app.className = 'app-main';
    const c = ACTIVE_CBT;
    const q = c.questions[c.cur];
    const sel = c.answers[c.cur];
    const answeredCnt = Object.keys(c.answers).length;

    app.innerHTML = `
      <div class="hero-strip" style="padding:14px 18px">
        <div>
          <div style="font-size:13px;color:var(--accent);font-weight:800">${esc(c.title)}</div>
          <div style="font-size:13.5px;color:var(--ink-muted)">진행 ${answeredCnt} / ${c.questions.length}문제</div>
        </div>
        <button type="button" class="btn" id="cbt-exit">목록으로</button>
      </div>

      <div class="cbt-runner">
        <div>
          <article class="q-card">
            <div class="q-meta">
              <span><strong>${c.cur + 1}번</strong> / ${c.questions.length}</span>
              <button type="button" class="flag-btn ${c.bookmarks[c.cur] ? 'mark-on' : ''}" id="cbt-bm">검토 표시 ★</button>
            </div>
            <p class="q-stem">${esc(q.stem)}</p>
            <div class="choices">
              ${q.choices.map((ch, ci) => `
                <button type="button" class="choice-btn ${sel === ci ? 'sel' : ''}" data-ci="${ci}">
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
          <div class="omr-timer" id="cbt-timer">${formatTime(c.remainingSec)}</div>
          <div style="font-size:12.5px;color:var(--ink-muted);margin-bottom:8px;display:flex;justify-content:space-between">
            <span>OMR 답안판</span>
            <span>${answeredCnt}/${c.questions.length}</span>
          </div>
          <div class="omr-grid">
            ${c.questions.map((_, i) => `
              <button type="button" class="omr-cell ${i === c.cur ? 'cur' : ''} ${c.answers[i] !== undefined ? 'ans' : ''} ${c.bookmarks[i] ? 'mark' : ''}" data-go="${i}">${i + 1}</button>
            `).join('')}
          </div>
          <button type="button" class="btn btn-primary" style="width:100%" id="cbt-submit">채점 및 제출</button>
        </aside>
      </div>
    `;

    $('#cbt-exit').addEventListener('click', () => {
      if (confirm('진행 중인 모의고사를 종료하고 목록으로 돌아갈까요?')) renderCbtHub();
    });
    $('#cbt-bm').addEventListener('click', () => { c.bookmarks[c.cur] = !c.bookmarks[c.cur]; renderCbtRunner(); });
    $$('.choice-btn', app).forEach((b) => {
      b.addEventListener('click', () => { c.answers[c.cur] = Number(b.dataset.ci); renderCbtRunner(); });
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
    renderCbtResult();
  }

  let cbtOnlyWrong = true;
  function renderCbtResult() {
    const app = $('#app');
    app.className = 'app-main';
    const c = ACTIVE_CBT;
    const r = c.result;

    const reviewItems = c.questions
      .map((q, i) => ({ q, i, picked: c.answers[i], ok: c.answers[i] === q.answer }))
      .filter((x) => (!cbtOnlyWrong || !x.ok));

    app.innerHTML = `
      <div class="card-box" style="border-left:4px solid ${r.passed ? 'var(--ok-ink)' : 'var(--ng-ink)'}">
        <div style="font-size:12.5px;color:var(--ink-muted);font-weight:700">${esc(c.title)} · 채점 완료</div>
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
              <div style="display:flex;justify-content:space-between;font-size:13.5px">
                <span><strong>${esc(s.name)}</strong> (${s.correct}/${s.total})</span>
                <span style="font-weight:800;color:${s.score < 40 ? 'var(--ng-ink)' : 'var(--ok-ink)'}">${s.score}점</span>
              </div>
              <div class="prog-track"><div class="prog-fill ${s.score < 40 ? 'ng' : 'ok'}" style="width:${s.score}%"></div></div>
            </div>
          `).join('')}
        </div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:18px">
          <button type="button" class="btn btn-primary" id="res-hub">모의고사 목록으로</button>
          <button type="button" class="pill-btn ${cbtOnlyWrong ? 'on' : ''}" id="res-toggle-wrong" style="margin-left:auto">
            ${cbtOnlyWrong ? `오답만 보기 (${r.total - r.correct})` : `전체 보기 (${r.total})`}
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
                <a class="btn" style="height:26px;font-size:12px;padding:0 10px" href="#/sec/${sec.id}">${esc(sec.title)} 복습 →</a>
              </div>
              <p class="q-stem">${esc(q.stem)}</p>
              <div class="choices">
                ${q.choices.map((ch, ci) => `
                  <div class="choice-btn ${ci === q.answer ? 'ok' : (ci === picked && !ok ? 'ng' : '')}" style="cursor:default">
                    <span class="c-num">${ci + 1}</span>
                    <span>${esc(ch)}</span>
                  </div>
                `).join('')}
              </div>
              ${q.exp ? `<div class="q-exp"><strong>해설:</strong> ${esc(q.exp)}</div>` : ''}
            </article>
          `;
        }).join('') : `<div class="empty-box">모든 문제를 맞혔습니다!</div>`}
      </div>
    `;

    $('#res-hub').addEventListener('click', () => renderCbtHub());
    $('#res-toggle-wrong').addEventListener('click', () => { cbtOnlyWrong = !cbtOnlyWrong; renderCbtResult(); });
  }

  // Keyboard shortcuts during Mock Exam Runner (1-4 answer, ArrowLeft/ArrowRight nav)
  document.addEventListener('keydown', (e) => {
    if (!ACTIVE_CBT || ACTIVE_CBT.submitted) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (['1', '2', '3', '4'].includes(e.key)) {
      ACTIVE_CBT.answers[ACTIVE_CBT.cur] = Number(e.key) - 1;
      renderCbtRunner();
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
  topBtn.className = 'scroll-top-btn';
  topBtn.setAttribute('aria-label', '맨 위로 이동');
  topBtn.title = '맨 위로';
  topBtn.textContent = '↑';
  document.body.appendChild(topBtn);
  topBtn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  window.addEventListener('scroll', () => {
    topBtn.classList.toggle('show', window.scrollY > 480);
  }, { passive: true });

  // =========================================================================
  // ROUTER & BOOTSTRAP
  // =========================================================================
  function route() {
    hideTooltip();
    window.scrollTo(0, 0);
    const raw = (location.hash || '#/').replace(/^#\/?/, '');
    const [path, qs] = raw.split('?');
    const params = new URLSearchParams(qs || '');

    if (!path) { renderHome(); return; }
    if (path.startsWith('part/')) { renderHome(path.slice(5)); return; }
    if (path.startsWith('sec/')) { renderSection(path.slice(4), params.get('tab') || 'concept', params.get('ch')); return; }
    if (path === 'cbt') { renderCbtHub(); return; }
    renderHome();
  }

  async function boot() {
    applyPrefs();
    try {
      const [curriculum, glossary, quizzes, blanks, cbtSets] = await Promise.all([
        fetch('./data/curriculum.json').then((r) => r.json()),
        fetch('./data/glossary.json').then((r) => r.json()),
        fetch('./data/section_quizzes.json').then((r) => r.json()),
        fetch('./data/section_blanks.json').then((r) => r.json()),
        fetch('./data/cbt_sets.json').then((r) => r.json()),
      ]);
      DB = { curriculum, glossary, quizzes, blanks, cbtSets };
      GLOSSARY_MAP = new Map();
      for (const t of glossary) {
        GLOSSARY_MAP.set(t.key.toLowerCase(), t);
        for (const al of t.aliases || []) GLOSSARY_MAP.set(al.toLowerCase(), t);
      }
      window.addEventListener('hashchange', route);
      route();
    } catch (err) {
      $('#app').innerHTML = `<div class="empty-box">학습 자료를 불러오지 못했습니다. 로컬 HTTP 서버로 열어주세요.<br><small>${esc(err.message)}</small></div>`;
    }
  }

  boot();
})();
