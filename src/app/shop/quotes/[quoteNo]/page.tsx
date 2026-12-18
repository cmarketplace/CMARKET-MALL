import type { Metadata } from 'next'

import QuoteView from '@/components/Shop/Quotes/QuoteView'
import { TENANT } from '@/config/tenant'
import { getShopMember } from '@/lib/shop-member'

// 보는 사람(받는 분 이름·공급사 실명을 보여 줄지)이 요청마다 다르다.
export const dynamic = 'force-dynamic'

interface QuotePageProps {
  params: Promise<{ quoteNo: string }>
  searchParams: Promise<{ from?: string }>
}

/** 브라우저 인쇄 → «PDF로 저장» 의 기본 파일 이름이 문서 제목이다 — 견적번호가 들어가게. */
export async function generateMetadata({ params }: Pick<QuotePageProps, 'params'>): Promise<Metadata> {
  const { quoteNo } = await params
  return { title: `견적서 ${decodeSegment(quoteNo)} · ${TENANT.shopName}` }
}

/**
 * 견적서 보기 — 품의에 붙이는 종이를 몰 안에서 보고, 인쇄(브라우저 인쇄 → PDF 저장)하고, 그 견적으로 주문한다.
 *
 * 세모에는 견적서 문서·PDF API 가 없다. 그래서 세모가 확정한 한 건 조회 값(`/api/shop/quotes/:quoteNo`)으로
 * 몰이 종이를 그리고, 인쇄용 모양(`print:`)으로 브라우저가 PDF 를 만든다. 견적서는 브라우저가 불러온다 —
 * 조회가 실패해도 그 자리에서 «다시 불러오기» 를 누를 수 있게(`QuoteView`).
 *
 * 서버가 넘기는 것은 «누가 보는가» 뿐이다: 받는 분 이름(세션 — 견적서의 주인과 같은 사람이다. 남의 견적서는
 * 조회가 404 다), 공급사 실명을 보여 줄 등급인가(발주기관 FULL), 업체를 고르는 손님인가(공급기업은 아니다).
 */
export default async function QuotePage({ params, searchParams }: QuotePageProps) {
  const [{ quoteNo }, { from }, member] = await Promise.all([params, searchParams, getShopMember()])

  return (
    <QuoteView
      quoteNo={decodeSegment(quoteNo)}
      viewer={
        member
          ? {
              name: member.displayName,
              namesVisible: member.tier === 'FULL',
              lowestOnly: member.customerType === 'COMPANY',
            }
          : null
      }
      fromRequests={from === 'requests'}
    />
  )
}

/** 주소 조각이 한 번 더 인코딩된 채로 올 때(요청 목록의 자유 글 견적번호 등) 화면에 %EA… 가 찍히지 않게. */
function decodeSegment(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}
