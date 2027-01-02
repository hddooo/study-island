# Study Island 회원·모의고사 서비스

이 문서는 배포 후보의 동작과 검수 방법을 설명합니다. 로컬 결과만으로 운영 전환 성공을 판단하지 않습니다.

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
- 옛 기기의 자료는 관리자만 읽습니다. 사용자가 합치기를 눌러야 이전 데이터의 허용된 항목을 가져옵니다. 기존 평문 읽기 위치, 암호화 성적과 노출 원본은 변경하지 않습니다. 동일 기록은 중복 집계하지 않고, 기존 정답·성적의 요약만 있는 경우 개별 과거 시도 전체를 만들어 내지 않습니다. 손상된 자료를 발견하면 병합 전에 중단합니다.
- 연결 실패 시 이미 열린 시험의 새 응답은 기기에 쌓이고, 점진적으로 재시도합니다. 브라우저 저장소가 거부되거나 손상된 경우 오류를 표시합니다. 로그인, 새 시험지와 이미지 다운로드에는 연결이 필요합니다. 저장소 삭제 전 동기화를 확인하세요.

## 배포 전 확인

1. 사용자 승인을 받은 전용 무료 프로젝트와 개인 워크스페이스에만 설치합니다. 유료 전환, 기본 권한 확대, 기존 프로젝트 변경은 필요하지 않습니다. 비용과 사용량 상한 및 소유자에게 부여된 교재 권리를 먼저 확인합니다.
2. 빈 전용 Supabase 프로젝트에 `supabase/migrations`를 시간순으로 적용합니다. Auth 사용자 등록 트리거가 있으므로 공유 프로젝트에 적용하지 마세요. 이메일 확인을 유지하고 정확한 운영 주소 하나만 리디렉션 대상으로 허용합니다. 서버 DB 사용자는 `si_sync_service`라는 전용 NOINHERIT 로그인에 `si_sync_writer`와 `si_gate_api` 역할만 허용합니다. 역할 비밀번호는 승인된 비밀 관리 경로에서 설정합니다. 원문과 계정 키를 SQL에 쓰지 않습니다.
3. Render Node 24 무료 웹 서비스는 저장소 루트에서 `npm ci --prefix sync --omit=dev --ignore-scripts`, `node sync/server.cjs`로 실행합니다. 상태 확인은 `/health`입니다. 함수에 필요한 암호문과 데이터는 저장소 루트에 남기고 정적 빌드에서는 제외합니다. 환경값이 없으면 시작하지 않습니다.
4. 운영 서버 전용 설정은 `SYNC_DATABASE_URL`(전용 로그인과 TLS 풀러), 필요한 경우 `SYNC_DB_CA`, `STUDY_AUTH_URL`(인증 API 경로 포함), `STUDY_AUTH_PUBLISHABLE`, `STUDY_OWNER_HASH`(정규화한 소유자 이메일의 SHA-256), `STUDY_DATA_KEYS`(기존 자료와 v1 호환용 32바이트 파생키 두 개를 이 순서로 합친 Base64)입니다. 초깃값 불일치 시 활성화를 보류합니다. 기존 열쇠 파일·PIN·service_role 키는 사용하지 않습니다.
5. Vercel의 서버 환경에서 `SYNC_RENDER_ORIGIN`을 승인된 HTTPS Render 주소로 설정합니다. 허용된 실제 주소만 사용합니다. 관리자 본인의 최초 설정과 가입·승인·세션 만료·교재·중단 복원을 검수하기 전에 이전 운영 버전을 교체하지 않습니다. 설정 확인 없이 활성화하면 앱이 열리지 않습니다.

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

검수는 임시 DB, 루프백 SMTP와 가상 계정을 사용합니다. 기존 360문항을 그대로 확인하고, 추가 240문항은 배포된 기존 문항으로 만든 격리용 자료, 교재 1,500문항은 합성 이미지로 검수합니다. 실제 암호문은 정적 검사에서 SHA-256만 대조합니다.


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
