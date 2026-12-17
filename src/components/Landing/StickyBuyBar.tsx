'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'

/**
 * 휴대폰 아래에 붙는 단추 — 상품 상세의 구매 바와 같은 자리다.
 *
 * 첫 장면과 마지막 문에는 같은 단추가 이미 있어 그 둘이 보이는 동안에는 숨긴다. 숨을 때는 `inert` 로
 * 키보드 순서에서도 뺀다.
 */
export default function StickyBuyBar() {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const targets = [document.querySelector('main > section:first-child'), document.getElementById('start')].filter(
      (el): el is HTMLElement => el instanceof HTMLElement
    )
    const onScreen = new Set<Element>()
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) onScreen.add(entry.target)
        else onScreen.delete(entry.target)
      }
      const start = document.getElementById('start')
      const passedEnd = start ? start.getBoundingClientRect().bottom < 0 : false
      setVisible(onScreen.size === 0 && !passedEnd)
    })
    targets.forEach(el => observer.observe(el))
    return () => observer.disconnect()
  }, [])

  return (
    <div
      inert={!visible}
      className={`fixed inset-x-0 bottom-0 z-40 bg-white/95 px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] shadow-[0_-8px_30px_rgba(26,19,64,0.12)] backdrop-blur transition-transform duration-300 lg:hidden ${
        visible ? 'translate-y-0' : 'translate-y-full'
      }`}
    >
      <Link
        href="/shop/products"
        className="bg-primary rounded-control flex h-13 items-center justify-center text-base font-semibold text-white"
      >
        가격 비교하러 가기
      </Link>
    </div>
  )
}
