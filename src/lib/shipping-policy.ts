import type { CatalogOffer, ShippingPolicyType } from '@/components/Shop/product.data'
import { calculateCartAmounts, type AmountLine } from '@/lib/cart-amounts'

/**
 * 업체별 배송조건 — 순수 함수만(대표 2026-12-19 «기업이 판매시 배송비 설정», 세모 피드 모양은 CTO 창과 맞춤).
 *
 * 업체는 배송조건을 여러 개 저장하고 제품마다 하나를 고른다. 장바구니에서는 **업체 + 배송조건이 같은 줄끼리
 * 한 묶음**이고, 묶음마다 배송비를 한 번 받는다(묶음배송). 세모 주문·견적 금액도 같은 규칙으로 배송비를 넣는다 —
 * 이 파일과 세모 계산이 1원까지 같아야 하므로 바꿀 때는 함께 바꾼다(시험 표 `shipping-policy.test.mjs`).
 *
 *   FREE          무료
 *   FIXED         고정 `shippingFee`
 *   FREE_OVER     묶음의 상품 결제 금액(부가세 포함) 합이 `freeShippingOver` 이상이면 무료, 아니면 `shippingFee`
 *   PER_QUANTITY  ⌈묶음 수량 합 ÷ every⌉ × fee
 *
 * 금액 축: `shippingFee`·`shippingPerQuantity.fee`·`returnFee` 는 공급가액(부가세 별도) — 화면은 부가세를 더해 보인다
 * (`offer-facts.ts` `customerShippingAmount`). `freeShippingOver` 만 **손님이 보는 포함가 기준**이다(업체도 판매자 센터에서
 * «손님 결제 금액 기준» 으로 적는다). 2026-12-19 전에는 이 값이 늘 비어 있었다(null).
 *
 * 배송비의 부가세는 **묶음마다** 정한다(대표 2026-12-19 «추천대로», `taxableShippingShare`): 묶음에 면세 상품만 있으면
 * 면세, 과세만 있으면 과세, 섞이면 상품 공급가액 비율로 나눠 과세 몫(내림)에만 부가세. 과세 몫 합은 별도 축에 더해
 * 부가세를 주문 전체에서 한 번 낸다(`calculateCartAmounts` `shippingTaxFree`). 세모 주문·견적 계산도 같은 식이다.
 */

export type { ShippingPolicyType }

export const SHIPPING_POLICY_TYPES: readonly ShippingPolicyType[] = ['FREE', 'FIXED', 'FREE_OVER', 'PER_QUANTITY']

/** 오퍼에 실리는 배송조건 칸 */
export type ShippingTerms = Pick<CatalogOffer, 'shippingFee' | 'freeShippingOver'> &
  Partial<
    Pick<
      CatalogOffer,
      'shippingPolicyId' | 'shippingPolicyType' | 'shippingPerQuantity' | 'returnFee' | 'returnFeeFreeShipping'
    >
  >

const amount = (value: number | null | undefined): number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value) : 0

/**
 * 이 오퍼의 배송조건 유형. 세모가 유형을 실으면 그 값, 없으면(옛 피드·예시 카탈로그) 값으로 정한다 —
 * 배송비가 없으면(null) 조건 없음(배송비 0, 화면 칸 없음), 0 이면 무료, 기준이 있으면 N원 이상 무료, 아니면 고정.
 */
export function shippingPolicyTypeOf(terms: ShippingTerms): ShippingPolicyType | null {
  if (terms.shippingPolicyType) return terms.shippingPolicyType
  if (terms.shippingPerQuantity) return 'PER_QUANTITY'
  if (terms.shippingFee === null || terms.shippingFee === undefined || !Number.isFinite(terms.shippingFee)) return null
  if (terms.shippingFee <= 0) return 'FREE'
  return terms.freeShippingOver !== null && terms.freeShippingOver !== undefined ? 'FREE_OVER' : 'FIXED'
}

/**
 * 묶음 하나의 배송비(공급가액).
 * `goodsGross` = 묶음 상품의 결제 금액 합(부가세 포함, 배송비 제외 — `calculateCartAmounts(묶음 줄).total`),
 * `quantity` = 묶음 수량 합.
 */
export function shippingFeeFor(terms: ShippingTerms, group: { goodsGross: number; quantity: number }): number {
  switch (shippingPolicyTypeOf(terms)) {
    case null:
    case 'FREE':
      return 0
    case 'FIXED':
      return amount(terms.shippingFee)
    case 'FREE_OVER': {
      const over = terms.freeShippingOver
      if (typeof over === 'number' && Number.isFinite(over) && group.goodsGross >= over) return 0
      return amount(terms.shippingFee)
    }
    case 'PER_QUANTITY': {
      const per = terms.shippingPerQuantity
      if (!per || !(per.every > 0)) return amount(terms.shippingFee)
      return Math.ceil(Math.max(0, group.quantity) / per.every) * amount(per.fee)
    }
  }
}

/** 묶음 열쇠 — 업체 + 배송조건. 조건 번호가 없으면(옛 피드) 업체 하나가 한 묶음이다(예전과 같다). */
export function shippingGroupKey(supplier: string, terms: Pick<ShippingTerms, 'shippingPolicyId'>): string {
  return `${supplier}|${terms.shippingPolicyId ?? ''}`
}

export interface ShippingGroupInput<T> {
  /** 업체 열쇠(`offer-pricing.ts` `supplierKey`) */
  supplier: string
  terms: ShippingTerms
  line: AmountLine & { quantity: number }
  item: T
}

export interface ShippingGroup<T> {
  key: string
  supplier: string
  terms: ShippingTerms
  items: T[]
  /** 묶음 상품의 공급가액 합(축마다 합계에서 한 번) */
  goodsSupply: number
  /** 묶음 상품의 결제 금액 합(부가세 포함, 배송비 제외) — 무료 기준을 이 값으로 본다 */
  goodsGross: number
  quantity: number
  /** 이 묶음의 배송비(공급가액) */
  shippingFee: number
  /** 그중 면세 몫(공급가액) — `taxableShippingShare` 의 나머지 */
  shippingTaxFree: number
}

/**
 * 묶음 배송비 F 의 과세 몫(공급가액) — 대표 2026-12-19:
 *
 *   면세 줄만 있는 묶음 → 0 · 과세 줄만 있는 묶음 → F
 *   섞인 묶음        → ⌊F × T ÷ (T + E)⌋ (T = 과세 상품 공급가액, E = 면세 상품 공급가액). 면세 몫 = F − 과세 몫.
 *
 * T 는 묶음의 과세 줄만으로 금액 산식(축마다 합계에서 한 번)을 돌린 공급가액, E 는 면세 줄 판매가 합이다.
 * 섞였는데 T + E 가 0 이면(0원 줄뿐) 나눌 근거가 없어 전부 과세로 본다. 곱이 커도 틀리지 않게 정수(BigInt)로 나눈다.
 */
export function taxableShippingShare(
  fee: number,
  group: { hasTaxable: boolean; hasTaxFree: boolean; taxableSupply: number; taxFreeSupply: number },
): number {
  if (fee <= 0 || !group.hasTaxable) return 0
  if (!group.hasTaxFree) return fee
  const t = Math.max(0, Math.round(group.taxableSupply))
  const e = Math.max(0, Math.round(group.taxFreeSupply))
  if (t + e === 0) return fee
  return Number((BigInt(Math.round(fee)) * BigInt(t)) / BigInt(t + e))
}

/** 줄들을 «업체 + 배송조건» 묶음으로 나누고 묶음마다 배송비를 한 번 낸다. 묶음 순서는 처음 나온 줄 순서다. */
export function groupShipping<T>(inputs: readonly ShippingGroupInput<T>[]): ShippingGroup<T>[] {
  const map = new Map<string, { supplier: string; terms: ShippingTerms; lines: AmountLine[]; items: T[]; quantity: number }>()
  for (const input of inputs) {
    const key = shippingGroupKey(input.supplier, input.terms)
    const entry = map.get(key)
    if (entry) {
      entry.lines.push(input.line)
      entry.items.push(input.item)
      entry.quantity += input.line.quantity
    } else {
      map.set(key, { supplier: input.supplier, terms: input.terms, lines: [input.line], items: [input.item], quantity: input.line.quantity })
    }
  }
  return [...map.entries()].map(([key, entry]) => {
    const goods = calculateCartAmounts(entry.lines)
    const taxable = entry.lines.filter(line => !line.taxFree)
    const taxFree = entry.lines.filter(line => line.taxFree)
    const shippingFee = shippingFeeFor(entry.terms, { goodsGross: goods.total, quantity: entry.quantity })
    const taxableShare = taxableShippingShare(shippingFee, {
      hasTaxable: taxable.length > 0,
      hasTaxFree: taxFree.length > 0,
      taxableSupply: calculateCartAmounts(taxable).supply,
      taxFreeSupply: calculateCartAmounts(taxFree).supply,
    })
    return {
      key,
      supplier: entry.supplier,
      terms: entry.terms,
      items: entry.items,
      goodsSupply: goods.supply,
      goodsGross: goods.total,
      quantity: entry.quantity,
      shippingFee,
      shippingTaxFree: shippingFee - taxableShare,
    }
  })
}

/**
 * 단순 변심 반품비(공급가액) — 처음 배송이 무료였으면 업체가 따로 정한 값(`returnFeeFreeShipping`, 비면 `returnFee`).
 * 불량·오배송은 받지 않는다. 없으면 null(화면 칸 없음).
 */
export function returnFeeFor(terms: ShippingTerms, initialShippingWasFree: boolean): number | null {
  const base = typeof terms.returnFee === 'number' && Number.isFinite(terms.returnFee) && terms.returnFee >= 0 ? terms.returnFee : null
  if (base === null) return null
  if (!initialShippingWasFree) return base
  const free = terms.returnFeeFreeShipping
  return typeof free === 'number' && Number.isFinite(free) && free >= 0 ? free : base
}
