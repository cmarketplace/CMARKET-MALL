import type { ItemRequest } from '@/lib/item-request-types'

/**
 * 몰 홈 맨 위 «요청하신 물품이 등록됐어요» 띠 — 고르는 규칙과 닫은 기록. **클라이언트에서도 쓰는 순수 함수만.**
 *
 * 링크로 물품등록 요청을 남긴 손님에게 세모가 등록 알림(벨·문자·이메일)을 보내지만, 몰에 들어온 김에도 바로 사러 가게 한다
 * (대표 2026-12-22 — 옛 PR #32 의 띠를 되살림). 발주기관·기업 가리지 않고, 그런 요청이 없는 사람에게는 아무것도 안 보인다.
 *
 * 띠에 오르는 요청: 세모 상태 «등록 완료»(REGISTERED) · 지금도 파는 물품(`item` 있음) · 등록된 지 14일 안 ·
 * 등록 뒤에 그 물품을 산 주문(취소 제외)이 없음. 같은 물품은 한 번만, 최근 등록 순.
 * 닫으면 그때 띠에 있던 요청들은 다시 띄우지 않는다(사람마다, 요청 id 로 브라우저에 적는다). 새로 등록된 요청은 다시 뜬다.
 */

export const REGISTERED_NOTICE_DAYS = 14
/** 띠에 줄로 보이는 수 — 나머지는 «내 요청» 에서 */
export const REGISTERED_NOTICE_SHOWN = 3

const DAY_MS = 24 * 60 * 60 * 1000
/** 닫은 요청 id 를 이만큼까지만 적어 둔다(오래된 것부터 버린다) — 14일이 지나면 어차피 안 뜬다. */
const DISMISSED_MAX = 200

/** 산 주문인지 보는 데 필요한 칸만(`StorefrontOrder` 의 일부) */
export interface OrderForNotice {
  status: string
  createdAt: string
  items: { itemId: string }[]
}

/** 띠에 오를 수 있는 요청 — 닫은 기록과 상관없이. 최근 등록 순. */
export function registeredToBuy(requests: readonly ItemRequest[], orders: readonly OrderForNotice[], now: number): ItemRequest[] {
  return requests
    .filter(request => {
      if (request.status !== 'REGISTERED' || !request.item || !request.registeredAt) return false
      const registeredAt = Date.parse(request.registeredAt)
      if (Number.isNaN(registeredAt)) return false
      const age = now - registeredAt
      // 세모 시계가 조금 앞서 «미래» 로 찍힌 것도 방금 등록된 것으로 본다
      if (!(age < REGISTERED_NOTICE_DAYS * DAY_MS && age > -DAY_MS)) return false
      const itemId = request.item.id
      return !orders.some(
        order =>
          order.status !== 'CANCELED' &&
          Date.parse(order.createdAt) >= registeredAt &&
          order.items.some(line => line.itemId === itemId),
      )
    })
    .sort((a, b) => Date.parse(b.registeredAt as string) - Date.parse(a.registeredAt as string))
}

/** 지금 띠에 보일 요청 — 닫은 것을 빼고, 같은 물품은 한 번만. 비면 띠를 그리지 않는다. */
export function noticeToShow(candidates: readonly ItemRequest[], dismissed: readonly string[]): ItemRequest[] {
  const closed = new Set(dismissed)
  const seen = new Set<string>()
  return candidates.filter(request => {
    if (closed.has(request.id) || !request.item || seen.has(request.item.id)) return false
    seen.add(request.item.id)
    return true
  })
}

/** 닫은 기록의 저장 키 — 사람마다 따로(한 브라우저를 여럿이 쓸 수 있다). */
export function dismissedStorageKey(memberKey: string): string {
  return `cpoint.registeredNotice.dismissed:${memberKey}`
}

/** 저장된 글 → 닫은 요청 id. 모양이 아니면(손으로 고쳤거나 깨졌으면) 아무것도 안 닫은 것으로 본다. */
export function readDismissed(raw: string | null | undefined): string[] {
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : []
  } catch {
    return []
  }
}

/** 닫기 — 지금 띠에 오를 수 있는 요청을 모두 닫은 것으로 더한 저장 글. 같은 물품의 다른 요청도 함께 닫힌다. */
export function withDismissed(raw: string | null | undefined, candidates: readonly ItemRequest[]): string {
  const ids = [...readDismissed(raw)]
  for (const request of candidates) if (!ids.includes(request.id)) ids.push(request.id)
  return JSON.stringify(ids.slice(-DISMISSED_MAX))
}
