"use client";

import Image from "next/image";
import { X } from "lucide-react";

import { useShop } from "@/app/providers/ShopProvider";
import type { AssignedLine } from "@/lib/cart-combination";
import { readAtLabel } from "@/lib/link-items-types";
import { customerPriceNote } from "@/lib/cart-amounts";
import { acceptsDirectContract } from "@/lib/direct-offers";
import { acceptsQuantity, orderMinimum } from "@/lib/offer-facts";
import { customerUnitPriceAt, effectiveOffers, rankOffers, supplierLabel } from "@/lib/offer-pricing";
import QuantityStepper from "../QuantityStepper";

interface CartItemProps {
  line: AssignedLine;
  selected: boolean;
  onToggleSelect: (productId: string) => void;
  /** 줄 빼기(«−»·×). 장바구니 화면은 «되돌리기» 알림과 함께 뺀다. 없으면 그냥 뺀다. */
  onRemove?: (productId: string) => void;
  /** 줄마다 업체를 고를 수 있는가 — 발주기관만. 공급기업은 최저가로 정해진다(칩만). */
  canChoose?: boolean;
}

const won = (n: number) => n.toLocaleString("ko-KR");

/**
 * 장바구니 한 줄 — 상품 · 수량 · **업체** · 금액.
 *
 * 업체 칸은 조합 방식(최저가 조합 / 업체 최소화)이 정한다. 발주기관은 줄마다 업체를 직접 고를 수 있고(셀렉트),
 * 고른 줄은 방식이 바꾸지 않는다(대표 2026-12-20 «업체 고르도록 둬»). 공급기업은 칩만 보인다(늘 최저가).
 * 최저가가 아닌 업체로 잡혔으면 «최저 대비 +N원» 을 같이 보여 준다 — 업체 최소화·직접 고른 업체가 무엇을
 * 대가로 치르는지 줄 단위로 보인다.
 *
 * 공급사가 최소 주문 수량을 정했으면 수량은 그 아래로 내려가지 않는다(상세와 같은 `orderMinimum`).
 * 그 값이 생기기 전에 담긴 줄은 이유와 «N개로 맞추기» 를 보인다 — 말없이 수량을 바꾸지 않는다.
 */
export default function CartItem({ line, selected, onToggleSelect, onRemove, canChoose = false }: CartItemProps) {
  const { updateQuantity, removeFromCart, chooseOffer } = useShop();
  // 고객에게는 부가세 포함 단가와 «단가 × 수량» 을 보인다. 공급가액·부가세·합계는 요약(`CartSummary`)이 정한다.
  const { product, quantity, offer, customerUnitPrice, cheapestCustomerUnitPrice } = line;

  const extra = (customerUnitPrice - cheapestCustomerUnitPrice) * quantity;
  const offers = effectiveOffers(product);
  // 발주기관(`canChoose`)은 직접 계약을 받는 업체만 고르고 그 값만 본다(대표 2026-12-21·22). 조합 입구에서 이미 걸렀지만
  // 파는 업체가 모두 받지 않는 상품은 그대로 오므로 여기서도 거른다 — 그 줄은 값 대신 «직접 계약 업체 없음».
  const pickable = canChoose ? offers.filter(acceptsDirectContract) : offers;
  const unbuyable = canChoose && !acceptsDirectContract(offer);
  const minimum = orderMinimum(offers);
  const belowMinimum = quantity < minimum;
  const metaLine = [
    product.tag,
    product.codeLabel && product.code ? `${product.codeLabel} ${product.code}` : product.code,
  ]
    .filter(Boolean)
    .join(" · ");
  const remove = () => (onRemove ?? removeFromCart)(product.id);
  // 발주기관이 고를 수 있는 줄 — 실명 업체가 둘 이상(링크 구매 줄은 업체가 정해져 있다)
  const choosable = canChoose && !offer.link && pickable.filter(candidate => candidate.supplierName).length > 1;

  return (
    <article className="grid grid-cols-[auto_auto_minmax(0,1fr)] items-center gap-x-4 gap-y-3 rounded-2xl bg-light-soft px-5 py-4 sm:grid-cols-[auto_auto_minmax(0,1.2fr)_minmax(0,1fr)_auto_auto_auto] sm:px-6">
      <input
        type="checkbox"
        checked={selected}
        onChange={() => onToggleSelect(product.id)}
        aria-label={`${product.name} 선택`}
        className="accent-primary relative h-[18px] w-[18px] shrink-0 cursor-pointer before:absolute before:-inset-[13px] before:content-['']"
      />

      <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-white">
        <Image src={product.img} alt={product.name} fill sizes="56px" className="object-contain" />
      </div>

      <div className="min-w-0">
        <h3 className="text-text truncate text-sm font-semibold sm:text-[15px]">{product.name}</h3>
        {metaLine && <p className="text-muted mt-0.5 truncate text-xs">{metaLine}</p>}
        {offer.link && (
          <p className="text-muted mt-0.5 break-words text-sm">
            {offer.link.shopName} {won(offer.link.linkPrice)}원
            {offer.link.readAt
              ? ` (${offer.link.priceMethod === "pasted" ? "붙여 넣은 페이지 " : ""}${readAtLabel(offer.link.readAt)} 기준)`
              : ""}{" "}
            + 심부름값 {won(offer.link.errandFee)}원을 수량으로 나눔
          </p>
        )}
      </div>

      {/* 업체 — 발주기관은 셀렉트(자동 = 조합 방식대로), 나머지는 조합 방식이 잡은 곳 칩 */}
      <div className="col-span-3 min-w-0 sm:col-span-1">
        {choosable ? (
          <div className="flex flex-col gap-1">
            <select
              value={line.pinned ? offer.offerId : ""}
              onChange={event => chooseOffer(product.id, event.target.value || null)}
              aria-label={`${product.name} 공급사`}
              className="text-text w-full min-w-0 rounded-lg border border-border bg-white px-2.5 py-2 text-xs"
            >
              {/* 칸이 좁아 고른 값은 업체 이름이 먼저 보이게 — 값은 펼친 목록과 옆 금액 칸이 말한다 */}
              <option value="">{line.pinned ? "자동으로 정하기" : `${supplierLabel(offer)} · 자동`}</option>
              {rankOffers(pickable, quantity).map(candidate => (
                <option key={candidate.offerId} value={candidate.offerId} disabled={!acceptsQuantity(candidate, quantity)}>
                  {supplierLabel(candidate)} · {won(customerUnitPriceAt(candidate, quantity, product))}원
                  {acceptsQuantity(candidate, quantity) ? "" : " (수량 미달)"}
                </option>
              ))}
            </select>
            <span className="flex flex-wrap items-center gap-x-2 text-xs">
              {line.pinned && <span className="text-primary font-semibold">직접 고름</span>}
              {extra > 0 && <span className="text-muted">최저 대비 +{won(extra)}원</span>}
            </span>
          </div>
        ) : offers.length <= 1 && !offer.supplierName ? (
          <span className="text-muted text-xs">{offer.link ? "씨마켓 구매대행" : "세모네모 판매가"}</span>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="bg-white text-text inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold">
              <span aria-hidden="true" className="bg-primary h-1.5 w-1.5 rounded-full" />
              {supplierLabel(offer)}
            </span>
            {extra > 0 && <span className="text-muted text-sm">최저 대비 +{won(extra)}원</span>}
          </div>
        )}
      </div>

      <div className="col-span-2 col-start-2 flex items-center justify-between gap-4 sm:col-span-1 sm:col-start-auto sm:justify-end">
        <QuantityStepper
          size="sm"
          value={quantity}
          min={minimum}
          onChange={next => updateQuantity(product.id, next)}
          onDecrementAtMin={remove}
          label={`${product.name} 수량`}
        />
      </div>

      <div className="text-right sm:w-28">
        {unbuyable ? (
          <span className="text-muted-strong block text-sm font-semibold">직접 계약 업체 없음</span>
        ) : (
          <>
            <strong className="text-text block text-sm font-semibold sm:text-base">{won(customerUnitPrice * quantity)}원</strong>
            {/* «보이는 단가 × 수량» 은 한 줄로, 말(부가세 포함·면세)은 그 아래 — 좁은 칸(112px)에서 «부가 / 세» 로 끊기지 않게 */}
            <span className="text-muted block text-sm">
              {won(customerUnitPrice)}원 × {quantity}
            </span>
            <span className="text-muted block text-sm">{customerPriceNote(line.taxFree)}</span>
          </>
        )}
      </div>

      <button
        type="button"
        onClick={remove}
        className="text-muted hover:text-text relative flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center justify-self-end rounded-full transition-colors before:absolute before:-inset-1.5 before:content-['']"
        aria-label={`${product.name} 삭제`}
      >
        <X size={16} strokeWidth={2} />
      </button>

      {/* 고른 업체를 쓰지 못한 줄 — 말없이 다른 업체로 바뀌지 않게 이유를 적는다 */}
      {canChoose && line.pinMissed && (
        <p className="col-span-full rounded-lg bg-[#FDECEC] px-3 py-2 text-xs leading-5 break-keep text-[#B3261E]">
          고른 업체가 이 품목을 더 팔지 않거나 지금 수량을 받지 않아, 조합 방식대로 {supplierLabel(offer)}로 정했습니다.
        </p>
      )}

      {minimum > 1 &&
        (belowMinimum ? (
          <p className="col-span-full flex flex-wrap items-center gap-x-3 rounded-lg bg-[#FDECEC] px-3 py-1 text-sm leading-5 break-keep text-[#B3261E]">
            <span className="py-2">
              공급사가 정한 최소 주문 수량은 {won(minimum)}개입니다. 수량을 {won(minimum)}개 이상으로 맞춰 주세요.
            </span>
            <button
              type="button"
              onClick={() => updateQuantity(product.id, minimum)}
              className="inline-flex min-h-11 cursor-pointer items-center font-semibold underline underline-offset-2"
            >
              {won(minimum)}개로 맞추기
            </button>
          </p>
        ) : (
          <p className="text-muted col-span-full text-xs leading-5">공급사 최소 주문 수량 {won(minimum)}개</p>
        ))}
    </article>
  );
}
