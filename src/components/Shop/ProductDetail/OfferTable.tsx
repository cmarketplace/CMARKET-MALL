'use client'

import { useState } from 'react'
import { Check } from 'lucide-react'

import Sparkline from '@/components/Shop/Sparkline'
import type { CatalogOffer, Product } from '@/components/Shop/product.data'
import { offerBadges } from '@/lib/mandatory'
import { customerTierPrice, customerUnitPriceAt, productPriceNote, rankOffers, supplierLabel } from '@/lib/offer-pricing'

interface OfferTableProps {
  offers: readonly CatalogOffer[]
  quantity: number
  bestOfferId: string | null
  selectedOfferId: string | null
  /**
   * 카드를 누르면 그 업체로 담는다(null = 자동 선정으로 되돌리기). 없으면 **읽기 전용** — 공급기업(공급사·직원)
   * 손님은 업체도 경로도 고르지 않으므로(세모가 최저가·안전결제로 확정) 선택 표시와 «주문 방식» 을 뺀다.
   * 실명·단가는 보기 등급대로 보인다.
   */
  onSelect?: (offerId: string | null) => void
  /** 면세 여부(`taxCategory`) — 단가를 고객 단가(부가세 포함·면세 그대로)로 보이는 데 쓴다 */
  product?: Pick<Product, 'taxCategory'>
}

const won = (n: number) => n.toLocaleString('ko-KR')

/** 처음에 펼쳐 두는 공급사 수. 나머지는 «모두 보기» 로 연다. */
const COLLAPSED_COUNT = 5

/**
 * 공급사별 값 — 싼 순서의 카드 목록. 이름 · 단가 · N개 합계 · 최저 대비 차이 · 수량 구간 · 추이 · 납기 · 신뢰.
 *
 * 여덟 칸짜리 표였을 때는 구매 칸(약 580px)보다 넓어 마지막 칸이 잘렸고, 휴대폰에서는 표가 화면 전체를
 * 밀어냈다. 카드는 **공급사 이름을 자르지 않고** 줄을 바꾼다 — 누구에게 사는지가 이 목록의 첫 번째 정보다.
 *
 * 카드를 누르면 그 업체로 담긴다(«직접 고르기», 발주기관만). 값이 없는 항목은 «—» 가 아니라 비워 둔다 —
 * 세모가 아직 안 주는 값을 화면이 «없음» 으로 단정하지 않는다.
 */
export default function OfferTable({
  offers,
  quantity,
  bestOfferId,
  selectedOfferId,
  onSelect,
  product,
}: OfferTableProps) {
  const [expanded, setExpanded] = useState(false)

  const ranked = rankOffers(offers, quantity)
  // 보이는 단가는 고객 단가(부가세 포함)다. 순위는 세모 자동매칭과 같게 공급가액으로 매긴다(`rankOffers`).
  const priceOf = (offer: CatalogOffer) => customerUnitPriceAt(offer, quantity, product)
  const lowest = ranked.length > 0 ? Math.min(...ranked.map(priceOf)) : 0
  // 고른 업체가 접힌 자리에 있으면(수량이 바뀌어 순위가 밀린 경우) 펼친다 — 고른 것이 안 보이면 안 된다.
  const selectedHidden = ranked.findIndex(offer => offer.offerId === selectedOfferId) >= COLLAPSED_COUNT
  const showAll = expanded || selectedHidden
  const visible = showAll ? ranked : ranked.slice(0, COLLAPSED_COUNT)

  return (
    <section aria-labelledby="offer-list-heading">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 id="offer-list-heading" className="text-text text-sm font-semibold">
          공급사 {ranked.length}곳 가격 비교
        </h2>
        {onSelect && selectedOfferId ? (
          <button
            type="button"
            onClick={() => onSelect(null)}
            className="text-primary cursor-pointer py-1 text-xs font-semibold hover:underline"
          >
            자동 선정으로 되돌리기
          </button>
        ) : (
          <span className="text-muted py-1 text-xs">
            {won(quantity)}개 기준 낮은 가격순 · {productPriceNote(product ?? {})}
          </span>
        )}
      </div>

      <ul className="mt-2 space-y-2">
        {visible.map(offer => {
          const unit = priceOf(offer)
          const isBest = offer.offerId === bestOfferId
          const isSelected = offer.offerId === selectedOfferId
          // 지금 담기는 업체 — 직접 고른 곳, 없으면 자동 선정.
          const isActive = selectedOfferId ? isSelected : isBest
          // 값이 같은 업체가 여럿이면 모두 최저가다 — 자동 선정은 그중 세모 순위가 앞선 한 곳뿐이다.
          const isLowest = unit === lowest
          const name = supplierLabel(offer)
          const badges = offerBadges(offer.programs)
          const facts = [
            offer.leadDays !== null ? `납기 ${offer.leadDays}일` : null,
            offer.trustScore !== null ? `신뢰 ${offer.trustScore}` : null,
            onSelect ? (offer.directPurchase ? '안전결제 · 직접 구매' : '안전결제만') : null,
          ].filter((fact): fact is string => fact !== null)

          const body = (
            <>
              {onSelect && (
                <span
                  aria-hidden="true"
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                    isActive ? 'border-primary bg-primary text-white' : 'border-border bg-white text-transparent'
                  }`}
                >
                  <Check size={13} strokeWidth={3} />
                </span>
              )}

              <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-x-5 gap-y-2">
                <div className="min-w-0 flex-1 basis-44">
                  {/* 공급사 이름은 자르지 않는다 — 길면 줄을 바꾼다. */}
                  <p className="text-text text-[15px] leading-snug font-semibold break-keep wrap-anywhere">{name}</p>

                  {(isLowest || (onSelect && isActive) || badges.length > 0) && (
                    <p className="mt-1.5 flex flex-wrap gap-1">
                      {isLowest && (
                        <span className="bg-highlight-soft text-highlight-strong rounded-full px-2 py-0.5 text-[11px] font-semibold">
                          최저가
                        </span>
                      )}
                      {onSelect && isActive && (
                        <span className="bg-blue-tint-2 text-primary rounded-full px-2 py-0.5 text-[11px] font-semibold">
                          {isSelected ? '직접 고름' : '자동 선정'}
                        </span>
                      )}
                      {/* 업체 단위 의무구매 제도 — 이 판매처에서 사야 실적으로 인정된다 */}
                      {badges.map(label => (
                        <span
                          key={label}
                          className="bg-bg text-muted-strong rounded-full px-2 py-0.5 text-[11px] font-semibold"
                        >
                          {label}
                        </span>
                      ))}
                    </p>
                  )}

                  {facts.length > 0 && <p className="text-muted mt-1.5 text-xs leading-5">{facts.join(' · ')}</p>}
                  {offer.tiers.length > 0 && (
                    <p className="text-muted text-xs leading-5">
                      {offer.tiers
                        .map(tier => `${won(tier.minQuantity)}개부터 ${won(customerTierPrice(offer, tier, product))}원`)
                        .join(' · ')}
                    </p>
                  )}
                </div>

                <div className="shrink-0 text-right tabular-nums">
                  <p className="text-text text-lg leading-snug font-semibold">
                    {won(unit)}
                    <span className="ml-0.5 text-sm">원</span>
                  </p>
                  {quantity > 1 && (
                    <p className="text-muted mt-0.5 text-xs">
                      {won(quantity)}개 {won(unit * quantity)}원
                    </p>
                  )}
                  {unit > lowest && <p className="text-muted mt-0.5 text-xs">최저보다 +{won(unit - lowest)}원</p>}
                  {offer.trend.length >= 2 && (
                    <span className="text-primary mt-1.5 flex justify-end">
                      <Sparkline values={offer.trend} label={`${name} 6개월 단가 추이`} />
                    </span>
                  )}
                </div>
              </div>
            </>
          )

          // 테두리 두께는 그대로 두고 색만 바꾼다 — 고를 때 카드가 움찔거리지 않는다.
          const frame = `flex items-start gap-3 rounded-xl border px-4 py-3.5 transition-colors ${
            isActive && onSelect ? 'border-primary bg-blue-tint' : 'border-border bg-white'
          }`

          return (
            <li key={offer.offerId}>
              {onSelect ? (
                <label
                  className={`${frame} has-focus-visible:outline-primary relative cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-offset-2 ${
                    isActive ? '' : 'hover:border-primary-light'
                  }`}
                >
                  <input
                    type="radio"
                    name="supplier-offer"
                    className="sr-only"
                    checked={isSelected}
                    onChange={() => onSelect(offer.offerId)}
                    aria-label={`${name} ${won(unit)}원${isLowest ? ' (최저가)' : ''}`}
                  />
                  {body}
                </label>
              ) : (
                <div className={frame}>{body}</div>
              )}
            </li>
          )
        })}
      </ul>

      {ranked.length > COLLAPSED_COUNT && !selectedHidden && (
        <button
          type="button"
          onClick={() => setExpanded(open => !open)}
          aria-expanded={showAll}
          className="text-text hover:bg-bg rounded-control border-border mt-2 h-11 w-full cursor-pointer border bg-white text-sm font-semibold transition-colors"
        >
          {showAll ? '접기' : `공급사 ${ranked.length - COLLAPSED_COUNT}곳 더 보기`}
        </button>
      )}
    </section>
  )
}
