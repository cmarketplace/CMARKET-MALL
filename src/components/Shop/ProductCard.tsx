"use client";

import Image from "next/image";
import Link from "next/link";
import { Heart, ShoppingCart } from "lucide-react";

import { addedMessage, removedMessage, restoreCartLines } from "@/lib/cart-feedback";
import { showToast } from "@/lib/shop-toast";
import { cardBadges } from "@/lib/mandatory";
import type { Product } from "./product.data";
import GradeBadge from "./GradeBadge";
import Price from "./Price";
import SocialProofBadge from "./SocialProofBadge";
import { useShop } from "@/app/providers/ShopProvider";
import { customerMedianPrice, priceGrade, productCustomerPrice, productPriceNote } from "@/lib/offer-pricing";

interface ProductCardProps {
  product: Product;
}

export default function ProductCard({ product }: ProductCardProps) {
  const { cartItems, addToCart, removeFromCart, isBookmarked, toggleBookmark } = useShop();

  const isInCart = cartItems.some(item => item.product.id === product.id);
  const bookmarked = isBookmarked(product.id);

  // 가격 등급(GradeBadge) — 고객 단가(부가세 포함)와 낙찰가 중앙값(공급가액)을 같은 축에 올려 견준다(축이 다르면 등급이 틀어진다).
  // 예전에는 목록 카드에도 작은 가격 막대(최저가 점·중앙값 선)를 그렸는데, 설명 없이 일부 카드에만 붙어 같은 줄의
  // 가격 높이가 어긋났다(대표 2026-12-20). 막대는 상세의 «이 제품 가격은 시장 어디쯤인가»(PriceBand)에만 둔다.
  const benchmark = product.benchmark ?? null;
  const price = productCustomerPrice(product);
  const median = benchmark ? customerMedianPrice(benchmark, product) : null;
  const grade = priceGrade(price, median !== null && benchmark ? { ...benchmark, medianPrice: median } : null);

  // 카드 전체가 상세로 가는 Link 라, 버튼을 누를 때 이동까지 함께 일어나면 안 된다.
  const handleBookmarkClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();

    toggleBookmark(product.id);
  };

  const handleCartClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();

    // 담기·빼기 모두 아래 알림으로 말한다 — 아이콘 색만 바뀌면 담겼는지 몰라 한 번 더 누른다(문제 25).
    const inCart = cartItems.find(item => item.product.id === product.id);
    if (inCart) {
      removeFromCart(product.id);
      showToast(removedMessage([inCart]), {
        label: "되돌리기",
        onClick: () => restoreCartLines([inCart], { addToCart, removeFromCart }),
      });
      return;
    }

    addToCart(product);
    showToast(addedMessage(product.name, 1, 1), { label: "장바구니 보기", href: "/shop/cart" });
  };

  return (
    <article className="min-w-0">
      {/* Product Image */}
      {/* 사진 칸 — 흰 면에 얇은 선, 크게 둥근 모서리(랜딩 카드). 상품 사진은 대부분 흰 바탕이라 칸도 희게 두고,
        * 사진은 칸 안쪽 여백 안에서 가운데 맞춤으로 보인다 — 꽉 찬 사진과 작은 사진의 크기가 들쭉날쭉하지 않게. */}
      {/* 상세는 미리 받지 않는다(prefetch={false}) — 목록 한 쪽에 카드가 수십 장이고 카드마다 링크가 둘이라, 화면에 뜬
        * 만큼 미리 받기가 나가 그때마다 문(`proxy.ts` — 세션 확인)을 지난다. 누르면 그때 받는다. */}
      <Link
        href={`/shop/${product.id}`}
        prefetch={false}
        className="group relative block aspect-square cursor-pointer overflow-hidden rounded-[20px] bg-white shadow-[inset_0_0_0_1px_var(--color-border)]"
      >
        <span className="absolute inset-[9%]">
          <Image
            src={product.img}
            alt={product.name}
            fill
            // 휴대폰·태블릿은 2열(가로 46~50%) — 예전 «640px 까지 100vw» 는 휴대폰에서 두 배 큰 사진을 받았다.
            // lg 3열·xl 4열(사이드바가 있으면 한 열 적다), 2xl 은 칸이 1256px 안이라 320px 이면 넉넉하다.
            sizes="(max-width: 1023px) 50vw, (max-width: 1279px) 33vw, 320px"
            // 사진 전체를 보인다(cover 는 가로로 긴 사진·긴 상품의 끝을 잘랐다).
            className="object-contain transition-transform duration-500 ease-out group-hover:scale-[1.04]"
          />
        </span>

        {/* Bookmark */}
        <button
          type="button"
          onClick={handleBookmarkClick}
          aria-label={`${product.name} 찜 ${bookmarked ? "해제" : "하기"}`}
          aria-pressed={bookmarked}
          /* 보이는 크기는 32px 그대로 두고 `before` 로 터치 영역만 44px 로 넓힌다.
           * 목록 한 화면에 이 버튼이 20개 넘게 깔리는데 32px 은 손가락으로 누르기에
           * 작아 옆 카드로 잘못 들어갔다. 원을 키우면 사진 위 인상이 바뀌므로
           * 시각 크기는 건드리지 않는다. */
          // 사진을 덮는 회색 띠 대신 흰 동그라미 위에 아이콘을 얹는다 — 흰 바탕 사진에서도, 짙은 사진에서도 보인다.
          className="text-text absolute top-2.5 right-2.5 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white shadow-[0_1px_4px_rgba(25,31,40,0.16)] transition-colors duration-200 before:absolute before:-inset-1.5 before:content-[''] hover:bg-bg"
        >
          {/* 이름은 «찜» 하나, 아이콘은 하트 하나. 반응 스위치는 찜을 어디에 두는지만 가른다
            * — 켜지면 세모(내 찜·알림), 꺼져 있으면 이 브라우저. 예전에는 꺼지면 «북마크» 였다. */}
          <Heart
            size={18}
            strokeWidth={1.8}
            fill={bookmarked ? "currentColor" : "none"}
            className={bookmarked ? "text-rose-500" : undefined}
          />
        </button>

        {/* Add Cart */}
        <button
          type="button"
          onClick={handleCartClick}
          aria-label={`${product.name} 장바구니 ${isInCart ? "삭제" : "담기"}`}
          /* 북마크와 같은 상단 액션 위계로 맞추고, 그림자 없이 상태 색만으로 구분한다. */
          className={`absolute top-2.5 right-12 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-colors duration-200 before:absolute before:-inset-1.5 before:content-[''] ${
            isInCart
              ? // 담김은 남색으로 채운다. 담기 전은 흰 동그라미이고 hover 도 회색까지만이라 둘이 같아 보이지 않는다
                // (예전에는 담김과 «담기 전 hover» 가 둘 다 bg-primary + text-white 라 담긴 것처럼 읽혔다).
                "bg-primary text-white shadow-[0_1px_4px_rgba(25,31,40,0.16)]"
              : "text-text bg-white shadow-[0_1px_4px_rgba(25,31,40,0.16)] hover:bg-bg"
          }`}
        >
          <ShoppingCart size={16} strokeWidth={1.2} fill="currentColor" />
        </button>
      </Link>

      {/* Product Info */}
      <Link href={`/shop/${product.id}`} prefetch={false} className="block pt-3.5">
        <span className="text-xs font-medium text-muted">{product.tag}</span>

        <h3 className="text-text mt-1.5 line-clamp-2 text-sm leading-[1.55] font-semibold sm:text-[15px]">{product.name}</h3>

        {/* 이름이 같고 규격만 다른 상품이 많다 — 규격이 없으면 같은 상품이 반복되는 것처럼 보인다 */}
        {product.specLabel && (
          <p className="text-muted mt-1 truncate text-xs" title={product.specLabel}>
            규격 · {product.specLabel}
          </p>
        )}

        {/* 법적 구매(의무구매) 제도 — 중소기업은 너무 흔해 카드에선 뺀다(lib/mandatory.ts) */}
        {cardBadges(product.mandatoryPrograms).length > 0 && (
          <p className="mt-1.5 flex flex-wrap gap-1">
            {cardBadges(product.mandatoryPrograms).map(label => (
              // 랜딩의 «여성기업» 표시처럼 회색 작은 칸
              <span key={label} className="bg-bg text-muted-strong rounded-md px-1.5 py-0.5 text-[11px] font-semibold">
                {label}
              </span>
            ))}
          </p>
        )}

        {/* 세모 품목엔 CAS·품번이 없는 것도 많다. 비면 «·» 만 덩그러니 남으므로 줄째 뺀다. */}
        {product.code && (
          <p className="text-muted mt-1.5 truncate text-xs">
            {product.codeLabel ? `${product.codeLabel} · ` : ""}
            {product.code}
          </p>
        )}

        {/* 발주기관에게 파는 업체가 모두 직접 계약을 받지 않는 상품 — 살 수 없는 값은 보이지 않는다(대표 2026-12-22, `forDirectViewer`) */}
        {product.directUnavailable ? (
          <p className="text-muted-strong mt-2.5 text-sm font-semibold">직접 계약 업체 없음</p>
        ) : (
          <Price price={price} note={productPriceNote(product)} className="mt-2.5" />
        )}

        {/*
          여러 곳이 대는 상품이면 지금 값이 «그중 최저가» 라는 사실을 목록에서 알린다.
          한 곳뿐이면 아무 표시도 하지 않는다 — 모든 카드에 붙는 배지는 정보가 아니다.
        */}
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
          {product.offerCount > 1 && !product.directUnavailable && (
            <p className="text-sm font-medium text-muted">공급사 {product.offerCount}곳 중 최저가</p>
          )}
          {!product.directUnavailable && <GradeBadge grade={grade} />}
        </div>

        {/* «대학 5곳이 최근 30일 재구매» — 반응 스위치가 켜졌고 실제 기관 2곳 이상일 때만 서버가 붙인다 */}
        {product.socialProof && <SocialProofBadge proof={product.socialProof} className="mt-1.5" />}
      </Link>
    </article>
  );
}
