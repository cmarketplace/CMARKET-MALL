"use client";

import { useEffect, useState } from "react";
import { Check } from "lucide-react";

import SectionHeading, {
  landingGhostButtonClass,
  SECTION_BODY_GAP,
} from "./SectionHeading";
import {
  CARD_SETTLED_MS,
  RevealCard,
  RevealSection,
  useRevealed,
} from "./SectionReveal";

/**
 * 법적구매 실적 — 늘 사던 물건을 표시된 업체에서 사면 실적이 채워진다는 것을 보여 준다.
 *
 * 리틀리 타일 하나에 두 칸: 왼쪽은 이름 옆에 제도 표시가 붙은 업체 줄, 오른쪽은 제도별 실적 막대.
 * 업체 줄이 하나씩 «담기» 되면 같은 색 막대가 차오른다 — 이를 되풀이한다.
 *
 * 막대에는 숫자(퍼센트·금액)를 넣지 않는다. 몰에는 산 금액을 실적으로 쌓아 보여 주는 화면이 없어서,
 * 숫자를 달면 «몰이 실적을 관리해 준다» 로 읽힌다. 실제 계산은 담당자 도구의 의무구매 계산기가 한다.
 *
 * 제도 칩 목록은 눌러도 하는 일이 없어 뺐다(2026-12-17).
 */
const ROWS = [
  { name: "업체 다", item: "A4 복사용지", badge: "여성기업", color: "#ffd54f" },
  {
    name: "업체 라",
    item: "토너 4색 세트",
    badge: "사회적기업",
    color: "#8fb8ff",
  },
  { name: "업체 마", item: "핸드타월", badge: "장애인기업", color: "#6fd3a5" },
];

/** 한 줄씩 담기는 간격 · 다 담긴 채 머무는 시간 (ms) */
const STEP_MS = 1300;
const HOLD_MS = 2600;

export default function MandatoryBadges() {
  return (
    <RevealSection id="mandatory" className="bg-white py-20 sm:py-32">
      <div className="container-content px-5 sm:px-10">
        <SectionHeading
          title={
            <>
              늘 사던 물건으로
              <br />
              의무구매 실적까지
            </>
          }
          description="실적이 되는 업체는 이름 옆에 표시돼요. 같은 물건이면 표시된 업체에서 사기만 하면 돼요."
        />

        <RevealCard className={`${SECTION_BODY_GAP} mx-auto max-w-[1200px]`}>
          <FillingTile />
        </RevealCard>

        <RevealCard className="mt-12 flex justify-center sm:mt-14">
          <a href="#tools" className={landingGhostButtonClass}>
            남은 금액 계산하기
          </a>
        </RevealCard>
      </div>
    </RevealSection>
  );
}

function FillingTile() {
  const revealed = useRevealed();
  // 담긴 줄 수 (0 ~ ROWS.length)
  const [filled, setFilled] = useState(0);

  useEffect(() => {
    if (!revealed) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setFilled(ROWS.length);
      return;
    }
    let count = 0;
    let timer = setTimeout(function step() {
      count = count >= ROWS.length ? 0 : count + 1;
      setFilled(count);
      const wait =
        count === ROWS.length ? HOLD_MS : count === 0 ? STEP_MS / 2 : STEP_MS;
      timer = setTimeout(step, wait);
    }, CARD_SETTLED_MS + 300);
    return () => clearTimeout(timer);
  }, [revealed]);

  return (
    <div className="grid items-center gap-8 rounded-[30px] bg-[#f5f5f5] px-5 py-10 sm:px-10 sm:py-14 lg:grid-cols-2 lg:gap-12 lg:px-16">
      {/* 왼쪽 — 업체 줄. 이름 옆에 제도 표시 */}
      <ul className="space-y-3">
        {ROWS.map((row, i) => {
          const added = i < filled;
          return (
            <li
              key={row.name}
              className={`relative flex items-center justify-between gap-3 rounded-[20px] bg-white px-5 py-4 transition-shadow duration-500 sm:px-6 sm:py-5 ${
                added ? "shadow-[0_14px_32px_rgba(25,31,40,0.08)]" : ""
              }`}
            >
              <span
                aria-hidden="true"
                className={`pastel-ring transition-opacity duration-500 ${added ? "opacity-100" : "opacity-0"}`}
              />
              <div className="min-w-0">
                <p className="text-text flex flex-wrap items-center gap-1.5 text-lg font-semibold whitespace-nowrap sm:text-xl">
                  {row.name}
                  <span
                    className="rounded-full px-2.5 py-0.5 text-xs font-semibold text-[#191f28] sm:text-sm"
                    style={{ backgroundColor: `${row.color}55` }}
                  >
                    {row.badge}
                  </span>
                </p>
                <p className="mt-0.5 text-sm text-[#8a8f99]">{row.item}</p>
              </div>
              <span
                className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-semibold transition-colors duration-300 sm:text-base ${
                  added
                    ? "bg-[#191f28] text-white"
                    : "bg-[#f4f5f6] text-[#8a8f99]"
                }`}
              >
                {added && (
                  <Check
                    aria-hidden="true"
                    className="h-4 w-4"
                    strokeWidth={3}
                  />
                )}
                {added ? "담았어요" : "담기"}
              </span>
            </li>
          );
        })}
      </ul>

      {/* 오른쪽 — 제도별 실적 막대. 숫자 없이 차오르기만 */}
      <div className="rounded-[24px] bg-white p-6 sm:p-8">
        <p
          className="text-text text-xl font-bold sm:text-2xl"
          style={{ letterSpacing: "-0.04em" }}
        >
          올해 의무구매 실적
        </p>
        <ul className="mt-6 space-y-6">
          {ROWS.map((row, i) => {
            const added = i < filled;
            return (
              <li key={row.badge}>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-base font-semibold text-[#4e5968] sm:text-lg">
                    {row.badge}제품
                  </span>
                  <span
                    className={`text-sm font-semibold transition-opacity duration-500 ${
                      added ? "text-text opacity-100" : "opacity-0"
                    }`}
                  >
                    실적으로 잡혀요
                  </span>
                </div>
                <div className="mt-2.5 h-3 overflow-hidden rounded-full bg-[#f0f1f3] sm:h-3.5">
                  <div
                    className="h-full rounded-full transition-[width] duration-1000 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    style={{
                      width: added ? "100%" : "12%",
                      backgroundColor: row.color,
                    }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
