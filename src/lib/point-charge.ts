/**
 * 포인트 카드 충전의 규칙 — 화면·라우트·스텁이 같이 쓴다. 순수 함수만 둔다.
 *
 * 정본은 씨마켓이다(`internal/points/mall-payments/charges`). 여기는 거절될 값을 미리 거르는 사본이다.
 */

/** 씨마켓 1회 충전 한도(원). */
export const POINT_CHARGE_MIN = 1_000
export const POINT_CHARGE_MAX = 10_000_000

/** 충전 1회를 가리키는 몰 발급 키의 모양 — 세모·씨마켓과 같은 규칙. */
const CHARGE_KEY_PATTERN = /^[A-Za-z0-9_-]{8,60}$/

/** 씨마켓의 카드 등록 전용 창. 주소창 없이 열려도 이 화면 하나만 보인다. */
const CARD_REGISTER_PATH = '/supplier/cards/register-popup'

export interface PointChargeInput {
  chargeKey: string
  amount: number
  cardId: number
  cardPassword?: string
}

export interface PointChargeReceipt {
  /** DUPLICATE = 같은 키가 이미 충전됨(카드는 다시 승인되지 않았다). */
  status: 'CHARGED' | 'DUPLICATE'
  amount: number
  /** 충전 뒤 쓸 수 있는 포인트 합. */
  balance: number
}

/**
 * 부족분을 채우는 이번 충전 금액. 부족분이 0 이어도 최소 금액을 돌려준다 — 화면 계산으로는 충분한데 세모가
 * «잔액 부족» 이라고 답한 경우(면세·반올림 차이)에도 한 번 충전하면 이어지게 한다.
 */
export function chargeAmountFor(shortage: number): number {
  return Math.min(POINT_CHARGE_MAX, Math.max(POINT_CHARGE_MIN, Math.ceil(shortage)))
}

/**
 * 이 실패 뒤에 **같은 충전 키**를 들고 있어야 하나. 409(앞 승인 확인 중)와 5xx(결과 모름)는 카드가 이미 승인됐을 수
 * 있다 — 새 키로 다시 보내면 카드가 두 번 승인된다. 나머지 4xx 는 확정된 거절이라 새 키로 간다.
 */
export function keepsChargeKey(status: number): boolean {
  return status === 409 || status >= 500
}

/** 카드 등록 창 주소 — 로그인과 같은 씨마켓이어야 하므로 authorize 주소의 호스트를 쓴다. */
export function cardRegisterUrlFrom(authorizeUrl: string | undefined): string | null {
  try {
    return new URL(CARD_REGISTER_PATH, authorizeUrl?.trim()).toString()
  } catch {
    return null
  }
}

/** 본문을 신뢰할 수 있는 모양으로 좁힌다. 모양이 아니면 담당자가 읽을 문구를 돌려준다. */
export function parsePointCharge(raw: unknown): PointChargeInput | string {
  const value = (raw ?? {}) as Record<string, unknown>
  const chargeKey = typeof value.chargeKey === 'string' ? value.chargeKey : ''
  const amount = Number(value.amount)
  const cardId = Number(value.cardId)
  const cardPassword = typeof value.cardPassword === 'string' ? value.cardPassword.trim() : ''

  if (!CHARGE_KEY_PATTERN.test(chargeKey)) return '충전 요청이 올바르지 않습니다. 화면을 새로고침해 주세요.'
  if (!Number.isInteger(amount) || amount < POINT_CHARGE_MIN || amount > POINT_CHARGE_MAX) {
    return '포인트 충전은 한 번에 1,000원부터 10,000,000원까지 됩니다.'
  }
  if (!Number.isInteger(cardId) || cardId < 1) return '충전할 카드를 골라 주세요.'
  if (cardPassword && !/^\d{6}$/.test(cardPassword)) return '결제 확인 비밀번호는 숫자 6자리입니다.'

  return { chargeKey, amount, cardId, ...(cardPassword ? { cardPassword } : {}) }
}
