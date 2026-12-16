import type { CreateItemRequestInput, ItemRequestDraft } from '@/lib/item-request-types'
import { extractUrl } from '@/lib/link-shops'

/**
 * 물품등록 요청의 칸 규칙 — 화면(칸을 벗어날 때·보낼 때)과 서버 라우트가 **같은 함수**를 쓴다.
 * 길이와 휴대폰 규칙은 세모와 같다. 세모가 마지막으로 다시 본다.
 */

/** 화면에 보이는 차례 — 처음 틀린 칸으로 초점을 옮길 때도 이 차례다. */
export const ITEM_REQUEST_FIELDS = [
  'link',
  'title',
  'quantity',
  'memo',
  'contactName',
  'contactPhone',
  'contactEmail',
  'organizationName',
] as const satisfies readonly (keyof ItemRequestDraft)[]

export type ItemRequestErrors = Partial<Record<keyof ItemRequestDraft, string>>

export const ITEM_REQUEST_LIMITS = {
  title: 200,
  quantity: 60,
  memo: 1_000,
  organizationName: 120,
  contactName: 60,
  contactPhone: 20,
  contactEmail: 200,
} as const

/** 문자를 받을 수 있는 번호인가 — 유선 번호로는 등록 알림이 가지 않는다. */
export function isMobile(phone: string): boolean {
  const digits = phone.replace(/\D/g, '')
  return /^01[016789]\d{7,8}$/.test(digits.startsWith('82') ? `0${digits.slice(2)}` : digits)
}

/** 붙여 넣은 글에서 세모가 받아 주는 상품 주소만 꺼낸다. */
export function requestUrl(link: string): string | null {
  const found = extractUrl(link)
  if (!found) return null
  try {
    const url = new URL(found)
    return url.hostname.includes('.') && !url.username && !url.password && url.href.length <= 2_000 ? url.href : null
  } catch {
    return null
  }
}

/**
 * 쇼핑몰 앱 «공유하기» 글에서 상품 이름을 짐작한다(«[쿠팡] 상품명 https://…»).
 * 추천 문구(«쿠팡을 추천합니다!»)를 빼고 남은 줄 중 가장 긴 줄. 한 줄 칸에 붙여 넣으면 줄바꿈이 사라져 문구와
 * 이름이 붙는다. 짐작이라 손님이 고칠 수 있는 칸에만 넣는다.
 */
export function titleFromShare(link: string): string {
  const lines = link
    .replace(/https?:\/\/\S+/gi, '\n')
    .replace(/\S{1,12}[을를]\s?추천합니다[!.~]*/g, '\n')
    .split('\n')
    .map(line => line.replace(/^\s*\[[^\]]{1,20}\]\s*/, '').trim())
  return lines.reduce((longest, line) => (line.length > longest.length ? line : longest), '').slice(0, ITEM_REQUEST_LIMITS.title)
}

export function itemRequestErrors(draft: ItemRequestDraft): ItemRequestErrors {
  const errors: ItemRequestErrors = {}
  const value = (key: keyof ItemRequestDraft) => draft[key].trim()

  if (!value('link')) errors.link = '상품 링크를 붙여 넣어 주세요.'
  else if (!requestUrl(draft.link)) errors.link = 'https:// 로 시작하는 상품 페이지 주소를 붙여 넣어 주세요.'
  if (!value('title')) errors.title = '물품 이름을 적어 주세요.'
  if (!value('contactName')) errors.contactName = '담당자 이름을 적어 주세요.'

  const phone = value('contactPhone')
  const email = value('contactEmail')
  if (phone && !/^[\d+\-() ]{8,20}$/.test(phone)) errors.contactPhone = '휴대폰 번호를 숫자와 하이픈으로 적어 주세요.'
  else if (!email && !phone) errors.contactPhone = '등록되면 알려 드릴 휴대폰 번호나 이메일을 적어 주세요.'
  else if (!email && !isMobile(phone)) errors.contactPhone = '문자를 받을 수 있는 휴대폰 번호(010 등)나 이메일을 적어 주세요.'
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errors.contactEmail = '이메일 주소를 확인해 주세요. 예: name@example.com'

  for (const [key, max] of Object.entries(ITEM_REQUEST_LIMITS) as [keyof typeof ITEM_REQUEST_LIMITS, number][]) {
    if (value(key).length > max) errors[key] ??= `${max.toLocaleString('ko-KR')}자까지 적을 수 있습니다.`
  }
  return errors
}

/** 브라우저가 보낸 본문 → 칸. 글자가 아닌 값은 빈칸으로 본다. */
export function readItemRequestDraft(body: unknown): ItemRequestDraft {
  const source = (body ?? {}) as Record<string, unknown>
  const text = (key: keyof ItemRequestDraft) => (typeof source[key] === 'string' ? (source[key] as string) : '')
  return {
    link: text('link'),
    title: text('title'),
    quantity: text('quantity'),
    memo: text('memo'),
    organizationName: text('organizationName'),
    contactName: text('contactName'),
    contactPhone: text('contactPhone'),
    contactEmail: text('contactEmail'),
  }
}

type Parsed = { ok: true; value: CreateItemRequestInput } | { ok: false; message: string }

export function parseItemRequest(body: unknown): Parsed {
  const key = (body as { clientRequestKey?: unknown } | null)?.clientRequestKey
  if (typeof key !== 'string' || !/^[A-Za-z0-9_-]{8,80}$/.test(key)) {
    return { ok: false, message: '요청 키가 없습니다. 화면을 새로고침한 뒤 다시 보내 주세요.' }
  }
  const draft = readItemRequestDraft(body)
  const errors = itemRequestErrors(draft)
  const first = ITEM_REQUEST_FIELDS.find(field => errors[field])
  if (first) return { ok: false, message: errors[first] as string }

  const optional = (field: keyof ItemRequestDraft) => draft[field].trim() || undefined
  return {
    ok: true,
    value: {
      clientRequestKey: key,
      url: requestUrl(draft.link) as string,
      title: draft.title.trim(),
      quantity: optional('quantity'),
      memo: optional('memo'),
      organizationName: optional('organizationName'),
      contactName: draft.contactName.trim(),
      contactPhone: optional('contactPhone'),
      contactEmail: optional('contactEmail'),
    },
  }
}
