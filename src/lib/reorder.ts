import type { StorefrontOrder } from '@/lib/order-types'

/**
 * «우리 기관 재주문» 의 판단 — 지난 주문에서 두 번 이상 산 품목과 «지난번 수량» 을 찾고,
 * 그 수량을 장바구니에 어떻게 담을지 정한다. 화면(`ReorderPanel`·`ReorderList`)은 그리기만 한다.
 *
 * 자료는 그 화면이 이미 읽는 주문 목록뿐이다(새 API 없음). 지난번 수량은 **취소되지 않은 가장 최근 주문**의 수량이다.
 */

export interface RepeatRow {
  itemId: string
  name: string
  count: number
  /** 평균 주문 간격(일). 두 번 이상 샀을 때만. */
  intervalDays: number | null
  /** 가장 최근 주문의 수량 */
  lastQuantity: number
  /** 가장 최근 주문의 단위(박스·개…). 주문서에 없으면 null */
  unit: string | null
}

/** 취소되지 않은 주문에서 두 번 이상 산 품목을 찾는다. 많이 산 순으로 다섯 개까지. */
export function detectRepeats(orders: StorefrontOrder[], limit = 5): RepeatRow[] {
  const byItem = new Map<string, { name: string; dates: number[]; last: number; lastQuantity: number; unit: string | null }>()
  for (const order of orders) {
    if (order.status === 'CANCELED') continue
    const at = new Date(order.createdAt).getTime()
    for (const item of order.items) {
      const entry = byItem.get(item.itemId) ?? { name: item.name, dates: [], last: -Infinity, lastQuantity: item.quantity, unit: item.unit }
      entry.dates.push(at)
      if (at >= entry.last) {
        entry.last = at
        entry.name = item.name
        entry.lastQuantity = item.quantity
        entry.unit = item.unit
      }
      byItem.set(item.itemId, entry)
    }
  }
  return [...byItem.entries()]
    .filter(([, entry]) => entry.dates.length >= 2)
    .map(([itemId, entry]) => {
      const sorted = [...entry.dates].sort((a, b) => a - b)
      const span = sorted[sorted.length - 1] - sorted[0]
      return {
        itemId,
        name: entry.name,
        count: sorted.length,
        intervalDays: sorted.length > 1 ? Math.round(span / (sorted.length - 1) / 86_400_000) : null,
        lastQuantity: entry.lastQuantity,
        unit: entry.unit,
      }
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
}

/**
 * «지난번 수량으로 담기» 를 누르면 장바구니가 어떻게 되나.
 *
 * 장바구니 줄의 수량을 **지난번 수량과 같게** 맞춘다 — 더하지 않는다. 두 번 눌러도 수량이 두 배가 되지 않고,
 * 이미 담겨 있던 줄은 지난번 수량으로 바뀐다(무엇이 바뀌었는지는 알림이 말한다).
 *
 *   add   — 장바구니에 없던 품목: 지난번 수량으로 새로 담는다
 *   set   — 다른 수량으로 담겨 있던 품목: 지난번 수량으로 바꾼다
 *   same  — 이미 지난번 수량으로 담겨 있다: 아무것도 바꾸지 않는다
 */
export type ReorderStep =
  | { kind: 'add'; quantity: number }
  | { kind: 'set'; quantity: number; previous: number }
  | { kind: 'same'; quantity: number }

export function reorderStep(inCart: number | null, lastQuantity: number): ReorderStep {
  const quantity = Math.max(1, Math.floor(lastQuantity))
  if (!inCart || inCart <= 0) return { kind: 'add', quantity }
  if (inCart === quantity) return { kind: 'same', quantity }
  return { kind: 'set', quantity, previous: inCart }
}

/** «10박스» — 단위가 없으면 «개». */
export function quantityLabel(quantity: number, unit: string | null | undefined): string {
  return `${quantity.toLocaleString('ko-KR')}${unit?.trim() || '개'}`
}

/** 끝 글자 받침 — 한글이 아니면(EA 등) 받침 없음으로 본다. 0 = 없음, 8 = ㄹ. */
function finalConsonant(word: string): number {
  const code = word.charCodeAt(word.length - 1) - 0xac00
  return code >= 0 && code <= 11171 ? code % 28 : 0
}

const object = (word: string) => `${word}${finalConsonant(word) ? '을' : '를'}`
const subject = (word: string) => `${word}${finalConsonant(word) ? '이' : '가'}`
const toward = (word: string) => {
  const last = finalConsonant(word)
  return `${word}${last && last !== 8 ? '으로' : '로'}`
}

/** 담은 뒤 알림 한 줄 — 몇 개가 담겼는지, 이미 있던 줄이면 무엇이 바뀌었는지. */
export function reorderNotice(step: ReorderStep, unit: string | null | undefined): string {
  const now = quantityLabel(step.quantity, unit)
  if (step.kind === 'add') return `장바구니에 ${object(now)} 담았습니다.`
  if (step.kind === 'set') {
    return `장바구니에 있던 ${object(quantityLabel(step.previous, unit))} 지난번 수량 ${toward(now)} 바꿨습니다.`
  }
  return `이미 장바구니에 ${subject(now)} 담겨 있습니다.`
}
