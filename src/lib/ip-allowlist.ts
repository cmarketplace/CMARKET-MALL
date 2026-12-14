/**
 * 접속 IP 제한 — 세모 관리자 «기본 정보 > 접속 IP»(`profile.allowedIps`).
 *
 * - `null`(정하지 않음)·빈 목록이면 **제한 없음**이다. 이 몰은 IP 제한 환경변수가 없어, 세모가 값을 준 적이 없으면 지금처럼 열려 있다.
 * - 규칙은 IPv4 주소, IPv4 CIDR(`10.0.0.0/8`), IPv6 주소(대소문자 무시 정확 일치).
 * - 규칙이 있는데 접속 IP 를 모르면 거절한다 — 모르는 쪽을 열면 제한이 무의미하다.
 *
 * 미들웨어(proxy)에서 부르므로 요청 API 를 import 하지 않는다.
 */

export function ipAllowed(ip: string | null, rules: readonly string[] | null): boolean {
  if (!rules || rules.length === 0) return true
  if (!ip) return false
  const normalized = ip.trim().toLowerCase().replace(/^::ffff:(?=\d+\.\d+\.\d+\.\d+$)/, '')
  const v4 = ipv4ToNumber(normalized)
  return rules.some(rule => {
    const [base, bitsText] = rule.trim().toLowerCase().split('/')
    if (bitsText === undefined) return base === normalized
    const baseNumber = ipv4ToNumber(base)
    const bits = Number(bitsText)
    if (v4 === null || baseNumber === null || !Number.isInteger(bits) || bits < 0 || bits > 32) return false
    if (bits === 0) return true
    const mask = (0xffffffff << (32 - bits)) >>> 0
    return ((v4 & mask) >>> 0) === ((baseNumber & mask) >>> 0)
  })
}

function ipv4ToNumber(value: string): number | null {
  const parts = value.split('.')
  if (parts.length !== 4) return null
  let result = 0
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null
    const octet = Number(part)
    if (octet > 255) return null
    result = result * 256 + octet
  }
  return result
}

/**
 * 요청의 접속 IP. Vercel 은 `x-forwarded-for` 를 손님이 보낸 값으로 두지 않고 자기가 본 주소로 덮어쓴다
 * (첫 칸이 손님). 그 밖의 환경에서는 `x-real-ip` 를 본다.
 */
export function clientIpOf(headers: Headers): string | null {
  const forwarded = headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  return forwarded || headers.get('x-real-ip')?.trim() || null
}
