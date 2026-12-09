"""
study-island 빌드 시점 소스 패치 (준비만 해 둔 상태).

- 기본 빌드(scripts/build.py)에는 적용하지 않는다. index.html 은 v5 원본을 무손실로 유지한다.
- `build.py --with-patches` 또는 `build_fused.py`(기본 적용)에서만 사용한다.
- 각 패치는 old 문자열이 원본에 '정확히 1회' 있어야 적용된다. 0회나 2회 이상이면 예외를 던진다.
  원본이 바뀌어 패치가 어긋나는 것을 빌드 단계에서 바로 잡아내기 위함이다.
"""
from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Patch:
    id: str
    desc: str
    old: str
    new: str


PATCHES: tuple[Patch, ...] = (
    Patch(
        id="resume-esc",
        desc=(
            "QA L490: localStorage 에서 복원한 st.last 를 innerHTML href 에 넣을 때 esc() 적용. "
            "원본 esc() 는 & < > 만 바꾸므로 href 속성 탈출을 막으려고 \" 도 &quot; 로 바꾼다"
        ),
        old="""$('resume').innerHTML=st.last&&label(st.last)?'최근 본 곳 → <a href="#'+st.last+'"></a>':'';""",
        new="""$('resume').innerHTML=st.last&&label(st.last)?'최근 본 곳 → <a href="#'+esc(st.last).replace(/"/g,'&quot;')+'"></a>':'';""",
    ),
)


class PatchError(ValueError):
    pass


def apply_patches(src: str, patches: tuple[Patch, ...] = PATCHES) -> tuple[str, list[str]]:
    """패치를 순서대로 적용한다. (결과, 적용된 패치 id 목록)을 돌려준다."""
    applied: list[str] = []
    for p in patches:
        n = src.count(p.old)
        if n != 1:
            raise PatchError(f"[{p.id}] 대상 문자열 {n}회 발견 (정확히 1회여야 함)")
        src = src.replace(p.old, p.new, 1)
        applied.append(p.id)
    return src, applied


# ---------------------------------------------------------------------------
# 3단 융합본 전용 패치 (build_fused.py 가 항상 적용, index.html 에는 미적용)
# 기존 '쉽게:표시'(#ezb) 버튼은 .ez 박스를 켜고 끄던 버튼이다. 융합본에는 .ez 가 없으므로
# 같은 상태값(showEz → body.hide-ez)을 그대로 쓰고, 이름만 '풀이:표시'로 바꿔 .ex 인라인 풀이 토글에 연결한다.
# 실제 숨김 규칙은 assets/switcher.css 의 `.hide-ez .fused .ex` 에 있다.
# ---------------------------------------------------------------------------
def fused_patches(include_def: bool = False) -> tuple[Patch, ...]:
    what = "풀이 툴팁(점선 밑줄 클릭)과 1. 정의" if include_def else "풀이 툴팁(점선 밑줄 클릭)"
    return (
        Patch(
            id="ezb-label-button",
            desc="#ezb 버튼 초기 라벨/툴팁: 쉽게 → 풀이",
            old='<button id="ezb" class="study-only" title="초보자용 쉬운 이해 설명 표시/숨김">쉽게:표시</button>',
            new=f'<button id="ezb" class="study-only" title="{what} 표시/숨김">풀이:표시</button>',
        ),
        Patch(
            id="ezb-label-apply",
            desc="apply() 의 #ezb 상태 라벨: 쉽게:표시/숨김 → 풀이:표시/숨김",
            old="$('ezb').textContent=showEz?'쉽게:표시':'쉽게:숨김';",
            new="$('ezb').textContent=showEz?'풀이:표시':'풀이:숨김';",
        ),
        Patch(
            id="hub-desc-fused",
            desc="단원 메뉴 STEP 1 설명을 3단 구조에 맞게 수정 (.ez 제거 반영)",
            old='<span class="hc-desc">쉬운 이해 설명(비유·용어 번역) + 핵심 정리 · 도식 · 빈칸 암기(Space)</span>',
            new='<span class="hc-desc">1. 정의 → 2. 내용(밑줄 클릭 풀이) → 3. 핵심 정리 · 도식 · 빈칸 암기(Space)</span>',
        ),
        Patch(
            id="research-title",
            desc="브라우저 기본 title → Research",
            old='<title>정보보호론 통합학습 v5 (학습 · 퀴즈 · 실전 해설 완결판)</title>',
            new='<title>Research</title>',
        ),
        Patch(
            id="research-loc",
            desc="상단 #loc 문구 → Research",
            old="$('loc').textContent='정보보호론 통합학습 (v5)';",
            new="$('loc').textContent='Research';",
        ),
        Patch(
            id="research-doctitle",
            desc="목차 복귀 시 document.title → Research",
            old="document.title='정보보호론 통합학습 v5 (학습 · 퀴즈 · 실전)';",
            new="document.title='Research';",
        ),
        Patch(
            id="research-ch-stat",
            desc="TOC 진행 상태 라벨: 학습 → Research",
            old="const parts=[`학습 ${cs.doneCnt}/${cs.totSec}`];",
            new="const parts=[`Research ${cs.doneCnt}/${cs.totSec}`];",
        ),
        Patch(
            id="research-prog",
            desc="상단 진행도 라벨: 학습 → Research · 실전오답 → 오답",
            old="$('prog').textContent=`학습 ${dn}/${secs.length} · 헷갈림 ${hd} · 실전오답 ${totWrong}`;",
            new="$('prog').textContent=`Research ${dn}/${secs.length} · 헷갈림 ${hd} · 오답 ${totWrong}`;",
        ),
        Patch(
            id="research-mt-study",
            desc="모드 전환 탭 라벨: 1. 학습 → 1. Research",
            old="`<a class=\"mt-btn ${activeMode==='study'?'on':''}\" href=\"#study-${pid}\">1. 학습</a>`",
            new="`<a class=\"mt-btn ${activeMode==='study'?'on':''}\" href=\"#study-${pid}\">1. Research</a>`",
        ),
        Patch(
            id="research-hub-sub",
            desc="단원 허브 부제목: 원하는 학습 모드를 → 모드를",
            old='<div class="hub-sub">원하는 학습 모드를 선택하세요.</div>',
            new='<div class="hub-sub">모드를 선택하세요.</div>',
        ),
        Patch(
            id="research-hub-card",
            desc="단원 허브 STEP 1 라벨: 1. 학습 (핵심노트) → 1. Research",
            old='<span class="hc-name">1. 학습 (핵심노트)</span>',
            new='<span class="hc-name">1. Research</span>',
        ),
        Patch(
            id="research-label-study",
            desc="해시 라벨(#study-pN): › 학습 → › Research",
            old="if(h.startsWith('study-'))return (chMap[h.slice(6)]?.title||'')+' › 학습';",
            new="if(h.startsWith('study-'))return (chMap[h.slice(6)]?.title||'')+' › Research';",
        ),
        Patch(
            id="research-label-ch",
            desc="해시 라벨(#pN): › 학습 → › Research",
            old="if(chs.includes(h))return chMap[h].title+' › 학습';",
            new="if(chs.includes(h))return chMap[h].title+' › Research';",
        ),
        Patch(
            id="research-exp-link-q",
            desc="퀴즈 해설 바로가기 문구: 관련 학습 바로가기 → 관련 노트",
            old="📖 관련 학습 바로가기:",
            new="📖 관련 노트:",
        ),
        Patch(
            id="research-exp-link-e",
            desc="실전 해설 바로가기 문구: 관련 학습 → 관련 노트",
            old="📖 관련 학습:",
            new="📖 관련 노트:",
        ),
        Patch(
            id="research-hub-exam-desc",
            desc="단원 허브 STEP 3 설명: 관련 학습 연동 → 관련 노트 연동",
            old="관련 학습 연동",
            new="관련 노트 연동",
        ),
        Patch(
            id="research-doctitle-hub",
            desc="브라우저 탭 title(허브): Part N 만 표시",
            old="document.title=chMap[pid].title+' — 선택';",
            new="document.title=chMap[pid].num;",
        ),
        Patch(
            id="research-doctitle-qe",
            desc="브라우저 탭 title(퀴즈·실전): Part N 만 표시 (#loc 는 유지)",
            old="    $('loc').textContent=label(h);\n    document.title=label(h);",
            new="    $('loc').textContent=label(h);\n    document.title=chMap[pid].num;",
        ),
        Patch(
            id="research-doctitle-rd",
            desc="브라우저 탭 title(본문): Part N 만 표시 (#loc 는 유지)",
            old="$('loc').textContent=label(cur);document.title=label(cur);",
            new="$('loc').textContent=label(cur);document.title=chMap[pid].num;",
        ),
        Patch(
            id="neutral-ch-wrong",
            desc="TOC 단원 오답 라벨 중립화: 실전오답 → 오답",
            old="if(cs.we>0)parts.push(`실전오답 ${cs.we}`);",
            new="if(cs.we>0)parts.push(`오답 ${cs.we}`);",
        ),
        Patch(
            id="neutral-mt-exam",
            desc="모드 전환 탭 중립화: 3. 실전 (기출 N) → 3. 연습 문제 (N)",
            old='`<a class="mt-btn ${activeMode===\'exam\'?\'on\':\'\'}" href="#exam-${pid}">3. 실전 (기출 ${c.examCount})</a>`+',
            new='`<a class="mt-btn ${activeMode===\'exam\'?\'on\':\'\'}" href="#exam-${pid}">3. 연습 문제 (${c.examCount})</a>`+',
        ),
        Patch(
            id="neutral-hub-quiz-desc",
            desc="단원 허브 퀴즈 설명 중립화",
            old='<span class="hc-desc">실전 기출 핵심 포인트를 쉽게 풀어보는 4지선다 + 즉시 해설</span>',
            new='<span class="hc-desc">핵심 포인트를 쉽게 풀어보는 4지선다 + 즉시 해설</span>',
        ),
        Patch(
            id="neutral-hub-exam-step",
            desc="단원 허브 STEP 3 배지 중립화",
            old='<span class="hc-num">STEP 3 · 실제 기출</span>',
            new='<span class="hc-num">STEP 3 · 연습 문제</span>',
        ),
        Patch(
            id="neutral-hub-exam-name",
            desc="단원 허브 STEP 3 제목 중립화",
            old='<span class="hc-name">3. 실전 (기출 발췌)</span>',
            new='<span class="hc-name">3. 연습 문제</span>',
        ),
        Patch(
            id="neutral-hub-exam-desc",
            desc="단원 허브 STEP 3 설명 중립화 (경채·간부 제거)",
            old='<span class="hc-desc">실제 기출 단원별 발췌 + 1줄 핵심 해설·관련 노트 연동 (경채 ${kcCnt} · 간부 ${gbCnt})</span>',
            new='<span class="hc-desc">단원별 연습 문제 + 1줄 핵심 해설·관련 노트 연동 (총 ${EXAMS[pid].length}문제)</span>',
        ),
        Patch(
            id="neutral-qf-kc",
            desc="연습 문제 필터 버튼 중립화 (경력채용 → 유형 A)",
            old='<button class="${filter===\'kc\'?\'act\':\'\'}" data-qf="kc">경력채용 (${kcCnt})</button>',
            new='<button class="${filter===\'kc\'?\'act\':\'\'}" data-qf="kc">유형 A (${kcCnt})</button>',
        ),
        Patch(
            id="neutral-qf-gb",
            desc="연습 문제 필터 버튼 중립화 (간부후보 → 유형 B)",
            old='${gbCnt?`<button class="${filter===\'gb\'?\'act\':\'\'}" data-qf="gb">간부후보 (${gbCnt})</button>`:\'\'}',
            new='${gbCnt?`<button class="${filter===\'gb\'?\'act\':\'\'}" data-qf="gb">유형 B (${gbCnt})</button>`:\'\'}',
        ),
        Patch(
            id="neutral-qnum",
            desc="문제 카드 번호·출처 태그 중립화",
            old=':`<span class="qnum">실전 #${idx+1}</span><span class="qtag">${esc(it.exam)} #${it.num}</span>`;',
            new=':`<span class="qnum">연습 #${idx+1}</span><span class="qtag">${esc(it.exam)}</span>`;',
        ),
        Patch(
            id="neutral-label-exam",
            desc="상단 브레드크럼 라벨 중립화: › 실전 → › 연습 문제",
            old="if(h.startsWith('exam-'))return (chMap[h.slice(5)]?.title||'')+' › 실전';",
            new="if(h.startsWith('exam-'))return (chMap[h.slice(5)]?.title||'')+' › 연습 문제';",
        ),
        Patch(
            id="neutral-quiz-cnt",
            desc="단원 허브 퀴즈 단위 중립화: 문항 → 문제",
            old='총 ${c.quizCount}문항',
            new='총 ${c.quizCount}문제',
        ),
        Patch(
            id="neutral-exam-cnt",
            desc="단원 허브 연습 문제 단위 중립화: 문항 → 문제",
            old='총 ${c.examCount}문항',
            new='총 ${c.examCount}문제',
        ),
        Patch(
            id="neutral-score-cnt",
            desc="문제 풀이 헤더 단위 중립화: 문항 → 문제",
            old='총 ${items.length}문항',
            new='총 ${items.length}문제',
        ),
    )
