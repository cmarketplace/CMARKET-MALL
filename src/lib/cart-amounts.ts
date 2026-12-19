import type { Product } from '@/components/Shop/product.data'

/**
 * 장바구니 금액 계산 — **이 쇼핑몰 금액의 유일한 정본**.
 *
 * 순수 함수만 둔다(React·저장소·부수효과 없음). 장바구니 요약·견적서·주문 접수(서버)·
 * 영수증이 **전부 이 파일만** 쓴다. 화면과 전표가 각자 계산하면 언젠가 갈린다.
 *
 * ## 산식은 씨마켓·세모와 같다 (KCL 몰 `cart-amounts.ts` 에서 가져온 규칙)
 *
 * - **반올림은 사사오입**(`Math.round`). 씨마켓 `bid-rules/vat.ts` 와 같다.
 * - **부가세는 축마다 «합계» 에서 한 번만 분리한다.** 줄마다 나눠 더하면 문서끼리
 *   (행수/2)원까지 어긋난다 — 씨마켓이 2026-08-01 에 그룹 1회 분리로 통일한 이유.
 *
 * ## 가격 축 — 줄마다 둘 중 하나
 *
 * - **별도 줄**: 단가가 공급가액이다(부가세 별도). 부가세는 별도 줄 합(+배송비)에서 한 번 산출한다.
 * - **포함 줄**: 업체가 부가세 포함가로 정한 품목이다. 세모 피드가 원래 포함가(`grossPrice`)를
 *   함께 주면 그 값을 쓴다. 포함가 합이 곧 청구액이고, 공급가액은 합계에서 한 번 역산한다
 *   (round(합 ÷ 1.1)), 부가세는 나머지다.
 *
 * 포함가로 정한 물건을 공급가액(6,000 ÷ 1.1 → 5,455)으로만 받아 10%를 더하면 버려진 0.45원이
 * 수량만큼 불어난다 — 6,000원 × 100개가 600,050원이 됐다(2026-12-16). 그래서 포함가가 오면
 * 포함가로 계산한다. 세모 주문(`storefront-order-amounts.ts`)도 같은 두 축으로 계산한다.
 *
 * ## 면세
 *
 * 세모 `taxCategory` 가 EXEMPT·ZERO_RATED 인 줄은 부가세 0 이다. 포함가로 적었더라도 포함된
 * 부가세가 없으므로 공급가액은 그 값 그대로다(1.1 로 나누면 면세 상품이 9% 싸게 팔린다).
 *
 * 세 축을 따로 계산해 더한다 — 세모 주문 금액과 1원까지 같게 하려고 같은 순서를 따른다.
 * 어느 경우에도 공급가액 + 부가세 = 합계다.
 *
 * ## 단가는 줄이 정한다
 *
 * 예전에는 `product.basePrice` 였다(항상 최저가). 이제 손님이 업체를 고를 수 있어
 * 줄마다 `unitPrice` 가 있다. 옛 호출(basePrice 만 있는 줄)도 받는다.
 *
 * ## 배송비
 *
 * 배송 묶음(업체 + 배송조건)마다 붙는다(`shipping-policy.ts`). 배송비는 주된 거래를 따른다(부가가치세법 부수
 * 재화·용역, 대표 2026-12-19 «추천대로»): 묶음에 면세 상품만 있으면 면세, 과세만 있으면 과세, 섞이면 상품 공급가액
 * 비율로 나눠 과세 몫에만 부가세(`taxableShippingShare`). 호출하는 쪽이 면세 몫 합을 `shippingTaxFree` 로 넘기고,
 * 과세 몫은 별도 축에 더해 부가세를 주문 전체에서 한 번 낸다. 넘기지 않으면 줄이 모두 면세일 때만 전부 면세다.
 *
 * 화면에는 배송비가 부가세 포함으로 보인다(`amountRows`).
 */

/** 한국 일반 과세 부가세율. 씨마켓 `bid-rules/vat.ts` 의 `VAT_RATE` 와 같다. */
const VAT_RATE = 0.1

/** 계산 대상 한 줄. 장바구니 줄이든 주문 줄이든 모양은 같다. */
export interface AmountLine {
  quantity: number
  /** 이 줄의 공급가액 단가. 없으면 `product.basePrice`(최저가)다. */
  unitPrice?: number
  /**
   * 업체가 정한 부가세 포함 단가(세모 `grossPrice`). 있으면 이 줄은 포함가로 계산한다.
   * 없거나(null) 면세 줄이면 `unitPrice` 로 계산한다.
   */
  unitGrossPrice?: number | null
  /** 면세·영세 줄(세모 `taxCategory` EXEMPT·ZERO_RATED). 부가세 0. */
  taxFree?: boolean
  product?: Pick<Product, 'basePrice'>
}

export interface CartAmounts {
  /** 공급가액 합(배송비 제외) */
  supply: number
  /** 배송비 공급가액 합 */
  shipping: number
  /** 부가세 — 축마다 합계에서 한 번만 산출(상품 별도 축 + 배송비 공급가액 축 과세 몫 · 상품 포함 축 · 배송비 포함가 축) */
  vat: number
  /** 청구 총액 */
  total: number
  /**
   * 손님이 내는 배송비(부가세 포함) — 포함가 축 배송비는 그 값 그대로, 공급가액 축 과세 몫은 부가세를 더한 값, 면세 몫은 그대로.
   * 요약 칸 «배송비» 줄이 이 값이다(`amountRows`). 세모 주문·견적 응답의 `shippingPayable` 과 같은 값.
   */
  shippingPayable?: number
}

/**
 * 배송비를 금액 산식에 넣는 세 몫(`shipping-policy.ts` `shippingPartsOf`, 대표 2026-12-19):
 *
 *   exclusiveTaxable  공급가액 축 배송비의 과세 몫 — 상품 별도 축에 더해 부가세를 한 번
 *   inclusiveTaxable  포함가 축 배송비의 과세 몫(부가세 포함) — **상품과 섞지 않고** 배송비끼리 한 번 역산(⌊(20X+11)/22⌋)
 *   taxFree           면세 몫(포함가 = 공급가액)
 */
export interface ShippingParts {
  exclusiveTaxable: number
  inclusiveTaxable: number
  taxFree: number
}

export function lineUnitPrice(line: AmountLine): number {
  return line.unitPrice ?? line.product?.basePrice ?? 0
}

/**
 * 포함가로 계산할 줄인가 — 과세이고 0보다 큰 정수 포함가가 있을 때만(KCL 몰과 같은 규칙).
 * 0원을 받으면 그 줄이 공짜가 되므로 «포함가 없음» 으로 보고 공급가액으로 계산한다.
 */
function grossOf(line: AmountLine): number | null {
  if (line.taxFree) return null
  const gross = line.unitGrossPrice
  return typeof gross === 'number' && Number.isSafeInteger(gross) && gross > 0 ? gross : null
}

/**
 * 한 줄의 금액(화면 줄 합계). 반올림하지 않는다 — 반올림은 합계에서 딱 한 번이다.
 * 포함 줄은 포함가 × 수량(부가세 포함)이다.
 */
export function lineTotal(line: AmountLine): number {
  return (grossOf(line) ?? lineUnitPrice(line)) * line.quantity
}

/**
 * 한 줄의 **공급가액** 금액(화면 줄 금액·엑셀). 포함 줄은 포함가 × 수량에서 역산한다 —
 * 공급가 단가(5,455) × 100 = 545,500 으로 그리면 요약의 공급가액(545,455)과 45원 달라 보인다.
 * 여러 포함 줄의 합은 요약(합계에서 한 번 역산)과 몇 원 다를 수 있다. 청구액은 요약이 기준이다.
 */
export function lineSupply(line: AmountLine): number {
  const gross = grossOf(line)
  return gross !== null ? supplyFromGross(gross * line.quantity) : lineUnitPrice(line) * line.quantity
}

/**
 * 고객에게 보이는 단가 — **부가세 포함가**(대표 2026-12-16, KCL몰 #94 `customerUnitPrice` 와 같은 규칙).
 *
 * - 면세·영세 → 그대로(부가세 0).
 * - 업체가 정한 포함가(`unitGrossPrice`, 0보다 큰 정수)가 있으면 그 값 — 6,000원은 6,000원.
 * - 그 밖의 과세 줄 → 공급가액 + 부가세(10% 사사오입) = 공급가액 × 1.1 사사오입.
 *
 * 화면은 단가를 이 함수로만 꺼낸다. 공급가액·부가세·합계 나눔은 `calculateCartAmounts` 하나다.
 */
export function customerUnitPrice(line: { unitPrice: number; unitGrossPrice?: number | null; taxFree?: boolean }): number {
  if (line.taxFree) return line.unitPrice
  const gross = grossOf({ unitPrice: line.unitPrice, unitGrossPrice: line.unitGrossPrice, quantity: 1 })
  if (gross !== null) return gross
  return line.unitPrice + vatFromSupply(line.unitPrice)
}

/** 단가 옆에 붙는 말 — `customerUnitPrice` 와 같은 갈래라 숫자와 말이 어긋나지 않는다. */
export function customerPriceNote(taxFree: boolean | undefined): '부가세 포함' | '면세' {
  return taxFree ? '면세' : '부가세 포함'
}

/** 과세 표준 → 부가세 (사사오입). 씨마켓 `vatFromSupply` 와 같다. */
export function vatFromSupply(supply: number): number {
  return Math.round(supply * VAT_RATE)
}

/**
 * 부가세 포함 합계 → 공급가액 (사사오입). 세모 `supplyFromInclusive` 와 같은 정수 산술
 * ⌊(20X + 11) / 22⌋ — 값은 Math.round(X / 1.1) 과 같지만 `1100 / 1.1 = 999.99…` 같은
 * 부동소수 오차를 타지 않는다.
 */
export function supplyFromGross(gross: number): number {
  if (Number.isSafeInteger(gross)) return Math.floor((20 * gross + 11) / 22)
  return Math.round(gross / (1 + VAT_RATE))
}

export function calculateCartAmounts(
  lines: readonly AmountLine[],
  options: { shipping?: number; shippingTaxFree?: number; shippingParts?: ShippingParts | null } = {},
): CartAmounts {
  let exclusiveSupply = 0
  let grossTotal = 0
  let taxFreeSupply = 0
  for (const line of lines) {
    if (line.taxFree) {
      taxFreeSupply += lineUnitPrice(line) * line.quantity
      continue
    }
    const gross = grossOf(line)
    if (gross !== null) grossTotal += gross * line.quantity
    else exclusiveSupply += lineUnitPrice(line) * line.quantity
  }

  // 배송비는 주된 거래를 따른다 — 면세 몫은 부가세 없음, 과세 몫은 자기 축에서 한 번(대표 2026-12-19)
  const parts = shippingPartsFrom(lines, options)

  // 별도 축: 공급가액(+공급가액 축 과세 배송비)에서 부가세를 한 번
  const exclusiveSupplyRounded = Math.round(exclusiveSupply)
  const exclusiveVat = vatFromSupply(exclusiveSupplyRounded + parts.exclusiveTaxable)
  // 포함 축: 포함가 합에서 공급가액을 한 번 역산하고 부가세는 나머지
  const inclusiveSupply = supplyFromGross(grossTotal)
  const inclusiveVat = grossTotal - inclusiveSupply
  // 배송비 포함가 축: 상품과 섞지 않고 배송비 과세 몫끼리 한 번 역산(손님이 내는 배송비가 정확히 그 값)
  const shippingInclusiveSupply = supplyFromGross(parts.inclusiveTaxable)
  const shippingInclusiveVat = parts.inclusiveTaxable - shippingInclusiveSupply

  const supply = exclusiveSupplyRounded + inclusiveSupply + Math.round(taxFreeSupply)
  const shipping = parts.exclusiveTaxable + shippingInclusiveSupply + parts.taxFree
  const vat = exclusiveVat + inclusiveVat + shippingInclusiveVat
  const shippingPayable = parts.exclusiveTaxable + vatFromSupply(parts.exclusiveTaxable) + parts.inclusiveTaxable + parts.taxFree

  return { supply, shipping, vat, total: supply + shipping + vat, shippingPayable }
}

/** 넘겨받은 세 몫, 없으면 옛 모양(`shipping` 공급가액 + `shippingTaxFree`)을 세 몫으로 */
function shippingPartsFrom(
  lines: readonly AmountLine[],
  options: { shipping?: number; shippingTaxFree?: number; shippingParts?: ShippingParts | null },
): ShippingParts {
  const whole = (n: number | undefined) => Math.max(0, Math.round(Number.isFinite(n) ? (n as number) : 0))
  if (options.shippingParts) {
    return {
      exclusiveTaxable: whole(options.shippingParts.exclusiveTaxable),
      inclusiveTaxable: whole(options.shippingParts.inclusiveTaxable),
      taxFree: whole(options.shippingParts.taxFree),
    }
  }
  const shipping = whole(options.shipping)
  const taxFree = shippingTaxFreeOf(lines, shipping, options.shippingTaxFree)
  return { exclusiveTaxable: shipping - taxFree, inclusiveTaxable: 0, taxFree }
}

/* ── 요약 칸 금액 줄 ─────────────────────────────────────────────── */

/** 배송비의 면세 몫 — 넘겨받은 값(0 ~ 배송비), 없으면 줄이 모두 면세일 때만 전부 */
export function shippingTaxFreeOf(
  lines: readonly { taxFree?: boolean | null }[],
  shipping: number,
  given: number | null | undefined,
): number {
  if (typeof given === 'number' && Number.isFinite(given)) return Math.min(shipping, Math.max(0, Math.round(given)))
  return onlyTaxFree(lines) ? shipping : 0
}

/**
 * 면세·영세 줄만 있는가(빈 목록은 아니다). 그런 주문은 배송비도 면세다(`calculateCartAmounts`) —
 * 요약 칸은 배송비를 «면세» 로 적는다(`amountRows`).
 */
export function onlyTaxFree(lines: readonly { taxFree?: boolean | null }[]): boolean {
  return lines.length > 0 && lines.every(line => line.taxFree === true)
}

export type AmountRowKey = 'supply' | 'vat' | 'shipping'

export interface AmountRow {
  key: AmountRowKey
  amount: number
  /** 화면에 찍을 값 — «12,000원» · 배송비는 «3,300원(부가세 포함)» 또는 «무료» */
  text: string
}

/**
 * 요약 칸의 금액 줄 — 장바구니·결제 화면·주문 완료·견적서가 같은 줄을 같은 순서로 그린다.
 *
 * **배송비는 부가세 포함으로 보인다**(대표 2026-12-19 «배송비 포함가로 보이기»). 계산은 `calculateCartAmounts` 그대로다 —
 * 배송비의 과세 몫은 별도 축에서 상품과 함께 부가세가 한 번 나온다. 그중 배송비 몫 round(과세 몫 × 10%) 를 떼어
 * 배송비 줄에 붙이고 부가세 줄에는 나머지(상품 부가세)를 둔다. 그래서 세 줄을 더하면 총액과 1원까지 같다.
 * 순서는 공급가액 · 부가세 · 배송비. 배송비가 전부 면세면 «N원(면세)» 이다.
 *
 * `shippingTaxFree` 는 배송비의 면세 몫(`calculateCartAmounts` 에 넘긴 값). 없으면 `taxFreeOnly`(줄이 모두 면세)일 때만 전부 면세로 본다.
 */
export function amountRows(
  amounts: CartAmounts,
  options: { taxFreeOnly?: boolean; shippingTaxFree?: number | null } = {},
): AmountRow[] {
  const won = (n: number) => `${n.toLocaleString('ko-KR')}원`
  const shippingTaxFree =
    typeof options.shippingTaxFree === 'number'
      ? Math.min(amounts.shipping, Math.max(0, options.shippingTaxFree))
      : options.taxFreeOnly
        ? amounts.shipping
        : 0
  // 손님이 내는 배송비 — 계산이 준 값(포함가 축 포함), 없으면(서버가 안 준 옛 주문) 공급가액 + 과세 몫 부가세
  const payable =
    typeof amounts.shippingPayable === 'number' ? amounts.shippingPayable : amounts.shipping + vatFromSupply(amounts.shipping - shippingTaxFree)
  const shippingVat = payable - amounts.shipping

  // 서버가 준 주문 금액의 부가세가 배송비 몫보다 작으면(배송비에 부가세를 안 붙인 금액) 떼어 낼 것이 없다 — 그대로 둔다.
  if (shippingVat > amounts.vat || shippingVat < 0) {
    return [
      { key: 'supply', amount: amounts.supply, text: won(amounts.supply) },
      { key: 'shipping', amount: amounts.shipping, text: amounts.shipping > 0 ? won(amounts.shipping) : '무료' },
      { key: 'vat', amount: amounts.vat, text: won(amounts.vat) },
    ]
  }

  const shipping = payable
  const vat = amounts.vat - shippingVat
  const note = shippingTaxFree === amounts.shipping ? (amounts.vat === 0 || options.shippingTaxFree !== undefined ? '(면세)' : '') : '(부가세 포함)'
  return [
    { key: 'supply', amount: amounts.supply, text: won(amounts.supply) },
    { key: 'vat', amount: vat, text: won(vat) },
    { key: 'shipping', amount: shipping, text: amounts.shipping > 0 ? `${won(shipping)}${note}` : '무료' },
  ]
}
