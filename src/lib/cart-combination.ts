import type { CatalogOffer, Product } from '@/components/Shop/product.data'
import { calculateCartAmounts, lineSupply, supplyFromGross, type CartAmounts, type ShippingParts } from '@/lib/cart-amounts'
import {
  bestOffer,
  customerUnitPriceAt,
  effectiveOffers,
  findOffer,
  grossUnitPriceAt,
  isTaxFree,
  supplierKey,
  supplierLabel,
  unitPriceAt,
} from '@/lib/offer-pricing'
import { acceptsQuantity } from '@/lib/offer-facts'
import { groupShipping, shippingPartsOf } from '@/lib/shipping-policy'

/**
 * 장바구니 단위 업체 조합 — 순수 함수.
 *
 * 제품 하나의 가격 비교는 누구나 한다. 이 몰의 차별점은 «12품목을 3곳으로 조합할지,
 * 1곳으로 몰지» 를 담당자가 토글 하나로 비교하는 데 있다. 절감액만이 아니라
 * **배송 건수·계산서 장수**를 같이 낸다 — 담당자는 몇천 원 절감보다 서류 세 장이 더 싫다.
 *
 *   best   최저가 조합 — 줄마다 가장 싼 오퍼(세모 자동매칭과 같은 결과)
 *   single 업체 최소화 — 모든 줄을 댈 수 있는 업체 중 합계가 가장 싼 한 곳
 *
 * **발주기관이 직접 고른 업체**(`CombinationInput.offerId`, 대표 2026-12-20 «업체 고르도록 둬»)는 어느 방식에서도
 * 그 줄을 그 업체로 고정한다 — 방식은 고르지 않은 줄에만 쓴다. «업체 최소화» 도 고른 줄을 덮지 않고, 고르지 않은
 * 줄을 모을 업체를 고를 때 고른 줄의 업체·배송비까지 함께 견준다. 공급기업은 고르지 않는다 — 부르는 쪽이 `offerId`
 * 를 비워 넘긴다(세모도 공급기업 주문의 오퍼 지정은 버리고 최저가로 확정한다).
 * (12-18 #49 에서 «직접 고르기» 를 모두 뺐다가, 발주기관에만 되살렸다 — 랜딩 «발주기관은 직접 골라요».)
 *
 * 줄의 수량이 그 업체의 최소 주문 수량보다 적으면 그 업체는 그 줄을 받지 못한다(`acceptsQuantity`) — 고른 업체도
 * 마찬가지라, 그때는 고른 것을 쓰지 않고 방식대로 정한다(장바구니 줄이 그 사실을 말한다 — `AssignedLine.pinMissed`).
 */

export type CombinationMode = 'best' | 'single'

export const COMBINATION_LABEL: Record<CombinationMode, string> = {
  best: '최저가 조합',
  single: '업체 최소화',
}

export interface CombinationInput {
  product: Product
  quantity: number
  /** 발주기관이 직접 고른 오퍼. 있으면 어느 방식이든 이 줄은 이 업체로 간다. 없거나 공급기업이면 null(방식대로). */
  offerId?: string | null
}

export interface AssignedLine {
  product: Product
  quantity: number
  offer: CatalogOffer
  /** 손님이 직접 고른 업체로 잡힌 줄(방식과 상관없이 고정) */
  pinned: boolean
  /** 고른 업체가 있었지만 쓰지 못한 줄 — 그 업체가 판매를 접었거나 지금 수량을 받지 않는다(최소 주문 수량) */
  pinMissed: boolean
  unitPrice: number
  /** 부가세 포함 단가(세모 `grossPrice`). 있으면 합계를 이 값으로 계산한다(`cart-amounts.ts`). */
  unitGrossPrice: number | null
  /** 면세·영세 줄 — 부가세 0 */
  taxFree: boolean
  /** 이 줄의 공급가액 금액(포함 줄은 포함가 × 수량에서 역산). 줄 금액 표시·업체별 배송비 면제 기준에 쓴다. */
  lineTotal: number
  /** 이 줄에서 가능한 최저 단가. «최저 대비 +N원» 의 기준. */
  cheapestUnitPrice: number
  /**
   * 고객에게 보이는 단가(부가세 포함, `customerUnitPriceAt`). 장바구니 줄은 «이 값 × 수량» 을 보인다.
   * 세모가 과세 줄에 포함가를 실어 보내면 이 값 × 수량의 합이 요약 합계(`calculateCartAmounts`)와 같다.
   * 몰이 ×1.1 한 값은 표시에만 쓰고 합계에 넣지 않는다 — 합계는 세모 주문서와 같은 `cart-amounts` 하나다.
   */
  customerUnitPrice: number
  /** 이 줄에서 가능한 최저 고객 단가(부가세 포함) */
  cheapestCustomerUnitPrice: number
}

/**
 * 배송 묶음 하나 — **업체 + 배송조건**이 같은 줄들(`shipping-policy.ts`). 배송조건이 없는 옛 피드에서는 업체 하나가
 * 한 묶음이다(예전 «업체별» 과 같다). 한 업체가 조건 둘을 쓰면 묶음도 둘이고 배송비도 두 번이다.
 */
export interface SupplierGroup {
  /** 묶음 열쇠(업체 + 배송조건) */
  key: string
  /** 업체 열쇠(`supplierKey`) — 업체 수·계산서 수는 이 값으로 센다 */
  supplierKey: string
  label: string
  supplierId: string | null
  /** 이 묶음 상품의 공급가액 합 — 요약과 같은 방식(축마다 합계에서 한 번, `calculateCartAmounts`) */
  supply: number
  /** 이 묶음 상품의 손님 금액(부가세 포함, 배송비 제외) — 장바구니 «묶음별 소계» 에 찍고, 무료배송 기준을 이 값으로 본다 */
  customerAmount: number
  /** 이 묶음에 붙는 배송비 — 조건의 축 그대로(`shippingIncludesVat` 면 부가세 포함가, 아니면 공급가액) */
  shippingFee: number
  shippingIncludesVat: boolean
  /** 그중 면세 몫 — 묶음에 면세 상품만 있으면 전부, 섞이면 비율로 나눈 나머지(`taxableShippingShare`) */
  shippingTaxFree: number
  /** 손님이 이 묶음에 내는 배송비(부가세 포함) — 장바구니 «업체별 소계» 에 찍는다 */
  shippingPayable: number
  /** 이 묶음의 배송조건(첫 줄 오퍼의 값 — 같은 묶음은 같은 조건이다) */
  offer: CatalogOffer
  quantity: number
  lineCount: number
}

export interface CombinationResult {
  mode: CombinationMode
  lines: AssignedLine[]
  groups: SupplierGroup[]
  /** 공급가액 합(배송비 제외) */
  supply: number
  /** 배송비 공급가액 합(포함가 축은 배송비끼리 한 번 역산한 값) */
  shipping: number
  /** 배송비의 면세 몫 합 */
  shippingTaxFree: number
  /** 배송비를 금액 산식에 넣는 세 몫(`calculateCartAmounts` 에 넘긴다) */
  shippingParts: ShippingParts
  /** 업체 수(계산서·계약 상대 수) */
  supplierCount: number
  /** 배송 건수 = 배송 묶음 수(업체 + 배송조건) */
  shipmentCount: number
}

/**
 * 이 줄에 고정할 오퍼 — 손님이 고른 오퍼가 그 상품에 아직 있고 지금 수량을 받을 때만. 아니면 null(방식대로 정한다).
 */
export function pinnedOffer(input: CombinationInput): CatalogOffer | null {
  if (!input.offerId) return null
  const offer = findOffer(effectiveOffers(input.product), input.offerId)
  return offer && acceptsQuantity(offer, input.quantity) ? offer : null
}

function assignLine(input: CombinationInput, offer: CatalogOffer, pinned = false): AssignedLine {
  const offers = effectiveOffers(input.product)
  const cheapest = bestOffer(offers, input.quantity) ?? offer
  const unitPrice = unitPriceAt(offer, input.quantity)
  const unitGrossPrice = grossUnitPriceAt(offer, input.quantity)
  const taxFree = isTaxFree(offer, input.product, input.quantity)
  return {
    product: input.product,
    quantity: input.quantity,
    offer,
    pinned,
    pinMissed: !pinned && Boolean(input.offerId),
    unitPrice,
    unitGrossPrice,
    taxFree,
    // 포함 줄은 포함가 × 수량에서 공급가액을 역산한다(`lineSupply`) — 요약의 공급가액과 같은 축
    lineTotal: lineSupply({ unitPrice, unitGrossPrice, taxFree, quantity: input.quantity }),
    cheapestUnitPrice: unitPriceAt(cheapest, input.quantity),
    customerUnitPrice: customerUnitPriceAt(offer, input.quantity, input.product),
    cheapestCustomerUnitPrice: customerUnitPriceAt(cheapest, input.quantity, input.product),
  }
}

/** 줄 → 금액 계산 줄(`cart-amounts.ts`) */
function amountLine(line: AssignedLine) {
  return { unitPrice: line.unitPrice, unitGrossPrice: line.unitGrossPrice, taxFree: line.taxFree, quantity: line.quantity }
}

/**
 * 배송 묶음(업체 + 배송조건)으로 나누고 묶음마다 배송비를 한 번 낸다(`shipping-policy.ts` `groupShipping`).
 * 묶음의 금액은 요약과 같은 방식(포함 줄은 포함가 합에서 한 번 역산)이다 — 무료 기준은 묶음 상품 결제 금액(부가세 포함)으로 본다.
 */
function groupLines(lines: AssignedLine[]): SupplierGroup[] {
  return groupShipping(
    lines.map(line => ({ supplier: supplierKey(line.offer), terms: line.offer, line: amountLine(line), item: line })),
  ).map(group => {
    const offer = group.items[0].offer
    return {
      key: group.key,
      supplierKey: group.supplier,
      label: supplierLabel(offer),
      supplierId: offer.supplierId,
      supply: group.goodsSupply,
      customerAmount: group.goodsGross,
      shippingFee: group.shippingFee,
      shippingIncludesVat: group.shippingIncludesVat,
      shippingTaxFree: group.shippingTaxFree,
      shippingPayable: group.shippingPayable,
      offer,
      quantity: group.quantity,
      lineCount: group.items.length,
    }
  })
}

function finish(mode: CombinationMode, lines: AssignedLine[]): CombinationResult {
  const groups = groupLines(lines)
  const parts = shippingPartsOf(groups)
  return {
    mode,
    lines,
    groups,
    supply: lines.reduce((sum, line) => sum + line.lineTotal, 0),
    shipping: parts.exclusiveTaxable + supplyFromGross(parts.inclusiveTaxable) + parts.taxFree,
    shippingTaxFree: parts.taxFree,
    shippingParts: parts,
    supplierCount: new Set(groups.map(group => group.supplierKey)).size,
    shipmentCount: groups.length,
  }
}

/**
 * 이 조합의 공급가액·부가세·청구 총액 — 장바구니 요약(`CartSummary`)과 같은 줄·같은 함수다.
 * 조합 카드의 금액과 «N원 더 쌉니다» 는 이 `total`(부가세 포함)로 말한다. 묶음을 고르는 순서는 공급가 그대로.
 */
export function combinationAmounts(
  result: Pick<CombinationResult, 'lines' | 'shipping'> & Partial<Pick<CombinationResult, 'shippingTaxFree' | 'shippingParts'>>,
): CartAmounts {
  return calculateCartAmounts(result.lines.map(amountLine), {
    shipping: result.shipping,
    shippingTaxFree: result.shippingTaxFree,
    shippingParts: result.shippingParts,
  })
}

/**
 * **고르지 않은 줄**을 모두 댈 수 있는 업체들(고른 줄은 이미 업체가 정해져 있다). 실명(supplierId)이 있는 오퍼만
 * 센다 — 익명 오퍼는 상품끼리 같은 업체인지 알 수 없어 «한 곳» 으로 묶을 근거가 없다.
 * 그 줄의 수량이 업체의 최소 주문 수량보다 적으면 그 업체는 그 줄을 댈 수 없다.
 * 모든 줄을 골랐으면 모을 줄이 없어 빈 목록이다(업체 최소화가 최저가 조합과 같다).
 */
export function singleSupplierCandidates(inputs: readonly CombinationInput[]): string[] {
  const open = inputs.filter(input => !pinnedOffer(input))
  if (open.length === 0) return []
  const perLine = open.map(
    input =>
      new Set(
        effectiveOffers(input.product)
          .filter(offer => offer.supplierId && acceptsQuantity(offer, input.quantity))
          .map(offer => offer.supplierId as string),
      ),
  )
  return [...perLine[0]].filter(id => perLine.every(set => set.has(id)))
}

export function combine(inputs: readonly CombinationInput[], mode: CombinationMode): CombinationResult {
  // 고른 줄은 먼저 고정한다 — 아래 두 방식은 고르지 않은 줄만 정한다.
  const pins = inputs.map(pinnedOffer)

  if (mode === 'single') {
    const candidates = singleSupplierCandidates(inputs)
    if (candidates.length > 0) {
      const scored = candidates.map(supplierId => {
        const lines = inputs.map((input, index) => {
          const pinned = pins[index]
          if (pinned) return assignLine(input, pinned, true)
          const offer = effectiveOffers(input.product).find(
            item => item.supplierId === supplierId && acceptsQuantity(item, input.quantity),
          )!
          return assignLine(input, offer)
        })
        return finish('single', lines)
      })
      scored.sort((a, b) => a.supply + a.shipping - (b.supply + b.shipping))
      return scored[0]
    }
    // 한 곳으로 못 모으면 최저가 조합으로 떨어진다 — 호출 쪽은 `singleSupplierCandidates` 로
    // 그 모드를 아예 감추므로 여기 오는 일은 드물다.
  }

  const lines = inputs.map((input, index) => {
    const pinned = pins[index]
    if (pinned) return assignLine(input, pinned, true)
    const offers = effectiveOffers(input.product)
    return assignLine(input, bestOffer(offers, input.quantity) ?? offers[0])
  })
  return finish('best', lines)
}
