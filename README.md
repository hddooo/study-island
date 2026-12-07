# study-island 🏝

경찰 사이버수사 경채 대비 **과목별 통합학습** 정적 웹앱입니다. Vercel 정적 배포용입니다.

`/`에 접속하면 클릭 없이 바로 **정보보호론 3단 융합 통합학습**이 열립니다.
상단 스위처 바 왼쪽의 로고를 누르면 **3과목 학습 현황**(`/overview/`)으로 갑니다. 과목 탭은 각 과목 페이지로 이동합니다(준비 중 과목은 안내 페이지). 오른쪽 끝 버튼으로 **다크/라이트** 테마를 바꿉니다(`localStorage.si_theme`).

| 경로 | 내용 | 상태 |
| --- | --- | --- |
| `/` | 정보보호론 — 1. 정의 · 2. 내용(인라인 풀이 `.ex`) · 3. 시험 Tip / 빈칸 857 · 퀴즈 74 · 실전 260 | ✅ |
| `/overview/` | 3과목 학습 현황 (localStorage 진도·오답 집계) | ✅ |
| `/netsec/` | 시스템네트워크보안 | 🚧 준비 중 안내 |
| `/db/` | 데이터베이스론 | 🚧 준비 중 안내 |

## 구조

```
study-island/
├── index.html                  # ★ 배포본 (3단 융합) — 직접 수정 금지, build_fused.py 로 생성
├── overview/ netsec/ db/       # 서브페이지 — sync_pages.py 로 생성 (QA 원본 + 테마 주입)
├── manifest.json · vercel.json # PWA / 배포 설정 (cleanUrls, trailingSlash:false, CSP·HSTS·캐시)
├── assets/
│   ├── subjects.js             # 과목 레지스트리 + 로고 이동 경로(overview/)
│   ├── switcher.js / .css      # 스위처 바 렌더러 · 헤더 위치/모바일 보정 · 3단 융합 기본 스타일
│   ├── theme.css               # 디자인 시스템 (찍찍 v1.0: Midnight Slate / Warm Paper)
│   ├── theme-toggle.js         # 다크/라이트 토글 (#subj-bar 우측 자동 삽입)
│   └── icons/
├── source/                     # 원본 보존 (배포 제외)
│   ├── infosec-v5.html         # v5 원본 (SHA-256 고정, verify.py 가 검사)
│   └── fused/                  # 3단 융합 입력: merged_p1_p3 · merged_p4_p7_trimmed · exam_tips
├── scripts/
│   ├── build.py                # 공통 주입 inject() + v5 무손실 비교본(preview/v5.html)
│   ├── build_fused.py          # source/fused/* + v5 → index.html
│   ├── patches.py              # resume-esc(보안) · 풀이 토글 라벨 등 소스 패치
│   ├── sync_pages.py           # ../_work/qa_and_pages → overview/ netsec/ db/ (+ --check)
│   └── verify.py               # 정적 전수 검증
└── tests/
    ├── serve.js                # vercel.json 헤더·cleanUrls·trailingSlash 를 그대로 적용하는 로컬 서버
    └── e2e.js                  # 헤드리스 Chrome 전수 E2E (스크린샷 → tests/screenshots/, git 제외)
```

### 주입 원칙

원본 HTML(v5, 서브페이지)에는 **덧붙이기만** 하고, 덧붙인 부분은 `<!-- study-island:begin -->` ~ `<!-- study-island:end -->`로 감쌉니다.

- `</head>` 앞: 메타, 아이콘, 매니페스트, Pretendard Variable(CDN), `switcher.css`, `theme.css`
- `<body>` 뒤: `#subj-bar`, `subjects.js`, `switcher.js`, `theme-toggle.js`

3단 융합본은 각 소단원의 본문만 바꿉니다(.ez → 정의/내용/Tip). 그 밖의 영역은 v5에 패치·주입만 한 것과 같은지 빌드 단계에서 검사합니다.

## 빌드 · 검증

```bash
python3 scripts/build_fused.py               # → index.html (입력: source/fused/*)
python3 scripts/sync_pages.py                # → overview/ netsec/ db/  (원본: ../_work/qa_and_pages)
python3 scripts/verify.py                    # 정적 전수 검증 (재빌드==index.html, 수량, 2024 정답, CSP, 참조 404 등)

# E2E: 1366/375 × 다크/라이트 × 4경로 + 풀이 토글·암기 857·퀴즈 74·실전 260·2024 20/20
node tests/serve.js 8765 &
python3 scripts/build_fused.py --dry-run --report /tmp/si-report.json
cd tests && npm i && node e2e.js http://127.0.0.1:8765 screenshots /tmp/si-report.json
```

- **입력 갱신**: `source/fused/*.json`을 바꾸고 `build_fused.py`를 실행한 뒤 `verify.py`로 확인합니다.
- **입력 검증**: 키 누락·중복·잘못된 키, colsHtml 태그 짝 오류, 소단원 밖 내용 변경, JS 구문 오류 중 하나라도 있으면 빌드가 실패하고 파일을 쓰지 않습니다.
- **풀이 토글**: "풀이:표시" 버튼(`#ezb`)으로 `.ex` 인라인 풀이를 켜고 끕니다(`srv5.showEz`). `--toggle-def`로 빌드하면 `1. 정의`도 함께 숨깁니다.
- **반응형**: 760px 이하에서 `#mode`(2단) 버튼을 숨깁니다. 원본이 이 폭부터 1단으로 고정하기 때문입니다.

## 새 과목 오픈 (예: 시스템네트워크보안)

1. `netsec/index.html`(현재 준비 중 안내)을 학습 페이지로 교체합니다. `inject(src, "netsec", "../")`를 쓰면 공통 바·테마가 붙습니다.
2. `assets/subjects.js`에서 `netsec`의 `ready`를 `true`로 바꿉니다.
3. localStorage 키는 `srv5`와 겹치지 않게 합니다(overview는 `srv_netsec`을 읽습니다).
4. `sync_pages.py`의 `PAGES`와 `verify.py`의 검사 항목을 조정합니다.

## 배포 (Vercel) — 수동 승인 후 진행

- Framework Preset: **Other**. Build Command와 Output Directory는 비워 둡니다(루트 정적 서빙).
- 원격 저장소: `https://github.com/hddooo/study-island.git` (`main`)
- CSP 허용 외부 출처: `fonts.googleapis.com` / `fonts.gstatic.com`(Nanum Gothic Coding), `cdn.jsdelivr.net`(Pretendard)

## 학습 데이터 메모

- 2024 경찰 경채 정보보호론 20문항의 정답은 v5에서 공식 정답으로 고쳤습니다(v4 대비 16문항 정정). 고정값은 `scripts/verify.py`의 `ANSWERS_2024`에 있습니다.
- 학습 기록은 브라우저 localStorage(`srv5`, `si_theme`)에만 저장하며, 서버로 보내지 않습니다.
