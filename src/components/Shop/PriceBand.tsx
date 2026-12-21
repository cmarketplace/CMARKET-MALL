'use client'

import type { CatalogOffer, MarketBenchmark, Product } from '@/components/Shop/product.data'
import {
  bandPosition,
  bandRange,
  customerMedianPrice,
  customerUnitPriceAt,
  supplierLabel,
} from '@/lib/offer-pricing'

interface PriceBandProps {
  offers: readonly CatalogOffer[]
  quantity: number
  benchmark: MarketBenchmark | null | undefined
  /** 자동 선정(최저가) 오퍼 — 크게 그린다. */
  bestOfferId: string | null
  /** 손님이 직접 고른 오퍼 — 있으면 표시한다. */
  selectedOfferId: string | null
  onSelect?: (offerId: string) => void
  /** 면세 여부(`taxCategory`) — 점과 기준선을 같은 축(부가세 포함)으로 맞추는 데 쓴다 */
  product?: Pick<Product, 'taxCategory'>
}

const won = (n: number) => n.toLocaleString('ko-KR')

/**
 * 가격 밴드 — 공급사 단가는 점, 최근 낙찰가 중앙값은 선. 둘 다 **고객 단가 축(부가세 포함)** 이다 —
 * 세모 낙찰가 중앙값은 공급가액 단가라 `customerMedianPrice` 로 같은 축에 올린다.
 *
 * 목록으로 나열하면 최저가만 보고 끝난다. 밴드는 «이 몰 가격이 시장 어디쯤인지» 를
 * 한눈에 보여 준다. 기준선(낙찰가)은 씨마켓 공고 실거래에서만 오고, 없으면 그리지 않는다.
 *
 * 점 색은 브랜드 파랑 하나다(공급사별 색을 나눠 봐야 «어느 점이 누구» 는 라벨이 말한다).
 * 자동 선정 오퍼는 크게, 손으로 고른 오퍼는 진한 링으로 구분한다.
 *
 * 이름은 **지금 담기는 업체 하나만** 밴드 아래에 온전히 적는다. 점마다 이름을 달면 값이 비슷한 업체끼리
 * 글자가 겹쳐, 예전에는 앞 네 글자로 잘라 달았다(«한빛오피»). 나머지 이름은 아래 공급사 카드가 말한다.
 */
export default function PriceBand({
  offers,
  quantity,
  benchmark,
  bestOfferId,
  selectedOfferId,
  onSelect,
  product,
}: PriceBandProps) {
  if (offers.length === 0) return null

  const range = bandRange(offers, quantity, benchmark, product)
  const priced = offers
    .map(offer => ({ offer, price: customerUnitPriceAt(offer, quantity, product) }))
    .sort((a, b) => a.price - b.price)
  // 기준선 라벨은 선 위에 놓이되, 밴드 끝에 가까우면 안쪽으로 눕혀 잘리지 않게 한다.
  const median = benchmark ? customerMedianPrice(benchmark, product) : null
  const medianPos = median !== null ? bandPosition(median, range) : 50
  const medianLabelShift =
    medianPos > 70 ? '-translate-x-full' : medianPos < 30 ? 'translate-x-0' : '-translate-x-1/2'

  const active =
    priced.find(({ offer }) => offer.offerId === selectedOfferId) ??
    priced.find(({ offer }) => offer.offerId === bestOfferId) ??
    priced[0]
  const activePos = bandPosition(active.price, range)
  // 이름표 폭은 밴드의 60% 까지라, 가운데(30~70%)에 놓아도 양 끝을 넘지 않는다.
  const activeLabelShift =
    activePos > 70
      ? '-translate-x-full text-right'
      : activePos < 30
        ? 'translate-x-0 text-left'
        : '-translate-x-1/2 text-center'

  return (
    // 기준선이 없으면 선 위 글자 자리(16px)만큼 위로 당긴다.
    <div className={`mx-2 ${benchmark ? '' : '-mt-4'}`}>
      <div className="relative h-[52px]">
        {/* 트랙 */}
        <div aria-hidden="true" className="bg-bg-secondary absolute inset-x-0 top-[34px] h-2 rounded-full" />

        {/* 낙찰가 기준선 */}
        {benchmark && (
          <div
            className="absolute top-[22px] h-8 w-0.5 -translate-x-1/2 bg-text"
            style={{ left: `${medianPos}%` }}
          >
            <span className={`text-text absolute -top-4 left-1/2 ${medianLabelShift} text-[11px] font-semibold whitespace-nowrap`}>
              낙찰가 중앙값 {won(median ?? 0)}원
            </span>
          </div>
        )}

        {/* 공급사 점 */}
        {priced.map(({ offer, price }) => {
          const isBest = offer.offerId === bestOfferId
          const isSelected = offer.offerId === selectedOfferId && !isBest
          // 고른 업체도 최저가 점처럼 크게 — 어느 점이 지금 담기는 곳인지 한눈에 보이게
          const size = isBest || isSelected ? 'h-[22px] w-[22px] top-[27px]' : 'h-[16px] w-[16px] top-[30px]'
          // 값이 같으면 점이 포개진다 — 지금 담기는 업체의 점을 위에 둔다.
          const layer = offer.offerId === active.offer.offerId ? 'z-10' : ''
          const ring = isBest
            ? 'ring-4 ring-blue-tint-2'
            : isSelected
              ? // 민트는 «좋은 상태» 표시에만 쓴다 — 고른 점은 남색 진한 링
                'ring-4 ring-primary/35'
              : ''
          return (
            <button
              key={offer.offerId}
              type="button"
              onClick={onSelect ? () => onSelect(offer.offerId) : undefined}
              title={`${supplierLabel(offer)} ${won(price)}원`}
              aria-label={`${supplierLabel(offer)} ${won(price)}원${isBest ? ' (최저가)' : ''}${isSelected ? ' (고른 업체)' : ''}`}
              className={`absolute -translate-x-1/2 rounded-full border-2 border-white bg-primary transition-[left] duration-300 ${size} ${layer} ${ring} ${onSelect ? 'cursor-pointer' : 'cursor-default'}`}
              style={{ left: `${bandPosition(price, range)}%` }}
            />
          )
        })}
      </div>

      {/* 지금 담기는 업체 — 길면 줄을 바꾸고 자르지 않는다 */}
      <p
        aria-hidden="true"
        className={`text-text relative w-max max-w-[60%] text-xs leading-[1.45] font-semibold break-keep transition-[left] duration-300 ${activeLabelShift}`}
        style={{ left: `${activePos}%` }}
      >
        {supplierLabel(active.offer)} <span className="whitespace-nowrap">{won(active.price)}원</span>
      </p>
    </div>
  )
}
