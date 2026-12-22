'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { FileText, ShoppingCart } from 'lucide-react'

import { useShop } from '@/app/providers/ShopProvider'
import type { Product } from '@/components/Shop/product.data'
import { cartPlanStoreFor } from '@/lib/cart-plan'
import { formatKDateTime } from '@/lib/kdate'
import { LoginRequiredError, requestQuote } from '@/lib/place-order'
import {
  cartHoldsQuote,
  isCartQuote,
  planQuoteCart,
  reissueCombination,
  type QuoteCartPlan,
} from '@/lib/quote-document'
import type { StorefrontQuote } from '@/lib/quote-types'
import { activeQuoteStoreFor } from '@/lib/remembered'

/** 견적서 품목의 지금 상품 정보(공급사별 값 포함) — 장바구니가 쓰는 것과 같은 창구(`/api/shop/items?ids=`). */
async function loadProducts(ids: string[]): Promise<Product[]> {
  const response = await fetch(`/api/shop/items?ids=${encodeURIComponent(ids.join(','))}`, { cache: 'no-store' })
  if (response.status === 401) throw new LoginRequiredError()
  const payload = (await response.json().catch(() => null)) as { items?: Product[]; message?: string } | null
  if (!response.ok || !Array.isArray(payload?.items)) {
    throw new Error(payload?.message ?? '상품 정보를 불러오지 못했습니다. 잠시 후 다시 눌러 주세요.')
  }
  return payload.items
}

type Confirming = Extract<QuoteCartPlan, { ok: true }>

/**
 * 견적서 아래 주문 칸(화면 전용 — 인쇄에는 나가지 않는다).
 *
 *   유효한 장바구니 견적   «이 견적으로 주문» — 장바구니를 견적서 품목·수량·업체로 다시 세우고 결제 화면으로.
 *                         결제 화면은 «견적서 = 지금 조합» 일 때 견적번호를 실어 보내고, 세모가 견적서의
 *                         오퍼·단가로 주문을 잠근다(README «견적번호로 주문»). 지금 장바구니가 견적서와 다르면
 *                         덮어쓰기 전에 한 번 묻는다(두 번 누름).
 *   유효기간 지남        주문 단추 대신 «같은 품목으로 다시 발급» — 지금 단가로 새 견적서를 받는다.
 *   구독 견적서          주문서로 잇지 않는다 — 정기구독에서 신청한다.
 */
export default function QuoteActions({
  quote,
  valid,
  lowestOnly,
}: {
  quote: StorefrontQuote
  valid: boolean
  lowestOnly: boolean
}) {
  const router = useRouter()
  const { cartItems, clearCart, addToCart, cartOwner } = useShop()
  const [busy, setBusy] = useState<'order' | 'reissue' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [needsLogin, setNeedsLogin] = useState(false)
  const [confirming, setConfirming] = useState<Confirming | null>(null)
  /** 유효기간 안이어도 견적서 그대로 다시 세울 수 없으면(업체가 판매를 접는 등) «다시 발급» 을 내놓는다. */
  const [reissueOffered, setReissueOffered] = useState(false)

  const loginHref = `/login?next=${encodeURIComponent(`/shop/quotes/${encodeURIComponent(quote.quoteNo)}`)}`

  const fail = (caught: unknown, fallback: string) => {
    if (caught instanceof LoginRequiredError) {
      setNeedsLogin(true)
      return
    }
    setError(caught instanceof Error ? caught.message : fallback)
  }

  const explain = (plan: Exclude<QuoteCartPlan, { ok: true }>) =>
    plan.reason === 'MISSING'
      ? `지금 팔지 않는 품목이 있어 이 견적으로 주문할 수 없습니다: ${plan.missing.join(', ')}. 장바구니에서 품목을 고른 뒤 견적서를 다시 발급해 주세요.`
      : '견적서를 낸 뒤 공급사 판매 조건이 바뀌어 이 견적으로 주문할 수 없습니다. 같은 품목으로 다시 발급해 주세요.'

  /** 장바구니를 견적서로 바꾸고 결제 화면으로. 견적서는 «활성 견적서» 로 들고 간다(장바구니 견적과 같은 자리). */
  const apply = (plan: Confirming) => {
    setBusy('order')
    clearCart()
    for (const line of plan.lines) addToCart(line.product, line.quantity, line.offerId)
    const cartPlan = cartPlanStoreFor(cartOwner)
    cartPlan.setMode(plan.mode)
    cartPlan.setDeselectedIds([])
    activeQuoteStoreFor(cartOwner).set(quote)
    router.push('/shop/checkout')
  }

  const handleOrder = async () => {
    if (busy) return
    setError(null)
    setNeedsLogin(false)
    setBusy('order')
    try {
      const products = await loadProducts(quote.lines.map(line => line.itemId))
      const plan = planQuoteCart(quote, products, { lowestOnly })
      if (!plan.ok) {
        setError(explain(plan))
        setReissueOffered(plan.reason === 'CHANGED')
        setBusy(null)
        return
      }
      // 장바구니가 비었거나 이미 견적서 그대로면 잃을 것이 없다 — 묻지 않고 간다.
      if (cartItems.length === 0 || cartHoldsQuote(quote, cartItems)) {
        apply(plan)
        return
      }
      setConfirming(plan)
      setBusy(null)
    } catch (caught) {
      fail(caught, '주문서를 준비하지 못했습니다.')
      setBusy(null)
    }
  }

  const handleReissue = async () => {
    if (busy) return
    setError(null)
    setNeedsLogin(false)
    setBusy('reissue')
    try {
      const products = await loadProducts(quote.lines.map(line => line.itemId))
      const plan = planQuoteCart(quote, products, { lowestOnly })
      const combination = reissueCombination(quote, plan)
      if (!combination) {
        if (!plan.ok) setError(explain(plan))
        setBusy(null)
        return
      }
      const next = await requestQuote({ kind: 'CART', route: quote.route, ...combination })
      router.push(`/shop/quotes/${encodeURIComponent(next.quoteNo)}`)
    } catch (caught) {
      fail(caught, '견적서를 다시 발급하지 못했습니다.')
      setBusy(null)
    }
  }

  const reissueButton = (
    <button
      type="button"
      onClick={handleReissue}
      disabled={busy !== null}
      className="bg-primary hover:bg-primary-dark mt-4 flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
    >
      <FileText size={16} strokeWidth={2} aria-hidden="true" />
      {busy === 'reissue' ? '새 견적서를 만드는 중…' : '같은 품목으로 다시 발급'}
    </button>
  )

  if (!isCartQuote(quote)) {
    return (
      <section aria-label="구독 견적서 안내" className="bg-light-soft mt-6 rounded-2xl p-5">
        <h2 className="text-text text-base font-semibold">구독 견적서입니다</h2>
        <p className="text-muted mt-1 text-sm leading-6">
          {valid
            ? '구독 견적서는 주문서로 바로 이어지지 않습니다. 결재가 끝난 뒤 신청하는 방법은 몰 홈의 정기구독에서 안내합니다.'
            : '유효기간이 지났습니다. 몰 홈의 정기구독에서 견적서를 다시 받아 주세요.'}
        </p>
        <Link
          href="/shop#subscribe"
          className="bg-primary hover:bg-primary-dark mt-4 inline-flex min-h-11 items-center rounded-full px-6 text-sm font-semibold text-white transition-colors"
        >
          정기구독으로
        </Link>
      </section>
    )
  }

  return (
    <section aria-label="이 견적으로 주문" className="bg-light-soft mt-6 rounded-2xl p-5">
      {valid ? (
        <>
          <h2 className="text-text text-base font-semibold">이 견적으로 주문</h2>
          <p className="text-muted mt-1 text-sm leading-6">
            {formatKDateTime(quote.validUntil)}까지 견적서 단가로 주문할 수 있습니다. 결재가 끝났으면 눌러 주세요 —
            장바구니를 견적서 품목 {quote.lines.length}종으로 맞추고 주문서로 갑니다. 품목이나 수량을 바꾸면
            견적서 단가가 적용되지 않습니다.
          </p>

          {confirming ? (
            <div role="alert" className="mt-4 rounded-xl border border-border bg-white p-4">
              <p className="text-text text-sm leading-6 font-semibold">
                장바구니에 담긴 {cartItems.length}종을 이 견적서의 {quote.lines.length}종으로 바꿉니다.
              </p>
              <p className="text-muted mt-1 text-sm leading-6">
                지금 장바구니에 담긴 것은 사라집니다. 따로 사려던 품목이 있으면 주문을 마친 뒤 다시 담아 주세요.
              </p>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={() => apply(confirming)}
                  disabled={busy !== null}
                  className="bg-primary hover:bg-primary-dark flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <ShoppingCart size={16} strokeWidth={2} aria-hidden="true" />
                  장바구니 바꾸고 주문서로
                </button>
                <button
                  type="button"
                  onClick={() => setConfirming(null)}
                  className="text-muted-strong hover:bg-bg flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-full border border-border bg-white px-5 text-sm font-semibold transition-colors"
                >
                  그대로 두기
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleOrder}
              disabled={busy !== null}
              className="bg-primary hover:bg-primary-dark mt-4 flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
            >
              <ShoppingCart size={16} strokeWidth={2} aria-hidden="true" />
              {busy === 'order' ? '주문서를 준비하는 중…' : '이 견적으로 주문'}
            </button>
          )}
        </>
      ) : (
        <>
          <h2 className="text-text text-base font-semibold">유효기간이 지난 견적서입니다</h2>
          <p className="text-muted mt-1 text-sm leading-6">
            이 견적서로는 주문할 수 없습니다. 같은 품목·수량으로 다시 발급하면 지금 단가로 새 견적서가 나옵니다.
          </p>
          {reissueButton}
        </>
      )}

      {needsLogin && (
        <p className="bg-highlight-soft text-highlight-strong mt-4 rounded-xl px-4 py-3 text-sm leading-6">
          로그인이 끊겼습니다.{' '}
          <Link href={loginHref} className="font-semibold underline underline-offset-2">
            다시 로그인
          </Link>
        </p>
      )}
      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-[#FDECEC] px-4 py-3 text-sm leading-6 text-[#B3261E]">
          {error}
        </p>
      )}
      {valid && reissueOffered && reissueButton}
    </section>
  )
}
