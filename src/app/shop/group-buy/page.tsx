import ShopNav from '@/components/Shop/ShopNav'
import GroupBuyHub from '@/components/Shop/Hub/GroupBuyHub'
import NoOpenRound, { type RoundNote } from '@/components/Shop/Hub/NoOpenRound'
import { HubHeader } from '@/components/Shop/Requests/RequestKit'
import { campaignStage, groupBuyRefKey, groupBuyRounds, type GroupBuyCampaign } from '@/config/group-buys'
import { daysUntil, ddayLabel, kstToday } from '@/config/seasons'
import { formatKDate } from '@/lib/kdate'
import { isRequestStub, listMallRequests, tallyMallRequests } from '@/lib/mall-requests'
import { OrderError } from '@/lib/orders'
import type { MallRequest, MallRequestTally } from '@/lib/request-types'
import { getShopMember } from '@/lib/shop-member'

export const dynamic = 'force-dynamic'

/**
 * 이번 달 공동구매 — 수요조사 참여 화면.
 *
 * 막대의 숫자(참여 기관 수·모인 수량)는 세모 집계다. 못 읽으면 숫자를 접는다 — 0 을 그리면
 * «아무도 안 했다» 로 읽힌다. 내가 이미 참여한 품목은 내 요청에서 찾아 «참여함» 으로 세운다.
 */
export default async function ShopGroupBuyPage() {
  const today = kstToday()
  // 오늘 수요조사를 받는 회차만 «이번 회차» 다. 없으면 지난·다음 회차를 이름표를 붙여 따로 적는다.
  const { open: campaign, next, last } = groupBuyRounds(today)
  const member = await getShopMember()

  let tallies: MallRequestTally[] = []
  let mine: MallRequest[] = []
  if (campaign) {
    const refKeys = campaign.items.map(item => groupBuyRefKey(campaign.key, item.key))
    tallies = await tallyMallRequests('GROUP_BUY_PLEDGE', refKeys)
    if (member) {
      try {
        mine = (await listMallRequests(member.memberKey)).filter(
          request =>
            request.type === 'GROUP_BUY_PLEDGE' &&
            request.status !== 'CANCELED' &&
            request.refKey !== null &&
            refKeys.includes(request.refKey),
        )
      } catch (error) {
        if (!(error instanceof OrderError)) throw error
        console.error('[shop/group-buy mine]', error.status, error.message)
      }
    }
  }

  return (
    <main className="min-h-screen bg-white">
      <ShopNav />
      <div className="container-shop space-y-8 pt-8 pb-24">
        {campaign ? (
          <>
            <HubHeader
              eyebrow="공동구매 수요조사"
              title={campaign.title}
              description={
                <>
                  필요한 수량만 먼저 알려 주세요. 모인 수량으로 공급사 입찰을 열어 가장 낮게 부른 값으로 납품합니다.
                  지금은 <strong className="text-text font-semibold">구매 약속이 아니라 의향</strong>이고, 최종가가 공개된 뒤 확정한
                  곳만 주문이 섭니다.
                </>
              }
              aside={
                campaignStage(campaign, today) === 'survey' ? (
                  <span className="bg-navy rounded-2xl px-5 py-3 text-white">
                    <span className="text-on-dark-muted block text-xs">수요조사 마감</span>
                    <span className="text-2xl font-semibold tabular-nums">
                      {ddayLabel(daysUntil(campaign.surveyClosesAt, today))}
                    </span>
                  </span>
                ) : null
              }
            />
            <GroupBuyHub
              campaign={campaign}
              stage={campaignStage(campaign, today)}
              tallies={tallies}
              mine={mine.map(request => ({ refKey: request.refKey as string, quantity: request.quantity, requestNo: request.requestNo }))}
              stub={isRequestStub()}
            />
          </>
        ) : (
          <NoOpenRound
            eyebrow="공동구매"
            title="지금 열린 공동구매가 없습니다"
            description="다음 회차 품목과 일정이 정해지면 이 화면과 메뉴에 올라옵니다. 그동안 필요한 물건은 아래에서 바로 구할 수 있습니다."
            notes={[...(next ? [nextNote(next)] : []), ...(last ? [lastNote(last)] : [])]}
            paths={[
              { href: '/shop/products', label: '전체 상품', hint: '몰 판매가로 바로 주문합니다.' },
              {
                href: '/shop/request?type=sourcing',
                label: '구해드림',
                hint: '몰에 없거나 규격이 까다로운 물건은 품명과 수량만 적어 보내면 견적으로 회신합니다.',
              },
              { href: '/shop/requests', label: '내 요청', hint: '지난 회차에 참여하셨다면 진행 상황을 여기서 봅니다.' },
            ]}
          />
        )}
      </div>
    </main>
  )
}

function nextNote(campaign: GroupBuyCampaign): RoundNote {
  return {
    label: '다음 회차',
    title: campaign.title,
    detail: `${campaign.surveyOpensAt ? `${formatKDate(campaign.surveyOpensAt)}부터 ` : ''}${formatKDate(campaign.surveyClosesAt)}까지 수요조사를 받습니다.`,
  }
}

/** 끝난 회차 — 일정은 설정에 적힌 그대로 옮긴다(입찰·확정 기간은 날짜 칸이 아니라 글이다). */
function lastNote(campaign: GroupBuyCampaign): RoundNote {
  return {
    label: '지난 회차',
    title: campaign.title,
    detail: `수요조사는 ${formatKDate(campaign.surveyClosesAt)}에 마감되었습니다. 공급사 입찰 ${campaign.biddingPeriod} · 납품 ${campaign.deliveryFrom}.`,
    items: campaign.items.map(item => ({ label: item.name, href: `/shop/products?q=${encodeURIComponent(item.keyword)}` })),
  }
}
