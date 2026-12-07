#!/usr/bin/env python3
"""
3단 융합 빌드: 기존 '쉽게 이해하기'(.ez) 박스를 제거하고 각 소단원을 3단 구조로 다시 만든다.

    1. 정의                          .fused > .fz.def   ← 입력 intro (텍스트)
    2. 내용                          .fused > .fz.body  ← 입력 colsHtml (.cols 안, .ex 보충설명 포함)
    3. (Tip) 시험에는 이렇게 나와요   .fused > .fz.tip   ← exam_tips 에 키가 있는 단원만

입력 (기본: 저장소 안 source/fused/ — 빌드 재현성 확보용 사본)
  --p1p3  source/fused/merged_p1_p3.json            {"p1-1": {"intro": str, "colsHtml": str}, ...}
  --p4p7  source/fused/merged_p4_p7_trimmed.json    (같은 스키마)
  --tips  source/fused/exam_tips.json               {"p1-1": <팁>, ...}   (키 없음 → 3. Tip 생략)
          <팁> 허용 형식: str | [str | {tip|text|exp|summary, src|source|exam, num}] | {"tips"|"items": [...]}
          '_' 로 시작하는 키는 메타데이터로 보고 무시한다.

출력
  기본 index.html (정식 배포본). source/ 아래로는 출력 거부 (원본 v5·입력 보존)
  --dry-run: 파일을 쓰지 않고 검증·요약만 출력
  --report PATH: 빌드 요약(JSON) 저장 → tests/e2e.js 가 기대값으로 사용

'풀이:표시' 토글
  원본 '쉽게:표시'(#ezb) 버튼을 '풀이:표시'로 바꿔(patches.fused_patches, 항상 적용) .ex 인라인 풀이를 켜고 끈다.
  --toggle-def 를 주면 1. 정의 블록도 같은 버튼으로 함께 숨긴다 (.fused 에 ez-def 클래스).

무결성 검사 (하나라도 실패하면 exit 1, 파일 미작성)
  - 원본 소단원 53개가 모두 [sec-bar][.ez][.cols] 구조로 매칭될 것
  - 입력 키 = 원본 소단원 id (누락·중복·미지 키 없음), intro/colsHtml 비어 있지 않음
  - colsHtml 태그 짝 균형
  - 결과물에 .ez 0개, .fused 53개, 소단원 영역 밖 바이트는 (패치·스위처 적용된) 원본과 동일
  - 인라인 <script> JS 구문 (node --check, node 있을 때)
"""
from __future__ import annotations

import argparse
import html
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from html.parser import HTMLParser
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build import BEGIN, END, inject  # noqa: E402
from patches import apply_patches, fused_patches  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent

H_DEF = "1. 정의"
H_BODY = "2. 내용"
H_TIP = "3. (Tip) 시험에는 이렇게 나와요"

SEC_RE = re.compile(
    r'(?P<open><section class="sec" id="(?P<id>[^"]+)"[^>]*>)'
    r'(?P<bar><div class="sec-bar">.*?</div>)'
    r'(?P<ez><div class="ez">.*?</ul></div>)'
    r'<div class="cols">(?P<cols>.*?)</div>'
    r'(?P<close></section>)',
    re.S,
)

VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}
# 팁/정의 텍스트에서 그대로 살려 둘 인라인 태그 (속성 없는 형태만)
INLINE_OK = ("mark", "b", "strong", "em", "code")


class BuildError(Exception):
    pass


# ---------------------------------------------------------------- 입력 처리
def load_json(path: Path, label: str) -> dict:
    if not path.is_file():
        raise BuildError(f"{label} 파일 없음: {path}")
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        raise BuildError(f"{label} JSON 파싱 실패: {path}: {e}") from e
    if not isinstance(data, dict):
        raise BuildError(f"{label} 최상위는 객체(dict)여야 함: {path}")
    return {k: v for k, v in data.items() if not k.startswith("_")}


def safe_inline(text: str) -> str:
    """전부 이스케이프한 뒤 허용된 인라인 태그(<mark> 등, 속성 없음)와 <br>만 되살린다."""
    out = html.escape(str(text), quote=False)
    for t in INLINE_OK:
        out = out.replace(f"&lt;{t}&gt;", f"<{t}>").replace(f"&lt;/{t}&gt;", f"</{t}>")
    out = re.sub(r"&lt;br\s*/?&gt;", "<br>", out)
    return out


def normalize_tips(raw) -> list[tuple[str, str]]:
    """여러 입력 형식을 [(팁 텍스트, 출처)] 로 통일한다."""
    if raw is None:
        return []
    if isinstance(raw, dict):
        raw = raw.get("tips", raw.get("items", []))
    if isinstance(raw, str):
        raw = [raw]
    if not isinstance(raw, list):
        raise BuildError(f"지원하지 않는 팁 형식: {type(raw).__name__}")
    out: list[tuple[str, str]] = []
    for it in raw:
        if isinstance(it, str):
            text, src = it, ""
        elif isinstance(it, dict):
            text = next((it[k] for k in ("tip", "text", "exp", "summary") if it.get(k)), "")
            src = str(next((it[k] for k in ("src", "source", "exam") if it.get(k)), ""))
            if src and it.get("num") is not None:
                src = f"{src} #{it['num']}"
        else:
            raise BuildError(f"지원하지 않는 팁 항목 형식: {type(it).__name__}")
        if str(text).strip():
            out.append((str(text).strip(), src.strip()))
    return out


class BalanceChecker(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.stack: list[str] = []
        self.errors: list[str] = []

    def handle_starttag(self, tag, attrs):
        if tag not in VOID:
            self.stack.append(tag)

    def handle_startendtag(self, tag, attrs):  # <line .../> 같은 SVG 자기닫힘
        pass

    def handle_endtag(self, tag):
        if tag in VOID:
            return
        if self.stack and self.stack[-1] == tag:
            self.stack.pop()
        else:
            self.errors.append(f"</{tag}> (열린 태그: {self.stack[-1] if self.stack else '없음'})")


def check_balanced(fragment: str) -> list[str]:
    p = BalanceChecker()
    p.feed(fragment)
    p.close()
    return p.errors + [f"<{t}> 미닫힘" for t in p.stack]


# ---------------------------------------------------------------- 렌더링
def render_tip(tips: list[tuple[str, str]]) -> str:
    def li(text: str, src: str) -> str:
        tail = '<span class="tip-src">(' + html.escape(src) + ")</span>" if src else ""
        return "<li>" + safe_inline(text) + tail + "</li>"

    lis = "".join(li(t, s) for t, s in tips)
    return f'<div class="fz tip"><div class="fz-hd">{H_TIP}</div><ul class="tip-list">{lis}</ul></div>'


# ---------------------------------------------------------------- 가독성 줄바꿈
# .def(용어 : 설명) · .li(목록 줄) 안에서 '의미 단위'로만 줄을 나눈다. 글자는 그대로 두고 <br class="sb"> 만 넣는다.
#   ' / '  : 병렬 항목 구분 — 뒤 항목이 16자 이상이거나 ':' 를 포함할 때만 줄바꿈하고 '/' 는 지움
#   ' → '  : .def 설명이 70자 이상일 때, 앞 구간 12자 이상 · 뒤 구간 16자 이상이면 화살표 앞에서 줄바꿈
#   용어(.dt)·빈칸(<mark>)·풀이(.ex) 등 하위 태그 안과 괄호 안은 건드리지 않는다.
SB = '<br class="sb">'
LINE_RE = re.compile(r'(<div class="(?:def|li|li2)">)(.*?)(</div>)', re.S)
TOKEN_RE = re.compile(r"(<[^>]+>)")


def _plain(h: str) -> str:
    return html.unescape(re.sub(r"<[^>]+>", "", re.sub(r'<span class="ex">.*?</span>', "", h, flags=re.S)))


def _soft_break_line(inner: str, is_def: bool) -> tuple[str, int]:
    plain = _plain(inner)
    toks = TOKEN_RE.split(inner)
    # 각 토큰의 '보이는 글자' 시작 위치와 태그 깊이·괄호 깊이를 추적
    out, depth, paren, pos, n = [], 0, 0, 0, 0
    ex_depth = None
    for t in toks:
        if not t:
            continue
        if t.startswith("<"):
            m = re.match(r"<(/?)(\w+)", t)
            if m and m.group(2).lower() not in VOID and not t.endswith("/>"):
                if m.group(1):
                    depth -= 1
                    if ex_depth is not None and depth < ex_depth:
                        ex_depth = None
                else:
                    if ex_depth is None and 'class="ex"' in t:
                        ex_depth = depth + 1
                    depth += 1
            out.append(t)
            continue
        vis = html.unescape(t)
        if ex_depth is not None:           # 풀이(.ex) 글자는 위치 계산에서 제외
            out.append(t)
            continue
        if depth == 0:
            buf, i = [], 0
            while i < len(t):
                if paren == 0 and t.startswith(" / ", i):
                    rest = plain[pos + len(html.unescape(t[:i])) + 3:]
                    nxt = re.split(r" / ", rest, maxsplit=1)[0]
                    if len(nxt.strip()) >= 16 or ":" in nxt:
                        buf.append(SB); i += 3; n += 1
                        continue
                if is_def and paren == 0 and t.startswith(" → ", i) and len(plain) >= 70:
                    here = pos + len(html.unescape(t[:i]))
                    before = re.split(r" → | — |: ", plain[:here])[-1]
                    after = re.split(r" → ", plain[here + 3:], maxsplit=1)[0]
                    if len(before.strip()) >= 12 and len(after.strip()) >= 16:
                        buf.append(SB + "→ "); i += 3; n += 1
                        continue
                c = t[i]
                paren += (c in "([") - (c in ")]")
                buf.append(c); i += 1
            out.append("".join(buf))
        else:
            paren += sum(c in "([" for c in vis) - sum(c in ")]" for c in vis)
            out.append(t)
        pos += len(vis)
    return "".join(out), n


def soft_breaks(cols_html: str) -> tuple[str, int]:
    total = 0

    def sub(m: re.Match) -> str:
        nonlocal total
        body, n = _soft_break_line(m.group(2), m.group(1) == '<div class="def">')
        total += n
        return m.group(1) + body + m.group(3)

    return LINE_RE.sub(sub, cols_html), total


# ---------------------------------------------------------------- 개념 단위 배치
# 기존 .cols 는 CSS 다단(신문식)이라 한 개념의 제목·그림·표가 좌우 단으로 갈라졌다.
# 최상위 블록을 '개념 단위'로 묶어 2열 그리드에 배치한다 (글자·순서 변경 없음, 감싸는 <div> 만 추가).
#   u-fig   : 그림이 있는 개념 — 한 줄 전체, 왼쪽 그림 · 오른쪽 글/표   (넓은 표가 함께 있으면 u-stack)
#   u-stack : 넓은 표(4열 이상)가 있는 개념 — 한 줄 전체, 위→아래
#   u-defs  : 제목 없는 정의 묶음 — 한 줄 전체, 정의 하나씩 칸 나눠 좌우 짝
#   u-half  : 제목 있는 일반 개념 — 이웃 개념과 좌/우로 짝 (짝 없으면 u-solo 로 한 줄 전체)
TAG_RE = re.compile(r"<(/?)([a-zA-Z][\w-]*)\b[^>]*?(/?)>")


def top_blocks(h: str) -> list[str]:
    out, depth, start, last = [], 0, 0, 0
    for m in TAG_RE.finditer(h):
        closing, tag, selfclose = m.group(1), m.group(2).lower(), m.group(3)
        if tag in VOID or selfclose:
            continue
        if not closing:
            if depth == 0:
                if h[last:m.start()].strip():
                    raise BuildError(f"최상위 텍스트 노드: {h[last:m.start()][:40]!r}")
                start = m.start()
            depth += 1
        else:
            depth -= 1
            if depth == 0:
                out.append(h[start:m.end()])
                last = m.end()
    if depth != 0 or h[last:].strip():
        raise BuildError("colsHtml 최상위 블록 분리 실패")
    return out


def _kind(b: str) -> str:
    head = b[:80]
    if head.startswith("<figure"):
        return "F"
    if head.startswith("<table"):
        return "T"
    if head.startswith('<div class="g">'):
        return "H" if re.match(r'<div class="g">\s*<h4', b) else "g"
    if head.startswith('<div class="dim') or head.startswith('<div class="tip'):
        return "aside"
    return "x"


def _wide(b: str) -> bool:
    rows = re.findall(r"<tr>(.*?)</tr>", b, flags=re.S)
    return any(len(re.findall(r"<t[hd][\s>]", r)) >= 4 for r in rows)


def unitize(cols_html: str) -> tuple[str, dict]:
    blocks = top_blocks(cols_html)
    segs: list[list[str]] = []
    for b in blocks:
        k = _kind(b)
        if not segs or k == "H":
            segs.append([b])
        elif k == "aside":
            segs[-1].append(b)                      # 참고·주의 문구는 앞 개념에 붙임
        else:
            segs[-1].append(b)
    units: list[tuple[str, list[str]]] = []
    for seg in segs:
        kinds = [_kind(b) for b in seg]
        if "F" in kinds:
            units.append(("u-stack" if any(_kind(b) == "T" and _wide(b) for b in seg) else "u-fig", seg))
        elif any(k == "T" and _wide(b) for k, b in zip(kinds, seg)):
            units.append(("u-stack", seg))
        elif kinds[0] != "H" and all(k in ("g", "aside") for k in kinds) and kinds.count("g") >= 2:
            units.append(("u-defs", seg))
        else:
            units.append(("u-half", seg))
    # 짝 없는 u-half → u-solo
    out_cls = [u[0] for u in units]
    i = 0
    while i < len(units):
        if out_cls[i] == "u-half":
            if i + 1 < len(units) and out_cls[i + 1] == "u-half":
                i += 2
                continue
            out_cls[i] = "u-solo"
        i += 1
    parts = []
    for cls, (_, seg) in zip(out_cls, units):
        if cls == "u-fig":
            media = [b for b in seg if _kind(b) == "F"]
            text = [b for b in seg if _kind(b) != "F"]
            head = ""
            # 개념 제목(h4)은 묶음 맨 위로: 데스크톱은 두 칸 위 제목, 모바일은 제목 → 그림 → 글 순서
            m = re.match(r'<div class="g">\s*(<h4>.*?</h4>)', text[0], flags=re.S) if text else None
            if m:
                head = '<div class="u-head">' + m.group(1) + "</div>"
                rest = '<div class="g">' + text[0][m.end():]
                text[0:1] = [] if re.fullmatch(r'<div class="g">\s*</div>', rest) else [rest]
            inner = head + '<div class="u-media">' + "".join(media) + "</div>"
            if text:
                inner += '<div class="u-text">' + "".join(text) + "</div>"
            else:
                cls = "u-fig u-only"
        elif cls == "u-defs":
            inner = '<div class="u-cells">' + "".join(seg) + "</div>"
        else:
            inner = "".join(seg)
        parts.append(f'<div class="u {cls}">{inner}</div>')
    stats = {c: out_cls.count(c) for c in ("u-fig", "u-stack", "u-defs", "u-half", "u-solo")}
    return "".join(parts), stats


def render_fused(entry: dict, tips: list[tuple[str, str]], toggle_def: bool = False) -> str:
    parts = [
        f'<div class="fz def"><div class="fz-hd">{H_DEF}</div><p class="fz-txt">{safe_inline(entry["intro"])}</p></div>',
        f'<div class="fz body"><div class="fz-hd">{H_BODY}</div><div class="cols u-grid">{unitize(soft_breaks(entry["colsHtml"])[0])[0]}</div></div>',
    ]
    if tips:
        parts.append(render_tip(tips))
    cls = "fused ez-def" if toggle_def else "fused"
    return f'<div class="{cls}">' + "".join(parts) + "</div>"


def site_root(out: Path) -> str:
    """출력 파일 위치에서 사이트 루트(ROOT)까지의 상대 경로. 예) preview/x.html → '../'"""
    rel = os.path.relpath(ROOT, out.resolve().parent)
    return "./" if rel == "." else rel.replace(os.sep, "/") + "/"


def add_tooltip(doc: str, root: str) -> str:
    """</body> 앞에 .ex 클릭 툴팁 스크립트를 덧붙인다 (본문 DOM 이 다 만들어진 뒤 실행)."""
    if doc.count("</body>") != 1:
        raise BuildError("</body> 를 정확히 1개 찾지 못했습니다")
    tag = f'{BEGIN}\n<script src="{root}assets/ex-tooltip.js"></script>\n{END}\n'
    return doc.replace("</body>", tag + "</body>", 1)


def mask_sections(s: str) -> str:
    """소단원 본문(sec-bar 이후 ~ </section> 이전)을 지운 '뼈대'. 영역 밖 무손실 비교용."""
    return re.sub(r'(<section class="sec" id="[^"]+"[^>]*><div class="sec-bar">.*?</div>).*?(</section>)', r"\1\2", s, flags=re.S)


def node_check(doc: str) -> list[str]:
    node = shutil.which("node")
    if not node:
        return ["(node 없음 — JS 구문 검사 생략)"]
    errs = []
    with tempfile.TemporaryDirectory() as td:
        for i, body in enumerate(re.findall(r"<script>(.*?)</script>", doc, flags=re.S)):
            f = Path(td) / f"s{i}.js"
            f.write_text(body, encoding="utf-8")
            r = subprocess.run([node, "--check", str(f)], capture_output=True, text=True)
            if r.returncode:
                errs.append(f"inline script #{i}: {r.stderr.strip()[:300]}")
    return errs


# ---------------------------------------------------------------- 메인
def build(args) -> tuple[str, dict]:
    src = (ROOT / args.source).read_bytes().decode("utf-8")

    m1 = load_json(Path(args.p1p3), "p1p3")
    m2 = load_json(Path(args.p4p7), "p4p7")
    dup = set(m1) & set(m2)
    if dup:
        raise BuildError(f"p1p3/p4p7 키 중복: {sorted(dup)}")
    merged = {**m1, **m2}
    tips_raw = load_json(Path(args.tips), "exam_tips") if args.tips else {}

    secs = list(SEC_RE.finditer(src))
    total = src.count('<section class="sec"')
    if len(secs) != total:
        raise BuildError(f"소단원 구조 매칭 {len(secs)}/{total} — 원본 구조가 예상과 다름")
    ids = [m["id"] for m in secs]

    unknown = sorted(set(merged) - set(ids))
    missing = [i for i in ids if i not in merged]
    if unknown:
        raise BuildError(f"merged 입력에 원본에 없는 단원 키: {unknown}")
    if missing and not args.allow_missing:
        raise BuildError(f"merged 입력에 누락된 단원 {len(missing)}개: {missing} (--allow-missing 으로 원본 유지 가능)")
    tip_unknown = sorted(set(tips_raw) - set(ids))
    if tip_unknown:
        raise BuildError(f"exam_tips 에 원본에 없는 단원 키: {tip_unknown}")

    problems: list[str] = []
    tips_by_id: dict[str, list[tuple[str, str]]] = {}
    for sid in ids:
        e = merged.get(sid)
        if e is None:
            continue
        for k in ("intro", "colsHtml"):
            if not isinstance(e.get(k), str) or not e[k].strip():
                problems.append(f"{sid}: '{k}' 비어 있음/문자열 아님")
        if isinstance(e.get("colsHtml"), str):
            bal = check_balanced(e["colsHtml"])
            if bal:
                problems.append(f"{sid}: colsHtml 태그 불균형 {bal[:3]}")
        tips_by_id[sid] = normalize_tips(tips_raw.get(sid))
    if problems:
        raise BuildError("입력 검증 실패:\n  - " + "\n  - ".join(problems))

    # 원본 → 소단원 교체 (원본 문자열 위에서 교체 후 패치·스위처 적용)
    out_parts, pos, fused_ids = [], 0, []
    for m in secs:
        sid = m["id"]
        out_parts.append(src[pos:m.start()])
        if sid in merged:
            out_parts.append(m["open"] + m["bar"] + render_fused(merged[sid], tips_by_id[sid], args.toggle_def) + m["close"])
            fused_ids.append(sid)
        else:
            out_parts.append(m.group(0))  # --allow-missing: 원본 그대로
        pos = m.end()
    out_parts.append(src[pos:])
    fused = "".join(out_parts)

    # 융합본 전용 패치(#ezb → '풀이:표시')는 항상, 보안 패치는 --no-patches 가 아니면 적용
    fp = fused_patches(args.toggle_def)
    fused, applied = apply_patches(fused, fp)
    base, _ = apply_patches(src, fp)
    if not args.no_patches:
        fused, sec_applied = apply_patches(fused)
        base, _ = apply_patches(base)
        applied += sec_applied
    root = site_root(Path(args.out))
    doc = add_tooltip(inject(fused, "infosec", root), root)
    ref = add_tooltip(inject(base, "infosec", root), root)

    # 결과 검증
    post: list[str] = []
    ez_left = doc.count('<div class="ez">')
    fused_cnt = len(re.findall(r'<div class="fused(?: ez-def)?">', doc))
    if not args.allow_missing and ez_left:
        post.append(f".ez 잔존 {ez_left}개")
    if fused_cnt != len(fused_ids):
        post.append(f".fused {fused_cnt}개 (기대 {len(fused_ids)})")
    if mask_sections(doc) != mask_sections(ref):
        post.append("소단원 영역 밖 내용이 원본과 다름 (데이터/스크립트 손상 의심)")
    body_bal = check_balanced(doc[doc.find("<body"):doc.rfind("</body>") + len("</body>")])
    if body_bal:
        post.append(f"문서 태그 불균형 {body_bal[:3]}")
    js_errs = [e for e in node_check(doc) if not e.startswith("(")]
    post += js_errs
    if post:
        raise BuildError("결과 검증 실패:\n  - " + "\n  - ".join(post))

    marks_src = len(re.findall(r"<mark>", src))
    report = {
        "sections": len(ids),
        "fused": len(fused_ids),
        "kept_original": [i for i in ids if i not in merged],
        "ez_removed": src.count('<div class="ez">') - doc.count('<div class="ez">'),
        "tip_sections": [i for i in fused_ids if tips_by_id[i]],
        "tip_omitted": [i for i in fused_ids if not tips_by_id[i]],
        "tip_items": sum(len(tips_by_id[i]) for i in fused_ids),
        "ex_count": doc.count('class="ex"'),
        "soft_breaks": doc.count(SB),
        "units": {c: len(re.findall(r'<div class="u ' + c + r'[ "]', doc)) for c in ("u-fig", "u-stack", "u-defs", "u-half", "u-solo")},
        "marks_before": marks_src,
        "marks_after": len(re.findall(r"<mark>", doc)),
        "marks_body": sum(len(re.findall(r"<mark>", merged[i]["colsHtml"])) for i in fused_ids),
        "patches": applied,
        "bytes": len(doc.encode()),
        "js_check": "node 없음" if not shutil.which("node") else "OK",
        "root": root,
        "toggle_def": bool(args.toggle_def),
        "ezb_label": "풀이:표시" if ">풀이:표시</button>" in doc else None,
    }
    return doc, report


def make_parser() -> argparse.ArgumentParser:
    ap = argparse.ArgumentParser(description="정보보호론 3단 융합 빌드 → 정식 index.html")
    ap.add_argument("--p1p3", default=str(ROOT / "source/fused/merged_p1_p3.json"))
    ap.add_argument("--p4p7", default=str(ROOT / "source/fused/merged_p4_p7_trimmed.json"))
    ap.add_argument("--tips", default=str(ROOT / "source/fused/exam_tips.json"))
    ap.add_argument("--source", default="source/infosec-v5.html", help="ROOT 기준 원본 경로")
    ap.add_argument("--out", default=str(ROOT / "index.html"))
    ap.add_argument("--report", help="빌드 요약 JSON 저장 경로 (dry-run 에서도 저장)")
    ap.add_argument("--toggle-def", action="store_true", help="'풀이:표시' 토글로 1. 정의 블록도 함께 숨김")
    ap.add_argument("--dry-run", action="store_true", help="파일을 쓰지 않고 검증·요약만")
    ap.add_argument("--no-patches", action="store_true", help="scripts/patches.py 보안 패치 미적용")
    ap.add_argument("--allow-missing", action="store_true", help="merged 에 없는 단원은 원본(.ez 포함) 유지")
    return ap


def main(argv: list[str] | None = None) -> int:
    args = make_parser().parse_args(argv)

    out_path = Path(args.out).resolve()
    if (ROOT / "source").resolve() in out_path.parents:
        print("[build_fused] 거부: source/ 는 원본 보존 영역이라 출력할 수 없습니다", file=sys.stderr)
        return 2

    try:
        doc, r = build(args)
    except (BuildError, ValueError) as e:
        print(f"[build_fused] FAILED: {e}", file=sys.stderr)
        return 1

    print(f"[build_fused] {'DRY-RUN ' if args.dry_run else ''}OK")
    print(f"  소단원 {r['sections']} · 3단 융합 {r['fused']} · .ez 제거 {r['ez_removed']}"
          + (f" · 원본 유지 {r['kept_original']}" if r["kept_original"] else ""))
    print(f"  3. Tip: {len(r['tip_sections'])}개 단원 / {r['tip_items']}항목 · 생략 {len(r['tip_omitted'])}개 {r['tip_omitted']}")
    print(f"  빈칸(mark) 원본 {r['marks_before']} → 결과 {r['marks_after']} (2. 내용 {r['marks_body']} + 정의/Tip 입력분) · 보충설명(.ex) {r['ex_count']}")
    print(f"  풀이 토글: #ezb '{r['ezb_label']}' → .ex{' + 1. 정의' if r['toggle_def'] else ''}")
    print(f"  패치: {r['patches'] or '없음'} · JS 구문: {r['js_check']} · 자산 경로 루트 '{r['root']}' · 크기 {r['bytes']:,} B")
    if args.dry_run:
        print("  (dry-run: 산출물 미작성)")
    else:
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_bytes(doc.encode("utf-8"))
        print(f"  → {out_path.relative_to(ROOT) if ROOT in out_path.parents else out_path}")
    if args.report:
        rp = Path(args.report).resolve()
        rp.parent.mkdir(parents=True, exist_ok=True)
        rp.write_text(json.dumps(r, ensure_ascii=False, indent=1), encoding="utf-8")
        print(f"  → report {rp}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
