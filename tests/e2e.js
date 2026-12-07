// 로컬 E2E: 서버 실행 후 `node tests/e2e.js http://127.0.0.1:8765 /tmp/shots` (README 참고)
const { chromium } = require('playwright-core');
const BASE = process.argv[2], SHOTS = process.argv[3];
const results = []; const ok = (c, m) => { results.push([!!c, m]); console.log((c ? '  OK   ' : '  FAIL ') + m); };

async function run(name, ctxOpts) {
  console.log(`\n=== ${name} ===`);
  const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
  const ctx = await b.newContext(ctxOpts); const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  p.on('requestfailed', r => { if (!r.url().includes('fonts.g')) errs.push('reqfail: ' + r.url()); });
  const bad = []; p.on('response', r => { if (r.url().startsWith(BASE) && r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });

  // (1) 0클릭: 첫 로드에서 바로 통합학습 목차
  await p.goto(BASE + '/', { waitUntil: 'load' });
  const s0 = await p.evaluate(() => { const grab = n => { const t = [...document.scripts].find(s => s.textContent.includes('const EXAMS = ')).textContent; const k = 'const ' + n + ' = '; const a = t.indexOf(k) + k.length; return JSON.parse(t.slice(a, t.indexOf(';\n', a))); }; return {
    view: document.body.className, tocVis: getComputedStyle(document.getElementById('toc')).display !== 'none',
    chapters: document.querySelectorAll('#toc .ch').length,
    marks: document.querySelectorAll('mark').length, ez: document.querySelectorAll('.ez').length, secs: document.querySelectorAll('.sec').length,
    quiz: Object.values(grab('QUIZZES')).flat().length, exam: Object.values(grab('EXAMS')).flat().length,
    bar: [...document.querySelectorAll('#subj-bar .sb-item')].map(e => e.className + '|' + e.textContent),
    barH: document.getElementById('subj-bar').getBoundingClientRect().height,
    hdTop: document.querySelector('header').getBoundingClientRect().top,
    mainTop: document.querySelector('main').getBoundingClientRect().top,
    hdBottom: document.querySelector('header').getBoundingClientRect().bottom,
    title: document.title, loc: document.getElementById('loc').textContent,
  }; });
  ok(s0.view.includes('v-toc') && s0.tocVis && s0.chapters === 7, `0클릭 목차 표시 (view=${s0.view}, 단원 ${s0.chapters})`);
  ok(s0.marks === 857 && s0.ez === 53 && s0.secs === 53 && s0.quiz === 74 && s0.exam === 260, `런타임 DOM/데이터: 빈칸 ${s0.marks} 해설 ${s0.ez} 소단원 ${s0.secs} 퀴즈 ${s0.quiz} 기출 ${s0.exam}`);
  ok(s0.bar.length === 3 && s0.bar[0].includes('on') && s0.bar[1].includes('off') && s0.bar[2].includes('off'), '스위처 바: 정보보호론 활성 + 2과목 준비중');
  ok(s0.hdTop === s0.barH && s0.mainTop >= s0.hdBottom, `헤더 겹침 없음 (bar ${s0.barH}px, header top ${s0.hdTop}, main top ${s0.mainTop})`);
  await p.screenshot({ path: `${SHOTS}/${name}-1-toc.png` });

  const overflow = async label => {
    const o = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: innerWidth }));
    ok(o.sw <= o.w, `가로 넘침 없음 @${label} (scrollWidth ${o.sw} / ${o.w})`);
  };
  await overflow('목차');

  // (2) 허브 → 학습
  await p.click('#toc .ch[data-c="p2"] a.ct');
  await p.waitForFunction(() => document.body.classList.contains('v-hub'));
  ok(true, '단원 클릭 → 허브 이동 (Part 2)'); await overflow('허브');
  await p.click('#hub a[href="#study-p2"]');
  await p.waitForFunction(() => document.body.classList.contains('v-rd'));
  const st = await p.evaluate(() => ({ on: document.querySelectorAll('.sec.on').length, ezVis: [...document.querySelectorAll('.sec.on .ez')].filter(e => e.offsetParent).length }));
  ok(st.on === 14 && st.ezVis === 14, `학습 화면: 소단원 ${st.on}, 쉬운해설 표시 ${st.ezVis}`);
  await p.screenshot({ path: `${SHOTS}/${name}-2-study.png` });
  await overflow('학습 Part2');

  // 암기모드 → 빈칸 클릭 공개
  await p.evaluate(() => document.getElementById('qz').click());
  const m = await p.evaluate(() => {
    const mk = document.querySelector('.sec.on mark'); const before = getComputedStyle(mk).color + '/' + getComputedStyle(mk).backgroundColor;
    mk.click(); return { quiz: document.body.classList.contains('quiz'), rev: mk.classList.contains('rev'), before };
  });
  ok(m.quiz && m.rev, '암기모드 ON → 빈칸 클릭 시 공개(rev)');
  await p.evaluate(() => document.getElementById('qz').click());

  // 전 단원 학습 화면 가로 넘침
  for (const c of ['p1','p3','p4','p5','p6','p7']) { await p.goto(BASE + '/#study-' + c); await p.waitForTimeout(80); await overflow('학습 ' + c); }

  // (3) 퀴즈
  await p.goto(BASE + '/#quiz-p1'); await p.waitForSelector('.qcard');
  const nq = await p.locator('.qcard').count();
  await p.locator('.qcard').first().locator('.qch').nth(3).click(); // q1-01 정답 ④
  const q1 = await p.evaluate(() => ({ cls: document.getElementById('qc-q1-01').className, exp: document.querySelector('#qc-q1-01 .qexp').classList.contains('on') }));
  ok(nq === 10 && q1.cls.includes('ok') && q1.exp, `퀴즈 p1: ${nq}문항, 정답 선택 → 정답 표시+해설`);
  await p.screenshot({ path: `${SHOTS}/${name}-3-quiz.png` }); await overflow('퀴즈');

  // (4) 실전: 수정된 2024 정답 20문항 UI 채점 확인
  const want = {"2024-01":3,"2024-02":2,"2024-03":2,"2024-04":2,"2024-05":4,"2024-06":1,"2024-07":3,"2024-08":1,"2024-09":3,"2024-10":4,"2024-11":4,"2024-12":1,"2024-13":2,"2024-14":3,"2024-15":3,"2024-16":2,"2024-17":4,"2024-18":2,"2024-19":3,"2024-20":2};
  const where = await p.evaluate(() => { const grab = n => { const t = [...document.scripts].find(s => s.textContent.includes('const EXAMS = ')).textContent; const k = 'const ' + n + ' = '; const a = t.indexOf(k) + k.length; return JSON.parse(t.slice(a, t.indexOf(';\n', a))); }; return Object.fromEntries(Object.entries(grab('EXAMS')).flatMap(([c, v]) => v.filter(x => x.id.startsWith('2024-')).map(x => [x.id, c]))); });
  let pass = 0;
  for (const [id, ans] of Object.entries(want)) {
    await p.goto(BASE + '/#exam-' + where[id]); await p.waitForSelector('#qc-' + id);
    await p.click(`#qc-${id} .qch[data-cno="${ans}"]`);
    const cls = await p.getAttribute('#qc-' + id, 'class'); if (cls.includes(' ok')) pass++;
  }
  ok(pass === 20, `실전 2024 정답 UI 채점 ${pass}/20 정답 처리`);
  await p.goto(BASE + '/#exam-p2'); await p.waitForSelector('.qcard');
  ok(await p.locator('.qcard').count() === 97, '실전 p2 97문항 렌더'); await overflow('실전 p2');
  const imgs = await p.evaluate(() => [...document.querySelectorAll('.qimg img')].map(i => i.naturalWidth > 0));
  ok(imgs.length === 0 || imgs.every(Boolean), `기출 그림 로드 (${imgs.length}개 in p2)`);
  await p.screenshot({ path: `${SHOTS}/${name}-4-exam.png` });

  // (5) 진행상황 localStorage 유지
  await p.reload(); const saved = await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('srv5') || '{}').scoreE || {}).length);
  ok(saved > 0, '새로고침 후 학습기록(localStorage srv5) 유지');

  // (6) 모바일 헤더 버튼 접근성: 마지막 버튼(A+)까지 스크롤로 도달 가능
  await p.goto(BASE + '/#p1-1'); await p.waitForTimeout(100);
  const hd = await p.evaluate(() => { const h = document.querySelector('header'); h.scrollLeft = 9999; const r = document.getElementById('fp').getBoundingClientRect(); return { right: r.right, w: innerWidth, sw: h.scrollWidth, cw: h.clientWidth }; });
  ok(hd.right <= hd.w + 1, `헤더 마지막 버튼 도달 가능 (A+ right ${Math.round(hd.right)} ≤ ${hd.w}, header ${hd.sw}/${hd.cw})`);
  await p.evaluate(() => document.querySelector('header').scrollLeft = 0);
  await p.screenshot({ path: `${SHOTS}/${name}-5-section.png` });

  // (7) 정적 자원
  for (const u of ['/manifest.json', '/assets/icons/icon.svg', '/assets/icons/icon-192.png', '/assets/icons/icon-512.png', '/assets/icons/icon-maskable-512.png', '/assets/icons/apple-touch-icon.png']) {
    const r = await p.request.get(BASE + u); ok(r.status() === 200, `GET ${u} → ${r.status()}`);
  }
  ok(errs.length === 0, 'JS 런타임/콘솔 에러 0건' + (errs.length ? ' — ' + errs.join(' | ') : ''));
  ok(bad.length === 0, 'HTTP 4xx/5xx 0건' + (bad.length ? ' — ' + bad.join(' | ') : ''));
  await b.close();
}

(async () => {
  await run('desktop', { viewport: { width: 1366, height: 860 } });
  await run('mobile', { viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await run('mobile-sm', { viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true });
  const f = results.filter(r => !r[0]).length;
  console.log(`\n${results.length - f}/${results.length} passed`); process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
