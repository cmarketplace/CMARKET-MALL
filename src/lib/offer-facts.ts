import type { CatalogOffer, Product } from '@/components/Shop/product.data'
import { vatFromSupply } from '@/lib/cart-amounts'
import { returnFeeFor, shippingIncludesVat, shippingPolicyTypeOf, type ShippingTerms } from '@/lib/shipping-policy'

/**
 * 공급사 오퍼가 말해 주는 사실 — 배송비 · 무료배송 기준 · 납품까지 N영업일 · 최소 주문 수량 · 신뢰 상위 %.
 * 상세(대표 오퍼·공급사 카드)와 장바구니가 같은 말과 같은 규칙을 쓰도록 여기 한곳에 둔다. 순수 함수만.
 *
 * **값은 오퍼에 실린 것만 쓴다.** 없는 값(null)은 칸을 비운다 — «무료»·«1개» 같은 기본 문구로 채우면
 * 세모가 준 값과 몰이 지어낸 값이 갈리지 않는다. 2026-12-18 세모 피드(`storefront-catalog.service.ts`)는
 * 납품 영업일(`supplier_item_stock.lead_time_days`)과 신뢰도를 싣고, 배송비·무료배송 기준·최소 주문
 * 수량은 원천이 없어 싣지 않는다 — 그 칸은 세모가 채우는 날부터 저절로 보인다.
 */

const won = (n: number) => n.toLocaleString('ko-KR')

/* ── 최소 주문 수량 ──────────────────────────────────────────────── */

/** 이 오퍼가 받는 가장 적은 수량. 값이 없거나 1보다 작으면 1 이다. */
export function offerMinQuantity(offer: Pick<CatalogOffer, 'minQuantity'>): number {
  const raw = offer.minQuantity
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 1
  return Math.max(1, Math.ceil(raw))
}

/** 이 오퍼가 `quantity` 개 주문을 받을 수 있는가(공급사가 정한 최소 주문 수량 이상인가). */
export function acceptsQuantity(offer: Pick<CatalogOffer, 'minQuantity'>, quantity: number): boolean {
  return quantity >= offerMinQuantity(offer)
}

/**
 * 이 상품을 담을 수 있는 가장 적은 수량 — 오퍼 중 가장 낮은 최소 주문 수량. 오퍼가 없으면 1.
 *
 * 판매 업체는 수량 기준 최저가로 정해진다(`bestOffer`). 최소 수량이 큰 업체가 더 싸도, 그 수량에 못 미치면
 * 그 업체로 잡히지 않고 받을 수 있는 업체 중 가장 싼 곳으로 잡힌다. 그래서 상품의 하한은 «가장 낮은» 최소 수량이다.
 */
export function orderMinimum(offers: readonly Pick<CatalogOffer, 'minQuantity'>[]): number {
  if (offers.length === 0) return 1
  return Math.min(...offers.map(offerMinQuantity))
}

/** 수량 입력의 하한 안내. 하한이 1이면 null(공급사가 따로 정한 값이 없다). */
export function minimumReason(minimum: number): string | null {
  return minimum > 1 ? `공급사가 정한 최소 주문 수량은 ${won(minimum)}개입니다. 그보다 적게는 담을 수 없습니다.` : null
}

/* ── 배송·납품 ──────────────────────────────────────────────────── */

/**
 * 납품까지 걸리는 날. «리드타임»·«납기» 를 섞지 않고 이 말 하나로 부른다.
 * 세모 `lead_time_days` 는 영업일이다(`product.data.ts` `leadDays`). 0 은 당일이다.
 */
export function leadDaysText(leadDays: number | null): string | null {
  if (leadDays === null || !Number.isFinite(leadDays) || leadDays < 0) return null
  return leadDays === 0 ? '당일' : `${won(leadDays)}영업일`
}

export interface OfferFact {
  key: 'shipping' | 'freeOver' | 'returnFee' | 'lead' | 'minimum'
  label: string
  value: string
}

type ShippingOffer = ShippingTerms & Pick<CatalogOffer, 'taxCategory'>
type FactOffer = ShippingOffer & Pick<CatalogOffer, 'leadDays' | 'minQuantity'>
type TaxOf = Pick<Product, 'taxCategory'>

/** 면세·영세 오퍼인가 — `offer-pricing.ts` `isTaxFree`(수량 없이)와 같은 규칙. 값이 없으면 과세. */
function taxFreeOffer(offer: Pick<CatalogOffer, 'taxCategory'>, product?: TaxOf): boolean {
  const category = offer.taxCategory ?? product?.taxCategory ?? null
  return category === 'EXEMPT' || category === 'ZERO_RATED'
}

/**
 * 배송비·반품비를 손님이 보는 값으로 — **부가세 포함**(대표 2026-12-19 «배송비 포함가로 보이기»).
 *
 * 세모 피드의 배송비(`shippingFee`·`shippingPerQuantity.fee`)와 반품비(`returnFee`)는 공급가액이다. 장바구니는
 * 배송비에 부가세를 한 번 붙이므로(`cart-amounts.ts` 별도 축) 보이는 값은 공급가액 + 부가세(10% 사사오입)다.
 * 무료배송 기준(`freeShippingOver`)은 처음부터 포함가라 이 함수를 거치지 않는다(`shipping-policy.ts`).
 *
 * 면세 오퍼는 금액을 그대로 둔다 — 같은 묶음에 면세 상품만 있으면 배송비도 면세이고(부수 용역은 주된 거래를 따름,
 * 대표 2026-12-19), 과세 상품과 섞이면 비율로 나눈 과세 몫에만 부가세가 붙는다(`shipping-policy.ts`). 그 말은 `shippingNote` 가 한다.
 */
export function customerShippingAmount(amount: number, taxFree: boolean): number {
  return taxFree ? amount : amount + vatFromSupply(amount)
}

/**
 * 대표 오퍼 칸에 나란히 놓는 사실들 — 값이 있는 것만, 이 순서로(배송조건 유형은 `shipping-policy.ts`).
 *
 *   배송비            무료 · N원 · «10개마다 N원»(부가세 포함 — 면세 오퍼는 공급가액). 배송조건이 없으면 칸 없음.
 *   무료배송 기준      «N원 이상 무료» 조건일 때만(포함가 그대로).
 *   단순 변심 반품비   업체가 정했을 때만. «N원 이상 무료» 조건이면 무료배송으로 받았을 때 값도 함께.
 *   납품까지          leadDays 가 있을 때만.
 *   최소 주문         공급사가 1보다 큰 값을 정했을 때만.
 */
export function offerFacts(offer: FactOffer, product?: TaxOf): OfferFact[] {
  const facts: OfferFact[] = []
  const taxFree = taxFreeOffer(offer, product)
  // 포함가로 정한 금액(대표 12-19 «3,000원은 부가세 포함»)은 그대로, 공급가액이면 부가세를 더해(면세 오퍼는 그대로)
  const shown = (n: number, includesVat: boolean) => `${won(includesVat ? n : customerShippingAmount(n, taxFree))}원`
  const type = shippingPolicyTypeOf(offer)
  const gross = shippingIncludesVat(offer)
  const fixedFee = (gross ? offer.shippingFeeGross : offer.shippingFee) ?? 0
  if (type === 'FREE') facts.push({ key: 'shipping', label: '배송비', value: '무료' })
  if (type === 'FIXED' || type === 'FREE_OVER') {
    facts.push({ key: 'shipping', label: '배송비', value: shown(fixedFee, gross) })
  }
  if (type === 'PER_QUANTITY') {
    const per = offer.shippingPerQuantity
    facts.push({
      key: 'shipping',
      label: '배송비',
      value: per ? `${won(per.every)}개마다 ${shown((gross ? per.feeGross : per.fee) ?? 0, gross)}` : shown(fixedFee, gross),
    })
  }
  if (type === 'FREE_OVER' && typeof offer.freeShippingOver === 'number' && Number.isFinite(offer.freeShippingOver)) {
    facts.push({ key: 'freeOver', label: '무료배송 기준', value: `${won(offer.freeShippingOver)}원 이상` })
  }
  const returnText = returnFeeText(offer, type, shown)
  if (returnText) facts.push({ key: 'returnFee', label: '단순 변심 반품비', value: returnText })
  const lead = leadDaysText(offer.leadDays)
  if (lead) facts.push({ key: 'lead', label: '납품까지', value: lead })
  const minimum = offerMinQuantity(offer)
  if (minimum > 1) facts.push({ key: 'minimum', label: '최소 주문', value: `${won(minimum)}개` })
  return facts
}

/**
 * 단순 변심 반품비 한 줄. 처음 배송이 무료였으면 업체가 따로 정한 값을 받는다(`returnFeeFor`) —
 * 무료 조건이면 그 값만, «N원 이상 무료» 조건이면 두 값을 함께, 고정·수량별이면 기본 값만.
 */
function returnFeeText(
  offer: ShippingOffer,
  type: ReturnType<typeof shippingPolicyTypeOf>,
  shown: (n: number, includesVat: boolean) => string,
): string | null {
  const paid = returnFeeFor(offer, false)
  const free = returnFeeFor(offer, true)
  if (paid === null || free === null) return null
  const text = (fee: { amount: number; includesVat: boolean }) => (fee.amount === 0 ? '무료' : shown(fee.amount, fee.includesVat))
  if (type === 'FREE') return text(free)
  if (type === 'FREE_OVER' && free.amount !== paid.amount) return `${text(paid)} · 무료배송이었으면 ${text(free)}`
  return text(paid)
}

/**
 * 공급사 카드 한 줄용 — 같은 사실을 짧은 글 조각으로(«배송비 3,300원(50,000원 이상 무료)» · «납품까지 3영업일»).
 * 카드에서는 조각을 « · » 로 잇기 때문에 배송비와 기준, 반품비와 그 조건은 괄호로 묶는다.
 */
export function offerFactTexts(offer: FactOffer, product?: TaxOf): string[] {
  const facts = offerFacts(offer, product)
  const over = facts.find(fact => fact.key === 'freeOver')
  return facts
    .filter(fact => fact.key !== 'freeOver')
    .map(fact => {
      if (fact.key === 'shipping') {
        if (fact.value === '무료') return '무료배송'
        return over ? `배송비 ${fact.value}(${over.value} 무료)` : `배송비 ${fact.value}`
      }
      if (fact.key === 'returnFee') return `단순 변심 반품비 ${fact.value.replace(' · ', ', ')}(불량·오배송은 무료)`
      if (fact.key === 'lead') return `납품까지 ${fact.value}`
      return `최소 ${fact.value}부터`
    })
}

/**
 * 배송비·반품비가 어떻게 붙는지 — 장바구니 계산(`shipping-policy.ts` `groupShipping`)과 같은 규칙을 말로.
 * 같은 업체·같은 배송조건 상품은 묶어서 배송비를 한 번 받고, «N원 이상 무료» 는 묶은 상품의 결제 금액(부가세 포함)으로 본다.
 * 면세 오퍼는 배송비의 부가세가 함께 담은 상품에 달려 있어 그 규칙을 말로 붙인다(`cart-amounts.ts`).
 */
export function shippingNote(offer: ShippingOffer, product?: TaxOf): string | null {
  const type = shippingPolicyTypeOf(offer)
  const charges = type === 'FIXED' || type === 'FREE_OVER' || type === 'PER_QUANTITY'
  const hasReturnFee = returnFeeFor(offer, false) !== null
  if (!charges && !hasReturnFee) return null
  const parts: string[] = []
  if (charges) {
    parts.push('같은 업체·같은 배송조건 상품은 묶어서 배송비를 한 번 받습니다.')
    if (type === 'FREE_OVER') parts.push('묶은 상품의 결제 금액(부가세 포함)이 기준 이상이면 무료입니다.')
    if (type === 'PER_QUANTITY') parts.push('수량은 묶은 상품을 합쳐 셉니다.')
    parts.push(
      taxFreeOffer(offer, product)
        ? '같은 묶음에 면세 상품만 있으면 배송비도 면세이고, 과세 상품과 섞이면 상품 공급가액 비율로 나눠 과세 몫에만 부가세 10%가 붙습니다.'
        : '배송비는 부가세 포함입니다.',
    )
  }
  if (hasReturnFee) parts.push('단순 변심 반품비는 결제 후 반품을 신청할 때 받고, 불량·오배송은 받지 않습니다.')
  return parts.join(' ')
}

/* ── 신뢰 상위 % ────────────────────────────────────────────────── */

/** 손님에게 보이는 가장 낮은 구간 — 세모 구간은 1·5·10·15·20·30 이고 그 밖(하위 70%)은 null 로 온다 */
const TRUST_PERCENTILE_MAX = 30

/**
 * «신뢰 상위 10%». 점수는 보이지 않는다(대표 12-21 «점수로 나오는 경우 모두 없애고 상위 %로»).
 *
 * 세모 `suppliers.trust_percentile` 을 그대로 쓴다 — 세모가 매일 03시 점수가 있는 공급사끼리 순위를 매겨 넣는
 * 구간이다. 하위 70%(null)·값 없음·세모가 아직 이 칸을 안 보냄은 아무것도 띄우지 않는다(«하위 70%» 라고 쓰지
 * 않는다). 이름은 예전 그대로 둔다 — 상세 두 화면의 import 줄을 열린 PR 이 함께 고치고 있어 겹치지 않게.
 */
export function trustScoreText(offer: { trustPercentile?: number | null }): string | null {
  const raw = offer.trustPercentile
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0 || raw > TRUST_PERCENTILE_MAX) return null
  return `신뢰 상위 ${Math.round(raw)}%`
}

/**
 * «신뢰 상위 N%» 가 무엇인지. 세모가 매일 새벽 거래 기록(인증 · 계약 실적 · 견적 참여 등)으로 공급사 순위를
 * 매긴다(`recalculate_trust_percentiles`). 요소별 배점(특히 «수수료»)은 싣지 않는다.
 */
export const TRUST_SCORE_NOTE =
  '신뢰 상위 %는 세모가 매일 새벽 인증, 계약 실적, 견적 참여 같은 거래 기록으로 공급사 순위를 매겨, 세모 공급사 가운데 위에서 몇 % 안에 드는지 보인 것입니다. 상위 30% 안에 드는 곳만 적습니다.'
