"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { TENANT } from "@/config/tenant";

import { SemoNemoLogo } from "./SemoNemoLogo";
import { HERO_COLLAPSE_AT } from "./VideoHero";

/** 차례 — 이 페이지에 실제로 있는 섹션만 가리킨다. */
const MENU = [
  { href: "#compare", label: "가격 비교" },
  { href: "#mandatory", label: "의무구매" },
  { href: "#tools", label: "담당자 도구" },
];

/**
 * 랜딩 머리말 — 화면 위에 떠서 늘 따라온다.
 *
 * 히어로 영상이 맨 위에서 화면을 가득 채우도록 머리말은 자리를 차지하지 않고(fixed) 그 위에 뜬다.
 * 영상 위에 있는 동안(스크롤 전)은 글자·로고·테두리를 흰색으로 바꾼다.
 *
 * 리틀리 머리말을 따른다 — 맨 위에서는 바탕 없이 넓게 놓이고, 스크롤하면 본문 폭(1120px)으로 좁아지며
 * 옅은 회색 반투명 면(85%)과 배경 흐림(10px)이 깔린다. 그림자는 없다.
 *
 * 위에 딱 붙지 않게 띄운다. 가운데에는 semo/nemo 로고(SemoNemoLogo)를 둔다.
 */
export default function LandingHeader() {
  const [floating, setFloating] = useState(false);
  // 맨 위에서는 히어로 영상이 화면을 가득 채워 머리말이 영상 위에 놓인다 — 그때만 흰 글자
  const [onVideo, setOnVideo] = useState(true);

  useEffect(() => {
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const onScroll = () => {
      setFloating(window.scrollY > 80);
      setOnVideo(window.scrollY <= HERO_COLLAPSE_AT && !reduced);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      data-landing-header
      className="pointer-events-none fixed inset-x-0 top-0 z-50 pt-5 sm:pt-7"
    >
      <div className="landing-gutter">
        <nav
          aria-label="랜딩 메뉴"
          className={`pointer-events-auto mx-auto grid h-16 w-full rounded-[20px] transition-[max-width,background-color,backdrop-filter] duration-500 ease-out ${
            floating
              ? "max-w-[min(100%,1120px)] bg-[rgba(237,238,240,0.85)] backdrop-blur-[10px]"
              : "max-w-full bg-transparent"
          } grid-cols-[1fr_auto] items-center gap-4 pr-3 pl-5 lg:grid-cols-[1fr_auto_1fr] lg:pl-7`}
        >
          <div className="hidden items-center gap-6 lg:flex">
            {MENU.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`text-base font-medium transition-colors ${
                  onVideo
                    ? "text-white hover:text-white/75"
                    : "text-text hover:text-primary"
                }`}
              >
                {item.label}
              </Link>
            ))}
          </div>

          <Link
            href="/"
            aria-label={`${TENANT.shopName} 쇼핑몰 홈`}
            className="flex items-center justify-center"
          >
            <SemoNemoLogo
              className={`h-7 w-auto transition-colors sm:h-8 ${
                onVideo ? "text-white" : "text-[#343434]"
              }`}
            />
          </Link>

          <div className="flex items-center justify-end gap-2">
            <Link
              href="/login"
              className={`hidden h-11 items-center rounded-full border px-5 text-sm font-semibold transition-colors sm:flex ${
                onVideo
                  ? "border-white text-white hover:bg-white hover:text-navy"
                  : "border-navy text-navy hover:bg-navy hover:text-white"
              }`}
            >
              로그인
            </Link>
            <Link
              href="/shop"
              className="bg-primary hover:bg-primary-dark flex h-11 items-center rounded-full px-5 text-sm font-semibold whitespace-nowrap text-white transition-colors"
            >
              쇼핑몰 가기
            </Link>
          </div>
        </nav>
      </div>
    </header>
  );
}
