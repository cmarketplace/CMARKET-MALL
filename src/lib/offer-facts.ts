import type { CatalogOffer, Product } from '@/components/Shop/product.data'
import { vatFromSupply } from '@/lib/cart-amounts'

/**
 * 공급사 오퍼가 말해 주는 사실 — 배송비 · 무료배송 기준 · 납품까지 N영업일 · 최소 주문 수량 · 신뢰 점수.
 * 상세(대표 오퍼·공급사 카드)와 장바구니가 같은 말과 같은 규칙을 쓰도록 여기 한곳에 둔다. 순수 함수만.
 *
 * **값은 오퍼에 실린 것만 쓴다.** 없는 값(null)은 칸을 비운다 — «무료»·«1개» 같은 기본 문구로 채우면
 * 세모가 준 값과 몰이 지어낸 값이 갈리지 않는다. 2026-12-18 세모 피드(`storefront-catalog.service.ts`)는
 * 납품 영업일(`supplier_item_stock.lead_time_days`)과 신뢰 점수를 싣고, 배송비·무료배송 기준·최소 주문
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
  key: 'shipping' | 'freeOver' | 'lead' | 'minimum'
  label: string
  value: string
}

type ShippingOffer = Pick<CatalogOffer, 'shippingFee' | 'freeShippingOver' | 'taxCategory'>
type FactOffer = ShippingOffer & Pick<CatalogOffer, 'leadDays' | 'minQuantity'>
type TaxOf = Pick<Product, 'taxCategory'>

/** 면세·영세 오퍼인가 — `offer-pricing.ts` `isTaxFree`(수량 없이)와 같은 규칙. 값이 없으면 과세. */
function taxFreeOffer(offer: Pick<CatalogOffer, 'taxCategory'>, product?: TaxOf): boolean {
  const category = offer.taxCategory ?? product?.taxCategory ?? null
  return category === 'EXEMPT' || category === 'ZERO_RATED'
}

/**
 * 배송비·무료배송 기준을 손님이 보는 값으로 — **부가세 포함**(대표 2026-12-19 «배송비 포함가로 보이기»).
 *
 * 세모 피드의 `shippingFee`·`freeShippingOver` 는 공급가액이다. 장바구니는 배송비에 부가세를 한 번 붙이고
 * (`cart-amounts.ts` 별도 축), 무료배송은 그 업체 상품의 공급가액 합으로 본다(`cart-combination.ts`).
 * 그래서 보이는 값은 공급가액 + 부가세(10% 사사오입)다. 기준 금액을 이렇게 올리면 «포함가 합이 이 값 이상»
 * 과 «공급가액 합이 원래 기준 이상» 이 같은 말이 된다(`customerShippingAmount` 시험).
 *
 * 면세 오퍼는 금액을 그대로 둔다 — 면세 상품만 주문하면 배송비도 면세이고(부수 용역은 주된 거래를 따름,
 * 대표 2026-12-19), 과세 상품과 함께 주문하면 부가세가 붙는다(`cart-amounts.ts`). 그 말은 `shippingNote` 가 한다.
 */
export function customerShippingAmount(amount: number, taxFree: boolean): number {
  return taxFree ? amount : amount + vatFromSupply(amount)
}

/**
 * 대표 오퍼 칸에 나란히 놓는 사실들 — 값이 있는 것만, 이 순서로.
 *
 *   배송비        shippingFee 가 0 이면 «무료», 0보다 크면 금액(부가세 포함 — 면세 오퍼는 공급가액). null 이면 칸 없음.
 *   무료배송 기준  배송비가 있고 freeShippingOver 가 있을 때만(같은 축).
 *   납품까지      leadDays 가 있을 때만.
 *   최소 주문     공급사가 1보다 큰 값을 정했을 때만.
 */
export function offerFacts(offer: FactOffer, product?: TaxOf): OfferFact[] {
  const facts: OfferFact[] = []
  const fee = offer.shippingFee
  const taxFree = taxFreeOffer(offer, product)
  if (fee !== null && Number.isFinite(fee) && fee >= 0) {
    facts.push({
      key: 'shipping',
      label: '배송비',
      value: fee === 0 ? '무료' : `${won(customerShippingAmount(fee, taxFree))}원`,
    })
    if (fee > 0 && offer.freeShippingOver !== null && Number.isFinite(offer.freeShippingOver)) {
      facts.push({
        key: 'freeOver',
        label: '무료배송 기준',
        value: `${won(customerShippingAmount(offer.freeShippingOver, taxFree))}원 이상`,
      })
    }
  }
  const lead = leadDaysText(offer.leadDays)
  if (lead) facts.push({ key: 'lead', label: '납품까지', value: lead })
  const minimum = offerMinQuantity(offer)
  if (minimum > 1) facts.push({ key: 'minimum', label: '최소 주문', value: `${won(minimum)}개` })
  return facts
}

/**
 * 공급사 카드 한 줄용 — 같은 사실을 짧은 글 조각으로(«배송비 3,300원(55,000원 이상 무료)» · «납품까지 3영업일»).
 * 카드에서는 조각을 « · » 로 잇기 때문에 배송비와 기준은 괄호로 묶는다.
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
      if (fact.key === 'lead') return `납품까지 ${fact.value}`
      return `최소 ${fact.value}부터`
    })
}

/**
 * 배송비가 어떻게 붙는지 — 장바구니 계산(`cart-combination.ts` `shippingFor`)과 같은 규칙을 말로.
 * 배송비는 공급사 단위로 한 번 붙고, 그 업체에 모인 상품의 합이 기준 이상이면 빠진다.
 * 금액 축은 `offerFacts` 와 같다(과세 오퍼는 부가세 포함). 면세 오퍼는 배송비의 부가세가 함께 담은 상품에 달려 있어
 * 그 규칙을 말로 붙인다(`cart-amounts.ts` — 면세만이면 면세, 과세가 섞이면 부가세 10%).
 */
export function shippingNote(offer: ShippingOffer, product?: TaxOf): string | null {
  const fee = offer.shippingFee
  if (fee === null || !Number.isFinite(fee) || fee <= 0) return null
  const base =
    offer.freeShippingOver !== null
      ? '배송비는 업체마다 한 번 붙고, 같은 업체 상품을 합쳐 기준 금액 이상이면 무료입니다.'
      : '배송비는 업체마다 한 번 붙습니다.'
  if (taxFreeOffer(offer, product)) {
    return `${base} 면세 상품만 주문하면 배송비도 면세이고, 과세 상품과 함께 주문하면 배송비에 부가세 10%가 붙습니다.`
  }
  return offer.freeShippingOver !== null ? `${base} 두 금액 모두 부가세 포함입니다.` : `${base.slice(0, -1)}(부가세 포함).`
}

/* ── 신뢰 점수 ──────────────────────────────────────────────────── */

export function trustScoreText(score: number): string {
  return `신뢰 점수 ${score}`
}

/**
 * «신뢰 점수 85» 가 무엇인지. 세모 `suppliers.trust_score` 를 그대로 싣는다(`toTrustScore`, 0 이하는 «집계 전» 으로 안 실림).
 * 산식은 세모 `recalculate_supplier_trust_scores_with_percentiles`(매일 03:00 KST 일괄) — 여섯 요소의 합이다:
 * 인증 0~20 · 총 참여 0~10 · 계약 건수 0~20 · 총 금액 0~20 · 총 수수료 0~20 · 최근 참여 0~10
 * (`supplier-trust-score.dto.ts`). 산식이 바뀌면 이 글도 같이 바꾼다.
 *
 * 손님 화면에는 요소별 배점(특히 «수수료»)을 싣지 않는다 — 보일지는 대표 결정 대기(PR 본문 «여쭐 것»).
 */
export const TRUST_SCORE_NOTE =
  '신뢰 점수는 세모가 매일 새벽 다시 매기는 공급사 점수입니다(100점 만점). 인증, 계약 실적, 견적 참여 같은 거래 기록으로 셉니다.'
