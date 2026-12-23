import { demoOrdersFor } from '@/lib/demo-orders'
import { canRequestCancel, isChangePending, isLivePart, isPartConfirmed } from '@/lib/order-parts'
import type { StorefrontOrder, SupplierPart } from '@/lib/order-types'
import { paymentRule, type PaymentAction } from '@/lib/part-payment'
import { loadState, PostpaidMallError, saveState, stubCustomerType } from '@/lib/postpaid-mall-stub'

/**
 * 업체 몫 누르기의 스텁 — 세모 키 없는 로컬·데모에서 세모 data-47 통로(구매확정·«보냈어요»·되돌리기)를
 * **같은 상태 코드·오류 코드로** 흉내 낸다. 정본이 아니다(`postpaid-mall-stub.ts` 와 같은 자리).
 *
 * 몫이 없는 스텁 주문(장바구니에서 낸 주문)은 몫 누르기를 받지 않는다(422) — 옛 세모와 같은 모양이다.
 */

/** 데모 회원에게 예시 주문(`demo-orders.ts`)을 한 번 넣는다. 이미 있는 번호는 건드리지 않는다(누른 결과가 남는다). */
export function ensureDemoOrders(memberKey: string): void {
  const state = loadState()
  const have = new Set(state.orders.filter(order => order.memberId === memberKey).map(order => order.orderNo))
  // 원장은 오래된 것이 앞이다(`stubListOrders` 가 뒤집는다) — 예시는 오래된 것부터 넣는다.
  const missing = demoOrdersFor(memberKey, stubCustomerType(memberKey))
    .filter(order => !have.has(order.orderNo))
    .reverse()
  if (missing.length === 0) return
  state.orders.unshift(...missing)
  saveState(state)
}

function findPart(
  memberKey: string,
  orderNo: string,
  unitId: string,
  codes: { order: string | null; unit: string | null; unsupported: string | null },
) {
  const state = loadState()
  // 남의 주문은 «없는 주문» — 세모도 employeeNo 가 다르면 404 로 답한다.
  const order = state.orders.find(row => row.orderNo === orderNo && row.memberId === memberKey)
  if (!order) throw new PostpaidMallError(404, '주문을 찾을 수 없습니다.', codes.order)
  if (!order.supplierParts?.length) {
    throw new PostpaidMallError(422, '이 주문은 업체 몫이 없어 몫마다 처리할 수 없습니다.', codes.unsupported)
  }
  const part = order.supplierParts.find(row => row.unitId === unitId)
  if (!part) throw new PostpaidMallError(404, '업체 몫을 찾을 수 없습니다.', codes.unit)
  return { state, order, part }
}

/**
 * 구매확정 — 세모 규칙(#2233): 수락된 몫 + 그 몫 배송완료(또는 주문 DELIVERED). 이미 확정이면 그대로(멱등).
 * 스텁에는 반품이 없어 409 RETURN_OPEN 은 내지 않는다. 몰 화면이 쓰는 것은 주문뿐이라 주문만 돌려준다.
 */
export function stubConfirmUnit(memberKey: string, orderNo: string, unitId: string): StorefrontOrder {
  const { state, order, part } = findPart(memberKey, orderNo, unitId, {
    order: 'CUSTOMER_CONFIRM_ORDER_NOT_FOUND',
    unit: 'CUSTOMER_CONFIRM_UNIT_NOT_FOUND',
    unsupported: 'CUSTOMER_CONFIRM_NOT_SUPPORTED',
  })
  if (isPartConfirmed(part)) return order
  if (part.status !== 'ACCEPTED' || order.status === 'CANCELED') {
    throw new PostpaidMallError(409, '이 업체 몫은 구매확정할 수 있는 상태가 아닙니다.', 'CUSTOMER_CONFIRM_UNIT_NOT_OPEN')
  }
  if (!part.deliveredAt && order.status !== 'DELIVERED') {
    throw new PostpaidMallError(409, '이 업체 몫의 물건이 아직 모두 배송완료되지 않았습니다.', 'CUSTOMER_CONFIRM_NOT_DELIVERED')
  }

  part.confirmed = true
  part.confirmedAt = new Date().toISOString()
  // NOT_DUE →(구매확정)→ DUE — 대금은 확정 뒤에 주고받는다.
  if (part.payment?.state === 'NOT_DUE') part.payment = { ...part.payment, state: 'DUE' }

  // 살아 있는 몫이 모두 확정 + 주문 도착 → 주문 구매확정. 직접 구매는 세모가 곧바로 SETTLED 로 둔다(대금은 업체와 직접).
  const live = (order.supplierParts as SupplierPart[]).filter(isLivePart)
  if (order.status === 'DELIVERED' && live.every(isPartConfirmed)) {
    order.status = order.route === 'DIRECT' ? 'SETTLED' : 'INSPECTED'
  }
  saveState(state)
  return order
}

/**
 * 몫 하나를 주문에서 뺀다(품목·금액·배송비). 예시 주문의 금액 규칙(`demo-orders.ts`): 공급가액 + 부가세 10% + 배송비(부가세 포함).
 * 살아 있는 몫이 더 없으면 주문이 취소된다. 뺀 품목을 돌려준다.
 */
function dropPart(order: StorefrontOrder, part: SupplierPart, status: 'DECLINED' | 'CANCELED', now: string) {
  const seqs = new Set(part.itemSeqs)
  const items = order.items.filter(item => seqs.has(item.seq))
  const supply = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
  const vat = Math.round(supply / 10)
  const shippingGross = Math.max(0, part.amount - supply - vat)
  const shippingSupply = Math.round(shippingGross / 1.1)

  order.items = order.items.filter(item => !seqs.has(item.seq))
  order.totalSupply -= supply
  order.totalVat -= vat + (shippingGross - shippingSupply)
  order.totalShipping -= shippingSupply
  if (typeof order.shippingPayable === 'number') order.shippingPayable -= shippingGross
  order.totalPayable -= part.amount

  part.status = status
  part.payment = null
  part.declineRequest = null
  part.change = null
  part.cancelRequest = null

  const live = (order.supplierParts as SupplierPart[]).filter(isLivePart)
  if (order.customerType !== 'COMPANY') order.supplierCount = live.length
  if (live.length === 0) {
    order.status = 'CANCELED'
    order.canceledAt = now
  }
  return items
}

/** «이 업체 몫 취소 요청» — 요청만 남긴다(승인은 씨마켓 관리자). 이미 요청했으면 409 UNIT_CHANGE_REQUEST_EXISTS. */
export function stubRequestPartCancel(memberKey: string, orderNo: string, unitId: string, reason: string): StorefrontOrder {
  const { state, order, part } = findPart(memberKey, orderNo, unitId, {
    order: 'CUSTOMER_CONFIRM_ORDER_NOT_FOUND',
    unit: 'CUSTOMER_CONFIRM_UNIT_NOT_FOUND',
    unsupported: 'CUSTOMER_CONFIRM_NOT_SUPPORTED',
  })
  if (part.cancelRequest?.status === 'REQUESTED') {
    throw new PostpaidMallError(409, '이미 접수된 요청이에요.', 'UNIT_CHANGE_REQUEST_EXISTS')
  }
  if (!canRequestCancel(order, part)) {
    throw new PostpaidMallError(409, '지금은 취소를 요청할 수 없는 몫이에요.', 'UNIT_CHANGE_NOT_OPEN')
  }
  part.cancelRequest = { status: 'REQUESTED', reason, requestedAt: new Date().toISOString() }
  saveState(state)
  return order
}

/**
 * 대체 제안에 답하기 — 세모 #2250 과 같은 판정: 열린 제안만, 아니면 409 UNIT_CHANGE_NOT_OPEN. 거절하면 그 몫이 취소된다.
 * 동의하면 품목과 금액이 제안대로 바뀌고, 업체가 바뀌면 옛 몫은 취소되고 새 몫(다음 번호)이 수락된 채로 선다.
 */
export function stubAnswerChange(
  memberKey: string,
  orderNo: string,
  changeId: string,
  answer: 'accept' | 'reject',
): StorefrontOrder {
  const state = loadState()
  const order = state.orders.find(row => row.orderNo === orderNo && row.memberId === memberKey)
  if (!order) throw new PostpaidMallError(404, '주문을 찾을 수 없습니다.', 'CUSTOMER_CONFIRM_ORDER_NOT_FOUND')
  const parts = order.supplierParts ?? []
  const part = parts.find(row => row.change?.changeId === changeId)
  const change = part?.change
  if (!part || !change || !isChangePending(part)) {
    throw new PostpaidMallError(409, '이미 처리된 몫이나 제안이에요.', 'UNIT_CHANGE_NOT_OPEN')
  }

  const now = new Date().toISOString()
  if (answer === 'reject') {
    dropPart(order, part, 'CANCELED', now)
    saveState(state)
    return order
  }

  const before = { amount: part.amount, payment: part.payment, status: order.status, canceledAt: order.canceledAt }
  const nextSeq = Math.max(0, ...order.items.map(item => item.seq)) + 1
  const old = dropPart(order, part, 'CANCELED', now)
  order.status = before.status
  order.canceledAt = before.canceledAt

  // 배송비는 옛 몫의 것을 그대로 옮긴다. 제안에는 단가의 부가세 축이 없어, 예시에서는 남은 금액을 공급가액으로 되돌려 나눈다.
  const oldSupply = old.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
  const shippingGross = Math.max(0, before.amount - oldSupply - Math.round(oldSupply / 10))
  const shippingSupply = Math.round(shippingGross / 1.1)
  const supply = Math.round((change.amountAfter - shippingGross) / 1.1)
  const count = change.lines.reduce((sum, row) => sum + row.quantity, 0)
  const items = change.lines.map((row, index) => ({
    seq: nextSeq + index,
    itemId: old[index]?.itemId ?? `demo-change-${changeId}-${index}`,
    name: row.name,
    spec: row.spec,
    unit: row.unit,
    quantity: row.quantity,
    unitPrice: Math.round(supply / count),
    offerId: null,
    supplierName: change.toSupplierName,
  }))
  order.items.push(...items)
  order.totalSupply += supply
  order.totalVat += change.amountAfter - shippingGross - supply + (shippingGross - shippingSupply)
  order.totalShipping += shippingSupply
  if (typeof order.shippingPayable === 'number') order.shippingPayable += shippingGross
  order.totalPayable += change.amountAfter

  const accepted = {
    status: 'ACCEPTED',
    itemSeqs: items.map(item => item.seq),
    amount: change.amountAfter,
    payment: before.payment ? { ...before.payment, amount: change.amountAfter } : null,
  }
  if (change.kind === 'PRODUCT' && change.toSupplierName === part.supplierName) {
    Object.assign(part, accepted)
  } else {
    const unitNo = parts.length + 1
    parts.push({
      ...part,
      ...accepted,
      unitId: `demo-${orderNo}-${unitNo}`,
      unitNo,
      supplierOrderNo: `${orderNo}_${unitNo}`,
      supplierName: change.toSupplierName,
    })
    const heir = parts[parts.length - 1]
    part.replacedBy = { unitId: heir.unitId, supplierOrderNo: heir.supplierOrderNo, supplierName: heir.supplierName }
  }
  if (order.customerType !== 'COMPANY') order.supplierCount = parts.filter(isLivePart).length
  saveState(state)
  return order
}

/**
 * 업체 거절 «취소 확정» — 세모 #2247 과 같은 판정: 업체가 거절해 확정을 기다리는 몫(PENDING + `declineRequest`)만.
 * 아니면(업체가 회수했거나 이미 확정됨) 409 CUSTOMER_DECLINE_NOT_REQUESTED. 확정되면 그 몫의 품목·금액이 주문에서 빠지고
 * 거절 정보(`declinedParts`)가 품목을 싣는다. 살아 있는 몫이 더 없으면 주문이 취소된다.
 */
export function stubConfirmDecline(memberKey: string, orderNo: string, unitId: string): StorefrontOrder {
  const { state, order, part } = findPart(memberKey, orderNo, unitId, {
    order: 'CUSTOMER_CONFIRM_ORDER_NOT_FOUND',
    unit: 'CUSTOMER_CONFIRM_UNIT_NOT_FOUND',
    unsupported: 'CUSTOMER_CONFIRM_NOT_SUPPORTED',
  })
  const request = part.declineRequest
  if (part.status !== 'PENDING' || !request) {
    throw new PostpaidMallError(
      409,
      '업체가 거절을 회수했거나 이미 처리된 몫입니다. 주문을 다시 열어 확인해 주세요.',
      'CUSTOMER_DECLINE_NOT_REQUESTED',
    )
  }

  const now = new Date().toISOString()
  const amount = part.amount
  const items = dropPart(order, part, 'DECLINED', now)
  order.declinedParts = [
    ...(order.declinedParts ?? []),
    {
      supplierOrderNo: part.supplierOrderNo,
      reason: request.reason,
      declinedAt: now,
      amount,
      // 직접 구매는 받은 돈이 없어 돌려줄 것도 없다. 안전결제는 세모가 그 몫만 환불한다.
      refundStatus: order.route === 'DIRECT' ? 'NOT_CHARGED' : 'REFUNDED',
      items: items.map(item => ({ name: item.name, spec: item.spec, unit: item.unit, quantity: item.quantity })),
    },
  ]
  saveState(state)
  return order
}

/**
 * «보냈어요»·되돌리기 — 세모 #2236 과 같은 판정(`paymentRule`): 주문자 sub(employeeNo)가 없으면 400, 주문이 없거나
 * 남의 주문이면 404 MALL_PAYMENT_ORDER_NOT_FOUND, 단계가 안 맞으면 409 코드. 이미 알렸거나 업체가 확인했으면 처음 값
 * 그대로 200(이름을 바꾸지 않는다).
 */
function stubPayment(
  employeeNo: string,
  orderNo: string,
  unitId: string,
  action: PaymentAction,
  payerName: string | null = null,
): StorefrontOrder {
  const state = loadState()
  const order = state.orders.find(row => row.orderNo === orderNo)
  const rule = paymentRule(order, unitId, employeeNo, action)
  if (rule.kind === 'error') throw new PostpaidMallError(rule.status, rule.message, rule.code)
  const found = order as StorefrontOrder
  if (rule.kind === 'same') return found

  const payment = rule.part.payment as NonNullable<SupplierPart['payment']>
  rule.part.payment =
    action === 'send'
      ? { ...payment, state: 'SENT', sentAt: new Date().toISOString(), payerName }
      : { ...payment, state: 'DUE', sentAt: null, payerName: null }
  saveState(state)
  return found
}

export function stubMarkPaymentSent(
  employeeNo: string,
  orderNo: string,
  unitId: string,
  payerName: string | null,
): StorefrontOrder {
  return stubPayment(employeeNo, orderNo, unitId, 'send', payerName)
}

export function stubUndoPaymentSent(employeeNo: string, orderNo: string, unitId: string): StorefrontOrder {
  return stubPayment(employeeNo, orderNo, unitId, 'undo')
}
