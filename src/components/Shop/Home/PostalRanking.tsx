'use client'

import { useRef, useState, type KeyboardEvent } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { ShoppingCart } from 'lucide-react'

import { useShop } from '@/app/providers/ShopProvider'
import Price from '@/components/Shop/Price'
import type { Product } from '@/components/Shop/product.data'
import { cardBadges } from '@/lib/mandatory'
import type { StorefrontShelf } from '@/lib/semo-feed'
import { shelfStatText, shelfTabLabel } from '@/lib/shelf-ranking'

/** 순위는 10위까지. 휴대폰은 5위까지 먼저 보이고 단추로 편다. */
const RANK_LIMIT = 10
const MOBILE_FIRST = 5

/**
 * 우체국 순위 목록 — «올해 연말에 산 · 자주 산 · 가장 많이 산» 을 한 칸에 모은다.
 *
 * 처음에는 세 목록을 옆으로 넘기는 줄로 하나씩 그렸다. 몇 위인지, 얼마나 샀는지가 안 보여 그냥 추천
 * 상품처럼 읽혔고, 네 줄이 첫 화면을 다 차지했다. 그래서 목록 하나 + 단추로 바꿨다(2026-12-17 대표).
 *
 * 숨은 목록은 지우지 않고 `hidden` 으로만 감춘다(`BuyerTools` 와 같은 방식).
 */
export default function PostalRanking({ shelves }: { shelves: StorefrontShelf[] }) {
  const [active, setActive] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const tabs = useRef<(HTMLButtonElement | null)[]>([])

  if (shelves.length === 0) return null

  const onKeyDown = (event: KeyboardEvent) => {
    const last = shelves.length - 1
    const next = {
      ArrowRight: active === last ? 0 : active + 1,
      ArrowLeft: active === 0 ? last : active - 1,
      Home: 0,
      End: last,
    }[event.key]
    if (next === undefined) return
    event.preventDefault()
    setActive(next)
    tabs.current[next]?.focus()
  }

  return (
    <section aria-labelledby="postal-ranking-title">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h2 id="postal-ranking-title" className="text-text text-xl font-semibold">
          우체국이 많이 찾는 제품
        </h2>
        <div role="tablist" aria-label="순위 기준" onKeyDown={onKeyDown} className="flex flex-wrap gap-1.5">
          {shelves.map((shelf, i) => (
            <button
              key={shelf.kind}
              ref={el => {
                tabs.current[i] = el
              }}
              type="button"
              role="tab"
              id={`postal-tab-${shelf.kind}`}
              aria-selected={i === active}
              aria-controls={`postal-panel-${shelf.kind}`}
              tabIndex={i === active ? 0 : -1}
              onClick={() => setActive(i)}
              className={`min-h-11 cursor-pointer rounded-full border px-3 text-sm sm:px-4 transition-colors ${
                i === active
                  ? 'border-text bg-text font-semibold text-white'
                  : 'border-border text-muted-strong hover:border-text'
              }`}
            >
              {shelfTabLabel(shelf.label)}
            </button>
          ))}
        </div>
      </div>

      {shelves.map((shelf, i) => {
        const items = shelf.items.slice(0, RANK_LIMIT)
        const basis = basisText(shelf)
        return (
          <div
            key={shelf.kind}
            role="tabpanel"
            id={`postal-panel-${shelf.kind}`}
            aria-labelledby={`postal-tab-${shelf.kind}`}
            hidden={i !== active}
            className="mt-5"
          >
            <ol
              // 넓은 화면은 왼쪽 1~5위, 오른쪽 6~10위로 위에서 아래로 읽는다
              style={{ '--rows': Math.ceil(items.length / 2) } as React.CSSProperties}
              className="border-border border-t lg:grid lg:grid-flow-col lg:grid-cols-2 lg:grid-rows-[repeat(var(--rows),auto)] lg:gap-x-10"
            >
              {items.map((product, index) => (
                <RankRow
                  key={product.id}
                  product={product}
                  rank={index + 1}
                  stat={shelfStatText(shelf.kind, shelf.stats?.[product.id])}
                  className={index >= MOBILE_FIRST && !expanded ? 'hidden lg:flex' : 'flex'}
                />
              ))}
            </ol>

            {items.length > MOBILE_FIRST && !expanded && (
              <button
                type="button"
                onClick={() => setExpanded(true)}
                className="border-border text-text mt-4 min-h-12 w-full cursor-pointer rounded-control border text-sm font-semibold lg:hidden"
              >
                {items.length}위까지 보기
              </button>
            )}

            {basis && <p className="text-muted mt-4 text-xs leading-5">{basis}</p>}
          </div>
        )
      })}
    </section>
  )
}

const dot = (day: string) => day.replace(/-/g, '.')

/** 무엇을 센 순위인지. 세모가 기간을 안 주면 적지 않는다. */
function basisText(shelf: StorefrontShelf): string | null {
  if (!shelf.since || !shelf.asOf) return null
  return `${dot(shelf.since)} ~ ${dot(shelf.asOf)} · 전국 우체국이 씨마켓과 세모네모에서 산 기록을 합친 순위입니다. 3곳 이상이 산 제품만 보입니다.`
}

interface RankRowProps {
  product: Product
  rank: number
  stat: string | null
  className: string
}

function RankRow({ product, rank, stat, className }: RankRowProps) {
  const { cartItems, addToCart, removeFromCart } = useShop()
  const inCart = cartItems.some(item => item.product.id === product.id)
  const badges = cardBadges(product.mandatoryPrograms)

  return (
    <li className={`border-border items-center gap-3 border-b py-3.5 sm:gap-4 ${className}`}>
      <Link href={`/shop/${product.id}`} className="group flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
        <span
          className={`w-7 shrink-0 text-center text-lg font-bold tabular-nums ${rank <= 3 ? 'text-primary' : 'text-muted'}`}
        >
          {rank}
          <span className="sr-only">위</span>
        </span>
        <span className="bg-light-soft relative block size-18 shrink-0 overflow-hidden rounded-media sm:size-20">
          <Image src={product.img} alt="" fill sizes="80px" className="object-cover" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="text-text line-clamp-2 text-sm leading-[1.5] font-semibold group-hover:underline sm:text-[15px]">
            {product.name}
          </span>
          {(product.specLabel || badges.length > 0) && (
            <span className="text-muted mt-0.5 block truncate text-xs">
              {[product.specLabel, ...badges].filter(Boolean).join(' · ')}
            </span>
          )}
          {stat && <span className="text-primary mt-1 block text-xs font-semibold break-keep">{stat}</span>}
          <Price price={product.basePrice} className="mt-1 sm:hidden" />
        </span>
        <Price price={product.basePrice} className="hidden shrink-0 text-right sm:block" />
      </Link>

      <button
        type="button"
        onClick={() => (inCart ? removeFromCart(product.id) : addToCart(product))}
        aria-label={`${product.name} 장바구니 ${inCart ? '삭제' : '담기'}`}
        className={`flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors ${
          inCart ? 'bg-highlight-soft text-highlight-strong' : 'bg-bg text-text hover:bg-bg-secondary'
        }`}
      >
        <ShoppingCart aria-hidden="true" size={18} strokeWidth={1.6} fill={inCart ? 'currentColor' : 'none'} />
      </button>
    </li>
  )
}
