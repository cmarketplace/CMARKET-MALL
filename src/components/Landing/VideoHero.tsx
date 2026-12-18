"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

import { HERO_MEDIA } from "@/config/hero-media";

/** 이만큼(px)만 스크롤해도 영상이 카드로 줄어든다 — 머리말도 같은 값으로 흰 글자를 끈다 */
export const HERO_COLLAPSE_AT = 4;

const RADIUS = 24; // --radius-lg
const MAX_W = 1280; // .landing-gutter 의 본문 최대 폭

/**
 * 가로 폭에 맞춰 비율이 바뀌는 영상 히어로. 영상 경로는 hero-media.ts에서 관리한다.
 *
 * 문구에 «최저가만» 을 쓰지 않는다(2026-12-17 대표). 발주기관은 업체를 직접 고를 수 있어 사실과 다르고,
 * 근거를 대야 하는 최상급 표현이다.
 *
 * 스크롤 — 두 단계다.
 *  1. 처음에는 영상이 화면을 가득 채운다(머리말은 그 위에 흰 글자로 뜬다). 스크롤을 시작하는 순간
 *     영상 면이 머리말 아래, 예전 히어로 카드 자리(양옆 여백·최대 1280px·21:9/16:9/4:5)로
 *     한 번에(0.7초) 줄어든다. 맨 위로 돌아오면 다시 화면 가득이 된다. 영상은 잘리지 않고
 *     면 크기와 함께 줄어든다(object-cover).
 *     히어로 자리는 늘 카드 높이다. 화면 가득일 때만 영상 면이 그 아래로 화면 끝까지 넘치고,
 *     본문(.landing-hero-follow)은 그만큼(`--hero-push`) 아래로 밀려 화면 끝에 붙어 있다.
 *     줄어들 때 둘이 같은 0.7초·같은 곡선으로 움직여, 본문이 영상 아래 끝에 붙은 채 함께 올라온다.
 *  2. 그다음은 보통 페이지처럼 카드와 본문이 함께 위로 스크롤된다(본문이 카드를 덮지 않는다).
 * 모션 최소화 설정이면 처음부터 카드 자리에 있고 움직이지 않는다. 영상도 받지 않고 표지 그림만 보인다.
 * 휴대폰(폭 640px 미만)도 영상(약 13.7MB)을 받지 않고 표지 그림만 보인다(2026-12-18 대표).
 * (`<source media>` — 이 속성을 모르는 옛 브라우저는 예전처럼 영상을 받는다).
 */
export default function VideoHero() {
  const hasVideo = HERO_MEDIA.src.length > 0;
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    let frame = 0;
    const update = () => {
      frame = 0;
      const vw = document.documentElement.clientWidth;
      const vh = window.innerHeight;
      const y = window.scrollY;

      // 카드가 멈출 자리 — 예전 히어로 카드와 같은 여백·최대 폭·비율·높이 제한
      const gutter = vw >= 1024 ? 64 : vw >= 640 ? 40 : 20;
      const w = Math.min(vw - gutter * 2, MAX_W);
      const side = (vw - w) / 2;
      const headerH =
        document.querySelector<HTMLElement>("[data-landing-header]")
          ?.offsetHeight ?? 0;
      const top = headerH + (vw >= 640 ? 24 : 16);
      const ratio = vw >= 1024 ? 21 / 9 : vw >= 640 ? 16 / 9 : 4 / 5;
      const h = Math.min(Math.max(w / ratio, 440), 760);
      const cardBottom = top + h;

      const collapsed = reduced || y > HERO_COLLAPSE_AT;
      // 히어로 자리는 카드 아래 끝까지. 화면 가득일 때는 면의 아래를 화면 끝까지 늘린다(음수 bottom)
      el.style.setProperty("--hh", `${cardBottom}px`);
      el.style.setProperty("--ct", `${collapsed ? top : 0}px`);
      el.style.setProperty("--cl", `${collapsed ? side : 0}px`);
      el.style.setProperty("--cb", `${collapsed ? 0 : cardBottom - vh}px`);
      el.style.setProperty("--cr", `${collapsed ? RADIUS : 0}px`);

      // 본문은 영상 면 아래 끝에 붙는다 — 화면 가득일 때는 화면 끝까지 밀려 있다
      document.documentElement.style.setProperty(
        "--hero-push",
        `${collapsed ? 0 : Math.max(vh - cardBottom, 0)}px`,
      );
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    // 첫 자리를 잡은 뒤부터 움직임을 켠다 — 처음 그릴 때 미끄러지지 않게
    const ready = requestAnimationFrame(() =>
      document.documentElement.setAttribute("data-hero-ready", ""),
    );
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(ready);
      document.documentElement.removeAttribute("data-hero-ready");
      document.documentElement.style.removeProperty("--hero-push");
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <>
      <section
        ref={ref}
        className="landing-hero relative w-full"
      >
        {/* 영상 면 — 화면 가득에서 카드 크기로 실제로 줄어든다 */}
        <div className="landing-hero-frame bg-navy absolute isolate overflow-hidden">
          {hasVideo ? (
            <video
              autoPlay
              muted
              loop
              playsInline
              preload="metadata"
              poster={HERO_MEDIA.poster || undefined}
              aria-hidden="true"
              className="landing-hero-media absolute inset-0 h-full w-full object-cover"
            >
              {/* 움직임 줄이기를 켠 사람과 휴대폰(640px 미만)에는 영상을 고르지 않는다 — 받지도 않고 표지 그림(poster)만 보인다.
                  JS 가 돌기 전(서버 그림)부터 브라우저가 스스로 거른다. 처음 열 때 폭으로 정하므로 휴대폰을 눕혀도 새로 받지 않는다 */}
              <source
                src={HERO_MEDIA.src}
                type={HERO_MEDIA.type}
                media="(prefers-reduced-motion: no-preference) and (min-width: 640px)"
              />
            </video>
          ) : (
            <HeroMediaFallback />
          )}

          <div
            aria-hidden="true"
            className="landing-hero-shade pointer-events-none absolute inset-0 bg-black"
          />
        </div>

        {/* 카피 — 보이는 영상 면의 한가운데 */}
        <div className="landing-hero-copy absolute flex items-center justify-center py-12">
          <div className="container-content w-full px-6 text-center sm:px-10">
            <div className="mx-auto max-w-5xl">
              <h1 className="text-[32px] leading-[1.25] break-keep font-semibold tracking-tight text-white sm:text-[44px] lg:text-[60px]">
                일하는 모든 곳에 필요한 물품
                <br />
                여러 업체 가격을 한 번에
              </h1>

              <p className="mx-auto mt-5 max-w-2xl text-base leading-[1.8] font-medium text-white/95 sm:text-lg">
                승인된 상품만 모았습니다. 업체별로 비교해 고르거나, 가장 낮은
                가격으로 바로 담으세요.
              </p>

              <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
                <Link
                  href="/shop/products"
                  className="bg-violet hover:bg-violet-strong flex h-12 items-center rounded-control px-7 text-sm font-semibold text-white transition-colors"
                >
                  상품 보러 가기
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

    </>
  );
}

/**
 * 영상이 아직 없을 때 그 자리를 채우는 화면.
 *
 * 회색 상자를 두면 «아직 안 만든 자리» 로 보인다. 브랜드 그라데이션과 옅은 궤적으로
 * 채워, 영상이 들어오기 전에도 완성된 화면으로 서 있게 한다. 크기·비율은 영상과 같다.
 */
function HeroMediaFallback() {
  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 bg-[linear-gradient(135deg,#1a1340_0%,#573ec9_46%,#7a63e0_100%)]"
      style={
        HERO_MEDIA.poster
          ? {
              backgroundImage: `url(${HERO_MEDIA.poster})`,
              backgroundSize: "cover",
              backgroundPosition: "center",
            }
          : undefined
      }
    >
      {!HERO_MEDIA.poster && (
        <>
          <div className="absolute inset-0 bg-[radial-gradient(70%_60%_at_78%_18%,rgba(0,200,240,0.42)_0%,transparent_70%)]" />
          <div className="absolute inset-0 bg-[radial-gradient(55%_55%_at_12%_88%,rgba(87,62,201,0.5)_0%,transparent_72%)]" />

          <svg
            viewBox="0 0 1600 900"
            preserveAspectRatio="xMidYMid slice"
            className="absolute inset-0 h-full w-full text-white"
          >
            <g fill="none" stroke="currentColor" strokeWidth="2" opacity="0.14">
              <rect x="-180" y="-260" width="700" height="700" rx="230" />
              <rect x="1120" y="-200" width="760" height="760" rx="260" />
              <rect x="300" y="560" width="980" height="700" rx="280" />
            </g>
            <g
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeDasharray="12 16"
              opacity="0.2"
            >
              <path d="M0 190 H480" />
              <path d="M1060 130 H1600" />
              <path d="M0 760 H340" />
            </g>
          </svg>
        </>
      )}
    </div>
  );
}
