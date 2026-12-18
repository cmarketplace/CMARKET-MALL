import type { MallRequestContact } from '@/lib/request-types'

/**
 * 요청 폼 «연락받을 담당자» 의 기본값 — 로그인한 계정(씨마켓 세션)에 **이미 있는 값만** 채운다.
 *
 * 씨마켓 `/oauth/userinfo` 의 `name` 은 계정 종류에 따라 뜻이 다르다(씨마켓 `sso-subject.repository`):
 *   회원(BUYER 발주기관 · SUPPLIER 공급기업)  name = 상호(b2b_member.sangho) → «기관·회사명»
 *   직원(EMPLOYEE)                            name = 본인 이름              → «담당자 이름»
 * 이메일은 둘 다 담당자 이메일이다. 연락처(전화)는 세션에 없다 — 지어내지 않고 비워 둔다.
 * 역할을 모르면 아무것도 채우지 않는다(이름을 엉뚱한 칸에 넣느니 비운다).
 *
 * 칸 길이는 서버 검사(`request-validate.ts` `validateContact`)와 같다 — 보이는 값이 그대로 보내지게.
 */

/** 세션에서 읽는 칸 — next-auth `session.user` 중 이 폼이 쓰는 것만. */
export interface ContactSessionUser {
  role?: string | null
  name?: string | null
  email?: string | null
}

const LIMIT = { name: 40, organization: 80, email: 120 } as const
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const EMPTY: MallRequestContact = { name: '', organization: '', tel: '', email: null }

function clip(value: string | null | undefined, max: number): string {
  return (value ?? '').trim().slice(0, max)
}

export function contactFromSession(user: ContactSessionUser | null | undefined): MallRequestContact {
  if (!user) return EMPTY
  const name = clip(user.name, user.role === 'EMPLOYEE' ? LIMIT.name : LIMIT.organization)
  const rawEmail = clip(user.email, LIMIT.email)
  const email = EMAIL.test(rawEmail) ? rawEmail : null

  if (user.role === 'EMPLOYEE') return { name, organization: '', tel: '', email }
  if (user.role === 'BUYER' || user.role === 'SUPPLIER') return { name: '', organization: name, tel: '', email }
  return EMPTY
}

/**
 * 기억해 둔 값(지난 요청 때 이 브라우저에서 적은 것)을 먼저 쓰고, 빈 칸만 세션 값으로 채운다 —
 * 사람이 손으로 고쳐 적은 값이 계정 값에 덮이지 않게.
 */
export function mergeContact(remembered: MallRequestContact, fromSession: MallRequestContact): MallRequestContact {
  return {
    name: remembered.name || fromSession.name,
    organization: remembered.organization || fromSession.organization,
    tel: remembered.tel || fromSession.tel,
    email: remembered.email || fromSession.email,
  }
}

const FIELD_LABEL: Record<keyof MallRequestContact, string> = {
  organization: '기관·회사명',
  name: '담당자 이름',
  tel: '연락처',
  email: '이메일',
}

/** 지금 칸 값이 계정 값과 같은 칸들의 이름 — «계정 정보로 채웠습니다» 안내에 쓴다. */
export function sessionFilledLabels(contact: MallRequestContact, fromSession: MallRequestContact): string[] {
  return (['organization', 'name', 'tel', 'email'] as const)
    .filter(key => Boolean(fromSession[key]) && contact[key] === fromSession[key])
    .map(key => FIELD_LABEL[key])
}
