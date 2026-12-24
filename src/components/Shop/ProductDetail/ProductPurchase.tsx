"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, ExternalLink, Repeat, ShoppingCart } from "lucide-react";

import { TENANT } from "@/config/tenant";
import { addedMessage, quantitySetMessage } from "@/lib/cart-feedback";
import { directOffersOf, noDirectSupplier } from "@/lib/direct-offers";
import { showToast } from "@/lib/shop-toast";
import { useShop } from "@/app/providers/ShopProvider";
import GradeBadge from "@/components/Shop/GradeBadge";
import PriceBand from "@/components/Shop/PriceBand";
import {
  TRUST_SCORE_NOTE,
  acceptsQuantity,
  minimumReason,
  offerFacts,
  offerMinQuantity,
  orderMinimum,
  shippingNote,
  trustScoreText,
} from "@/lib/offer-facts";
import {
  bestOffer,
  customerMedianPrice,
  customerUnitPriceAt,
  extraOverLowest,
  findOffer,
  nextThresholdHint,
  priceGrade,
  productCustomerPrice,
  productPriceNote,
  supplierLabel,
  trendDirection,
} from "@/lib/offer-pricing";
import type { Product } from "../product.data";
import QuantityStepper from "../QuantityStepper";
import DetailStatusIcon from "./DetailStatusIcon";
import OfferTable from "./OfferTable";
import PriceWatchButton from "./PriceWatchButton";

interface ProductPurchaseProps {
  product: Product;
  /** 예시 카탈로그(세모 키 없음)로 그려진 화면인가 — 숫자 옆에 «예시» 를 붙인다. */
  isStub: boolean;
  /** 제한 고객(공급사) — 서버가 오퍼를 «몰 판매가» 하나로 접어 보냈다. 문구만 그에 맞춘다. */
  restricted: boolean;
  /**
   * 업체를 골라 담을 수 있는가 — 발주기관만(고객 유형, 보기 등급과 별개. 대표 2026-12-20 «업체 고르도록 둬»).
   * 공급기업(직원 포함)은 실명·표가 보여도 고르지 못한다: 세모가 최저가 공급사로 확정하므로, 고른 업체로 담기면
   * 장바구니가 거짓말을 한다.
   */
  canChooseSupplier: boolean;
}

const won = (n: number) => n.toLocaleString("ko-KR");
const SLIDER_MAX = 100;

/**
 * 상세의 구매 칸 — 가격 밴드 · 수량 · 대표 오퍼 · 공급사별 카드 · 담기.
 *
 * 축은 «수량» 하나다. 수량이 바뀌면 밴드의 점이 움직이고, 1위 업체가 바뀌고, 합계가
 * 바뀐다. 발주기관은 공급사 카드나 밴드의 점을 눌러 업체를 고를 수 있고, 그 선택은 장바구니 줄(`offerId`)에
 * 실려 결제까지 간다 — 장바구니의 «최저가 조합 / 업체 최소화» 도 고른 줄은 바꾸지 않는다. 고르지 않으면 수량 기준
 * 최저가다. 공급기업은 고르지 않는다(늘 최저가).
 * 공급사가 최소 주문 수량을 정했으면 수량은 그 아래로 내려가지 않고, 이유를 수량 칸에 적는다.
 * 대표 오퍼 칸에는 배송비·무료배송 기준·납품까지 N영업일을 값이 있는 것만 나란히 둔다(`offer-facts.ts`).
 *
 * 오퍼가 하나뿐이거나(한 곳) 아직 안 내려오면 밴드·카드 없이 예전처럼 단가 한 줄이다.
 */
export default function ProductPurchase({
  product,
  isStub,
  restricted,
  canChooseSupplier,
}: ProductPurchaseProps) {
  // 발주기관은 직접 계약을 받는 업체에만 담긴다(대표 2026-12-21) — 받지 않는 업체는 아래 공급사 카드에만 «직접 계약을 받지 않는
  // 업체» 로 보이고 고를 수 없다. 최저가·최소 주문 수량·가격 밴드도 받는 업체끼리 본다. 파는 곳이 모두 그렇다면 담을 수 없다.
  const offers = canChooseSupplier ? directOffersOf(product) : (product.offers ?? []);
  const blockedForInstitution = canChooseSupplier && noDirectSupplier(product);
  // 공급사가 정한 최소 주문 수량(없으면 1). 수량 칸·슬라이더의 하한이고, 처음 수량이다.
  const minimum = orderMinimum(offers);
  const [quantity, setQuantity] = useState(minimum);
  const { cartItems, addToCart, updateQuantity, chooseOffer } = useShop();
  // 발주기관이 고른 업체. 이미 담긴 줄에 고른 업체가 있으면 그것에서 시작한다(null = 최저가 자동).
  const [selectedOfferId, setSelectedOfferId] = useState<string | null>(() =>
    canChooseSupplier ? (cartItems.find(item => item.product.id === product.id)?.offerId ?? null) : null,
  );

  const benchmark = product.benchmark ?? null;
  const auto = bestOffer(offers, quantity);
  // 고른 업체 — 그 상품에 아직 있고 지금 수량을 받을 때만 쓴다(최소 주문 수량). 아니면 최저가로 담긴다.
  const pickedOffer = canChooseSupplier ? findOffer(offers, selectedOfferId) : null;
  const picked = pickedOffer && acceptsQuantity(pickedOffer, quantity) ? pickedOffer : null;
  // 담기는 업체 — 고른 곳, 없으면 수량 기준 최저가.
  const chosen = picked ?? auto;
  // 고객에게 보이는 단가는 부가세 포함가다(`customerUnitPriceAt`). 낙찰가 중앙값(공급가액)도 같은 축으로 올려 견준다.
  const priceOf = (offer: (typeof offers)[number]) => customerUnitPriceAt(offer, quantity, product);
  const unitPrice = chosen ? priceOf(chosen) : productCustomerPrice(product);
  const autoPrice = auto ? priceOf(auto) : productCustomerPrice(product);
  const totalPrice = unitPrice * quantity;
  const median = benchmark ? customerMedianPrice(benchmark, product) : null;
  const grade = priceGrade(autoPrice, median !== null && benchmark ? { ...benchmark, medianPrice: median } : null);
  const priceNote = productPriceNote(product);
  const hint = nextThresholdHint(offers, quantity);

  const isInCart = cartItems.some(item => item.product.id === product.id);
  const inCartLine = cartItems.find(item => item.product.id === product.id) ?? null;
  const brandLabel = [...new Set([product.brand, product.manufacturer].filter(Boolean))].join(" · ");
  const showBand = !restricted && (offers.length >= 2 || Boolean(benchmark));

  const facts = chosen && !restricted ? offerFacts(chosen, product) : [];
  const shipping = chosen && !restricted ? shippingNote(chosen, product) : null;
  const showTrustNote = !restricted && offers.some(offer => trustScoreText(offer) !== null);
  const chosenTrust = chosen ? trustScoreText(chosen) : null;
  const minimumText = minimumReason(minimum);

  /*
   * 이미 담긴 상품이면 «더 담기» 와 «수량 바꾸기» 를 나눠 묻는다(문제 25). 예전에는 단추 하나가
   * «담김 · 수량 N개로 변경» 이라, 더 담으려던 손님의 수량이 말없이 N개로 덮였다.
   * 어느 쪽이든 아래 알림으로 결과를 말한다.
   */
  const toCart = { label: "장바구니 보기", href: "/shop/cart" };

  // 장바구니 줄에 실을 업체 — 발주기관이 고른 것(null = 최저가 자동). 공급기업은 늘 null.
  // 직접 계약을 받는 업체 안에서 고른 것만 싣는다 — 예전 줄에 남은 받지 않는 업체는 싣지 않는다(대표 2026-12-21)
  const pickedOfferId = canChooseSupplier && pickedOffer ? selectedOfferId : null;

  const handleAddToCart = () => {
    // 이미 담긴 줄이면 수량이 더해진다(`cart.ts` addLine). 발주기관은 고른 업체(또는 자동)로 줄의 업체를 맞춘다.
    const total = (inCartLine?.quantity ?? 0) + quantity;
    addToCart(product, quantity, pickedOfferId);
    if (canChooseSupplier && inCartLine) chooseOffer(product.id, pickedOfferId);
    showToast(addedMessage(product.name, quantity, total), toCart);
  };

  const handleSetQuantity = () => {
    updateQuantity(product.id, quantity);
    if (canChooseSupplier) chooseOffer(product.id, pickedOfferId);
    showToast(quantitySetMessage(product.name, quantity), toCart);
  };

  // 담긴 수량·업체 그대로면 «바꾸기» 할 것이 없다.
  const sameQuantity = inCartLine !== null && inCartLine.quantity === quantity;
  const sameOffer = !canChooseSupplier || (inCartLine?.offerId ?? null) === pickedOfferId;
  const sameAsCart = sameQuantity && sameOffer;
  const setLabel = sameAsCart
    ? "담긴 수량과 같습니다"
    : sameOffer
      ? `수량을 ${quantity}개로 바꾸기`
      : pickedOfferId
        ? `${quantity}개 · 고른 업체로 바꾸기`
        : `${quantity}개 · 최저가 업체로 바꾸기`;

  return (
    <div className="mt-6">
      {brandLabel && (
        <div className="flex items-center gap-3 text-sm">
          <span className="text-muted">브랜드</span>
          <strong className="font-semibold text-text">{brandLabel}</strong>
        </div>
      )}

      {/* ── 가격 밴드 ── */}
      {showBand && (
        <section className={`${brandLabel ? "mt-5" : ""} rounded-xl border border-border p-5`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-text">이 제품 가격은 시장 어디쯤인가</h2>
            <GradeBadge grade={grade} />
          </div>

          <div className="mt-6">
            <PriceBand
              offers={offers}
              quantity={quantity}
              benchmark={benchmark}
              bestOfferId={auto?.offerId ?? null}
              selectedOfferId={picked?.offerId ?? null}
              onSelect={canChooseSupplier ? offerId => setSelectedOfferId(offerId) : undefined}
              product={product}
            />
          </div>

          <div className="text-muted mt-7 flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="bg-primary inline-block h-2.5 w-2.5 rounded-full" />
              공급사 등록 단가 {offers.length}곳
              {offers.length >= 2 && (
                <> · 최저 {won(Math.min(...offers.map(priceOf)))}원 ~ 최고{" "}
                {won(Math.max(...offers.map(priceOf)))}원 · {priceNote}</>
              )}
            </span>
            {benchmark && (
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="bg-text inline-block h-3 w-0.5" />
                최근 {benchmark.windowDays}일 낙찰 {benchmark.sampleCount}건 중앙값 · 씨마켓 공고 실거래
                {benchmark.asOf && ` · ${benchmark.asOf.replace(/-/g, ".")} 기준`}
              </span>
            )}
            {isStub && <span className="text-highlight-strong font-semibold">예시 데이터</span>}
          </div>
        </section>
      )}

      {/* ── 수량 ── */}
      <div className="mt-4 rounded-xl bg-light-soft px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-sm font-semibold text-text">주문 수량</span>
            {minimumText ? (
              <>
                <p className="mt-0.5 text-xs leading-5 break-keep text-muted-strong">{minimumText}</p>
                {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
              </>
            ) : (
              <p className="mt-0.5 text-xs text-muted">{hint ?? "최소 주문 수량 1개"}</p>
            )}
          </div>
          <QuantityStepper
            value={quantity}
            onChange={setQuantity}
            min={minimum}
            label={`${product.name} 주문 수량`}
          />
        </div>
        {offers.some(offer => offer.tiers.length > 0) && (
          <input
            type="range"
            min={minimum}
            max={Math.max(SLIDER_MAX, minimum)}
            value={Math.min(quantity, Math.max(SLIDER_MAX, minimum))}
            onChange={event => setQuantity(Number(event.target.value))}
            aria-label="주문 수량 슬라이더"
            className="accent-primary mt-3 w-full"
          />
        )}
      </div>

      {/* ── 대표 오퍼 ── */}
      <div className="mt-4 rounded-xl bg-blue-tint-2 px-5 py-5">
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
          <div className="min-w-0 flex-1 basis-60">
            <p className="text-primary text-xs font-semibold">
              {restricted || !chosen
                ? TENANT.priceLabel
                : picked
                  ? "직접 고른 공급사"
                  : canChooseSupplier
                    ? "최저가 공급사"
                    : "최저가 공급사 · 씨마켓 구매대행"}
            </p>
            {restricted && (
              <p className="text-muted mt-1 text-xs leading-5">
                세모네모가 확정한 판매가입니다. 주문은 씨마켓 안전결제로 진행되고 계약·계산서 상대는 씨마켓입니다.
              </p>
            )}
            {chosen && !restricted && (
              <>
                <p className="text-text mt-1 flex flex-wrap items-center gap-2 text-lg leading-snug font-semibold break-keep wrap-anywhere">
                  {supplierLabel(chosen)}
                  {chosenTrust && (
                    <span className="bg-highlight-soft text-highlight-strong rounded-full px-2 py-0.5 text-[11px] font-semibold">
                      {chosenTrust}
                    </span>
                  )}
                </p>
                <ul className="text-muted mt-2 space-y-0.5 text-xs leading-5">
                  {auto && (
                    <li>
                      {quantity}개 기준{" "}
                      {extraOverLowest(unitPrice, autoPrice) === null
                        ? "최저 단가"
                        : `최저 대비 +${won(extraOverLowest(unitPrice, autoPrice) ?? 0)}원`}
                      {median !== null && unitPrice < median && (
                        <> · 낙찰가 중앙값보다 {won(median - unitPrice)}원 저렴</>
                      )}
                    </li>
                  )}
                  {chosen.recentAwards !== null && <li>최근 6개월 공고 낙찰 {chosen.recentAwards}건</li>}
                  {trendDirection(chosen.trend) && (
                    <li>
                      6개월간 단가{" "}
                      {trendDirection(chosen.trend) === "down"
                        ? "인하 추세"
                        : trendDirection(chosen.trend) === "up"
                          ? "인상 추세"
                          : "유지"}
                      {chosen.tiers.length > 0 && ` · 구간 단가 ${chosen.tiers.length}단계`}
                    </li>
                  )}
                </ul>
                {/* 이 업체가 이 물품에 적은 유의사항(세모 #2265) — 업체를 바꿔 고르면 따라 바뀐다. 실명을 가리는 손님에게는 오지 않는다 */}
                {chosen.supplierNotice && (
                  <p className="text-muted-strong mt-2 text-xs leading-5 whitespace-pre-line wrap-anywhere">
                    <span className="text-text font-semibold">업체 유의사항</span> {chosen.supplierNotice}
                  </p>
                )}
              </>
            )}
          </div>
          {/* 발주기관이 살 수 없는 상품이면 값 대신 그 말 — 살 수 없는 값은 보이지 않는다(대표 2026-12-22) */}
          {blockedForInstitution ? (
            <p className="ml-auto shrink-0 text-right text-lg font-semibold text-muted-strong">직접 계약 업체 없음</p>
          ) : (
            <div className="ml-auto shrink-0 text-right">
              <div className="flex items-end justify-end">
                <strong className="text-3xl font-semibold leading-none text-text sm:text-[38px]">
                  {won(totalPrice)}
                </strong>
                <span className="ml-1.5 text-lg font-semibold leading-none text-text">원</span>
              </div>
              <p className="mt-2 text-xs text-muted">
                단가 {won(unitPrice)}원 × {quantity}개 · {priceNote}
              </p>
            </div>
          )}
        </div>

        {/* 배송·납품 — 이 업체가 정한 값만 나란히(없는 값은 칸째 뺀다). 장바구니 배송비 계산과 같은 값이다 */}
        {facts.length > 0 && (
          <dl className="mt-4 flex flex-wrap gap-2">
            {facts.map(fact => (
              <div key={fact.key} className="min-w-[7.5rem] flex-1 rounded-lg bg-white px-3 py-2.5">
                <dt className="text-xs text-muted">{fact.label}</dt>
                <dd className="mt-0.5 text-sm font-semibold text-text tabular-nums">{fact.value}</dd>
              </div>
            ))}
          </dl>
        )}
        {(shipping || showTrustNote) && (
          <div className="mt-3 space-y-1 text-xs leading-5 break-keep text-muted-strong">
            {shipping && <p>{shipping}</p>}
            {showTrustNote && <p>{TRUST_SCORE_NOTE}</p>}
          </div>
        )}
      </div>

      {/* ── 공급사별 카드 ── */}
      {!restricted && (product.offers ?? []).length >= 2 && (
        <div className="mt-6">
          <OfferTable
            offers={product.offers ?? []}
            quantity={quantity}
            bestOfferId={auto?.offerId ?? null}
            selectedOfferId={picked?.offerId ?? null}
            onSelect={canChooseSupplier ? setSelectedOfferId : undefined}
            institution={canChooseSupplier}
            product={product}
          />
          {/* 고른 업체가 지금 수량을 받지 않으면(최소 주문 수량) 말한다 — 말없이 최저가로 담기지 않게 */}
          {pickedOffer && !picked && (
            <p className="mt-2 rounded-lg bg-[#FDECEC] px-3 py-2 text-xs leading-5 text-[#B3261E]">
              고른 업체({supplierLabel(pickedOffer)})는 {won(offerMinQuantity(pickedOffer))}개부터 받습니다. 지금 수량으로
              담으면 최저가 업체로 담깁니다.
            </p>
          )}
          <p className="text-muted mt-2 text-[11px] leading-relaxed">
            {offers.some(offer => offer.trend.length >= 2) && "추이는 공급사가 몰에 등록한 단가의 월별 변동입니다. "}
            {canChooseSupplier
              ? "업체를 고르지 않으면 수량 기준 최저가로 담기고, 세모 자동매칭과 같은 업체가 잡힙니다. 고른 업체는 장바구니에서 «최저가 조합»·«업체 최소화» 를 골라도 바뀌지 않습니다."
              : "이 계정의 주문은 업체를 고르지 않습니다 — 수량 기준 최저가 공급사로 씨마켓이 대신 구매합니다."}
          </p>
        </div>
      )}

      {/* ── 실행 ── 발주기관이 살 수 없는 상품이면 담기 대신 이유를 말한다 */}
      {blockedForInstitution ? (
        <p role="alert" className="mt-5 rounded-xl bg-[#FDECEC] px-4 py-3 text-sm leading-5 break-keep text-[#B3261E]">
          <strong className="font-semibold">발주기관은 이 상품을 주문할 수 없습니다</strong> — 파는 업체가 모두 직접 계약을
          받지 않는 업체입니다. 아래 «씨마켓 홈페이지에서 공고 올리기» 로 같은 품목을 공고해 업체를 찾을 수 있습니다.
        </p>
      ) : isInCart && inCartLine ? (
        <div className="mt-5">
          <p className="text-muted-strong flex items-center gap-1.5 text-sm">
            <Check size={16} strokeWidth={2} className="text-highlight-strong shrink-0" aria-hidden="true" />
            장바구니에 이미 {inCartLine.quantity}개 담겨 있습니다.
          </p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleAddToCart}
              className="bg-primary hover:bg-primary-dark flex h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-full px-3 text-sm font-semibold text-white transition-colors"
            >
              <ShoppingCart size={18} strokeWidth={1.2} fill="currentColor" aria-hidden="true" />
              {quantity}개 더 담기
            </button>
            <button
              type="button"
              onClick={handleSetQuantity}
              disabled={sameAsCart}
              className="text-text hover:bg-bg flex h-14 w-full cursor-pointer items-center justify-center rounded-xl border border-border bg-white px-3 text-sm font-semibold transition-colors disabled:cursor-default disabled:text-muted disabled:hover:bg-white"
            >
              {setLabel}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={handleAddToCart}
          className="bg-primary hover:bg-primary-dark mt-5 flex h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-full text-sm font-semibold text-white transition-colors"
        >
          <ShoppingCart size={18} strokeWidth={1.2} fill="currentColor" aria-hidden="true" />
          {picked ? "고른 업체로 장바구니 담기" : "장바구니 담기"}
        </button>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <PriceWatchButton productId={product.id} currentPrice={autoPrice} />
        <Link
          href="/shop#subscribe"
          className="text-text hover:bg-bg flex h-12 items-center gap-2 rounded-control border border-border bg-white px-4 text-sm font-semibold transition-colors"
        >
          <Repeat size={16} strokeWidth={1.8} />
          {/* 정기구독은 이 상품 하나가 아니라 몰 홈의 정기구독 칸에서 신청한다 — 가는 곳을 함께 적는다 */}
          정기구독 보기
          <span className="text-muted text-xs font-normal">몰 홈으로</span>
        </Link>
      </div>

      {/* ── 신뢰 3줄 ── */}
      <div className="mt-5 grid gap-2 sm:grid-cols-3">
        <div className="flex items-center gap-3 rounded-xl bg-accent/30 px-4 py-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
            <DetailStatusIcon variant="supplier" className="h-5 w-5" />
          </span>
          <span className="text-sm font-semibold text-text">세모네모 승인 공급사</span>
        </div>
        <div className="flex items-center gap-3 rounded-xl bg-[#F0F9F6] px-4 py-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#D7F2E9] text-[#12AD80]">
            <DetailStatusIcon variant="delivery" className="h-5 w-5" />
          </span>
          <span className="text-sm font-semibold text-text">
            {canChooseSupplier ? "교환·반품은 계약한 공급사와 직접 처리" : "안전결제 시 씨마켓이 교환·반품 책임"}
          </span>
        </div>
        <div className="flex items-center gap-3 rounded-xl bg-[#F7F3FD] px-4 py-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EADFFD] text-[#8E62E8]">
            <DetailStatusIcon variant="standard" className="h-5 w-5" />
          </span>
          <span className="text-sm font-semibold text-text">세모 물품관리시스템 표준 품목</span>
        </div>
      </div>

      {/* ── 입찰로 탈출하는 문 ── */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-border px-4 py-3">
        <p className="text-muted text-sm leading-5">
          더 낮은 가격을 받고 싶다면 같은 품목을 씨마켓 공고로 올릴 수 있습니다.
        </p>
        {/* 공고 등록 화면으로 바로 가는 주소가 아직 없어 씨마켓 홈페이지로 연다 — 글도 그렇게 적는다(tenant.ts) */}
        <a
          href={TENANT.bidRegisterUrl}
          target="_blank"
          rel="noreferrer"
          className="text-primary inline-flex min-h-11 items-center gap-1 text-sm font-semibold hover:underline"
        >
          씨마켓 홈페이지에서 공고 올리기 <ExternalLink aria-hidden="true" size={14} />
          <span className="sr-only">(새 창)</span>
        </a>
      </div>
    </div>
  );
}
