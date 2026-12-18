import type { PointChargeInput, PointChargeReceipt } from '@/lib/point-charge'
import { PostpaidMallError } from '@/lib/postpaid-mall-stub'
import { resolveSemoApi, storefrontUrl } from '@/lib/semo-api'

/**
 * 세모 포인트 충전 클라이언트 — `payment-options.ts` 가 세모 모드에서 위임하는 곳.
 *
 * 세모 쪽 실체: `POST /external/storefronts/{slug}/point-charges`. 세모가 씨마켓에 저장카드 승인을 시키고, 승인액이
 * 그대로 그 회원의 포인트 지갑에 예치된다. 402 = 카드사 거절, 409·503 = 결과를 아직 모름(같은 키로 다시 보낸다).
 *
 * ownerKey·payerMemberId 는 세션에서만 채운다. 카드 비밀번호는 저장·로그하지 않고 넘기기만 한다.
 */

/** 세모 → 씨마켓 → 카드사 왕복이 최대 30초다. 그보다 길게, 라우트 maxDuration(60초)보다 짧게 둔다. */
const CHARGE_TIMEOUT_MS = 45_000

interface SemoEnvelope {
  success?: boolean
  data?: PointChargeReceipt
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
    body: JSON.stringify({
      ownerKey: memberKey,
      ...(payerMemberId ? { payerMemberId } : {}),
      ...input,
    }),
    signal: AbortSignal.timeout(CHARGE_TIMEOUT_MS),
    cache: 'no-store',
  })

  const payload = (await response.json().catch(() => null)) as SemoEnvelope | null
  if (!response.ok || payload?.success === false || payload?.data === undefined) {
    const raw = payload?.message
    const message = Array.isArray(raw) ? raw.join(' ') : raw
    throw new PostpaidMallError(
      response.status >= 400 ? response.status : 502,
      message || `세모 응답 오류 (${response.status})`,
    )
  }
  return {
    status: payload.data.status,
    amount: Number(payload.data.amount) || 0,
    balance: Number(payload.data.balance) || 0,
  }
}
