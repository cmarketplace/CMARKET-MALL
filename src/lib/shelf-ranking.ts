/**
 * 우체국 순위 목록(«올해 연말 · 자주 · 가장 많이»)의 숫자와 문구.
 *
 * 화면·네트워크 없이 단위 테스트로 고정하려고 `semo-feed.ts` 와 컴포넌트에서 떼어 냈다
 * (`shelf-ranking.test.mjs`). 숫자는 세모가 준 것만 쓴다 — 없으면 줄을 비우고 지어내지 않는다.
 */

export interface ShelfStat {
  /** 그 제품을 산 우체국 수 */
  orgCount: number
  /** 구매 횟수 */
  buyCount: number
  /** 가장 많이 쓴 단위의 수량 합계. 없으면 null */
  quantity: number | null
  unit: string | null
  /** 다른 단위로 산 줄을 빼고 셌는가 — 실제는 이보다 많으므로 «이상» 을 붙인다 */
  quantityPartial: boolean
}

const positive = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null

/** 세모 `stats` 배열 → 품목 id 로 찾는 표. 모양이 틀린 줄은 버린다(목록은 숫자 없이도 그려진다). */
export function toShelfStats(raw: unknown): Record<string, ShelfStat> {
  const stats: Record<string, ShelfStat> = {}
  if (!Array.isArray(raw)) return stats
  for (const row of raw) {
    const orgCount = positive(row?.orgCount)
    const buyCount = positive(row?.buyCount)
    if (typeof row?.itemId !== 'string' || !orgCount || !buyCount) continue
    const unit = typeof row.unit === 'string' ? row.unit.trim() : ''
    stats[row.itemId] = {
      orgCount,
      buyCount,
      quantity: positive(row.quantity),
      // 씨마켓 공고에 단위가 비면 채우는 도구가 «?» 로 묶는다
      unit: unit && unit !== '?' ? unit : null,
      quantityPartial: row.quantityPartial === true,
    }
  }
  return stats
}

/** YYYY-MM-DD 가 아니면 버린다 */
export function toDay(raw: unknown): string | null {
  return typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null
}

/**
 * 선반 제목 → 단추 이름. «우체국이 올해 연말에 산 제품» → «올해 연말에 산».
 *
 * 단추 이름을 여기에 적어 두지 않는 이유: 세모가 해가 바뀌면 «지난 연말에 산» 으로 바꿔 보낸다.
 */
export function shelfTabLabel(label: string): string {
  return label.replace(/^우체국이\s+/, '').replace(/\s+(제품|품목)$/, '')
}

/** 제품 아래 근거 한 줄. 수량으로 세운 순위는 수량을, 나머지는 우체국 수와 횟수를 보인다. */
export function shelfStatText(kind: string, stat: ShelfStat | undefined): string | null {
  if (!stat) return null
  const n = (value: number) => value.toLocaleString('ko-KR')
  // 좁은 휴대폰에서 «우체국 16 / 곳» 으로 끊기지 않게 붙여 둔다
  const orgs = `우체국\u00a0${n(stat.orgCount)}곳`
  if (kind === 'postal_most' && stat.quantity && stat.unit) {
    return `${n(stat.quantity)}${stat.unit}${stat.quantityPartial ? ' 이상' : ''} · ${orgs}`
  }
  return `${orgs} · ${n(stat.buyCount)}회 구매`
}
