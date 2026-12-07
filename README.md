# study-island 🏝

경찰 사이버수사 경채 대비 **과목별 통합학습** 정적 웹앱 (Vercel 정적 배포용).

`index.html`에 접속하면 클릭 없이 바로 **정보보호론 통합학습(v5)** 이 열립니다.
상단 **과목 스위처 바**에서 과목을 바꿀 수 있습니다. 시스템네트워크보안과 데이터베이스론은 아직 **준비중**입니다.

| 과목 | 경로 | 상태 |
| --- | --- | --- |
| 정보보호론 | `/` | ✅ v5 (쉬운해설 53 · 빈칸 857 · 퀴즈 74 · 실전 기출 260) |
| 시스템네트워크보안 | `/netsec/` | 🚧 준비중 |
| 데이터베이스론 | `/db/` | 🚧 준비중 |

## 구조

```
study-island/
├── index.html              # 배포 산출물 (정보보호론) — 직접 수정 금지, build.py 로 생성
├── manifest.json           # PWA 매니페스트
├── vercel.json             # 정적 배포 설정 (cleanUrls, 보안 헤더)
├── .vercelignore           # source/ scripts/ tests/ 는 배포 제외
├── assets/
│   ├── subjects.js         # ★ 과목 레지스트리 (스위처 바 데이터)
│   ├── switcher.js         # 스위처 바 렌더러
│   ├── switcher.css        # 스위처 바 + 헤더 위치/모바일 보정
│   └── icons/              # icon.svg(파비콘), 192/512/maskable/apple-touch PNG
├── source/
│   └── infosec-v5.html     # 원본 (정보보호론_핵심노트_v5_최종.html 그대로)
├── scripts/
│   ├── build.py            # 원본 + 주입 블록 → index.html
│   └── verify.py           # 무손실·수량·2024 정답·JS 구문 검증
└── tests/
    └── e2e.js              # 헤드리스 Chrome E2E (데스크톱/모바일)
```

### 무손실 원칙

`build.py`는 원본을 **고치지 않고 덧붙이기만** 합니다. 덧붙이는 곳은 두 군데입니다.

- `</head>` 바로 앞: 메타 태그, 파비콘, 매니페스트, `switcher.css`
- `<body>` 바로 뒤: `#subj-bar`와 스크립트 2개

덧붙인 부분은 `<!-- study-island:begin -->` ~ `<!-- study-island:end -->`로 감쌉니다.
`verify.py`는 이 블록을 걷어낸 결과가 `source/infosec-v5.html`과 **바이트 단위로 같은지** 검사합니다.

## 개발

```bash
python3 scripts/build.py     # index.html 생성
python3 scripts/verify.py    # 정적 검증 (실패 시 exit 1)

# 로컬 실행
python3 -m http.server 8765 --bind 127.0.0.1
# → http://127.0.0.1:8765

# E2E (최초 1회 npm i, 로컬 Chrome 사용 / 다른 경로면 CHROME_PATH 지정)
cd tests && npm i && node e2e.js http://127.0.0.1:8765 ./shots
```

> `file://`로 직접 열어도 학습 기능은 동작합니다. 다만 매니페스트와 PWA는 http(s)에서만 적용되니 로컬 서버로 확인하세요.

## 새 과목 추가 (예: 시스템네트워크보안)

1. 원본 HTML을 `source/netsec-v1.html`에 둡니다.
2. `scripts/build.py`의 `SUBJECTS`에 한 줄을 추가합니다.
   ```python
   "netsec": ("source/netsec-v1.html", "netsec/index.html", "../"),
   ```
3. `assets/subjects.js`에서 `netsec`의 `ready`를 `true`로 바꿉니다.
4. 새 원본 앱의 **localStorage 키**가 정보보호론(`srv5`)과 겹치지 않게 합니다. 겹치면 학습 기록이 섞입니다.
5. `verify.py`에 해당 과목의 수량 검사를 추가하고, `build.py` → `verify.py`를 실행합니다.

원본 페이지는 `<header>`를 고정(fixed, 높이 40px)하는 구조를 전제로 합니다. `switcher.css`가 이 헤더를 스위처 바 높이(34px)만큼 아래로 내립니다.

## 배포 (Vercel)

- Framework Preset: **Other**. Build Command와 Output Directory는 비워 둡니다(루트 정적 서빙).
- 원격 저장소: `https://github.com/hddooo/study-island.git` (`main`)

## 학습 데이터 메모

- 2024 경찰 경채 정보보호론 20문항의 정답은 v5에서 공식 정답으로 고쳤습니다. v4와 비교하면 16문항이 바뀌었습니다.
  고정값은 `scripts/verify.py`의 `ANSWERS_2024`에 있습니다.
- 학습 기록은 브라우저 localStorage(`srv5`)에 저장되며, 서버로 보내지 않습니다.
