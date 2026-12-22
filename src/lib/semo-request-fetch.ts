import { PostpaidMallError } from '@/lib/postpaid-mall-stub'
import { SEMO_TIMEOUT_MS, semoData } from '@/lib/semo-api'

/**
 * 요청 원장(견적 요청 `mall-requests.ts` · 물품등록 요청 `item-requests.ts`)이 세모를 부르는 한 길 —
 * **서버 전용**(파트너 키가 여기서만 산다).
 *
 * 세모는 `{ success, data, message }` 로 감싸 답한다. 몰과 세모는 배포가 따로라, 없는 경로의 404 는 «이 기능이
 * 세모에 아직 안 올라갔다» 는 뜻이다 — 503 과 손님이 읽을 문구로 바꾼다(«찾을 수 없음» 을 보이면 자기 잘못으로 읽는다).
 */

/** 세모에 이 원장의 경로가 아직 없다 — 목록에서는 «남긴 요청이 없다» 와 같다. */
export class RequestLedgerMissingError extends PostpaidMallError {
  constructor() {
    super(503, '요청 접수를 준비하고 있습니다. 잠시 후 다시 시도해 주세요.')
  }
}

/**
 * 호출·오류 규칙은 `semo-api.ts` `semoData`(봉투 창구 하나) — 시간 초과·연결 끊김도 `PostpaidMallError`(504·502)로 온다.
 * 시간 한도는 `SEMO_TIMEOUT_MS.requests`(30초, 예전 값).
 */
export async function semoRequestFetch<T>(
  pathname: string,
  init?: RequestInit,
  timeoutMs: number = SEMO_TIMEOUT_MS.requests,
): Promise<T> {
  return semoData<T>(pathname, init, {
    timeoutMs,
    // Nest 는 없는 경로에도 404 와 «Cannot POST /…» 를 준다 — 그 문구를 손님에게 보이지 않고, 운영자에게는 로그로 남긴다.
    onNotFound: message => {
      if (message && !/^Cannot (GET|POST|PUT|PATCH|DELETE) /.test(message)) return null
      console.error('[semo-request-fetch] 세모에 요청 원장 경로가 없습니다(404):', pathname.split('?')[0])
      return new RequestLedgerMissingError()
    },
  })
}
