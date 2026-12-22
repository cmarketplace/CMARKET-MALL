import { PostpaidMallError } from '@/lib/postpaid-mall-stub'
import { isSemoConfigured, SEMO_TIMEOUT_MS, semoData } from '@/lib/semo-api'
import { paymentOptionsPath } from '@/lib/semo-payment-options'
import type {
  Subscription,
  SubscriptionAction,
  SubscriptionPlan,
  SubscribeResult,
} from '@/lib/subscription-types'

/**
 * 세모 정기구독 클라이언트 — **서버 전용**(파트너 키가 여기서만 산다).
 *
 * 세모 쪽 실체: `/external/storefronts/{slug}/subscription-plans` · `/subscriptions[...]`.
 * 구독의 정본·채번·결제일 산술·포인트 결제 전부 세모다. 몰이 보내는 것은 «누가(ownerKey =
 * 세션의 memberKey) · 어느 상품 · 몇 명 · 어느 주기 · 어디로» 뿐이고, 단가는 보내지 않는다.
 *
 * 응답은 `{success, data, message}` 봉투다. 4xx 의 message 는 담당자가 고칠 수 있는 말(인원 범위,
 * 포인트 부족)이라 그대로 전달한다(`semo-quotes.ts` 와 같은 규칙).
 *
 * 스텁은 없다 — 세모 키가 없는 환경에서는 상품 목록이 비고, 화면은 자체 예상 산식(미리보기)으로
 * 돌아간다. 돈이 오가는 기능을 가짜 원장으로 흉내 내지 않는다.
 */

const LIST_LIMIT = 50

/** 호출·오류 규칙은 `semo-api.ts` `semoData` — 시간 초과·연결 끊김도 `PostpaidMallError`(504·502)로 와 화면이 칸 단위로 접는다 */
function semoFetch<T>(path: string, init?: RequestInit): Promise<T> {
  return semoData<T>(path, init, { timeoutMs: SEMO_TIMEOUT_MS.subscriptions })
}

function requireSemo(): void {
  if (!isSemoConfigured()) {
    throw new PostpaidMallError(503, '정기구독은 세모 연동이 설정된 환경에서만 신청할 수 있습니다.')
  }
}

/**
 * 구독 상품 짧은 캐시(3분). 홈을 열 때마다 세모에 묻던 것이다.
 *
 * **몰 단위 값이라 함께 쓴다** — 이 조회는 사람 키를 싣지 않고(`/subscription-plans`), 누가 물어도 같은 답이다(상품·주기·
 * 단가·판매 여부). 사람마다 다른 값(내 구독·포인트 잔액)은 캐시하지 않는다. 단가가 바뀌어도 화면에는 길어야 3분 늦게 보이고,
 * 신청할 때 세모가 지금 값으로 다시 정한다(몰은 단가를 보내지 않는다).
 *
 * 이 서버 인스턴스의 메모리에만 둔다(인스턴스마다 따로, 새로 뜨면 빈다). 같은 순간에 여럿이 물으면 한 번만 부르고 그 답을
 * 나눈다. 실패는 담지 않는다 — 다음 요청이 다시 묻는다.
 */
const PLANS_TTL_MS = 3 * 60_000
let plansCache: { at: number; plans: Promise<SubscriptionPlan[]> } | null = null

/** 몰에 등록된 구독 상품. 세모 미설정이면 빈 목록(화면은 예상 산식으로 돌아간다). */
export async function semoListSubscriptionPlans(): Promise<SubscriptionPlan[]> {
  if (!isSemoConfigured()) return []

  const now = Date.now()
  let entry = plansCache
  if (!entry || now - entry.at >= PLANS_TTL_MS) {
    const fresh = { at: now, plans: semoFetch<{ plans: SubscriptionPlan[] }>('/subscription-plans').then(page => page.plans) }
    plansCache = entry = fresh
    fresh.plans.catch(() => {
      if (plansCache === fresh) plansCache = null
    })
  }
  // 받는 쪽이 목록을 고쳐도 다음 사람에게 번지지 않게 사본을 준다
  return [...(await entry.plans)]
}

/**
 * 포인트 잔액 힌트 — 결제수단 조회(`payment-options`)의 포인트 합만 뽑는다. 결제창 전체는 S6 몫이라
 * 여기서는 «구독 첫 결제가 들어갈 만큼 있는가» 만 본다. 못 읽으면 null(화면은 힌트를 접는다).
 * 직원은 소속 회원의 잔액이다(`payerMemberId`, 회원은 null).
 */
export async function semoPointBalance(
  memberKey: string,
  payerMemberId: string | null,
): Promise<number | null> {
  if (!isSemoConfigured()) return null
  try {
    const options = await semoFetch<{ points?: { balance?: number } }>(
      paymentOptionsPath(memberKey, payerMemberId),
    )
    const balance = options.points?.balance
    return typeof balance === 'number' ? balance : null
  } catch (error) {
    console.error('[semo-subscriptions] point balance', error instanceof Error ? error.message : error)
    return null
  }
}

export async function semoCreateSubscription(input: {
  memberKey: string
  /** 포인트의 주인(소속 회원 id) — 직원만 채운다. 세모가 직원 구독에 요구한다(없으면 400). */
  payerMemberId: string | null
  planKey: string
  people: number
  frequencyIndex: number
  shipTo: { name: string; zip: string; address: string; tel: string | null }
}): Promise<SubscribeResult> {
  requireSemo()
  return semoFetch<SubscribeResult>('/subscriptions', {
    method: 'POST',
    body: JSON.stringify({
      ownerKey: input.memberKey,
      ...(input.payerMemberId ? { payerMemberId: input.payerMemberId } : {}),
      planKey: input.planKey,
      people: input.people,
      frequencyIndex: input.frequencyIndex,
      shipTo: {
        name: input.shipTo.name,
        zip: input.shipTo.zip,
        address: input.shipTo.address,
        ...(input.shipTo.tel ? { tel: input.shipTo.tel } : {}),
      },
    }),
  })
}

export async function semoListSubscriptions(memberKey: string): Promise<Subscription[]> {
  if (!isSemoConfigured()) return []
  const page = await semoFetch<{ subscriptions: Subscription[]; total: number }>(
    `/subscriptions?ownerKey=${encodeURIComponent(memberKey)}&limit=${LIST_LIMIT}`,
  )
  return page.subscriptions
}

/** 구독 1건(주기 기록 포함). 세모가 신원 키까지 맞춰 찾으므로 남의 구독은 404 로 온다. */
export async function semoGetSubscription(memberKey: string, id: string): Promise<Subscription> {
  requireSemo()
  return semoFetch<Subscription>(
    `/subscriptions/${encodeURIComponent(id)}?ownerKey=${encodeURIComponent(memberKey)}`,
  )
}

export async function semoSubscriptionAction(
  memberKey: string,
  id: string,
  action: SubscriptionAction,
  reason?: string,
): Promise<Subscription> {
  requireSemo()
  return semoFetch<Subscription>(`/subscriptions/${encodeURIComponent(id)}/${action}`, {
    method: 'POST',
    body: JSON.stringify({ ownerKey: memberKey, ...(action === 'cancel' && reason ? { reason } : {}) }),
  })
}

export async function semoUpdateSubscription(
  memberKey: string,
  id: string,
  patch: { people?: number; frequencyIndex?: number },
): Promise<Subscription> {
  requireSemo()
  return semoFetch<Subscription>(`/subscriptions/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ ownerKey: memberKey, ...patch }),
  })
}
