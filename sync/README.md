# Study Island 회원·모의고사 서비스

이 문서는 서비스의 접근 경계와 검수 방법을 설명합니다. 로컬 검수와 실제 발송·인증은 따로 확인합니다.

## 접근과 승인

- 사용자는 아이디와 이메일을 제출합니다. 신청 대기와 거절 상태에서는 계정 세션과 학습 자료가 발급되지 않습니다. 관리자는 계정 버튼의 대기 건수와 신청 목록에서 승인 또는 거절합니다. 알림은 로그인한 관리자 화면에서만 나타납니다. 외부 알림을 보내지 않습니다.
- 승인된 회원이 같은 정보로 다시 확인하면 Supabase Auth의 인증 링크로 이동합니다. 관리자 아이디 `admin`은 서버에 지정한 소유자의 주소로만 초기 등록됩니다. 소유자와 일반 회원은 메일을 신청한 브라우저에서 인증을 마치고 본인이 직접 비밀번호를 설정합니다. 인증 공급자에 설정된 길이·강도 제한을 그대로 적용합니다.
- Supabase의 기본 메일은 프로젝트 팀의 주소만 지원합니다. 외부 회원은 승인됐더라도 발송 경로가 마련되지 않으면 활성화할 수 없습니다. 발송 실패는 신청 상태를 바꾸지 않습니다. 승인 시 모든 교재를 열 수 있으므로 해당 자료를 사용할 권한을 확인하세요.
- 인증용 일회성 등록 허가는 주소와 해시에 묶여 있습니다. 임의의 Auth 가입은 DB 트리거에서 거절됩니다. 회원 권한은 관리 테이블에 있고 사용자가 수정할 수 있는 메타데이터를 신뢰하지 않습니다.
- Vercel은 HTML, 정적 화면 요소, 동일 출처 중계만 제공합니다. Render는 각 요청의 서명된 세션과 승인 상태를 검증합니다. 브라우저 세션은 기본 24시간 안에 만료되며 로그인 유지를 선택하면 최대 30일입니다. 로그아웃·비밀번호 변경 시 서버 세션이 폐기됩니다. 시험별 재잠금은 없습니다. 서버 보호는 이전 공개 저장소와 과거 배포본에 소급되지 않습니다.

## 기기 간 동기화

- 선택한 기기의 새 기록만 계정별로 동기화합니다. 새 브라우저에서 동기화를 켜고 연결을 확인하세요. 상·하·전체의 결과와 제출 내역은 분리하고 동일·유사 문항 노출 이력은 합칩니다. 연결 상태를 확인하지 못하면 신규 풀이로 확정하지 않습니다.
- 기기에서 문항 ID·선택·이동·제출 등을 암호화해 IndexedDB에 먼저 저장합니다. 서버는 서명된 세션에서 회원을 식별하고 같은 계정의 일련번호만 발급합니다. 저장되는 동기화 본문에는 교재 원문·정답표·해설·이미지·이메일이 없습니다. 서버가 계정별 암호화 키를 파생하므로 서버를 신뢰하는 방식입니다.
- 같은 응답의 재전송은 한 번만 반영됩니다. 서로 다른 문항 수정은 합치고 같은 문항의 동시 수정은 표시합니다. 제출된 시험은 다른 기기에서 다시 미완료로 바뀌지 않습니다. 중단 후 재개는 목록에서 고르며, 시차가 큰 오프라인 기록은 복귀한 뒤 동기화해야 확인됩니다. 두 기기가 동시에 오프라인으로 새 시험을 시작할 때의 실제 시간 순서는 보장할 수 없습니다.
- 옛 기기의 자료는 관리자만 읽습니다. 관리자가 병합을 승인해야 기존 암호문을 서버에서 한 번 변환하고, 기기에서 필요한 항목을 선별해 합칩니다. 자료 복호키는 관리자 브라우저에도 제공하지 않습니다. 기존 평문 읽기 위치, 암호화 성적과 노출 원본은 변경하지 않습니다. 동일 기록은 중복 집계하지 않고, 기존 정답·성적의 요약만 있는 경우 개별 과거 시도 전체를 만들어 내지 않습니다. 손상된 자료를 발견하면 병합 전에 중단합니다.
- 연결 실패 시 이미 열린 시험의 새 응답은 기기에 쌓이고, 점진적으로 재시도합니다. 브라우저 저장소가 거부되거나 손상된 경우 오류를 표시합니다. 로그인, 새 시험지와 이미지 다운로드에는 연결이 필요합니다. 저장소 삭제 전 동기화를 확인하세요.

## 배포 전 확인

1. 사용자 승인을 받은 전용 무료 프로젝트와 개인 워크스페이스에만 설치합니다. 유료 전환, 기본 권한 확대, 기존 프로젝트 변경은 필요하지 않습니다. 비용과 사용량 상한 및 소유자에게 부여된 교재 권리를 먼저 확인합니다.
2. 전용 Supabase 프로젝트에만 두 마이그레이션을 순서대로 적용합니다. 세션용 로그인 역할은 NOINHERIT이고 두 내부 역할만 사용할 수 있습니다. Data API에서 비공개 스키마를 노출하지 않습니다. 이메일 확인을 유지합니다. 기본 리디렉션 주소와 별개로 가입 화면은 메일에서 복사한 인증 링크를 지원합니다. 서버가 지정한 인증 공급자에서만 토큰을 확인하고 이 브라우저에서 만든 PKCE 증명으로 교환합니다. 주소창에 남은 일회용 코드를 직접 다른 사람에게 전달하지 마세요.
3. Render 무료 Node 24 서비스는 저장소 루트에서 잠금 파일 기반 의존성 설치와 정적 출력 검증을 거쳐 실행합니다. 시작 명령은 `node sync/server.cjs`입니다. 상태 확인은 `/health`에서 두 역할로 스키마를 읽을 수 있는지 확인합니다. 자료와 개인 키는 별도입니다. Render 서버의 전용 시크릿에는 실제 자료 파일이나 사용자 비밀번호를 저장하지 않습니다.
4. IPv4만 지원하는 배포에서는 같은 Supabase 프로젝트의 `study-database` 함수가 미리 정의된 연산만 처리합니다. 플랫폼 JWT와 서버 전용 자격을 모두 확인합니다. `edge/index.ts`와 `edge/worker.mjs`, 공용 모듈 `db-operations.mjs`는 같은 버전으로 맞춰 배포합니다. 배포 시 모듈을 함께 두고 상대 경로를 맞춥니다. 전용 계정의 고엔트로피 검증값과 공급자 공개 CA는 저장소 밖에서 구성합니다. 이 함수에는 교재 복호키와 회원 비밀번호를 전달하지 않습니다. 데이터베이스 접속 정보는 같은 프로젝트로만 TLS를 통해 전달하며 접속에는 제한된 전용 역할만 씁니다.
5. Vercel 중계는 허용한 운영 도메인과 단일 서버 주소만 사용합니다. 서버가 정상이어야 운영 브랜치를 전환합니다. 서버 배포는 명시적으로 실행하고 상태와 대상 커밋, 비인증 거부, 정적 파일 제외 여부를 확인합니다. 원래 운영 버전과 암호문은 그대로 보존합니다.

## 격리 검수

Node 24, PostgreSQL 17의 `initdb`·`pg_ctl`, Supabase Auth v2.201.0 실행 파일, Chromium, Playwright WebKit이 필요합니다. 경로는 `PG_TEST_BIN`, `AUTH_TEST_BIN`, `CHROMIUM_BIN`, `WEBKIT_BIN`, `WEBKIT_LIBS`로 전달합니다. `SHOTS`는 선택적인 캡처 디렉터리입니다.

```sh
node scripts/build.cjs && node scripts/check.cjs
cd sync
npm ci --ignore-scripts --no-audit
npm test
node test/browser.cjs
CHECK_ENTRY=1 node test/browser.cjs
CHECK_RESTORE=1 node test/browser.cjs
CHECK_CBT=1 node test/browser.cjs
```

저장소에 포함된 브라우저 검수는 임시 DB, 루프백 SMTP와 가상 계정을 사용합니다. 기존 360문항을 그대로 확인하고, 추가 240문항은 배포된 기존 문항으로 만든 격리용 자료, 교재 1,500문항은 합성 이미지로 검수합니다. 정적 검사에서 원본의 암호문은 SHA-256으로 대조합니다. 원본 화면과 채점의 별도 검수에는 권한이 있는 독립 환경을 사용하고 원문이나 비밀값을 검수 산출물에 넣지 않습니다.


## 적용 근거

| 문서 | 반영한 결정 |
|---|---|
| [Render 무료 서비스](https://render.com/docs/free) | 유휴 중지와 지연 응답 처리, 디스크 미사용 |
| [Render 웹 서비스](https://render.com/docs/web-services) | PORT와 0.0.0.0 바인딩 |
| [Render 상태 확인](https://render.com/docs/health-checks) | 학습 정보를 반환하지 않는 상태 확인 |
| [Render Node 버전](https://render.com/docs/node-version) | 실행 버전 범위 고정 |
| [Supabase 요금](https://supabase.com/docs/guides/platform/billing-on-supabase) | 무료 DB 한도와 사용량 확인 |
| [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) | 소유자별 읽기와 쓰기 정책 |
| [Supabase API 보안](https://supabase.com/docs/guides/api/securing-your-api) | 비공개 스키마와 명시적 권한 |
| [Supabase 연결](https://supabase.com/docs/guides/database/connecting-to-postgres) | TLS, 풀 크기와 트랜잭션 범위 |
| [PostgreSQL 행 보안](https://www.postgresql.org/docs/current/ddl-rowsecurity.html) | 강제 RLS와 관리자 역할 분리 |
| [PostgreSQL 잠금](https://www.postgresql.org/docs/current/explicit-locking.html) | 소유자별 커밋 순서 보장 |
| [MDN Web Locks](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API) | 동일 브라우저의 탭 간 전송 조정 |
| [MDN visibilitychange](https://developer.mozilla.org/en-US/docs/Web/API/Document/visibilitychange_event) | 탭 복귀 때 다시 동기화 |
| [MDN onLine](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/onLine) | 온라인 표시만 믿지 않고 실제 요청으로 확인 |
| [MDN Retry-After](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Retry-After) | 요청 제한 시 대기 시간 반영 |
| [OWASP REST API](https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html) | HTTPS와 요청별 접근 검증, 민감한 로그 차단 |
| [Supabase 비밀번호](https://supabase.com/docs/guides/auth/passwords) | 사용자 본인이 검증 후 직접 설정 |
| [Auth 구현의 최소 길이](https://github.com/supabase/auth/blob/v2.201.0/internal/conf/configuration.go) | 플랫폼 최솟값 확인, 약한 비밀번호 거절 테스트 |
| [이메일 발송](https://supabase.com/docs/guides/auth/auth-smtp) | 기본 수신자 제한과 승인 대기함 분리 |
| [인증 제한](https://supabase.com/docs/guides/auth/rate-limits) | 공급자 제한에 더해 계정별·공통 요청 수 제한 |
| [가입과 사용자 테이블](https://supabase.com/docs/guides/auth/managing-user-data) | 전용 DB 등록 트리거, 가입 실패 회귀 검사 |
| [PKCE](https://supabase.com/docs/guides/auth/sessions/pkce-flow) | 신청 브라우저와 일회용 인증 코드 연결 |
| [세션](https://supabase.com/docs/guides/auth/sessions) | 공급자 토큰을 브라우저와 분리 |
| [리디렉션](https://supabase.com/docs/guides/auth/redirect-urls) | 고정 운영 주소와 격리된 테스트 주소 분리 |
| [MDN 쿠키](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie) | HttpOnly, Secure, SameSite, 호스트 제한 |
| [OWASP CSRF](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html) | 동일 출처·요청 방식·콘텐츠 형식 확인 |
| [Render의 Supabase 연결](https://render.com/articles/how-to-connect-a-render-service-to-supabase-postgres) | IPv4 환경에서 직접 DB 연결의 제약 확인 |
| [Supabase 함수의 DB 연결](https://supabase.com/docs/guides/functions/connect-to-postgres) | 같은 프로젝트의 함수에서 제한된 전용 DB 역할과 인증서 검증 적용 |
| [KCA 정보보안기사 검정 기준](https://www.cq.or.kr/qh_quagm01_020.do) | 5과목 전체 모의의 과목당 40점 및 평균 60점 기준 |
