/**
 * 전에 링크로 담아 팔던 상품의 세모 응답 모양(`link-items/basis`·`refresh`, 필요한 칸만).
 * 브라우저·서버가 함께 쓰는 타입만 둔다(값·키 없음).
 */

export interface LinkItemBasis {
  itemId: string
  offeringId: string
  isRepresentative: boolean
  url: string
  shopName: string
  linkPrice: number
  shipping: number
  errandFee: number
  cardFeeRate: number | null
  priceMethod: string | null
  readAt: string | null
  includeVat: boolean
  unitPriceAtOne: number | null
}

export interface LinkItemRefresh {
  itemId: string
  offeringId: string
  /** fresh(10분 안에 읽음) · unchanged · updated · unreadable(쇼핑몰이 막음) · customer(손님 입력 가격) */
  status: 'fresh' | 'unchanged' | 'updated' | 'unreadable' | 'customer'
  before: { linkPrice: number; shipping: number; readAt: string | null }
  after: { linkPrice: number; shipping: number; readAt: string | null }
  changed: boolean
}

/** «10월 22일 0시 20분 기준» */
export function readAtLabel(iso: string | null | undefined): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const parts = new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    hour12: false,
  }).formatToParts(date)
  const get = (type: string) => parts.find(part => part.type === type)?.value ?? ''
  return `${get('month')}월 ${get('day')}일 ${Number(get('hour'))}시 ${Number(get('minute'))}분`
}
