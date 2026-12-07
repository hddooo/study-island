/*
 * study-island 과목 레지스트리 (단일 진실 공급원)
 *
 * 새 과목 추가 방법
 *   1) <id>/index.html 생성 (scripts/build.py 의 SUBJECTS 에 source 등록 후 빌드)
 *   2) 아래 항목의 ready 를 true 로 변경
 *
 * path: 사이트 루트 기준 상대 경로 ('' = 루트 index.html)
 */
window.STUDY_SUBJECTS = [
  { id: 'infosec', name: '정보보호론',         short: '정보보호',   path: '',        ready: true  },
  { id: 'netsec',  name: '시스템네트워크보안', short: '시스템·네트워크', path: 'netsec/', ready: false },
  { id: 'db',      name: '데이터베이스론',     short: 'DB론',       path: 'db/',     ready: false }
];
