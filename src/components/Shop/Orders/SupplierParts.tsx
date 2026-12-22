'use client'

import { useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ExternalLink } from 'lucide-react'

import { confirmPart, markPaymentSent, undoPaymentSent } from '@/lib/order-part-actions'
import {
  confirmView,
  contractUrl,
  courierLabel,
  groupSupplierParts,
  isLivePart,
  kstDate,
  PAYER_NAME_MAX,
  partActionMessage,
  partStage,
  partStatusLabel,
  partSupplierLabel,
  paymentAmount,
  paymentView,
  refundLabel,
  shipmentStatusLabel,
  type PartAction,
  type PartGroup,
} from '@/lib/order-parts'
import type { DeclinedPart, OrderItem, OrderShipment, StorefrontOrder } from '@/lib/order-types'

const won = (n: number) => `${n.toLocaleString('ko-KR')}원`

/** 몫 상태 표 — 수락은 민트(좋은 상태), 거절은 빨강, 대기·취소는 회색. */
const STATUS_CHIP: Record<string, string> = {
  ACCEPTED: 'bg-highlight-soft text-highlight-strong',
  PENDING: 'bg-bg text-muted-strong',
  DECLINED: 'bg-[#FDECEC] text-[#B3261E]',
  CANCELED: 'bg-bg text-muted',
}

interface SupplierPartsProps {
  order: StorefrontOrder
  /** 주문 상세에서만 누르기(구매확정·«보냈어요»)를 연다. 방금 낸 영수증은 보기만. */
  actionable: boolean
}

/**
 * 주문 상세의 «업체별 주문» — 세모 `supplierParts`(data-47)를 업체 몫마다 한 칸으로 그린다(`order-parts.ts`).
 * 몫이 없는 주문(옛 세모)은 이 칸을 그리지 않는다 — 부르는 쪽(`OrderComplete`)이 오늘의 품목 목록을 그린다.
 */
export default function SupplierParts({ order, actionable }: SupplierPartsProps) {
  const view = groupSupplierParts(order)
  if (!view) return null

  const live = view.parts.filter(group => isLivePart(group.part)).length
  const dropped = view.parts.length - live

  return (
    <section aria-labelledby="supplier-parts-title" className="mt-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="supplier-parts-title" className="text-text text-base font-semibold">
          업체별 주문
        </h2>
        <p className="text-muted text-sm">
          업체 {live}곳{dropped > 0 ? ` · 거절·취소 ${dropped}곳` : ''}
        </p>
      </div>
      <p className="text-muted mt-1 text-sm leading-6">
        업체마다 따로 수락·출고하고, 도착한 업체 몫부터 구매확정할 수 있어요.
      </p>

      <ol className="mt-3 space-y-3">
        {view.parts.map(group => (
          <li key={group.part.unitId}>
            <PartCard order={order} group={group} actionable={actionable} />
          </li>
        ))}
      </ol>

      {view.unassignedItems.length > 0 && (
        <div className="border-border mt-3 rounded-2xl border p-4">
          <p className="text-text text-sm font-semibold">업체가 정해지지 않은 품목</p>
          <ItemList items={view.unassignedItems} />
        </div>
      )}
      {view.unassignedShipments.length > 0 && (
        <div className="bg-bg mt-3 rounded-xl px-3.5 py-3">
          <p className="text-muted text-xs font-medium">어느 업체 몫인지 표시되지 않은 배송</p>
          <ShipmentList shipments={view.unassignedShipments} />
        </div>
      )}
      <DeclinedPartsList parts={view.unmatchedDeclined} />
    </section>
  )
}

function PartCard({ order, group, actionable }: { order: StorefrontOrder; group: PartGroup; actionable: boolean }) {
  const router = useRouter()
  const [busy, setBusy] = useState<PartAction | null>(null)
  const [isRefreshing, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [payerName, setPayerName] = useState('')
  // 두 번 눌러도 요청은 한 번 — 상태 갱신이 그려지기 전의 두 번째 클릭을 막는다(세모도 멱등이다).
  const inFlight = useRef(false)

  const { part } = group
  const live = isLivePart(part)
  const confirm = confirmView(part, order.status)
  // 대금 칸은 세모가 실었을 때만 — 거절·취소된 몫도 이미 오간 기록(SENT·RECEIVED)은 세모가 남겨 보낸다
  const payment = part.payment ? paymentView(part.payment) : null
  const toSend = paymentAmount(part)
  const contract = contractUrl(part.contract)
  const locked = busy !== null || isRefreshing

  const run = async (action: PartAction, call: () => Promise<unknown>) => {
    if (inFlight.current || locked) return
    inFlight.current = true
    setError(null)
    setBusy(action)
    try {
      await call()
      // 서버 컴포넌트를 다시 그린다 — 확정일·대금 단계·계좌가 한 건 조회 값으로 갱신된다.
      startTransition(() => router.refresh())
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : partActionMessage(action, 500, null))
    } finally {
      inFlight.current = false
      setBusy(null)
    }
  }

  return (
    <article
      aria-label={`${partSupplierLabel(order, part)} ${part.supplierOrderNo}`}
      className={`rounded-2xl p-4 sm:p-5 ${live ? 'border-border border bg-white' : 'bg-bg'}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`text-base font-semibold break-keep ${live ? 'text-text' : 'text-muted-strong'}`}>
            {partSupplierLabel(order, part)}
          </p>
          <p className="text-muted mt-0.5 font-mono text-xs break-all">{part.supplierOrderNo}</p>
        </div>
        <span
          className={`shrink-0 rounded-full px-3 py-1 text-sm font-semibold ${STATUS_CHIP[part.status] ?? 'bg-bg text-muted-strong'}`}
        >
          {partStatusLabel(part.status)}
        </span>
      </div>

      {live ? (
        <p className="text-muted-strong mt-2 text-sm">{partStage(group)}</p>
      ) : (
        <DeclinedNote status={part.status} declined={group.declined} />
      )}

      {/* 거절된 몫의 품목은 `items` 에서 빠지고 거절 정보가 싣는다. 취소된 몫은 세모가 품목을 남겼으면 그것을 보인다 */}
      {live || group.declinedItems.length === 0 ? (
        <ItemList items={group.items} />
      ) : (
        <DeclinedItemList items={group.declinedItems} />
      )}

      <div
        className={`mt-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-t border-dashed pt-3 text-sm ${live ? 'border-bg' : 'border-border'}`}
      >
        <span className="text-muted">{live ? '이 업체 몫 금액' : '빠진 금액'}</span>
        <span>
          <strong className={`font-semibold ${live ? 'text-text' : 'text-muted line-through'}`}>{won(part.amount)}</strong>
          <span className="text-muted ml-1 text-xs">부가세·배송비 포함</span>
        </span>
      </div>

      {live && group.shipments !== null && (
        <div className="bg-bg mt-3 rounded-xl px-3.5 py-3">
          <p className="text-muted text-xs font-medium">배송</p>
          {group.shipments.length > 0 ? (
            <ShipmentList shipments={group.shipments} />
          ) : (
            <p className="text-muted-strong mt-1 text-sm">아직 출고 전이에요</p>
          )}
        </div>
      )}

      {confirm.kind === 'done' && (
        <p className="text-highlight-strong mt-3 text-sm font-semibold">
          구매확정{confirm.date ? ` ${confirm.date}` : ''}
        </p>
      )}
      {confirm.kind === 'button' && actionable && (
        <div className="mt-3 flex flex-wrap items-start gap-x-3 gap-y-2">
          <button
            type="button"
            onClick={() => run('confirm', () => confirmPart(order.orderNo, part.unitId))}
            disabled={!confirm.enabled || locked}
            className="bg-primary hover:bg-primary-dark disabled:bg-bg-secondary disabled:text-muted min-h-11 cursor-pointer rounded-full px-5 text-sm font-semibold text-white transition-colors disabled:cursor-not-allowed"
          >
            {busy === 'confirm' || (isRefreshing && confirm.enabled) ? '구매확정하는 중…' : '구매확정'}
          </button>
          {/* 단추 옆 두 줄(대표 12-21) — 7일 자동 확정 · 문제 있으면 누르지 말고 문의 */}
          <ul className="text-muted min-w-0 flex-1 basis-48 space-y-0.5 text-xs leading-5">
            {confirm.notes.map(note => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      )}

      {payment && (
        <div className="border-border mt-3 rounded-xl border px-3.5 py-3">
          <p className="text-muted text-xs font-medium">대금 · 업체에 직접 보내요</p>
          <p className="text-text mt-1 text-sm font-semibold">{payment.title}</p>
          {payment.detail && <p className="text-muted mt-0.5 text-xs leading-5">{payment.detail}</p>}

          {payment.showAccount && (
            <div className="mt-2.5">
              {payment.accountMissing ? (
                <p className="rounded-lg bg-[#FDECEC] px-3 py-2 text-sm leading-5 text-[#B3261E]">
                  업체가 계좌를 아직 등록하지 않았어요
                </p>
              ) : part.payment?.account ? (
                <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
                  <dt className="text-muted">은행</dt>
                  <dd className="text-text">{part.payment.account.bankName}</dd>
                  <dt className="text-muted">계좌번호</dt>
                  <dd className="text-text font-mono break-all select-all">{part.payment.account.accountNumber}</dd>
                  {part.payment.account.holder && (
                    <>
                      <dt className="text-muted">예금주</dt>
                      <dd className="text-text break-keep">{part.payment.account.holder}</dd>
                    </>
                  )}
                </dl>
              ) : null}
              <p className="mt-2 text-sm">
                <span className="text-muted">보낼 금액 </span>
                <strong className="text-text font-semibold">{won(toSend)}</strong>
                {toSend !== part.amount && (
                  <span className="text-muted ml-1 text-xs">반품이 끝난 품목은 뺀 금액이에요</span>
                )}
              </p>
            </div>
          )}

          {payment.canSend && actionable && (
            <form
              className="mt-3 flex flex-wrap items-end gap-2"
              onSubmit={event => {
                event.preventDefault()
                void run('payment-sent', () => markPaymentSent(order.orderNo, part.unitId, payerName))
              }}
            >
              <label className="min-w-0 flex-1 basis-44 text-xs">
                <span className="text-muted">보낸 사람 이름 (선택)</span>
                <input
                  type="text"
                  value={payerName}
                  onChange={event => setPayerName(event.target.value)}
                  maxLength={PAYER_NAME_MAX}
                  placeholder="예: 재무팀 홍길동"
                  className="border-border text-text mt-1 block min-h-11 w-full rounded-control border bg-white px-3 text-sm"
                />
              </label>
              <button
                type="submit"
                disabled={locked}
                className="bg-primary hover:bg-primary-dark min-h-11 cursor-pointer rounded-full px-5 text-sm font-semibold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy === 'payment-sent' ? '알리는 중…' : '보냈어요'}
              </button>
            </form>
          )}

          {payment.canUndo && actionable && (
            <button
              type="button"
              onClick={() => run('payment-undo', () => undoPaymentSent(order.orderNo, part.unitId))}
              disabled={locked}
              className="text-muted-strong bg-bg hover:bg-bg-secondary mt-3 min-h-11 cursor-pointer rounded-full px-4 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy === 'payment-undo' ? '되돌리는 중…' : '되돌리기'}
            </button>
          )}
        </div>
      )}

      {contract && (
        <a
          href={contract}
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-semibold underline-offset-2 hover:underline"
        >
          씨마켓에서 계약 보기
          <ExternalLink size={14} strokeWidth={2} aria-hidden="true" />
        </a>
      )}

      {error && (
        <p role="alert" className="mt-3 rounded-lg bg-[#FDECEC] px-3 py-2 text-sm leading-5 text-[#B3261E]">
          {error}
        </p>
      )}
    </article>
  )
}

function ItemList({ items }: { items: OrderItem[] }) {
  if (items.length === 0) return null
  return (
    <ul className="divide-bg mt-2 divide-y divide-dashed">
      {items.map(item => (
        <li key={item.seq} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 py-2.5 text-sm">
          <div className="min-w-0">
            <p className="text-text truncate font-medium">{item.name}</p>
            <p className="text-muted mt-0.5 text-xs leading-5">
              {[item.spec, item.unit].filter(Boolean).join(' · ')}
              {item.spec || item.unit ? ' · ' : ''}
              {won(item.unitPrice)}
              {item.taxFree ? '(면세)' : item.priceIncludesVat ? '(부가세 포함)' : '(부가세 별도)'} × {item.quantity}개
            </p>
          </div>
          <strong className="text-text self-end font-semibold">{won(item.unitPrice * item.quantity)}</strong>
        </li>
      ))}
    </ul>
  )
}

function DeclinedItemList({ items }: { items: DeclinedPart['items'] }) {
  if (items.length === 0) return null
  return (
    <ul className="mt-2 space-y-1 text-sm">
      {items.map((item, index) => (
        <li key={`${item.name}-${index}`} className="text-muted-strong grid grid-cols-[minmax(0,1fr)_auto] gap-x-3">
          <span className="truncate">{item.name}</span>
          <span className="text-muted">× {item.quantity}개</span>
        </li>
      ))}
    </ul>
  )
}

function DeclinedNote({ status, declined }: { status: string; declined: DeclinedPart | null }) {
  if (status === 'CANCELED') {
    return <p className="text-muted-strong mt-2 text-sm">이 업체 몫은 취소됐어요. 주문 합계에서 빠졌어요.</p>
  }
  return (
    <div className="mt-2 text-sm leading-6">
      <p className="text-muted-strong">
        업체가 이 몫을 거절해 주문에서 빠졌어요{declined?.declinedAt ? ` (${kstDate(declined.declinedAt)})` : ''}.
      </p>
      {declined?.reason && <p className="text-muted">사유: {declined.reason}</p>}
      {declined && <p className="text-text font-medium">{refundLabel(declined.refundStatus)}</p>}
    </div>
  )
}

/** 송장 목록 — 택배사 · 송장번호 · 상태. 직접 배송은 번호가 없을 수 있다. */
export function ShipmentList({ shipments }: { shipments: OrderShipment[] }) {
  return (
    <ul className="mt-1 space-y-1.5">
      {shipments.map(shipment => (
        <li key={shipment.id} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm">
          <span className="text-text font-medium">{courierLabel(shipment)}</span>
          {shipment.trackingNo && (
            <span className="text-text font-mono break-all select-all">{shipment.trackingNo}</span>
          )}
          <span className="text-muted text-xs">
            {shipmentStatusLabel(shipment.status)}
            {shipment.deliveredAt ? ` · ${kstDate(shipment.deliveredAt)}` : ''}
          </span>
        </li>
      ))}
    </ul>
  )
}

/** 몫이 없는 주문(옛 세모)에도 세모가 싣는 거절된 몫 — 사유·환불 상태·품목(세모 #2224). */
export function DeclinedPartsList({ parts }: { parts: DeclinedPart[] }) {
  if (parts.length === 0) return null
  return (
    <div className="mt-6">
      <h2 className="text-text text-base font-semibold">업체가 거절해 빠진 몫</h2>
      <ol className="mt-2 space-y-3">
        {parts.map(part => (
          <li key={part.supplierOrderNo} className="bg-bg rounded-2xl p-4">
            <div className="flex items-start justify-between gap-3">
              <p className="text-muted font-mono text-xs break-all">{part.supplierOrderNo}</p>
              <span className={`shrink-0 rounded-full px-3 py-1 text-sm font-semibold ${STATUS_CHIP.DECLINED}`}>
                {partStatusLabel('DECLINED')}
              </span>
            </div>
            <DeclinedNote status="DECLINED" declined={part} />
            <DeclinedItemList items={part.items} />
            <p className="border-border mt-3 border-t border-dashed pt-3 text-sm">
              <span className="text-muted">빠진 금액 </span>
              <strong className="text-muted font-semibold line-through">{won(part.amount)}</strong>
              <span className="text-muted ml-1 text-xs">부가세·배송비 포함</span>
            </p>
          </li>
        ))}
      </ol>
    </div>
  )
}
