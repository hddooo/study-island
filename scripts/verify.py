#!/usr/bin/env python3
"""
study-island 정적 검증 — 정식 index.html(3단 융합본) 기준

  1. 원본 보존·재현성: source/infosec-v5.html 해시 고정 / build_fused 재빌드 결과 == index.html (바이트)
     inject() 무손실: 주입 블록 제거 시 원본과 동일 / 서브페이지 = QA 원본 + 주입 (원본 있을 때)
  2. 콘텐츠 수량: 소단원 53 · 3단 융합 53 · .ez 0 · 빈칸 857 · 퀴즈 74 · 실전 260 · Tip/.ex = 입력과 일치
  3. 2024 경찰 경채 정답 20문항 고정값
  4. 패치·토글: resume-esc(esc) · '풀이:표시' 라벨 · 760px #mode 숨김 · .hide-ez .fused .ex 규칙
  5. JS 구문: 인라인 <script> 전부(4개 페이지) + assets/*.js + tests/*.js (node --check)
  6. 배포 설정: manifest · vercel.json CSP(jsdelivr 포함)/HSTS/캐시
  7. 4개 페이지 공통: 다크 단일 theme.css · Pretendard · 스위처 / 로컬 참조 파일 전부 존재 (404 0) / overview 구성

사용법: python3 scripts/verify.py   (실패 시 exit 1)
"""
from __future__ import annotations

import hashlib
import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from urllib.parse import urljoin, urlparse

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
from build import BEGIN, END, PRETENDARD_CSS, inject  # noqa: E402
import build_fused  # noqa: E402
from patches import PATCHES, fused_patches  # noqa: E402

V5_SHA256 = "2a112c8281427fdd13067181b2a3c571462fee824e97a74a60123b4bb01597f3"
PAGES = {"/": "index.html", "/overview/": "overview/index.html", "/netsec/": "netsec/index.html", "/db/": "db/index.html"}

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


def read(rel: str) -> str:
    return (ROOT / rel).read_bytes().decode("utf-8")


def strip_injected(s: str) -> str:
    return re.sub(r"\n?" + re.escape(BEGIN) + r".*?" + re.escape(END) + r"\n?", lambda m: "", s, flags=re.S)


def grab_const(js: str, name: str):
    key = f"const {name} = "
    a = js.index(key) + len(key)
    return json.loads(js[a:js.find(";\n", a)])


def main() -> int:
    src = read("source/infosec-v5.html")
    idx = read("index.html")
    node = shutil.which("node")

    print("[1] 원본 보존 · 재현성 · 무손실")
    check(hashlib.sha256(src.encode()).hexdigest() == V5_SHA256, "source/infosec-v5.html 원본 해시 일치 (v5 보존)")
    args = build_fused.make_parser().parse_args([])
    rebuilt, report = build_fused.build(args)
    check(rebuilt == idx, "build_fused 재빌드 == index.html (바이트 단위, 입력 source/fused/*)")
    v5 = inject(src, "infosec", "./")
    check(v5.count(BEGIN) == 2 and re.sub(re.escape(BEGIN) + r".*?" + re.escape(END) + r"\n", "", v5, flags=re.S) == src,
          "inject() 무손실: 주입 블록 제거 시 v5 원본과 동일")
    r = subprocess.run([sys.executable, str(ROOT / "scripts/sync_pages.py"), "--check"], capture_output=True, text=True)
    check(r.returncode == 0, "서브페이지 3종 = source/pages 원본 + 테마 주입 (sync_pages --check)")

    print("[2] 콘텐츠 수량 (index.html)")
    js = idx[idx.find("<script>\n{") + len("<script>"):]
    chapters, quizzes, exams = (grab_const(js, n) for n in ("CHAPTERS", "QUIZZES", "EXAMS"))
    all_ex = [x for v in exams.values() for x in v]
    got = {
        "소단원": idx.count('<section class="sec"'),
        "3단 융합": len(re.findall(r'<div class="fused(?: ez-def)?">', idx)),
        "1. 정의": idx.count('<div class="fz def">'),
        "2. 내용": idx.count('<div class="fz body">'),
        ".ez 잔존": idx.count('<div class="ez">'),
        "빈칸 mark": len(re.findall(r"<mark>", idx)),
        "퀴즈": sum(map(len, quizzes.values())),
        "실전": len(all_ex),
    }
    want = {
        "소단원": report["sections"],
        "3단 융합": report["fused"],
        "1. 정의": report["fused"],
        "2. 내용": report["fused"],
        ".ez 잔존": 0,
        "빈칸 mark": report["marks_after"],
        "퀴즈": report["quizzes"],
        "실전": 260,
    }
    for k, v in want.items():
        check(got[k] == v, f"{k}: {got[k]} (기대 {v})")
    n_tip, n_ex = idx.count('<div class="fz tip">'), idx.count('class="ex"')
    check(n_tip == len(report["tip_sections"]), f"3. Tip: {n_tip}개 단원 (입력 exam_tips 키 {len(report['tip_sections'])})")
    check(n_ex == report["ex_count"], f".ex 인라인 풀이 {n_ex} (입력 {report['ex_count']})")
    ch_map = {c["id"]: c for c in chapters}
    check(len(chapters) == 8 and sum(c["secCount"] for c in chapters) == report["sections"] and sum(c["quizCount"] for c in chapters) == report["quizzes"]
          and sum(c["examCount"] for c in chapters) == 260, f"CHAPTERS 8개 큰 목차 · 합계 {report['sections']} / {report['quizzes']} / 260")
    check(ch_map.get("p2", {}).get("secCount") == 6 and ch_map.get("p2", {}).get("examCount") == 38
          and ch_map.get("p2b", {}).get("secCount") == 8 and ch_map.get("p2b", {}).get("examCount") == 59,
          "암호학 1/2 분할 일치 (p2: 6단원/38기출 · p2b: 8단원/59기출)")
    check(len({x["id"] for x in all_ex}) == 260 and all(1 <= x["answer"] <= len(x["choices"]) for x in all_ex),
          "실전 id 중복 없음 · 정답 범위 정상")
    ex_by_id = {x["id"]: x for x in all_ex}
    n_png = sum(1 for x in all_ex if x.get("img"))
    check(n_png == 11, f"기출 내장 PNG: {n_png}개 (원본 5 + 복원 6)")
    check(ex_by_id["G2025-19"]["part"] == "p5" and ex_by_id["2022-07"]["part"] == "p3" and "사용하지 않는다" in ex_by_id["2018-13"]["choices"][1],
          "기출 핵심 결함 교정 확인 (G2025-19 part=p5, 2022-07 part=p3, 2018-13 원문 복구)")
    toc_links = re.findall(r'<div class="ch-sub">.*?</div>', idx, re.S)
    toc_hrefs = re.findall(r'href="#(p\d+-\d+)"', "".join(toc_links))
    check(len(toc_hrefs) == report["sections"] and "p1-6" in toc_hrefs and "p4-8" in toc_hrefs and "모바일·IoT 보안" in "".join(toc_links),
          f"정적 TOC 하위 목차 링크 {len(toc_hrefs)}개 동기화 (p1-6·p4-8·p4-7 제목 반영)")
    meta_ok = all(f'href="#quiz-{c["id"]}">2. 퀴즈 {c["quizCount"]}</a>' in idx and f'href="#exam-{c["id"]}">3. 실전 {c["examCount"]}</a>' in idx for c in chapters)
    check(meta_ok, "정적 TOC 퀴즈·실전 배지 수치가 CHAPTERS와 100% 일치")
    q_by_id = {q["id"]: q for items in quizzes.values() for q in items}
    check(q_by_id["q1-10"]["sec"] == "p1-6" and q_by_id["q4-10"]["secTitle"] == "모바일·IoT 보안",
          "퀴즈 링크 동기화 (q1-10→p1-6, q4-10 모바일·IoT 보안)")

    print("[3] 2024 정답 고정값")
    m = {x["id"]: x["answer"] for x in all_ex if x["id"].startswith("2024-")}
    bad = {k: (m.get(k), v) for k, v in ANSWERS_2024.items() if m.get(k) != v}
    check(len(m) == 20 and not bad, "2024 정답 20/20 일치" + (f" — 불일치 {bad}" if bad else ""))

    print("[4] 패치 · 토글 · v2 단일축 CSS")
    for p in PATCHES + fused_patches(False):
        check(p.new in idx and p.old not in idx, f"패치 적용: {p.id}")
    v2 = read("assets/study-island-v2.css")
    check("header #mode" in v2 and "display: none" in v2, "v2 단일축: #mode 상시 숨김 규칙 존재")
    check(idx.count('<div class="cols u-grid">') == 0 and idx.count('<br class="sb">') == 0,
          "5종 혼합 그리드(u-grid) 0건 · 강제 줄바꿈(br.sb) 0건")
    check("body .fused .ex { display: none; }" in v2 and ".hide-ez .ex-a" in v2 and "#ex-tip" in v2,
          ".ex 인라인 숨김 · 툴팁(#ex-tip) · 풀이 토글(.hide-ez .ex-a) v2 통합 CSS")
    check(idx.count('assets/ex-tooltip.js') == 1 and idx.find('assets/ex-tooltip.js') > idx.rfind('</section>'),
          "ex-tooltip.js 본문 뒤(</body> 앞)에서 로드")

    print("[5] JS 구문 (node --check)")
    if not node:
        check(False, "node 실행 파일 없음")
    else:
        targets = []
        with tempfile.TemporaryDirectory() as td:
            for path, rel in PAGES.items():
                for i, body in enumerate(re.findall(r"<script>(.*?)</script>", read(rel), flags=re.S)):
                    f = Path(td) / f"{rel.replace('/', '_')}_{i}.js"
                    f.write_text(body, encoding="utf-8")
                    targets.append((f"{rel} 인라인 #{i}", f))
            for f in sorted([*(ROOT / "assets").glob("*.js"), *(ROOT / "tests").glob("*.js")]):
                targets.append((str(f.relative_to(ROOT)), f))
            for label, f in targets:
                r = subprocess.run([node, "--check", str(f)], capture_output=True, text=True)
                check(r.returncode == 0, label + (f" — {r.stderr.strip()[:200]}" if r.returncode else ""))

    print("[6] manifest / vercel.json")
    manifest = json.loads(read("manifest.json"))
    check(all((ROOT / i["src"].lstrip("/")).is_file() for i in manifest["icons"]) and manifest["start_url"] == "/",
          f"manifest 아이콘 {len(manifest['icons'])}개 존재 · start_url /")
    vercel = json.loads(read("vercel.json"))
    hdrs = {h["key"]: h["value"] for rule in vercel["headers"] for h in rule["headers"]
            if rule["source"] in ("/(.*)", "/((?!assets/icons/).*)")}
    csp = dict((d.split(" ", 1) + [""])[:2] for d in (x.strip() for x in hdrs.get("Content-Security-Policy", "").split(";")) if d)
    check("https://cdn.jsdelivr.net" in csp.get("style-src", "") and "https://cdn.jsdelivr.net" in csp.get("font-src", ""),
          "CSP style-src·font-src 에 https://cdn.jsdelivr.net 허용")
    check("'unsafe-inline'" in csp.get("script-src", "") and "https://fonts.googleapis.com" in csp.get("style-src", "")
          and "data:" in csp.get("img-src", "") and csp.get("frame-ancestors") == "'none'",
          "CSP 인라인·Google Fonts·data: 이미지·frame-ancestors 'none'")
    check(hdrs.get("Strict-Transport-Security", "").startswith("max-age=") and
          hdrs.get("Cache-Control") == "public, max-age=0, must-revalidate", "HSTS · HTML Cache-Control")

    print("[7] 4개 페이지 공통 연결 · 로컬 참조 (404 0)")
    for path, rel in PAGES.items():
        html = read(rel)
        root = "./" if rel == "index.html" else "../"
        need = [PRETENDARD_CSS, f'{root}assets/study-island-v2.css', f'{root}assets/switcher.js', 'id="subj-bar"']
        miss = [n for n in need if n not in html]
        check(not miss, f"{path}: v2 단일 통합 CSS·폰트·스위처 연결" + (f" — 누락 {miss}" if miss else ""))
        check("theme-toggle" not in html and 'data-theme="light"' not in html, f"{path}: 라이트 모드/토글 없음 (다크 단일)")
        refs = set(re.findall(r'(?:href|src)="([^"#][^"]*)"', html))
        missing = []
        for ref in refs:
            if ref.startswith(("http:", "https:", "data:", "mailto:", "${")):
                continue
            url = urlparse(urljoin("http://x" + path, ref)).path
            f = ROOT / url.lstrip("/")
            if not (f.is_file() or (f / "index.html").is_file() or Path(str(f).rstrip("/") + ".html").is_file()):
                missing.append(ref)
        check(not missing, f"{path}: 로컬 참조 {len(refs)}개 모두 존재" + (f" — 없음 {missing}" if missing else ""))
    check((ROOT / "assets/study-island-v2.css").is_file() and not (ROOT / "assets/theme-toggle.js").exists(), "assets/study-island-v2.css 존재 · theme-toggle.js 제거")
    ov = read("overview/index.html")
    hubs = re.findall(r'href="\.\./#hub-(p(?:2b|[1-7]))"', ov)
    check(hubs == ["p1", "p2", "p2b", "p3", "p4", "p5", "p6", "p7"], "overview: 단원 8개 → 단원 메뉴(#hub-p1~p7, p2b 포함) 링크")
    check(all(k not in ov for k in ("kpi-grid", "parts-list", "store-key", "localStorage: srv")), "overview: 단원별 진도 카운터·KPI·저장소 키 표기 제거")

    print()
    if fails:
        print(f"FAILED ({len(fails)})")
        return 1
    print("ALL PASSED")
    return 0


if __name__ == "__main__":
    sys.exit(main())
