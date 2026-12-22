import type { OrderShipTo } from '@/lib/order-types'
import { personStores } from '@/lib/person-store'
import type { StorefrontQuote } from '@/lib/quote-types'
import type { MallRequestContact } from '@/lib/request-types'

/* ── 배송지·활성 견적서 기억 — 사람마다 따로(`person-store.ts`) ───────────── */

export const EMPTY_SHIP_TO: OrderShipTo = { name: '', zip: '', address: '', tel: null }

/**
 * 마지막 배송지. 이 몰은 모두 개방이라 고정 사업장 목록이 없고 주문자가 직접 적는다 —
 * 그 값을 기억해 두면 두 번째 주문부터는 확인만 하면 된다. 주인은 장바구니와 같다(`useShop().cartOwner`).
 */
export const shipToStoreFor = personStores<OrderShipTo>('cpoint.shipTo', EMPTY_SHIP_TO, value => {
  const parsed = value as Partial<OrderShipTo> | null
  if (!parsed || typeof parsed.name !== 'string' || typeof parsed.address !== 'string') return EMPTY_SHIP_TO
  return {
    name: parsed.name,
    zip: typeof parsed.zip === 'string' ? parsed.zip : '',
    address: parsed.address,
    tel: typeof parsed.tel === 'string' && parsed.tel ? parsed.tel : null,
  }
})

/** 활성 견적서 — 장바구니에서 받아 결제 화면까지 들고 간다. */
export const activeQuoteStoreFor = personStores<StorefrontQuote | null>('cpoint.activeQuote', null, value => {
  const parsed = value as StorefrontQuote | null
  return parsed && typeof parsed.quoteNo === 'string' ? parsed : null
})

/* ── 담당자 연락처 기억 ─────────────────────────────────────────────── */

export const EMPTY_CONTACT: MallRequestContact = { name: '', organization: '', tel: '', email: null }

/** 사람마다 따로 기억한다(`person-store.ts`) — 주인은 장바구니와 같다. */
export const contactStoreFor = personStores<MallRequestContact>('cpoint.requestContact', EMPTY_CONTACT, value => {
  const parsed = value as Partial<MallRequestContact> | null
  if (!parsed || typeof parsed.name !== 'string') return EMPTY_CONTACT
  return {
    name: parsed.name,
    organization: typeof parsed.organization === 'string' ? parsed.organization : '',
    tel: typeof parsed.tel === 'string' ? parsed.tel : '',
    email: typeof parsed.email === 'string' && parsed.email ? parsed.email : null,
  }
})
