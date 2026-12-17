'use client'

import { useState } from 'react'
import { ArrowRight } from 'lucide-react'

import MoneyInput from './MoneyInput'

/**
 * 남은 예산 채우기 — 금액만 받아 몰의 `/shop/budget` 으로 넘긴다. 실제 계산은 그 화면이 한다
 * (내 주문 기록의 품목 비율대로, 기록이 없으면 MD 추천으로).
 */
export default function BudgetFill() {
  const [amount, setAmount] = useState('')

  return (
    <div className="grid items-center gap-9 lg:grid-cols-2 lg:gap-14">
      <div>
        <h3 className="text-text text-2xl leading-[1.35] font-semibold sm:text-[32px]">
          남은 예산을 적으면
          <br />
          평소 사던 품목으로 채웁니다
        </h3>
        <p className="text-muted mt-5 max-w-[32em] text-base leading-[1.7] sm:text-lg">
          예산을 넘지 않게 수량을 나눠 담습니다. 주문 기록이 없으면 추천 상품으로 채우고, 수량은 담기 전에 고칠 수
          있습니다.
        </p>
      </div>
      <form action="/shop/budget" className="rounded-lg bg-white p-6 sm:p-9">
        <MoneyInput size="lg" label="남은 예산" placeholder="3,000,000" value={amount} onChange={setAmount} />
        {/* 화면 칸에는 쉼표가 있어 이름을 주지 않고, 쉼표 없는 값을 따로 보낸다 */}
        <input type="hidden" name="amount" value={amount} />
        <button
          type="submit"
          className="bg-violet hover:bg-violet-strong rounded-control mt-4 flex h-15 w-full cursor-pointer items-center justify-center gap-2 text-lg font-semibold text-white transition-colors"
        >
          이 예산으로 채우기
          <ArrowRight aria-hidden="true" className="h-5 w-5" />
        </button>
      </form>
    </div>
  )
}
