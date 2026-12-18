/**
 * 회차가 있는 신청(공동구매 수요조사·연간 단가계약 신청)이 **오늘** 열려 있는지 고른다.
 *
 * 예전에는 열린 회차가 없으면 마지막 회차로 떨어져, 12월에도 «10월 공동구매» 가 이번 회차처럼
 * 걸렸다. 이제 열린 회차가 없으면 `open` 이 비고, 화면은 지난 회차(`last`)·다음 회차(`next`)를
 * 따로 받아 «지난 회차»·«다음 회차» 로만 적는다. 메뉴도 `open` 이 있을 때만 그 칸을 보인다.
 *
 * 날짜는 모두 KST 달력 날짜 «YYYY-MM-DD» 다. 모양이 같으면 글자 비교가 곧 날짜 비교다.
 * 오늘 날짜는 부르는 쪽이 넣는다(`kstToday()`) — 이 파일은 시계를 읽지 않는다. 시험에서 날짜를
 * 바꿔 넣기 위해서이고, 몰 화면은 전부 `force-dynamic` 이라 요청마다 오늘이 새로 들어온다.
 */

export interface RoundWindow {
  /** 신청을 받기 시작하는 날(포함). 비어 있으면 설정에 올라온 때부터 받는다. */
  opensAt?: string | null
  /** 신청 마감(포함) */
  closesAt: string
}

export type RoundState = 'upcoming' | 'open' | 'ended'

export interface RoundPick<T> {
  /** 오늘 신청을 받는 회차. 여럿이면 마감이 가장 가까운 것. */
  open: T | null
  /** 아직 안 열린 회차 중 가장 먼저 열리는 것 */
  next: T | null
  /** 이미 마감된 회차 중 가장 늦게 마감된 것 */
  last: T | null
}

/** 회차가 있는 메뉴 칸 — 열린 회차가 없으면 메뉴에서 뺀다. */
export type RoundProgram = 'groupBuy' | 'annual'

export type OpenRounds = Record<RoundProgram, boolean>

const KDATE = /^\d{4}-\d{2}-\d{2}$/

/** 날짜 모양이 맞는가. 틀린 모양(예: «2026-9-30»)은 글자 비교가 어긋나므로 판단하지 않는다. */
function validWindow(dates: RoundWindow): boolean {
  return KDATE.test(dates.closesAt) && (!dates.opensAt || KDATE.test(dates.opensAt))
}

/**
 * 오늘 이 회차는 아직 안 열렸나, 열렸나, 끝났나. 여는 날·마감일 당일은 열린 것으로 본다.
 * 날짜 모양이 틀리면 신청을 받지 않는 쪽(`ended`)으로 본다.
 */
export function roundState(dates: RoundWindow, today: string): RoundState {
  if (!validWindow(dates)) return 'ended'
  if (dates.opensAt && today < dates.opensAt) return 'upcoming'
  return today <= dates.closesAt ? 'open' : 'ended'
}

/**
 * 회차 목록에서 오늘 열린 회차·다음 회차·지난 회차를 고른다.
 * 날짜 모양이 틀린 회차는 어느 쪽으로도 고르지 않는다 — 끝난 회차가 열린 것처럼 보이는 것보다 낫다.
 * 같은 날짜끼리는 설정에 먼저 적힌 회차가 이긴다.
 */
export function pickRound<T>(rounds: readonly T[], windowOf: (round: T) => RoundWindow, today: string): RoundPick<T> {
  let open: { round: T; dates: RoundWindow } | null = null
  let next: { round: T; dates: RoundWindow } | null = null
  let last: { round: T; dates: RoundWindow } | null = null

  for (const round of rounds) {
    const dates = windowOf(round)
    if (!validWindow(dates)) continue
    const state = roundState(dates, today)
    if (state === 'open') {
      if (!open || dates.closesAt < open.dates.closesAt) open = { round, dates }
    } else if (state === 'upcoming') {
      if (!next || (dates.opensAt as string) < (next.dates.opensAt as string)) next = { round, dates }
    } else if (!last || dates.closesAt > last.dates.closesAt) {
      last = { round, dates }
    }
  }

  return { open: open?.round ?? null, next: next?.round ?? null, last: last?.round ?? null }
}
