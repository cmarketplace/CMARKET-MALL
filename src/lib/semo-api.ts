/**
 * 세모 API 접속 설정 — 피드와 주문·포인트가 **같은 값**을 쓰게 하는 자리.
 * (KCL 몰 `semo-api.ts` 와 같은 구조 — 한쪽만 slug 를 바꾸는 사고를 막는다.)
 *
 * **서버 전용이다.** 파트너 키는 이 쇼핑몰 전용이 아니라 씨마켓 연동 전체가 쓰는 키라
 * 클라이언트 번들에 들어가면 소스보기로 그대로 새 나간다(`NEXT_PUBLIC_` 접두사 금지).
 */

import { PostpaidMallError } from '@/lib/postpaid-mall-stub'

const DEFAULT_SLUG = 'c-point'

export class SemoApiConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SemoApiConfigError'
  }
}

export interface SemoApiConfig {
  /** 끝의 슬래시를 뗀 base. 예) `https://api.semo.io.kr/api/v1` */
  base: string
  apiKey: string
  slug: string
}

/**
 * 주문을 세모로 보낼 수 있는 설정인가.
 *
 * 아니면 로컬 스텁 원장이 자리를 지킨다(`orders.ts`) — 키 없이 배포된 환경에서
 * 주문 버튼이 500 을 던지는 것보다, 스텁임이 명시된 채 도는 편이 낫다.
 */
export function isSemoConfigured(): boolean {
  return Boolean(process.env.SEMO_API_BASE?.trim() && process.env.SEMO_API_KEY?.trim())
}

export function resolveSemoApi(): SemoApiConfig {
  const base = process.env.SEMO_API_BASE
  const apiKey = process.env.SEMO_API_KEY

  if (!base || !apiKey) {
    throw new SemoApiConfigError('SEMO_API_BASE / SEMO_API_KEY 가 설정되지 않았습니다')
  }

  return {
    base: base.replace(/\/$/, ''),
    apiKey,
    slug: process.env.STOREFRONT_SLUG || DEFAULT_SLUG,
  }
}

/** 쇼핑몰 단위 경로를 만든다. slug 에 특수문자가 와도 안전하게 인코딩한다. */
export function storefrontUrl(config: SemoApiConfig, path: string): string {
  return `${config.base}/external/storefronts/${encodeURIComponent(config.slug)}${path}`
}

/* ── 세모 한 번 부르기 — 시간 한도·길에서 난 실패를 한 곳에서 ─────────────────────────── */

/**
 * 세모 호출 시간 한도. 예전에는 창구 파일마다 흩어져 있던 값을 여기 모았다 — **값은 그대로다**(호출마다 기다릴 만한
 * 시간이 달라 하나로 줄이지 않는다. 주문 등록을 10초로 끊으면 결제는 됐는데 몰은 실패라고 보이는 창이 커진다).
 */
export const SEMO_TIMEOUT_MS = {
  /** 피드(상품·판매처·목록·분류) — 화면이 그 답을 기다린다 */
  feed: 10_000,
  /** 견적서 */
  quotes: 10_000,
  /** 결제수단(씨마켓 저장카드·포인트) */
  paymentOptions: 10_000,
  /** 반응(찜·신호·후기) */
  reactions: 10_000,
  /** 주문 조회·취소 */
  orders: 20_000,
  /** 주문 등록 — 세모가 그 안에서 카드 승인·공급사 등록을 차례로 부른다(`semo-orders.ts`). 라우트 maxDuration(60초) 안 */
  orderCreate: 55_000,
  /** 정기구독(신청은 포인트 결제까지) */
  subscriptions: 30_000,
  /** 요청 원장(견적·공동구매 요청) */
  requests: 30_000,
  /** 링크로 바로 사기 — 세모가 바깥 쇼핑몰을 읽는다 */
  linkItems: 40_000,
  /** 링크 가격 근거(장바구니 수량별 단가) */
  linkBasis: 10_000,
} as const

/**
 * 세모까지 닿지 못한 호출 — 시간 초과(504)·연결 실패(502). 세모가 답한 실패(4xx·5xx)와 달리 상태 코드가 없어 몰이 정한다.
 *
 * 예전에는 fetch 의 `TimeoutError`·`TypeError` 가 그대로 올라가, 그것을 모르는 화면(주문 내역·내 구독·홈 칸·공동구매)이
 * 통째로 오류 화면이 됐다. 이제 창구마다 자기 오류형으로 바꿔 화면의 기존 오류 처리 길(부분 안내)로 간다 —
 * 봉투 창구는 `semoData` 가 `PostpaidMallError` 로, 피드는 `semo-feed.ts` 가 `SemoFeedError` 로.
 */
export class SemoUnreachableError extends Error {
  readonly status: 502 | 504

  constructor(status: 502 | 504, message: string) {
    super(message)
    this.name = 'SemoUnreachableError'
    this.status = status
  }
}

/** 화면에 그대로 보이는 말(주문 내역·내 구독 등은 오류 문구를 그대로 그린다). 기술 사정은 서버 기록에만 남긴다 */
export const SEMO_TIMEOUT_MESSAGE = '응답이 늦어 받지 못했습니다. 잠시 후 다시 시도해 주세요.'
export const SEMO_UNREACHABLE_MESSAGE = '연결이 잠시 끊겨 받지 못했습니다. 잠시 후 다시 시도해 주세요.'

/**
 * 세모 한 번 부르기(서버 전용) — 파트너 키 헤더와 시간 한도를 붙이고, 길에서 난 실패(시간 초과·연결 끊김)를
 * `SemoUnreachableError` 로 바꾼다. 답을 읽고 가르는 일(봉투·오류형)은 부르는 쪽 몫이다.
 *
 * 캐시는 끈다(`no-store`) — 피드처럼 Next 데이터 캐시를 쓰는 호출만 `next.revalidate` 를 넘긴다(그때는 `cache` 를 싣지 않는다).
 */
export async function semoFetch(
  url: string | URL,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const config = resolveSemoApi()
  try {
    return await fetch(url, {
      ...init,
      headers: { 'X-API-Key': config.apiKey, ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(timeoutMs),
      ...(init.next ? {} : { cache: 'no-store' as const }),
    })
  } catch (error) {
    // AbortSignal.timeout → TimeoutError(중간에 끊기면 AbortError), 연결 실패 → TypeError('fetch failed', 사정은 cause)
    const timedOut = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')
    const cause = error instanceof Error && error.cause instanceof Error ? ` (${error.cause.message})` : ''
    const detail = error instanceof Error ? `${error.name}: ${error.message}${cause}` : String(error)
    // 경로만 남긴다 — 질의에는 손님 키(ownerKey 등)가 실린다
    throw new SemoUnreachableError(
      timedOut ? 504 : 502,
      `세모 ${timedOut ? '응답 시간 초과' : '연결 실패'} ${new URL(String(url)).pathname} — ${detail}`,
    )
  }
}

/** 세모 응답 봉투 */
export interface SemoEnvelope<T> {
  success?: boolean
  data?: T
  message?: string | string[]
  /** 세모 오류 봉투(`AllExceptionsFilter`) — 주문 몫 누르기의 사유 코드가 여기 온다(`PostpaidMallError.code`) */
  error?: { code?: string } | null
}

/** 봉투의 문구. 검증 실패(400)는 배열로 올 수 있어 이어 붙인다 */
export function envelopeMessage(payload: { message?: string | string[] } | null | undefined): string | undefined {
  const raw = payload?.message
  return Array.isArray(raw) ? raw.join(' ') : raw
}

/**
 * 세모 봉투(`{success, data, message}`) 창구 — 주문·정기구독·견적서·결제수단·요청 원장이 같은 규칙으로 부른다
 * (예전에는 파일마다 같은 함수를 한 벌씩 들고 있었다).
 *
 * 실패는 모두 `PostpaidMallError`(= `OrderError` — 화면·라우트가 이미 아는 오류형)다:
 *   - 세모가 답한 실패 → 그 상태 코드와 세모 문구(4xx 는 담당자가 고칠 수 있는 말이라 화면에 그대로 간다), 오류 코드가 있으면 `code`
 *   - 답은 왔는데 봉투가 아님(JSON 아님·data 없음) → 502
 *   - 세모까지 닿지 못함 → 504(시간 초과)·502(연결 실패). 주문 등록에서는 둘 다 지금처럼 «결과 모름» 이다
 *     (`api/shop/orders` `isOutcomeUnknown` — 5xx 이고 503 이 아니면 결과 모름, 같은 주문 키로 다시 누르게 한다)
 *
 * `onNotFound` — 404 를 따로 읽는 창구(요청 원장: 세모에 경로가 아직 없음)가 세모 문구를 보고 다른 오류로 바꾼다.
 */
export async function semoData<T>(
  path: string,
  init: RequestInit = {},
  options: { timeoutMs: number; onNotFound?: (message: string | undefined) => Error | null },
): Promise<T> {
  const config = resolveSemoApi()

  let response: Response
  try {
    response = await semoFetch(
      storefrontUrl(config, path),
      { ...init, headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) } },
      options.timeoutMs,
    )
  } catch (error) {
    if (!(error instanceof SemoUnreachableError)) throw error
    console.error('[semo]', error.message)
    throw new PostpaidMallError(error.status, error.status === 504 ? SEMO_TIMEOUT_MESSAGE : SEMO_UNREACHABLE_MESSAGE)
  }

  const payload = (await response.json().catch(() => null)) as SemoEnvelope<T> | null
  const message = envelopeMessage(payload)

  if (response.status === 404 && options.onNotFound) {
    const replaced = options.onNotFound(message)
    if (replaced) throw replaced
  }

  if (!response.ok || payload?.success === false || payload?.data === undefined) {
    throw new PostpaidMallError(
      response.status >= 400 ? response.status : 502,
      message || `세모 응답 오류 (${response.status})`,
      typeof payload?.error?.code === 'string' ? payload.error.code : null,
    )
  }

  return payload.data
}
