# Study Island — 정보보안 통합 학습

7개 중단원 · 43개 핵심 단원 · 66편 요약 영상 · 109개 핵심 암기표 · 447개 단원 연습문제 · 500문제 실전 모의고사(5회 × 100문제)를 제공하는 정적 학습 웹앱입니다.

## 주요 구성

- **이론 학습 (`#/`)**: 7개 중단원(`PART 1 ~ 7`) 직행 카드에서 클릭 1번으로 바로 단원 진입
- **단원 화면 (`#/sec/sXX`)** — 1화면 1목적 3단계 분리 (`영상 학습` · `개념 학습` · `연습 문제`)
  - **영상 학습**: 전 43단원 매칭 66편 요약 영상(데스크톱 16:9 / 모바일 세로 9:16 자동 전환 · 1x/1.25x/1.5x 배속)
  - **개념 학습**: 단원 정의 · 140개 소주제별 첫 설명과 구분 포인트 · 예시 · 본문 · 코드 · SVG 도식 · 536종 용어 풀이 · 핵심 정리표 109개
  - **연습 문제**: 총 447문제 · 선택 즉시 채점 및 해설 표시
- **모의고사 (`#/cbt`)**: 전 회차 **100문제 · 150분 · 5과목 × 20문제 균등 배분** (총 5회 · 500문제 · 전 문제 해설 및 단원 복습 링크)
- **무상태(Stateless)**: DB·회원가입·불필요한 진도 저장 없이 다크/라이트 테마와 글자 크기 설정만 로컬 유지

## 디렉터리 구조

```text
study-island/
├── index.html                  # 단일 진입점
├── manifest.json               # PWA 메타데이터
├── vercel.json                 # 보안 헤더(CSP·HSTS) 및 정적 캐시 정책
├── version.json                # 현재 버전 정보
├── assets/
│   ├── v2/
│   │   ├── app.js              # SPA 라우터 · 교과서/영상/퀴즈/OMR 엔진
│   │   └── app.css             # Midnight Slate(다크) / Warm Paper(라이트) 스타일
│   ├── icons/                  # 파비콘 및 PWA 아이콘
│   └── videos/                 # 66편 MP4 요약 영상 및 posters/*.jpg 썸네일
└── data/
    ├── curriculum.json         # 7 PART · 43 SECTION 본문 · SVG · 영상 매핑
    ├── glossary.json           # 536종 클릭 툴팁 용어사전
    ├── section_quizzes.json    # 447개 단원별 연습문제 (전 문제 해설)
    └── cbt_sets.json           # 5회 × 100문제 균등 모의고사 (전 문제 해설)
```

## 로컬 실행

빌드 과정 없이 정적 파일 서버로 바로 실행됩니다.

```bash
python3 -m http.server 8080
# http://localhost:8080 접속
```

## 교재 읽기

- 첫 화면에서 용어나 단원명을 검색합니다. 띄어쓰기와 영문 대소문자를 구분하지 않으며, 일치하는 용어 풀이와 관련 단원을 함께 보여 줍니다.
- 단원 상단의 목차에서 소주제와 정리표로 이동합니다. 기존 주소와 `#/sec/s01?ch=3` 형식의 소주제 링크를 유지합니다.
- 소주제마다 첫 설명과 구분 포인트를 먼저 읽을 수 있습니다. 기존 비유는 ‘예시로 이해하기’에서 펼칩니다. 점선이 있는 용어는 클릭하거나 Enter 또는 스페이스 키로 열고 Esc로 닫습니다.
- 단원별 `definition`은 첫 설명이고 `scope`는 다루는 범위입니다. 소주제의 `label`은 목차용 짧은 제목, `heading`은 상세 제목입니다. `intro`와 `distinction`을 수정할 때는 `bodyHtml`의 표·수식·코드와 함께 확인합니다.

## 출제 범위와 참고 자료

[정보보안기사 2023~2026년 기준](https://www.cq.or.kr/qh_cusgm10_002.do?bbscttNo=65)과 [2027~2029년 기준](https://www.cq.or.kr/qh_cusgm10_002.do?bbscttNo=77)은 적용 기간이 다릅니다. 법규와 표준의 판본은 응시 회차 공지를 우선합니다. 아래는 [2025년 국가직 9급 공개 문제](https://gongmuwon.gosi.kr/oprut/EvmArPrblmCransGdDtl.do?bbsId=BBSMSTR_000000000138&pstId=4689)의 정보보호론 나책형과 함께 볼 수 있는 단원입니다. 문항 번호는 주제 대조용이며 사이트의 연습·모의 문제와 별개입니다.

| 문항 | 주제 | 단원 |
| --- | --- | --- |
| 1, 5 | 적극적 공격, 가용성 | s01 |
| 2, 9 | 전자서명의 보장 범위, 암호화와 서명의 키 구분 | s06, s04 |
| 3, 12 | TCSEC, ISMS-P 인증·권한 관리 | s42, s08 |
| 4 | Clark-Wilson과 직무 분리 | s10 |
| 6, 10 | 개인정보의 범위와 처리 원칙 | s43, s38 |
| 7 | NAT와 사설 주소 | s20 |
| 8 | 중간자 위협과 공개키 신뢰 | s04, s06 |
| 11 | 스택 보호 기술 | s17 |
| 14, 18 | HTTP 요청, CSRF, TLS 핸드셰이크 | s33 |
| 15 | S/MIME 콘텐츠 유형 | s32 |
| 16 | 리눅스 계정 파일의 필드 | s15 |
| 19 | HMAC의 안쪽·바깥쪽 패딩 | s05 |
| 20 | CBC 운용 모드 | s03 |

13번의 법률별 소관 부처 전체 목록과 17번의 Schnorr 서명은 이 교재만으로 확인하기 어렵습니다. 6·10번의 조문과 12번의 인증 항목은 해당 연도 법령과 세부 기준을 함께 보세요.

- 암호와 인증은 [NIST FIPS 197](https://csrc.nist.gov/pubs/fips/197/final), [해시 충돌 저항성](https://csrc.nist.gov/glossary/term/collision_resistance), [OAuth 2.0](https://www.rfc-editor.org/rfc/rfc6749.html)을 참고합니다.
- 네트워크는 [DHCP의 응답 전달 조건](https://www.rfc-editor.org/rfc/rfc2131.html#section-4.1), [DNSSEC의 보호 범위](https://www.rfc-editor.org/rfc/rfc4033.html), [S/MIME 4.0](https://www.rfc-editor.org/rfc/rfc8551.html)을 참고합니다.
- 사고 대응은 [NIST SP 800-61 Rev. 3](https://csrc.nist.gov/pubs/sp/800/61/r3/final), 증거의 휘발성 순서는 [RFC 3227](https://www.rfc-editor.org/rfc/rfc3227.html)을 참고합니다. 기존 4단계 분류는 Rev. 2에 해당합니다.
- 자바 보안 관리자는 [JDK 24 변경 사항](https://docs.oracle.com/en/java/javase/24/security/security-manager-is-permanently-disabled.html), 인증 기준은 [KISA 안내서](https://isms.kisa.or.kr/board/file/bbs_0000000000000005/385/FILE_000000000001091/202410041711372431537916504.pdf#page=8), 유출 통지·신고는 [개인정보 보호법 시행령 제39조·제40조](https://www.law.go.kr/LSW/lsInfoP.do?ancYnChk=0&lsId=011468)를 참고합니다.
