import { Check } from "lucide-react";

import SectionHeading, { SECTION_BODY_GAP } from "./SectionHeading";
import { RevealCard, RevealSection } from "./SectionReveal";

/**
 * 결제 — 기관과 기업이 서로 다르게 낸다.
 *
 * 지금 운영에서 되는 것만 적는다(`CheckoutView.tsx`): 발주기관은 세금계산서 후불을 고를 수 있고, 기업은
 * 씨마켓에 포인트를 먼저 맡기고 주문한다(대표 2026-12-16 — 카드로 바로 결제하지 않는다). 포인트가 모자라면
 * 주문 화면 위의 충전 창에서 저장 카드로 모자란 만큼 충전한다(몰 #63).
 *
 * 짜임은 «같은 물건인데» 섹션과 같은 리틀리 타일이다 — 옅은 회색 큰 칸에 그림 하나, 그 아래 굵은 제목과 옅은 설명.
 * 그림은 코드로 그린다. 카드사·결제사 로고는 넣지 않는다(쓸 수 있는지 확인하지 않았다).
 */
const BUYERS = [
  {
    key: "org",
    label: "발주기관",
    headline: "먼저 받고, 나중에 결제",
    points: [
      "세금계산서로 나중에 결제할 수 있습니다",
      "업체를 직접 골라 주문합니다",
    ],
    Art: InvoiceArt,
  },
  {
    key: "biz",
    label: "기업",
    headline: "포인트를 먼저 맡기고 주문",
    points: [
      "씨마켓 포인트가 모자라면 주문 화면에서 저장 카드로 충전합니다",
      "여러 업체 중 가장 낮은 가격이 적용됩니다",
    ],
    Art: CardsArt,
  },
];

/** 기업 — 카드 두 장(포인트를 채우는 저장 카드)과 «포인트로 결제» 표. 뒤는 옅은 회색으로 기울이고, 앞은 파란 카드. */
function CardsArt() {
  return (
    <div
      aria-hidden="true"
      className="tile-float is-looping relative h-[72%] w-[80%]"
    >
      <div
        className="absolute top-0 right-0 h-[72%] w-[70%] rounded-[18px] bg-gradient-to-br from-white to-[#dfe5ee] shadow-[0_12px_30px_rgba(25,31,40,0.06)]"
        style={{ transform: "rotate(8deg)" }}
      >
        <span className="absolute top-[16%] left-[10%] flex">
          <span className="h-7 w-7 rounded-full bg-[#c9d2df] sm:h-9 sm:w-9" />
          <span className="-ml-3 h-7 w-7 rounded-full bg-[#dde3ec] sm:h-9 sm:w-9" />
        </span>
      </div>
      <div className="absolute bottom-0 left-0 flex h-[72%] w-[74%] flex-col justify-between rounded-[18px] bg-gradient-to-br from-[#4f8dfb] to-[#2563eb] p-[7%] shadow-[0_20px_40px_rgba(37,99,235,0.28)]">
        <span className="block h-[18%] w-[16%] rounded-[6px] bg-white/80" />
        <span className="flex gap-[6%]">
          {[0, 1, 2].map((group) => (
            <span key={group} className="flex gap-1.5">
              {[0, 1, 2, 3].map((dot) => (
                <span
                  key={dot}
                  className="h-2 w-2 rounded-full bg-white/45 sm:h-2.5 sm:w-2.5"
                />
              ))}
            </span>
          ))}
        </span>
        <span className="space-y-2">
          <span className="block h-2.5 w-[22%] rounded-full bg-white/30" />
          <span className="block h-4 w-[48%] rounded-full bg-white/20" />
        </span>
      </div>
      <span className="absolute -right-[2%] -bottom-[8%] flex items-center gap-2 rounded-[16px] bg-[#191f28] px-4 py-3 text-sm font-semibold whitespace-nowrap text-white shadow-[0_12px_28px_rgba(25,31,40,0.2)] sm:px-5 sm:py-3.5 sm:text-lg">
        <Check className="h-4 w-4 sm:h-5 sm:w-5" strokeWidth={3} />
        포인트로 결제
      </span>
    </div>
  );
}

/** 발주기관 — 세금계산서 한 장과 «나중에 결제» 표. */
function InvoiceArt() {
  return (
    <div
      aria-hidden="true"
      className="tile-float is-looping relative h-[66%] w-[54%]"
    >
      <div
        className="absolute inset-0 rounded-[18px] bg-white p-[9%] shadow-[0_16px_36px_rgba(25,31,40,0.08)]"
        style={{ transform: "rotate(-4deg)" }}
      >
        <span aria-hidden="true" className="pastel-ring" />
        <p
          className="text-text text-base font-semibold sm:text-xl"
          style={{ letterSpacing: "-0.04em" }}
        >
          세금계산서
        </p>
        <span className="mt-[8%] block h-px bg-[#e6e8eb]" />
        {[70, 54, 62].map((width) => (
          <span
            key={width}
            className="mt-[7%] flex items-center justify-between"
          >
            <span
              className="block h-2.5 rounded-full bg-[#eceef1]"
              style={{ width: `${width / 2}%` }}
            />
            <span className="block h-2.5 w-[22%] rounded-full bg-[#eceef1]" />
          </span>
        ))}
        <span className="absolute right-[9%] bottom-[10%] left-[9%] flex items-center justify-between">
          <span className="block h-3 w-[24%] rounded-full bg-[#dfe2e6]" />
          <span className="block h-4 w-[34%] rounded-full bg-[#c4c8cf]" />
        </span>
      </div>
      <span className="absolute -right-[18%] -bottom-[14%] flex items-center gap-2 rounded-[16px] bg-[#191f28] px-4 py-3 text-sm font-semibold whitespace-nowrap text-white shadow-[0_12px_28px_rgba(25,31,40,0.2)] sm:px-5 sm:py-3.5 sm:text-lg">
        <Check className="h-4 w-4 sm:h-5 sm:w-5" strokeWidth={3} />
        나중에 결제
      </span>
    </div>
  );
}

export default function Payment() {
  return (
    <RevealSection id="payment" className="bg-white py-20 sm:py-32">
      <div className="container-content px-5 sm:px-10">
        <SectionHeading
          title={
            <>
              기관은 <span className="keyword-gradient-glow">후불</span>로,
              <br />
              기업은 <span className="keyword-gradient-glow">포인트</span>로
            </>
          }
        />
        <RevealCard
          className={`${SECTION_BODY_GAP} mx-auto grid max-w-[588px] gap-12 lg:max-w-[1200px] lg:grid-cols-2 lg:gap-6`}
        >
          {BUYERS.map(({ key, label, headline, points, Art }) => (
            <article key={key}>
              <div className="flex aspect-[588/420] items-center justify-center overflow-hidden rounded-[30px] bg-[#f5f5f5]">
                <Art />
              </div>
              <p className="mt-6 text-base font-semibold text-[#8a8f99] sm:text-lg">
                {label}
              </p>
              <h3
                className="text-text mt-1 text-2xl leading-[1.3] font-bold sm:text-[28px]"
                style={{ letterSpacing: "-0.04em" }}
              >
                {headline}
              </h3>
              <ul className="mt-3 space-y-1 text-base font-semibold text-[#727582]">
                {points.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
            </article>
          ))}
        </RevealCard>
      </div>
    </RevealSection>
  );
}
