import type { Product } from '@/components/Shop/product.data'
import { productCustomerPrice } from '@/lib/offer-pricing'
import { matchScore, type PastedRow } from '@/lib/purchase-paste'

export interface SavingsRow {
  row: PastedRow
  candidates: Product[]
  chosen: string | null
  /** 손님이 «같은 상품이에요» 를 눌렀나 */
  confirmed: boolean
}

/** 이름이 이 비율 미만으로 겹치면 손님이 확인해야 합계와 담기에 넣는다. */
const CONFIDENT = 0.6

export function chosenProduct(entry: SavingsRow): Product | null {
  return entry.candidates.find(candidate => candidate.id === entry.chosen) ?? null
}

/** 같은 상품인지 손님이 확인해야 하는 줄인가 */
export function needsCheck(entry: SavingsRow): boolean {
  const product = chosenProduct(entry)
  return product !== null && !entry.confirmed && matchScore(entry.row.name, product.name) < CONFIDENT
}

/** 합계와 담기에 넣을 상품 — 확인이 필요한 줄은 뺀다(대표 12-24: 다른 상품이 절감액과 장바구니에 섞였다). */
export function countedProduct(entry: SavingsRow): Product | null {
  return needsCheck(entry) ? null : chosenProduct(entry)
}

/** 붙여 넣은 단가는 부가세 포함가로 보고, 몰도 고객 단가(부가세 포함)로 견준다. 몰이 더 비싼 줄은 0 으로 둔다. */
export function savingsSummary(entries: SavingsRow[]) {
  let before = 0
  let after = 0
  let matched = 0
  let waiting = 0
  for (const entry of entries) {
    if (needsCheck(entry)) waiting += 1
    const product = countedProduct(entry)
    if (!product) continue
    matched += 1
    before += entry.row.unitPrice * entry.row.quantity
    after += Math.min(productCustomerPrice(product), entry.row.unitPrice) * entry.row.quantity
  }
  return { before, after, saving: before - after, matched, waiting }
}
