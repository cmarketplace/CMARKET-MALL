import { formatKDateTime } from '@/lib/kdate'
import {
  MALL_PAYMENT_ALREADY_RECEIVED,
  MALL_PAYMENT_NOT_CONFIRMED,
  MALL_PAYMENT_NOT_DIRECT,
  MALL_PAYMENT_NOTHING_DUE,
  MALL_PAYMENT_ORDER_NOT_FOUND,
} from '@/lib/part-payment'
import {
  ORDER_STATUS_HINT,
  orderStatusLabel,
  type DeclinedItem,
  type DeclinedPart,
  type OrderItem,
  type OrderShipment,
  type PartChange,
  type PartContract,
  type PartPayment,
  type StorefrontOrder,
  type SupplierPart,
} from '@/lib/order-types'

/**
 * 주문을 업체마다 — 세모 `supplierParts`(data-47)를 화면이 읽는 모양으로 접는 순수 함수들(시험: `order-parts.test.mjs`).
 *
 * 세모가 몫을 아직 싣지 않으면(옛 세모) `groupSupplierParts` 가 null 을 돌려주고, 화면은 오늘의 한 주문 화면으로 그린다.
 * 몫이 있으면 품목(`itemSeqs`)·송장(`shipments[].unitId`)·거절 정보(`declinedParts`)를 몫마다 모은다.
 *
 * 여기 있는 판단(구매확정 단추·대금 단계·«거래 완료»)은 **세모가 준 상태값만** 본다 — 날짜를 보고 따로 추측하지 않는다.
 */

/* ── 몫 상태 ─────────────────────────────────────────────────────────── */

export const PART_STATUS_LABEL: Record<string, string> = {
  PENDING: '대기',
  ACCEPTED: '수락',
  DECLINED: '거절',
  CANCELED: '취소',
}

/** 몫 상태의 화면 글자. 모르는 값은 원문 그대로 — 빈 칸이면 «상태가 사라졌다» 로 읽힌다. */
export function partStatusLabel(status: string): string {
  return PART_STATUS_LABEL[status] ?? status
}

/**
 * 업체가 거절해 손님·씨마켓의 확정을 기다리는 몫인가(세모 #2247) — 아직 PENDING 이라 살아 있는 몫으로 센다.
 * 손님이 «취소 확정» 을 누르거나 기한이 지나면 세모가 그 몫만 취소·환불한다.
 */
export function isDeclinePending(part: Pick<SupplierPart, 'status' | 'declineRequest'>): boolean {
  return part.status === 'PENDING' && Boolean(part.declineRequest)
}

/**
 * 손님 답을 기다리는 대체 제안이 있는 몫인가(세모 #2250). 업체 거절과 함께 있으면 **제안이 먼저다** — 제안이 열려 있는
 * 동안 세모는 거절의 자동 확정을 멈추고, 답이 없으면 제안 기한에 그 몫을 취소한다.
 */
export function isChangePending(part: Pick<SupplierPart, 'status' | 'change'>): boolean {
  return isLivePart(part) && Boolean(part.change)
}

/**
 * 취소가 아니라 **다른 업체로 바뀐** 옛 몫인가(세모 #2260 `replacedBy`). 세모 상태값은 둘 다 CANCELED 다.
 * 칸이 없으면(옛 세모) 취소로 말한다 — 금액이 0원인지로 추측하지 않는다.
 */
export function isReplacedPart(part: Pick<SupplierPart, 'status' | 'replacedBy'>): boolean {
  return part.status === 'CANCELED' && Boolean(part.replacedBy)
}

export const REPLACED_LABEL = '다른 업체로 바뀜'

/** 바뀌면 금액이 얼마나 달라지나 — 부가세·배송비 포함. */
export function changeDelta(change: Pick<PartChange, 'amountBefore' | 'amountAfter'>): number {
  return change.amountAfter - change.amountBefore
}

/** 몫 상태 칩 글자 — 변경 제안 · 거절 확정 대기는 세모 상태값과 따로 말한다. */
export function partStatusText(part: Pick<SupplierPart, 'status' | 'declineRequest' | 'change' | 'replacedBy'>): string {
  if (isReplacedPart(part)) return REPLACED_LABEL
  if (isChangePending(part)) return '변경 제안 · 답 대기'
  return isDeclinePending(part) ? '거절 · 확정 대기' : partStatusLabel(part.status)
}

const WEEKDAY = ['일', '월', '화', '수', '목', '금', '토'] as const

/**
 * 자동 확정 기한의 «날» — «12월 23일(수)». 세모의 기한은 그날 밤 12시(다음 날 0시 KST)라 1ms 앞의 KST 날짜를 쓴다.
 * 판매자 센터(세모 vendor `declineDueDay`)와 같은 글자다. 읽을 수 없는 값이면 null.
 */
export function declineDueDay(dueAt: string | null | undefined): string | null {
  if (!dueAt) return null
  const ms = Date.parse(dueAt)
  if (Number.isNaN(ms)) return null
  const kst = new Date(ms - 1 + 9 * 60 * 60 * 1000)
  return `${kst.getUTCMonth() + 1}월 ${kst.getUTCDate()}일(${WEEKDAY[kst.getUTCDay()]})`
}

/** 살아 있는 몫 — 거절·취소되지 않은 것. 합계·«거래 완료» 판단은 이 몫들만 센다. */
export function isLivePart(part: Pick<SupplierPart, 'status'>): boolean {
  return part.status !== 'DECLINED' && part.status !== 'CANCELED'
}

/** 취소 요청 사유 길이 — 세모 `RequestStorefrontUnitCancelDto` 와 같다(앞뒤 빈칸을 뺀 값). */
export const CANCEL_REASON_MIN = 2
export const CANCEL_REASON_MAX = 500

const CANCEL_REQUEST_ORDER: readonly string[] = ['MATCHED', 'CONTRACTED', 'SHIPPING']

/**
 * «이 업체 몫 취소 요청» 을 받을 수 있나(세모 #2253) — 출고 전인 살아 있는 몫이고, 거절 확정·변경 제안을 기다리지 않고,
 * 이미 낸 요청이 없을 때(받아들이지 않은 뒤에는 다시 낼 수 있다). 직접 계약이 선 몫은 계약 취소가 먼저라 뺀다.
 * 세모가 한 번 더 본다(준비 중인 송장처럼 여기서 모르는 것은 409).
 */
export function canRequestCancel(
  order: Pick<StorefrontOrder, 'status' | 'route'>,
  part: Pick<SupplierPart, 'status' | 'shippedAt' | 'deliveredAt' | 'declineRequest' | 'change' | 'contract' | 'cancelRequest'>,
): boolean {
  if (part.cancelRequest === undefined || part.cancelRequest?.status === 'REQUESTED') return false
  if (!CANCEL_REQUEST_ORDER.includes(order.status)) return false
  if (part.status !== 'PENDING' && part.status !== 'ACCEPTED') return false
  if (part.shippedAt || part.deliveredAt || part.declineRequest || part.change) return false
  return !(order.route === 'DIRECT' && part.contract)
}

/* ── 묶기: 품목 · 송장 · 거절 정보 ──────────────────────────────────── */

export interface PartGroup {
  part: SupplierPart
  /** 이 몫의 주문 품목(`itemSeqs`). 거절된 몫은 품목이 `items` 에 없어 비어 있고 `declinedItems` 를 쓴다. */
  items: OrderItem[]
  /** 세모 `declinedParts` 에서 같은 업체 주문번호로 찾은 거절 정보(사유·환불 상태·품목). */
  declined: DeclinedPart | null
  /** 거절된 몫의 품목 — `declinedParts` 의 품목, 없으면 빈 배열. */
  declinedItems: DeclinedItem[]
  /**
   * 이 몫의 송장(무른 송장 제외). **null = 모름** — 목록 조회에는 송장이 실리지 않는다(«출고 전» 으로 말하면 안 된다).
   */
  shipments: OrderShipment[] | null
}

export interface PartsView {
  parts: PartGroup[]
  /** 어느 몫에도 들지 않은 품목 — 세모가 몫을 덜 실었을 때 품목이 화면에서 사라지지 않게 따로 보인다. */
  unassignedItems: OrderItem[]
  /** 어느 몫인지 모르는 송장(unitId 없음 · 몫이 둘 이상) */
  unassignedShipments: OrderShipment[]
  /** 몫 목록에 없는 업체 주문번호의 거절 정보 — 따로 보인다(환불 상태가 사라지지 않게). */
  unmatchedDeclined: DeclinedPart[]
}

/** 몫이 실린 주문인가. 옛 세모(칸 없음)·빈 배열은 아니다. */
export function hasSupplierParts(order: Pick<StorefrontOrder, 'supplierParts'>): boolean {
  return Array.isArray(order.supplierParts) && order.supplierParts.length > 0
}

/** 무른 송장(CANCELED)은 뺀다 — 업체가 잘못 등록해 지운 번호다. */
function liveShipments(shipments: OrderShipment[]): OrderShipment[] {
  return shipments.filter(shipment => shipment.status !== 'CANCELED')
}

/**
 * 주문 → 업체 몫 묶음. 몫이 없으면 null(옛 세모 → 오늘의 한 주문 화면).
 *
 * 송장의 unitId 가 null 이면: 몫이 하나뿐인 주문은 그 몫의 것이고, 둘 이상이면 어느 몫인지 모르므로 따로 둔다.
 */
export function groupSupplierParts(order: StorefrontOrder): PartsView | null {
  if (!hasSupplierParts(order)) return null
  const parts = order.supplierParts as SupplierPart[]

  const itemBySeq = new Map(order.items.map(item => [item.seq, item]))
  const covered = new Set<number>()
  const declinedByNo = new Map((order.declinedParts ?? []).map(part => [part.supplierOrderNo, part]))

  const known = Array.isArray(order.shipments) ? liveShipments(order.shipments) : null
  const onlyPart = parts.length === 1 ? parts[0] : null
  const unassignedShipments = (known ?? []).filter(shipment =>
    shipment.unitId ? !parts.some(part => part.unitId === shipment.unitId) : !onlyPart,
  )

  const groups = parts.map(part => {
    const seqs = new Set(part.itemSeqs ?? [])
    const items = order.items.filter(item => seqs.has(item.seq))
    for (const seq of seqs) if (itemBySeq.has(seq)) covered.add(seq)
    const declined = declinedByNo.get(part.supplierOrderNo) ?? null
    const shipments = known
      ? known.filter(shipment => shipment.unitId === part.unitId || (!shipment.unitId && onlyPart === part))
      : null
    return { part, items, declined, declinedItems: declined?.items ?? [], shipments }
  })

  const partNos = new Set(parts.map(part => part.supplierOrderNo))
  return {
    parts: groups,
    unassignedItems: order.items.filter(item => !covered.has(item.seq)),
    unassignedShipments,
    unmatchedDeclined: (order.declinedParts ?? []).filter(declined => !partNos.has(declined.supplierOrderNo)),
  }
}

/** 업체 이름 칸. 기업 고객(씨마켓 구매대행)은 몰 서버가 이름을 비우므로 «씨마켓 구매대행» 으로 말한다. */
export function partSupplierLabel(
  order: Pick<StorefrontOrder, 'customerType' | 'dealType'>,
  part: Pick<SupplierPart, 'supplierName'>,
): string {
  if (part.supplierName) return part.supplierName
  return order.dealType === 'CMARKET_AGENCY' || order.customerType === 'COMPANY' ? '씨마켓 구매대행' : '공급사'
}

/** 구매확정이 끝났나 — 세모 `confirmed` 로 본다(#2229). 그 칸이 없는 옛 응답만 확정 시각으로 본다. */
export function isPartConfirmed(part: Pick<SupplierPart, 'confirmed' | 'confirmedAt'>): boolean {
  return typeof part.confirmed === 'boolean' ? part.confirmed : Boolean(part.confirmedAt)
}

/**
 * 몫이 지금 어디쯤인가 — 한 줄 글자. 송장을 모르면(목록) 송장으로 말하지 않는다.
 *   거절 · 취소 · 거절 확정 대기 · 업체 수락 대기 · 출고 준비 중 · 배송 중 · 도착 · 구매확정
 */
export function partStage(group: Pick<PartGroup, 'part' | 'shipments'>): string {
  const { part, shipments } = group
  if (part.status === 'DECLINED') return '업체가 거절했어요'
  if (isReplacedPart(part)) return REPLACED_LABEL
  if (part.status === 'CANCELED') return '취소됐어요'
  if (isChangePending(part)) return '변경 제안 · 답을 기다려요'
  if (isDeclinePending(part)) return '업체가 거절했어요 · 확정 대기'
  if (part.status === 'PENDING') return '업체 수락 대기'
  if (part.status !== 'ACCEPTED') return partStatusLabel(part.status)
  if (isPartConfirmed(part)) return '구매확정'
  if (part.deliveredAt) return '도착'
  if (shipments === null) return '업체 수락'
  return shipments.length > 0 ? '배송 중' : '출고 준비 중'
}

/**
 * 주문 내역(목록)의 몫 한 줄 글자 — 손님이 할 일이 있으면 그것을(`todo`), 없으면 지금 단계를.
 * 목록에는 송장·계좌가 없으므로 상태값(몫·대금 단계·도착·확정)만으로 말한다.
 */
export function partListNote(group: Pick<PartGroup, 'part' | 'shipments'>): { text: string; todo: boolean } {
  const { part } = group
  if (part.status === 'DECLINED') return { text: '거절됨', todo: false }
  if (isReplacedPart(part)) return { text: REPLACED_LABEL, todo: false }
  if (part.status === 'CANCELED') return { text: '취소됨', todo: false }
  if (isChangePending(part)) return { text: '변경 제안 · 동의/거절 차례', todo: true }
  if (isDeclinePending(part)) return { text: '업체 거절 · 취소 확정 차례', todo: true }
  switch (part.payment?.state) {
    case 'DUE':
      return { text: '대금 보낼 차례', todo: true }
    case 'SENT':
      return { text: '업체 입금 확인 대기', todo: false }
    case 'RECEIVED':
      return { text: '입금 확인됨', todo: false }
  }
  if (canConfirmPart(part)) return { text: '도착 · 구매확정 차례', todo: true }
  return { text: partStage(group), todo: false }
}

/* ── 구매확정 ────────────────────────────────────────────────────────── */

/**
 * «구매확정» 을 누를 수 있나 — 몫이 수락됐고, 도착했고(`deliveredAt`), 아직 확정 전(`confirmed`). 주문이 취소됐으면 아니다.
 * 세모가 한 번 더 본다(그 몫 품목이 모두 배송완료인지) — 어긋나면 409 NOT_DELIVERED 로 온다.
 */
export function canConfirmPart(
  part: Pick<SupplierPart, 'status' | 'deliveredAt' | 'confirmed' | 'confirmedAt'>,
  orderStatus?: string,
): boolean {
  if (orderStatus === 'CANCELED') return false
  return part.status === 'ACCEPTED' && Boolean(part.deliveredAt) && !isPartConfirmed(part)
}

export type ConfirmView =
  | { kind: 'none' }
  /** 확정일 — 시각이 남지 않은 옛 주문은 null(«구매확정» 만 보인다) */
  | { kind: 'done'; date: string | null }
  | { kind: 'button'; enabled: boolean; notes: string[] }

/** 단추 옆 두 줄 — 대표 12-21(FITI 몰 #16 과 같은 글). 세모네모는 배송완료 7일 뒤 자동 확정이 켜져 있다. */
export const CONFIRM_NOTES = [
  '배송완료 후 7일 뒤 자동 구매확정됩니다',
  '덜 받았거나 문제가 있으면 누르지 말고 문의해 주세요',
] as const

/** 몫 하나의 구매확정 칸 — 단추(누를 수 있나·안내) / 확정(날짜는 있을 때만) / 없음(대기·거절·취소). */
export function confirmView(
  part: Pick<SupplierPart, 'status' | 'deliveredAt' | 'confirmed' | 'confirmedAt'>,
  orderStatus?: string,
): ConfirmView {
  if (isPartConfirmed(part)) return { kind: 'done', date: part.confirmedAt ? kstDate(part.confirmedAt) : null }
  if (part.status !== 'ACCEPTED' || orderStatus === 'CANCELED') return { kind: 'none' }
  return canConfirmPart(part, orderStatus)
    ? { kind: 'button', enabled: true, notes: [...CONFIRM_NOTES] }
    : { kind: 'button', enabled: false, notes: ['물건이 도착하면 누를 수 있어요', ...CONFIRM_NOTES] }
}

/** 업체 칸의 자리 이름 — 맨 위 «거절한 업체 확인하기» 가 그 칸으로 내려보낸다. */
export function partAnchor(unitId: string): string {
  return `part-${unitId}`
}

/** 구매확정을 누르기 전에 보일 결과 — 직접 구매는 바로 대금 보낼 차례가 된다. */
export function confirmEffect(direct: boolean, amount: number): string {
  return direct
    ? `구매확정하면 이 업체에 ${amount.toLocaleString('ko-KR')}원을 보낼 차례가 돼요. 되돌릴 수 없어요.`
    : '구매확정하면 이 업체 몫의 거래가 끝나요. 되돌릴 수 없어요.'
}

/**
 * 주문 상세 맨 위에서 바로 보낼 업체 칸 — 답을 기다리는 변경 제안이 먼저, 그다음 확정을 기다리는 거절.
 * 없으면 null. 있을 때는 «주문 전체 취소» 를 이 단추 곁에 두지 않는다(대표 12-24 — 멀쩡한 업체까지 취소된다).
 */
export function partToAnswer(order: Pick<StorefrontOrder, 'supplierParts'>): { unitId: string; label: string } | null {
  const change = order.supplierParts?.find(isChangePending)
  if (change) return { unitId: change.unitId, label: '변경 제안 확인하기' }
  const declined = order.supplierParts?.find(isDeclinePending)
  return declined ? { unitId: declined.unitId, label: '거절한 업체 확인하기' } : null
}

/* ── 대금(공급사 직접 구매) ───────────────────────────────────────────── */

export interface PaymentView {
  state: string
  /** 큰 글자 */
  title: string
  /** 작은 설명. 없으면 null */
  detail: string | null
  /** «보냈어요» 단추 */
  canSend: boolean
  /** «되돌리기» 단추 — 업체가 입금을 확인하기 전(SENT)까지만 */
  canUndo: boolean
  /** 받는 계좌를 보일 차례인가(DUE). 계좌가 실렸는지는 `accountMissing` 이 따로 말한다. */
  showAccount: boolean
  /** 업체가 계좌를 아직 등록하지 않았다 — 세모가 null 로 보냈을 때만(목록은 계좌를 싣지 않아 모른다). */
  accountMissing: boolean
}

/** 대금 단계 → 화면. **`payment.state` 만** 본다 — 보낸 날·받은 날은 글자에 붙일 뿐 판단에 쓰지 않는다. */
export function paymentView(payment: PartPayment): PaymentView {
  const base = { state: payment.state, detail: null, canSend: false, canUndo: false, showAccount: false, accountMissing: false }
  switch (payment.state) {
    case 'NOT_DUE':
      return { ...base, title: '구매확정 뒤에 보내 주세요', detail: '물건을 확인하고 구매확정을 누르면 대금을 보낼 차례가 돼요.' }
    case 'DUE':
      return {
        ...base,
        title: '보낼 차례',
        detail: '업체 계좌로 보낸 뒤 «보냈어요» 를 눌러 업체에 알려 주세요.',
        canSend: true,
        showAccount: true,
        accountMissing: payment.account === null,
      }
    case 'SENT':
      return {
        ...base,
        title: payment.sentAt ? `보냈다고 알렸어요 (${kstDate(payment.sentAt)})` : '보냈다고 알렸어요',
        // 다시 눌러도 처음 값 그대로다(세모 멱등) — 이름을 고치려면 되돌린 뒤 다시 보낸다.
        detail: payment.payerName
          ? `보낸 사람 ${payment.payerName} · 업체가 입금을 확인하면 끝나요. 이름을 고치려면 되돌린 뒤 다시 알려 주세요.`
          : '업체가 입금을 확인하면 끝나요. 보낸 사람 이름을 적으려면 되돌린 뒤 다시 알려 주세요.',
        canUndo: true,
      }
    case 'RECEIVED':
      return {
        ...base,
        title: '업체가 입금을 확인했어요',
        detail: payment.receivedAt ? `확인일 ${kstDate(payment.receivedAt)}` : null,
      }
    default:
      // 세모가 새 단계를 보내면 원문 그대로 — 단추는 내지 않는다(모르는 단계에서 누를 일을 시키지 않는다).
      return { ...base, title: String(payment.state) }
  }
}

/** «보낸 사람 이름» 칸 길이 — 세모 `SendPartPaymentDto.payerName` 과 같다. */
export const PAYER_NAME_MAX = 60

/** 보낼 금액 — 세모 `payment.amount`(반품이 끝난 품목은 뺀 값). 그 칸이 없는 옛 응답은 몫 금액. */
export function paymentAmount(part: Pick<SupplierPart, 'amount' | 'payment'>): number {
  return typeof part.payment?.amount === 'number' ? part.payment.amount : part.amount
}

/**
 * 받는 계좌를 «모름»(칸 없음)으로 — 세모는 주문자 sub(employeeNo)를 실은 한 건 조회에만 계좌를 주고 나머지(목록·
 * 누르기 응답)는 null 로 준다(#2236). 그 null 을 «업체 미등록» 으로 읽으면 안 되므로, 몰이 employeeNo 를 실어 읽은
 * 한 건 조회(`semoGetOrder`) 밖의 응답은 이 함수로 계좌 칸을 뺀다. 몫이 없는 주문은 그대로.
 */
export function withoutAccounts(order: StorefrontOrder): StorefrontOrder {
  if (!order.supplierParts?.some(part => part.payment && 'account' in part.payment)) return order
  return {
    ...order,
    supplierParts: order.supplierParts.map(part => {
      if (!part.payment) return part
      const payment = { ...part.payment }
      delete payment.account
      return { ...part, payment }
    }),
  }
}

/** 목록 한 줄의 모양 — 송장과 받는 계좌를 뺀다(`withoutAccounts`). 몫이 없는 주문은 그대로. */
export function asListRow(order: StorefrontOrder): StorefrontOrder {
  if (!order.supplierParts && order.shipments === undefined) return order
  const row: StorefrontOrder = withoutAccounts({ ...order })
  delete row.shipments
  return row
}

/* ── 계약 바로 열기 ──────────────────────────────────────────────────── */

const CMARKET_CONTRACT_BASE = 'https://www.c-market.net/buyer/estimate/'

/**
 * 씨마켓 «나의 계약 관리» 의 그 계약 — `…/buyer/estimate/{견적요청번호}?contractId={계약 id}`. 값이 비면 null(링크를 안 그린다).
 * 수락 직후 계약이 아직 없으면(null) 아무것도 안 보인다 — 1분 안에 생긴다.
 */
export function contractUrl(contract: PartContract | null | undefined): string | null {
  if (!contract) return null
  const quote = contract.quoteRequestNumber?.trim()
  const id = contract.id?.trim()
  if (!quote || !id) return null
  return `${CMARKET_CONTRACT_BASE}${encodeURIComponent(quote)}?contractId=${encodeURIComponent(id)}`
}

/* ── 거절된 몫의 환불 ────────────────────────────────────────────────── */

export function refundLabel(refundStatus: string): string {
  switch (refundStatus) {
    case 'REFUNDED':
      return '돌려드렸어요'
    case 'PENDING':
      return '돌려드리는 중이에요'
    case 'NOT_CHARGED':
      return '받은 돈이 없어 돌려드릴 것도 없어요'
    default:
      return refundStatus
  }
}

/* ── 송장 ────────────────────────────────────────────────────────────── */

/** 택배사 이름 — 이름이 없으면 코드, 직접 배송(DIRECT)은 «업체 직접 배송». */
export function courierLabel(shipment: Pick<OrderShipment, 'courierName' | 'courierCode'>): string {
  if (shipment.courierName) return shipment.courierName
  if (shipment.courierCode === 'DIRECT') return '업체 직접 배송'
  return shipment.courierCode ?? '택배'
}

const SHIPMENT_STATUS_LABEL: Record<string, string> = {
  READY: '출고 준비',
  SHIPPED: '출고',
  IN_TRANSIT: '배송 중',
  DELIVERED: '배송완료',
}

export function shipmentStatusLabel(status: string): string {
  return SHIPMENT_STATUS_LABEL[status] ?? status
}

/* ── 주문 전체의 상태 글자 ───────────────────────────────────────────── */

export type OrderTone = 'canceled' | 'done' | 'todo' | 'progress'

/** 주문 상태 칩 색 — 진행·완료는 민트(예전 그대로), 손님 할 일은 남색, 취소는 회색. */
export const ORDER_TONE_CHIP: Record<OrderTone, string> = {
  canceled: 'text-muted bg-bg',
  done: 'bg-highlight-soft text-highlight-strong',
  progress: 'bg-highlight-soft text-highlight-strong',
  todo: 'bg-primary text-white',
}

export interface OrderDisplay {
  label: string
  hint: string | undefined
  tone: OrderTone
}

const AFTER_CONFIRM = new Set(['INSPECTED', 'INVOICED', 'SETTLED'])

/** 발주기관의 공급사 직접 구매 — 대금을 업체마다 직접 보내는 주문. */
export function isDirectPurchase(order: Pick<StorefrontOrder, 'route' | 'customerType'>): boolean {
  return order.route === 'DIRECT' && order.customerType !== 'COMPANY'
}

/**
 * 직접 구매 주문이 «거래 완료» 인가 — 살아 있는 몫이 하나 이상이고, 그 몫 모두의 `payment.state` 가 RECEIVED.
 * 세모는 구매확정 직후 주문을 SETTLED 로 두지만, 몰은 업체가 모두 입금을 확인했을 때만 «거래 완료» 라고 말한다.
 * 살아 있는데 대금이 null 인 몫은 세모가 «주고받을 돈이 없다»(전부 반품)고 한 몫이라 기다리지 않는다 — 다만 그런 몫만
 * 있으면 아니다. 몫이 없는 주문(옛 세모)은 대금을 모르므로 아니다.
 */
export function directPurchasePaid(order: StorefrontOrder): boolean {
  if (!hasSupplierParts(order)) return false
  const owed = (order.supplierParts as SupplierPart[]).filter(part => isLivePart(part) && part.payment)
  return owed.length > 0 && owed.every(part => part.payment?.state === 'RECEIVED')
}

/**
 * 목록·상세·내려받기가 같은 말을 하는 주문 상태 글자.
 *
 *   - 발주기관 직접 구매 + 구매확정 뒤(INSPECTED·INVOICED·SETTLED): 업체가 모두 입금을 확인했으면 «거래 완료»,
 *     아니면 «계산서·대금 남음». 몫이 없는 옛 주문은 «구매확정» — 대금을 모르는 채로 «거래 완료» 라고 하지 않는다.
 *   - 대체 제안이 열린 몫이 있으면 «변경 제안 확인» — 손님이 «동의» 나 «거절» 을 누를 차례다.
 *   - 업체가 거절해 확정을 기다리는 몫이 있으면 «업체 거절 확인» — 손님이 «취소 확정» 을 누를 차례다.
 *   - 업체 몫이 있는 주문이 도착(DELIVERED)하면 업체마다 «구매확정» 을 누르라고 말한다(7일 자동 확정 안내는 그대로).
 *   - 그 밖(기업 주문·안전결제 등)은 지금 글자 그대로.
 */
export function orderDisplay(order: StorefrontOrder): OrderDisplay {
  if (order.status === 'CANCELED') return { label: orderStatusLabel(order.status), hint: undefined, tone: 'canceled' }

  // 대체 제안이 열려 있으면 그 답이 먼저다(세모 #2250)
  if (order.supplierParts?.some(isChangePending)) {
    return {
      label: '변경 제안 확인',
      hint: '보내지 못하게 된 업체 몫을 바꾸자는 제안이 있어요. 업체별 주문에서 바뀌는 내용을 보고 «동의» 나 «거절» 을 눌러 주세요.',
      tone: 'todo',
    }
  }

  // 업체가 거절해 확정을 기다리는 몫이 있으면 그것이 손님이 할 일이다(세모 #2247)
  if (order.supplierParts?.some(isDeclinePending)) {
    return {
      label: '업체 거절 확인',
      hint: '거절한 업체가 있어요. 업체별 주문에서 사유를 보고 «취소 확정» 을 눌러 주세요. 기한까지 확정하지 않으면 자동으로 취소됩니다.',
      tone: 'todo',
    }
  }

  const parts = hasSupplierParts(order)
  if (isDirectPurchase(order) && AFTER_CONFIRM.has(order.status)) {
    if (directPurchasePaid(order)) {
      return { label: '거래 완료', hint: '업체가 모두 입금을 확인했습니다.', tone: 'done' }
    }
    if (!parts) {
      return { label: '구매확정', hint: '구매가 확정되었습니다. 대금은 공급사마다 계산서를 받고 직접 보냅니다.', tone: 'progress' }
    }
    return {
      label: '계산서·대금 남음',
      hint: '구매가 확정되었습니다. 업체마다 계산서를 받고 대금을 보낸 뒤 «보냈어요» 를 눌러 주세요.',
      tone: 'todo',
    }
  }

  if (parts && order.status === 'DELIVERED') {
    return {
      label: orderStatusLabel(order.status),
      hint: '물건을 확인하고 업체마다 «구매확정» 을 눌러 주세요. 7일이 지나면 자동으로 구매확정됩니다.',
      tone: 'todo',
    }
  }

  return {
    label: orderStatusLabel(order.status),
    hint: ORDER_STATUS_HINT[order.status],
    tone: order.status === 'SETTLED' ? 'done' : 'progress',
  }
}

/* ── 누르기 실패 문구 ────────────────────────────────────────────────── */

export type PartAction = 'confirm' | 'payment-sent' | 'payment-undo' | 'confirm-decline' | 'change-accept' | 'change-reject' | 'cancel-request'

const NOT_FOUND = '주문이나 업체 몫을 찾을 수 없어요. 화면을 새로 불러와 주세요.'

/** 세모에 그 통로가 아직 없다(배포 전) — 몰 서버가 붙이는 코드(`routeMissingCode`). */
export const ROUTE_NOT_FOUND = 'MALL_ROUTE_NOT_FOUND'

/**
 * 세모 404 가 «경로 자체가 없다»(NestJS 기본 문구 `Cannot POST /…`)인가. 세모의 NotFoundException 도 오류 코드가
 * «Not Found» 로 같아서 코드로는 못 가른다 — 문구로 가른다. 맞으면 `ROUTE_NOT_FOUND`, 아니면 받은 코드 그대로.
 */
export function routeMissingCode(status: number, message: string, code: string | null): string | null {
  return status === 404 && /^Cannot (GET|POST|PUT|PATCH|DELETE) \//.test(message) ? ROUTE_NOT_FOUND : code
}

/**
 * 세모(또는 몰 서버)가 거절한 이유 → 손님이 읽는 말. 상태 코드와 세모 오류 코드(`error.code`)로 가른다.
 * 세모에 그 통로가 아직 없으면(배포 전) «아직 열리지 않았다» 고 말한다.
 */
export function partActionMessage(action: PartAction, status: number, code: string | null | undefined): string {
  if (status === 401) return '로그인이 풀렸어요. 다시 로그인해 주세요.'
  if (code === ROUTE_NOT_FOUND) return '이 기능이 아직 열리지 않았어요. 잠시 뒤 다시 해 주세요.'

  if (action === 'confirm') {
    switch (code) {
      case 'CUSTOMER_CONFIRM_NOT_DELIVERED':
        return '이 업체 몫의 물건이 아직 모두 도착 처리되지 않았어요. 도착한 뒤에 다시 눌러 주세요.'
      case 'CUSTOMER_CONFIRM_RETURN_OPEN':
        return '이 업체 몫에 반품이 진행 중이에요. 반품이 끝난 뒤 확정할 수 있어요.'
      case 'CUSTOMER_CONFIRM_UNIT_NOT_OPEN':
        return '이 업체 몫은 지금 구매확정할 수 없어요(수락 전이거나 거절·취소됐어요). 화면을 새로 불러와 확인해 주세요.'
      case 'CUSTOMER_CONFIRM_ORDER_NOT_FOUND':
      case 'CUSTOMER_CONFIRM_UNIT_NOT_FOUND':
        return NOT_FOUND
      case 'CUSTOMER_CONFIRM_NOT_SUPPORTED':
        return '이 주문은 몰에서 구매확정을 받지 않아요. 씨마켓 «나의 거래 관리» 에서 확인해 주세요.'
      case 'CUSTOMER_CONFIRM_UNAVAILABLE':
        return '지금은 구매확정을 받을 수 없어요. 잠시 뒤 다시 눌러 주세요.'
    }
  }

  if (action === 'confirm-decline') {
    switch (code) {
      case 'CUSTOMER_DECLINE_NOT_REQUESTED':
        return '업체가 거절을 회수했거나 이미 취소된 몫이에요. 화면을 새로 불러와 확인해 주세요.'
      case 'CUSTOMER_CONFIRM_ORDER_NOT_FOUND':
      case 'CUSTOMER_CONFIRM_UNIT_NOT_FOUND':
        return NOT_FOUND
      case 'CUSTOMER_CONFIRM_NOT_SUPPORTED':
        return '이 주문은 몰에서 처리할 수 없어요. 씨마켓 «나의 거래 관리» 에서 확인해 주세요.'
      case 'CUSTOMER_CONFIRM_UNAVAILABLE':
        return '지금은 취소 확정을 받을 수 없어요. 잠시 뒤 다시 눌러 주세요.'
    }
  }

  if (action === 'cancel-request') {
    switch (code) {
      case 'UNIT_CHANGE_SHIPPED':
        return '업체가 이미 배송을 준비했거나 보냈어요. 받은 뒤 반품으로 문의해 주세요.'
      case 'UNIT_CHANGE_CONTRACT':
        return '업체와 계약이 맺어진 몫이에요. 씨마켓 «나의 거래 관리» 에서 계약 취소로 진행해 주세요.'
      case 'UNIT_CHANGE_REQUEST_EXISTS':
        return '이미 취소를 요청했어요. 씨마켓이 확인하고 있어요.'
      case 'UNIT_CHANGE_DECLINE_OPEN':
        return '업체가 이미 거절한 몫이에요. 화면을 새로 불러와 «취소 확정» 을 눌러 주세요.'
      case 'UNIT_CHANGE_OPEN_EXISTS':
        return '변경 제안이 와 있어요. 화면을 새로 불러와 제안을 «거절» 하면 이 몫이 취소돼요.'
      case 'UNIT_CHANGE_NOT_OPEN':
      case 'UNIT_CHANGE_ORDER_STATE':
        return '이미 취소됐거나 끝난 몫이에요. 화면을 새로 불러와 확인해 주세요.'
    }
    if (status === 400) return `사유를 ${CANCEL_REASON_MIN}자에서 ${CANCEL_REASON_MAX}자까지 적어 주세요.`
    if (status === 404) return NOT_FOUND
    if (status === 409) return '지금은 취소를 요청할 수 없는 몫이에요. 화면을 새로 불러와 확인해 주세요.'
    if (status === 422) return '이 주문은 몰에서 처리할 수 없어요. 씨마켓 «나의 거래 관리» 에서 확인해 주세요.'
    if (status === 503) return '지금은 받을 수 없어요. 잠시 뒤 다시 해 주세요.'
    return '요청이 전해졌는지 확인하지 못했어요. 화면을 새로 불러와 확인해 주세요.'
  }

  if (action === 'change-accept' || action === 'change-reject') {
    switch (code) {
      case 'UNIT_CHANGE_NOT_OPEN':
        return '이미 처리됐거나 거두어진 제안이에요. 화면을 새로 불러와 확인해 주세요.'
      case 'UNIT_CHANGE_POINT_SHORTAGE':
        return '포인트가 모자라요. 씨마켓에서 포인트를 충전한 뒤 다시 눌러 주세요.'
      case 'UNIT_CHANGE_SHIPPED':
        return '업체가 이미 물건을 보내 바꿀 수 없어요. 화면을 새로 불러와 확인해 주세요.'
      case 'UNIT_CHANGE_ORDER_STATE':
        return '주문이 이미 취소됐거나 끝나 바꿀 수 없어요.'
      case 'UNIT_CHANGE_RACE':
        return '같은 주문이 방금 바뀌었어요. 화면을 새로 불러와 확인한 뒤 다시 눌러 주세요.'
    }
    if (status === 404) return '주문이나 제안을 찾을 수 없어요. 화면을 새로 불러와 주세요.'
    if (status === 409) return '지금은 답할 수 없는 제안이에요. 화면을 새로 불러와 확인해 주세요.'
    if (status === 422) return '이 주문은 몰에서 처리할 수 없어요. 씨마켓 «나의 거래 관리» 에서 확인해 주세요.'
    if (status === 400) return '요청을 확인해 주세요.'
    if (status === 503) return '지금은 받을 수 없어요. 잠시 뒤 다시 해 주세요.'
    // 시간 초과(502·504)면 세모에서는 끝났을 수 있다 — 다시 누르기 전에 확인하게 한다
    return '답이 전해졌는지 확인하지 못했어요. 화면을 새로 불러와 확인해 주세요.'
  }

  if (action === 'payment-sent' || action === 'payment-undo') {
    switch (code) {
      case MALL_PAYMENT_ORDER_NOT_FOUND:
        return NOT_FOUND
      case MALL_PAYMENT_NOT_CONFIRMED:
        return '아직 구매확정 전이에요. 구매확정한 뒤에 «보냈어요» 를 눌러 주세요.'
      case MALL_PAYMENT_NOTHING_DUE:
        return '이 업체 몫은 취소됐거나 모두 반품돼 보낼 대금이 없어요. 화면을 새로 불러와 주세요.'
      case MALL_PAYMENT_NOT_DIRECT:
        return '이 주문은 업체 계좌로 바로 보내는 주문이 아니에요.'
      case MALL_PAYMENT_ALREADY_RECEIVED:
        return '업체가 이미 입금을 확인해 되돌릴 수 없어요. 잘못 보냈으면 업체에 알려 주세요.'
    }
  }

  if (status === 404) return NOT_FOUND
  if (status === 409) {
    if (action === 'confirm') return '지금은 구매확정할 수 없는 상태예요. 화면을 새로 불러와 확인해 주세요.'
    if (action === 'confirm-decline') return '지금은 취소 확정을 할 수 없는 상태예요. 화면을 새로 불러와 확인해 주세요.'
    if (action === 'payment-sent') {
      return '지금은 «보냈어요» 를 알릴 수 없어요(아직 구매확정 전이거나 보낼 대금이 없는 몫이에요). 화면을 새로 불러와 주세요.'
    }
    return '되돌릴 수 없어요 — 업체가 이미 입금을 확인했을 수 있어요. 화면을 새로 불러와 주세요.'
  }
  if (status === 422) {
    if (action === 'confirm-decline') return '이 주문은 몰에서 처리할 수 없어요. 씨마켓 «나의 거래 관리» 에서 확인해 주세요.'
    return action === 'confirm'
      ? '이 주문은 몰에서 구매확정을 받지 않아요. 씨마켓 «나의 거래 관리» 에서 확인해 주세요.'
      : '이 주문은 업체에 직접 대금을 보내는 주문이 아니에요.'
  }
  if (status === 400) {
    return action === 'payment-sent' ? `보낸 사람 이름을 확인해 주세요(${PAYER_NAME_MAX}자까지).` : '요청을 확인해 주세요.'
  }
  if (status === 503) return '지금은 받을 수 없어요. 잠시 뒤 다시 해 주세요.'
  if (action === 'confirm-decline') return '취소 확정을 하지 못했어요. 잠시 뒤 다시 눌러 주세요.'
  return action === 'confirm'
    ? '구매확정을 하지 못했어요. 잠시 뒤 다시 눌러 주세요.'
    : '대금 알림을 바꾸지 못했어요. 잠시 뒤 다시 해 주세요.'
}

/* ── 날짜 ────────────────────────────────────────────────────────────── */

/** «2026.12.21» — KST 날짜. 서버·브라우저가 같은 글자를 낸다(`formatKDateTime`). */
export function kstDate(iso: string): string {
  return formatKDateTime(iso).slice(0, 10)
}
