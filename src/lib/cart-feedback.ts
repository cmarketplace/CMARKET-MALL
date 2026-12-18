import type { Product } from '@/components/Shop/product.data'
import type { CartLine } from '@/lib/cart'

/**
 * 장바구니가 바뀔 때 손님에게 하는 말 — 화면이 아니라 여기서 정한다(시험: `cart-feedback.test.mjs`).
 *
 *   - 최신값 맞추기(`cart.ts` `syncPrices`)가 줄을 빼거나 값을 바꾸면 무엇이 바뀌었는지(문제 19)
 *   - 담기·빼기 알림 문구(문제 25·36)
 *   - «되돌리기» — 뺀 줄을 그때 수량·업체 그대로 다시 담는다(문제 36)
 */

const won = (n: number) => n.toLocaleString('ko-KR')

/** 알림에 넣을 품명 — 길면 줄인다(알림은 한두 줄이어야 읽힌다). */
export function shortName(name: string, max = 24): string {
  const trimmed = name.trim()
  return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed
}

export type CartSyncChange =
  | { kind: 'removed'; id: string; name: string }
  | { kind: 'price'; id: string; name: string; before: number; after: number }
  | { kind: 'offer'; id: string; name: string }

/**
 * 맞추기 전·후 장바구니 → 손님이 알아야 할 변화.
 *
 *   removed  더 이상 이 몰에서 팔지 않아 내린 줄
 *   price    보이는 가격이 바뀐 줄(`priceOf` 로 잰다 — 화면이 보여 주는 가격과 같은 값을 넘긴다)
 *   offer    직접 고른 업체가 상품에서 빠진 줄 — 조합이 최저가 업체로 떨어뜨린다(`cart-combination.ts`)
 *
 * 수량은 맞추기가 바꾸지 않으므로 보지 않는다. 뒤에만 있는 줄(그 사이 손님이 담은 것)도 보지 않는다.
 */
export function describeCartSync(
  before: CartLine[],
  after: CartLine[],
  priceOf: (product: Product) => number = product => product.basePrice,
): CartSyncChange[] {
  const afterById = new Map(after.map(line => [line.product.id, line]))
  const changes: CartSyncChange[] = []

  for (const line of before) {
    const { id, name } = line.product
    const next = afterById.get(id)
    if (!next) {
      changes.push({ kind: 'removed', id, name })
      continue
    }
    const was = priceOf(line.product)
    const now = priceOf(next.product)
    if (was !== now) changes.push({ kind: 'price', id, name: next.product.name, before: was, after: now })

    const offerId = line.offerId ?? null
    if (offerId && !(next.product.offers ?? []).some(offer => offer.offerId === offerId)) {
      changes.push({ kind: 'offer', id, name: next.product.name })
    }
  }
  return changes
}

/** 변화 한 줄의 문구. 품명은 화면이 따로 굵게 그린다. */
export function cartSyncChangeText(change: CartSyncChange): string {
  switch (change.kind) {
    case 'removed':
      return '더 이상 이 몰에서 팔지 않아 장바구니에서 뺐습니다.'
    case 'price':
      return `가격이 ${won(change.before)}원에서 ${won(change.after)}원으로 ${
        change.after > change.before ? '올랐습니다' : '내렸습니다'
      }.`
    case 'offer':
      return '직접 고른 공급사가 이 상품을 더 팔지 않아 최저가 공급사로 바꿨습니다.'
  }
}

/** 장바구니에서 뺀 줄들 → 알림 문구. 품명 뒤에 조사를 붙이지 않는다(받침을 알 수 없는 품명이 많다). */
export function removedMessage(lines: Pick<CartLine, 'product'>[]): string {
  if (lines.length === 1) return `장바구니에서 뺐습니다 · ${shortName(lines[0].product.name)}`
  return `장바구니에서 ${lines.length}개 품목을 뺐습니다`
}

/** 담기 알림 문구. `total` 은 담은 뒤 그 줄의 수량이다. */
export function addedMessage(name: string, added: number, total: number): string {
  if (total > added) return `장바구니에 ${added}개 더 담았습니다 · ${shortName(name)} 모두 ${total}개`
  return `장바구니에 담았습니다 · ${shortName(name)} ${added}개`
}

/** 수량 바꾸기 알림 문구. */
export function quantitySetMessage(name: string, quantity: number): string {
  return `장바구니 수량을 바꿨습니다 · ${shortName(name)} ${quantity}개`
}

export interface CartWriter {
  addToCart: (product: Product, quantity?: number, offerId?: string | null) => void
  removeFromCart: (productId: string) => void
}

/**
 * «되돌리기» — 뺀 줄을 그때의 수량·고른 업체 그대로 다시 담는다.
 *
 * 먼저 그 줄을 지우고 담는다. 그 사이 같은 상품을 다시 담았어도 수량이 더해지지 않고 뺄 때의 줄로
 * 돌아간다. 줄은 장바구니 끝에 붙는다(장바구니 저장 함수는 «끝에 담기» 뿐이다 — 저장 모양은 PR #24 몫).
 */
export function restoreCartLines(lines: CartLine[], cart: CartWriter): void {
  for (const line of lines) {
    cart.removeFromCart(line.product.id)
    cart.addToCart(line.product, line.quantity, line.offerId ?? null)
  }
}
