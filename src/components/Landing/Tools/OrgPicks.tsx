'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowUpRight } from 'lucide-react'

import { ORG_FAVORITES } from '@/config/org-favorites'

/**
 * 기관 유형별 품목 — 유형을 고르면 그 품목의 몰 검색으로 바로 간다.
 *
 * 출처 표기를 반드시 붙인다: 지금은 사람이 정리한 목록이고, 주문 집계로 바뀌면 기준일과 함께 바꿔 적는다.
 * 그래서 «많이 사는» 이라고 쓰지 않는다.
 */
export default function OrgPicks() {
  const [key, setKey] = useState(ORG_FAVORITES.types[0].key)
  const type = ORG_FAVORITES.types.find(entry => entry.key === key) ?? ORG_FAVORITES.types[0]

  return (
    <div>
      <h3 className="text-text text-2xl leading-[1.35] font-semibold sm:text-[32px]">우리 기관은 어디에 속하나요?</h3>
      <div role="group" aria-label="기관 유형" className="mt-6 flex flex-wrap gap-2">
        {ORG_FAVORITES.types.map(entry => (
          <button
            key={entry.key}
            type="button"
            aria-pressed={entry.key === key}
            onClick={() => setKey(entry.key)}
            className={`min-h-11 cursor-pointer rounded-full px-5 text-base font-semibold transition-colors ${
              entry.key === key ? 'bg-primary text-white' : 'text-text hover:bg-blue-tint-2 bg-white'
            }`}
          >
            {entry.label}
          </button>
        ))}
      </div>
      <ul className="mt-6 grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3">
        {type.items.map(item => (
          <li key={item.name}>
            <Link
              href={`/shop/products?q=${encodeURIComponent(item.keyword)}`}
              className="group text-text flex h-full min-h-[84px] items-center justify-between gap-2 rounded-2xl bg-white px-4 py-4 text-lg leading-tight font-semibold sm:min-h-[104px] sm:px-7 sm:text-2xl"
            >
              {item.name}
              <ArrowUpRight aria-hidden="true" className="text-primary h-5 w-5 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 sm:h-6 sm:w-6" />
            </Link>
          </li>
        ))}
      </ul>
      <p className="text-muted mt-5 text-sm">
        {ORG_FAVORITES.basis === 'measured' && ORG_FAVORITES.measuredAt
          ? `${ORG_FAVORITES.measuredAt.replace(/-/g, '.')} 기준 세모네모 주문 집계`
          : '세모네모가 정리한 품목입니다. 순서는 인기 순위가 아닙니다.'}
      </p>
    </div>
  )
}
