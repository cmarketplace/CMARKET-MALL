'use client'

import { useId, useState } from 'react'
import { useRouter } from 'next/navigation'

import { cancelAsk } from '@/lib/cancel-ask'
import { cancelOrder } from '@/lib/place-order'
import type { StorefrontOrder } from '@/lib/order-types'

interface CancelOrderButtonProps {
  order: Pick<StorefrontOrder, 'orderNo' | 'items' | 'totalPayable' | 'paymentMethod' | 'supplierCount'>
}

/**
 * 주문 취소 — 접수·공급사 수락 대기까지. 선불이면 세모가 취소 직후 카드 승인 취소·포인트
 * 반환까지 한다(몰은 부르기만 한다).
 *
 * 누르면 무엇이 취소되고 얼마가 돌아오는지 보이고 «그만두기» 와 «취소합니다» 를 나란히 둔다
 * (대표 12-24). 예전에는 같은 자리의 단추가 «정말 취소합니다» 로 바뀌어, 두 번 연달아 누르면
 * 바로 취소됐고 그만둘 단추가 없었다. 단추가 있던 자리(오른쪽 끝)에는 «그만두기» 가 온다.
 */
export default function CancelOrderButton({ order }: CancelOrderButtonProps) {
  const router = useRouter()
  const titleId = useId()
  const [isAsking, setIsAsking] = useState(false)
  const [isCanceling, setIsCanceling] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ask = cancelAsk(order)

  const handleCancel = async () => {
    if (isCanceling) return
    setError(null)
    setIsCanceling(true)

    try {
      await cancelOrder(order.orderNo)
      // 서버 컴포넌트 목록을 다시 그린다 — 상태가 함께 갱신된다.
      router.refresh()
    } catch (cause) {
      setIsCanceling(false)
      setIsAsking(false)
      setError(cause instanceof Error ? cause.message : '주문을 취소하지 못했습니다.')
    }
  }

  if (isAsking) {
    return (
      <div
        role="alertdialog"
        aria-labelledby={titleId}
        className="border-border w-full rounded-2xl border bg-white p-4 text-left text-sm leading-6"
      >
        <p id={titleId} className="text-text text-base font-semibold">
          {ask.question}
        </p>
        <p className="text-muted-strong mt-1 break-keep">{ask.items}</p>
        <p className="text-text mt-1 font-medium break-keep">{ask.refund}</p>
        <div className="mt-3 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={handleCancel}
            disabled={isCanceling}
            className="min-h-11 cursor-pointer rounded-full bg-[#B3261E] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#9A1F19] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isCanceling ? '취소하는 중…' : ask.confirmLabel}
          </button>
          <button
            type="button"
            autoFocus
            onClick={() => setIsAsking(false)}
            disabled={isCanceling}
            className="text-text bg-bg hover:bg-bg-secondary min-h-11 cursor-pointer rounded-full px-5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60"
          >
            그만두기
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col items-end gap-2">
      {error && (
        <p role="alert" className="text-sm leading-5 text-[#B3261E]">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={() => {
          setError(null)
          setIsAsking(true)
        }}
        className="text-muted-strong bg-bg hover:bg-bg-secondary min-h-11 cursor-pointer rounded-full px-4 text-sm font-semibold transition-colors"
      >
        {ask.label}
      </button>
    </div>
  )
}
