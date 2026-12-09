/*
 * glossary-tip.js — 비전공자 기초 용어·기호·약어 자동 툴팁 (v1.0.0)
 * - 55개 소단원(.fused .cols) 본문에서 기존 풀이가 없는 기초 용어의 소단원 내 첫 등장 1회에만 툴팁 연결
 * - CSP 준수: inline 핸들러·eval·innerHTML 미사용, ex-tooltip.js의 #ex-tip 팝업 재사용
 */
(function (global) {
  'use strict';
  var doc = global.document;
  var TERMS = [{"key":"XOR","aliases":["⊕","배타적 논리합"],"short":"두 비트가 같으면 0, 다르면 1이 나오는 스위치 연산 (같은 키로 두 번 ⊕하면 원문 복원: 1010⊕0110=1100 → ⊕0110=1010)"},{"key":"mod","aliases":["모듈러","모듈로","나머지 연산"],"short":"시계 바늘이 12를 넘으면 1로 돌아오듯 나눗셈의 '나머지'만 남기는 연산 (예: 15 mod 12 = 3, 21 mod 20 = 1)"},{"key":"≡","aliases":["합동","모듈러 합동"],"short":"같은 수로 나눴을 때 나머지가 똑같다는 기호 (예: 21 ≡ 1 (mod 20)은 21과 1을 20으로 나눈 나머지가 둘 다 1이라는 뜻)"},{"key":"서로소","aliases":["Coprime"],"short":"두 숫자가 1 말고는 공통으로 나눌 수 있는 약수가 없는 관계 (예: 3과 20은 서로소이지만 4와 20은 2·4로 나눠져 서로소가 아님)"},{"key":"역원","aliases":["곱셈 역원","모듈러 역원"],"short":"곱해서 나머지가 1이 되게 만드는 짝꿍 수로, 자물쇠를 되돌려 여는 해독 열쇠 역할 (예: mod 20에서 3×7=21≡1이므로 3의 역원은 7)"},{"key":"φ(n)","aliases":["오일러 피 함수","오일러 함수"],"short":"1부터 n까지 중 n과 겹치는 약수가 없는(서로소) 숫자의 개수 (예: 소수 3·5를 곱한 15는 (3−1)(5−1)=8개이며 RSA 개인키 계산의 핵심)"},{"key":"최대공약수","aliases":["GCD"],"short":"두 수를 동시에 나누어떨어지게 하는 약수 중 가장 큰 수 (예: 12와 18의 최대공약수는 6, 최대공약수가 1이면 두 수는 서로소)"},{"key":"패리티 비트","aliases":["패리티","Parity Bit"],"short":"전송 중 1비트가 뒤집혔는지 확인하려고 1의 개수를 짝수나 홀수로 맞춰 덧붙이는 검사용 꼬리 비트 (예: DES 64비트 키 중 8비트는 패리티라 실제 비밀키는 56비트)"},{"key":"비선형","aliases":["비선형성","Non-linear"],"short":"입력과 출력이 단순 비례나 직선 방정식으로 풀리지 않게 꼬아 놓은 성질 (예: 자판기 번호표처럼 정해진 표로 값을 바꾸는 S-Box가 있어야 연립방정식 해독을 막음)"},{"key":"선형","aliases":["선형성","Linear"],"short":"입력을 더하거나 밀면 출력도 같은 규칙대로 예측 가능하게 변하는 직선적 성질 (예: XOR·자리 이동만 쓰면 방정식으로 키를 거꾸로 풀 수 있음)"},{"key":"패딩","aliases":["Padding","블록 패딩"],"short":"택배 상자 빈틈을 완충재로 채우듯 고정 블록 크기에 모자란 데이터 끝부분에 약속된 바이트를 채우는 작업 (예: 16바이트 블록에 13바이트만 있으면 끝 3칸을 03으로 채움)"},{"key":"IV","aliases":["초기화 벡터","Initialization Vector"],"short":"매번 다른 출발점을 만들어 주는 1회용 랜덤 시작값 (예: 같은 '안녕' 문장도 CBC 첫 블록에 매번 새 IV를 XOR하면 매번 다른 암호문이 나옴)"},{"key":"Nonce","aliases":["비표","nonce","Number used once","난스"],"short":"같은 요청을 복사해 다시 보내는 재전송 공격을 막으려 딱 한 번만 쓰고 버리는 일회용 숫자표 (예: 은행 송금 요청마다 새 Nonce를 붙여 중복 송금 차단)"},{"key":"엔트로피","aliases":["Entropy"],"short":"다음 값이 무엇일지 맞히기 어려운 무작위성의 크기 (예: 생일 '0101'은 엔트로피가 낮아 금방 뚫리지만, 마우스 움직임·열잡음으로 뽑은 256비트 키는 엔트로피가 매우 높음)"},{"key":"시드","aliases":["Seed","초기 시드"],"short":"난수 생성기(PRNG)에 처음 집어넣는 씨앗 숫자로, 같은 씨앗을 넣으면 같은 수열이 그대로 재생됨 (예: 게임 맵 시드처럼 시드가 유출되면 다음 세션키까지 전부 예측됨)"},{"key":"키스트림","aliases":["Keystream"],"short":"비밀키로 끝없이 뽑아내는 0과 1의 난수 테이프로, 평문 비트에 한 칸씩 XOR해 암호화할 때 쓰임 (예: 스트림 암호 RC4나 AES-CTR이 만드는 연속 난수열)"},{"key":"라운드","aliases":["Round"],"short":"반죽을 여러 번 접고 치대듯 블록 암호가 치환·전치 섞기 과정을 한 바퀴 돌리는 단위 (예: DES는 16라운드, AES-128은 10라운드를 반복해 흔적을 지움)"},{"key":"서브키","aliases":["라운드키","Round Key","Subkey"],"short":"원래 비밀키 하나를 매 라운드마다 조금씩 변형해 나눠 쓰는 회차별 열쇠 (예: AES는 마스터 키에서 라운드마다 128비트 라운드키를 뽑아 AddRoundKey에 사용)"},{"key":"평문","aliases":["Plaintext"],"short":"잠그기 전 누구나 눈으로 읽을 수 있는 원래 문서나 데이터 (예: 'HELLO'나 계좌이체 원문처럼 암호화를 거치기 전 상태)"},{"key":"암호문","aliases":["Ciphertext"],"short":"키와 알고리즘으로 뒤섞어 열쇠 없이는 뜻을 알 수 없게 만든 결과물 (예: 평문 'HELLO'를 시저 3칸 이동으로 바꾼 'KHOOR')"},{"key":"비트","aliases":["Bit"],"short":"컴퓨터가 데이터를 표현하는 가장 작은 0 또는 1짜리 스위치 한 칸 (예: 키가 1비트 늘어날 때마다 전수조사 경우의 수는 2배로 뜀)"},{"key":"바이트","aliases":["Byte"],"short":"8개 비트를 한 묶음으로 묶은 데이터 기본 상자 (예: 영문자 1글자가 1바이트이며, AES 블록 128비트는 16바이트 크기)"},{"key":"워드","aliases":["Word"],"short":"CPU나 해시 알고리즘이 한 번에 묶어서 계산하는 비트 덩어리 단위 (예: SHA-256은 32비트 워드, SHA-512는 64비트 워드 단위로 연산)"},{"key":"0x","aliases":["16진수","Hex"],"short":"뒤에 오는 숫자가 0~9와 A~F로 쓰는 16진수임을 알리는 앞표식 (예: 0x36은 10진수 54, 2진수 00110110으로 긴 비트를 4칸씩 줄여 적을 때 사용)"},{"key":"가역","aliases":["비가역","역연산"],"short":"결과만 보고 원래 입력을 거꾸로 되돌릴 수 있으면 가역, 버려진 정보가 있어 되돌릴 수 없으면 비가역 (예: 자리만 바꾼 단순 P-Box는 가역, 비트를 버리는 축소 P-Box와 해시는 비가역)"},{"key":"병렬 처리","aliases":["병렬","Parallel"],"short":"계산대 여러 개를 동시에 열어 줄을 한꺼번에 처리하듯, 앞 블록 결과를 기다리지 않고 여러 블록을 동시 계산하는 방식 (예: CTR 모드는 카운터만 있으면 전 블록 동시 암호화)"},{"key":"순차 처리","aliases":["순차","Sequential"],"short":"이어달리기처럼 앞 단계 결과가 나와야 다음 단계를 시작할 수 있는 직렬 계산 방식 (예: CBC 암호화는 앞 암호문 C₁이 나와야 다음 평문 P₂와 XOR 가능)"},{"key":"오류 전파","aliases":["Error Propagation"],"short":"도미노처럼 전송 중 깨진 1비트 오류가 복호화 때 뒤따르는 블록들까지 연쇄적으로 망가뜨리는 현상 (예: CBC·CFB는 2블록에 번지지만 OFB·CTR은 깨진 1비트만 영향)"},{"key":"의사난수","aliases":["PRNG","의사난수 생성기"],"short":"주사위처럼 완전한 우연은 아니지만 수학 공식으로 겉보기에 무작위처럼 뽑아낸 숫자 (예: 시드값만 비밀로 지키면 세션키·솔트 생성에 활용)"},{"key":"결정적","aliases":["Deterministic"],"short":"동전을 던지지 않고 자판기처럼 같은 입력을 넣으면 언제나 100% 똑같은 출력이 나오는 성질 (예: PRNG와 해시 함수는 결정적이라 같은 시드·원문이면 항상 같은 결과)"},{"key":"세션키","aliases":["Session Key"],"short":"호텔 1박용 카드키처럼 통신 1회 동안만 대량 데이터를 빠르게 암호화하고 끝나면 버리는 일회용 대칭키 (예: HTTPS에서 공개키로 안전하게 합의한 뒤 본문 암호화에 사용)"},{"key":"전수조사","aliases":["전수 공격","Brute Force","무차별 대입"],"short":"자물쇠 번호 0000부터 9999까지 모든 경우를 하나씩 다 눌러 보는 가장 단순한 해독법 (예: 56비트 DES는 뚫렸지만 128비트 AES는 2¹²⁸번이라 현실적으로 불가)"},{"key":"일방향","aliases":["일방향 함수","One-way"],"short":"달걀을 프라이로 굽기는 쉬워도 다시 생달걀로 되돌리기는 불가능하듯, 계산은 쉬우나 역산은 극도로 어려운 성질 (예: 해시값으로 원문을 못 찾고, 곱셈 결과로 소인수분해가 어려움)"},{"key":"빈도 분석","aliases":["Frequency Analysis"],"short":"영어에서 e·t·a가 가장 자주 등장하는 언어 통계를 이용해 암호문 글자 출현 빈도로 원문을 추리하는 해독법 (예: 시저 암호는 글자 빈도가 그대로 남아 쉽게 뚫림)"},{"key":"해시","aliases":["해시값","메시지 다이제스트","Digest"],"short":"책 한 권이든 한 줄이든 고정 길이의 짧은 '디지털 지문'으로 압축하는 일방향 요약값 (예: 파일 1글자만 고쳐도 SHA-256 256비트 지문이 완전히 달라져 변조 탐지)"},{"key":"충돌","aliases":["해시 충돌","Collision"],"short":"서로 다른 두 입력이 우연히 똑같은 해시값(지문)을 만들어 버리는 현상 (예: 가짜 계약서가 진짜 계약서와 같은 MD5 지문을 내면 위조가 통과돼 MD5 사용 금지)"},{"key":"타임스탬프","aliases":["Timestamp"],"short":"문서나 메시지에 찍어 두는 '생성 시각 도장'으로, 유효 시간이 지난 옛 패킷의 재전송을 걸러냄 (예: 커버로스 티켓은 타임스탬프로 5분 지난 재전송을 차단)"},{"key":"순서번호","aliases":["Sequence Number","시퀀스 번호"],"short":"택배 상자에 붙인 '1/5, 2/5' 번호표처럼 패킷 순서를 맞추고 중복·재전송을 막는 일련번호 (예: TCP 조립·IPSec 재전송 방지에 사용)"},{"key":"NP-완전","aliases":["NP-Complete"],"short":"정답을 알려주면 맞는지 검산은 순식간이지만, 처음부터 정답을 찾기는 조합이 폭발해 극도로 어려운 수학 문제군 (예: 배낭 문제 기반 초기 공개키 암호)"},{"key":"SPOF","aliases":["단일 실패 지점","Single Point of Failure"],"short":"외나무다리처럼 그 지점 하나만 고장 나도 전체 시스템이 통째로 멈춰 버리는 치명적 약점 (예: 커버로스 KDC 서버가 1대뿐이면 장애 시 전 사원 로그인 마비)"},{"key":"로그","aliases":["Log","감사 로그"],"short":"건물 출입 대장처럼 시스템에서 누가 언제 어떤 파일·명령에 접근했는지 시간순으로 자동 기록한 파일 (예: /var/log/btmp에 로그인 실패 IP 누적)"},{"key":"감사","aliases":["보안 감사","Audit"],"short":"남겨진 로그와 설정이 보안 규정대로 지켜졌는지 사후에 점검·추적하는 활동 (예: 권한 없는 직원이 고객 DB를 조회했는지 감사 로그로 적발)"},{"key":"토큰","aliases":["Token","인증 토큰"],"short":"매번 신분증을 꺼내는 대신 한 번 확인받은 뒤 발급받아 들고 다니는 디지털 출입 팔찌 (예: OAuth 액세스 토큰, CSRF 방어용 랜덤 토큰)"},{"key":"임계치","aliases":["Threshold"],"short":"경보기가 울리기 시작하는 기준선 숫자 (예: 생체인증 민감도 임계치를 높이면 남을 막지만 본인 거절도 늘고, DDoS 초당 요청 임계치를 넘으면 차단)"},{"key":"라이브러리","aliases":["Library"],"short":"개발자가 매번 처음부터 짜지 않고 가져다 조립해 쓰는 기성품 코드 부품 묶음 (예: 자바 로깅 라이브러리 Log4j, 암호화 라이브러리 OpenSSL)"},{"key":"트랜잭션","aliases":["Transaction"],"short":"계좌이체처럼 '출금과 입금'이 둘 다 성공하거나 둘 다 취소돼야 하는 쪼갤 수 없는 업무 처리 단위 (예: 클락-윌슨 모델은 검증된 트랜잭션으로만 데이터 수정 허용)"},{"key":"커널","aliases":["Kernel","OS 커널"],"short":"건물 중앙 통제실처럼 CPU·메모리·디스크 같은 하드웨어를 직접 통제하고 앱 요청을 중개하는 운영체제의 핵심 심장부 (예: 일반 앱은 시스템 호출로 커널에 파일 열기를 요청)"},{"key":"데몬","aliases":["Daemon","백그라운드 서비스"],"short":"화면에 창을 띄우지 않고 뒤편에서 조용히 상주하며 요청이 오면 즉시 응답하는 백그라운드 서버 프로그램 (예: 리눅스 원격접속 sshd, 예약작업 crond, 웹서버 httpd)"},{"key":"프로세스","aliases":["Process"],"short":"디스크에 잠들어 있던 실행 파일을 메모리에 올려 실제로 돌아가고 있는 작업 1개 단위 (예: 크롬 브라우저나 악성 백도어가 실행되면 각자 고유 번호 PID를 가진 프로세스가 됨)"},{"key":"인터럽트","aliases":["Interrupt"],"short":"일하던 중 비상벨이 울리면 하던 일을 잠시 멈추고 긴급 신호부터 처리하게 CPU를 부르는 알림 (예: 키보드 입력, 네트워크 패킷 도착, 메모리 위반 시 예외 발생)"},{"key":"펌웨어","aliases":["Firmware"],"short":"하드웨어 칩 안에 영구히 구워 넣어 기기를 켜자마자 가장 먼저 동작하는 초저수준 제어 소프트웨어 (예: 메인보드 BIOS/UEFI, 공유기 내부 OS)"},{"key":"i-node","aliases":["inode","아이노드"],"short":"리눅스 파일의 진짜 주민등록카드로 소유자·권한·크기·데이터 위치가 담기며, 파일 이름만 빠져 있음 (예: 하드 링크는 같은 i-node를 공유해 원본을 지워도 데이터가 남음)"},{"key":"권한 상승","aliases":["Privilege Escalation"],"short":"일반 관람객 출입증으로 들어온 뒤 허점을 찔러 관리자(root) 마스터키까지 빼앗아 올라가는 공격 (예: root 소유 SetUID 파일의 버퍼 오버플로우 악용)"},{"key":"퍼미션","aliases":["Permission","파일 권한"],"short":"파일이나 폴더에 대해 누가 읽고(r)·쓰고(w)·실행(x)할 수 있는지 적어 둔 출입 허용표 (예: 리눅스 755는 소유자 전체 허용, 나머지는 읽기·실행만 허용)"},{"key":"8진수","aliases":["Octal"],"short":"0~7 숫자 8개만 쓰는 진법으로, 2진수 3자리(r=4, w=2, x=1)를 숫자 1개로 깔끔히 줄여 적을 때 사용 (예: rwx=4+2+1=7, rw-=6이라 chmod 644로 표기)"},{"key":"바이너리","aliases":["Binary","이진 파일"],"short":"사람이 읽는 텍스트 글자가 아니라 컴퓨터가 바로 해석하는 0과 1의 기계어·구조체 데이터 (예: 리눅스 utmp 로그는 바이너리라 cat으로 열면 깨지고 w·who로 조회)"},{"key":"부트섹터","aliases":["Boot Sector"],"short":"컴퓨터 전원을 켰을 때 OS를 불러오기 위해 하드디스크에서 가장 먼저 읽어 들이는 맨 앞 시동 구역 (예: 부트 바이러스는 이곳에 기생해 OS보다 먼저 실행)"},{"key":"버퍼","aliases":["Buffer"],"short":"데이터가 들어오고 나갈 때 잠시 담아 두는 메모리의 임시 그릇 (예: 10글자짜리 그릇에 100글자를 부어 옆 칸을 덮어쓰는 공격이 버퍼 오버플로우)"},{"key":"스택","aliases":["Stack"],"short":"접시를 위로 쌓고 맨 위부터 꺼내듯 함수의 지역변수와 복귀 주소(RET)를 임시 보관하는 고속 메모리 구역 (예: 함수가 끝나면 스택에 적어 둔 RET 주소로 되돌아감)"},{"key":"힙","aliases":["Heap"],"short":"필요할 때마다 원하는 크기의 빈 공간을 자유롭게 빌려 쓰고 반납하는 동적 메모리 구역 (예: C언어 malloc()으로 실행 중 크기가 정해지는 데이터를 저장)"},{"key":"셸코드","aliases":["Shellcode"],"short":"공격자가 버퍼 오버플로우로 메모리에 몰래 심어 실행시키는 아주 짧은 기계어 명령 조각 (예: 실행되면 공격자에게 관리자 셸(/bin/sh) 화면을 열어 줌)"},{"key":"레지스터","aliases":["Register"],"short":"CPU 뱃속에 붙어 있어 작업 중인 숫자를 찰나 동안 올려놓는 초고속 초소형 임시 서랍 (예: 전원이 꺼지면 가장 먼저 증발해 포렌식 최우선 수집 대상)"},{"key":"캐시","aliases":["Cache"],"short":"자주 쓰는 물건을 창고 대신 책상 위에 꺼내 두듯, 느린 저장소나 원격 조회 결과를 임시 보관해 속도를 높이는 고속 기억 공간 (예: DNS 캐시 오염 시 가짜 사이트로 유도)"},{"key":"휘발성","aliases":["Volatile","휘발성 메모리"],"short":"전원이 꺼지면 안에 들었던 데이터가 흔적도 없이 날아가 버리는 성질 (예: 레지스터·RAM은 휘발성이라 포렌식 시 하드디스크보다 먼저 확보해야 함)"},{"key":"미러링","aliases":["Mirroring","포트 미러링","SPAN"],"short":"거울처럼 원본을 똑같이 실시간 복제하는 기술 (예: RAID 1은 디스크 2대에 똑같이 복제해 장애 대비, 스위치 포트 미러링은 모든 패킷을 IDS·분석 장비로 복사)"},{"key":"미들웨어","aliases":["Middleware"],"short":"운영체제(OS)와 응용 프로그램 사이에서 DB 연결·인증·통신 같은 공통 뒷바라지를 맡아 주는 중간 연결 소프트웨어 (예: 웹애플리케이션 서버 WAS, 메시지 브로커)"},{"key":"오버헤드","aliases":["Overhead"],"short":"본래 일을 처리하기 위해 추가로 소모되는 간접 시간·메모리·CPU 비용 (예: 각자 OS를 띄우는 가상머신은 커널을 공유하는 도커 컨테이너보다 오버헤드가 큼)"},{"key":"패킷","aliases":["Packet"],"short":"긴 짐을 여러 상자에 나눠 주소표를 붙여 보내듯, 네트워크로 전송하기 위해 데이터를 작게 쪼개 포장한 택배 1상자 (예: IP 헤더 + TCP 헤더 + 실제 데이터)"},{"key":"헤더","aliases":["Header"],"short":"택배 상자 겉면에 붙은 송장처럼 출발지·목적지 주소, 크기, 제어 정보가 적힌 패킷 앞부분 (예: 패킷 필터링 방화벽은 겉면 헤더의 IP·포트만 보고 통과 여부 결정)"},{"key":"페이로드","aliases":["Payload"],"short":"택배 상자 겉포장(헤더)을 뜯고 나면 안에 들어 있는 진짜 알맹이 데이터 (예: 종단 간 암호화는 주소 헤더는 두고 페이로드만 암호화)"},{"key":"포트","aliases":["Port"],"short":"IP 주소가 아파트 동·호수라면 그 집 안에서 어느 프로그램으로 들어갈지 지정하는 0~65535번 문 번호 (예: 웹 HTTP는 80, HTTPS는 443, SSH는 22번 포트)"},{"key":"프로토콜","aliases":["Protocol"],"short":"서로 다른 컴퓨터끼리 말뜻이 통하도록 미리 정해 둔 통신 문법과 절차 약속 (예: 웹은 HTTP, 이메일 발송은 SMTP, 신뢰 전송은 TCP)"},{"key":"라우터","aliases":["Router"],"short":"서로 다른 네트워크 갈림길에서 IP 주소표를 보고 패킷이 가장 빠르게 갈 다음 길을 안내해 주는 3계층 교차로 안내원 (예: 가정용 공유기, 사내망-인터넷 경계 라우터)"},{"key":"스위치","aliases":["Switch"],"short":"같은 내부망(LAN)에서 기기별 고유 MAC 주소를 외워 두고 딱 목적지 포트로만 1:1 패킷을 전달하는 2계층 장비 (예: 허브보다 도청이 어렵지만 ARP 스푸핑엔 취약)"},{"key":"허브","aliases":["Hub"],"short":"들어온 전기 신호를 연결된 모든 PC로 확성기처럼 무조건 똑같이 뿌려 주는 구형 1계층 장비 (예: 남의 패킷도 내 랜카드로 다 들어와 스니핑에 매우 취약)"},{"key":"게이트웨이","aliases":["Gateway"],"short":"우리 내부망에서 바깥 인터넷이나 다른 방식의 네트워크로 나가는 정문 출입구 장비 (예: ARP 스푸핑으로 공격자가 가짜 게이트웨이 행세를 하면 모든 외부 트래픽이 가로채임)"},{"key":"NIC","aliases":["랜카드","네트워크 인터페이스 카드"],"short":"컴퓨터가 유선 랜선이나 와이파이 전파로 네트워크 신호를 주고받게 해 주는 물리 통신 부품 (예: 각 NIC마다 고유 MAC 주소가 찍혀 있고, 무차별 모드로 바꾸면 도청 가능)"},{"key":"단편화","aliases":["Fragmentation"],"short":"큰 택배를 좁은 도로에 맞게 여러 조각으로 쪼개 보낸 뒤 도착지에서 다시 조립하는 과정 (예: 오프셋을 일부러 겹치게 조작해 OS를 마비시키는 공격이 Teardrop)"},{"key":"오프셋","aliases":["Offset"],"short":"기준 시작점에서 몇 칸(몇 바이트) 떨어져 있는지를 나타내는 상대 위치 번호 (예: 단편화 패킷이 원래 데이터의 몇 번째 칸에 붙어야 하는지 알려 주는 조립 번호)"},{"key":"대역폭","aliases":["Bandwidth"],"short":"수도관 굵기처럼 1초 동안 네트워크 회선으로 흘려보낼 수 있는 최대 데이터 용량 (예: DDoS로 대역폭을 꽉 채우면 정상 사용자의 접속이 막힘)"},{"key":"대기 큐","aliases":["Queue","Backlog"],"short":"식당 앞 대기줄처럼 먼저 들어온 요청을 순서대로 세워 두고 차례로 처리하는 메모리 대기열 (예: SYN Flooding은 가짜 손님으로 연결 대기 큐를 가득 채워 정상 접속 차단)"},{"key":"인라인","aliases":["Inline","인라인 배치"],"short":"고속도로 한가운데 세운 톨게이트처럼 모든 트래픽이 반드시 장비 내부를 거쳐 지나가게 직렬로 꽂는 배치 (예: IPS는 인라인으로 서서 공격 패킷을 즉석에서 폐기)"},{"key":"프록시","aliases":["Proxy"],"short":"사용자와 서버 사이에 서서 심부름꾼처럼 대신 요청을 보내고 응답을 받아다 주는 대리 중계 서버 (예: 방화벽 프록시가 편지 내용까지 검열하고 내부 PC IP를 숨겨 줌)"},{"key":"DMZ","aliases":["비무장지대","완충 네트워크"],"short":"외부 손님이 드나들어야 하는 웹·메일·DNS 서버만 따로 모아 내부 업무망과 격리해 둔 중간 완충 구역 (예: 웹 서버가 해킹당해도 내부망 DB로 바로 못 넘어가게 차단)"},{"key":"NAT","aliases":["네트워크 주소 변환","Network Address Translation"],"short":"회사 내선번호 여러 개를 대표 전화번호 하나로 묶어 발신하듯, 내부 사설 IP를 외부 공인 IP로 바꿔 주는 기술 (예: IP 절약과 내부 주소 은닉 효과, 단 IPSec AH와 충돌)"},{"key":"서브넷","aliases":["Subnet"],"short":"큰 아파트 단지를 1단지·2단지로 구획하듯, 하나의 큰 네트워크 주소 대역을 관리·보안 목적에 맞게 잘게 나눈 하위 망 (예: 라우터 2대 사이에 DMZ를 둔 스크린드 서브넷)"},{"key":"시그니처","aliases":["Signature","패턴 시그니처"],"short":"범인 지문이나 수배 전단지처럼 특정 악성코드·공격 패킷·파일 형식만이 갖는 고유한 바이트 특징 패턴 (예: 백신·오용 탐지 IDS는 시그니처 대조, 포렌식 카빙은 파일 헤더 시그니처 탐색)"},{"key":"세션","aliases":["Session"],"short":"로그인해서 로그아웃할 때까지 서버가 '방금 그 손님이 맞다'고 기억해 유지하는 대화 상태 (예: 세션 ID가 담긴 쿠키를 훔치면 비밀번호 없이 남의 계정에 들어가는 세션 하이재킹)"},{"key":"쿠키","aliases":["Cookie"],"short":"웹사이트가 내 브라우저에 맡겨 두는 작은 텍스트 메모지로, 재방문 시 자동 제출되어 로그인 상태를 유지함 (예: HttpOnly 옵션을 켜야 XSS 스크립트의 쿠키 탈취 방지)"},{"key":"무상태","aliases":["Stateless"],"short":"손님이 주문을 마칠 때마다 얼굴을 잊는 점원처럼, 서버가 직전 요청을 기억하지 않고 매 요청을 독립 처리하는 성질 (예: HTTP는 무상태라 쿠키·세션으로 로그인 유지)"},{"key":"파라미터","aliases":["Parameter","매개변수"],"short":"요청이나 함수에 함께 실어 보내는 가변 입력값 (예: URL 끝 '?id=10'의 id 값이 파라미터이며, 검증 없이 DB에 넣으면 SQL 인젝션 발생)"},{"key":"인코딩","aliases":["Encoding"],"short":"비밀을 숨기는 암호화가 아니라 전송·표시 호환을 위해 약속된 문자 형식으로 모양만 바꾸는 변환 (예: '<'를 '&lt;'로 바꾸는 HTML 인코딩으로 XSS 무력화)"},{"key":"Base64","aliases":["Radix-64"],"short":"이미지·암호문 같은 이진 데이터를 이메일이나 웹에서 깨지지 않게 영문·숫자 64개 문자로만 바꿔 적는 인코딩 (예: PGP·S/MIME이 암호문을 메일로 보낼 때 변환)"},{"key":"리다이렉트","aliases":["Redirect"],"short":"이쪽 창구 대신 저쪽 주소로 이동하라고 자동으로 경로를 돌려보내는 안내 신호 (예: HTTP 3xx 응답으로 HTTPS로 이동시키거나, ICMP Redirect로 라우팅 경로 우회)"},{"key":"API","aliases":["Application Programming Interface"],"short":"식당 메뉴판과 주문 창구처럼 한 프로그램이 다른 프로그램의 기능을 약속된 규칙대로 호출해 쓰는 공식 통로 (예: 웹 앱이 DB 암호화 API를 호출해 저장 전 암호화)"},{"key":"JSON","aliases":["JavaScript Object Notation"],"short":"'{\"id\":\"kim\"}'처럼 이름과 값을 중괄호로 깔끔하게 짝지어 웹·모바일 서버 간 데이터를 주고받는 경량 텍스트 형식 (예: OIDC 인증 토큰과 최신 REST API 표준)"},{"key":"XML","aliases":["Extensible Markup Language"],"short":"'<user>kim</user>'처럼 여는·닫는 태그로 데이터 구조를 엄격하게 적는 문서 형식 (예: 기업용 SAML 인증서에 쓰이며, 외부 엔티티를 켜 두면 XXE 공격에 취약)"},{"key":"정형적","aliases":["정형 검증","Formal"],"short":"사람의 직관이나 단순 테스트를 넘어 수학 논리식으로 설계에 결함이 없음을 엄밀하게 증명하는 방식 (예: TCSEC A1·CC EAL7 등급이 요구하는 최고 수준 보증)"},{"key":"CTR","aliases":["카운터 모드","Counter Mode"],"short":"1·2·3… 순서 번호(카운터)를 암호기에 넣어 키스트림을 만들고 평문과 XOR하는 고속 병렬 블록 암호 운용 모드 (예: 패딩 불필요·오류 전파 없음·암복호 병렬 가능)"},{"key":"GMAC","aliases":["Galois MAC"],"short":"AES-GCM에서 갈루아 체(GF(2¹²⁸)) 곱셈으로 메시지 위변조를 초고속 검증하는 인증 태그 생성기 (예: 병렬 계산이 가능해 HTTPS·TLS 1.3 무결성 검증에 활용)"},{"key":"인증 태그","aliases":["Authentication Tag","MAC 태그"],"short":"암호문 끝에 붙여 수신자가 데이터 위변조 여부와 송신자 진위를 확인하는 디지털 봉인 스티커 (예: GCM의 GMAC 태그나 CCM의 CBC-MAC 결과값)"},{"key":"CBC-MAC","aliases":[],"short":"블록 암호를 CBC 모드로 연쇄 암호화한 뒤 맨 마지막 암호문 블록을 메시지 인증 코드(MAC)로 쓰는 방식 (예: WPA2 CCM 모드에서 무결성 검증 담당)"},{"key":"AEAD","aliases":["인증 암호화","인증 암호"],"short":"기밀성(암호화)과 무결성·인증(MAC)을 따로 붙이지 않고 한 번에 안전하게 제공하는 현대 암호 방식 (예: GCM·CCM이 대표적이며 헤더 같은 비암호화 부가 데이터까지 위변조 보호)"},{"key":"갈루아","aliases":["Galois","갈루아 체"],"short":"정해진 유한 개의 비트 집합 안에서 덧셈(XOR)과 곱셈이 넘침 없이 딱 떨어지게 닫혀 있는 유한체 수학 연산 (예: AES MixColumns와 GCM의 GMAC 초고속 인증 연산에 사용)"},{"key":"GCM","aliases":["Galois/Counter Mode"],"short":"고속 병렬 CTR 암호화와 갈루아 곱셈 기반 GMAC 인증 태그를 결합한 현대 표준 AEAD 모드 (예: TLS 1.3·HTTPS의 대표 암호화 스위트)"},{"key":"CCM","aliases":["Counter with CBC-MAC"],"short":"CTR 모드 암호화와 CBC-MAC 인증을 하나의 AES 키로 결합한 AEAD 모드 (예: 별도 갈루아 연산기 없이 구현 가능해 와이파이 WPA2 표준에 채택)"},{"key":"KDF","aliases":["키 유도 함수","PBKDF2"],"short":"사용자가 외우는 짧은 패스워드나 공유 비밀에 솔트·반복 해시를 적용해 안전한 고정 길이 암호키를 뽑아내는 함수 (예: PBKDF2·scrypt·Argon2)"},{"key":"KEK","aliases":["키 암호화 키","Key Encryption Key"],"short":"실제 데이터를 암호화하는 키(세션키·DEK)를 안전하게 보관·전송하기 위해 한 번 더 감싸 잠그는 '열쇠 전용 열쇠' (예: 패스워드 기반 암호 PBE에서 세션키 보호에 사용)"},{"key":"솔트","aliases":["Salt"],"short":"같은 비밀번호라도 해시값이 다르게 나오도록 비밀번호 앞뒤에 섞어 주는 사용자별 무작위 문자열 (예: 미리 계산한 레인보우 테이블 공격 무력화)"},{"key":"S-Box","aliases":["치환 상자"],"short":"입력 비트를 정해진 비선형 표에 따라 전혀 다른 비트 조합으로 바꿔 '혼돈(Confusion)'을 만드는 블록 암호 핵심 부품 (예: DES·AES에서 키와 암호문의 직선 관계를 끊어 냄)"},{"key":"P-Box","aliases":["전치 상자"],"short":"입력 비트의 값 대신 위치(배열 순서)를 뒤섞어 1비트 변화가 전체로 퍼지는 '확산(Diffusion)'을 만드는 부품 (예: S-Box와 번갈아 돌려 눈사태 효과 극대화)"},{"key":"Feistel","aliases":["파이스텔"],"short":"데이터 블록을 좌·우 반으로 나눠 한쪽만 라운드 함수로 섞고 서로 교차하는 블록 암호 구조 (예: 암·복호 회로가 동일해 구현이 쉬우며 DES·SEED가 채택)"},{"key":"SPN","aliases":["대입-치환 네트워크"],"short":"블록 전체에 치환(S-Box)과 전치(P-Box)를 동시에 적용해 병렬 처리와 확산 속도를 높인 현대 블록 암호 구조 (예: AES·ARIA가 채택, 복호 시 역함수 필요)"},{"key":"HMAC","aliases":["해시 기반 MAC"],"short":"SHA-256 같은 암호 해시 함수에 비밀키와 패딩(ipad·opad)을 이중으로 섞어 만든 표준 메시지 인증 코드 (예: 길이 확장 공격에 안전하며 TLS·JWT 서명에 널리 사용)"},{"key":"CMAC","aliases":["암호 기반 MAC"],"short":"CBC-MAC의 가변 길이 메시지 취약점을 서브키 2개(K₁·K₂)로 보완한 블록 암호 기반 메시지 인증 코드 (예: AES-CMAC)"},{"key":"PKI","aliases":["공개키 기반구조"],"short":"공개키가 정말 그 사람·기관의 것이 맞는지 인증기관(CA)과 디지털 인증서(X.509)로 보증하고 관리하는 신뢰 인프라 체계 (예: 웹 HTTPS 자물쇠·공동인증서)"},{"key":"CA","aliases":["인증기관","인증 기관"],"short":"사용자의 공개키와 신원 정보를 묶어 자신의 개인키로 디지털 서명해 X.509 인증서를 발급·폐지하는 최상위 신뢰 기관 (예: Let's Encrypt·DigiCert)"},{"key":"RA","aliases":["등록기관","등록 기관"],"short":"CA(인증기관) 대신 앞단에서 신청자의 신분증과 자격을 확인하고 인증서 발급을 대리 요청해 주는 접수 창구 (예: 은행 지점이 신청을 받아 CA에 전달, 직접 발행은 불가)"},{"key":"CRL","aliases":["인증서 폐지 목록"],"short":"유효기간이 남았지만 키 유출 등으로 효력이 취소된 인증서 일련번호를 주기적으로 모아 게시하는 블랙리스트 명단 (예: 다운로드 지연이 있어 실시간 확인엔 OCSP 사용)"},{"key":"OCSP","aliases":["온라인 인증서 상태 프로토콜"],"short":"거대한 CRL 명단을 통째로 받지 않고 특정 인증서 1건의 유효 여부를 서버에 실시간으로 물어 바로 답을 받는 프로토콜 (예: 브라우저 HTTPS 접속 시 즉시 폐지 확인)"},{"key":"KDC","aliases":["키 배포 센터","키 분배 센터"],"short":"모든 사용자와 각자의 비밀키를 미리 나눠 갖고, 통신할 때마다 임시 세션키와 티켓을 발급해 주는 중앙 신뢰 서버 (예: 커버로스에서 AS와 TGS로 구성, 장애 시 SPOF 위험)"},{"key":"TGT","aliases":["티켓 교환권","Ticket Granting Ticket"],"short":"커버로스에서 최초 로그인 시 인증 서버(AS)가 발급하는 '사내 자유이용권 교환 티켓'으로, 다른 서버 티켓을 받을 때 제시함 (예: 타임스탬프가 들어 재전송 방지)"},{"key":"TGS","aliases":["티켓 발급 서버","Ticket Granting Server"],"short":"커버로스에서 사용자가 내민 TGT(교환권)를 확인한 뒤 실제 파일·메일 서버에 들어갈 수 있는 서비스 티켓을 발급해 주는 매표소 서버"},{"key":"DAC","aliases":["임의적 접근통제"],"short":"파일·자원의 소유자가 자기 재량으로 다른 사용자에게 읽기·쓰기 권한을 직접 부여하는 방식 (예: 유닉스 파일 퍼미션·ACL, 트로이목마가 소유자 권한을 악용할 취약점 존재)"},{"key":"RBAC","aliases":["역할 기반 접근통제"],"short":"개인별이 아니라 '팀장·개발자·감사자' 같은 직무 역할(Role)에 권한을 묶어 할당하는 기업 표준 접근통제 (예: 인사이동 시 역할만 바꾸면 권한이 일괄 정비됨)"},{"key":"ABAC","aliases":["속성 기반 접근통제"],"short":"사용자 부서·접속 시간·위치·기기 보안 상태 등 다양한 속성(Attribute) 조합을 실시간 평가해 접근을 허용하는 동적 통제 (예: 클라우드·제로 트러스트 환경 핵심)"},{"key":"ACL","aliases":["접근 제어 목록","접근제어목록"],"short":"특정 파일이나 네트워크 자원 문 앞에 '누가 무엇을 할 수 있는지' 허용·차단 목록을 적어 둔 출입 명부 (예: 접근제어 행렬을 객체(열) 기준으로 분리한 구현)"},{"key":"BLP","aliases":["벨-라파듈라","Bell-LaPadula"],"short":"군사 기밀 유출을 막기 위해 '위로 읽기 금지(No Read Up)'와 '아래로 쓰기 금지(No Write Down)'를 강제하는 기밀성 수학 모델 (예: 무결성은 다루지 않음)"},{"key":"Biba","aliases":["비바 모델"],"short":"오염된 하위 데이터가 상위 중요 문서를 망치지 못하게 '아래로 읽기 금지(No Read Down)'와 '위로 쓰기 금지(No Write Up)'를 강제하는 무결성 수학 모델 (예: BLP와 정반대)"},{"key":"TCB","aliases":["신뢰 컴퓨팅 기반"],"short":"운영체제 안에서 보안 정책을 강제하기 위해 반드시 믿고 검증해야 하는 하드웨어·펌웨어·보안 커널 핵심 요소의 집합 (예: 작고 단순할수록 검증이 쉬움)"},{"key":"ASLR","aliases":["주소 공간 배치 난수화"],"short":"프로그램을 실행할 때마다 스택·힙·라이브러리 메모리 주소를 무작위로 섞어 공격자가 셸코드 점프 주소를 못 맞히게 막는 방어 기법"},{"key":"카나리","aliases":["Canary"],"short":"버퍼와 함수 복귀 주소(RET) 사이에 심어 두는 감시용 랜덤 값으로, 버퍼 오버플로우로 값이 변조되면 즉시 실행을 중단하는 탄광 속 경고새 역할 (예: StackGuard)"},{"key":"IPSec","aliases":["IPsec"],"short":"네트워크 3계층(IP) 패킷 자체를 암호화·인증해 두 지점 사이에 안전한 VPN 터널을 만드는 표준 보안 프로토콜 모음 (예: AH·ESP·IKE로 구성)"},{"key":"AH","aliases":["인증 헤더","Authentication Header"],"short":"IPSec에서 페이로드 암호화 없이 IP 헤더까지 포함해 송신자 인증과 무결성만 검증하는 프로토콜 (예: IP 주소를 바꾸는 NAT 장비와 충돌)"},{"key":"ESP","aliases":["암호화 페이로드","Encapsulating Security Payload"],"short":"IPSec에서 데이터 암호화(기밀성)와 무결성·인증을 함께 제공하며, 외부 IP 헤더는 인증에서 빼 NAT 통과가 가능한 실무 표준 프로토콜"},{"key":"IKE","aliases":["인터넷 키 교환"],"short":"IPSec 통신을 시작하기 전에 양쪽 장비가 디피-헬만 방식으로 암호키와 보안 규칙(SA)을 자동 협상해 주는 열쇠 합의 프로토콜 (예: UDP 500번 포트)"},{"key":"WAF","aliases":["웹 방화벽"],"short":"일반 방화벽이 못 보는 HTTP/HTTPS 웹 요청 알맹이까지 검사해 SQLi·XSS 같은 웹 공격을 앞단에서 차단하는 7계층 전용 방화벽"},{"key":"SIEM","aliases":[],"short":"방화벽·IDS·서버 등 수많은 보안 장비 로그를 한곳에 모아 상관분석으로 숨은 침해 징후를 실시간 탐지하는 통합 보안 관제 플랫폼"},{"key":"SQLi","aliases":["SQL 인젝션","SQL Injection"],"short":"웹 입력창에 악성 SQL 문장을 끼워 넣어 DB 조회·조작·로그인 우회를 일으키는 주입 공격 (예: Prepared Statement 바인딩 변수로 근본 차단)"},{"key":"XSS","aliases":["크로스 사이트 스크립팅"],"short":"게시판이나 URL에 악성 자바스크립트를 심어 피해자 브라우저에서 실행시켜 세션 쿠키를 훔치는 공격 (예: HTML 특수문자 인코딩과 HttpOnly 쿠키로 방어)"},{"key":"CSRF","aliases":["사이트 간 요청 위조"],"short":"이미 로그인된 사용자가 악성 링크를 열면 브라우저가 쿠키를 자동 첨부해 본인도 모르게 송금·비번 변경 요청을 보내게 속이는 공격 (예: CSRF 토큰·SameSite 쿠키로 방어)"},{"key":"SSRF","aliases":["서버 측 요청 위조"],"short":"공격자가 웹 서버에 조작된 URL을 건네 서버가 대신 내부망이나 클라우드 메타데이터 주소로 요청을 보내게 만드는 공격 (예: 허용 도메인 화이트리스트로 차단)"},{"key":"PFS","aliases":["전방향 안전성","완전 순방향 비밀성"],"short":"통신마다 1회용 임시 키(ECDHE)로 세션키를 합의해, 나중에 서버 장기 개인키가 유출돼도 과거에 도청해 둔 암호문은 절대 복호화할 수 없는 성질 (예: TLS 1.3 필수)"},{"key":"SET","aliases":["전자지불 프로토콜"],"short":"비자·마스터카드가 만든 신용카드 안전 결제 프로토콜로, 주문정보(OI)와 결제정보(PI)를 이중 서명으로 분리해 상점엔 카드번호를, 은행엔 구매목록을 숨김"},{"key":"EAL","aliases":["평가보증등급"],"short":"공통평가기준(CC)에서 보안 제품의 설계·시험·검증 수준을 EAL1(기능 시험)부터 EAL7(정형 검증)까지 7단계로 매긴 보증 성적표"},{"key":"ISMS-P","aliases":["정보보호 및 개인정보보호 관리체계"],"short":"기업이 정보자산과 개인정보를 안전하게 보호하는 관리·기술·물리적 절차를 갖췄는지 검증해 인증하는 국내 통합 보안 관리체계 (예: 유효기간 3년, 매년 사후심사)"}];

  var SKIP_TAGS = { SVG: 1, SCRIPT: 1, STYLE: 1, A: 1, BUTTON: 1, H3: 1, H4: 1, H5: 1, CODE: 1 };
  var SKIP_SEL = 'svg, .dim, .ex, .ex-a, .ux-ex-notes, .ux-btn, .ux-kv, .ca-wrap, .sp-card, .cl-sec-cta, .cl-calc-k, .cl-fold-sum, .cl-inline-head, .cl-fold-foot, .cl-card-inline, .vc-card, #vc-lightbox, .tip-src, .ux-en, .ux-tech-hd, .ux-4k, .ux-sub-lbl, .ux-memo-tag';

  // 긴 토큰 우선 정렬 (비선형 > 선형, 패리티 비트 > 패리티, 세션키 > 세션)
  var TOKENS = [];
  TERMS.forEach(function (t, idx) {
    var list = [t.key].concat(t.aliases || []);
    list.forEach(function (tok) {
      if (!tok) return;
      TOKENS.push({ tok: tok, idx: idx, isAscii: /^[A-Za-z0-9_/-]+$/.test(tok), isKor: /^[가-힣]/.test(tok), isHex: tok === '0x' });
    });
  });
  TOKENS.sort(function (a, b) { return b.tok.length - a.tok.length; });

  function isWordCharAscii(ch) { return !!ch && /[A-Za-z0-9_]/.test(ch); }
  function isKorChar(ch) { return !!ch && /[가-힣]/.test(ch); }

  function validBoundary(str, pos, entry) {
    var before = pos > 0 ? str[pos - 1] : '';
    var after = pos + entry.tok.length < str.length ? str[pos + entry.tok.length] : '';
    if (entry.isHex) {
      return !isWordCharAscii(before) && /[0-9A-Fa-f]/.test(after);
    }
    if (entry.isAscii) {
      if (entry.tok === 'CA' && before === '/' && str.slice(Math.max(0, pos - 5), pos) === 'CSMA/') return false;
      return !isWordCharAscii(before) && !isWordCharAscii(after);
    }
    if (entry.isKor) {
      return !isKorChar(before);
    }
    return true;
  }

  function findNextMatch(str, startPos, seenTerms) {
    var best = null;
    for (var i = 0; i < TOKENS.length; i++) {
      var entry = TOKENS[i];
      if (seenTerms[entry.idx]) continue;
      var pos = str.indexOf(entry.tok, startPos);
      while (pos !== -1) {
        if (validBoundary(str, pos, entry)) {
          if (!best || pos < best.pos || (pos === best.pos && entry.tok.length > best.entry.tok.length)) {
            best = { pos: pos, entry: entry };
          }
          break;
        }
        pos = str.indexOf(entry.tok, pos + 1);
      }
    }
    return best;
  }

  function shouldSkipNode(node) {
    var p = node.parentElement;
    if (!p) return true;
    if (p.closest && p.closest(SKIP_SEL)) return true;
    while (p && p.classList && !p.classList.contains('cols')) {
      if (SKIP_TAGS[(p.tagName || '').toUpperCase()]) return true;
      p = p.parentElement;
    }
    return false;
  }

  function processCols(cols) {
    var seenTerms = {};
    var count = 0;
    var nodes = [];
    var walker = doc.createTreeWalker(cols, global.NodeFilter.SHOW_TEXT, null, false);
    var cur;
    while ((cur = walker.nextNode())) {
      if (!cur.nodeValue || !cur.nodeValue.trim()) continue;
      if (shouldSkipNode(cur)) continue;
      nodes.push(cur);
    }

    nodes.forEach(function (textNode) {
      var str = textNode.nodeValue;
      var m = findNextMatch(str, 0, seenTerms);
      if (!m) return;

      var frag = doc.createDocumentFragment();
      var cursor = 0;
      while (m) {
        if (m.pos > cursor) {
          frag.appendChild(doc.createTextNode(str.slice(cursor, m.pos)));
        }
        var tokLen = m.entry.tok.length;
        var span = doc.createElement('span');
        span.className = 'ex-a gl-a';
        span.setAttribute('tabindex', '0');
        span.setAttribute('aria-expanded', 'false');
        span.setAttribute('aria-describedby', 'ex-tip');
        span.textContent = str.slice(m.pos, m.pos + tokLen);
        span.__ex = '[기초 용어] ' + TERMS[m.entry.idx].short;
        frag.appendChild(span);

        seenTerms[m.entry.idx] = true;
        count++;
        cursor = m.pos + tokLen;
        m = findNextMatch(str, cursor, seenTerms);
      }
      if (cursor < str.length) {
        frag.appendChild(doc.createTextNode(str.slice(cursor)));
      }
      if (textNode.parentNode) {
        textNode.parentNode.replaceChild(frag, textNode);
      }
    });
    return count;
  }

  var attached = 0;
  function init() {
    var list = doc.querySelectorAll('section.sec .fused .cols');
    for (var i = 0; i < list.length; i++) {
      attached += processCols(list[i]);
    }
    global.GlossaryTip = { version: '1.1.0', count: TERMS.length, attached: attached };
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
