/**
 * 전에 링크로 담아 팔던 상품(«대신 사 드림» 오퍼)의 가격을 읽은 시각 표시 — 장바구니 줄이 `offer.link` 를 그릴 때 쓴다.
 * 링크로 새로 담는 길(«링크로 바로 사기», `SHOP_LINK_BUY`)은 2026-12-16 결정으로 없앴다 — 링크는 물품등록 요청으로 받는다.
 */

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
