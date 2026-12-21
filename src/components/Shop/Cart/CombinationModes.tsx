'use client'

import {
  COMBINATION_LABEL,
  type CombinationMode,
  type CombinationResult,
} from '@/lib/cart-combination'
// 이 칸은 발주기관에게만 보인다 — 카드의 금액은 발주기관이 실제로 내는 «업체별 계약 금액의 합» 이다(대표 2026-12-21).
// 요약의 «총 결제 금액»(`CartSummary`)과 같은 값이라 카드와 요약이 1원도 어긋나지 않는다.
import { directOrderAmounts as combinationAmounts } from '@/lib/direct-contracts'

interface CombinationModesProps {
  mode: CombinationMode
  byMode: Record<CombinationMode, CombinationResult | null>
  canSingle: boolean
  onChange: (mode: CombinationMode) => void
  /** 발주기관이 업체를 직접 고른 줄 수 — 그 줄은 어느 방식에서도 고른 업체로 간다 */
  pinnedCount?: number
}

const won = (n: number) => n.toLocaleString('ko-KR')

/**
 * 조합 방식 두 장(최저가 조합 / 업체 최소화) — 총액 옆에 **업체 수·배송 건수·계산서 장수**.
 *
 * 절감액만 크게 쓰면 담당자는 싼 조합을 고르고 나서 계산서 세 장에 놀란다. 서류 수를
 * 같은 크기로 나란히 두면 «6천 원 아끼고 계산서 두 장 더» 를 보고 고른다.
 * 발주기관이 줄마다 직접 고른 업체는 두 방식 모두 그대로 둔다 — 방식은 고르지 않은 줄에만 쓴다(`cart-combination.ts`).
 */
export default function CombinationModes({ mode, byMode, canSingle, onChange, pinnedCount = 0 }: CombinationModesProps) {
  const best = byMode.best!
  const single = byMode.single

  // 줄마다 최저가라도 배송비가 업체 수만큼 붙으면 한 곳으로 모는 편이 쌀 수 있다 —
  // 그때는 «절감» 이 아니라 «배송비까지는 단일 업체가 싸다» 라고 말해야 한다.
  // 금액은 청구 총액(부가세 포함) — 품목 줄(포함 단가 × 수량)·오른쪽 청구 예정 금액과 같은 축이다.
  const bestTotal = combinationAmounts(best).total
  const singleTotal = single ? combinationAmounts(single).total : null
  const diff = singleTotal !== null ? singleTotal - bestTotal : null
  // 배송비는 부가세 포함으로 말한다 — 면세 몫은 부가세 없음(`shipping-policy.ts`, 대표 2026-12-19)
  const allTaxFree = best.shippingTaxFree === best.shipping
  const bestShipping = `${won(combinationAmounts(best).shippingPayable ?? 0)}원(${allTaxFree ? '면세' : '부가세 포함'})`

  const cards: {
    key: CombinationMode
    result: CombinationResult | null
    note: string
    tone?: 'save'
  }[] = [
    {
      key: 'best',
      result: best,
      note:
        // 두 방식이 같은 금액이면(모두 한 업체로 모인 경우) 어느 쪽이 싸다고도, 배송비가 붙는다고도 말하지 않는다 —
        // 예전에는 «배송비 0원이 붙습니다» 가 떴다.
        diff === null || diff === 0
          ? '줄마다 가장 싼 업체'
          : diff > 0
            ? `단일 업체보다 ${won(diff)}원 절감`
            : `상품값은 최저지만 배송비 ${bestShipping}이 붙습니다`,
      tone: diff !== null && diff > 0 ? 'save' : undefined,
    },
    {
      key: 'single',
      result: single,
      note: single
        ? diff !== null && diff < 0
          ? `배송비까지 합치면 ${won(-diff)}원 더 쌉니다 · 계산서 ${single.supplierCount}장`
          : pinnedCount > 0
            ? // 직접 고른 줄이 다른 업체면 한 곳이 아니다 — 고르지 않은 줄만 한 업체로 모인다
              '고르지 않은 줄을 한 업체로 모읍니다'
            : '배송 1건 · 계산서 1장 · 검수 1번'
        : pinnedCount > 0
          ? '고르지 않은 품목을 한 곳에서 댈 수 있을 때만'
          : '모든 품목을 한 곳에서 댈 수 있을 때만',
      tone: diff !== null && diff < 0 ? 'save' : undefined,
    },
  ]

  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="업체 조합 방식">
        {cards.map(card => {
          const active = mode === card.key
          const disabled = card.key === 'single' && !canSingle
          const total = card.result ? combinationAmounts(card.result).total : null
          const n = card.result?.supplierCount ?? 0
          // 배송 건수는 배송 묶음 수(업체 + 배송조건) — 한 업체가 배송조건 둘을 쓰면 배송도 두 건이다
          const shipments = card.result?.shipmentCount ?? 0
          return (
            <button
              key={card.key}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={disabled}
              onClick={() => onChange(card.key)}
              className={`flex cursor-pointer flex-col gap-1.5 rounded-2xl border px-4 py-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                active ? 'border-primary bg-blue-tint' : 'border-border bg-white hover:bg-light-soft'
              }`}
            >
              <span className="text-text text-sm font-semibold">{COMBINATION_LABEL[card.key]}</span>
              {card.result && (
                <span className="text-muted flex flex-wrap gap-x-2.5 text-sm">
                  <span>업체 {n}곳</span>
                  <span>배송 {shipments}건</span>
                  <span>계산서 {n}장</span>
                </span>
              )}
              <span className="text-text text-lg font-semibold tabular-nums">
                {total !== null ? `${won(total)}원` : '—'}
              </span>
              <span
                className={`text-sm leading-5 ${
                  card.tone === 'save' && !disabled ? 'text-highlight-strong font-semibold' : 'text-muted'
                }`}
              >
                {card.note}
              </span>
            </button>
          )
        })}
      </div>
      {pinnedCount > 0 && (
        <p className="text-muted-strong mt-2 text-xs leading-5">
          직접 고른 줄 {pinnedCount}개는 두 방식 모두 고른 업체로 갑니다. 방식은 고르지 않은 줄에만 쓰입니다.
        </p>
      )}
    </div>
  )
}
