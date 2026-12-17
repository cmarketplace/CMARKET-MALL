"use client";

import { Phone, Star } from "lucide-react";

import SectionHeading from "./SectionHeading";
import {
  CARD_SETTLED_MS,
  RevealCard,
  RevealSection,
  useRevealed,
} from "./SectionReveal";

/**
 * 붙잡는 질문 — 왜 같은 물건을 더 비싸게 사게 되는지 세 가지(문제). 답은 다음 섹션(가격 비교)이 한다.
 * 짜임은 리틀리 «코딩, 디자인없이» 섹션을 따른다.
 *
 * 아는 업체에 다시 연락하는 데는 이전 거래라는 근거가 있다 — 담당자를 탓하는 말투로 쓰지 않는다.
 *
 *   타일 384×360 · 둥글기 30 · #f5f5f5 · 사이 24 · 제목과 60 띄움
 *   타일 아래: 굵은 한 줄 28px(700, 자간 -4%) → 12px 아래 옅은 설명 16px(600)
 *   타일 안: 큰 알약 두 개 / 큰 숫자 / 흰 카드 속 그래프 — 그림 하나가 말 한 줄을 대신한다.
 *
 * 그림 속 움직임은 카드가 다 앉은 뒤(`CARD_SETTLED_MS`)에 한 번만 돈다.
 */
const POINTS = [
  {
    key: "known",
    title: "알던 업체와의 거래",
    body: "작년에 산 곳, 선배가 알려 준 곳에 다시 연락하게 돼요",
    Art: KnownVendorArt,
  },
  {
    key: "limit",
    title: "견적 비교의 한계",
    body: "받은 견적서가 한두 장이면 비싼지 알 수가 없어요",
    Art: QuoteLimitArt,
  },
  {
    key: "days",
    title: "업체 찾기만 3일째",
    body: "전화하고, 회신 기다리고, 엑셀로 정리하고",
    Art: DaysArt,
  },
] as const;

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const CARD_TITLE_STYLE = { letterSpacing: "-0.04em" } as const;

export default function BeforeAfter() {
  return (
    <RevealSection id="why" className="bg-white py-20 sm:py-32">
      <div className="container-content px-5 sm:px-10">
        <SectionHeading
          title={
            <>
              같은 물건인데
              <br />
              <span className="keyword-gradient-glow">더 비싸게</span> 사고 있진
              않나요?
            </>
          }
        />

        <RevealCard className="mx-auto mt-10 grid max-w-[384px] gap-12 sm:mt-[60px] lg:max-w-[1200px] lg:grid-cols-3 lg:gap-6">
          {POINTS.map(({ key, title, body, Art }) => (
            <article key={key} className="text-center">
              <div className="flex aspect-[384/360] items-center justify-center overflow-hidden rounded-[30px] bg-[#f5f5f5]">
                <Art />
              </div>
              <h3
                className="text-text mt-6 text-2xl leading-[1.3] font-bold sm:text-[28px]"
                style={CARD_TITLE_STYLE}
              >
                {title}
              </h3>
              <p className="mt-3 text-base leading-[1.4] font-semibold text-[#727582]">
                {body}
              </p>
            </article>
          ))}
        </RevealCard>
      </div>
    </RevealSection>
  );
}

/** 큰 알약 두 개 — 흰 알약(작년 그 업체)과 먹색 알약(다시 전화하기). 차례로 올라온다. */
function KnownVendorArt() {
  const revealed = useRevealed();
  const rise = (i: number) => ({
    opacity: revealed ? 1 : 0,
    transform: revealed ? "none" : "translateY(16px)",
    transition: `opacity 600ms ${EASE} ${CARD_SETTLED_MS + i * 160}ms, transform 600ms ${EASE} ${CARD_SETTLED_MS + i * 160}ms`,
  });

  return (
    <div
      aria-hidden="true"
      className={`tile-float flex w-[74%] flex-col gap-4 ${revealed ? "is-looping" : ""}`}
      style={{ animationDelay: `${CARD_SETTLED_MS + 600}ms` }}
    >
      <div
        className="flex h-[80px] items-center gap-4 rounded-[20px] bg-white px-4"
        style={rise(0)}
      >
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-[#ffec9e]">
          <Star className="text-text h-6 w-6" strokeWidth={2.4} />
        </span>
        <span
          className="text-text text-[22px] font-bold sm:text-[27px]"
          style={CARD_TITLE_STYLE}
        >
          작년 그 업체
        </span>
      </div>
      <div
        className="flex h-[80px] items-center justify-center gap-2 rounded-[20px] bg-[#191f28] text-white"
        style={rise(1)}
      >
        <Phone className="h-6 w-6" strokeWidth={2.4} />
        <span
          className="text-[22px] font-bold sm:text-[27px]"
          style={CARD_TITLE_STYLE}
        >
          다시 전화하기
        </span>
      </div>
    </div>
  );
}

/** 흰 카드 속 막대 — 받은 견적은 하나뿐, 나머지 자리는 «?» 로 빈 점선. 견줄 대상이 없다. */
function QuoteLimitArt() {
  const revealed = useRevealed();
  const slots = [false, true, false, false];

  return (
    <div
      aria-hidden="true"
      className="flex h-[62.5%] w-[65%] flex-col rounded-[30px] bg-white px-6 pt-5 pb-6 text-left"
    >
      <p className="text-text text-lg leading-[1.4] font-bold">받은 견적</p>
      <p className="text-[13px] font-medium text-[#9298a6]">
        1장 · 비교할 곳 없음
      </p>
      <div className="mt-4 flex flex-1 items-end justify-between gap-3 border-b border-dashed border-[#e3e5e8]">
        {slots.map((received, i) =>
          received ? (
            <span
              key={i}
              className="w-full rounded-t-[8px] bg-[#191f28]"
              style={{
                height: revealed ? "78%" : "0%",
                transition: `height 800ms ${EASE} ${CARD_SETTLED_MS}ms`,
              }}
            />
          ) : (
            <span
              key={i}
              className={`tile-blink flex h-[78%] w-full items-center justify-center rounded-t-[8px] border-2 border-b-0 border-dashed border-[#d5d8dd] text-base font-bold text-[#b9bec6] ${revealed ? "is-looping" : ""}`}
              style={{
                animationDelay: `${CARD_SETTLED_MS + 900 + i * 400}ms`,
                opacity: revealed ? 1 : 0,
                transition: `opacity 500ms ${EASE} ${CARD_SETTLED_MS + 300 + i * 120}ms`,
              }}
            >
              ?
            </span>
          ),
        )}
      </div>
    </div>
  );
}

/**
 * 큰 «3일» — 리틀리 «0원» 처럼 숫자 릴이 굴러 3 에 앉고, 잠시 머문 뒤 다시 돈다.
 * 숫자 한 칸 높이의 창으로 잘라, 멈춰 있을 때는 3 하나만 보인다.
 */
const REEL = ["3", "8", "1", "6", "2", "9", "5", "3"];

function DaysArt() {
  const revealed = useRevealed();

  return (
    <div
      aria-hidden="true"
      className="relative h-full w-full text-[160px] leading-none font-bold text-black sm:text-[200px]"
      style={{ letterSpacing: "-0.02em" }}
    >
      {/* 숫자 한 칸 높이의 창 — 도는 동안에만 다른 숫자가 지나가고, 멈추면 3 하나만 남는다 */}
      <div
        className="absolute left-1/2 h-[1.15em] -translate-x-[60%] overflow-hidden"
        style={{
          top: "calc(50% - 0.575em)",
          maskImage:
            "linear-gradient(to bottom, transparent, #000 14%, #000 86%, transparent)",
        }}
      >
        <div
          className={`tile-reel ${revealed ? "is-looping" : ""}`}
          style={{ animationDelay: `${CARD_SETTLED_MS}ms` }}
        >
          {REEL.map((digit, i) => (
            <span
              key={i}
              className="flex h-[1.15em] items-center justify-center"
            >
              {digit}
            </span>
          ))}
        </div>
      </div>
      <span
        className="absolute left-1/2 ml-[1.1em] text-[40px] sm:text-[48px]"
        style={{ top: "calc(50% + 0.6em)", letterSpacing: "-0.02em" }}
      >
        일
      </span>
    </div>
  );
}
