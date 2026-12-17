'use client'

import { useState } from 'react'
import Link from 'next/link'

import { MANDATORY_BASIS_NOTE, MANDATORY_CATEGORIES, mandatoryTarget } from '@/config/mandatory-purchase'

import MoneyInput from './MoneyInput'

const won = (value: number) => value.toLocaleString('ko-KR')

/** 계산기의 분야 키 → 몰 «법적구매» 거르개 코드(`lib/mandatory.ts`). 두 표는 따로 자라서 이름이 다르다. */
const PROGRAM_OF: Record<string, string> = {
  sme: 'sme',
  startup: 'startup',
  women: 'women',
  'disabled-owned': 'disabled',
  'severe-disabled': 'severe',
  'standard-workplace': 'standard',
}

/** 법에 비율이 없거나 몰이 분모를 알 수 없는 분야(기술개발·사회적기업·녹색)는 줄에서 빼고 아래 문장으로 적는다. */
const CALCULABLE = MANDATORY_CATEGORIES.filter(category => category.base !== 'none' && category.base !== 'smeGoods')
const UNCOUNTED = MANDATORY_CATEGORIES.filter(category => !CALCULABLE.includes(category))

/**
 * 의무구매 계산기 — 올해 구매액을 넣으면 분야별 목표와 남은 금액.
 *
 * **브라우저 안에서만 계산한다**(아무것도 보내지 않는다). 분모가 분야마다 달라 물품·용역과 공사를 따로 받는다.
 * 빈 칸이면 무엇이 나오는 도구인지 보이지 않아 1억 원을 예로 넣어 두고, 예라고 적는다.
 */
const EXAMPLE = '100000000'

/** 휴대폰에서 처음 보이는 줄 수 — 여섯 줄을 다 펴면 두 화면이 넘어 다음 이야기가 멀어진다. */
const PHONE_ROWS = 3

export default function MandatoryCalculator() {
  const [goodsServices, setGoodsServices] = useState(EXAMPLE)
  const [construction, setConstruction] = useState('')
  const [achieved, setAchieved] = useState<Record<string, string>>({})
  const [expanded, setExpanded] = useState(false)

  const totals = { goodsServices: Number(goodsServices) || 0, construction: Number(construction) || 0 }
  const rows = CALCULABLE.map(category => {
    const target = mandatoryTarget(category, totals) ?? 0
    return { category, target, remaining: Math.max(0, target - (Number(achieved[category.key]) || 0)) }
  })

  return (
    <div className="grid gap-9 lg:grid-cols-[minmax(0,340px)_1fr] lg:gap-14">
      <div>
        <h3 className="text-text text-2xl leading-[1.35] font-semibold sm:text-[32px]">
          올해 구매액을 넣으면
          <br />
          남은 금액이 나옵니다
        </h3>
        <div className="mt-7 space-y-5">
          <MoneyInput size="lg" label="물품·용역 구매액" value={goodsServices} onChange={setGoodsServices} />
          <MoneyInput size="lg" label="공사 구매액 (있으면)" value={construction} onChange={setConstruction} />
        </div>
        {goodsServices === EXAMPLE && !construction && (
          <p className="text-muted mt-4 text-sm leading-6">예로 1억 원을 넣어 두었습니다. 우리 기관 금액으로 바꿔 보세요.</p>
        )}
      </div>

      <div>
        <ul className="space-y-2.5">
          {rows.map(({ category, target, remaining }, i) => (
            <li
              key={category.key}
              className={`grid-cols-2 items-center gap-x-4 gap-y-3 rounded-md bg-white px-5 py-4 sm:grid sm:grid-cols-[1.3fr_160px_1fr] sm:gap-x-6 ${
                i < PHONE_ROWS || expanded ? 'grid' : 'hidden'
              }`}
            >
              <div className="col-span-2 min-w-0 sm:col-span-1">
                <p className="text-text text-lg leading-snug font-semibold">{category.label}</p>
                <p className="text-muted mt-0.5 text-sm">
                  {category.target} · <span className="whitespace-nowrap">목표 {won(target)}원</span>
                </p>
              </div>
              <MoneyInput
                hideLabel
                label={`${category.label} 지금까지 산 금액`}
                placeholder="이미 산 금액"
                value={achieved[category.key] ?? ''}
                onChange={value => setAchieved(current => ({ ...current, [category.key]: value }))}
              />
              <div className="text-right tabular-nums">
                {target > 0 && remaining === 0 ? (
                  <p className="text-highlight text-lg font-semibold">달성</p>
                ) : (
                  <p className="text-primary text-xl leading-tight font-semibold sm:text-2xl">
                    <span className="text-muted block text-xs font-medium">남은 금액</span>
                    {won(remaining)}
                    <span className="ml-0.5 text-[0.65em]">원</span>
                  </p>
                )}
                <Link
                  href={`/shop/products?program=${PROGRAM_OF[category.key]}`}
                  className="text-muted-strong hover:text-primary inline-flex min-h-8 items-center text-sm font-semibold underline underline-offset-4"
                >
                  상품 보기
                  <span className="sr-only"> ({category.label})</span>
                </Link>
              </div>
            </li>
          ))}
        </ul>
        {/* 펴도 단추를 지우지 않는다 — 사라지면 키보드 초점이 문서 맨 앞으로 튄다 */}
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded(open => !open)}
          className="text-text border-border mt-2.5 h-12 w-full cursor-pointer border bg-white text-base font-semibold sm:hidden"
        >
          {expanded ? '접기' : `${rows.length - PHONE_ROWS}가지 더 보기`}
        </button>
        <p className="text-muted mt-5 text-sm leading-6">
          {UNCOUNTED.map(category => category.label).join(' · ')}은 구매액만으로 계산할 수 없어 뺐습니다.
          <br />
          {MANDATORY_BASIS_NOTE}. 입력한 금액은 어디에도 보내지 않습니다.
        </p>
      </div>
    </div>
  )
}
