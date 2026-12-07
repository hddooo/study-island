// study-island 전수 E2E — 실제 vercel.json 헤더(CSP·HSTS)·cleanUrls·trailingSlash 를 적용한 로컬 서버 대상
//
//   node tests/serve.js 8765 &
//   python3 scripts/build_fused.py --dry-run --report /tmp/si-report.json
//   node tests/e2e.js http://127.0.0.1:8765 tests/screenshots /tmp/si-report.json
//
// 뷰포트 1366 / 375 각각: 4경로(/, /overview/, /netsec/, /db/) 다크 단일 테마, 스위처·로고 이동,
// overview(진도율·이어서 학습하기·단원 바로가기), 풀이 툴팁(클릭 열기/닫기·풀이:숨김·암기모드), 암기모드 857 빈칸, 퀴즈 74, 실전 260, 2024 정답 20/20, #mode 760px,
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
const BG_DARK = 'rgb(17, 19, 24)';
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
    btn: !!document.getElementById('si-theme-toggle'),
    brand: new URL(document.querySelector('#subj-bar .sb-brand').href).pathname,
    tabs: [...document.querySelectorAll('#subj-bar .sb-item')].map(a => [new URL(a.href).pathname, a.className]),
    pret: document.fonts.check("16px 'Pretendard Variable'"),
    font: getComputedStyle(document.body).fontFamily.split(',')[0],
  }));

  // ---------- A. 4경로 (다크 단일 테마)
  console.log('--- 4경로');
  for (const u of PATHS) {
    const resp = await go(u);
    await p.evaluate(() => document.fonts.ready);
    const st = await pageState();
    const finalPath = new URL(p.url()).pathname;
    ok(resp.status() === 200 && !!resp.headers()['content-security-policy'], `${u} → ${finalPath} 200 · CSP 헤더`);
    ok(!st.theme && st.bg === BG_DARK && !st.btn, `${u} 다크 단일 (배경 ${st.bg}) · 테마 토글 없음`);
    ok(st.pret && /Pretendard/.test(st.font), `${u} Pretendard 로드 (${st.font})`);
    const tabsOk = st.brand === '/overview/' && st.tabs.map(x => x[0]).join(',') === '/,/netsec/,/db/'
      && st.tabs[1][1].includes('off') && st.tabs[2][1].includes('off');
    ok(tabsOk, `${u} 스위처: 로고→${st.brand} · 탭 ${st.tabs.map(x => x[0]).join(' ')}`);
    await overflow(u);
    await shot(slug(u));
  }
  // 예전에 라이트로 저장했던 사용자도 다크로 보이는지
  await p.evaluate(() => localStorage.setItem('si_theme', 'light'));
  await go('/');
  ok((await pageState()).bg === BG_DARK, '예전 si_theme=light 저장값이 있어도 다크 유지');

  // ---------- A2. overview (학습 현황)
  console.log('--- overview');
  await go('/overview/');
  const o0 = await p.evaluate(() => ({
    pct: document.getElementById('ov-pct').textContent, meta: document.getElementById('ov-meta').textContent,
    resume: [document.getElementById('ov-resume').textContent, new URL(document.getElementById('ov-resume').href).pathname],
    parts: [...document.querySelectorAll('#ov-parts a')].map(a => a.getAttribute('href')),
    soon: [...document.querySelectorAll('.ov-soon a')].map(a => new URL(a.href).pathname),
    clutter: ['.kpi-grid', '.parts-list', '.store-key', '.chips', 'footer'].filter(q => document.querySelector(q)),
  }));
  ok(o0.pct === '0%' && o0.meta === '완료 0 / 53' && o0.resume[0] === '학습 시작하기 →' && o0.resume[1] === '/',
    `기록 없음: 진도율 ${o0.pct} · '${o0.meta}' · '${o0.resume[0]}'`);
  ok(o0.parts.join(',') === [1, 2, 3, 4, 5, 6, 7].map(i => '../#hub-p' + i).join(',') && o0.soon.join(',') === '/netsec/,/db/',
    `단원 7개 → #hub-p1~p7 · 준비 중 과목 2개`);
  ok(o0.clutter.length === 0, `단원별 진도 카운터·KPI·저장소 키·푸터 제거 (${o0.clutter.join(',') || '없음'})`);
  await overflow('overview (기록 없음)');
  // 학습 기록이 있을 때 (완료 12개, 오답 3개, 마지막 위치 p2-3)
  await p.evaluate(() => {
    const done = {}; ['p1-1', 'p1-2', 'p1-3', 'p1-4', 'p1-5', 'p2-1', 'p2-2', 'p2-3', 'p2-4', 'p2-5', 'p2-6', 'p2-7'].forEach(k => done[k] = true);
    localStorage.setItem('srv5', JSON.stringify({ done, wrongQ: { 'q1-01': 1 }, wrongE: { '2024-01': 1, '2024-02': 1 }, last: 'p2-3' }));
  });
  await go('/overview/');
  const o1 = await p.evaluate(() => ({
    pct: document.getElementById('ov-pct').textContent, w: document.getElementById('ov-fill').style.width,
    meta: document.getElementById('ov-meta').textContent,
    resume: [document.getElementById('ov-resume').textContent, document.getElementById('ov-resume').getAttribute('href')],
  }));
  ok(o1.pct === '23%' && o1.w === '23%' && o1.meta === '완료 12 / 53 · 오답 3문항', `기록 있음: 진도율 ${o1.pct} · '${o1.meta}'`);
  ok(o1.resume[1] === '../#p2-3' && o1.resume[0] === '이어서 학습하기 · Part 2. 암호학 →', `이어서 학습하기: '${o1.resume[0]}' → ${o1.resume[1]}`);
  await shot('overview-progress');
  await Promise.all([p.waitForURL(/#p2-3$/), p.click('#ov-resume')]);
  await p.waitForFunction(() => document.body.classList.contains('v-rd'));
  ok(await p.evaluate(() => document.querySelector('.sec.on').id === 'p2-3'), '이어서 학습하기 클릭 → 마지막 소단원(p2-3) 열림');
  await go('/overview/');
  await Promise.all([p.waitForURL(/#hub-p4$/), p.click('#ov-parts a[href$="hub-p4"]')]);
  await p.waitForFunction(() => document.body.classList.contains('v-hub'));
  ok((await p.textContent('#hub .hub-title')).includes('Part 4'), 'Part 4 클릭 → 단원 메뉴(학습·퀴즈·실전·하위 목차)');
  // 조작된 last 값은 무시
  await p.evaluate(() => localStorage.setItem('srv5', JSON.stringify({ last: 'p1-1" onmouseover="alert(1)' })));
  await go('/overview/');
  ok(await p.evaluate(() => document.getElementById('ov-resume').getAttribute('href') === '../' && !document.querySelector('[onmouseover]')),
    '조작된 srv5.last 무시 (기본 링크 유지)');
  await p.evaluate(() => localStorage.removeItem('srv5'));

  // ---------- B. 내비게이션 (클릭 이동)
  console.log('--- 내비게이션');
  await go('/');
  await Promise.all([p.waitForURL(/\/overview$/), p.click('#subj-bar .sb-brand')]);
  ok((await p.textContent('h1')) === '학습 현황', `로고 클릭 → ${new URL(p.url()).pathname} (학습 현황)`);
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
  console.log('--- 3단 융합');
  await go('/');
  const s = await p.evaluate(() => ({
    fused: document.querySelectorAll('.sec > .fused').length, ez: document.querySelectorAll('.ez').length,
    def: document.querySelectorAll('.fused > .fz.def').length, body: document.querySelectorAll('.fused > .fz.body > .cols').length,
    tip: document.querySelectorAll('.fused > .fz.tip').length, ex: document.querySelectorAll('.fused .ex').length,
    marks: document.querySelectorAll('mark').length,
  }));
  ok(s.fused === 53 && s.def === 53 && s.body === 53 && s.ez === 0, `3단 융합 53 (정의 ${s.def} · 내용 ${s.body}) · .ez ${s.ez}`);
  ok(s.tip === R.tip_sections.length && s.ex === R.ex_count && s.marks === 857, `Tip ${s.tip} · .ex ${s.ex} · 빈칸 ${s.marks}`);
  // 가독성: 중요 정보 빨간 글씨 · 의미 단위 줄바꿈 · 정의 줄 내어쓰기
  await go('/#p2-1'); await p.waitForFunction(() => document.body.classList.contains('v-rd')); await settle();
  const rd = await p.evaluate(() => {
    const m = document.querySelector('.sec.on .cols .def mark'), cs = getComputedStyle(m), d = getComputedStyle(document.querySelector('.sec.on .cols .def'));
    const card = getComputedStyle(document.querySelector('.sec.on .fz.def'));
    return { color: cs.color, bg: cs.backgroundColor, sb: document.querySelectorAll('br.sb').length, indent: d.textIndent, pad: d.paddingLeft,
      cardIndent: card.textIndent };
  });
  ok(rd.color === 'rgb(255, 107, 107)' && rd.bg === 'rgba(0, 0, 0, 0)', `중요 정보: 빨간 글씨 ${rd.color} · 배경 없음`);
  ok(rd.sb === R.soft_breaks && parseFloat(rd.indent) < 0 && parseFloat(rd.pad) > 0 && rd.cardIndent === '0px',
    `의미 단위 줄바꿈 ${rd.sb}곳 · 정의 줄 내어쓰기 (${rd.indent}) · 1. 정의 카드는 영향 없음`);
  await p.click('#qz'); await settle();
  const qm = p.locator('.sec.on .cols .def mark').first(); await qm.click(); await settle();
  const rv = await qm.evaluate(m => [getComputedStyle(m).color, m.classList.contains('rev')]);
  await p.click('#qz'); await settle();
  ok(rv[1] && rv[0] === 'rgb(255, 107, 107)', `암기모드 빈칸 공개 → 빨간 글씨 (${rv[0]})`);
  await shot('study-p2-1');

  // 개념 단위 배치: 한 개념의 제목·그림·표가 같은 묶음 안에 (데스크톱: 왼쪽 그림 | 오른쪽 표, 모바일: 제목→그림→표)
  await go('/#p1-2'); await p.waitForFunction(() => document.body.classList.contains('v-rd')); await settle();
  const lay = await p.evaluate(() => {
    const h = [...document.querySelectorAll('.sec.on h4')].find(x => x.textContent.includes('정보 흐름 기준'));
    const u = h.closest('.u'), f = u.querySelector('.fig'), t = u.querySelector('table');
    const R = e => e.getBoundingClientRect();
    return { same: !!(u && f && t), hb: R(h).bottom, fL: R(f).left, fR: R(f).right, fT: R(f).top, tL: R(t).left, tT: R(t).top,
      multi: [...document.querySelectorAll('.sec .cols')].filter(c => getComputedStyle(c).columnCount !== 'auto').length,
      grids: document.querySelectorAll('.sec .cols.u-grid').length };
  });
  ok(lay.same && lay.multi === 0 && lay.grids === 53, `개념 단위 배치: 53개 소단원 그리드 · 다단(신문식) 0 · '정보 흐름 기준' 제목·그림·표 한 묶음`);
  ok(mobile ? (lay.hb <= lay.fT && lay.fT < lay.tT) : (lay.hb <= lay.fT && lay.fR <= lay.tL && Math.abs(lay.fT - lay.tT) < 40),
    mobile ? '모바일: 제목 → 그림 → 표 순서' : '데스크톱: 제목 아래 왼쪽 그림 | 오른쪽 표 (같은 줄)');
  await shot('study-p1-2-layout');

  // 풀이 툴팁: .ex 인라인 숨김 → 앵커 클릭 시 커서 옆 툴팁, 다시 클릭하면 닫힘
  console.log('--- 풀이 툴팁');
  const g = await p.evaluate(() => {
    const ex = [...document.querySelectorAll('.fused .ex')], an = [...document.querySelectorAll('.ex-a')];
    const sec = document.querySelectorAll('.sec');
    return { exVisible: ex.filter(e => { const s = e.closest('.sec'); s.classList.add('on'); const v = e.getClientRects().length; s.classList.remove('on'); return v; }).length,
      anchors: an.length, particle: an.filter(a => /^[를을이가은는의에]\s/.test(a.textContent)).length,
      arrows: document.body.innerText.includes('↳') };
  });
  ok(g.exVisible === 0 && !g.arrows, `인라인 풀이(↳) 본문 노출 ${g.exVisible}건`);
  ok(g.anchors === R.ex_count && g.particle === 0, `풀이 앵커 ${g.anchors}/${R.ex_count} (조사로 시작하는 앵커 ${g.particle})`);
  await go('/#p1-1'); await p.waitForFunction(() => document.body.classList.contains('v-rd'));
  const tipState = () => p.evaluate(() => { const t = document.getElementById('ex-tip'), r = t.getBoundingClientRect();
    return { open: !t.hidden, txt: t.textContent, left: r.left, right: r.right, vw: document.documentElement.clientWidth,
      exp: [...document.querySelectorAll('.ex-a[aria-expanded="true"]')].length }; });
  const anchors = p.locator('.sec.on .ex-a');
  const A0 = anchors.nth(0), A1 = anchors.nth(1);
  const want0 = await A0.evaluate(a => a.__ex);
  const box = await A0.boundingBox();
  if (mobile) await A0.tap(); else await A0.click();
  const t1 = await tipState();
  const near = Math.abs((await p.evaluate(() => document.getElementById('ex-tip').getBoundingClientRect().top)) - (box.y + box.height / 2)) < 140;
  ok(t1.open && t1.txt === want0 && t1.exp === 1, `클릭 → 툴팁 열림: '${t1.txt}'`);
  ok(t1.left >= 0 && t1.right <= t1.vw && near, `툴팁 위치: 앵커 근처 · 화면 안 (${Math.round(t1.left)}~${Math.round(t1.right)} / ${t1.vw})`);
  await shot('study-p1-1-tooltip');
  if (mobile) await A0.tap(); else await A0.click();
  ok(!(await tipState()).open, '같은 곳 다시 클릭 → 닫힘');
  await A0.click(); await A1.click();
  const t2 = await tipState();
  ok(t2.open && t2.txt === await A1.evaluate(a => a.__ex) && t2.exp === 1, '다른 앵커 클릭 → 그 설명으로 교체 (열린 툴팁 1개)');
  await p.click('.sec.on h3'); ok(!(await tipState()).open, '빈 곳 클릭 → 닫힘');
  await A0.click(); await p.keyboard.press('Escape');
  ok(!(await tipState()).open && await p.evaluate(() => document.body.classList.contains('v-rd')), 'Esc → 툴팁만 닫힘 (학습 화면 유지)');
  if (!mobile) {
    await A0.focus(); await p.keyboard.press('Enter');
    const tk = await tipState(); await p.keyboard.press('Enter');
    ok(tk.open && !(await tipState()).open, '키보드: Tab 포커스 + Enter 로 열기/닫기');
  }
  // '풀이:숨김' → 앵커·툴팁 비활성
  const l0 = await p.textContent('#ezb'); await p.click('#ezb');
  const l1 = await p.textContent('#ezb'); await A0.click({ force: true });
  const off = await tipState(); const deco = await A0.evaluate(a => getComputedStyle(a).textDecorationLine);
  await p.click('#ezb');
  ok(l0 === '풀이:표시' && l1 === '풀이:숨김' && !off.open && deco === 'none', `'${l1}' → 밑줄 없음 · 클릭해도 툴팁 안 뜸`);
  // 암기모드: 빈칸(mark) 앵커 클릭은 빈칸 공개만
  await p.click('#qz'); await settle();
  const mk = p.locator('.sec.on mark.ex-a, .sec.on .ex-a mark').first();
  await mk.click();
  const q = await p.evaluate(() => ({ rev: !!document.querySelector('.sec.on mark.rev'), open: !document.getElementById('ex-tip').hidden }));
  await p.click('#qz');
  ok(q.rev && !q.open, '암기모드: 빈칸 앵커 클릭 → 빈칸만 공개 (툴팁 없음)');
  await shot('study-p1-1');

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
    if (await p.evaluate(() => document.body.classList.contains('hide-dim'))) await p.click('#dm');  // 참고 내용도 표시한 상태로 검사
    await settle();
    const r = await p.evaluate(() => {
      const ms = [...document.querySelectorAll('.sec.on mark')];
      const hid = ms.filter(m => getComputedStyle(m).color === 'rgba(0, 0, 0, 0)').length;
      document.getElementById('rev-all').click();
      return [ms.length, hid, ms.filter(m => m.classList.contains('rev')).length];
    });
    totalMarks += r[0]; hidden += r[1]; revealed += r[2];
    if (mobile) await overflow('학습 ' + c);
    if (c === 'p2') await shot('study-p2-cloze');
  }
  await p.click('#qz'); await p.click('#dm');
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
      if (kind === 'exam' && c === 'p2') await shot('exam-p2');
      if (kind === 'quiz' && c === 'p1') await shot('quiz-p1');
    }
  }
  ok(qCards === 74 && qOk === 74, `퀴즈 ${qCards}문항 렌더 · 정답 채점 ${qOk}/74`);
  ok(eCards === 260 && eOk === 260, `실전 ${eCards}문항 렌더 · 정답 채점 ${eOk}/260`);
  ok(ans24 === 20 && ok24 === 20, `2024 정답 ${ans24}/20 데이터 일치 · UI 채점 ${ok24}/20`);
  ok(imgN === 5 && imgOk === 5, `기출 그림(data: PNG, CSP img-src data:) 로드 ${imgOk}/${imgN}`);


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
