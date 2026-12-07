/*
 * study-island 과목 레지스트리 (단일 진실 공급원)
 *
 * 새 과목 오픈 방법
 *   1) <id>/index.html 을 학습 페이지로 교체 (현재 netsec/ · db/ 는 '준비 중' 안내 페이지)
 *   2) 아래 항목의 ready 를 true 로 변경 → '준비중' 배지 제거
 *
 * path: 사이트 루트 기준 상대 경로 ('' = 루트 index.html). ready 와 무관하게 항상 링크로 이동한다.
 */
window.STUDY_SUBJECTS = [
  { id: 'infosec', name: '정보보호론',         short: '정보보호',        path: '',        ready: true  },
  { id: 'netsec',  name: '시스템네트워크보안', short: '시스템·네트워크', path: 'netsec/', ready: false },
  { id: 'db',      name: '데이터베이스론',     short: 'DB론',            path: 'db/',     ready: false }
];

/* 상단 좌측 Study Island 로고가 이동할 3과목 학습 현황 페이지 */
window.STUDY_OVERVIEW_PATH = 'overview/';
