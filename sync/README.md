# 기기 간 기록 동기화 검수용 브랜치

기본 빌드와 운영판은 연결하지 않는다. 검수용 빌드는 합성 열쇠와 임시 DB로 실행한다. 기존 공개 시험과 비공개 열람 권한은 그대로 유지한다.

## 사용 흐름

1. 모의고사에서 정보보안기사를 열고 기존 개인 인증을 완료한다. 공개 시험은 로그인 없이 풀 수 있다.
2. 각 기기에서 **기기 간 동기화**를 직접 켠다. 인증만으로 기록을 전송하지 않는다. 이때부터의 선택과 읽기 상태만 동기화한다.
3. 다른 기기에서 같은 열쇠로 열고 동기화를 켠다. **이어서 풀기**를 누르면 현재 번호, 답안, 제출 전 선택, 검토 표시를 복원한다. 완료된 풀이는 **채점 결과 보기**로 다시 열 수 있다.
4. 잠그거나 동기화를 끄면 전송을 멈춘다. 이전에 암호화해 둔 대기 기록은 다음 연결 때 다시 보낸다. 기기 잠금 해제와 동기화 선택은 별개다. 공용 기기에서는 개인 열쇠 저장과 동기화를 켜지 않는 편이 안전하다.

## 인증과 데이터

- 별도 계정을 만들지 않는 설계다. 잠금 해제 후에만 WebCrypto로 목적과 호스트가 지정된 요청에 서명한다. 기존 출제·교재 증명은 동기화 요청으로 쓸 수 없다. 앱 비밀번호는 열쇠를 기기 안에서 여는 용도다. 짧은 숫자만으로 원격 사용자를 확인하지 않는다.
- 수신 서버는 미리 승인한 공개 검증키와 무작위 소유자 UUID를 대응시킨다. 요청 본문이나 이메일로 소유자를 고르지 않는다. 소유자 등록, 기존 열쇠의 새 용도 사용, 실환경 DB 접속 정보 설정은 승인 뒤에만 가능하다.
- 대안인 별도 이메일 일회용 로그인은 새 계정, 메일 발송, 교재 접근권과의 별도 연결이 필요하다. 이 브랜치에 추가하지 않았다.
- 보안 경계는 기기의 열쇠 소유다. 열쇠 파일이 유출되면 짧은 비밀번호가 충분한 보호를 제공하지 못한다. 재발급 또는 분실 시 기존 동기화 암호문을 새 열쇠로 자동 복구할 수 없다.
- 잠금 해제 중에만 별도 목적의 비추출 AES-GCM 키가 존재한다. 난수 IV와 이벤트 ID를 인증에 사용한다. 서버에는 불투명한 소유자·사건 ID, 순번, 암호문과 잠깐 쓰는 재전송 방지 기록만 남긴다. 소유자별 크기와 요청 시점은 네트워크에서 추론될 수 있다.
- 암호화 전에도 소주제·문항·판본 ID, 응시 범위, 방문 순서, 선택 번호와 검토 여부만 허용한다. 정답표·점수·원문·해설·사용자 이름·메일·열쇠는 넣지 않는다. 오답과 점수는 그 기기에서 권한을 확인하고 연 문항으로 계산한다. 복원은 문항 ID와 판본 검사가 맞을 때만 가능하다.
- Vercel 릴레이는 고정한 동일 출처의 요청을 설정된 Render HTTPS 호스트 한 곳으로 전달한다. 쿠키와 인증 헤더는 전달하지 않는다. Render는 서명·시간·요청 크기·중복 nonce를 확인한다. 인증 실패는 DB 조회 전에 거부한다.
- Supabase의 비공개 스키마에 강제 RLS를 적용한다. 브라우저용 역할에는 접근권이 없다. DB 접속에는 별도의 제한된 로그인만 허용한다. 서버는 한 트랜잭션 안에서 검증된 소유자 ID를 설정하고 역할을 전환한다. 이 연결은 신뢰 경계 안에 있어야 한다. 관리자 계정이나 service_role 키를 쓰지 않는다.

## 일관성 및 한계

- 브라우저 IndexedDB에 암호화한 불변 이벤트를 저장한다. 같은 이벤트 ID는 재전송해도 한 건이다. 다른 내용으로 바꾸면 거부한다. 소유자별 순번은 DB 행 잠금으로 직렬화한다. 마지막으로 받은 순번 이후만 가져온다.
- 다른 응시는 서로 분리한다. 같은 응시 안에서는 문항별 답과 검토 표시를 따로 합친다. 논리 시계, 이어서 이벤트 UUID 순으로 정렬한다. 같은 답을 동시에 수정한 기록은 확인 대상으로 표시한다. 이미 제출한 결과를 늦게 도착한 미완료 초안으로 되돌리지 않는다.
- 상세 점수는 상·하·전체별로 유지하고 첫 노출은 유사 문항군을 공유한다. 오프라인 기기가 보지 못한 다른 기기의 활동은 다음 연결 전에 알 수 없다. 처음 연결할 때 서버 상태를 모르면 첫 풀이 판정을 보류한다.
- 전송은 활동, 연결 복귀, 탭 복귀, 수동 새로고침 때 진행한다. 서버를 계속 깨워 두지 않는다. 지연, HTML 준비 응답과 일시 오류는 대기열에 남기고 재시도한다. 손상된 저장본이나 인증 실패는 기존 기록을 보존한 채 멈춘다.
- 오프라인 처리는 이미 연 자료의 기록 저장과 재전송에 적용된다. 새 교재 문제와 이미지는 기존 보호 API가 필요하다. 오프라인 전송 전에 브라우저 데이터를 지우거나 기기가 저장을 강제로 차단한 경우 복구를 보장할 수 없다. 기록은 임의 삭제하지 않는다.
- 이 구현은 1인용이다. 기기별 상태를 지속적으로 밀어 넣지 않는다. 긴 세션 도중 다른 기기에서 새로 푼 기록은 목록에서 새로고침한 뒤 확인한다.

## 로컬 재현

Node 24, PostgreSQL 17의 initdb·pg_ctl, Chromium, Playwright용 WebKit을 사용한다. 관리자 권한은 필요 없다. 저장소 루트에서 진행한다.

```sh
node scripts/build.cjs && node scripts/check.cjs
node scripts/build.cjs --sync-lab
cd sync
npm ci --ignore-scripts
npm test
node test/browser.cjs
```

PG_TEST_BIN은 로컬 PostgreSQL 실행 파일 폴더, CHROMIUM_BIN과 WEBKIT_BIN은 각 실행 파일, WEBKIT_LIBS는 WebKit 의존성 경로다. SHOTS는 합성 화면을 저장할 선택 폴더다. 테스트 전용 DB는 임시 Unix 소켓에서만 열린다. 가상 열쇠와 이미지 1,500쌍은 격리 프로세스에서 생성한다. 운영 열쇠나 실제 개인 기록을 입력하지 않는다.

## 배포 전 확인

- 일반 빌드는 실험 모듈을 불러오지 않는다. 검수 빌드는 dist-sync-lab으로 분리한다. 인증 범위와 소유자 설정 승인 전에는 실서비스에 실험 빌드를 올리지 않는다.
- 승인한 개인 무료 프로젝트에서 스키마와 권한을 검사하고 제한 로그인 이름 si_sync_service에만 si_sync_writer 역할을 부여한다. 브라우저나 공개 API에서 DB URL에 접근할 수 없어야 한다. 제한 역할 사용과 TLS 검증이 불가능하면 중단한다.
- Render는 free 웹 서비스, 루트 sync, 빌드 npm ci --omit=dev --ignore-scripts, 실행 npm start, 상태 경로 /health를 사용한다. 상태 경로는 프로세스 생존만 확인한다. 실제 DB 연결은 합성 서명 요청으로 따로 시험한다. 기본 상태는 외부 자원과 연결하지 않는다.
- 서버 전용 설정 이름은 SYNC_DATABASE_URL, SYNC_OWNERS, 필요 시 SYNC_DB_CA이다. Vercel에는 SYNC_RENDER_ORIGIN만 필요하다. 값은 저장소·빌드 출력·테스트 로그에 넣지 않는다. 권한·결제·기존 데이터 이관은 별도 확인한다.
- Render 무료 서비스는 유휴 15분 후 멈출 수 있으며 월 750시간을 워크스페이스에서 공유한다. 대역폭 및 빌드 시간 초과 요금 설정을 별도로 확인한다. 사용자가 허용한 추가 비용은 0원이다.
- 실제 운영 연결 전에는 승인된 별도 검수 키로 두 기기 복원, 무인증 거부, DB 권한 분리, 콜드 스타트와 전송량을 검증한다. 동기화 장애 시 릴레이를 끄고 일반 빌드를 유지할 수 있다. 기록 삭제와 기존 시험 API 수정은 필요 없다.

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
