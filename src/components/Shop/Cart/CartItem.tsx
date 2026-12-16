"use client";

import Image from "next/image";
import { X } from "lucide-react";

import { useShop } from "@/app/providers/ShopProvider";
import type { AssignedLine, CombinationMode } from "@/lib/cart-combination";
import { readAtLabel } from "@/lib/link-items-types";
import { customerPriceNote } from "@/lib/cart-amounts";
import { customerUnitPriceAt, effectiveOffers, rankOffers, supplierLabel } from "@/lib/offer-pricing";
import QuantityStepper from "../QuantityStepper";

interface CartItemProps {
  line: AssignedLine;
  mode: CombinationMode;
  selected: boolean;
  onToggleSelect: (productId: string) => void;
}

const won = (n: number) => n.toLocaleString("ko-KR");

/**
 * 장바구니 한 줄 — 상품 · 수량 · **업체** · 금액.
 *
 * 업체 칸은 조합 방식이 정한다. «직접 고르기» 에서만 셀렉트가 되고, 나머지 모드에서는
 * 조합이 잡은 업체가 칩으로 보인다. 최저가가 아닌 업체로 잡혔으면 «최저 대비 +N원» 을
 * 같이 보여 준다 — 업체 최소화가 무엇을 대가로 치르는지 줄 단위로 보인다.
 */
export default function CartItem({ line, mode, selected, onToggleSelect }: CartItemProps) {
  const { updateQuantity, removeFromCart, chooseOffer } = useShop();
  // 고객에게는 부가세 포함 단가와 «단가 × 수량» 을 보인다. 공급가액·부가세·합계는 요약(`CartSummary`)이 정한다.
  const { product, quantity, offer, customerUnitPrice, cheapestCustomerUnitPrice } = line;

  const extra = (customerUnitPrice - cheapestCustomerUnitPrice) * quantity;
  const offers = rankOffers(effectiveOffers(product), quantity);
  const metaLine = [
    product.tag,
    product.codeLabel && product.code ? `${product.codeLabel} ${product.code}` : product.code,
  ]
    .filter(Boolean)
    .join(" · ");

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
        <Image src={product.img} alt={product.name} fill sizes="56px" className="object-cover" />
      </div>

      <div className="min-w-0">
        <h3 className="text-text truncate text-sm font-semibold sm:text-[15px]">{product.name}</h3>
        {metaLine && <p className="text-muted mt-0.5 truncate text-xs">{metaLine}</p>}
        {offer.link && (
          <p className="text-muted mt-0.5 truncate text-[11px]">
            {offer.link.shopName} {won(offer.link.linkPrice)}원
            {offer.link.readAt
              ? ` (${offer.link.priceMethod === "pasted" ? "붙여 넣은 페이지 " : ""}${readAtLabel(offer.link.readAt)} 기준)`
              : ""}{" "}
            + 심부름값 {won(offer.link.errandFee)}원을 수량으로 나눔
          </p>
        )}
      </div>

      {/* 업체 — 모드에 따라 셀렉트 또는 칩 */}
      <div className="col-span-3 min-w-0 sm:col-span-1">
        {mode === "manual" && offers.length > 1 ? (
          <select
            value={offer.offerId}
            onChange={event => chooseOffer(product.id, event.target.value)}
            aria-label={`${product.name} 공급사`}
            className="text-text w-full rounded-lg border border-border bg-white px-2.5 py-2 text-xs"
          >
            {offers.map(candidate => (
              <option key={candidate.offerId} value={candidate.offerId}>
                {supplierLabel(candidate)} · {won(customerUnitPriceAt(candidate, quantity, product))}원
              </option>
            ))}
          </select>
        ) : offers.length <= 1 && !offer.supplierName ? (
          <span className="text-muted text-xs">{offer.link ? "씨마켓 구매대행" : "세모네모 판매가"}</span>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="bg-white text-text inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold">
              <span aria-hidden="true" className="bg-primary h-1.5 w-1.5 rounded-full" />
              {supplierLabel(offer)}
            </span>
            {extra > 0 && <span className="text-muted text-[11px]">최저 대비 +{won(extra)}원</span>}
          </div>
        )}
      </div>

      <div className="col-span-2 col-start-2 flex items-center justify-between gap-4 sm:col-span-1 sm:col-start-auto sm:justify-end">
        <QuantityStepper
          size="sm"
          value={quantity}
          onChange={next => updateQuantity(product.id, next)}
          onDecrementAtMin={() => removeFromCart(product.id)}
          label={`${product.name} 수량`}
        />
      </div>

      <div className="text-right sm:w-28">
        <strong className="text-text block text-sm font-semibold sm:text-base">{won(customerUnitPrice * quantity)}원</strong>
        <span className="text-muted text-[11px]">
          {won(customerUnitPrice)}원 × {quantity} · {customerPriceNote(line.taxFree)}
        </span>
      </div>

      <button
        type="button"
        onClick={() => removeFromCart(product.id)}
        className="text-muted hover:text-text relative flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center justify-self-end rounded-full transition-colors before:absolute before:-inset-1.5 before:content-['']"
        aria-label={`${product.name} 삭제`}
      >
        <X size={16} strokeWidth={2} />
      </button>
    </article>
  );
}
