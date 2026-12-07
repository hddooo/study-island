#!/usr/bin/env python3
"""
study-island 정적 검증 (무손실 · 데이터 수량 · 2024 정답 · 구문)

검사 항목
  1. index.html 에서 주입 블록을 제거하면 source/infosec-v5.html 과 바이트 단위 동일 (무손실)
  2. 콘텐츠 수량: 쉬운해설 53 · 빈칸 857 · 퀴즈 74 · 실전 기출 260 · 소단원 53
  3. 수정된 2024 경찰 경채 정답 20문항 (v4 대비 16문항 정정) 고정값 일치
  4. 인라인 <script> / assets/*.js 의 JS 구문 검사 (node --check)
  5. manifest.json · vercel.json JSON 유효성 및 참조 파일 존재

사용법: python3 scripts/verify.py   (실패 시 exit 1)
"""
from __future__ import annotations

import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BEGIN, END = "<!-- study-island:begin -->", "<!-- study-island:end -->"

EXPECTED = {"ez": 53, "mark": 857, "quiz": 74, "exam": 260, "sec": 53}

# v5 에서 확정된 2024 경찰 경채 공식 정답 (①=1 … ④=4)
ANSWERS_2024 = {
    "2024-01": 3, "2024-02": 2, "2024-03": 2, "2024-04": 2, "2024-05": 4,
    "2024-06": 1, "2024-07": 3, "2024-08": 1, "2024-09": 3, "2024-10": 4,
    "2024-11": 4, "2024-12": 1, "2024-13": 2, "2024-14": 3, "2024-15": 3,
    "2024-16": 2, "2024-17": 4, "2024-18": 2, "2024-19": 3, "2024-20": 2,
}

fails: list[str] = []


def check(cond: bool, msg: str) -> None:
    print(("  OK   " if cond else "  FAIL ") + msg)
    if not cond:
        fails.append(msg)


def strip_injected(s: str) -> str:
    return re.sub(re.escape(BEGIN) + r".*?" + re.escape(END) + r"\n", "", s, flags=re.S)


def grab_const(js: str, name: str):
    key = f"const {name} = "
    a = js.find(key)
    if a < 0:
        raise ValueError(f"{name} 상수를 찾지 못했습니다")
    a += len(key)
    return json.loads(js[a:js.find(";\n", a)])


def main() -> int:
    src = (ROOT / "source/infosec-v5.html").read_bytes().decode("utf-8")
    out = (ROOT / "index.html").read_bytes().decode("utf-8")

    print("[1] 무손실 검사")
    check(out.count(BEGIN) == 2 and out.count(END) == 2, "주입 블록 2개(head/body)")
    check(strip_injected(out) == src, "주입 블록 제거 시 원본과 바이트 단위 동일")

    print("[2] 콘텐츠 수량")
    js = out[out.find("<script>\n{") + len("<script>"):]
    chapters = grab_const(js, "CHAPTERS")
    quizzes = grab_const(js, "QUIZZES")
    exams = grab_const(js, "EXAMS")
    got = {
        "ez": len(re.findall(r'<div class="ez"', out)),
        "mark": len(re.findall(r"<mark\b", out)),
        "quiz": sum(map(len, quizzes.values())),
        "exam": sum(map(len, exams.values())),
        "sec": len(re.findall(r'<section class="sec"', out)) or len(re.findall(r'class="sec"', out)),
    }
    for k, v in EXPECTED.items():
        check(got[k] == v, f"{k}: {got[k]} (기대 {v})")
    check(sum(c["secCount"] for c in chapters) == 53, "CHAPTERS.secCount 합계 53")
    check(sum(c["quizCount"] for c in chapters) == 74, "CHAPTERS.quizCount 합계 74")
    check(sum(c["examCount"] for c in chapters) == 260, "CHAPTERS.examCount 합계 260")
    all_ex = [x for v in exams.values() for x in v]
    check(len({x["id"] for x in all_ex}) == 260, "실전 기출 id 중복 없음")
    check(all(1 <= x["answer"] <= len(x["choices"]) for x in all_ex), "모든 실전 정답이 보기 범위 내")

    print("[3] 2024 정답 고정값")
    m = {x["id"]: x["answer"] for x in all_ex if x["id"].startswith("2024-")}
    check(len(m) == 20, f"2024 문항 수 {len(m)} (기대 20)")
    bad = {k: (m.get(k), v) for k, v in ANSWERS_2024.items() if m.get(k) != v}
    check(not bad, "2024 정답 20/20 일치" + (f" — 불일치 {bad}" if bad else ""))

    print("[4] JS 구문 (node --check)")
    node = shutil.which("node")
    if not node:
        check(False, "node 실행 파일 없음")
    else:
        scripts = re.findall(r"<script>(.*?)</script>", out, flags=re.S)
        targets = []
        with tempfile.TemporaryDirectory() as td:
            for i, body in enumerate(scripts):
                p = Path(td) / f"inline{i}.js"
                p.write_text(body, encoding="utf-8")
                targets.append((f"index.html 인라인 script #{i}", p))
            for p in sorted((ROOT / "assets").glob("*.js")):
                targets.append((str(p.relative_to(ROOT)), p))
            for label, p in targets:
                r = subprocess.run([node, "--check", str(p)], capture_output=True, text=True)
                check(r.returncode == 0, f"{label}" + (f" — {r.stderr.strip()[:300]}" if r.returncode else ""))

    print("[5] manifest / vercel 설정")
    manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
    for icon in manifest.get("icons", []):
        check((ROOT / icon["src"].lstrip("/")).is_file(), f"manifest 아이콘 존재: {icon['src']}")
    check(manifest.get("start_url") in ("/", "./", "/index.html"), "manifest start_url")
    json.loads((ROOT / "vercel.json").read_text(encoding="utf-8"))
    check(True, "vercel.json JSON 유효")
    for ref in re.findall(r'(?:href|src)="\./([^"]+)"', out):
        check((ROOT / ref).is_file(), f"index.html 참조 파일 존재: {ref}")

    print()
    if fails:
        print(f"FAILED ({len(fails)})")
        return 1
    print("ALL PASSED")
    return 0


if __name__ == "__main__":
    sys.exit(main())
