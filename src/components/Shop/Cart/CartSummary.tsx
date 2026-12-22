'use client'

import { useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { FileText } from 'lucide-react'

import { useShop } from '@/app/providers/ShopProvider'
import { amountRows } from '@/lib/cart-amounts'
import { combinationAmounts, type CombinationInput, type CombinationMode, type CombinationResult } from '@/lib/cart-combination'
import { directOrderAmounts } from '@/lib/direct-contracts'
import { acceptsDirectContract } from '@/lib/direct-offers'
import {
  LoginRequiredError,
  requestQuote,
} from '@/lib/place-order'
import { isQuoteValid } from '@/lib/quote-types'
import { activeQuoteStoreFor } from '@/lib/remembered'

interface CartSummaryProps {
  result: CombinationResult
  inputs: CombinationInput[]
  mode: CombinationMode
  /** 업체가 전부 익명(제한 고객·미제공) — 업체·배송·계산서 수와 업체별 소계를 그리지 않는다. */
  anonymous?: boolean
  /** 공급기업 — 안전결제뿐이라 계산서는 업체 수와 무관하게 씨마켓 발행 1장이다(직접 구매 없음). */
  safeOnly?: boolean
}

const won = (n: number) => n.toLocaleString('ko-KR')

const formatDate = (iso: string) =>
  new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', timeZone: 'Asia/Seoul' }).format(
    new Date(iso),
  )

/**
 * 장바구니 요약 — 금액 · 업체/배송/계산서 수 · 견적서 · 결제 화면으로.
 *
 * 주문은 여기서 내지 않는다. 계약 상대와 결제를 보여 주고 주문을 확정하는 화면이
 * 따로 있고(`/shop/checkout`), 배송지도 거기서 적는다. 여기가 하는 일은 «얼마인가» 와
 * «견적서 먼저 받을 것인가» 둘이다. 발주기관은 업체와 직접 계약하므로(대표 2026-12-16) 계산서가 업체 수만큼이다.
 *
 * 금액은 `cart-amounts.ts` 만 쓴다(배송비 포함 총액 = 청구 예정액).
 */
export default function CartSummary({
  result,
  inputs,
  mode,
  anonymous = false,
  safeOnly = false,
}: CartSummaryProps) {
  const { cartOwner } = useShop()
  const quoteStore = activeQuoteStoreFor(cartOwner)
  const activeQuote = useSyncExternalStore(quoteStore.subscribe, quoteStore.getSnapshot, quoteStore.getServerSnapshot)
  const [isQuoting, setIsQuoting] = useState(false)
  const [quoteError, setQuoteError] = useState<string | null>(null)
  const [needsLogin, setNeedsLogin] = useState(false)

  const count = result.lines.reduce((sum, line) => sum + line.quantity, 0)
  // 발주기관은 업체마다 따로 계약·계산서를 받으므로 업체별 계약 금액의 합이 내는 돈이다(대표 2026-12-21). 기업은 한 번에 셈한 값.
  const amounts = safeOnly ? combinationAmounts(result) : directOrderAmounts(result)
  // 배송비는 부가세 포함으로 보인다 — 면세 몫은 부가세 없음(`amountRows`, 대표 2026-12-19)
  const rows = amountRows(amounts, { shippingTaxFree: result.shippingTaxFree })
  const hasSelection = result.lines.length > 0
  // 발주기관 — 직접 계약을 받지 않는 업체로 잡힌 묶음(파는 곳이 모두 그런 상품)은 계약이 서지 않아 업체·배송·계산서 수와
  // 업체별 소계에서 뺀다(대표 2026-12-22 «살 수 없는 값은 보이지 않는다»). 기업은 그대로.
  const groups = safeOnly ? result.groups : result.groups.filter(group => acceptsDirectContract(group.offer))
  const n = safeOnly ? result.supplierCount : new Set(groups.map(group => group.supplierKey)).size
  // 배송은 묶음(업체 + 배송조건)마다 한 건 — 한 업체가 조건 둘을 쓰면 «업체 1곳 · 배송 2건»
  const shipments = safeOnly ? result.shipmentCount : groups.length
  const groupsPerSupplier = new Map<string, number>()
  for (const group of groups) groupsPerSupplier.set(group.supplierKey, (groupsPerSupplier.get(group.supplierKey) ?? 0) + 1)
  const seenPerSupplier = new Map<string, number>()
  const groupLabel = (group: (typeof result.groups)[number]) => {
    if ((groupsPerSupplier.get(group.supplierKey) ?? 1) < 2) return group.label
    const index = (seenPerSupplier.get(group.supplierKey) ?? 0) + 1
    seenPerSupplier.set(group.supplierKey, index)
    return `${group.label} 묶음 ${index}`
  }
  const quoteStillValid = activeQuote ? isQuoteValid(activeQuote) : false

  const handleQuote = async () => {
    if (!hasSelection || isQuoting) return
    setQuoteError(null)
    setNeedsLogin(false)
    setIsQuoting(true)
    try {
      const quote = await requestQuote({
        kind: 'CART',
        route: null,
        mode,
        // 발주기관이 고른 업체는 줄에 실어 보낸다(공급기업은 `useCartCombination` 이 이미 비웠다)
        items: inputs.map(input => ({
          itemId: input.product.id,
          quantity: input.quantity,
          offerId: input.offerId ?? null,
        })),
      })
      quoteStore.set(quote)
    } catch (error) {
      if (error instanceof LoginRequiredError) setNeedsLogin(true)
      else setQuoteError(error instanceof Error ? error.message : '견적서를 발급하지 못했습니다.')
    } finally {
      setIsQuoting(false)
    }
  }

  return (
    <aside className="rounded-2xl bg-light-soft p-6">
      <div className="space-y-3 rounded-xl bg-white p-4 text-sm">
        <div className="flex items-center justify-between">
          <span className="text-muted">선택 상품</span>
          <span className="text-text font-medium">
            {result.lines.length}종 / {count}개
          </span>
        </div>

        {/* 서류 수 — 절감액과 같은 무게로 */}
        {hasSelection && !anonymous && (
          <div className="border-bg grid grid-cols-3 gap-2 border-y border-dashed py-3 text-center">
            {[
              ['업체', `${n}곳`],
              ['배송', `${shipments}건`],
              ['계산서', n > 1 && !safeOnly ? `${n}장` : '1장'],
            ].map(([label, value]) => (
              <div key={label}>
                <p className="text-muted text-sm">{label}</p>
                <p className="text-text mt-0.5 text-sm font-semibold">{value}</p>
              </div>
            ))}
          </div>
        )}

        {/* 업체별 소계 */}
        {groups.length > 0 && !anonymous && (
          <ul className="space-y-1.5">
            {groups.map(group => (
              <li key={group.key} className="flex items-center justify-between gap-3 text-sm">
                <span className="text-text inline-flex min-w-0 items-center gap-1.5">
                  <span aria-hidden="true" className="bg-primary h-1.5 w-1.5 shrink-0 rounded-full" />
                  <span className="truncate">
                    {groupLabel(group)} · {group.lineCount}품목
                  </span>
                </span>
                <span className="text-muted shrink-0 tabular-nums">
                  {won(group.customerAmount)}원
                  {group.shippingPayable > 0 ? ` +배송 ${won(group.shippingPayable)}원` : ''}
                </span>
              </li>
            ))}
          </ul>
        )}

        <div className="border-bg space-y-2 border-t border-dashed pt-3">
          {rows.map(row => (
            <div key={row.key} className="flex items-center justify-between gap-3">
              <span className="text-muted shrink-0">
                {row.key === 'supply' ? '공급가액' : row.key === 'vat' ? '부가세 10%' : `배송비${anonymous ? '' : ` (${shipments}건)`}`}
              </span>
              <span className="text-text text-right font-medium tabular-nums">{row.text}</span>
            </div>
          ))}
        </div>
      </div>

      {/* 금액 이름은 «총 결제 금액» 하나(결제 화면·영수증·주문 내역과 같다). 공급기업(`safeOnly`)은 후불이 없어
        * 주문을 확정할 때 결제한다 — «지금 결제하지 않습니다» 는 후불로 사는 발주기관에게만 맞는 말이다. */}
      <div className="mt-6 flex items-end justify-between">
        <span className="text-text font-semibold">총 결제 금액</span>
        <strong className="text-primary text-2xl font-semibold tabular-nums">{won(amounts.total)}원</strong>
      </div>
      <p className="text-muted mt-1 text-right text-sm leading-5">
        부가세 포함 ·{' '}
        <strong className="font-semibold">
          {safeOnly ? '주문을 확정할 때 결제합니다' : '지금 결제하지 않습니다'}
        </strong>
      </p>

      {/* 견적서 — 결재용 종이를 먼저 */}
      {activeQuote && (
        <div
          className={`mt-4 rounded-xl px-4 py-3 text-sm leading-5 ${
            quoteStillValid ? 'bg-highlight-soft text-highlight-strong' : 'bg-bg text-muted'
          }`}
        >
          <p className="flex items-center gap-1.5 font-semibold">
            <FileText size={14} />
            견적서 {activeQuote.quoteNo}
          </p>
          <p className="mt-0.5">
            {quoteStillValid
              ? `${formatDate(activeQuote.validUntil)}까지 총액 ${won(activeQuote.total)}원 잠금 · 결재 후 이 번호로 주문`
              : '유효기간이 지났습니다. 다시 발급해 주세요.'}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {['견적서', '내부 결재', '견적번호로 주문'].map((step, index) => (
              <span key={step} className="rounded-full bg-white px-2 py-0.5 text-sm">
                {index + 1}. {step}
              </span>
            ))}
          </div>
          {/* 번호만으로는 품의에 붙일 종이가 없다 — 견적서 화면에서 보고·인쇄(PDF)·그 견적으로 주문 */}
          <Link
            href={`/shop/quotes/${encodeURIComponent(activeQuote.quoteNo)}`}
            className="text-text hover:bg-bg mt-3 flex min-h-11 items-center justify-center rounded-full bg-white px-4 text-sm font-semibold transition-colors"
          >
            견적서 보기 · 인쇄 ›
          </Link>
        </div>
      )}

      {needsLogin && (
        <p className="mt-4 rounded-xl bg-highlight-soft px-4 py-3 text-sm leading-6 text-highlight-strong">
          견적서에는 기관·담당자가 실려야 합니다.{' '}
          <Link href="/login?next=/shop/cart" className="font-semibold underline underline-offset-2">
            씨마켓 계정으로 로그인
          </Link>
        </p>
      )}

      {quoteError && (
        <p role="alert" className="mt-4 rounded-xl bg-[#FDECEC] px-4 py-3 text-sm leading-5 text-[#B3261E]">
          {quoteError}
        </p>
      )}

      <div className="mt-6 flex flex-col gap-2.5">
        <button
          type="button"
          onClick={handleQuote}
          disabled={!hasSelection || isQuoting}
          className="text-text hover:bg-bg w-full cursor-pointer rounded-full border border-border bg-white px-6 py-3.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isQuoting ? '견적서를 만드는 중…' : activeQuote && quoteStillValid ? '견적서 다시 발급' : '견적서 발급 · 가격 7일 잠금'}
        </button>
        <Link
          href="/shop/checkout"
          aria-disabled={!hasSelection}
          className={`w-full rounded-full px-6 py-4 text-center text-sm font-semibold transition-all duration-200 ${
            hasSelection
              ? 'bg-primary hover:bg-primary-dark text-white hover:-translate-y-0.5'
              : 'bg-bg text-muted pointer-events-none'
          }`}
        >
          {hasSelection ? (safeOnly ? '주문 방법 선택으로' : '주문서 작성하기') : '주문할 상품을 선택하세요'}
        </Link>
      </div>
    </aside>
  )
}
