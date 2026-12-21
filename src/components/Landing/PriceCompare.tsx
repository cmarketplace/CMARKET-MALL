"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

import SectionHeading, { SECTION_BODY_GAP } from "./SectionHeading";
import {
  CARD_SETTLED_MS,
  RevealCard,
  RevealSection,
  useRevealed,
} from "./SectionReveal";
import TwoToneIcon, { type TwoToneIconName } from "./TwoToneIcon";

/**
 * 가격 비교 — 뒤섞인 업체 네 곳이 낮은 가격순으로 **스스로 줄을 선다.**
 *
 * 리틀리 타일 짜임: 넓은 옅은 회색 칸 하나에 줄 세우기 움직임만 크게 두고(섞임 ↔ 줄 섬을 되풀이),
 * 그 아래 TIP 세 줄로 말을 나눈다. 상품 사진·세부는 뺐다 — 한눈에 «줄을 선다» 만 보이게.
 *
 * 줄의 생김새는 몰 상품 상세의 «공급사 N곳 가격 비교»(`OfferTable.tsx`)를 따른다. 가격과 업체 이름은 예시다.
 * 발주기관은 업체를 직접 고르고, 기업 회원에게는 가장 낮은 가격 하나만 보인다(`viewer-mask.ts`).
 *
 * «최저가»·«3분» 은 쓰지 않는다 — 대표가 «최저가» 를 막았고, 3분은 잰 적이 없다.
 */
const OFFERS = [
  { name: "업체 나", price: 119_000, lead: 2, badge: null },
  { name: "업체 라", price: 124_500, lead: 1, badge: "중소기업" },
  { name: "업체 다", price: 108_000, lead: 2, badge: "여성기업" },
  { name: "업체 가", price: 128_000, lead: 3, badge: null },
];

const TIPS: {
  icon: TwoToneIconName;
  fill: string;
  title: string;
  body: string;
}[] = [
  {
    icon: "search",
    fill: "#ffec9e",
    title: "업체를 찾지 않아도 돼요",
    body: "한 상품을 파는 업체들이 낮은 가격순으로 줄을 서요",
  },
  {
    icon: "bank",
    fill: "#cfe0ff",
    title: "발주기관은 직접 골라요",
    body: "납기와 인증 표시까지 보고 업체를 골라 주문해요",
  },
  {
    icon: "cartCheck",
    fill: "#c9ecd9",
    title: "기업 회원은 바로 사요",
    body: "가장 낮은 가격 하나로 바로 주문해요",
  },
];

/** 섞인 채 머무는 시간 · 줄 선 채 머무는 시간 (ms) */
const SHUFFLED_MS = 1600;
const SORTED_MS = 3600;

const LOWEST = Math.min(...OFFERS.map((offer) => offer.price));
const won = (value: number) => value.toLocaleString("ko-KR");

export default function PriceCompare() {
  return (
    <RevealSection id="compare" className="bg-blue-tint py-20 sm:py-32">
      <div className="container-content px-5 sm:px-10">
        <SectionHeading
          title={
            <>
              견적부터 계약까지
              <br />모두 한 화면에서
            </>
          }
        />

        <RevealCard className={`${SECTION_BODY_GAP} mx-auto max-w-[1200px]`}>
          <div className="flex justify-center rounded-[30px] bg-[#f5f5f5] px-5 py-10 sm:px-10 sm:py-16">
            <SortingList />
          </div>

          <ul className="mt-12 grid gap-9 sm:mt-14 lg:grid-cols-3 lg:gap-6">
            {TIPS.map(({ icon, fill, title, body }) => (
              <li key={title} className="flex items-start gap-5">
                <span
                  className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[16px] sm:h-16 sm:w-16"
                  style={{ backgroundColor: fill }}
                >
                  <TwoToneIcon name={icon} className="h-8 w-8 sm:h-9 sm:w-9" />
                </span>
                <div className="pt-1">
                  <p
                    className="text-text text-xl leading-[1.3] font-bold sm:text-2xl"
                    style={{ letterSpacing: "-0.04em" }}
                  >
                    {title}
                  </p>
                  <p className="mt-2 text-base leading-[1.6] font-medium text-[#727582] sm:text-lg">
                    {body}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </RevealCard>
      </div>
    </RevealSection>
  );
}

function SortingList() {
  const revealed = useRevealed();
  const [sorted, setSorted] = useState(false);

  // 보이기 시작하면 줄을 세우고, 섞임 ↔ 줄 섬을 되풀이한다. 움직임 줄이기면 줄 선 채로 둔다.
  useEffect(() => {
    if (!revealed) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setSorted(true);
      return;
    }
    let timer = setTimeout(function step(next = true) {
      setSorted(next);
      timer = setTimeout(() => step(!next), next ? SORTED_MS : SHUFFLED_MS);
    }, CARD_SETTLED_MS + 350);
    return () => clearTimeout(timer);
  }, [revealed]);

  const rankOf = (price: number) =>
    OFFERS.filter((offer) => offer.price < price).length;

  return (
    <div className="w-full max-w-[560px]">
      {/* 무엇을 사는지 먼저 — 상품 한 줄 */}
      <div className="mb-7 flex items-center gap-4">
        <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-[16px] bg-white sm:h-[72px] sm:w-[72px]">
          <Image
            src="/images/landing/toner-set-generic.svg"
            alt=""
            fill
            sizes="72px"
            className="object-contain p-1.5"
          />
        </span>
        <div className="min-w-0">
          <p
            className="text-text text-xl leading-[1.3] font-bold sm:text-2xl"
            style={{ letterSpacing: "-0.04em" }}
          >
            프린터 토너 4색 세트
          </p>
          <p className="mt-1 text-sm font-medium text-[#8a8f99] sm:text-base">
            업체 4곳이 팔고 있어요
          </p>
        </div>
      </div>
      <div className="flex items-baseline justify-between gap-3 px-1">
        <p className="text-text text-lg font-semibold sm:text-xl">
          공급사 4곳 가격 비교
        </p>
        <p
          className={`text-sm font-semibold transition-colors duration-500 ${sorted ? "text-text" : "text-[#b0b5bd]"}`}
        >
          낮은 가격순
        </p>
      </div>

      {/* 줄을 세우는 움직임은 자리(translate)로만 만든다 — 읽는 순서는 처음부터 낮은 가격순이다 */}
      <ol className="relative mt-5 h-[392px] sm:h-[408px]">
        {[...OFFERS]
          .sort((a, b) => a.price - b.price)
          .map((offer) => {
            const rank = rankOf(offer.price);
            const start = OFFERS.indexOf(offer);
            const best = sorted && offer.price === LOWEST;
            return (
              <li
                key={offer.name}
                className={`absolute inset-x-0 top-0 flex h-[88px] items-center justify-between gap-3 rounded-[20px] border-2 bg-white px-5 transition-[transform,border-color,box-shadow] duration-900 ease-[cubic-bezier(0.22,1,0.36,1)] sm:h-[92px] sm:px-6 ${
                  best
                    ? "z-10 border-transparent shadow-[0_18px_40px_rgba(111,150,255,0.22)]"
                    : "border-transparent"
                }`}
                style={{
                  transform: `translateY(${(sorted ? rank : start) * 114}%)`,
                }}
              >
                {/* 가장 낮은 줄의 테두리 — 파스텔 세 빛(노랑·하늘·연두) 띠가 서서히 켜진다 */}
                <span
                  aria-hidden="true"
                  className={`pastel-ring transition-opacity duration-700 ${best ? "opacity-100" : "opacity-0"}`}
                />
                <div className="min-w-0">
                  <p className="text-text flex flex-wrap items-center gap-1.5 text-base font-semibold whitespace-nowrap sm:text-lg">
                    {offer.name}
                    {offer.badge && (
                      <span className="rounded-full bg-[#f4f5f6] px-2 py-0.5 text-xs font-semibold text-[#727582]">
                        {offer.badge}
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 text-sm text-[#8a8f99]">
                    납기 {offer.lead}일
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3 tabular-nums">
                  {best && (
                    <span className="rounded-full bg-[#191f28] px-2.5 py-1 text-xs font-semibold text-white sm:text-sm">
                      가장 낮은 가격
                    </span>
                  )}
                  <p
                    className={`leading-tight font-semibold ${best ? "text-text text-2xl sm:text-[28px]" : "text-lg text-[#4e5968] sm:text-xl"}`}
                  >
                    {won(offer.price)}
                    <span className="ml-0.5 text-[0.65em]">원</span>
                  </p>
                </div>
              </li>
            );
          })}
      </ol>
    </div>
  );
}
