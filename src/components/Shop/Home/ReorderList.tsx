'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Check, ShoppingCart } from 'lucide-react'

import { useShop } from '@/app/providers/ShopProvider'
import type { Product } from '@/components/Shop/product.data'
import { quantityLabel, reorderNotice, reorderStep, type RepeatRow } from '@/lib/reorder'

interface Notice {
  itemId: string
  tone: 'ok' | 'error'
  text: string
  /** 세션이 끝나 상품을 못 읽었다 — 다시 로그인으로 */
  login?: boolean
}

/**
 * 지금 상품 정보를 읽는다 — 장바구니가 값을 맞출 때 쓰는 창구와 같다(`/api/shop/items?ids=`, 새 API 아님).
 * 수량만 지난 주문에서 오고, 가격·업체는 지금 값으로 담긴다. 없으면 null(몰에서 더 팔지 않는 품목).
 */
async function loadProduct(itemId: string): Promise<Product | null | 'login'> {
  const response = await fetch(`/api/shop/items?ids=${encodeURIComponent(itemId)}`)
  if (response.status === 401) return 'login'
  if (!response.ok) throw new Error(`items ${response.status}`)
  const data = (await response.json()) as { items?: Product[] }
  return data.items?.find(item => item.id === itemId) ?? null
}

/**
 * 반복 주문 품목 — 품목마다 «지난번 수량으로 담기».
 *
 * 장바구니 줄의 수량을 지난번 수량과 **같게 맞춘다**(더하지 않는다, `reorderStep`). 담은 뒤에는 그 줄 아래에
 * 무엇이 몇 개 담겼는지 알리고, 화면 읽기 프로그램에는 목록 위 알림 칸이 같은 말을 읽어 준다.
 * 업체는 고르지 않는다 — 지금 최저가로 담기고 장바구니가 조합을 정한다.
 */
export default function ReorderList({ rows }: { rows: RepeatRow[] }) {
  const { cartItems, addToCart, updateQuantity } = useShop()
  const [busy, setBusy] = useState<string | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)

  async function reorder(row: RepeatRow) {
    if (busy) return
    setBusy(row.itemId)
    setNotice(null)
    try {
      const product = await loadProduct(row.itemId)
      if (product === 'login') {
        setNotice({ itemId: row.itemId, tone: 'error', text: '로그인이 끝나 담지 못했습니다.', login: true })
        return
      }
      if (!product) {
        setNotice({ itemId: row.itemId, tone: 'error', text: '지금은 몰에서 팔지 않는 품목이라 담지 못했습니다.' })
        return
      }
      const inCart = cartItems.find(line => line.product.id === product.id)?.quantity ?? null
      const step = reorderStep(inCart, row.lastQuantity)
      if (step.kind === 'add') addToCart(product, step.quantity, null)
      else if (step.kind === 'set') updateQuantity(product.id, step.quantity)
      setNotice({ itemId: row.itemId, tone: 'ok', text: reorderNotice(step, row.unit) })
    } catch {
      setNotice({
        itemId: row.itemId,
        tone: 'error',
        text: '상품 정보를 불러오지 못해 담지 못했습니다. 잠시 뒤 다시 눌러 주세요.',
      })
    } finally {
      setBusy(null)
    }
  }

  const noticeRow = notice ? rows.find(row => row.itemId === notice.itemId) : undefined

  return (
    <>
      <p role="status" className="sr-only">
        {notice && noticeRow ? `${noticeRow.name}: ${notice.text}` : ''}
      </p>
      <ul className="divide-bg mt-1 divide-y">
        {rows.map(row => {
          const quantity = quantityLabel(row.lastQuantity, row.unit)
          const inCart = cartItems.find(line => line.product.id === row.itemId)?.quantity ?? null
          const done = inCart === row.lastQuantity
          const shown = notice?.itemId === row.itemId ? notice : null
          return (
            <li key={row.itemId} className="py-3">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                <div className="min-w-0 flex-1 basis-52">
                  <p className="text-text truncate text-sm font-medium">{row.name}</p>
                  <p className="text-muted text-xs">
                    {row.count}회 주문
                    {row.intervalDays ? ` · 약 ${row.intervalDays}일마다` : ''} · 지난번 {quantity}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => reorder(row)}
                  disabled={busy !== null}
                  className={`inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition-colors disabled:cursor-wait disabled:opacity-60 ${
                    done
                      ? 'bg-highlight-soft text-highlight-strong'
                      : 'text-primary ring-primary/35 hover:bg-blue-tint-2 bg-white ring-1'
                  }`}
                >
                  {done ? (
                    <Check size={16} strokeWidth={1.8} aria-hidden="true" />
                  ) : (
                    <ShoppingCart size={16} strokeWidth={1.4} aria-hidden="true" />
                  )}
                  <span className="sr-only">{row.name} </span>
                  {busy === row.itemId ? '담는 중…' : done ? `${quantity} 담김` : '지난번 수량으로 담기'}
                </button>
              </div>
              {shown && (
                <p
                  className={`mt-2 rounded-lg px-3 py-2 text-sm leading-5 ${
                    shown.tone === 'ok' ? 'bg-highlight-soft text-highlight-strong' : 'bg-[#FDECEC] text-[#B3261E]'
                  }`}
                >
                  {shown.text}{' '}
                  {shown.tone === 'ok' && (
                    <Link href="/shop/cart" className="font-semibold whitespace-nowrap underline">
                      장바구니 보기
                    </Link>
                  )}
                  {shown.login && (
                    <Link href="/login?next=/shop" className="font-semibold whitespace-nowrap underline">
                      다시 로그인
                    </Link>
                  )}
                </p>
              )}
            </li>
          )
        })}
      </ul>
    </>
  )
}
