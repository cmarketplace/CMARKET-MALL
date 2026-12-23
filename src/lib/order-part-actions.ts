/**
 * 브라우저에서 업체 몫 누르기 — 구매확정 · «보냈어요» · 되돌리기 · 업체 거절 «취소 확정» · 대체 제안 답. **몰의 `/api/shop/*` 로만** 간다.
 *
 * 세모를 직접 부르지 않는 이유는 취소(`place-order.ts` `cancelOrder`)와 같다: 「누가」는 서버 세션이 정하고
 * 파트너 키도 서버에만 있다. 사번(employeeNo)은 여기서 보내지 않는다 — 서버가 세션에서 넣는다.
 */

import { partActionMessage, type PartAction } from '@/lib/order-parts'
import type { StorefrontOrder } from '@/lib/order-types'

export class PartActionError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string | null,
  ) {
    super(message)
    this.name = 'PartActionError'
  }
}

async function send(action: PartAction, orderNo: string, unitId: string, init: RequestInit): Promise<StorefrontOrder> {
  const path = action === 'confirm' || action === 'confirm-decline' ? action : 'payment-sent'
  return post(action, `/api/shop/orders/${encodeURIComponent(orderNo)}/units/${encodeURIComponent(unitId)}/${path}`, init)
}

async function post(action: PartAction, url: string, init: RequestInit): Promise<StorefrontOrder> {
  let response: Response
  try {
    response = await fetch(url, init)
  } catch {
    throw new PartActionError('연결이 끊겼어요. 다시 해 주세요.', 0, null)
  }

  const payload = (await response.json().catch(() => null)) as {
    order?: StorefrontOrder
    message?: string
    code?: string | null
  } | null
  if (!response.ok || !payload?.order) {
    const code = payload?.code ?? null
    throw new PartActionError(payload?.message ?? partActionMessage(action, response.status, code), response.status, code)
  }
  return payload.order
}

export function confirmPart(orderNo: string, unitId: string): Promise<StorefrontOrder> {
  return send('confirm', orderNo, unitId, { method: 'POST' })
}

/** 업체가 거절한 몫을 손님이 확정한다 — 그 몫만 취소·환불된다(세모 #2247). */
export function confirmDeclinePart(orderNo: string, unitId: string): Promise<StorefrontOrder> {
  return send('confirm-decline', orderNo, unitId, { method: 'POST' })
}

/** «이 업체 몫 취소 요청»(세모 #2253) — 씨마켓이 승인해야 취소된다. */
export function requestPartCancel(orderNo: string, unitId: string, reason: string): Promise<StorefrontOrder> {
  return post(
    'cancel-request',
    `/api/shop/orders/${encodeURIComponent(orderNo)}/units/${encodeURIComponent(unitId)}/cancel-request`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reason }) },
  )
}

/** 대체 제안에 동의·거절한다(세모 #2250). 화면에 보인 그 제안 번호로만 답한다. */
export function answerChange(orderNo: string, changeId: string, answer: 'accept' | 'reject'): Promise<StorefrontOrder> {
  return post(
    answer === 'accept' ? 'change-accept' : 'change-reject',
    `/api/shop/orders/${encodeURIComponent(orderNo)}/changes/${encodeURIComponent(changeId)}/${answer}`,
    { method: 'POST' },
  )
}

export function markPaymentSent(orderNo: string, unitId: string, payerName: string): Promise<StorefrontOrder> {
  const name = payerName.trim()
  return send('payment-sent', orderNo, unitId, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(name ? { payerName: name } : {}),
  })
}

export function undoPaymentSent(orderNo: string, unitId: string): Promise<StorefrontOrder> {
  return send('payment-undo', orderNo, unitId, { method: 'DELETE' })
}
