'use client'

import { useState, useSyncExternalStore } from 'react'
import { NotebookPen, X } from 'lucide-react'

import { useShop } from '@/app/providers/ShopProvider'
import { clearPriceWatch, priceWatchStoreFor, setPriceWatch } from '@/lib/price-watch'

interface PriceWatchButtonProps {
  productId: string
  /** 지금 최저 단가. 메모 칸에 미리 넣는 값(−5%)의 기준이다. */
  currentPrice: number
}

const won = (n: number) => n.toLocaleString('ko-KR')

/**
 * 가격 메모 — 희망 단가를 적어 두는 버튼.
 *
 * 저장은 이 브라우저에만 되고 알림은 가지 않는다(`price-watch.ts`). 그래서 종 아이콘·«관심 가격» 처럼
 * 알림을 떠올리게 하는 그림과 말을 쓰지 않는다 — 다음에 이 상세를 열었을 때 «지금 이 값 이하» 로
 * 보여 주는 것까지가 지금 하는 일이다. 적는 칸 아래에 그 사실을 한 줄로 적는다.
 */
export default function PriceWatchButton({ productId, currentPrice }: PriceWatchButtonProps) {
  // 사람마다 따로 — 주인은 장바구니와 같다.
  const store = priceWatchStoreFor(useShop().cartOwner)
  const watches = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot)
  const watch = watches.find(row => row.productId === productId) ?? null
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')

  const suggested = Math.max(1, Math.round((currentPrice * 0.95) / 100) * 100)

  if (watch) {
    const reached = currentPrice <= watch.targetPrice
    return (
      <span className="inline-flex items-center gap-1">
        <span
          className={`flex h-12 items-center gap-2 rounded-control px-4 text-sm font-semibold ${
            reached ? 'bg-highlight-soft text-highlight-strong' : 'bg-bg text-text'
          }`}
        >
          <NotebookPen size={16} strokeWidth={1.8} aria-hidden="true" />
          가격 메모 {won(watch.targetPrice)}원{reached ? ' · 지금 이 값 이하' : ''}
        </span>
        <button
          type="button"
          onClick={() => clearPriceWatch(store, productId)}
          aria-label="가격 메모 지우기"
          className="text-muted hover:text-text flex h-12 w-10 cursor-pointer items-center justify-center rounded-control transition-colors"
        >
          <X size={16} />
        </button>
      </span>
    )
  }

  if (editing) {
    const commit = () => {
      const value = Number.parseInt(draft.replace(/[^0-9]/g, ''), 10)
      if (Number.isFinite(value) && value > 0) setPriceWatch(store, productId, value)
      setEditing(false)
    }
    return (
      <>
        <span className="inline-flex h-12 items-center gap-2 rounded-control border border-border bg-white px-3">
          <span className="text-muted text-xs">희망 단가</span>
          <input
            autoFocus
            inputMode="numeric"
            value={draft}
            onChange={event => setDraft(event.target.value.replace(/[^0-9]/g, ''))}
            onKeyDown={event => {
              if (event.key === 'Enter') commit()
              if (event.key === 'Escape') setEditing(false)
            }}
            placeholder={String(suggested)}
            aria-label="희망 단가 메모"
            className="text-text w-24 bg-transparent text-right text-sm font-semibold tabular-nums outline-none"
          />
          <span className="text-muted text-xs">원</span>
          <button
            type="button"
            onClick={commit}
            className="bg-primary hover:bg-primary-dark h-8 cursor-pointer rounded-lg px-3 text-xs font-semibold text-white transition-colors"
          >
            저장
          </button>
        </span>
        {/* 단추 줄 아래 한 줄(order-last) — 적는 순간에 알림이 없다는 것을 말한다 */}
        <p className="text-muted order-last basis-full text-xs leading-5 break-keep">
          이 브라우저에만 남는 메모입니다. 값이 내려가도 알림은 가지 않습니다.
        </p>
      </>
    )
  }

  return (
    <button
      type="button"
      onClick={() => {
        setDraft(String(suggested))
        setEditing(true)
      }}
      className="text-text hover:bg-bg flex h-12 cursor-pointer items-center gap-2 rounded-control border border-border bg-white px-4 text-sm font-semibold transition-colors"
    >
      <NotebookPen size={16} strokeWidth={1.8} aria-hidden="true" />
      가격 메모
    </button>
  )
}
