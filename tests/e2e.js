// study-island 전수 E2E — 실제 vercel.json 헤더(CSP·HSTS)·cleanUrls·trailingSlash 를 적용한 로컬 서버 대상
//
//   node tests/serve.js 8765 &
//   python3 scripts/build_fused.py --dry-run --report /tmp/si-report.json
//   node tests/e2e.js http://127.0.0.1:8765 tests/screenshots /tmp/si-report.json
//
// 뷰포트 1366 / 375 각각: 4경로(/, /overview/, /netsec/, /db/) × 다크/라이트, 스위처·로고 이동,
// '풀이:표시' 토글, 암기모드 857 빈칸, 퀴즈 74, 실전 260, 2024 정답 20/20, #mode 760px,
// CSP 위반·콘솔/JS 오류·HTTP 4xx/5xx·가로 넘침 0건.
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright-core');

const [, , BASE, SHOTS, REPORT] = process.argv;
if (!BASE || !SHOTS || !REPORT) { console.error('usage: node e2e.js <BASE> <SHOTS_DIR> <BUILD_REPORT_JSON>'); process.exit(2); }
const R = JSON.parse(fs.readFileSync(REPORT, 'utf8'));
fs.mkdirSync(SHOTS, { recursive: true });
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PATHS = ['/', '/overview/', '/netsec/', '/db/'];
const CH = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'];
const BG = { dark: 'rgb(17, 19, 24)', light: 'rgb(247, 246, 242)' };
const ANS24 = { '2024-01': 3, '2024-02': 2, '2024-03': 2, '2024-04': 2, '2024-05': 4, '2024-06': 1, '2024-07': 3, '2024-08': 1, '2024-09': 3, '2024-10': 4,
  '2024-11': 4, '2024-12': 1, '2024-13': 2, '2024-14': 3, '2024-15': 3, '2024-16': 2, '2024-17': 4, '2024-18': 2, '2024-19': 3, '2024-20': 2 };

let total = 0, failed = 0;
const ok = (c, m) => { total++; if (!c) failed++; console.log((c ? '  OK   ' : '  FAIL ') + m); };
const slug = p => (p === '/' ? 'index' : p.replace(/\//g, ''));

async function run(vp, ctxOpts) {
  const W = ctxOpts.viewport.width, mobile = !!ctxOpts.isMobile;
  console.log(`\n=================== ${vp} (${W}px) ===================`);
  const b = await chromium.launch({ executablePath: CHROME });
  const ctx = await b.newContext(ctxOpts);
  // CSP 위반 이벤트를 문서 생성 시점부터 수집
  await ctx.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', e => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));
  });
  const p = await ctx.newPage();
  const errs = [], http = [], cspAll = [];
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  p.on('requestfailed', r => errs.push('requestfailed: ' + r.url() + ' ' + (r.failure() || {}).errorText));
  p.on('response', r => { if (r.status() >= 400) http.push(r.status() + ' ' + r.url()); });
  const collectCsp = async () => { try { cspAll.push(...await p.evaluate(() => window.__csp || [])); } catch (e) {} };
  const go = async url => { await collectCsp(); const r = await p.goto(BASE + url, { waitUntil: 'networkidle' }); return r; };
  const overflow = async label => { const o = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); ok(o[0] <= o[1], `가로 넘침 없음 @${label} (${o[0]}/${o[1]})`); };
  // 테마 CSS 의 color/background 트랜지션(0.12~0.2s)이 끝난 뒤 계산값을 읽는다
  const settle = () => p.waitForFunction(() => document.getAnimations().every(a => a.playState !== 'running'), null, { timeout: 5000 });
  const shot = async name => p.screenshot({ path: path.join(SHOTS, `${vp}-${name}.png`) });
  const pageState = () => p.evaluate(() => ({
    theme: document.documentElement.getAttribute('data-theme'),
    bg: getComputedStyle(document.body).backgroundColor,
    meta: (document.querySelector('meta[name="theme-color"]') || {}).content,
    btn: !!document.getElementById('si-theme-toggle'),
    brand: new URL(document.querySelector('#subj-bar .sb-brand').href).pathname,
    tabs: [...document.querySelectorAll('#subj-bar .sb-item')].map(a => [new URL(a.href).pathname, a.className]),
    pret: document.fonts.check("16px 'Pretendard Variable'"),
    font: getComputedStyle(document.body).fontFamily.split(',')[0],
    stored: localStorage.getItem('si_theme'),
  }));

  // ---------- A. 4경로 × 다크/라이트
  for (const theme of ['dark', 'light']) {
    console.log(`--- [${theme}] 4경로`);
    if (theme === 'light') {
      await go('/');
      await p.click('#si-theme-toggle'); await settle();
      const t = await pageState();
      ok(t.theme === 'light' && t.stored === 'light' && t.bg === BG.light && t.meta === '#f7f6f2',
        `테마 토글 → 라이트 (data-theme ${t.theme}, si_theme=${t.stored}, theme-color ${t.meta})`);
    }
    for (const u of PATHS) {
      const resp = await go(u);
      await p.evaluate(() => document.fonts.ready);
      const s = await pageState();
      const finalPath = new URL(p.url()).pathname;
      ok(resp.status() === 200 && !!resp.headers()['content-security-policy'],
        `${u} → ${finalPath} 200 · CSP 헤더`);
      ok(s.theme === theme && s.bg === BG[theme] && s.btn, `${u} 테마 ${s.theme} (배경 ${s.bg}) · 토글 버튼`);
      ok(s.pret && /Pretendard/.test(s.font), `${u} Pretendard 로드 (${s.font})`);
      const tabsOk = s.brand === '/overview/' && s.tabs.map(x => x[0]).join(',') === '/,/netsec/,/db/'
        && s.tabs[1][1].includes('off') && s.tabs[2][1].includes('off');
      ok(tabsOk, `${u} 스위처: 로고→${s.brand} · 탭 ${s.tabs.map(x => x[0]).join(' ')}`);
      await overflow(`${u} ${theme}`);
      await shot(`${theme}-${slug(u)}`);
    }
    if (theme === 'light') {
      await go('/overview/');
      await p.click('#si-theme-toggle'); await settle();
      const t = await pageState();
      ok(t.theme === 'dark' && t.stored === 'dark' && t.bg === BG.dark, '서브페이지(overview)에서 다크로 복귀 · 저장');
      await go('/db/');
      ok((await pageState()).theme === 'dark', '다른 페이지 이동 후에도 다크 유지');
    }
  }

  // ---------- B. 내비게이션 (클릭 이동)
  console.log('--- 내비게이션');
  await go('/');
  await Promise.all([p.waitForURL(/\/overview$/), p.click('#subj-bar .sb-brand')]);
  ok(/STUDY-ISLAND · OVERVIEW/.test(await p.textContent('.ov-kicker')), `로고 클릭 → ${new URL(p.url()).pathname} (3과목 학습 현황)`);
  await Promise.all([p.waitForURL(/\/netsec$/), p.click('#subj-bar .sb-item[href$="netsec/"]')]);
  ok((await p.textContent('h1')).includes('시스템네트워크보안'), `netsec 탭 → ${new URL(p.url()).pathname} (준비 중 안내)`);
  await Promise.all([p.waitForURL(/\/db$/), p.click('#subj-bar .sb-item[href$="db/"]')]);
  ok((await p.textContent('h1')).includes('데이터베이스론'), `db 탭 → ${new URL(p.url()).pathname} (준비 중 안내)`);
  await Promise.all([p.waitForURL(u => new URL(u).pathname === '/'), p.click('#subj-bar .sb-item:first-child')]);
  ok(await p.evaluate(() => document.body.classList.contains('v-toc')), '정보보호 탭 → / (목차 0클릭 진입)');
  for (const u of ['/netsec/', '/db/']) {
    await go(u);
    const links = await p.evaluate(() => [...document.querySelectorAll('main a')].map(a => new URL(a.href).pathname));
    for (const l of links) { const r = await p.request.get(BASE + l); ok(r.status() === 200, `${u} 본문 링크 ${l} → ${r.status()}`); }
  }

  // ---------- C. 정보보호론 본문 (다크)
  console.log('--- 3단 융합 · 풀이 토글');
  await go('/');
  const s = await p.evaluate(() => ({
    fused: document.querySelectorAll('.sec > .fused').length, ez: document.querySelectorAll('.ez').length,
    def: document.querySelectorAll('.fused > .fz.def').length, body: document.querySelectorAll('.fused > .fz.body > .cols').length,
    tip: document.querySelectorAll('.fused > .fz.tip').length, ex: document.querySelectorAll('.fused .ex').length,
    marks: document.querySelectorAll('mark').length,
  }));
  ok(s.fused === 53 && s.def === 53 && s.body === 53 && s.ez === 0, `3단 융합 53 (정의 ${s.def} · 내용 ${s.body}) · .ez ${s.ez}`);
  ok(s.tip === R.tip_sections.length && s.ex === R.ex_count && s.marks === 857, `Tip ${s.tip} · .ex ${s.ex} · 빈칸 ${s.marks}`);
  await go('/#p1-1'); await p.waitForFunction(() => document.body.classList.contains('v-rd'));
  const exVis = () => p.evaluate(() => [...document.querySelectorAll('.sec.on .ex')].filter(e => e.getClientRects().length).length);
  const lbl = () => p.textContent('#ezb');
  const e0 = await exVis(), l0 = await lbl();
  await p.click('#ezb'); const e1 = await exVis(), l1 = await lbl();
  const defShown = await p.evaluate(() => !!document.querySelector('.sec.on .fz.def').getClientRects().length);
  await p.click('#ezb'); const e2 = await exVis(), l2 = await lbl();
  ok(l0 === '풀이:표시' && e0 > 0 && l1 === '풀이:숨김' && e1 === 0 && defShown && l2 === '풀이:표시' && e2 === e0,
    `'풀이:표시' 토글: ${l0}(.ex ${e0}) → ${l1}(.ex ${e1}, 정의 유지) → ${l2}(.ex ${e2})`);
  await shot('dark-study-p1-1');

  // #mode 760px
  const modeAt = async w => { await p.setViewportSize({ width: w, height: ctxOpts.viewport.height }); await p.waitForTimeout(40);
    return p.evaluate(() => getComputedStyle(document.getElementById('mode')).display !== 'none'); };
  if (mobile) ok(!(await modeAt(W)), `#mode @${W}px 숨김`);
  else {
    const [a, c, d] = [await modeAt(W), await modeAt(761), await modeAt(760)];
    ok(a && c && !d, `#mode @${W} 표시 · 761 표시 · 760 숨김`);
    await modeAt(W);
  }

  console.log('--- 암기모드 857 빈칸');
  let hidden = 0, revealed = 0, totalMarks = 0;
  for (const c of CH) {
    await go('/#study-' + c); await p.waitForFunction(() => document.body.classList.contains('v-rd'));
    if (!(await p.evaluate(() => document.body.classList.contains('quiz')))) await p.click('#qz');
    await settle();
    const r = await p.evaluate(() => {
      const ms = [...document.querySelectorAll('.sec.on mark')];
      const hid = ms.filter(m => getComputedStyle(m).color === 'rgba(0, 0, 0, 0)').length;
      document.getElementById('rev-all').click();
      return [ms.length, hid, ms.filter(m => m.classList.contains('rev')).length];
    });
    totalMarks += r[0]; hidden += r[1]; revealed += r[2];
    if (mobile) await overflow('학습 ' + c);
    if (c === 'p2') await shot('dark-study-p2-cloze');
  }
  await p.click('#qz');
  ok(totalMarks === 857 && hidden === 857 && revealed === 857, `암기모드: 빈칸 ${totalMarks} · 가려짐 ${hidden} · 전체 열기 ${revealed}`);

  console.log('--- 퀴즈 74 · 실전 260 · 2024');
  const data = await p.evaluate(() => {
    const t = [...document.scripts].find(s => s.textContent.includes('const EXAMS = ')).textContent;
    const g = n => { const k = 'const ' + n + ' = ', a = t.indexOf(k) + k.length; return JSON.parse(t.slice(a, t.indexOf(';\n', a))); };
    return { Q: g('QUIZZES'), E: g('EXAMS') };
  });
  let qCards = 0, qOk = 0, eCards = 0, eOk = 0, ok24 = 0, ans24 = 0, imgN = 0, imgOk = 0;
  for (const [kind, store] of [['quiz', data.Q], ['exam', data.E]]) {
    for (const c of CH) {
      await go(`/#${kind}-${c}`); await p.waitForSelector('.qcard');
      const r = await p.evaluate(({ items, ANS24 }) => {
        let a24 = 0;
        for (const it of items) {
          const btn = document.querySelector(`#qc-${CSS.escape(it.id)} .qch[data-cno="${it.answer}"]`);
          if (btn) btn.click();
          if (ANS24[it.id] !== undefined && ANS24[it.id] === it.answer) a24++;
        }
        const cards = [...document.querySelectorAll('.qcard')];
        const im = [...document.querySelectorAll('.qimg img')];
        return { n: cards.length, ok: cards.filter(x => x.classList.contains('ok')).length,
          imgN: im.length, imgOk: im.filter(i => i.complete && i.naturalWidth > 0).length,
          ok24: cards.filter(x => x.id.startsWith('qc-2024-') && x.classList.contains('ok')).length, a24 };
      }, { items: store[c], ANS24 });
      if (kind === 'quiz') { qCards += r.n; qOk += r.ok; } else { eCards += r.n; eOk += r.ok; ok24 += r.ok24; ans24 += r.a24; imgN += r.imgN; imgOk += r.imgOk; }
      if (mobile) await overflow(`${kind} ${c}`);
      if (kind === 'exam' && c === 'p2') await shot('dark-exam-p2');
      if (kind === 'quiz' && c === 'p1') await shot('dark-quiz-p1');
    }
  }
  ok(qCards === 74 && qOk === 74, `퀴즈 ${qCards}문항 렌더 · 정답 채점 ${qOk}/74`);
  ok(eCards === 260 && eOk === 260, `실전 ${eCards}문항 렌더 · 정답 채점 ${eOk}/260`);
  ok(ans24 === 20 && ok24 === 20, `2024 정답 ${ans24}/20 데이터 일치 · UI 채점 ${ok24}/20`);
  ok(imgN === 5 && imgOk === 5, `기출 그림(data: PNG, CSP img-src data:) 로드 ${imgOk}/${imgN}`);

  // 라이트 본문 스크린샷 (학습·실전)
  await go('/#p1-1'); await p.click('#si-theme-toggle'); await settle(); await shot('light-study-p1-1');
  await go('/#exam-p2'); await p.waitForSelector('.qcard'); await settle(); await shot('light-exam-p2');
  await go('/#study-p2'); await p.waitForFunction(() => document.body.classList.contains('v-rd'));
  await p.click('#qz'); await settle(); await shot('light-study-p2-cloze'); await p.click('#qz');
  await p.click('#si-theme-toggle');

  // ---------- D. CSP 양성 대조 + 오류 집계
  const blocked = await p.evaluate(() => new Promise(res => {
    document.addEventListener('securitypolicyviolation', e => res(e.violatedDirective), { once: true });
    const i = new Image(); i.src = 'https://example.com/x.png'; setTimeout(() => res(null), 2000);
  }));
  ok(blocked && blocked.startsWith('img-src'), `CSP 실제 차단 동작 (대조군: 외부 이미지 → ${blocked})`);
  await collectCsp();
  const cspReal = cspAll.filter(x => !x.includes('example.com'));
  const errReal = errs.filter(x => !x.includes('example.com'));
  ok(cspReal.length === 0, 'CSP 위반 0건' + (cspReal.length ? ' — ' + cspReal.slice(0, 3).join(' | ') : ''));
  ok(errReal.length === 0, '콘솔/JS/요청 실패 0건' + (errReal.length ? ' — ' + errReal.slice(0, 3).join(' | ') : ''));
  ok(http.length === 0, 'HTTP 4xx/5xx 0건' + (http.length ? ' — ' + http.slice(0, 3).join(' | ') : ''));
  await b.close();
}

(async () => {
  await run('desktop', { viewport: { width: 1366, height: 860 } });
  await run('mobile', { viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  console.log(`\n${total - failed}/${total} passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
