"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ChevronRight } from "lucide-react";
import Link from "next/link";

import { BUDGET_OPEN } from "@/config/budget";

import TwoToneIcon, { type TwoToneIconName } from "../TwoToneIcon";
import { SECTION_TITLE_CLASS, SECTION_TITLE_STYLE } from "../SectionHeading";
import { RevealCard, RevealSection } from "../SectionReveal";
import BudgetFill from "./BudgetFill";
import InspectionCalendar from "./InspectionCalendar";
import MandatoryCalculator from "./MandatoryCalculator";
import OrgPicks from "./OrgPicks";

/**
 * 구매 담당자 도구 — 의무구매 계산 · 예산 채우기 · 기관별 품목 · 법정 점검.
 *
 * 예전 랜딩에서는 하나하나가 섹션이라 화면이 길었다. 첫 초안에서 모두 뺐다가 다시 넣기로 했고
 * (2026-12-17 대표 «기존 디자인을 해치지 않는 선에서 다시 추가»), 이야기 흐름이 늘어지지 않도록
 * 섹션 **하나**에 탭으로 모았다. 도구를 더할 때도 섹션을 늘리지 말고 여기에 탭으로 더한다.
 *
 * 숨은 탭도 지우지 않고 `hidden` 으로만 감춘다 — 계산하던 금액이 탭을 옮겼다 오면 사라지면 안 된다.
 *
 * 두 칸이다 — 왼쪽은 가로 차례(고른 것만 진하게) · 큰 제목 두 줄 · 활용 팁 세 줄(색 네모 아이콘 + 굵은 한 줄 +
 * 옅은 두 줄)이 한 이야기로 이어지고, 오른쪽은 도구가 든 틀 하나. (세 칸으로 나눴던 짜임은 칸끼리 다퉈 바꿨다.)
 * 도구 안에 있던 제목·설명·주석은 큰 제목과 TIP 으로 옮겼다.
 *
 * 넓은 화면에서는 섹션이 화면에 멈춘 채(sticky) 스크롤하는 만큼 차례가 하나씩 넘어가고, 다 지나면 풀린다
 * (차례 수는 `TOOLS.length` 로 센다 — 예산 기능이 닫혀 있으면 셋).
 * 차례를 누르면 그 차례가 걸리는 스크롤 위치로 옮긴다. 휴대폰·움직임 줄이기에서는 멈추지 않고 그냥 탭이다.
 *
 * «견적 받기» 단추는 두지 않는다. 요청 접수(세모 #2167·#2169)가 운영에 없어 눌러도 접수되지 않는다.
 */
type Tip = { icon: TwoToneIconName; title: string; body: string };

/** TIP 아이콘 바탕 — 상품 띠와 같은 파스텔 셋을 차례로 쓴다. */
const TIP_FILLS = ["#ffec9e", "#cfe0ff", "#c9ecd9"];

const ALL_TOOLS: {
  key: string;
  label: string;
  title: [string, string];
  Panel: () => React.JSX.Element;
  tips: [Tip, Tip, Tip];
  more: { href: string; label: string };
}[] = [
  {
    key: "mandatory",
    label: "의무구매 계산",
    title: ["올해 의무구매 실적이", "걱정된다면"],
    Panel: MandatoryCalculator,
    tips: [
      {
        icon: "calculator",
        title: "구매액만 넣으면 목표가 나와요",
        body: "물품·용역과 공사 구매액을 넣으면 분야별 목표 금액을 계산해요",
      },
      {
        icon: "receiptCheck",
        title: "여섯 분야를 한 번에",
        body: "중소기업·창업기업·여성기업 등 여섯 분야 목표가 한꺼번에 나와요",
      },
      {
        icon: "cartCheck",
        title: "누르면 실적 상품으로",
        body: "분야를 누르면 실적이 되는 업체의 상품으로 바로 넘어가요",
      },
    ],
    more: { href: "/shop/products?program=any", label: "의무구매 상품 보기" },
  },
  {
    key: "budget",
    label: "남은 예산 채우기",
    title: ["연말에 남은 예산을", "채워야 한다면"],
    Panel: BudgetFill,
    tips: [
      {
        icon: "wallet",
        title: "금액만 적으면 돼요",
        body: "남은 예산을 적으면 평소 사던 품목으로 장바구니를 채워요",
      },
      {
        icon: "scale",
        title: "예산을 넘지 않게",
        body: "예산 안에서 품목별 수량을 나눠 담아요",
      },
      {
        icon: "inputBox",
        title: "담기 전에 고칠 수 있어요",
        body: "주문 기록이 없으면 추천 상품으로 채우고, 수량은 담기 전에 고쳐요",
      },
    ],
    more: { href: "/shop/budget", label: "예산 채우기 열기" },
  },
  {
    key: "org",
    label: "기관별 품목",
    title: ["우리 기관에 맞는", "품목을 찾는다면"],
    Panel: OrgPicks,
    tips: [
      {
        icon: "bank",
        title: "기관 유형을 고르면",
        body: "학교·연구기관·지자체처럼 기관 유형별로 품목을 모아 뒀어요",
      },
      {
        icon: "search",
        title: "누르면 바로 검색",
        body: "품목을 누르면 쇼핑몰에서 그 상품을 바로 찾아요",
      },
      {
        icon: "taskList",
        title: "세모네모가 정리한 목록",
        body: "인기 순위가 아니라 세모네모가 기관마다 골라 정리한 품목이에요",
      },
    ],
    more: { href: "/shop/products", label: "전체 상품 보기" },
  },
  {
    key: "inspection",
    label: "법정 점검 주기",
    title: ["건물 법정 점검을", "챙겨야 한다면"],
    Panel: InspectionCalendar,
    tips: [
      {
        icon: "calendarStar",
        title: "무엇을, 얼마나 자주",
        body: "점검 항목마다 해야 하는 주기를 한눈에 봐요",
      },
      {
        icon: "building",
        title: "우리 건물이 대상인지",
        body: "대상 규모를 함께 적어 두어 해당되는지 바로 알 수 있어요",
      },
      {
        icon: "justice",
        title: "일곱 가지를 한곳에",
        body: "방역·소방·승강기·전기 등 건물 법정 점검을 모아 뒀어요",
      },
    ],
    more: { href: "/shop/products", label: "점검 관련 상품 보기" },
  },
];

/** 예산 기능이 닫혀 있으면(`config/budget.ts`) «남은 예산 채우기» 탭을 뺀다 — 금액을 넘길 몰 화면(`/shop/budget`)이 없다. */
const TOOLS = ALL_TOOLS.filter((tool) => BUDGET_OPEN || tool.key !== "budget");

export default function BuyerTools() {
  const [active, setActive] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const tool = TOOLS[active];
  const track = useRef<HTMLDivElement>(null);
  const panels = useRef<(HTMLDivElement | null)[]>([]);
  const [frameHeight, setFrameHeight] = useState<number | null>(null);

  // 틀 바탕 높이 = 지금 도구 높이(«더 보기» 로 펴도 따라간다)
  useEffect(() => {
    const el = panels.current[active];
    if (!el) return;
    const observer = new ResizeObserver(() => setFrameHeight(el.offsetHeight));
    observer.observe(el);
    return () => observer.disconnect();
  }, [active]);
  const [pinned, setPinned] = useState(false);

  // 멈춰 넘기기 — 넓은 화면이고 움직임 줄이기가 아닐 때만
  useEffect(() => {
    const query = window.matchMedia(
      "(min-width: 1024px) and (prefers-reduced-motion: no-preference)",
    );
    const sync = () => setPinned(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!pinned) return;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const el = track.current;
        if (!el) return;
        const room = el.offsetHeight - window.innerHeight;
        const progress = -el.getBoundingClientRect().top / room;
        const index = Math.min(
          TOOLS.length - 1,
          Math.max(0, Math.floor(progress * TOOLS.length)),
        );
        setActive(index);
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
    };
  }, [pinned]);

  /** 차례 고르기 — 멈춰 넘기는 중이면 그 차례의 스크롤 자리로 옮긴다. */
  const select = (index: number) => {
    const el = track.current;
    if (!pinned || !el) {
      setActive(index);
      return;
    }
    const room = el.offsetHeight - window.innerHeight;
    const top = el.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({
      top: top + (room * (index + 0.5)) / TOOLS.length,
      behavior: "smooth",
    });
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const last = TOOLS.length - 1;
    const next = {
      ArrowRight: active === last ? 0 : active + 1,
      ArrowDown: active === last ? 0 : active + 1,
      ArrowLeft: active === 0 ? last : active - 1,
      ArrowUp: active === 0 ? last : active - 1,
      Home: 0,
      End: last,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    select(next);
    tabs.current[next]?.focus();
  };

  return (
    <RevealSection id="tools" className="bg-white py-20 sm:py-32 lg:py-0">
      {/* 스크롤 길이 — 차례 하나에 화면 0.6개. 안쪽이 그동안 화면에 멈춰 있다 */}
      <div ref={track} className="lg:h-[calc(100vh+240vh)]">
        <div className="container-content px-5 sm:px-10 lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:justify-center lg:pt-24">
          {/* 휴대폰에서도 칸 폭을 화면에 묶는다(grid-cols-1 = minmax(0,1fr)). 그냥 grid 면 칸이 도구 틀 안 글줄
              (계산기의 한 줄 설명)의 최소 폭만큼 넓어져 첫 화면이 옆으로 밀렸다(360 폭 58px · 390 폭 27px) */}
          <RevealCard className="grid grid-cols-1 items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,540px)] lg:gap-20">
            {/* 왼쪽 — 차례 · 큰 제목 · 활용 팁이 한 이야기로 읽힌다 */}
            <div className="min-w-0">
              {/* 차례 — 제목 위에 가로로. 고른 것만 진하게 */}
              <div
                role="tablist"
                aria-label="구매 담당자 도구"
                aria-orientation="horizontal"
                onKeyDown={onKeyDown}
                className="-mx-5 flex gap-6 overflow-x-auto px-5 sm:mx-0 sm:px-0"
              >
                {TOOLS.map(({ key, label }, i) => {
                  const selected = i === active;
                  return (
                    <button
                      key={key}
                      ref={(el) => {
                        tabs.current[i] = el;
                      }}
                      type="button"
                      role="tab"
                      id={`tool-tab-${key}`}
                      aria-selected={selected}
                      aria-controls={`tool-panel-${key}`}
                      tabIndex={selected ? 0 : -1}
                      onClick={() => select(i)}
                      className={`shrink-0 cursor-pointer text-left text-lg font-semibold whitespace-nowrap transition-colors sm:text-xl ${
                        selected
                          ? "text-text"
                          : "text-[#c4c8cf] hover:text-[#8a8f99]"
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
              <h2
                key={`title-${tool.key}`}
                className={`${SECTION_TITLE_CLASS} tool-swap mt-8 text-left sm:mt-10`}
                style={SECTION_TITLE_STYLE}
              >
                {tool.title[0]}
                <br />
                <span className="text-[#8a8f99]">{tool.title[1]}</span>
              </h2>
              <div key={`tips-${tool.key}`} className="tool-swap">
                <ul className="mt-10 space-y-7 sm:mt-12">
                  {tool.tips.map(({ icon, title, body }, i) => (
                    <li key={title} className="flex items-start gap-5 sm:gap-6">
                      <span
                        className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[16px] sm:h-16 sm:w-16"
                        style={{ backgroundColor: TIP_FILLS[i] }}
                      >
                        <TwoToneIcon
                          name={icon}
                          className="h-8 w-8 sm:h-9 sm:w-9"
                        />
                      </span>
                      <div className="pt-1">
                        <p
                          className="text-text text-xl leading-[1.3] font-bold sm:text-2xl"
                          style={SECTION_TITLE_STYLE}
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
                <Link
                  href={tool.more.href}
                  className="mt-10 inline-flex items-center gap-1 text-lg font-semibold text-[#8a8f99] transition-colors hover:text-[#191f28]"
                >
                  {tool.more.label}
                  <ChevronRight aria-hidden="true" className="h-5 w-5" />
                </Link>
              </div>
            </div>

            {/* 도구 틀 — 리틀리의 휴대폰 화면 자리. 숨은 도구도 지우지 않아 적던 금액이 남는다 */}
            <div className="relative grid grid-cols-1">
              {/* 틀 바탕 — 지금 고른 도구 높이만큼만 그리고, 바뀌면 높이가 부드럽게 따라간다 */}
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-0 rounded-[32px] bg-[#f4f5f6] transition-[height] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{ height: frameHeight ?? "100%" }}
              >
                <span className="pastel-ring" />
              </div>
              {/* 도구 넷을 한 칸에 겹쳐 둔다 — 칸 높이가 가장 큰 도구에 맞춰져, 차례를 바꿔도 위치가 튀지 않는다.
                      숨은 도구는 지우지 않고 감추기만 해 적던 금액이 남는다 */}
              {TOOLS.map(({ key, Panel }, i) => (
                <div
                  key={key}
                  ref={(el) => {
                    panels.current[i] = el;
                  }}
                  role="tabpanel"
                  id={`tool-panel-${key}`}
                  aria-labelledby={`tool-tab-${key}`}
                  aria-hidden={i !== active}
                  inert={i !== active}
                  tabIndex={i === active ? 0 : -1} // 누를 것이 없는 탭(법정 점검)도 키보드로 내용에 닿게 한다
                  className={`focus-visible:outline-primary relative self-start rounded-[32px] p-5 [grid-area:1/1] focus-visible:outline-2 sm:p-6 ${
                    i === active ? "" : "invisible max-lg:hidden"
                  }`}
                >
                  <Panel />
                </div>
              ))}
            </div>
          </RevealCard>
        </div>
      </div>
    </RevealSection>
  );
}
