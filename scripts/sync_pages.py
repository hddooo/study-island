#!/usr/bin/env python3
"""
서브페이지(overview/ · netsec/ · db/) 빌드: source/pages/<name>/index.html 원본을 사이트 루트로 복사하면서
다크 테마 통일용 블록만 '추가'한다 (원본 내용은 수정하지 않음).

  <head> 끝(페이지 인라인 <style> 뒤)  : color-scheme 메타 · Pretendard Variable · ../assets/theme.css

주입 블록은 <!-- study-island:begin --> ... <!-- study-island:end --> 로 감싸므로 제거하면 원본과 같아야 한다.

사용법:
  python3 scripts/sync_pages.py [--src source/pages] [--check]
    --check : 파일을 쓰지 않고 현재 루트 페이지가 원본 + 주입과 일치하는지만 검사 (불일치 시 exit 1)
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build import BEGIN, END, PRETENDARD_CSS  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
PAGES = ("overview", "netsec", "db")


def inject_page(src: str) -> str:
    if BEGIN in src:
        raise ValueError("이미 주입 블록이 있습니다")
    if src.count("</head>") != 1 or 'id="subj-bar"' not in src:
        raise ValueError("</head> 1개와 #subj-bar 가 필요합니다")
    # 구 switcher.css 링크가 있으면 v2 통합 CSS 1줄로 대체
    cleaned = src.replace('  <link rel="stylesheet" href="../assets/switcher.css">\n', '')
    head = (
        f"{BEGIN}\n"
        '<meta name="color-scheme" content="dark">\n'
        f'<link rel="stylesheet" href="{PRETENDARD_CSS}">\n'
        '<link rel="stylesheet" href="../assets/study-island-v2.css">\n'
        '<link rel="stylesheet" href="../assets/v010-theme.css">\n'
        '<link rel="stylesheet" href="../assets/v020-loci.css">\n'
        '<script defer src="../assets/v010-chrome.js"></script>\n'
        f"{END}\n"
    )
    return cleaned.replace("</head>", head + "</head>", 1)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="서브페이지 동기화 + 테마 주입")
    ap.add_argument("--src", default=str(ROOT / "source/pages"))
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args(argv)
    src_dir = Path(args.src)
    bad = 0
    for name in PAGES:
        sp, op = src_dir / name / "index.html", ROOT / name / "index.html"
        if not sp.is_file():
            print(f"[sync_pages] 원본 없음: {sp}", file=sys.stderr)
            return 1
        out = inject_page(sp.read_bytes().decode("utf-8"))
        if args.check:
            same = op.is_file() and op.read_bytes().decode("utf-8") == out
            print(f"[sync_pages] {name}/index.html {'일치' if same else '불일치'}")
            bad += not same
        else:
            op.parent.mkdir(parents=True, exist_ok=True)
            op.write_bytes(out.encode("utf-8"))
            print(f"[sync_pages] {sp} -> {op.relative_to(ROOT)} ({len(out.encode()):,} B)")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
