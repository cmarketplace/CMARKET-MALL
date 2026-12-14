/**
 * 몰 기능 스위치 · 몰 기본 정보의 **타입과 키 목록** — 브라우저에서도 import 해도 되는 쪽.
 *
 * 값을 읽는 일(세모 호출·대체 규칙)은 서버 전용 `semo-config.ts` 가 한다. 이 파일은 키 이름과 모양만 갖는다.
 * 키는 세모 DB 원장에 저장되므로 **바꾸지 말고 더하기만** 한다
 * (세모 `docs/storefront/mall-features.md` §2 기능 목록과 같은 순서).
 */

export const MALL_FEATURE_KEYS = [
  'MALL_AUTO_JOIN',
  'BOOKMARKS',
  'REACTIONS',
  'OFFER_TABLE',
  'RECOMMENDATIONS',
  'BUYER_SHELVES',
  'PRICE_WATCH',
  'QUOTE_DOCUMENT',
  'DELIVERY_SITE',
  'SUPPLIER_COMBINATION',
  'SUBSCRIPTIONS',
  'LINK_BUY',
  'REQUEST_HUB',
  'BUDGET_TOOLS',
  'REORDER',
  'ORDER_CSV',
  'ORDER_SELF_CANCEL',
  'ORDER_CANCEL_REQUEST',
  'RETURN_REQUEST',
  'SHIPMENT_TRACKING',
  'POINTS',
] as const

export type MallFeatureKey = (typeof MALL_FEATURE_KEYS)[number]

/** 목록의 모든 키 → 켜짐/꺼짐. */
export type MallFeatures = Record<MallFeatureKey, boolean>

/**
 * 세모 관리자에서 바꾸는 몰 기본 정보. 칸마다 `null` 이면 몰 기본값(`tenant.ts`·환경변수)을 쓴다.
 * `allowedGroupCodes`·`allowedIps` 는 **서버에서만** 쓴다 — 브라우저로는 `MallDisplayProfile` 만 넘긴다.
 */
export interface MallProfile {
  displayName: string | null
  logoUrl: string | null
  notice: string | null
  contactPhone: string | null
  contactEmail: string | null
  orderGuide: string | null
  allowedGroupCodes: readonly string[] | null
  allowedIps: readonly string[] | null
}

/** 화면용 칸만. 입장 기관·접속 IP 는 여기 없다. */
export type MallDisplayProfile = Pick<
  MallProfile,
  'displayName' | 'logoUrl' | 'notice' | 'contactPhone' | 'contactEmail' | 'orderGuide'
>

/**
 * 키마다 값을 정해 기능 표를 만든다. 객체를 키 하나하나 적어 두어, 목록에 키를 더하면 여기서 타입 오류가 난다
 * (빠진 키가 조용히 `undefined` 로 새지 않게).
 */
export function buildFeatures(pick: (key: MallFeatureKey) => boolean): MallFeatures {
  return {
    MALL_AUTO_JOIN: pick('MALL_AUTO_JOIN'),
    BOOKMARKS: pick('BOOKMARKS'),
    REACTIONS: pick('REACTIONS'),
    OFFER_TABLE: pick('OFFER_TABLE'),
    RECOMMENDATIONS: pick('RECOMMENDATIONS'),
    BUYER_SHELVES: pick('BUYER_SHELVES'),
    PRICE_WATCH: pick('PRICE_WATCH'),
    QUOTE_DOCUMENT: pick('QUOTE_DOCUMENT'),
    DELIVERY_SITE: pick('DELIVERY_SITE'),
    SUPPLIER_COMBINATION: pick('SUPPLIER_COMBINATION'),
    SUBSCRIPTIONS: pick('SUBSCRIPTIONS'),
    LINK_BUY: pick('LINK_BUY'),
    REQUEST_HUB: pick('REQUEST_HUB'),
    BUDGET_TOOLS: pick('BUDGET_TOOLS'),
    REORDER: pick('REORDER'),
    ORDER_CSV: pick('ORDER_CSV'),
    ORDER_SELF_CANCEL: pick('ORDER_SELF_CANCEL'),
    ORDER_CANCEL_REQUEST: pick('ORDER_CANCEL_REQUEST'),
    RETURN_REQUEST: pick('RETURN_REQUEST'),
    SHIPMENT_TRACKING: pick('SHIPMENT_TRACKING'),
    POINTS: pick('POINTS'),
  }
}

export function allFeatures(value: boolean): MallFeatures {
  return buildFeatures(() => value)
}

export const EMPTY_PROFILE: MallProfile = {
  displayName: null,
  logoUrl: null,
  notice: null,
  contactPhone: null,
  contactEmail: null,
  orderGuide: null,
  allowedGroupCodes: null,
  allowedIps: null,
}

export function toDisplayProfile(profile: MallProfile): MallDisplayProfile {
  return {
    displayName: profile.displayName,
    logoUrl: profile.logoUrl,
    notice: profile.notice,
    contactPhone: profile.contactPhone,
    contactEmail: profile.contactEmail,
    orderGuide: profile.orderGuide,
  }
}
