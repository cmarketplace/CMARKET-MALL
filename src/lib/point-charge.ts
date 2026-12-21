/**
 * 포인트 카드 충전의 규칙 — 결제 화면·충전 라우트·스텁이 같이 쓴다. 순수 함수만 둔다(시험이 그대로 부른다).
 *
 * 기업(공급기업·씨마켓 직원)끼리의 거래는 대금이 씨마켓에 예치된 뒤 주문이 접수된다(대표 2026-12-16).
 * 그래서 기업의 결제수단은 포인트 하나이고, 잔액이 모자라면 주문을 확정할 때 저장 카드로 **모자란 만큼만**
 * 충전한다. 카드 번호는 이 몰을 지나지 않는다 — 등록은 씨마켓 창에서 하고, 몰은 저장 카드 id 만 보낸다.
 *
 * 정본은 세모 `ChargeStorefrontPointsDto`·`StorefrontPointChargeDto`(SEMO_MVP #2161)와 씨마켓의 충전 검사다.
 * 여기는 거절될 값을 미리 거르는 사본이다.
 */

/** 씨마켓 1회 충전 한도(원) — 세모 DTO 의 @Min·@Max 와 같다. */
export const POINT_CHARGE_MIN = 1_000
export const POINT_CHARGE_MAX = 10_000_000

/** 충전 1회를 가리키는 몰 발급 키의 모양 — 세모 DTO `chargeKey` 의 @Matches 와 같다. */
export const CHARGE_KEY_PATTERN = /^[A-Za-z0-9_-]{8,60}$/

/** 씨마켓의 카드 등록 전용 창(씨마켓 #9106 `CARD_REGISTER_POPUP`). 주소창 없이 열려도 이 화면 하나만 보인다. */
const CARD_REGISTER_PATH = '/supplier/cards/register-popup'

/** 화면 → 몰 충전 라우트(`/api/shop/point-charges`) 본문. «누구의 카드로» 는 본문이 아니라 세션이 정한다. */
export interface PointChargeInput {
  chargeKey: string
  amount: number
  cardId: number
  cardPassword?: string
}

/** 몰 서버 → 세모 `POST external/storefronts/:slug/point-charges` 본문 — 세모 `ChargeStorefrontPointsDto` 그대로. */
export interface SemoPointChargeRequest {
  /** 씨마켓 로그인 sub(역할:그룹코드:회원ID) — 세션의 memberKey. */
  ownerKey: string
  /** 결제 주체 회원 id — 직원만 싣는다(소속 회원의 카드로 그 회원 지갑에 충전). */
  payerMemberId?: string
  chargeKey: string
  amount: number
  cardId: number
  cardPassword?: string
}

/** 세모 `StorefrontPointChargeDto` 그대로. */
export interface PointChargeReceipt {
  /** DUPLICATE = 같은 키가 이미 충전됨(카드는 다시 승인되지 않았다). */
  status: 'CHARGED' | 'DUPLICATE'
  /** 충전된 금액(원). */
  amount: number
  /** 충전 뒤 몰 결제에 쓸 수 있는 포인트 합. */
  balance: number
}

/**
 * 충전 1회를 가리키는 키 — 결과를 모르면 같은 키로 다시 보내야 카드가 한 번만 승인된다. 세모 `chargeKey` 모양에
 * 맞는다: `chg-` + 시각 36진수 + UUID = 50자 안팎(`newOrderKey` 와 같은 짜임). `crypto.randomUUID` 는 보안
 * 컨텍스트(https·localhost)에서만 있다.
 */
export function newChargeKey(): string {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2)

  return `chg-${Date.now().toString(36)}-${random}`
}

/** 주문 금액(부가세·배송비 포함)에 모자란 포인트. 1P = 1원. */
export function pointShortage(orderTotal: number, balance: number): number {
  return Math.max(0, Math.ceil(orderTotal - balance))
}

/**
 * 모자란 만큼을 채우는 이번 충전 금액. 부족분 그대로이되 씨마켓 1회 한도 안으로 맞춘다 — 부족분이 0 이어도 최소
 * 금액을 돌려준다(화면 계산으로는 충분한데 세모가 «잔액 부족» 이라고 답한 경우에도 한 번 충전하면 이어지게).
 */
export function chargeAmountFor(shortage: number): number {
  return Math.min(POINT_CHARGE_MAX, Math.max(POINT_CHARGE_MIN, Math.ceil(shortage)))
}

/** 이번 충전의 셈 — 결제 화면 단추·안내와 충전 창이 같은 값을 말한다. */
export interface ChargePlan {
  /** 모자란 포인트(P) */
  shortage: number
  /** 이번에 저장 카드로 충전할 금액(원) */
  amount: number
  /** 모자란 만큼이 최소 충전 금액보다 적어 최소 금액(1,000원)으로 올렸다 — 남는 포인트는 다음 주문에 쓴다 */
  raisedToMinimum: boolean
  /** 1회 한도(1,000만 원)에 걸려 이번 충전으로는 다 못 채운다 — 이어서 한 번 더 충전한다 */
  capped: boolean
}

export function chargePlan(orderTotal: number, balance: number): ChargePlan {
  const shortage = pointShortage(orderTotal, balance)
  const amount = chargeAmountFor(shortage)
  return { shortage, amount, raisedToMinimum: amount > shortage, capped: amount < shortage }
}

const won = (n: number) => n.toLocaleString('ko-KR')

/** 결제 화면 확정 단추 — 모자란 금액이 아니라 **실제 충전 금액**을 말한다(350P 모자라면 1,000원). */
export function checkoutChargeLabel(plan: ChargePlan): string {
  return `${won(plan.amount)}원 충전하고 주문 확정`
}

/** 충전 창 단추 — 한도에 걸리면 먼저 충전만 한다. */
export function dialogChargeLabel(plan: ChargePlan): string {
  return plan.capped ? `${won(plan.amount)}원 먼저 충전` : `${won(plan.amount)}원 충전하고 주문 완료`
}

/** 최소 충전 금액으로 올렸을 때 충전 창·결제 화면이 분명히 하는 한 줄. 올리지 않았으면 null. */
export function minimumChargeNote(plan: ChargePlan): string | null {
  if (!plan.raisedToMinimum) return null
  return `모자란 포인트 ${won(plan.shortage)}P · 최소 충전 금액 ${won(plan.amount)}원을 충전합니다`
}

/** 결제 화면(포인트 칸)의 안내 — 확정을 누르면 무엇이 일어나는지 먼저 말한다. */
export function checkoutChargeNote(plan: ChargePlan): string {
  const minimum = minimumChargeNote(plan)
  if (minimum) return `주문을 확정하면 저장 카드로 충전하는 창이 이 화면 위에 열립니다. ${minimum}.`
  if (plan.capped) {
    return `주문을 확정하면 저장 카드로 충전하는 창이 이 화면 위에 열립니다. 한 번에 ${won(POINT_CHARGE_MAX)}원까지 충전되어 나누어 충전합니다.`
  }
  return `주문을 확정하면 모자란 ${won(plan.amount)}원을 저장 카드로 충전하는 창이 이 화면 위에 열립니다.`
}

/**
 * 이 실패 뒤에 **같은 충전 키**를 들고 있어야 하나. 409(같은 충전이 진행 중·승인 결과 모름)·503(세모가 답을 못 받음)·
 * 그 밖의 5xx·연결 끊김(0)은 카드가 이미 승인됐을 수 있다 — 새 키로 보내면 카드가 두 번 승인된다.
 * 나머지 4xx(402 카드 거절·400 모양·403 권한)는 확정된 거절이라 다음 시도는 새 키로 간다.
 */
export function keepsChargeKey(status: number): boolean {
  return status === 0 || status === 409 || status >= 500
}

/** 화면이 같은 키로 **저절로** 다시 묻는 상태 — 세모가 «같은 키로 다시 보내면 이어진다» 고 정한 둘(409·503). */
export function retriesChargeKey(status: number): boolean {
  return status === 409 || status === 503
}

/**
 * 같은 요청을 «결과 모름» 이 풀릴 때까지 몇 번 더 보낸다. `send` 는 매번 **같은 본문(같은 충전 키)** 을 보내야 하고,
 * 실패하면 `status` 가 붙은 오류를 던진다. 확정된 결과(성공·확정 거절)는 바로 돌려주고, 기다림을 다 쓰면 마지막 오류를
 * 그대로 던진다 — 부른 쪽이 그 키를 들고 있다가 손님이 다시 누를 때 같은 키로 보낸다.
 */
export async function sendUntilKnown<T>(
  send: () => Promise<T>,
  {
    waitsMs = [1_500, 3_000],
    wait = defaultWait,
  }: { waitsMs?: readonly number[]; wait?: (ms: number) => Promise<void> } = {},
): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await send()
    } catch (error) {
      const status = (error as { status?: unknown } | null)?.status
      if (typeof status !== 'number' || !retriesChargeKey(status) || attempt >= waitsMs.length) throw error
      await wait(waitsMs[attempt])
    }
  }
}

function defaultWait(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

/**
 * 카드 등록 창 주소 — 로그인과 같은 씨마켓이어야 하므로 authorize 주소의 호스트를 쓴다. 주소를 만들 수 없으면 null
 * (충전 창이 등록 단추 대신 «씨마켓에서 등록한 뒤 카드 다시 불러오기» 안내를 보인다).
 */
export function cardRegisterUrlFrom(authorizeUrl: string | undefined | null): string | null {
  const base = authorizeUrl?.trim()
  if (!base) return null
  try {
    return new URL(CARD_REGISTER_PATH, base).toString()
  } catch {
    return null
  }
}

/** 화면이 보낸 본문을 신뢰할 수 있는 모양으로 좁힌다. 모양이 아니면 담당자가 읽을 문구를 돌려준다. */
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

/**
 * 세모로 보낼 본문 — `ChargeStorefrontPointsDto` 의 칸만 싣는다. ownerKey·payerMemberId 는 세션에서만 온다
 * (본문으로 받으면 남의 카드를 긁는다). 직원이 아니면 payerMemberId 를 싣지 않는다(`semoPayerMemberId`).
 */
export function semoPointChargeBody(
  ownerKey: string,
  payerMemberId: string | null,
  input: PointChargeInput,
): SemoPointChargeRequest {
  return {
    ownerKey,
    ...(payerMemberId ? { payerMemberId } : {}),
    chargeKey: input.chargeKey,
    amount: input.amount,
    cardId: input.cardId,
    ...(input.cardPassword ? { cardPassword: input.cardPassword } : {}),
  }
}
