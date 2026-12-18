#!/usr/bin/env python3
"""한글 글꼴을 «자주 쓰는 글자» 와 «나머지» 두 파일로 나눈다.

첫 화면이 2MB 가까운 Pretendard Variable 한 벌을 통째로 받던 것을, 화면에 거의 늘 나오는 글자만 담은
작은 파일(common)을 먼저 받고, 그 밖의 글자가 화면에 있을 때만 나머지(rest)를 받게 한다.
두 파일을 합치면 원본 글자를 모두 담는다 — 글자가 빠져 시스템 글꼴로 바뀌는 일이 없다.

  common = 영문·숫자·라틴-1 · 자주 쓰는 기호(문장부호·화살표·원문자·도형·「」 등) · 한글 자모
           · KS X 1001 완성형 한글 2,350자 · 이 저장소 src/ 화면 문구에 나오는 한글 음절
  rest   = 원본에서 common 을 뺀 나머지 모든 글자

layout.tsx 의 next/font/local 두 벌이 이 파일을 쓴다. common 의 unicode-range 는 아래 COMMON_BLOCKS 를
그대로 적고(한글 음절 전체 U+AC00-D7A3 를 맡는다 — 없는 음절은 rest 로 넘어간다), rest 의 unicode-range 는
이 스크립트가 출력하는 값(rest 파일이 실제로 가진 글자)을 적는다. 원본에 없는 글자(이모지·한자 등)는 어느 쪽도
맡지 않아 rest 를 괜히 받지 않는다.

라이선스: Pretendard 는 SIL OFL 1.1 이고 «Pretendard»·«Source»·«Inter»·«M PLUS 1» 이 예약 글꼴 이름(RFN)이다.
자른 파일은 OFL 의 수정본이라 예약 이름을 글꼴 이름으로 쓸 수 없다 → name 표의 글꼴 이름(1·3·4·6·16·25·인스턴스)을
«Semonemo Sans …» 로 바꾸고, 저작권(0)·라이선스(13·14)·디자이너(8·9)·상표(7) 표기는 그대로 둔다.

다시 만들기(시스템 파이썬에 설치하지 않는다):
  python3 -m venv <어딘가>/venv && <어딘가>/venv/bin/pip install fonttools brotli
  <어딘가>/venv/bin/python scripts/subset-font.py          # 두 파일을 만들고 rest unicode-range 를 출력
  <어딘가>/venv/bin/python scripts/subset-font.py --check  # 지금 파일·layout.tsx 가 원본과 맞는지만 본다

원본 PretendardVariable.woff2 는 이 스크립트의 입력으로만 남긴다(화면은 받지 않는다). 화면 문구에 KS X 1001 밖의
음절을 새로 적으면 --check 가 «다름» 을 낸다 — 화면은 그래도 맞게 그린다(그 글자는 rest 에서 온다). 다시 돌리면
그 음절도 common 에 들어간다.
"""

from __future__ import annotations

import argparse
import io
import os
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONTS = os.path.join(ROOT, "src", "app", "fonts")
SOURCE = os.path.join(FONTS, "PretendardVariable.woff2")
OUT = {
    "common": os.path.join(FONTS, "SemonemoSans-Common.woff2"),
    "rest": os.path.join(FONTS, "SemonemoSans-Rest.woff2"),
}
LAYOUT = os.path.join(ROOT, "src", "app", "layout.tsx")

# 자주 쓰는 글자 블록 — common 의 unicode-range 로도 그대로 쓴다(layout.tsx 와 같아야 한다).
COMMON_BLOCKS = [
    (0x0000, 0x00FF),  # 영문·숫자·라틴-1(«» · × ° ± ©)
    (0x2000, 0x206F),  # 문장부호(– — ‘ ’ “ ” • … ※)
    (0x20A9, 0x20A9),  # ₩
    (0x20AC, 0x20AC),  # €
    (0x2100, 0x215F),  # 글자꼴 기호(℃ № ™ ℓ)
    (0x2190, 0x21FF),  # 화살표
    (0x2200, 0x22FF),  # 수학 기호(− √ ≠ ≤ ≥)
    (0x2460, 0x24FF),  # 원문자(①)
    (0x25A0, 0x25FF),  # 도형(■ □ ▲ ▶ ○ ●)
    (0x2600, 0x27BF),  # 기타 기호·딩뱃(★ ☆ ⚠ ✓)
    (0x3000, 0x303F),  # 한중일 문장부호(「」『』〈〉〜)
    (0x3131, 0x318F),  # 한글 호환 자모(ㄱ ㅏ)
    (0x3200, 0x33FF),  # 괄호 한글·단위(㈜ ㎡ ㎏)
    (0xAC00, 0xD7A3),  # 한글 음절 — 파일에는 아래 2,350자 + 화면 문구만 들어 있다
    (0xFEFF, 0xFEFF),  # 보이지 않는 BOM — 붙여 넣은 상품명에 섞여도 나머지 파일을 받지 않게
    (0xFF01, 0xFF5E),  # 전각 영문·기호(～ （ ）)
]
HANGUL = (0xAC00, 0xD7A3)

# 한글 음절은 블록 전체가 아니라 이것만 common 파일에 담는다
def ksx1001_hangul() -> set[int]:
    """KS X 1001 완성형 한글 2,350자(EUC-KR 0xB0A1–0xC8FE)."""
    out = set()
    for hi in range(0xB0, 0xC9):
        for lo in range(0xA1, 0xFF):
            out.add(ord(bytes([hi, lo]).decode("euc-kr")))
    assert len(out) == 2350
    return out


def source_chars() -> set[int]:
    """src/ 에 적힌 글자 — 화면 문구에 드문 음절이 있어도 common 에 들어가게."""
    out: set[int] = set()
    for root, _dirs, files in os.walk(os.path.join(ROOT, "src")):
        for name in files:
            if name.endswith((".ts", ".tsx", ".css", ".mjs", ".json", ".md")):
                with open(os.path.join(root, name), encoding="utf-8") as fh:
                    out |= {ord(ch) for ch in fh.read()}
    return out


def in_blocks(cp: int) -> bool:
    return any(lo <= cp <= hi for lo, hi in COMMON_BLOCKS)


def split(cmap: dict[int, str]) -> tuple[list[int], list[int]]:
    hangul_common = ksx1001_hangul() | {c for c in source_chars() if HANGUL[0] <= c <= HANGUL[1]}
    common, rest = [], []
    for cp in sorted(cmap):
        if HANGUL[0] <= cp <= HANGUL[1]:
            (common if cp in hangul_common else rest).append(cp)
        elif in_blocks(cp):
            common.append(cp)
        else:
            rest.append(cp)
    return common, rest


def ranges(cps: list[int]) -> str:
    """연속한 코드 포인트를 U+XXXX-YYYY 로 묶는다."""
    out, start, prev = [], None, None
    for cp in sorted(cps):
        if start is None:
            start = prev = cp
        elif cp == prev + 1:
            prev = cp
        else:
            out.append((start, prev))
            start = prev = cp
    if start is not None:
        out.append((start, prev))
    return ", ".join(f"U+{a:04X}" if a == b else f"U+{a:04X}-{b:04X}" for a, b in out)


def common_range() -> str:
    return ", ".join(f"U+{a:04X}" if a == b else f"U+{a:04X}-{b:04X}" for a, b in COMMON_BLOCKS)


def rest_range(rest: list[int]) -> str:
    """rest 가 맡을 범위 — 한글 음절은 블록 하나로(원본이 11,172자를 다 가진다), 나머지는 실제로 가진 글자만."""
    hangul = [cp for cp in rest if HANGUL[0] <= cp <= HANGUL[1]]
    others = [cp for cp in rest if not HANGUL[0] <= cp <= HANGUL[1]]
    parts = [ranges(others)] if others else []
    if hangul:
        parts.append(f"U+{HANGUL[0]:04X}-{HANGUL[1]:04X}")
    return ", ".join(parts)


def rename(font: TTFont, part: str) -> None:
    """OFL 예약 이름(Pretendard)을 글꼴 이름에서 뺀다. 저작권·라이선스 줄은 그대로."""
    family = f"Semonemo Sans {part.capitalize()}"
    ps = f"SemonemoSans{part.capitalize()}"
    name = font["name"]
    for record in name.names:
        if record.nameID in (0, 2, 5, 7, 8, 9, 11, 12, 13, 14, 17):
            continue
        text = record.toUnicode()
        new = text.replace("Pretendard Variable", family).replace("PretendardVariable", ps)
        new = new.replace("Pretendard", "Semonemo Sans")
        if new != text:
            record.string = new
    name.setName(
        f"Subset of Pretendard Variable (SIL OFL 1.1) for 세모네모 — scripts/subset-font.py",
        10, 3, 1, 0x409,
    )


def build(cps: list[int], part: str) -> bytes:
    options = subset.Options()
    options.flavor = "woff2"
    options.layout_features = ["*"]  # tabular-nums(tnum) 등 화면이 쓰는 기능을 모두 남긴다
    options.name_IDs = ["*"]
    options.name_languages = ["*"]
    options.name_legacy = True
    options.notdef_outline = True
    options.glyph_names = False
    font = TTFont(SOURCE)
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=cps)
    subsetter.subset(font)
    rename(font, part)
    buf = io.BytesIO()
    font.flavor = "woff2"
    font.save(buf)
    return buf.getvalue()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--check", action="store_true", help="파일을 쓰지 않고 지금 것이 맞는지만 본다")
    args = parser.parse_args()

    cmap = TTFont(SOURCE).getBestCmap()
    common, rest = split(cmap)
    assert sorted(common + rest) == sorted(cmap), "두 파일을 합치면 원본 글자와 같아야 한다"
    print(f"원본 {os.path.getsize(SOURCE):,} B · 글자 {len(cmap):,}")
    print(f"common 글자 {len(common):,} (한글 음절 {sum(HANGUL[0] <= c <= HANGUL[1] for c in common):,})")
    print(f"rest   글자 {len(rest):,}")

    layout = open(LAYOUT, encoding="utf-8").read()
    want = {"common": common_range(), "rest": rest_range(rest)}
    ok = True
    for part, value in want.items():
        if f'"{value}"' not in layout:
            ok = False
            print(f"\n[{part}] layout.tsx 의 unicode-range 를 이 값으로 맞춘다:\n{value}")

    if args.check:
        for part, cps in (("common", common), ("rest", rest)):
            got = set(TTFont(OUT[part]).getBestCmap())
            if got != set(cps):
                ok = False
                print(f"[{part}] 파일 글자가 다르다 — 스크립트를 다시 돌린다")
        print("맞음" if ok else "다름")
        return 0 if ok else 1

    for part, cps in (("common", common), ("rest", rest)):
        data = build(cps, part)
        with open(OUT[part], "wb") as fh:
            fh.write(data)
        print(f"{os.path.relpath(OUT[part], ROOT)} {len(data):,} B")
    return 0


if __name__ == "__main__":
    sys.exit(main())
