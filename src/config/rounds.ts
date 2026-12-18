import { currentAnnualRound } from '@/config/annual-contracts'
import { currentCampaign } from '@/config/group-buys'
import { kstToday } from '@/config/seasons'
import type { OpenRounds } from '@/lib/open-round'

/**
 * 오늘 열린 회차가 있는 행사 — 몰 메뉴가 «공동구매»·«연간 단가계약» 칸을 보일지 고를 때 쓴다.
 * 레이아웃(서버)이 요청마다 불러 `ShopProvider` 로 내려 준다. 판단은 `src/lib/open-round.ts`.
 */
export function openRoundsToday(today = kstToday()): OpenRounds {
  return { groupBuy: currentCampaign(today) !== null, annual: currentAnnualRound(today) !== null }
}
