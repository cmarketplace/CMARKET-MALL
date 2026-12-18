import type { ReactNode } from "react";

import {
  LINE_STAGGER_MS,
  RevealFade,
  RevealLines,
  RevealTitle,
} from "./SectionReveal";

/**
 * 랜딩 글자 크기 규칙 — 랜딩에서 쓰는 크기는 아래 여덟 단계뿐이다(휴대폰 → 태블릿 이상 → 데스크톱).
 *
 *   display  32 → 44 → 60   히어로 제목 하나
 *   title    30 → 40 → 48   섹션 제목(h2) — 굵게(700), 자간 -4%, 줄간 1.3 (리틀리)
 *   heading  24 → 32        카드 제목(h3)·상품 이름·큰 금액
 *   subhead  18 → 20        작은 카드 제목·목록 이름
 *   lead     16 → 18        섹션 설명·히어로 설명
 *   body     16             본문
 *   small    14             보조 설명·주석
 *   caption  12             배지·라벨
 *
 * 섹션 제목과 내용 사이는 `SECTION_BODY_GAP`(48 → 64px) 하나로 띄운다. 제목 위 작은 라벨(아이브로우)은 쓰지 않는다.
 * 그림 속 가짜 화면(HeroUiAnimation 등)은 화면을 줄여 그린 것이라 이 규칙에서 뺀다.
 */
export const SECTION_BODY_GAP = "mt-12 sm:mt-16";

/** 섹션 제목 — 마지막 안내(ClosingCTA)도 같은 규격을 쓴다. 자간은 전역 규칙(-3%)보다 좁게 직접 준다. */
export const SECTION_TITLE_CLASS =
  "text-text text-[30px] leading-[1.3] font-bold sm:text-[40px] lg:text-[48px]";
export const SECTION_TITLE_STYLE = { letterSpacing: "-0.04em" } as const;

/** 섹션 제목 묶음 — 가운데 큰 제목, 옅은 설명. 규격을 여기 한 곳에만 둔다. */
export default function SectionHeading({
  title,
  description,
}: {
  title: ReactNode;
  description?: ReactNode;
}) {
  return (
    <RevealTitle className="mx-auto max-w-3xl text-center">
      <h2 className={SECTION_TITLE_CLASS} style={SECTION_TITLE_STYLE}>
        <RevealLines>{title}</RevealLines>
      </h2>
      {description && (
        <RevealFade delay={LINE_STAGGER_MS * 2 + 250}>
          <p className="text-muted mt-5 text-base leading-[1.8] sm:text-lg">
            {description}
          </p>
        </RevealFade>
      )}
    </RevealTitle>
  );
}

/** 먹색 단추 — 히어로·마무리와 같은 모양. */
export const landingButtonClass =
  "bg-violet hover:bg-violet-strong inline-flex h-13 items-center justify-center gap-1.5 rounded-control px-7 text-base font-semibold text-white transition-colors";

export const landingGhostButtonClass =
  "text-violet-strong bg-violet-soft hover:bg-accent inline-flex h-13 items-center justify-center gap-1.5 rounded-control px-6 text-base font-semibold transition-colors";
