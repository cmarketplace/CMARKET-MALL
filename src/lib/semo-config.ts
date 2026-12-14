import { cache } from 'react'

import {
  buildFeatures,
  EMPTY_PROFILE,
  type MallFeatureKey,
  type MallFeatures,
  type MallProfile,
  allFeatures,
} from '@/lib/mall-config-types'
import { isSemoConfigured, resolveSemoApi, storefrontUrl } from '@/lib/semo-api'

export type { MallDisplayProfile, MallFeatureKey, MallFeatures, MallProfile } from '@/lib/mall-config-types'

/**
 * 몰 기능 스위치 · 몰 기본 정보 — 세모 `GET /external/storefronts/{slug}/config` 를 읽는다.
 * 계약은 세모 `docs/storefront/mall-features.md` §3. **서버 전용이다**(파트너 키를 쓴다 — 클라이언트 컴포넌트에서
 * import 하지 않는다. 타입은 `mall-config-types.ts` 에서 가져간다).
 *
 * 세모 관리자에서 바꾸면 **즉시** 반영돼야 해서 요청마다 묻는다(`cache: 'no-store'`). 한 요청 안에서 레이아웃·화면이
 * 같이 부르는 것만 React `cache` 로 한 번에 접는다(요청 사이에는 남지 않는다).
 *
 * ## 대체 규칙 (`source`)
 *
 * | 상황 | source | 기능 | 기본 정보 |
 * |---|---|---|---|
 * | 세모 키 없음(로컬·키 없는 배포) | `legacy` | 지금 운영 값 그대로(`LEGACY_ON`) | 전부 null |
 * | `/config` 가 **404** | `legacy` | 〃 | 전부 null |
 * | 정상 응답 | `semo` | 세모 값 | 세모 값(마지막 값으로 기억) |
 * | 그 밖의 실패(1.5초 초과·5xx·모양이 틀림) | `fallback` | **전부 꺼짐** | 마지막으로 받은 값, 없으면 전부 null |
 *
 * **404 를 legacy 로 접는 이유:** `/config` 는 세모 쪽에서 아직 만드는 중이다. 이 몰은 main 병합이 곧 Vercel 운영
 * 배포라, 세모보다 먼저 나가면 운영 세모는 `/config` 에 404 를 준다. 그걸 «실패 → 전부 꺼짐» 으로 읽으면 북마크·구독·
 * 요청 허브가 한꺼번에 사라진다. 404 동안은 오늘과 똑같이 돌게 해서 **배포 순서와 무관하게 운영이 그대로**이게 한다.
 * (세모가 slug 를 모를 때의 404 도 같은 길이다 — 그 경우도 오늘 값이 안전하다.) 세모가 `/config` 를 운영에 낸 뒤에는
 * 404 가 날 일이 없으므로, 그때부터는 세모 값이 정본이다.
 */

/** 계약: 타임아웃 1.5초. 넘기면 실패(전부 꺼짐)로 본다. */
export const CONFIG_TIMEOUT_MS = 1_500

export type MallConfigSource = 'semo' | 'legacy' | 'fallback'

export interface MallConfig {
  source: MallConfigSource
  features: MallFeatures
  profile: MallProfile
}

/**
 * 스위치를 붙이기 전부터 c-point 에 있고 운영에서 켜져 있던 기능(문서 §2 «이전값» 칸의 c-point).
 * `REACTIONS`·`LINK_BUY` 는 여기 없다 — 예전 환경변수 스위치(`SHOP_REACTIONS`·`SHOP_LINK_BUY`) 값을 그대로 따른다.
 */
const LEGACY_ON: ReadonlySet<MallFeatureKey> = new Set<MallFeatureKey>([
  'BOOKMARKS',
  'OFFER_TABLE',
  'RECOMMENDATIONS',
  'BUYER_SHELVES',
  'PRICE_WATCH',
  'QUOTE_DOCUMENT',
  'DELIVERY_SITE',
  'SUPPLIER_COMBINATION',
  'SUBSCRIPTIONS',
  'REQUEST_HUB',
  'BUDGET_TOOLS',
  'REORDER',
  'ORDER_CSV',
  'ORDER_SELF_CANCEL',
])

/** 세모 이전의 동작 그대로. 예전 환경변수 둘은 이 모드에서만 입력으로 남는다. */
export function legacyFeatures(): MallFeatures {
  return buildFeatures(key => {
    if (key === 'REACTIONS') return process.env.SHOP_REACTIONS?.trim() === '1'
    if (key === 'LINK_BUY') return process.env.SHOP_LINK_BUY?.trim() === '1'
    return LEGACY_ON.has(key)
  })
}

/** 마지막으로 정상 응답에서 받은 기본 정보(이 서버 프로세스 메모리). 세모가 잠깐 죽어도 입장 기관·이름이 유지된다. */
let lastKnownProfile: MallProfile | null = null

/** 테스트 전용 — 프로세스 메모리의 마지막 값을 비운다. */
export function resetMallConfigMemory(): void {
  lastKnownProfile = null
}

function fallbackConfig(): MallConfig {
  return { source: 'fallback', features: allFeatures(false), profile: lastKnownProfile ?? EMPTY_PROFILE }
}

function legacyConfig(): MallConfig {
  return { source: 'legacy', features: legacyFeatures(), profile: EMPTY_PROFILE }
}

/**
 * 세모에 묻는다. 요청 단위로 접히는 `getMallConfig` 와 달리 부를 때마다 실제로 호출한다(테스트는 이쪽을 쓴다).
 */
export async function loadMallConfig(): Promise<MallConfig> {
  if (!isSemoConfigured()) return legacyConfig()

  const config = resolveSemoApi()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), CONFIG_TIMEOUT_MS)
  try {
    const response = await fetch(storefrontUrl(config, '/config'), {
      headers: { 'X-API-Key': config.apiKey },
      cache: 'no-store',
      signal: controller.signal,
    })
    // 세모가 아직 `/config` 를 내지 않았다 — 위 주석 «404 를 legacy 로 접는 이유».
    if (response.status === 404) return legacyConfig()
    if (!response.ok) {
      console.error('[semo-config]', response.status)
      return fallbackConfig()
    }

    const payload: unknown = await response.json()
    const parsed = parseConfigPayload(payload, config.slug)
    if (!parsed) {
      console.error('[semo-config] 응답 모양이 계약과 다릅니다')
      return fallbackConfig()
    }
    lastKnownProfile = parsed.profile
    return { source: 'semo', ...parsed }
  } catch (error) {
    console.error('[semo-config]', error instanceof Error ? error.name : 'unknown')
    return fallbackConfig()
  } finally {
    clearTimeout(timer)
  }
}

/** 몰 설정 — 한 요청(서버 컴포넌트 렌더) 안에서는 한 번만 묻는다. */
export const getMallConfig: () => Promise<MallConfig> = cache(loadMallConfig)

/** 기능 하나가 켜져 있나. 서버 컴포넌트·API 라우트에서 쓴다(꺼져 있으면 라우트는 404). */
export async function featureEnabled(key: MallFeatureKey): Promise<boolean> {
  const { features } = await getMallConfig()
  return features[key]
}

/* ── 응답 검증 ──────────────────────────────────────────────────────────────── */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 세모 공통 봉투 `{ success, data, message }` 를 벗기고 `data` 의 모양을 확인한다. 틀리면 null. */
export function parseConfigPayload(
  payload: unknown,
  expectedSlug: string,
): { features: MallFeatures; profile: MallProfile } | null {
  if (!isRecord(payload) || payload.success !== true) return null
  const data = payload.data
  if (!isRecord(data)) return null
  // 다른 몰의 설정이 잘못 돌아오면 쓰지 않는다.
  if (data.slug !== expectedSlug) return null

  const features = parseFeatures(data.features)
  const profile = parseProfile(data.profile)
  if (!features || !profile) return null
  return { features, profile }
}

/**
 * 계약상 세모는 목록의 모든 키를 싣는다. 그래도 키가 빠지면(세모가 이 몰보다 옛 버전일 때) 그 기능만 **꺼짐**으로 본다 —
 * 새 기능 기본값이 꺼짐이라는 결정과 같은 방향이다. 실린 값이 boolean 이 아니면 응답 전체를 믿지 않는다.
 * 모르는 키(세모가 먼저 더한 것)는 버린다.
 */
function parseFeatures(raw: unknown): MallFeatures | null {
  if (!isRecord(raw)) return null
  let valid = true
  const features = buildFeatures(key => {
    const value = raw[key]
    if (value === undefined) return false
    if (typeof value !== 'boolean') {
      valid = false
      return false
    }
    return value
  })
  return valid ? features : null
}

function parseProfile(raw: unknown): MallProfile | null {
  if (!isRecord(raw)) return null

  const displayName = optionalText(raw.displayName)
  const logoUrl = optionalText(raw.logoUrl)
  const notice = optionalText(raw.notice)
  const contactPhone = optionalText(raw.contactPhone)
  const contactEmail = optionalText(raw.contactEmail)
  const orderGuide = optionalText(raw.orderGuide)
  const allowedGroupCodes = optionalList(raw.allowedGroupCodes, isGroupCode)
  const allowedIps = optionalList(raw.allowedIps, isIpRule)

  if (
    displayName === INVALID ||
    logoUrl === INVALID ||
    notice === INVALID ||
    contactPhone === INVALID ||
    contactEmail === INVALID ||
    orderGuide === INVALID ||
    allowedGroupCodes === INVALID ||
    allowedIps === INVALID
  ) {
    return null
  }
  // 로고는 http(s) 만 그린다 — `javascript:` 같은 값이 img src 로 새지 않게.
  if (logoUrl !== null && !/^https?:\/\//i.test(logoUrl)) return null

  return { displayName, logoUrl, notice, contactPhone, contactEmail, orderGuide, allowedGroupCodes, allowedIps }
}

const INVALID = Symbol('invalid')

/** 문자열 또는 null(빠져 있으면 null). 빈 문자열·공백은 «안 정함» = null 로 본다. */
function optionalText(value: unknown): string | null | typeof INVALID {
  if (value === undefined || value === null) return null
  if (typeof value !== 'string') return INVALID
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

function optionalList(value: unknown, itemOk: (item: string) => boolean): readonly string[] | null | typeof INVALID {
  if (value === undefined || value === null) return null
  if (!Array.isArray(value)) return INVALID
  const items: string[] = []
  for (const item of value) {
    if (typeof item !== 'string') return INVALID
    const trimmed = item.trim()
    if (!itemOk(trimmed)) return INVALID
    items.push(trimmed)
  }
  return items
}

/** 씨마켓 `b2b_member.group_code` 는 정수다. */
function isGroupCode(item: string): boolean {
  return /^\d{1,9}$/.test(item)
}

/** IPv4 주소·IPv4 CIDR·IPv6 주소(그대로 비교). 모양만 본다 — 실제 비교는 `ip-allowlist.ts`. */
function isIpRule(item: string): boolean {
  return /^\d{1,3}(\.\d{1,3}){3}(\/\d{1,2})?$/.test(item) || /^[0-9a-f:]+$/i.test(item)
}
