'use client'

import { useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ExternalLink } from 'lucide-react'

import {
  answerChange,
  confirmDeclinePart,
  confirmPart,
  markPaymentSent,
  requestPartCancel,
  undoPaymentSent,
} from '@/lib/order-part-actions'
import {
  CANCEL_REASON_MAX,
  CANCEL_REASON_MIN,
  canRequestCancel,
  changeDelta,
  confirmEffect,
  confirmView,
  contractUrl,
  courierLabel,
  declineDueDay,
  groupSupplierParts,
  isChangePending,
  isDeclinePending,
  isLivePart,
  isReplacedPart,
  kstDate,
  PAYER_NAME_MAX,
  partActionMessage,
  partStage,
  partStatusLabel,
  partStatusText,
  partSupplierLabel,
  partAnchor,
  paymentAmount,
  paymentView,
  refundLabel,
  shipmentStatusLabel,
  type PartAction,
  type PartGroup,
} from '@/lib/order-parts'
import {
  CANCELABLE_STATUSES,
  type DeclinedPart,
  type OrderItem,
  type OrderShipment,
  type PartChange,
  type StorefrontOrder,
} from '@/lib/order-types'

const won = (n: number) => `${n.toLocaleString('ko-KR')}원`

/** 거절 · 확정 대기 — 아직 취소 전이라 빨강이 아닌 주황(손님이 확인할 차례). */
const DECLINE_PENDING_CHIP = 'bg-[#FFF1DC] text-[#8A4B00]'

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
  const replaced = view.parts.filter(group => isReplacedPart(group.part)).length
  const dropped = view.parts.length - live - replaced
  const changing = view.parts.filter(group => isChangePending(group.part)).length
  const pending = view.parts.filter(group => !isChangePending(group.part) && isDeclinePending(group.part)).length

  return (
    <section aria-labelledby="supplier-parts-title" className="mt-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="supplier-parts-title" className="text-text text-base font-semibold">
          업체별 주문
        </h2>
        <p className="text-muted text-sm">
          업체 {live}곳{changing > 0 ? ` · 변경 제안 ${changing}곳` : ''}
          {pending > 0 ? ` · 거절 확정 대기 ${pending}곳` : ''}
          {replaced > 0 ? ` · 바뀐 업체 ${replaced}곳` : ''}
          {dropped > 0 ? ` · 거절·취소 ${dropped}곳` : ''}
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
  /** 구매확정을 한 번 더 묻는 중인가 — 되돌릴 수 없어 받은 품목과 보낼 금액을 보이고 묻는다(대표 12-24) */
  const [askingConfirm, setAskingConfirm] = useState(false)
  // 두 번 눌러도 요청은 한 번 — 상태 갱신이 그려지기 전의 두 번째 클릭을 막는다(세모도 멱등이다).
  const inFlight = useRef(false)

  const { part } = group
  const live = isLivePart(part)
  const replacedBy = isReplacedPart(part) ? (part.replacedBy ?? null) : null
  const change = isChangePending(part) ? (part.change ?? null) : null
  // 제안이 열려 있으면 그 답이 먼저다 — 거절 칸은 겹쳐 보이지 않는다
  const declinePending = !change && isDeclinePending(part)
  // 답·확정을 기다리는 몫은 배송·구매확정·대금 칸을 감춘다
  const waiting = Boolean(change) || declinePending
  const confirm = confirmView(part, order.status)
  // 대금 칸은 세모가 실었을 때만 — 거절·취소된 몫도 이미 오간 기록(SENT·RECEIVED)은 세모가 남겨 보낸다
  // 거절 · 확정 대기 몫은 대금 칸을 감춘다 — 곧 빠질 몫에 «보낼 차례» 를 말하지 않는다
  const payment = part.payment && !waiting ? paymentView(part.payment) : null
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
      id={partAnchor(part.unitId)}
      aria-label={`${partSupplierLabel(order, part)} ${part.supplierOrderNo}`}
      className={`scroll-mt-24 rounded-2xl p-4 sm:p-5 ${live ? 'border-border border bg-white' : 'bg-bg'}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`text-base font-semibold break-keep ${live ? 'text-text' : 'text-muted-strong'}`}>
            {partSupplierLabel(order, part)}
          </p>
          <p className="text-muted mt-0.5 font-mono text-xs break-all">{part.supplierOrderNo}</p>
        </div>
        <span
          className={`shrink-0 rounded-full px-3 py-1 text-sm font-semibold ${waiting ? DECLINE_PENDING_CHIP : (STATUS_CHIP[part.status] ?? 'bg-bg text-muted-strong')}`}
        >
          {partStatusText(part)}
        </span>
      </div>

      {change ? (
        <ChangeBox
          key={change.changeId}
          order={order}
          group={group}
          change={change}
          actionable={actionable}
          busy={busy}
          locked={locked}
          onAnswer={answer =>
            run(answer === 'accept' ? 'change-accept' : 'change-reject', () =>
              answerChange(order.orderNo, change.changeId, answer),
            )
          }
        />
      ) : declinePending ? (
        <DeclinePendingBox
          order={order}
          group={group}
          actionable={actionable}
          busy={busy === 'confirm-decline'}
          locked={locked}
          onConfirm={() => run('confirm-decline', () => confirmDeclinePart(order.orderNo, part.unitId))}
        />
      ) : live ? (
        <p className="text-muted-strong mt-2 text-sm">{partStage(group)}</p>
      ) : replacedBy ? (
        <p className="text-muted-strong mt-2 text-sm leading-6">
          이 업체 대신 {replacedBy.supplierName ? `${replacedBy.supplierName} ` : ''}
          <span className="font-mono text-xs break-all">({replacedBy.supplierOrderNo})</span> 몫으로 바뀌었어요.
        </p>
      ) : (
        <DeclinedNote status={part.status} declined={group.declined} />
      )}

      {change && <p className="text-muted mt-3 text-xs font-medium">지금 주문한 상품</p>}
      {/* 거절된 몫의 품목은 `items` 에서 빠지고 거절 정보가 싣는다. 취소된 몫은 세모가 품목을 남겼으면 그것을 보인다 */}
      {live || group.declinedItems.length === 0 ? (
        <ItemList items={group.items} />
      ) : (
        <DeclinedItemList items={group.declinedItems} />
      )}

      {/* 다른 업체로 바뀐 몫의 금액은 이어받은 몫에 있다 — «빠진 금액 0원» 은 헷갈린다 */}
      {!replacedBy && (
        <div
          className={`mt-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-t border-dashed pt-3 text-sm ${live ? 'border-bg' : 'border-border'}`}
        >
          <span className="text-muted">{live ? '이 업체 몫 금액' : '빠진 금액'}</span>
          <span>
            <strong className={`font-semibold ${live ? 'text-text' : 'text-muted line-through'}`}>{won(part.amount)}</strong>
            <span className="text-muted ml-1 text-xs">부가세·배송비 포함</span>
          </span>
        </div>
      )}

      {live && !waiting && group.shipments !== null && (
        <div className="bg-bg mt-3 rounded-xl px-3.5 py-3">
          <p className="text-muted text-xs font-medium">배송</p>
          {group.shipments.length > 0 ? (
            <ShipmentList shipments={group.shipments} />
          ) : (
            <p className="text-muted-strong mt-1 text-sm">아직 출고 전이에요</p>
          )}
        </div>
      )}

      {live && !waiting && part.cancelRequest && (
        <div className="mt-3 rounded-xl bg-[#FFF8EC] px-3.5 py-3 text-sm leading-6">
          <p className="text-text font-semibold">
            {part.cancelRequest.status === 'REQUESTED'
              ? '취소를 요청했어요 · 씨마켓이 확인하고 있어요'
              : '취소 요청이 받아들여지지 않았어요'}
          </p>
          <p className="text-muted-strong">
            {part.cancelRequest.status === 'REQUESTED'
              ? '승인되면 이 업체 몫만 취소돼요. 그 전에 업체가 물건을 보내면 취소되지 않을 수 있어요.'
              : '이 업체 몫은 그대로 진행돼요. 필요하면 다시 요청할 수 있어요.'}
          </p>
          <p className="text-muted">
            보낸 사유: {part.cancelRequest.reason} ({kstDate(part.cancelRequest.requestedAt)})
          </p>
        </div>
      )}

      {confirm.kind === 'done' && (
        <p className="text-highlight-strong mt-3 text-sm font-semibold">
          구매확정{confirm.date ? ` ${confirm.date}` : ''}
        </p>
      )}
      {confirm.kind === 'button' && confirm.enabled && !change && actionable && askingConfirm && (
        <div
          role="alertdialog"
          aria-label={`${partSupplierLabel(order, part)} 구매확정 확인`}
          className="border-border mt-3 rounded-xl border px-3.5 py-3 text-sm leading-6"
        >
          <p className="text-text font-semibold break-keep">{partSupplierLabel(order, part)} 물건을 모두 받으셨나요?</p>
          <ul className="text-muted-strong mt-1">
            {group.items.map((item, index) => (
              <li key={`${item.name}-${index}`} className="break-keep">
                {item.name} × {item.quantity.toLocaleString('ko-KR')}
              </li>
            ))}
          </ul>
          <p className="text-text mt-1 font-medium break-keep">{confirmEffect(order.route === 'DIRECT', toSend)}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              autoFocus
              onClick={() => setAskingConfirm(false)}
              disabled={locked}
              className="text-text bg-bg hover:bg-bg-secondary min-h-11 cursor-pointer rounded-full px-5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60"
            >
              아직이에요
            </button>
            <button
              type="button"
              onClick={() =>
                run('confirm', () => confirmPart(order.orderNo, part.unitId)).finally(() => setAskingConfirm(false))
              }
              disabled={locked}
              className="bg-primary hover:bg-primary-dark min-h-11 cursor-pointer rounded-full px-5 text-sm font-semibold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-60"
            >
              {locked ? '구매확정하는 중…' : '네, 구매확정합니다'}
            </button>
          </div>
        </div>
      )}
      {confirm.kind === 'button' && !change && actionable && !(askingConfirm && confirm.enabled) && (
        <div className="mt-3 flex flex-wrap items-start gap-x-3 gap-y-2">
          <button
            type="button"
            onClick={() => setAskingConfirm(true)}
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

      {/* 업체가 하나뿐이고 아직 바로 취소할 수 있는 주문은 위의 «주문 취소» 가 빠르다 — 요청 단추를 겹쳐 두지 않는다 */}
      {actionable &&
        canRequestCancel(order, part) &&
        ((order.supplierParts ?? []).filter(isLivePart).length > 1 || !CANCELABLE_STATUSES.includes(order.status)) && (
          <CancelRequestForm
            busy={busy === 'cancel-request'}
            locked={locked}
            onSend={reason => run('cancel-request', () => requestPartCancel(order.orderNo, part.unitId, reason))}
          />
        )}

      {error && (
        <p role="alert" className="mt-3 rounded-lg bg-[#FDECEC] px-3 py-2 text-sm leading-5 text-[#B3261E]">
          {error}
        </p>
      )}
    </article>
  )
}

/**
 * 업체가 거절해 확정을 기다리는 몫(세모 #2247, 대표 12-22) — 사유 · 확정하면 어떻게 되나 · 자동 확정 날 · «취소 확정».
 * 확정하지 않아도 기한이 지나면 세모가 취소한다. 그 전에 업체가 거절을 회수하면 이 칸은 사라지고 배송이 이어진다.
 */
function DeclinePendingBox({
  order,
  group,
  actionable,
  busy,
  locked,
  onConfirm,
}: {
  order: StorefrontOrder
  group: PartGroup
  actionable: boolean
  busy: boolean
  locked: boolean
  onConfirm: () => void
}) {
  const request = group.part.declineRequest
  if (!request) return null
  const due = declineDueDay(request.dueAt)
  // 이 몫을 빼고 살아 있는 몫이 없으면 확정이 곧 주문 취소다(세모가 마지막 몫이면 주문을 취소한다)
  const last = !(order.supplierParts ?? []).some(part => part.unitId !== group.part.unitId && isLivePart(part))
  const direct = order.route === 'DIRECT'
  const effect = last
    ? direct
      ? '남은 업체가 없어 확정하면 주문이 취소돼요. 대금은 보내지 않아도 돼요.'
      : '남은 업체가 없어 확정하면 주문이 취소되고 결제한 금액이 환불돼요.'
    : direct
      ? '확정하면 이 업체 몫만 주문에서 빠져요. 이 몫의 대금은 보내지 않아도 돼요. 다른 업체 물건은 그대로 와요.'
      : '확정하면 이 업체 몫만 취소되고 그 금액이 환불돼요. 다른 업체 물건은 그대로 와요.'

  return (
    <div className="mt-3 rounded-xl bg-[#FFF8EC] px-3.5 py-3 text-sm leading-6">
      <p className="text-text font-semibold">
        업체가 이 몫을 거절했어요{request.requestedAt ? ` (${kstDate(request.requestedAt)})` : ''}
      </p>
      {request.reason && <p className="text-muted-strong">사유: {request.reason}</p>}
      <p className="text-muted-strong mt-1">{effect}</p>
      {due && <p className="text-text mt-1 font-medium">{due}까지 확정하지 않으면 자동으로 취소됩니다.</p>}
      {actionable && (
        <button
          type="button"
          onClick={onConfirm}
          disabled={locked}
          className="bg-primary hover:bg-primary-dark mt-3 min-h-11 cursor-pointer rounded-full px-5 text-sm font-semibold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy ? '취소 확정하는 중…' : '취소 확정'}
        </button>
      )}
    </div>
  )
}

/**
 * 씨마켓이 낸 대체 제안(세모 #2250, 대표 12-22) — 왜 · 무엇이 어떻게 바뀌나 · 금액 전후 · 기한 · «동의»/«거절».
 * 둘 다 되돌릴 수 없어 한 번 더 묻는다. 기한까지 답하지 않으면 세모가 그 몫을 취소한다.
 */
function ChangeBox({
  order,
  group,
  change,
  actionable,
  busy,
  locked,
  onAnswer,
}: {
  order: StorefrontOrder
  group: PartGroup
  change: PartChange
  actionable: boolean
  busy: PartAction | null
  locked: boolean
  onAnswer: (answer: 'accept' | 'reject') => void
}) {
  const [asking, setAsking] = useState<'accept' | 'reject' | null>(null)
  const due = declineDueDay(change.respondDueAt)
  const delta = changeDelta(change)
  const last = !(order.supplierParts ?? []).some(part => part.unitId !== group.part.unitId && isLivePart(part))
  const direct = order.route === 'DIRECT'
  const canceled = last ? '주문이 취소돼요' : '이 업체 몫만 취소돼요'
  const rejectEffect = `거절하면 ${canceled}. ${direct ? '이 몫의 대금은 보내지 않아도 돼요.' : '결제한 금액은 돌려드려요.'}`
  const money =
    delta === 0
      ? '금액은 그대로예요.'
      : direct
        ? `업체에 보낼 금액이 ${won(Math.abs(delta))} ${delta > 0 ? '늘어요' : '줄어요'}.`
        : delta > 0
          ? `포인트에서 ${won(delta)}을 더 빼요.`
          : `${won(-delta)}을 돌려드려요.`

  return (
    <div className="mt-3 rounded-xl bg-[#FFF8EC] px-3.5 py-3 text-sm leading-6">
      <p className="text-text font-semibold">
        {change.kind === 'SUPPLIER' ? '같은 상품을 다른 업체가 보내 드리려 해요' : '다른 상품으로 바꿔 보내 드리려 해요'}
      </p>
      {change.reason && <p className="text-muted-strong">사유: {change.reason}</p>}

      <div className="mt-2 rounded-lg bg-white px-3 py-2.5">
        <p className="text-muted text-xs font-medium">
          바뀐 뒤{change.toSupplierName ? ` · ${change.toSupplierName}` : ''}
        </p>
        <ul className="mt-1 space-y-1">
          {change.lines.map((row, index) => (
            <li key={`${row.name}-${index}`} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3">
              <span className="min-w-0">
                <span className="text-text block font-medium break-keep">{row.name}</span>
                {(row.spec || row.unit) && (
                  <span className="text-muted block text-xs">{[row.spec, row.unit].filter(Boolean).join(' · ')}</span>
                )}
              </span>
              <span className="text-muted-strong">× {row.quantity}개</span>
            </li>
          ))}
        </ul>
        <p className="border-bg mt-2 border-t border-dashed pt-2">
          <span className="text-muted">이 업체 몫 금액 </span>
          <span className="text-muted-strong">{won(change.amountBefore)}</span>
          <span className="text-muted"> → </span>
          <strong className="text-text font-semibold">{won(change.amountAfter)}</strong>
          <span className="text-muted ml-1 text-xs">부가세·배송비 포함</span>
        </p>
      </div>

      <p className="text-muted-strong mt-2">
        동의하면 위 내용으로 바뀌고, {money} {rejectEffect}
      </p>
      {due && <p className="text-text mt-1 font-medium">{due}까지 답하지 않으면 {last ? '주문이' : '이 업체 몫이'} 자동으로 취소됩니다.</p>}

      {actionable &&
        (asking ? (
          <div role="group" aria-label="한 번 더 확인" className="border-border mt-3 rounded-xl border bg-white p-3">
            <p className="text-text font-medium">
              {asking === 'accept'
                ? `${won(change.amountAfter)}으로 바꿀까요? 되돌릴 수 없어요.`
                : `제안을 거절하면 ${canceled}. 거절할까요? 되돌릴 수 없어요.`}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onAnswer(asking)}
                disabled={locked}
                className="bg-primary hover:bg-primary-dark min-h-11 cursor-pointer rounded-full px-5 text-sm font-semibold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy ? '보내는 중…' : asking === 'accept' ? '네, 동의할게요' : '네, 거절할게요'}
              </button>
              <button
                type="button"
                onClick={() => setAsking(null)}
                disabled={locked}
                className="text-muted-strong bg-bg hover:bg-bg-secondary min-h-11 cursor-pointer rounded-full px-5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60"
              >
                다시 볼게요
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setAsking('accept')}
              disabled={locked}
              className="bg-primary hover:bg-primary-dark min-h-11 cursor-pointer rounded-full px-6 text-sm font-semibold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-60"
            >
              동의
            </button>
            <button
              type="button"
              onClick={() => setAsking('reject')}
              disabled={locked}
              className="border-border text-text hover:bg-bg min-h-11 cursor-pointer rounded-full border bg-white px-6 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60"
            >
              거절
            </button>
          </div>
        ))}
    </div>
  )
}

/** «이 업체 몫 취소 요청»(세모 #2253) — 사유를 적어 보낸다. 씨마켓 관리자가 승인해야 취소되고, 보낸 뒤에는 요청 상태가 위에 보인다. */
function CancelRequestForm({
  busy,
  locked,
  onSend,
}: {
  busy: boolean
  locked: boolean
  onSend: (reason: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const ready = reason.trim().length >= CANCEL_REASON_MIN

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={locked}
        className="text-muted-strong mt-2 min-h-11 cursor-pointer text-sm font-medium underline underline-offset-4 disabled:cursor-not-allowed disabled:opacity-60"
      >
        이 업체 몫 취소 요청
      </button>
    )
  }

  return (
    <form
      className="border-border mt-3 rounded-xl border px-3.5 py-3"
      onSubmit={event => {
        event.preventDefault()
        if (ready) onSend(reason.trim())
      }}
    >
      <label className="text-sm">
        <span className="text-text font-semibold">취소하려는 사유</span>
        <textarea
          value={reason}
          onChange={event => setReason(event.target.value)}
          maxLength={CANCEL_REASON_MAX}
          rows={2}
          placeholder="예: 수량을 잘못 주문했어요"
          className="border-border text-text mt-1.5 block w-full rounded-control border bg-white px-3 py-2 text-sm"
        />
      </label>
      <p className="text-muted mt-1.5 text-xs leading-5">씨마켓이 확인하고 승인하면 이 업체 몫만 취소돼요. 다른 업체 물건은 그대로 와요.</p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={!ready || locked}
          className="bg-primary hover:bg-primary-dark disabled:bg-bg-secondary disabled:text-muted min-h-11 cursor-pointer rounded-full px-5 text-sm font-semibold text-white transition-colors disabled:cursor-not-allowed"
        >
          {busy ? '보내는 중…' : '취소 요청 보내기'}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          disabled={locked}
          className="text-muted-strong bg-bg hover:bg-bg-secondary min-h-11 cursor-pointer rounded-full px-5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60"
        >
          닫기
        </button>
      </div>
    </form>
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
