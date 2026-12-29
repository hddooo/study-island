# Study Island — 정보보안 통합 학습

7개 중단원 · 43개 핵심 단원 · 요약 영상 62편(세로본 4개 별도) · 109개 핵심 암기표 · 447개 단원 연습문제 · 연도별 모의고사 360문항(2과목 × 9개 연도 × 20문항)을 제공하는 정적 학습 웹앱입니다.

## 주요 구성

- **이론 학습 (`#/`)**에서 번호가 붙은 단원을 고르면 그 단원의 본문, 영상, 정리표와 핵심 포인트만 열립니다. 예를 들어 `#/part/4?at=s15`는 유닉스·리눅스 서버 보안입니다. 정보보호 개요의 네 소주제는 목차에서 바로 찾아갈 수 있습니다.
- **단원 선택**을 펼치거나 본문 끝의 이전·다음 단원 링크로 같은 중단원 안에서 이동합니다. **전체 읽기**를 고르면 예전처럼 이어 읽을 수 있습니다. 예를 들어 `#/part/5`에서는 네트워크 보안 12개 단원의 소주제 37개가 모두 열립니다.
- **요약 영상**은 본문 상단에서 선택합니다. 세로본이 있는 4편은 모바일에서 9:16으로 전환합니다. 1배·1.25배·1.5배 재생을 지원합니다.
- **중단원 4지선다 (`#/part/5?tab=quiz`)**는 어느 단원에서 시작해도 중단원 전체를 같은 순서와 문제 ID로 풉니다. 보기를 고르면 정답과 해설이 표시됩니다.
- **모의고사 (`#/cbt`)**에서 정보보호론 또는 시스템·네트워크보안을 선택한 뒤 2018~2026년 기출문제를 연도별로 풉니다. 회당 20문항이며 과목별 제한 시간은 별도로 두지 않습니다.
- **저장 범위**는 기존과 같습니다. 테마와 글자 크기만 로컬에 저장합니다. 연습 답안은 같은 탭에서 화면을 전환할 때 메모리에 유지됩니다. 새로고침하면 사라지고, ‘다시 풀기’를 확인하면 해당 중단원의 답안만 지웁니다.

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
│   │   ├── exams/              # 기출문제에 포함된 그림 9개
│   │   └── app.css             # Midnight Slate(다크) / Warm Paper(라이트) 스타일
│   ├── icons/                  # 파비콘 및 PWA 아이콘
│   └── videos/                 # MP4 파일 66개(세로본 4개 포함) 및 posters/*.jpg 썸네일
└── data/
    ├── curriculum.json         # 7 PART · 43 SECTION 본문 · SVG · 영상 매핑
    ├── glossary.json           # 536종 클릭 툴팁 용어사전
    ├── section_quizzes.json    # 447개 단원별 연습문제 (전 문제 해설)
    ├── career_exams.json       # 연도·과목별 문제, 정답 및 해설
    └── cbt_sets.json           # 종전 5회분과 문제 ID 보관. 모의고사 목록에서는 사용하지 않습니다.
```

## 로컬 실행

빌드 과정 없이 정적 파일 서버로 바로 실행됩니다.

```bash
python3 -m http.server 8080
# http://localhost:8080 접속
```

## 교재 읽기

- 첫 화면에서 용어나 단원명을 검색합니다. 띄어쓰기와 영문 대소문자를 구분하지 않습니다. MLKEM, X509처럼 약어 사이의 하이픈이나 점을 생략해도 됩니다. 검색 결과는 중단원별로 묶고, 검색어가 나온 문장을 미리 보여 줍니다.
- 기존 `#/sec/s15?ch=2`와 `#/part/4?at=s15-2`는 모두 15단원의 두 번째 소주제로 연결됩니다. 기존 영상 주소는 해당 영상이 있는 본문으로, 기존 문제 주소는 중단원 전체 문제로 연결됩니다.
- 점선이 있는 용어는 클릭하거나 Enter 또는 스페이스 키로 열고 Esc로 닫습니다. 이론 본문에서 1~2문항에 출제된 개념은 굵게, 3문항 이상에 출제된 개념은 빨간색 굵은 글씨로 표시합니다.
- 단원별 `definition`은 첫 설명이고 `scope`는 다루는 범위입니다. 소주제의 `label`은 목차용 짧은 제목, `heading`은 상세 제목입니다. `intro`와 `distinction`을 수정할 때는 `bodyHtml`의 표·수식·코드와 함께 확인합니다.

## 모의고사에서 답안과 해설 확인하기

- 문항이나 보기에 초점이 있을 때 숫자 1~4로 답을 선택합니다. 좌우 방향키로 이전·다음 문항으로 이동합니다. 답안판에서는 방향키로 번호를 고르고 Enter 또는 스페이스 키로 이동합니다. 테두리는 현재 문항, 체크는 답한 문항, 별은 검토 표시입니다.
- 채점 후 ‘문항별 결과로 이동’을 열면 원하는 번호의 해설을 찾을 수 있습니다. 본문 링크를 열고 같은 탭에서 뒤로 가면 점수와 필터, 읽던 문항으로 돌아옵니다. 목록으로 나가거나 새로고침하면 이 결과는 사라집니다.
- 채점은 연도별·과목별 원본 답안표를 따릅니다. 2018년 두 과목은 제공된 표제가 ‘가답안’이어서 목록과 문제, 결과에 구분해 표시합니다. 회별 점수는 20문항의 정답 수를 100점으로 환산한 값입니다.
- 출제 당시의 표현이 현재 기술 기준이나 실제 동작과 다른 경우 해설에서 구분합니다. 예를 들어 2020년 시스템·네트워크보안 7번의 정답표는 ②입니다. Linux에서 `umask 025`를 적용하면 기본 생성 권한은 일반 파일 642, 디렉터리 752입니다.
- `career_exams.json`의 `qnum`과 `page`는 문제지 문항 번호와 인쇄 쪽수이며, `answer`는 첫 보기 0부터 네 번째 보기 3까지입니다. 표가 있는 문항은 `table` 첫 행을 열 제목으로 씁니다. 짝짓기 선택지는 `labels`와 같은 순서로 탭으로 구분합니다. `exp`는 빈칸·조건 등 판단 근거와 보기별 차이를 문단 단위로 설명합니다. 해설의 본문 링크는 ‘s15-2’처럼 구체적인 위치를 담은 `reviewTarget`을 이용합니다. 해당 위치가 없으면 기존 `sectionId`로 이동합니다.

## 학습 범위와 참고 자료

[2023~2026년 기준](https://www.cq.or.kr/qh_cusgm10_002.do?bbscttNo=65)과 [2027~2029년 기준](https://www.cq.or.kr/qh_cusgm10_002.do?bbscttNo=77)은 적용 기간이 다릅니다. 법규와 표준은 해당 시점의 판본을 확인하세요. 아래는 [2025년 4월 5일 공개 문제](https://gongmuwon.gosi.kr/oprut/EvmArPrblmCransGdDtl.do?bbsId=BBSMSTR_000000000138&pstId=4689)의 정보보호론 나책형과 함께 볼 수 있는 단원입니다. 문항 번호는 주제 대조용이며 사이트의 연습·모의 문제와 별개입니다.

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

2025년 나책형 12번에 나온 정보시스템 보호(2.4.3)와 이 교재의 PART 7 연습 23번(42단원 원본 5번)에 나온 직무 분리(2.2.2)는 서로 다른 항목입니다. 13번의 법률별 소관 부처 전체 목록과 17번의 Schnorr 서명은 이 교재만으로 확인하기 어렵습니다.

[2026년 4월 4일 공개 문제](https://gongmuwon.gosi.kr/oprut/EvmArPrblmCransGdDtl.do?bbsId=BBSMSTR_000000000138&pstId=5986) 가책형 18번의 개인정보보호위원 자격 요건과 20번의 보안관제 전문기업 지정 기준은 본문에서 충분히 다루지 않습니다. [2027~2029년 기준](https://www.cq.or.kr/ac_flecm02_001.do?atchFileId=53426c2c81474591bef0207cdf4b9562&fileSn=1#page=3)에 포함된 SASE·ZTNA는 30단원, 딥페이크 AI는 18단원, 양자내성암호 표준의 용도는 4단원에서 다룹니다.

### 42·43단원에서 확인할 법령 판본

| 주제 | 기준과 적용 시점 |
| --- | --- |
| 직무 분리 | [ISMS-P 인증 고시](https://www.law.go.kr/admRulLsInfoP.do?admRulSeq=2100000244750) 2024. 7. 24. 시행 [별표 7](https://www.law.go.kr/LSW/flDownload.do?bylClsCd=200201&flSeq=152893983#page=3) 2.2.2 |
| ISMS 의무 대상 | 정보통신망법 시행령 제49조의 [2018. 9. 28. 시행본](https://www.law.go.kr/LSW/lsInfoP.do?efYd=20180928&lsiSeq=204682)과 [2026. 10. 2. 시행본](https://www.law.go.kr/LSW/lsLinkProc.do?chrClsCd=010202&datClsCd=010102&gubun=admRul&joNo=004900002&lsId=23559&lsNm=%EC%A0%95%EB%B3%B4%ED%86%B5%EC%8B%A0%EB%A7%9D%EC%9D%B4%EC%9A%A9%EC%B4%89%EC%A7%84%EB%B0%8F%EC%A0%95%EB%B3%B4%EB%B3%B4%ED%98%B8%EB%93%B1%EC%97%90%EA%B4%80%ED%95%9C%EB%B2%95%EB%A5%A0%EC%8B%9C%ED%96%89%EB%A0%B9&mode=10)에서 이용자 수 산정 기간을 구분합니다. |
| 내부 관리계획 | [2019. 6. 7. 시행 고시](https://www.law.go.kr/LSW/admRulInfoP.do?admRulSeq=2100000179090&chrClsCd=010201) 제4조 제2항과 별표가 보관된 종전 모의 3회 96번·4회 91번의 기준입니다. [2026. 7. 1. 시행 고시](https://www.law.go.kr/admRulInfoR.do?admRulSeq=2100000281400) 제4조 제1항 제16호는 위탁 시 수탁자 관리·감독 사항을 포함하도록 합니다. |
| 주민등록번호 | 정보통신망법 제23조의2의 [2014. 11. 19. 시행본](https://www.law.go.kr/lsInfoP.do?efYd=20141119&lsiSeq=162094)과 [2026. 10. 2. 시행본](https://www.law.go.kr/LSW/lsLinkCommonInfo.do?lsJoLnkSeq=1033920201)을 비교합니다. [개인정보 보호법](https://www.law.go.kr/LSW/lsInfoR.do?chrClsCd=010202&efYd=20260911&lsiSeq=283839) 제6조·제24조의2도 함께 확인합니다. |
| 파기와 접속기록 | [표준 개인정보 보호지침 제10조](https://www.law.go.kr/admRulLsInfoP.do?admRulSeq=2100000257592)의 5일과 법 제21조의 ‘지체 없이’를 구분합니다. 접속기록 점검은 [2023. 9. 22. 시행 고시](https://www.law.go.kr/LSW/admRulInfoP.do?admRulSeq=2100000229672&chrClsCd=010201)와 2026. 7. 1. 시행 고시의 제8조를 비교합니다. |

### 분야별 참고 자료

- 암호와 인증은 [NIST FIPS 197](https://csrc.nist.gov/pubs/fips/197/final), [해시 충돌 저항성](https://csrc.nist.gov/glossary/term/collision_resistance), [OAuth 2.0](https://www.rfc-editor.org/rfc/rfc6749.html)을 참고합니다.
- 네트워크는 [DHCP의 응답 전달 조건](https://www.rfc-editor.org/rfc/rfc2131.html#section-4.1), [DNSSEC의 보호 범위](https://www.rfc-editor.org/rfc/rfc4033.html), [S/MIME 4.0](https://www.rfc-editor.org/rfc/rfc8551.html)을 참고합니다.
- 사고 대응은 [NIST SP 800-61 Rev. 3](https://csrc.nist.gov/pubs/sp/800/61/r3/final), 증거의 휘발성 순서는 [RFC 3227](https://www.rfc-editor.org/rfc/rfc3227.html)을 참고합니다. 기존 4단계 분류는 Rev. 2에 해당합니다.
- 자바 보안 관리자는 [JDK 24 변경 사항](https://docs.oracle.com/en/java/javase/24/security/security-manager-is-permanently-disabled.html), 인증 기준은 [KISA 안내서](https://isms.kisa.or.kr/board/file/bbs_0000000000000005/385/FILE_000000000001091/202410041711372431537916504.pdf#page=8), 유출 통지·신고는 [개인정보 보호법 시행령 제39조·제40조](https://www.law.go.kr/LSW/lsInfoR.do?ancYnChk=0&chrClsCd=010202&efYd=20261110&lsiSeq=291731)를 참고합니다.
