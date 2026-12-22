import type { Product } from '@/components/Shop/product.data'
import { noDirectSupplier, nonDirectOffers } from '@/lib/direct-offers'
import { supplierLabel } from '@/lib/offer-pricing'

/**
 * 발주기관 장바구니 줄 밑 한 줄 — 직접 계약을 받지 않는 업체(대표 2026-12-21).
 *
 * 그 업체는 조합(최저가 조합·업체 최소화)에서 이미 빠졌다(`useCartCombination` → `forDirectContract`). 여기서는 왜 그 업체가
 * 안 잡히는지 이름을 적어 고를 수 없음을 알리고, 파는 업체가 모두 그렇다면 이 상품은 주문할 수 없다고 말한다 — 결제 화면까지
 * 가서야 막히지 않게. 줄에 남은 원래 상품(걸러지기 전)을 받는다.
 */
export default function DirectContractNote({ product }: { product: Product }) {
  const excluded = nonDirectOffers(product)
  if (excluded.length === 0) return null
  const names = [...new Set(excluded.map(supplierLabel))].join(', ')

  if (noDirectSupplier(product)) {
    return (
      <p role="alert" className="mt-1.5 rounded-lg bg-[#FDECEC] px-4 py-2.5 text-sm leading-5 break-keep text-[#B3261E]">
        <strong className="font-semibold">발주기관은 이 상품을 주문할 수 없습니다</strong> — 파는 업체({names})가 모두 직접
        계약을 받지 않는 업체입니다. 장바구니에서 빼고 주문해 주세요.
      </p>
    )
  }
  return (
    <p className="text-muted mt-1.5 px-1 text-xs leading-5 break-keep">
      직접 계약을 받지 않는 업체: {names} — 고를 수 없어 업체 조합에서 뺐습니다.
    </p>
  )
}
