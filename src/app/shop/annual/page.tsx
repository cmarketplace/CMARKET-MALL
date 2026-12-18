import ShopNav from '@/components/Shop/ShopNav'
import AnnualContractHub from '@/components/Shop/Hub/AnnualContractHub'
import NoOpenRound, { type RoundNote } from '@/components/Shop/Hub/NoOpenRound'
import { HubHeader } from '@/components/Shop/Requests/RequestKit'
import { annualRounds, type AnnualContractRound } from '@/config/annual-contracts'
import { daysUntil, ddayLabel, kstToday } from '@/config/seasons'
import { formatKDate } from '@/lib/kdate'
import { isRequestStub } from '@/lib/mall-requests'
import { benchmarkBasisLabel, BENCHMARK_METHOD_NOTE, getPriceBenchmark } from '@/lib/price-benchmark'

export const dynamic = 'force-dynamic'

/**
 * 연간 단가계약 신청 — 품목과 월 수량만 적으면 신청이 모여 품목별로 한 번 입찰한다.
 * 낙찰 단가(설정의 `unitPrice`)가 있으면 몰 안이라 그대로 보여 준다(랜딩에는 안 그린다).
 */
export default async function ShopAnnualContractPage() {
  const today = kstToday()
  // 오늘 신청을 받는 회차만 «이번 회차» 다. 없으면 지난·다음 회차를 이름표를 붙여 따로 적는다.
  const { open: round, next, last } = annualRounds(today)
  const benchmark = getPriceBenchmark()

  return (
    <main className="min-h-screen bg-white">
      <ShopNav />
      <div className="container-shop space-y-8 pt-8 pb-24">
        {round ? (
          <>
            <HubHeader
              eyebrow="연간 단가계약"
              title={round.title}
              description={
                <>
                  매달 사는 소모품을 1년 단가 한 번으로 정합니다. 신청을 모아 품목별로 한 번 입찰하고,
                  <strong className="text-text font-semibold"> 인터넷 정상가보다 싸게 부른 곳의 단가를 계약 기간 내내 고정</strong>합니다.
                  계약 기간은 {round.term}입니다.
                </>
              }
              aside={
                <span className="bg-navy rounded-2xl px-5 py-3 text-white">
                  <span className="text-on-dark-muted block text-xs">신청 마감</span>
                  <span className="text-2xl font-semibold tabular-nums">{ddayLabel(daysUntil(round.applyClosesAt, today))}</span>
                </span>
              }
            />
            <AnnualContractHub
              round={round}
              stub={isRequestStub()}
              benchmark={benchmark.measuredAt ? { items: benchmark.items, basisLabel: benchmarkBasisLabel(benchmark), method: BENCHMARK_METHOD_NOTE } : null}
            />
          </>
        ) : (
          <NoOpenRound
            eyebrow="연간 단가계약"
            title="지금 신청을 받는 연간 단가계약이 없습니다"
            description="다음 회차가 정해지면 이 화면과 메뉴에 올라옵니다. 그동안 필요한 물건은 아래에서 바로 구할 수 있습니다."
            notes={[...(next ? [nextNote(next)] : []), ...(last ? [lastNote(last)] : [])]}
            paths={[
              { href: '/shop/products', label: '전체 상품', hint: '몰 판매가로 바로 주문합니다.' },
              { href: '/shop#subscribe', label: '정기구독', hint: '인원수만 넣으면 월 예산이 나오고, 이후는 자동으로 주문합니다.' },
              { href: '/shop/requests', label: '내 요청', hint: '지난 회차에 신청하셨다면 진행 상황을 여기서 봅니다.' },
            ]}
          />
        )}
      </div>
    </main>
  )
}

function nextNote(round: AnnualContractRound): RoundNote {
  return {
    label: '다음 회차',
    title: round.title,
    detail: `${round.applyOpensAt ? `${formatKDate(round.applyOpensAt)}부터 ` : ''}${formatKDate(round.applyClosesAt)}까지 신청을 받습니다. 계약 기간은 ${round.term}입니다.`,
  }
}

function lastNote(round: AnnualContractRound): RoundNote {
  return {
    label: '지난 회차',
    title: round.title,
    detail: `신청은 ${formatKDate(round.applyClosesAt)}에 마감되었습니다. 계약 기간은 ${round.term}입니다.`,
  }
}
