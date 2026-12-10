#!/usr/bin/env python3
"""
study-island 공통 주입 + v5 무손실 빌드.

- inject(): 원본 HTML 에 '추가만' 한다 (스위처 바·테마·폰트·아이콘·매니페스트).
  주입 블록은 <!-- study-island:begin --> ... <!-- study-island:end --> 로 감싸므로
  블록을 제거하면 원본과 바이트 단위로 같아야 한다 (scripts/verify.py 가 검사).
- 정식 index.html 은 3단 융합본이며 scripts/build_fused.py 가 inject() 를 재사용해 만든다.
- 이 스크립트 단독 실행은 v5 원본(source/infosec-v5.html)의 무손실 비교본을 만든다.

사용법:
  python3 scripts/build.py                      # → preview/v5.html (git·배포 제외, 비교용)
  python3 scripts/build.py --with-patches --out preview/v5-patched.html
"""
from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path

from patches import apply_patches

ROOT = Path(__file__).resolve().parent.parent

BEGIN = "<!-- study-island:begin -->"
END = "<!-- study-island:end -->"

# 과목 등록: id -> (원본 경로, 출력 경로, 사이트 루트까지의 상대경로)
# 새 과목 추가 예) "netsec": ("source/netsec-v1.html", "netsec/index.html", "../")
SUBJECTS: dict[str, tuple[str, str, str]] = {
    "infosec": ("source/infosec-v5.html", "preview/v5.html", "../"),
}

DESCRIPTION = "Research"

# 디자인 시스템 (찍찍 v2 단일축 통합 다크 CSS): Pretendard Variable + assets/study-island-v2.css
PRETENDARD_CSS = "https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"


def site_root(out: Path) -> str:
    """출력 파일 위치에서 사이트 루트(ROOT)까지의 상대 경로. 예) preview/x.html → '../'"""
    rel = os.path.relpath(ROOT, out.resolve().parent)
    return "./" if rel == "." else rel.replace(os.sep, "/") + "/"


def head_block(root: str) -> str:
    return (
        f"{BEGIN}\n"
        f'<meta name="description" content="{DESCRIPTION}">\n'
        '<meta name="theme-color" content="#0f1117">\n'
        '<meta name="color-scheme" content="dark">\n'
        '<meta name="apple-mobile-web-app-capable" content="yes">\n'
        '<meta name="mobile-web-app-capable" content="yes">\n'
        '<meta name="apple-mobile-web-app-title" content="Research">\n'
        f'<link rel="icon" href="{root}assets/icons/icon.svg?v=2" type="image/svg+xml">\n'
        f'<link rel="icon" href="{root}assets/icons/icon-192.png?v=2" sizes="192x192" type="image/png">\n'
        f'<link rel="apple-touch-icon" href="{root}assets/icons/apple-touch-icon.png?v=2">\n'
        f'<link rel="manifest" href="{root}manifest.json">\n'
        f'<link rel="stylesheet" href="{PRETENDARD_CSS}">\n'
        f'<link rel="stylesheet" href="{root}assets/study-island-v2.css">\n'
        f'<link rel="stylesheet" href="{root}assets/crypto-anim.css">\n'
        f'<link rel="stylesheet" href="{root}assets/study-ux.css">\n'
        f'<link rel="stylesheet" href="{root}assets/shorts-player.css">\n'
        f'<link rel="stylesheet" href="{root}assets/mindmap.css?v=20261210b">\n'
        f'<link rel="stylesheet" href="{root}assets/crypto-lab.css">\n'
        f'<link rel="stylesheet" href="{root}assets/visual-cards.css">\n'
        f'<link rel="stylesheet" href="{root}assets/study-focus.css?v=20261210b">\n'
        f'<link rel="stylesheet" href="{root}assets/v010-theme.css?v=20261210b">\n'
        f'<link rel="stylesheet" href="{root}assets/v020-loci.css?v=20261210b">\n'
        f"{END}\n"
    )


def body_block(subject_id: str, root: str) -> str:
    return (
        f"{BEGIN}\n"
        f'<nav id="subj-bar" aria-label="Research Navigation" data-current="{subject_id}" data-root="{root}"></nav>\n'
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


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="study-island 빌드")
    ap.add_argument("--with-patches", action="store_true", help="scripts/patches.py 의 소스 패치 적용 (무손실 아님)")
    ap.add_argument("--out", help="출력 경로 지정 (단일 과목일 때만)")
    args = ap.parse_args(argv)

    if args.out and len(SUBJECTS) != 1:
        ap.error("--out 은 과목이 1개일 때만 쓸 수 있습니다")

    for sid, (src_rel, out_rel, root) in SUBJECTS.items():
        src_path = ROOT / src_rel
        out_path = Path(args.out).resolve() if args.out else ROOT / out_rel
        if out_path == (ROOT / "index.html").resolve():
            ap.error("index.html 은 3단 융합본(scripts/build_fused.py) 전용입니다")
        root = site_root(out_path)
        src = src_path.read_bytes().decode("utf-8")  # 개행 변환 없이 원본 그대로
        applied: list[str] = []
        if args.with_patches:
            src, applied = apply_patches(src)
        out = inject(src, sid, root)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_bytes(out.encode("utf-8"))
        tag = f" [patches: {', '.join(applied)}]" if applied else ""
        print(f"[build] {sid}: {src_rel} ({len(src.encode()):,} B) -> {out_path} ({len(out.encode()):,} B){tag}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
