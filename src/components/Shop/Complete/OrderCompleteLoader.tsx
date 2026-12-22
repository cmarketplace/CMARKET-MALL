'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'

import { useShop } from '@/app/providers/ShopProvider'
import { formatKOrderedAt } from '@/lib/kdate'
import type { StorefrontOrder } from '@/lib/order-types'
import { fetchOrder, LoginRequiredError, OrderLookupError } from '@/lib/place-order'
import { findPlacedOrder, takeItemsToClear } from '@/lib/placed-orders'
import { settleOrderKey } from '@/lib/order-retry-key'
import ShopNav from '../ShopNav'
import OrderComplete from './OrderComplete'
import OrderUnavailable from './OrderUnavailable'

type LoadState =
  | { status: 'loading' }
  | { status: 'ready'; order: StorefrontOrder }
  | { status: 'notFound' }
  | { status: 'failed'; message: string | null; needsLogin: boolean }

const noop = () => () => {}

/** «2026년 12월 12일 오전 11:05» — 주문 상세와 같은 글자(`kdate.ts`) */
const formatOrderedAt = (iso: string) => formatKOrderedAt(iso)

/**
 * 주문 완료 — 결제 화면에서 막 넘어온 주문을 **브라우저에서** 불러 영수증을 그린다.
 *
 * 영수증의 정본은 여전히 서버가 확정한 주문이다(`/api/shop/orders/:orderNo` → 세모). 브라우저가 부르는
 * 까닭은 조회가 실패했을 때 그 자리에서 «다시 불러오기» 를 할 수 있게 하려는 것이다.
 *
 * 방금 낸 주문이면(`placed-orders.ts` — 결제 화면이 남긴 손 기록) 조회 결과와 상관없이 그 품목을
 * 장바구니에서 **한 번만** 뺀다. 예전에는 조회가 성공해야만 뺐기 때문에, 조회가 실패하면 «주문을 찾을 수
 * 없습니다» 와 함께 주문한 품목이 장바구니에 남아 담당자가 같은 주문을 다시 냈다(data-38 문제 5).
 * 주문으로 나간 줄만 뺀다 — 선택하지 않았던(다음에 사려던) 줄은 남는다.
 */
export default function OrderCompleteLoader({ orderNo }: { orderNo: string | null }) {
  const { removeFromCart } = useShop()
  const [state, setState] = useState<LoadState>(orderNo ? { status: 'loading' } : { status: 'notFound' })
  const [attempt, setAttempt] = useState(0)

  // 서버 렌더에는 sessionStorage 가 없다 — 서버는 «모름(false)», 브라우저는 손 기록을 본다.
  const placed = useSyncExternalStore(
    noop,
    () => (orderNo ? findPlacedOrder(orderNo) !== null : false),
    () => false,
  )

  useEffect(() => {
    if (!orderNo) return
    for (const itemId of takeItemsToClear(orderNo)) removeFromCart(itemId)
    // 결제 화면이 들고 있던 재시도 키도 이때 지운다 — 품목이 장바구니에서 빠졌으니 다음 주문은 새 키다(`order-retry-key.ts`).
    settleOrderKey(orderNo)
  }, [orderNo, removeFromCart])

  useEffect(() => {
    if (!orderNo) return
    let alive = true
    fetchOrder(orderNo)
      .then(order => {
        if (alive) setState({ status: 'ready', order })
      })
      .catch(error => {
        if (!alive) return
        if (error instanceof OrderLookupError && error.notFound) {
          setState({ status: 'notFound' })
          return
        }
        setState({
          status: 'failed',
          needsLogin: error instanceof LoginRequiredError,
          // 4xx·503 은 서버가 손님이 읽을 말로 준다. 연결 끊김·5xx 는 기본 문구로 둔다.
          message:
            error instanceof OrderLookupError && error.status >= 400 && error.status !== 502 ? error.message : null,
        })
      })
    return () => {
      alive = false
    }
  }, [orderNo, attempt])

  const retry = () => {
    setState({ status: 'loading' })
    setAttempt(count => count + 1)
  }

  if (state.status === 'ready') {
    return <OrderComplete orderedAt={formatOrderedAt(state.order.createdAt)} order={state.order} />
  }

  if (state.status === 'loading') {
    return <OrderLoading orderNo={orderNo} placed={placed} />
  }

  return (
    <OrderUnavailable
      orderNo={orderNo}
      kind={state.status}
      placed={placed}
      message={state.status === 'failed' ? state.message : null}
      needsLogin={state.status === 'failed' && state.needsLogin}
      onRetry={retry}
    />
  )
}

/** 불러오는 동안 — 방금 낸 주문이면 접수됐다는 말부터 한다(빈 화면이 길면 «주문이 안 됐나» 로 읽힌다). */
function OrderLoading({ orderNo, placed }: { orderNo: string | null; placed: boolean }) {
  return (
    <main className="bg-white" aria-busy="true">
      <ShopNav showBack />
      <div className="container-shop py-10 lg:py-14">
        <div className="mx-auto w-full max-w-xl">
          <h1 className="text-text text-2xl font-semibold">{placed ? '주문이 접수되었습니다' : '주문을 불러오는 중'}</h1>
          <div className="bg-light-soft mt-6 rounded-2xl p-5">
            {orderNo && (
              <>
                <p className="text-muted text-xs font-medium">주문번호</p>
                <p className="text-text mt-0.5 font-mono text-lg font-semibold break-all">{orderNo}</p>
              </>
            )}
            <p role="status" className="text-muted mt-3 text-sm">
              영수증을 불러오는 중…
            </p>
          </div>
        </div>
      </div>
    </main>
  )
}
