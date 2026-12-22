'use client'

import { useMemo, useSyncExternalStore } from 'react'

import { useShop } from '@/app/providers/ShopProvider'
import {
  combine,
  singleSupplierCandidates,
  type CombinationInput,
  type CombinationMode,
  type CombinationResult,
} from '@/lib/cart-combination'
import { cartPlanStoreFor, type CartPlan } from '@/lib/cart-plan'
import type { CartLine } from '@/lib/cart'
import { forDirectContract } from '@/lib/direct-offers'

export interface CartCombination {
  plan: CartPlan
  cartItems: CartLine[]
  /** 주문에 들어가는 줄(선택 해제한 것 제외) */
  selected: CartLine[]
  inputs: CombinationInput[]
  /** 지금 모드로 계산한 결과 */
  result: CombinationResult
  /** 두 모드를 나란히 비교할 때 쓰는 값. «업체 최소화» 가 성립하지 않으면 `single` 은 null. */
  byMode: Record<CombinationMode, CombinationResult | null>
  canSingle: boolean
  setMode: (mode: CombinationMode) => void
  toggleSelect: (productId: string) => void
  setAllSelected: (selected: boolean) => void
}

/**
 * 장바구니 → 업체 조합 — 장바구니 화면과 결제 화면이 **같은 훅**으로 같은 값을 본다.
 *
 * 순수 계산은 `cart-combination.ts` 에 있고, 여기는 저장소 셋(장바구니 줄·계획·선택)을
 * 묶어 한 번에 계산해 줄 뿐이다.
 *
 * 업체는 조합 방식(최저가 조합 / 업체 최소화)이 정하되, 발주기관이 상세·장바구니에서 **직접 고른 업체**
 * (`CartLine.offerId`)가 있는 줄은 방식과 상관없이 그 업체로 간다(대표 2026-12-20 «업체 고르도록 둬»).
 *
 * `lowestOnly` — 공급기업(공급사·직원) 손님. 업체도 조합 방식도 고르지 않는다(세모가 무조건 최저가로 확정한다):
 * 저장된 조합 방식과 줄에 남은 고른 업체를 **무시하고** 최저가 조합 하나로 계산한다. 저장값은 지우지 않는다.
 */
export function useCartCombination({ lowestOnly = false }: { lowestOnly?: boolean } = {}): CartCombination {
  const { cartItems, cartOwner } = useShop()
  // 계획(모드·뺀 줄)도 장바구니와 같은 사람의 것을 본다.
  const planStore = cartPlanStoreFor(cartOwner)
  const plan = useSyncExternalStore(planStore.subscribe, planStore.getSnapshot, planStore.getServerSnapshot)

  // 공급기업이 아니면 발주기관이다 — 직접 계약을 받지 않는 업체의 오퍼를 빼고 조합한다(대표 2026-12-21, `direct-offers.ts`).
  // 그래서 최저가 조합·업체 최소화가 그 업체로 떨어지지 않는다. 저장된 장바구니 줄은 그대로다.
  const selected = useMemo(
    () =>
      cartItems
        .filter(line => !plan.deselectedIds.includes(line.product.id))
        .map(line => (lowestOnly ? line : { ...line, product: forDirectContract(line.product) })),
    [cartItems, plan.deselectedIds, lowestOnly],
  )

  const inputs = useMemo<CombinationInput[]>(
    () =>
      selected.map(line => ({
        product: line.product,
        quantity: line.quantity,
        offerId: lowestOnly ? null : (line.offerId ?? null),
      })),
    [selected, lowestOnly],
  )

  const canSingle = useMemo(
    () => !lowestOnly && singleSupplierCandidates(inputs).length > 0,
    [inputs, lowestOnly],
  )

  const byMode = useMemo<Record<CombinationMode, CombinationResult | null>>(
    () => ({
      best: combine(inputs, 'best'),
      single: canSingle ? combine(inputs, 'single') : null,
    }),
    [inputs, canSingle],
  )

  // «업체 최소화» 가 성립하지 않는 장바구니에서 그 모드가 저장돼 있으면 최저가 조합으로 본다.
  // 공급기업은 모드 자체가 없다 — 언제나 최저가 조합.
  const effectiveMode: CombinationMode = !lowestOnly && plan.mode === 'single' && canSingle ? 'single' : 'best'
  const result = byMode[effectiveMode] ?? byMode.best!

  return {
    plan: { ...plan, mode: effectiveMode },
    cartItems,
    selected,
    inputs,
    result,
    byMode,
    canSingle,
    setMode: planStore.setMode,
    toggleSelect: productId =>
      planStore.setDeselectedIds(
        plan.deselectedIds.includes(productId)
          ? plan.deselectedIds.filter(id => id !== productId)
          : [...plan.deselectedIds, productId],
      ),
    setAllSelected: all =>
      planStore.setDeselectedIds(all ? [] : cartItems.map(line => line.product.id)),
  }
}
