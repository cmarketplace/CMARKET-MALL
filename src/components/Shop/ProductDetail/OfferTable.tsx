'use client'

import { useState } from 'react'
import { Check } from 'lucide-react'

import Sparkline from '@/components/Shop/Sparkline'
import type { CatalogOffer, Product } from '@/components/Shop/product.data'
import { acceptsDirectContract } from '@/lib/direct-offers'
import { offerBadges } from '@/lib/mandatory'
import { acceptsQuantity, offerFactTexts, offerMinQuantity, trustScoreText } from '@/lib/offer-facts'
import { customerTierPrice, customerUnitPriceAt, productPriceNote, rankOffers, supplierLabel } from '@/lib/offer-pricing'

interface OfferTableProps {
  offers: readonly CatalogOffer[]
  quantity: number
  /** 지금 수량에서 주문을 받는 최저가 업체(`bestOffer`). 고른 업체가 없으면 이 카드가 «담기는 업체» 다. */
  bestOfferId: string | null
  /** 발주기관이 직접 고른 업체(지금 수량을 받는 곳만 — 부르는 쪽이 거른다). 있으면 이 카드가 «담기는 업체» 다. */
  selectedOfferId?: string | null
  /**
   * 카드를 누르면 그 업체를 고른다(같은 카드를 다시 누르거나 null 이면 최저가 자동으로 되돌린다). **발주기관만** 넘긴다 —
   * 공급기업(공급사·직원) 주문은 세모가 최저가로 확정하므로 고르게 하면 화면이 거짓말을 한다.
   */
  onSelect?: (offerId: string | null) => void
  /**
   * 발주기관 화면인가 — 공급사마다 «주문 방식»(직접 구매를 받는지)을 적는다. 공급기업(공급사·직원) 손님은
   * 경로를 고르지 않으므로(세모가 최저가·안전결제로 확정) 그 줄을 뺀다. 실명·단가는 보기 등급대로 보인다.
   */
  institution?: boolean
  /** 면세 여부(`taxCategory`) — 단가를 고객 단가(부가세 포함·면세 그대로)로 보이는 데 쓴다 */
  product?: Pick<Product, 'taxCategory'>
}

const won = (n: number) => n.toLocaleString('ko-KR')

/** 처음에 펼쳐 두는 공급사 수. 나머지는 «모두 보기» 로 연다. */
const COLLAPSED_COUNT = 5

/**
 * 공급사별 값 — 싼 순서의 카드 목록. 이름 · 단가 · N개 합계 · 최저 대비 차이 · 수량 구간 · 추이 ·
 * 배송비 · 납품까지 N영업일 · 최소 주문 · 신뢰 상위 %.
 *
 * 여덟 칸짜리 표였을 때는 구매 칸(약 580px)보다 넓어 마지막 칸이 잘렸고, 휴대폰에서는 표가 화면 전체를
 * 밀어냈다. 카드는 **공급사 이름을 자르지 않고** 줄을 바꾼다 — 누구에게 사는지가 이 목록의 첫 번째 정보다.
 *
 * 발주기관은 카드를 눌러 업체를 고른다(대표 2026-12-20 «업체 고르도록 둬» — 랜딩 «발주기관은 직접 골라요 — 납기와
 * 인증 표시까지 보고 업체를 골라 주문해요»). 고르지 않으면 수량 기준 최저가다. 지금 수량을 받지 않는 업체(최소 주문
 * 수량)는 고를 수 없고 이유를 적는다. 공급기업 화면은 읽기 전용이다(`onSelect` 없음).
 * 값이 없는 항목은 «—» 가 아니라 비워 둔다 — 세모가 아직 안 주는 값을 화면이 «없음» 으로 단정하지 않는다.
 * 납품일도 값이 있을 때만 «납품까지 N영업일» 이다. 2026-12-20 운영 세모네모 승인 오퍼 50,086줄 중 납기가 든 줄이 0이라
 * 빈 값에 문구를 달면 모든 줄에 같은 글이 붙는다(납기를 받을 자리 — 배송조건 «기본 납기» — 는 대표 결정 대기).
 */
export default function OfferTable({
  offers,
  quantity,
  bestOfferId,
  selectedOfferId = null,
  onSelect,
  institution = false,
  product,
}: OfferTableProps) {
  const [expanded, setExpanded] = useState(false)

  const ranked = rankOffers(offers, quantity)
  // 보이는 단가는 고객 단가(부가세 포함)다. 순위는 세모 자동매칭과 같게 공급가액으로 매긴다(`rankOffers`).
  // 최저는 보이는 값 중 가장 작은 값 — 공급가가 같아도 포함가 업체가 1원 쌀 수 있다(6,000 vs 5,455 × 1.1).
  const priceOf = (offer: CatalogOffer) => customerUnitPriceAt(offer, quantity, product)
  // 발주기관 — 직접 계약을 받지 않는 업체는 고를 수 없어 «최저가»·«최저보다 +N원» 견줌에서 뺀다(대표 2026-12-21). 카드는 흐리게 남긴다.
  const directPrices = ranked.filter(acceptsDirectContract).map(priceOf)
  const lowestDirect = directPrices.length > 0 ? Math.min(...directPrices) : 0
  const lowest = ranked.length > 0 ? Math.min(...ranked.map(priceOf)) : 0
  // 담기는 업체 — 고른 곳, 없으면 최저가.
  const activeId = selectedOfferId ?? bestOfferId
  // 담기는 업체가 접힌 자리에 있으면(고른 곳이 비싸거나, 더 싼 곳들이 이 수량을 안 받는 경우) 펼친다.
  const activeHidden = ranked.findIndex(offer => offer.offerId === activeId) >= COLLAPSED_COUNT
  const showAll = expanded || activeHidden
  const visible = showAll ? ranked : ranked.slice(0, COLLAPSED_COUNT)

  return (
    <section aria-labelledby="offer-list-heading">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 id="offer-list-heading" className="text-text text-sm font-semibold">
          공급사 {ranked.length}곳 가격 비교
        </h2>
        <span className="text-muted py-1 text-xs">
          {won(quantity)}개 기준 낮은 가격순 · {productPriceNote(product ?? {})}
        </span>
      </div>
      {onSelect && (
        <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 text-xs leading-5">
          <p className="text-muted-strong">
            {selectedOfferId ? '고른 업체로 담깁니다.' : '카드를 눌러 업체를 고르세요. 고르지 않으면 최저가 업체로 담깁니다.'}
          </p>
          {selectedOfferId && (
            <button
              type="button"
              onClick={() => onSelect(null)}
              className="text-primary inline-flex min-h-11 cursor-pointer items-center font-semibold hover:underline"
            >
              최저가 자동으로 되돌리기
            </button>
          )}
        </div>
      )}

      <ul className="mt-2 space-y-2">
        {visible.map(offer => {
          const unit = priceOf(offer)
          // 지금 담기는 업체 — 고른 곳, 없으면 최소 주문 수량을 채우는 곳 중 가장 싼 곳(`bestOffer`).
          const isActive = offer.offerId === activeId
          const isSelected = offer.offerId === selectedOfferId
          // 발주기관에게 직접 계약을 받지 않는 업체는 고를 수 없고 값도 보이지 않는다(대표 2026-12-21·22) — 고르는 동그라미도 없다
          const blocked = institution && !acceptsDirectContract(offer)
          // 지금 수량을 받지 않는 업체(최소 주문 수량)·직접 계약을 받지 않는 업체는 고를 수 없다
          const selectable = Boolean(onSelect) && acceptsQuantity(offer, quantity) && !blocked
          // 값이 같은 업체가 여럿이면 모두 최저가다 — 담기는 곳은 그중 세모 순위가 앞선 한 곳뿐이다.
          const floor = institution ? lowestDirect : lowest
          const isLowest = !blocked && unit === floor
          const name = supplierLabel(offer)
          const badges = offerBadges(offer.programs)
          const facts = [
            ...offerFactTexts(offer, product),
            trustScoreText(offer),
          ].filter((fact): fact is string => fact !== null)

          const body = (
            <>
              {onSelect && !blocked && (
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
                  <p className={`${blocked ? 'text-muted' : 'text-text'} text-[15px] leading-snug font-semibold break-keep wrap-anywhere`}>
                    {name}
                  </p>
                  {blocked && (
                    <p className="mt-1.5 text-xs leading-5 font-semibold break-keep text-[#B3261E]">
                      직접 계약을 받지 않는 업체 · 발주기관은 고를 수 없습니다
                    </p>
                  )}

                  {(isLowest || isActive || badges.length > 0) && (
                    <p className="mt-1.5 flex flex-wrap gap-1">
                      {isLowest && (
                        <span className="bg-highlight-soft text-highlight-strong rounded-full px-2 py-0.5 text-[11px] font-semibold">
                          최저가
                        </span>
                      )}
                      {isActive && (
                        <span className="bg-blue-tint-2 text-primary rounded-full px-2 py-0.5 text-[11px] font-semibold">
                          {isSelected ? '고른 업체' : '담기는 업체'}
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

                  {/* 사실 하나(«납품까지 3영업일»)는 줄 가운데서 끊지 않는다 — 끊어도 « · » 자리에서만.
                    * 휴대폰에서는 고르는 동그라미가 자리를 먹어 긴 사실(«배송비 3,000원(50,000원 이상 무료)»)이 칸을 넘으므로
                    * 낱말 사이에서는 끊는다(몰 전체가 keep-all 이라 낱말 가운데서는 안 끊긴다). */}
                  {facts.length > 0 && (
                    <p className="text-muted mt-1.5 text-xs leading-5">
                      {facts.map((fact, index) => (
                        <span key={fact}>
                          {index > 0 && ' · '}
                          <span className="sm:whitespace-nowrap">{fact}</span>
                        </span>
                      ))}
                    </p>
                  )}
                  {onSelect && !selectable && !blocked && (
                    <p className="text-muted-strong text-xs leading-5">
                      {won(offerMinQuantity(offer))}개부터 받는 업체라 지금 수량으로는 고를 수 없습니다.
                    </p>
                  )}
                  {offer.tiers.length > 0 && !blocked && (
                    <p className="text-muted text-xs leading-5">
                      {offer.tiers
                        .map(tier => `${won(tier.minQuantity)}개부터 ${won(customerTierPrice(offer, tier, product))}원`)
                        .join(' · ')}
                    </p>
                  )}
                </div>

                {/* 살 수 없는 값은 보이지 않는다 — 직접 계약을 받지 않는 업체 카드에는 값 칸이 없다(대표 2026-12-22) */}
                {!blocked && (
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
                    {unit > floor && <p className="text-muted mt-0.5 text-xs">최저보다 +{won(unit - floor)}원</p>}
                    {offer.trend.length >= 2 && (
                      <span className="text-primary mt-1.5 flex justify-end">
                        <Sparkline values={offer.trend} label={`${name} 6개월 단가 추이`} />
                      </span>
                    )}
                  </div>
                )}
              </div>
            </>
          )

          // 테두리 두께는 그대로 두고 색만 바꾼다 — 수량이 바뀌어 담기는 곳이 옮겨 가도 카드가 움찔거리지 않는다.
          const frame = `flex items-start gap-3 rounded-xl border px-4 py-3.5 transition-colors ${
            isActive ? 'border-primary bg-blue-tint' : 'border-border bg-white'
          }`

          return (
            <li key={offer.offerId}>
              {selectable && onSelect ? (
                // 같은 카드를 다시 누르면 고른 것을 풀고 최저가 자동으로 돌아간다
                <button
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onSelect(isSelected ? null : offer.offerId)}
                  className={`${frame} w-full cursor-pointer text-left hover:border-primary/60`}
                >
                  {body}
                </button>
              ) : (
                <div className={frame}>{body}</div>
              )}
            </li>
          )
        })}
      </ul>

      {ranked.length > COLLAPSED_COUNT && !activeHidden && (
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
