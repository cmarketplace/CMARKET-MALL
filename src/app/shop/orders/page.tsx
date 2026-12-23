import Link from 'next/link'
import { ChevronRight } from 'lucide-react'

import ShopNav from '@/components/Shop/ShopNav'
import { TENANT } from '@/config/tenant'
import CancelOrderButton from '@/components/Shop/Orders/CancelOrderButton'
import PartsSummary from '@/components/Shop/Orders/PartsSummary'
import { formatKOrderedAt } from '@/lib/kdate'
import { orderDisplay, ORDER_TONE_CHIP } from '@/lib/order-parts'
import {
  CANCELABLE_STATUSES,
  DEAL_TYPE_LABEL,
  isPrepaid,
  ORDER_ROUTE_LABEL,
  PAYMENT_METHOD_LABEL,
  type StorefrontOrder,
} from '@/lib/order-types'
import { listOrders, OrderError } from '@/lib/orders'
import { getShopMember } from '@/lib/shop-member'

// 방금 낸 주문이 바로 보여야 한다. 캐시되면 담당자는 «주문이 안 됐다» 로 읽고 한 번 더 누른다.
export const dynamic = 'force-dynamic'

/**
 * 내 주문 내역.
 *
 * 씨마켓 「나의 거래 관리」에도 뜨지만, 담당자가 몰에서 나가지 않고
 * 「내 주문이 어디쯤인지 · 언제 얼마를 내는지」를 보는 자리가 여기다. 접수·공급사 수락 대기
 * 단계까지는 여기서 바로 취소할 수 있다(선불은 취소 시 카드 승인 취소·포인트 반환).
 */
export default async function ShopOrdersPage() {
  const member = await getShopMember()

  let orders: StorefrontOrder[] = []
  let loadError: string | null = null

  if (member) {
    try {
      const page = await listOrders(member.memberKey)
      orders = page.orders
    } catch (error) {
      // 빈 목록으로 삼키지 않는다 — «주문한 적 없음» 과 «못 불러옴» 이 같아 보이면
      // 담당자는 주문이 사라졌다고 읽는다.
      if (!(error instanceof OrderError)) throw error
      loadError = error.message
      console.error('[shop/orders page]', error.status, error.message)
    }
  }

  // «2026. 12. 18. 오후 3:44» — Intl 은 서버 ICU 에 따라 «PM» 으로 나와 숫자로 세운다(`kdate.ts`)
  const formatOrderedAt = (iso: string) => formatKOrderedAt(iso, 'medium')

  return (
    <main className="bg-white">
      <ShopNav showBack />

      <div className="container-shop py-10 lg:py-14">
        <div className="mx-auto w-full max-w-2xl">
          <h1 className="text-text text-2xl font-semibold">주문 내역</h1>
          <p className="text-muted mt-1 text-sm leading-6">
            주문한 건과 진행 상태입니다. 카드·포인트는 주문 때 결제됐고, 세금계산서 후불은 납품 검수 뒤 청구됩니다.
          </p>
          {member?.customerType === 'COMPANY' && (
            // 기업 회원의 몰 계산서는 씨마켓이 월 합산으로 발행한다 — 다시 보는 곳은 씨마켓 화면이다(TENANT.mallTaxInvoicesUrl).
            <p className="text-muted mt-2 text-sm leading-6">
              포인트로 산 물품의 세금계산서는 씨마켓이 회사 앞으로 발행합니다.{' '}
              <a
                href={TENANT.mallTaxInvoicesUrl}
                target="_blank"
                rel="noreferrer"
                className="text-primary font-semibold underline underline-offset-2"
              >
                받은 계산서 보기<span className="sr-only">(씨마켓, 새 창)</span>
              </a>
            </p>
          )}
          {orders.length > 0 && (
            // 인수인계용 — 담당자가 바뀌면 새 담당자는 이 목록을 몰에서 볼 수 없다.
            // 파일 내려받기(API)라 Link 가 아니다. 주문 상세(/shop/orders/[orderNo])가 생긴 뒤로 규칙이 이 주소를 화면으로 잘못 읽는다.
            // eslint-disable-next-line @next/next/no-html-link-for-pages
            <a
              href="/api/shop/orders/export"
              className="text-primary bg-blue-tint-2 hover:bg-accent mt-3 inline-flex items-center rounded-control px-3.5 py-2 text-xs font-semibold transition-colors"
            >
              엑셀(CSV)로 내려받기 · 인수인계용
            </a>
          )}

          {loadError ? (
            <p
              role="alert"
              className="mt-6 rounded-xl bg-[#FDECEC] px-4 py-3 text-sm leading-5 text-[#B3261E]"
            >
              {loadError}
            </p>
          ) : orders.length === 0 ? (
            <div className="bg-light-soft mt-6 rounded-lg px-5 py-10 text-center">
              <p className="text-muted text-sm">아직 주문한 건이 없습니다.</p>
              <Link
                href="/shop"
                className="bg-primary hover:bg-primary-dark mt-4 inline-block rounded-full px-6 py-3 text-sm font-semibold text-white transition-colors"
              >
                상품 보러 가기
              </Link>
            </div>
          ) : (
            <ol className="mt-6 space-y-4">
              {orders.map(order => {
                const isCanceled = order.status === 'CANCELED'
                // 상태 글자는 상세·내려받기와 같은 곳에서 — 직접 구매는 업체가 모두 입금을 확인해야 «거래 완료»
                const display = orderDisplay(order)
                const hint = display.hint
                const prepaid = isPrepaid(order.paymentMethod)
                const detailHref = `/shop/orders/${encodeURIComponent(order.orderNo)}`
                const meta = [
                  formatOrderedAt(order.createdAt),
                  ORDER_ROUTE_LABEL[order.route],
                  order.dealType === 'CMARKET_AGENCY' ? DEAL_TYPE_LABEL.CMARKET_AGENCY : null,
                  order.paymentMethod ? PAYMENT_METHOD_LABEL[order.paymentMethod] : null,
                  order.supplierCount > 1 ? `공급사 ${order.supplierCount}곳` : null,
                  order.quoteNo ? `견적서 ${order.quoteNo}` : null,
                ].filter(Boolean)

                return (
                  <li key={order.orderNo} className="bg-light-soft rounded-2xl p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <Link
                          href={detailHref}
                          className="text-text font-mono text-base font-semibold hover:underline"
                        >
                          {order.orderNo}
                        </Link>
                        <p className="text-muted mt-0.5 text-sm">{meta.join(' · ')}</p>
                      </div>

                      <span className={`rounded-full px-3 py-1 text-sm font-semibold ${ORDER_TONE_CHIP[display.tone]}`}>
                        {display.label}
                      </span>
                    </div>

                    {/* 품목 요약 — 첫 품목 + N건. 전체·진행 단계는 «주문 상세» 에서 본다 */}
                    <Link
                      href={detailHref}
                      className="group mt-2 flex min-h-11 items-center justify-between gap-3 text-sm"
                    >
                      <span className="text-text min-w-0 truncate group-hover:underline">
                        {order.items[0]?.name}
                        {order.items.length > 1 && (
                          <span className="text-muted"> 외 {order.items.length - 1}건</span>
                        )}
                      </span>
                      <span className="text-primary inline-flex shrink-0 items-center font-semibold">
                        주문 상세
                        <ChevronRight size={16} strokeWidth={2} aria-hidden="true" />
                      </span>
                    </Link>

                    {/* 업체 몫마다 한 줄 — 세모가 몫을 싣지 않은 주문은 그리지 않는다 */}
                    <PartsSummary order={order} />

                    {hint && !isCanceled && (
                      <p className="text-muted mt-1 text-xs leading-5">{hint}</p>
                    )}

                    <div className="border-bg mt-3 flex items-end justify-between border-t border-dashed pt-3">
                      <div className="text-sm">
                        {/* 금액 이름은 «총 결제 금액» 하나 — 결제됐는지·청구 전인지는 뒤에 붙인다 */}
                        <span className="text-muted">총 결제 금액 </span>
                        <strong
                          className={`font-semibold ${isCanceled ? 'text-muted line-through' : 'text-primary'}`}
                        >
                          {order.totalPayable.toLocaleString()}원
                        </strong>
                        <span className="text-muted">
                          {' · '}
                          {isCanceled ? '취소됨' : prepaid ? '결제 완료' : '검수 뒤 청구'}
                        </span>
                      </div>

                      {CANCELABLE_STATUSES.includes(order.status) && (
                        <CancelOrderButton order={order} />
                      )}
                    </div>
                  </li>
                )
              })}
            </ol>
          )}
        </div>
      </div>
    </main>
  )
}
