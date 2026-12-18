"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import {
  MANDATORY_CATEGORIES,
  mandatoryTarget,
} from "@/config/mandatory-purchase";

import MoneyInput from "./MoneyInput";

const won = (value: number) => value.toLocaleString("ko-KR");

/** 계산기의 분야 키 → 몰 «법적구매» 거르개 코드(`lib/mandatory.ts`). 두 표는 따로 자라서 이름이 다르다. */
const PROGRAM_OF: Record<string, string> = {
  sme: "sme",
  startup: "startup",
  women: "women",
  "disabled-owned": "disabled",
  "severe-disabled": "severe",
  "standard-workplace": "standard",
};

/** 법에 비율이 없거나 몰이 분모를 알 수 없는 분야(기술개발·사회적기업·녹색)는 줄에서 빼고 아래 문장으로 적는다. */
const CALCULABLE = MANDATORY_CATEGORIES.filter(
  (category) => category.base !== "none" && category.base !== "smeGoods",
);

/**
 * 의무구매 계산기 — 올해 구매액을 넣으면 분야별 목표 금액.
 *
 * **브라우저 안에서만 계산한다**(아무것도 보내지 않는다). 분모가 분야마다 달라 물품·용역과 공사를 따로 받는다.
 * 빈 칸이면 무엇이 나오는 도구인지 보이지 않아 1억 원을 예로 넣어 두고, 예라고 적는다.
 *
 * 랜딩 도구 틀(리틀리 휴대폰 화면 자리)에 한 화면으로 들어가게 줄였다 — 분야마다 «이미 산 금액» 칸을 두던
 * 짜임은 틀이 화면을 넘어 뺐다. 여섯 분야가 한 줄씩, 누르면 그 분야 상품으로 간다.
 */
const EXAMPLE = "100000000";

export default function MandatoryCalculator() {
  const [goodsServices, setGoodsServices] = useState(EXAMPLE);
  const [construction, setConstruction] = useState("");

  const totals = {
    goodsServices: Number(goodsServices) || 0,
    construction: Number(construction) || 0,
  };

  return (
    <div>
      {/* 390px 보다 좁은 휴대폰(360·375)에서는 두 칸을 위아래로 — 나란히 두면 «100,000,000» 이 칸 안에서 잘린다 */}
      <div className="grid grid-cols-1 gap-3 min-[390px]:grid-cols-2">
        <MoneyInput
          label="물품·용역 구매액"
          value={goodsServices}
          onChange={setGoodsServices}
        />
        <MoneyInput
          label="공사 구매액 (있으면)"
          value={construction}
          onChange={setConstruction}
        />
      </div>
      <p className="text-muted mt-2.5 text-xs">
        {goodsServices === EXAMPLE && !construction
          ? "예로 1억 원을 넣어 두었어요. 우리 기관 금액으로 바꿔 보세요."
          : "분야별 올해 목표 금액이에요."}
      </p>

      <ul className="mt-4 space-y-1.5">
        {CALCULABLE.map((category) => {
          const target = mandatoryTarget(category, totals) ?? 0;
          return (
            <li key={category.key}>
              <Link
                href={`/shop/products?program=${PROGRAM_OF[category.key]}`}
                className="group flex items-center justify-between gap-3 rounded-[16px] bg-white px-4 py-3"
              >
                <span className="min-w-0">
                  <span className="text-text block text-base font-semibold">
                    {category.label}
                  </span>
                  {/* 휴대폰에서는 줄을 바꿔 다 보인다 — 한 줄로 자르면 «1.1%» 같은 비율이 잘린다 */}
                  <span className="text-muted block text-xs sm:truncate">
                    {category.target}
                  </span>
                </span>
                <span className="text-text flex shrink-0 items-center gap-1.5 text-lg font-semibold tabular-nums">
                  {won(target)}
                  <span className="text-[0.7em]">원</span>
                  <ArrowUpRight
                    aria-hidden="true"
                    className="h-4 w-4 text-[#8a8f99] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
