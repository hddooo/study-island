#!/usr/bin/env python3
"""
study-island 빌드: source/*.html 원본에 '추가만' 하여 배포용 HTML 을 생성한다.

- 원본 바이트는 한 글자도 수정/삭제하지 않는다.
- 주입 블록은 <!-- study-island:begin --> ... <!-- study-island:end --> 로 감싸므로
  해당 블록을 제거하면 원본과 바이트 단위로 동일해야 한다 (scripts/verify.py 가 검사).

사용법: python3 scripts/build.py
"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

BEGIN = "<!-- study-island:begin -->"
END = "<!-- study-island:end -->"

# 과목 등록: id -> (원본 경로, 출력 경로, 사이트 루트까지의 상대경로)
# 새 과목 추가 예) "netsec": ("source/netsec-v1.html", "netsec/index.html", "../")
SUBJECTS: dict[str, tuple[str, str, str]] = {
    "infosec": ("source/infosec-v5.html", "index.html", "./"),
}

DESCRIPTION = "정보보호론 통합학습 — 쉬운 해설 · 빈칸 암기 · 퀴즈 · 실전 기출 (경찰 사이버 경채 대비)"


def head_block(root: str) -> str:
    return (
        f"{BEGIN}\n"
        f'<meta name="description" content="{DESCRIPTION}">\n'
        '<meta name="theme-color" content="#0b0b0b">\n'
        '<meta name="color-scheme" content="dark">\n'
        '<meta name="apple-mobile-web-app-capable" content="yes">\n'
        '<meta name="mobile-web-app-capable" content="yes">\n'
        '<meta name="apple-mobile-web-app-title" content="study-island">\n'
        f'<link rel="icon" href="{root}assets/icons/icon.svg" type="image/svg+xml">\n'
        f'<link rel="icon" href="{root}assets/icons/icon-192.png" sizes="192x192" type="image/png">\n'
        f'<link rel="apple-touch-icon" href="{root}assets/icons/apple-touch-icon.png">\n'
        f'<link rel="manifest" href="{root}manifest.json">\n'
        f'<link rel="stylesheet" href="{root}assets/switcher.css">\n'
        f"{END}\n"
    )


def body_block(subject_id: str, root: str) -> str:
    return (
        f"{BEGIN}\n"
        f'<nav id="subj-bar" aria-label="과목 선택" data-current="{subject_id}" data-root="{root}"></nav>\n'
        f'<script src="{root}assets/subjects.js"></script>\n'
        f'<script src="{root}assets/switcher.js"></script>\n'
        f"{END}\n"
    )


def inject(src: str, subject_id: str, root: str) -> str:
    if BEGIN in src:
        raise ValueError("원본에 이미 study-island 주입 블록이 있습니다 (이중 빌드 방지)")

    # 1) </head> 바로 앞 (원본 <style> 뒤에 와야 CSS 덮어쓰기가 동작)
    i = src.find("</head>")
    if i < 0 or src.count("</head>") != 1:
        raise ValueError("</head> 를 정확히 1개 찾지 못했습니다")
    out = src[:i] + head_block(root) + src[i:]

    # 2) <body ...> 여는 태그 + 개행 바로 뒤
    b = out.find("<body")
    if b < 0:
        raise ValueError("<body> 를 찾지 못했습니다")
    e = out.find(">", b) + 1
    if out[e:e + 1] == "\n":
        e += 1
    return out[:e] + body_block(subject_id, root) + out[e:]


def main() -> int:
    for sid, (src_rel, out_rel, root) in SUBJECTS.items():
        src_path, out_path = ROOT / src_rel, ROOT / out_rel
        src = src_path.read_bytes().decode("utf-8")  # 개행 변환 없이 원본 그대로
        out = inject(src, sid, root)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_bytes(out.encode("utf-8"))
        print(f"[build] {sid}: {src_rel} ({len(src.encode()):,} B) -> {out_rel} ({len(out.encode()):,} B)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
