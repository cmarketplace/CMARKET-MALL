import Link from 'next/link'
import { ArrowUp } from 'lucide-react'

import BudgetWidget from '@/components/Shop/Home/BudgetWidget'
import ReorderList from '@/components/Shop/Home/ReorderList'
import { BUDGET_OPEN } from '@/config/budget'
import type { CustomerType, StorefrontOrder } from '@/lib/order-types'
import { detectRepeats } from '@/lib/reorder'

interface ReorderPanelProps {
  /** 로그인한 담당자 이름. 없으면 이 판은 «로그인하면 보입니다» 한 줄이다. */
  viewerName: string | null
  orders: StorefrontOrder[]
  /** KST 이번 달 'YYYY-MM'. 서버가 넘긴다. */
  month: string
  /** 누가 보는가 — 발주기관은 «우리 기관 · 부서 예산», 공급기업은 «우리 회사 · 구매 예산». 모르면 발주기관 글. */
  customerType: CustomerType | null
}

/** 화면 글 — 기업 계정에 «우리 기관 재주문»·«부서 예산» 이 그대로 나오던 것을 가른다(대표 2026-12-20) */
function wordingOf(customerType: CustomerType | null) {
  return customerType === 'COMPANY'
    ? { title: '우리 회사 재주문', budget: '구매 예산 현황' }
    : { title: '우리 기관 재주문', budget: '부서 예산 현황' }
}

/**
 * 우리 기관(공급기업은 «우리 회사») 재주문 — 반복 주문 감지 + 예산.
 *
 * 지난 주문에서 «같은 걸 또 샀다» 를 찾아 품목마다 지난번 수량으로 다시 담게 한다(`ReorderList`). 예산 칸은 이번 달 주문
 * 합계를 담당자가 적어 둔 월 예산과 견준다(예산은 브라우저에만 저장 — `BudgetWidget`).
 *
 * 예산 칸은 지금 닫혀 있다(`config/budget.ts`, 대표 2026-12-20 «예산은 지금 오픈하지 말자»). 닫히면 반복 주문 칸이
 * 한 줄을 다 쓴다 — 오른쪽 반이 비어 보이지 않게.
 */
export default function ReorderPanel({ viewerName, orders, month, customerType }: ReorderPanelProps) {
  const wording = wordingOf(customerType)
  if (!viewerName) {
    return (
      <section className="rounded-2xl bg-light-soft px-6 py-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-text text-base font-semibold">{wording.title}</h2>
            <p className="text-muted mt-1 text-sm">
              {BUDGET_OPEN
                ? '로그인하면 반복 주문 품목과 이번 달 예산 사용 현황이 여기 보입니다.'
                : '로그인하면 반복 주문 품목이 여기 보입니다.'}
            </p>
          </div>
          <Link
            href="/login?next=/shop"
            className="bg-primary hover:bg-primary-dark rounded-full px-5 py-2.5 text-sm font-semibold text-white transition-colors"
          >
            씨마켓 계정으로 로그인
          </Link>
        </div>
      </section>
    )
  }

  const repeats = detectRepeats(orders)
  const monthSpend = orders
    .filter(order => order.status !== 'CANCELED' && order.createdAt.startsWith(month))
    .reduce((sum, order) => sum + order.totalPayable, 0)
  const monthOrders = orders.filter(order => order.createdAt.startsWith(month)).length

  return (
    <section id="reorder" className="scroll-mt-28">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-text text-xl font-semibold">{wording.title}</h2>
        <Link href="/shop/orders" className="text-primary text-xs font-semibold hover:underline">
          지난 주문 {orders.length}건 보기
        </Link>
      </div>

      <div className={BUDGET_OPEN ? 'mt-5 grid gap-4 lg:grid-cols-2' : 'mt-5'}>
        <div className="rounded-2xl border border-border p-5">
          <div className="flex flex-wrap items-center justify-between gap-x-3">
            <p className="text-muted text-xs font-semibold">반복 주문 감지</p>
            {/* 정기구독은 품목 하나가 아니라 이 화면 위쪽 정기구독 칸에서 신청한다 — 가는 곳을 글로 적는다 */}
            <Link
              href="#subscribe"
              className="text-primary -mr-2 inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-sm font-semibold hover:underline"
            >
              정기구독 보기
              <span className="text-muted text-xs font-normal">이 화면 위쪽</span>
              <ArrowUp size={14} strokeWidth={2} aria-hidden="true" />
            </Link>
          </div>
          {repeats.length === 0 ? (
            <p className="text-muted mt-2 text-sm leading-6">
              아직 두 번 이상 주문한 품목이 없습니다. 같은 품목을 다시 사면 여기서 지난번 수량으로 바로 담을 수 있습니다.
            </p>
          ) : (
            <ReorderList rows={repeats} />
          )}
        </div>

        {BUDGET_OPEN && (
          <BudgetWidget month={month} spend={monthSpend} orderCount={monthOrders} heading={wording.budget} />
        )}
      </div>
    </section>
  )
}
