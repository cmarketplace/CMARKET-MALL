import type { OrderShipTo } from '@/lib/order-types'

/** 배송지 칸 — 결제 화면에 놓인 차례(받는 곳 → 연락처 → 우편번호 → 주소)다. 틀린 칸이 여럿이면 이 차례로 첫 칸에 초점을 준다. */
export const SHIP_TO_FIELDS = ['name', 'tel', 'zip', 'address'] as const satisfies readonly (keyof OrderShipTo)[]

export type ShipToField = (typeof SHIP_TO_FIELDS)[number]

export type ShipToProblems = Partial<Record<ShipToField, string>>

/**
 * 배송지 검증 — 형식은 느슨하게, 빈 값은 엄격하게.
 *
 * 우편번호 5자리·주소 5자 이상만 본다. 더 조이면(도로명 사전 대조 등) 정당한 주소가
 * 막히고, 덜 조이면 빈 종이가 나간다 — 배송지가 비어 있는 주문이 최악이다.
 *
 * 주문 라우트(`shipToProblem`)와 결제 화면(칸마다 문구)이 이 한 벌을 같이 쓴다 — 화면이 통과시킨 배송지를
 * 서버가 거절하는 일이 없다.
 *
 * `requireTel` 은 결제 화면만 켠다. 택배·납품 연락에 번호가 필요해 화면은 연락처를 꼭 받지만, 주문 API·세모 주문
 * DTO(`StorefrontOrderShipToDto.tel` @IsOptional)는 연락처를 선택 칸으로 받는다 — 서버까지 필수로 할지는 정책이라
 * 서버 검증은 그대로 둔다.
 */
export function shipToFieldProblems(
  shipTo: OrderShipTo,
  { requireTel = false }: { requireTel?: boolean } = {},
): ShipToProblems {
  const name = shipTo.name.trim()
  const zip = shipTo.zip.trim()
  const address = shipTo.address.trim()
  const tel = shipTo.tel?.trim() ?? ''
  const problems: ShipToProblems = {}

  if (!name) problems.name = '받는 곳과 받는 분을 적어 주세요.'
  else if (name.length > 60) problems.name = '받는 곳은 60자까지 적을 수 있습니다.'

  if (!tel) {
    if (requireTel) problems.tel = '연락처를 적어 주세요.'
  } else if (!/^[\d\-+() ]{7,20}$/.test(tel)) {
    problems.tel = '연락처는 숫자와 - 로 적어 주세요(7~20자).'
  }

  if (!zip) problems.zip = '우편번호를 적어 주세요.'
  else if (!/^\d{5}$/.test(zip)) problems.zip = '우편번호는 숫자 5자리입니다.'

  if (!address) problems.address = '주소를 적어 주세요.'
  else if (address.length < 5) problems.address = '주소를 5자 이상 적어 주세요.'
  else if (address.length > 200) problems.address = '주소는 200자까지 적을 수 있습니다.'

  return problems
}

/** 서버가 받는 규칙으로 본 첫 문제(받는 곳 → 우편번호 → 주소 → 연락처). 없으면 null. 연락처는 선택 칸이다. */
export function shipToProblem(shipTo: OrderShipTo): string | null {
  const problems = shipToFieldProblems(shipTo)
  return problems.name ?? problems.zip ?? problems.address ?? problems.tel ?? null
}
