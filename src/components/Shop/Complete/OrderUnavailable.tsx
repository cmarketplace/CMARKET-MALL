'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { RotateCw } from 'lucide-react'

import ShopNav from '../ShopNav'

interface OrderUnavailableProps {
  orderNo: string | null
  /** notFound = 내 주문 중에 그 번호가 없다(404) · failed = 지금 못 불러왔다(연결·세모 지연 등) */
  kind: 'notFound' | 'failed'
  /**
   * 이 탭에서 방금 낸 주문인가(`placed-orders.ts`). 그렇다면 주문은 들어간 것이 확실하다 —
   * 조회가 «없음» 이라고 해도(세모 반영 지연) «접수됨» 으로 말하고, 다시 주문하지 않게 한다.
   */
  placed: boolean
  /** 손님이 읽고 움직일 수 있는 사유(4xx·503 문구). 없으면 기본 문구. */
  message?: string | null
  /** 로그인이 끊겨 못 읽었다 — «다시 로그인» 으로 안내한다. */
  needsLogin?: boolean
  /** 다시 불러오기. 없으면 서버 화면을 다시 그린다(`router.refresh`). */
  onRetry?: () => void
}

/**
 * 주문을 못 보여 줄 때의 화면 — 주문 완료(방금 낸 주문)와 주문 상세가 같이 쓴다.
 *
 * 예전에는 조회가 어떤 이유로든 실패하면 «주문을 찾을 수 없습니다» 한 가지였다. 방금 주문한 담당자가
 * 그 말을 보면 «주문이 안 됐다» 로 읽고 한 번 더 주문한다(data-38 문제 5). 그래서 셋으로 가른다:
 *
 *   방금 낸 주문         «주문이 접수되었습니다 · 주문번호 ○○» + 상세를 잠시 못 불러왔다 + 다시 불러오기
 *   없는 주문(404)       «주문을 찾을 수 없습니다» (주소가 틀렸거나 다른 계정의 주문)
 *   그 밖의 조회 실패    «주문 상세를 불러오지 못했습니다» + 다시 불러오기
 */
export default function OrderUnavailable({
  orderNo,
  kind,
  placed,
  message = null,
  needsLogin = false,
  onRetry,
}: OrderUnavailableProps) {
  const router = useRouter()
  const pathname = usePathname()
  const retry = onRetry ?? (() => router.refresh())
  const notFound = kind === 'notFound' && !placed
  // 로그인 뒤 이 화면으로 돌아온다. 주문 완료 화면은 주문번호가 주소 뒤(?orderNo=)에 있다.
  const backTo = orderNo && !pathname.includes(orderNo) ? `${pathname}?orderNo=${encodeURIComponent(orderNo)}` : pathname
  const loginHref = `/login?next=${encodeURIComponent(backTo)}`

  const title = placed ? '주문이 접수되었습니다' : notFound ? '주문을 찾을 수 없습니다' : '주문 상세를 불러오지 못했습니다'

  return (
    <main className="bg-white">
      <ShopNav showBack />
      <div className="container-shop py-10 lg:py-14">
        <div className="mx-auto w-full max-w-xl">
          <h1 className="text-text text-2xl font-semibold">{title}</h1>

          {notFound ? (
            <p className="text-muted mt-2 text-sm leading-6">
              주소가 잘못되었거나 다른 계정의 주문입니다. 주문 내역에서 다시 확인해 주세요.
            </p>
          ) : (
            <div className="bg-light-soft mt-6 rounded-2xl p-5">
              {orderNo && (
                <>
                  <p className="text-muted text-xs font-medium">주문번호</p>
                  <p className="text-text mt-0.5 font-mono text-lg font-semibold break-all">{orderNo}</p>
                </>
              )}
              <p role="status" className="text-text mt-3 text-sm leading-6">
                {needsLogin
                  ? '로그인이 끊겨 주문 상세를 불러오지 못했습니다. 다시 로그인하면 이어서 볼 수 있습니다.'
                  : placed
                    ? '주문 상세를 잠시 불러오지 못했습니다. 주문은 들어갔으니 같은 주문을 다시 내지 않아도 됩니다.'
                    : (message ?? '잠시 후 다시 불러와 주세요. 주문 내역에서도 확인할 수 있습니다.')}
              </p>
              {placed && (
                <p className="text-muted mt-1 text-sm leading-6">주문한 품목은 장바구니에서 뺐습니다.</p>
              )}
            </div>
          )}

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            {needsLogin ? (
              <Link
                href={loginHref}
                className="bg-primary hover:bg-primary-dark flex min-h-12 flex-1 items-center justify-center rounded-full px-6 text-sm font-semibold text-white transition-colors"
              >
                다시 로그인
              </Link>
            ) : (
              !notFound && (
                <button
                  type="button"
                  onClick={retry}
                  className="bg-primary hover:bg-primary-dark flex min-h-12 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold text-white transition-colors"
                >
                  <RotateCw size={16} strokeWidth={2} aria-hidden="true" />
                  다시 불러오기
                </button>
              )
            )}
            <Link
              href="/shop/orders"
              className={`flex min-h-12 flex-1 items-center justify-center rounded-full px-6 text-sm font-semibold transition-colors ${
                notFound
                  ? 'bg-primary hover:bg-primary-dark text-white'
                  : 'text-muted-strong hover:bg-bg bg-light-soft'
              }`}
            >
              주문 내역 보기
            </Link>
          </div>
        </div>
      </div>
    </main>
  )
}
