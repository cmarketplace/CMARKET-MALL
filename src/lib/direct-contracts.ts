import { calculateCartAmounts, type AmountLine, type CartAmounts } from '@/lib/cart-amounts'
import { shippingPartsOf } from '@/lib/shipping-policy'

/**
 * 공급사 직접 구매 — **공급사마다 따로 서는 계약의 금액**. 순수 함수만 둔다.
 *
 * 발주기관 주문은 공급사와 직접 계약한다(대표 2026-12-16). 주문 한 건에 공급사가 여럿이면 세모가 공급사마다
 * 계약을 세우고(`open-mall-contract.ts` `buildOpenMallContractDraft`), 계산서도 공급사마다 한 장이다. 그 계약 금액은
 * 그 공급사의 줄과 그 공급사 몫 배송비만으로 다시 셈한다(세모 `splitLinesBySupplier` — 부가세도 공급사마다 한 번).
 * 결제 화면의 «공급사별 금액» 이 같은 규칙으로 이 파일에서 나온다: 금액 산식은 `calculateCartAmounts`, 배송비는
 * 그 공급사의 배송 묶음(업체 + 배송조건)들을 `shippingPartsOf` 로 모은 세 몫이다.
 *
 * 부가세를 공급사마다 사사오입하므로 공급사별 금액을 더하면 주문 전체 금액(한 번에 셈)과 몇 원 다를 수 있다.
 * 화면은 그 차이를 숨기지 않는다(`directContractsGap`).
 */

/** 금액 줄 + 어느 공급사 몫인가. */
export interface DirectContractLine extends AmountLine {
  /** 공급사 열쇠(`offer-pricing.ts` `supplierKey`) — 계약·계산서는 이 값으로 나뉜다. */
  supplierKey: string
  /** 화면에 걸 공급사 이름(`supplierLabel`) */
  label: string
}

/** 배송 묶음 하나(업체 + 배송조건) — 장바구니 조합(`cart-combination.ts` `SupplierGroup`)과 같은 칸. */
export interface DirectContractShipment {
  supplierKey: string
  shippingFee: number
  shippingIncludesVat: boolean
  shippingTaxFree: number
  /** 손님이 이 묶음에 내는 배송비(부가세 포함) */
  shippingPayable: number
}

export interface DirectContract {
  supplierKey: string
  label: string
  /** 이 계약의 품목 수 */
  lineCount: number
  /** 이 계약의 공급가액·부가세·배송비·합계(부가세·배송비 포함) */
  amounts: CartAmounts
  /** 이 공급사에 내는 배송비(부가세 포함, 묶음 여럿이면 합) — 0 이면 무료 */
  shippingPayable: number
  /** 이 공급사의 배송 건수(배송조건이 둘이면 2) */
  shipmentCount: number
}

/**
 * 줄과 배송 묶음 → 공급사별 계약 금액. 순서는 줄에 처음 나온 순서다(결제 화면의 품목 순서와 같다).
 * 줄이 없는 공급사의 배송 묶음은 계약이 없으므로 버린다.
 */
export function directContracts(
  lines: readonly DirectContractLine[],
  shipments: readonly DirectContractShipment[],
): DirectContract[] {
  const bySupplier = new Map<string, DirectContractLine[]>()
  for (const line of lines) {
    const group = bySupplier.get(line.supplierKey)
    if (group) group.push(line)
    else bySupplier.set(line.supplierKey, [line])
  }

  return [...bySupplier.entries()].map(([supplierKey, group]) => {
    const own = shipments.filter(shipment => shipment.supplierKey === supplierKey)
    return {
      supplierKey,
      label: group[0].label,
      lineCount: group.length,
      amounts: calculateCartAmounts(group, { shippingParts: shippingPartsOf(own) }),
      shippingPayable: own.reduce((sum, shipment) => sum + shipment.shippingPayable, 0),
      shipmentCount: own.length,
    }
  })
}

/**
 * 공급사별 금액의 합 − 주문 전체 금액. 부가세를 공급사마다 사사오입해서 생기는 몇 원이다(0 이면 같다).
 * 화면은 0 이 아닐 때만 «더하면 N원 다릅니다» 를 적는다.
 */
export function directContractsGap(contracts: readonly DirectContract[], orderTotal: number): number {
  return contracts.reduce((sum, contract) => sum + contract.amounts.total, 0) - orderTotal
}
