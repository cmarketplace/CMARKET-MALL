'use client'

import Link from 'next/link'
import { Check } from 'lucide-react'

import { amountRows, onlyTaxFree, type AmountRowKey } from '@/lib/cart-amounts'
import { hasSupplierParts, orderDisplay, ORDER_TONE_CHIP, partAnchor, partToAnswer } from '@/lib/order-parts'
import { ORDER_PROGRESS_STEPS, orderProgressStep } from '@/lib/order-progress'
import {
  CANCELABLE_STATUSES,
  DEAL_TYPE_LABEL,
  isPrepaid,
  ORDER_ROUTE_LABEL,
  PAYMENT_METHOD_LABEL,
  routeSummary,
  type StorefrontOrder,
} from '@/lib/order-types'
import CancelOrderButton from '../Orders/CancelOrderButton'
import SupplierParts, { DeclinedPartsList, ShipmentList } from '../Orders/SupplierParts'
import ShopNav from '../ShopNav'

const AMOUNT_ROW_LABEL: Record<AmountRowKey, string> = { supply: '공급가액', vat: '부가세', shipping: '배송비' }

interface OrderCompleteProps {
  /** 서버에서 포맷해 내려준 주문 일시. 클라이언트에서 만들면 하이드레이션이 깨진다. */
  orderedAt: string
  /**
   * 서버가 확정한 주문 — **영수증의 정본**.
   *
   * 장바구니 화면 값을 다시 그리지 않는다. 세모 연동 후에는 단가가 카탈로그에서
   * 재확정되어 화면과 다를 수 있고, 그때 화면 값을 보여 주면 실제 청구액과 다른
   * 종이가 나간다. 새로고침해도 남는 것도 이 경로뿐이다.
   *
   * 주문을 못 불러온 화면(없음·조회 실패)은 `OrderUnavailable.tsx` 가 그린다. 방금 낸 주문의 장바구니
   * 정리는 `OrderCompleteLoader.tsx` 가 한다 — 조회가 실패해도 정리되어야 해서 여기 두지 않는다.
   */
  order: StorefrontOrder
  /**
   * complete = 방금 낸 주문(결제 화면에서 넘어옴) · detail = 주문 내역에서 연 «주문 상세».
   * 몸통(경로·품목·금액·배송지)은 같고 머리말·취소 단추·아래 단추만 다르다.
   */
  variant?: 'complete' | 'detail'
}

export default function OrderComplete({ orderedAt, order, variant = 'complete' }: OrderCompleteProps) {
  const isDetail = variant === 'detail'
  const isCanceled = order.status === 'CANCELED'
  // 목록과 같은 글자 — 직접 구매는 업체가 모두 입금을 확인해야 «거래 완료»(`order-parts.ts`)
  const display = orderDisplay(order)
  const statusLabel = display.label
  const statusHint = display.hint
  // 세모가 업체 몫을 실었으면 품목을 업체마다 묶어 그린다. 없으면(옛 세모) 오늘의 품목 목록 그대로
  const parts = hasSupplierParts(order)
  const summary = routeSummary(order.route, order.supplierCount, order.paymentMethod)
  const prepaid = isPrepaid(order.paymentMethod)
  const agency = order.dealType === 'CMARKET_AGENCY'
  const progress = isCanceled ? null : orderProgressStep(order.status)
  // 취소는 주문 내역과 같은 규칙 — 접수·공급사 수락 대기까지. 방금 낸 영수증에서는 권하지 않는다.
  const cancelable = isDetail && CANCELABLE_STATUSES.includes(order.status)

  // 업체 거절·변경 제안에 답할 차례면 맨 위 단추는 그 업체 칸으로 보내고, 전체 취소는 업체 칸들 아래로 내린다
  const toAnswer = isDetail && !isCanceled ? partToAnswer(order) : null

  return (
    <main className="bg-white">
      <ShopNav showBack />

      <div className="container-shop py-10 lg:py-14">
        <div className="mx-auto w-full max-w-xl">
          {isDetail ? (
            <div>
              <h1 className="text-text text-2xl font-semibold">주문 상세</h1>
              <p className="text-muted mt-0.5 text-sm">주문일 {orderedAt}</p>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <span className="bg-primary flex h-10 w-10 items-center justify-center rounded-full text-white">
                <Check size={22} strokeWidth={2.4} aria-hidden="true" />
              </span>
              <div>
                <h1 className="text-text text-2xl font-semibold">
                  {isCanceled ? '취소된 주문입니다' : prepaid ? '결제와 주문 접수가 끝났습니다' : '주문이 접수되었습니다'}
                </h1>
                <p className="text-muted mt-0.5 text-sm">{orderedAt}</p>
              </div>
            </div>
          )}

          {/* 주문번호·상태 — 문의할 때 담당자가 부르는 값이라 복사하기 좋게 크게 둔다 */}
          <div className="bg-light-soft mt-6 rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-muted text-xs font-medium">주문번호</p>
                <p className="text-text mt-0.5 font-mono text-lg font-semibold">{order.orderNo}</p>
              </div>
              <span className={`rounded-full px-3 py-1 text-sm font-semibold ${ORDER_TONE_CHIP[display.tone]}`}>
                {statusLabel}
              </span>
            </div>
            {/* 진행 단계 — 세모 상태를 다섯 칸으로(`order-progress.ts`). 취소·모르는 상태는 칸 없이 글자만 */}
            {progress !== null && (
              <ol aria-label="진행 단계" className="mt-4 grid grid-cols-5 gap-1.5">
                {ORDER_PROGRESS_STEPS.map((step, index) => (
                  <li
                    key={step}
                    aria-current={index === progress ? 'step' : undefined}
                    className="flex flex-col items-center gap-1.5 text-center"
                  >
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-full rounded-full ${index <= progress ? 'bg-primary' : 'bg-bg-secondary'}`}
                    />
                    <span
                      className={`text-xs leading-4 break-keep ${
                        index === progress ? 'text-text font-semibold' : index < progress ? 'text-muted-strong' : 'text-muted'
                      }`}
                    >
                      {step}
                    </span>
                  </li>
                ))}
              </ol>
            )}
            {statusHint && !isCanceled && <p className="text-muted mt-3 text-sm leading-6">{statusHint}</p>}
            {toAnswer ? (
              <a
                href={`#${partAnchor(toAnswer.unitId)}`}
                className="bg-primary hover:bg-primary-dark mt-4 inline-flex min-h-11 items-center rounded-full px-5 text-sm font-semibold text-white transition-colors"
              >
                {toAnswer.label}
              </a>
            ) : (
              cancelable && (
                <div className="mt-4">
                  <CancelOrderButton order={order} />
                </div>
              )
            )}
          </div>

          {/* 주문 경로 — 누구와 계약했고 계산서가 몇 장인지. 결제 화면과 같은 문구다 */}
          <div className="mt-6 rounded-2xl border border-border p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-text text-base font-semibold">{ORDER_ROUTE_LABEL[order.route]}</h2>
              <span className="flex flex-wrap gap-1.5">
                {agency && (
                  <span className="bg-blue-tint text-primary rounded-full px-3 py-1 text-sm font-semibold">
                    {DEAL_TYPE_LABEL.CMARKET_AGENCY}
                  </span>
                )}
                {order.paymentMethod && (
                  <span className="bg-blue-tint-2 text-primary rounded-full px-3 py-1 text-sm font-semibold">
                    {PAYMENT_METHOD_LABEL[order.paymentMethod]}
                  </span>
                )}
              </span>
            </div>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
              {[
                ['계약 상대', summary.counterpart],
                ['세금계산서', summary.invoice],
                ['결제', summary.payment],
                ['문제 생기면', summary.support],
                ...(agency ? [['거래 형태', `${DEAL_TYPE_LABEL.CMARKET_AGENCY} — 씨마켓이 최저가 공급사에게서 사서 판매`]] : []),
                ...(order.quoteNo ? [['견적서', order.quoteNo]] : []),
              ].map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="text-muted">{label}</dt>
                  <dd className="text-text">{value}</dd>
                </div>
              ))}
            </dl>
          </div>

          {/* 업체별 주문 — 몫마다 품목·배송·구매확정·대금·계약. 몫이 없으면 그리지 않는다 */}
          <SupplierParts order={order} actionable={isDetail} />
          {toAnswer && cancelable && (
            <div className="mt-4">
              <CancelOrderButton order={order} />
            </div>
          )}

          {/* 품목 — 서버가 확정한 줄이다(업체 몫이 있으면 위 칸이 업체마다 보인다) */}
          {!parts && (
            <div className="mt-6 rounded-2xl bg-white">
              <h2 className="text-text text-base font-semibold">주문 품목</h2>
              <ol className="divide-bg mt-2 divide-y divide-dashed">
                {order.items.map(item => (
                  <li
                    key={item.seq}
                    className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 py-3 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="text-text truncate font-medium">{item.name}</p>
                      <p className="text-muted mt-0.5">
                        {[item.supplierName, item.spec, item.unit].filter(Boolean).join(' · ')}
                        {item.supplierName || item.spec || item.unit ? ' · ' : ''}
                        {item.unitPrice.toLocaleString()}원
                        {item.taxFree ? '(면세)' : item.priceIncludesVat ? '(부가세 포함)' : '(부가세 별도)'} × {item.quantity}개
                      </p>
                    </div>
                    <strong className="text-text self-end font-semibold">
                      {(item.unitPrice * item.quantity).toLocaleString()}원
                    </strong>
                  </li>
                ))}
              </ol>
            </div>
          )}
          {!parts && order.declinedParts && <DeclinedPartsList parts={order.declinedParts} />}

          {/* 금액 — 선불은 «결제된 금액», 후불은 «청구 예정». 그 구분이 흐려지면
            * 손님은 결제가 됐다고 읽거나, 반대로 이중청구를 걱정한다. */}
          <div className="bg-light-soft mt-6 space-y-2.5 rounded-2xl p-5 text-sm">
            {/* 배송비는 부가세 포함으로 보인다 — 면세 몫은 부가세 없음(`amountRows`, 대표 2026-12-19). 주문이 면세 몫을
              * 싣지 않았으면(옛 주문) 줄이 모두 면세일 때만 면세로 본다 */}
            {amountRows(
              {
                supply: order.totalSupply,
                shipping: order.totalShipping,
                vat: order.totalVat,
                total: order.totalPayable,
                ...(typeof order.shippingPayable === 'number' ? { shippingPayable: order.shippingPayable } : {}),
              },
              typeof order.shippingTaxFree === 'number'
                ? { shippingTaxFree: order.shippingTaxFree }
                : { taxFreeOnly: onlyTaxFree(order.items) },
            ).map(row => (
              <div key={row.key} className="flex items-center justify-between gap-3">
                <span className="text-muted shrink-0">{AMOUNT_ROW_LABEL[row.key]}</span>
                <span className="text-text text-right font-medium">{row.text}</span>
              </div>
            ))}
            <div className="border-bg flex items-center justify-between border-t border-dashed pt-2.5">
              {/* 금액 이름은 «총 결제 금액» 하나 — 결제됐는지·청구 전인지는 옆 표시와 아래 글이 말한다 */}
              <span className="text-text flex flex-wrap items-center gap-2 font-semibold">
                총 결제 금액
                <span className="text-muted-strong border-border rounded-full border bg-white px-2 py-0.5 text-xs font-medium">
                  {isCanceled ? '취소됨' : prepaid ? '결제 완료' : '검수 뒤 청구'}
                </span>
              </span>
              <strong className={`text-lg font-semibold ${isCanceled ? 'text-muted line-through' : 'text-primary'}`}>
                {order.totalPayable.toLocaleString()}원
              </strong>
            </div>
            <p className="text-muted text-sm leading-5">
              {isCanceled
                ? prepaid
                  ? '결제된 금액은 취소 시점에 되돌아갑니다(카드 승인 취소 · 포인트 반환).'
                  : '결제된 금액은 없습니다.'
                : prepaid
                  ? `${PAYMENT_METHOD_LABEL[order.paymentMethod!]} 결제가 완료되었습니다. 세금계산서는 씨마켓이 발행합니다.`
                  : order.route === 'DIRECT'
                    ? // 직접 구매는 업체마다 세금계산서를 발행해 기관에 보낸다 — 결제 화면과 같은 말(대표 12-21)
                      '지금 결제된 금액은 없습니다. 세금계산서는 업체마다 따로 발행해 보냅니다. 받은 뒤 그 업체 계좌로 대금을 보내 주세요.'
                    : '지금 결제된 금액은 없습니다. 납품 검수가 끝나면 씨마켓이 청구서를 보내고, 세금계산서는 결제 후 이메일로 발송됩니다.'}
            </p>
          </div>

          {/* 배송지 — 주문에 박힌 값이다. 나중에 다시 열어도 그때 그 주소가 나온다 */}
          <div className="mt-6 rounded-2xl bg-white">
            <h2 className="text-text text-base font-semibold">배송 정보</h2>
            <p className="text-text mt-2 text-sm font-medium">{order.shipToName}</p>
            <p className="text-muted mt-1 text-sm leading-6">
              ({order.shipToZip}) {order.shipToAddress}
              {order.shipToTel && ` · ${order.shipToTel}`}
            </p>
            <p className="text-muted mt-2 text-xs leading-5">
              공급사별로 발송되어 따로 도착할 수 있습니다.
            </p>
            {/* 업체 몫이 없는 주문도 세모가 송장을 실으면 보인다(업체별 송장은 위 «업체별 주문» 에) */}
            {!parts && order.shipments && order.shipments.length > 0 && (
              <div className="bg-bg mt-3 rounded-xl px-3.5 py-3">
                <p className="text-muted text-xs font-medium">송장</p>
                <ShipmentList shipments={order.shipments.filter(shipment => shipment.status !== 'CANCELED')} />
              </div>
            )}
          </div>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/shop/orders"
              className="bg-primary hover:bg-primary-dark flex-1 rounded-full px-6 py-3.5 text-center text-sm font-semibold text-white transition-colors"
            >
              {isDetail ? '주문 내역으로' : '주문 내역 보기'}
            </Link>
            <Link
              href="/shop"
              className="text-muted-strong hover:bg-bg flex-1 rounded-full bg-light-soft px-6 py-3.5 text-center text-sm font-semibold transition-colors"
            >
              쇼핑 계속하기
            </Link>
          </div>
        </div>
      </div>
    </main>
  )
}
