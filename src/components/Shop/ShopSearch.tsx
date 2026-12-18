'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Search } from 'lucide-react'

/** 머리말 검색창과 상품 목록 검색창이 같은 말을 한다 */
export const PRODUCT_SEARCH_PLACEHOLDER = '품명 · 규격 · 브랜드 검색'

/**
 * 머리말 검색 — 어느 화면에서든 찾아서 `/shop/products?q=…` 로 간다.
 *
 * 상품 목록 화면에는 자기 검색창이 있어 머리말 쪽은 그리지 않는다(ShopNav). 그래서 여기서
 * 목록의 검색어와 맞출 일이 없다 — 목록은 `?q=` 를 첫 상태로만 읽는다(`Shop.tsx`).
 *
 * 스크립트가 늦게 떠도 `action` 으로 같은 주소에 닿는다. 휴대폰은 글자를 16px 로 둔다 —
 * 그보다 작으면 iOS 가 입력할 때 화면을 확대한다.
 */
export default function ShopSearch({ className = '' }: { className?: string }) {
  const router = useRouter()
  const [query, setQuery] = useState('')

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const q = query.trim()
    router.push(q ? `/shop/products?q=${encodeURIComponent(q)}` : '/shop/products')
  }

  return (
    <form role="search" action="/shop/products" method="get" onSubmit={submit} className={className}>
      <div className="bg-bg focus-within:bg-bg-secondary flex h-11 w-full min-w-0 items-center rounded-lg pl-4 transition-colors">
        <input
          type="search"
          name="q"
          value={query}
          onChange={event => setQuery(event.target.value)}
          placeholder={PRODUCT_SEARCH_PLACEHOLDER}
          aria-label="상품 검색"
          enterKeyHint="search"
          autoComplete="off"
          maxLength={100}
          className="text-text placeholder:text-muted min-w-0 flex-1 bg-transparent text-base outline-none sm:text-sm"
        />
        <button
          type="submit"
          aria-label="검색"
          className="text-muted hover:text-text flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg transition-colors"
        >
          <Search aria-hidden="true" size={18} strokeWidth={1.8} />
        </button>
      </div>
    </form>
  )
}
