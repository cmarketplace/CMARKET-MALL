import {
  semoPointChargeBody,
  type PointChargeInput,
  type PointChargeReceipt,
} from '@/lib/point-charge'
import { PostpaidMallError } from '@/lib/postpaid-mall-stub'
import { resolveSemoApi, storefrontUrl } from '@/lib/semo-api'

/**
 * 세모 포인트 충전 클라이언트 — `payment-options.ts` 가 세모 모드에서 위임하는 곳(서버 전용).
 *
 * 세모 쪽 실체: `POST /external/storefronts/{slug}/point-charges`(SEMO_MVP #2161, 파트너 API 키 전용).
 * 세모가 씨마켓에 저장카드 승인을 시키고, 승인액이 그대로 그 회원의 포인트 지갑에 예치된다.
 *   402 카드사 거절 · 409 같은 충전이 진행 중이거나 승인 결과 모름 · 503 응답을 못 받음 · 403 발주기관
 * 409·503 은 **같은 chargeKey** 로 다시 보내면 카드를 두 번 긁지 않고 이어진다 — 상태를 그대로 올려 보내 화면이
 * 그 키를 들고 있게 한다(`point-charge.ts` `keepsChargeKey`).
 *
 * 브라우저는 세모를 직접 부르지 않는다 — 파트너 키는 여기(서버)에만 있다. 카드 비밀번호는 저장·로그하지 않고 넘기기만 한다.
 */

/** 세모 → 씨마켓 → 카드사 왕복이 최대 30초다. 그보다 길게, 라우트 maxDuration(60초)보다 짧게 둔다. */
const CHARGE_TIMEOUT_MS = 45_000

interface SemoEnvelope {
  success?: boolean
  data?: Partial<PointChargeReceipt>
  message?: string | string[]
}

export async function semoChargePoints(
  memberKey: string,
  payerMemberId: string | null,
  input: PointChargeInput,
): Promise<PointChargeReceipt> {
  const config = resolveSemoApi()
  const response = await fetch(storefrontUrl(config, '/point-charges'), {
    method: 'POST',
    headers: { 'X-API-Key': config.apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(semoPointChargeBody(memberKey, payerMemberId, input)),
    signal: AbortSignal.timeout(CHARGE_TIMEOUT_MS),
    cache: 'no-store',
  })

  const payload = (await response.json().catch(() => null)) as SemoEnvelope | null
  const data = payload?.data
  if (!response.ok || payload?.success === false || !data || typeof data.balance !== 'number') {
    const raw = payload?.message
    const message = Array.isArray(raw) ? raw.join(' ') : raw
    throw new PostpaidMallError(
      response.status >= 400 ? response.status : 502,
      message || `세모 응답 오류 (${response.status})`,
    )
  }
  return {
    status: data.status === 'DUPLICATE' ? 'DUPLICATE' : 'CHARGED',
    amount: Number(data.amount) || 0,
    balance: data.balance,
  }
}
