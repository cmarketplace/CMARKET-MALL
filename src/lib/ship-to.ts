import type { OrderShipTo } from '@/lib/order-types'

/**
 * 배송지 검증 — 형식은 느슨하게, 빈 값은 엄격하게.
 *
 * 우편번호 5자리·주소 5자 이상만 본다. 더 조이면(도로명 사전 대조 등) 정당한 주소가
 * 막히고, 덜 조이면 빈 종이가 나간다 — 배송지가 비어 있는 주문이 최악이다.
 *
 * 주문 라우트와 결제 화면이 같이 쓴다 — 기업은 주문 직전에 카드로 충전하므로, 주소 때문에 거절될 주문이면
 * 카드를 긁기 전에 알아야 한다.
 */
export function shipToProblem(shipTo: OrderShipTo): string | null {
  const name = shipTo.name.trim()
  const address = shipTo.address.trim()
  const tel = shipTo.tel?.trim() ?? ''

  if (!name || name.length > 60) return '받는 곳 이름을 확인해 주세요(1~60자).'
  if (!/^\d{5}$/.test(shipTo.zip.trim())) return '우편번호는 숫자 5자리입니다.'
  if (address.length < 5 || address.length > 200) return '주소를 확인해 주세요(5자 이상).'
  if (tel && !/^[\d\-+() ]{7,20}$/.test(tel)) return '연락처 형식을 확인해 주세요.'
  return null
}
