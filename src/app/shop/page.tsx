import Link from 'next/link'
import { Suspense } from 'react'

import ShopNav from '@/components/Shop/ShopNav'
import MdCuration from '@/components/Shop/Home/MdCuration'
import ReorderPanel from '@/components/Shop/Home/ReorderPanel'
import SeasonStrip from '@/components/Shop/Home/SeasonStrip'
import SubscriptionHero from '@/components/Shop/Home/SubscriptionHero'
import { kstToday } from '@/config/seasons'
import RecommendedCarousel from '@/components/Shop/RecommendedCarousel'
import {
  fetchBuyerShelves,
  fetchCuration,
  fetchStorefrontCategories,
  isStubCatalog,
  maskProducts,
  SemoFeedError,
  type Curation,
} from '@/lib/catalog'
import { forViewerList } from '@/lib/direct-offers'
import type { StorefrontOrder } from '@/lib/order-types'
import { listOrders, OrderError } from '@/lib/orders'
import { loadSection } from '@/lib/section-load'
import { semoListSubscriptionPlans, semoPointBalance } from '@/lib/semo-subscriptions'
import { getShopMember, payerMissing, semoPayerMemberId, type ShopMember } from '@/lib/shop-member'
import { subscriptionBillingFor, type SubscriptionPlan } from '@/lib/subscription-types'

// «누가 보는가»(재주문 판)와 D-day 가 요청마다 다르다.
export const dynamic = 'force-dynamic'

/**
 * 몰 홈 — 정기구독 · 시즌 · MD 큐레이션 · 우리 기관 재주문.
 *
 * 상품 목록(분류·검색·정렬)은 `/shop/products` 로 옮겼다. 홈은 «무엇을 살지 아직 안 정한
 * 담당자» 를 위한 화면이고, 목록은 «찾는 게 있는 담당자» 의 화면이다.
 *
 * 피드 장애는 섹션 단위로 흡수한다 — 큐레이션이 죽어도 구독 히어로는 떠야 한다.
 *
 * 세모 호출(큐레이션·기관 선반·주문·정기구독)은 **한꺼번에 시작하고** 칸마다 따로 기다린다. 예전에는 넷을
 * 차례로 기다려 첫 화면이 그 합만큼 늦었다(주문·구독은 캐시 없이 매번 세모까지 간다). 이제 머리말은 바로 뜨고,
 * 각 칸은 자기 호출이 오는 대로 `<Suspense>` 자리에 채워진다.
 */
export default async function ShopHomePage() {
  const today = kstToday()
  const month = today.slice(0, 7)

  const member = await getShopMember()

  // 넷을 한꺼번에 시작한다 — 아래 칸들이 각자 자기 것만 기다린다.
  const feed = loadFeed(member)
  const shelves = loadShelves(member)
  const orders = loadOrders(member)
  const subscription = loadSubscription(member)

  return (
    <main className="min-h-screen bg-white">
      <ShopNav />

      <div className="container-shop space-y-14 pt-6 pb-24">
        {isStubCatalog() && (
          <p className="bg-highlight-soft text-highlight-strong rounded-xl px-4 py-2.5 text-xs font-semibold">
            예시 데이터로 그려진 화면입니다 — 세모 피드 키가 연결되면 승인 품목·실제 단가로 바뀝니다.
          </p>
        )}

        {member?.tier === 'RESTRICTED' && (
          <p className="bg-blue-tint-2 text-primary rounded-xl px-4 py-2.5 text-xs font-semibold">
            공급사 계정으로 보고 계십니다 — 세모네모 판매가로 구매할 수 있고, 주문은 씨마켓 안전결제로 진행됩니다.
          </p>
        )}

        {/* 첫 화면 — 기관 선반과 정기구독은 함께 채운다(늦게 온 선반이 히어로를 밀어내지 않게) */}
        <Suspense fallback={<SectionPlaceholder className="h-[640px] sm:h-[490px]" />}>
          <TopSections member={member} shelves={shelves} subscription={subscription} />
        </Suspense>

        <Suspense fallback={<SectionPlaceholder className="h-[560px]" />}>
          <CurationSection feed={feed} today={today} />
        </Suspense>

        <Suspense fallback={<SectionPlaceholder className="h-[260px]" />}>
          <ReorderSection member={member} orders={orders} month={month} />
        </Suspense>

        <Suspense fallback={null}>
          <CategoryLink feed={feed} />
        </Suspense>
      </div>
    </main>
  )
}

/* ── 호출 — 곧바로 시작하고, 알려진 장애는 칸 안에서 흡수한다 ───────────────────── */

/** 큐레이션 + 전체 품목 수. 피드 장애면 null(큐레이션 자리에 안내). */
type Feed = { curation: Curation; categoryCount: number } | null

function loadFeed(member: ShopMember | null): Promise<Feed> {
  return loadSection(
    async () => {
      const [loaded, categories] = await Promise.all([fetchCuration(), fetchStorefrontCategories()])
      const tier = member?.tier ?? null
      // 제한 고객에게는 «낙찰가 대비» 축 자체가 없다 — 목록을 접는 것으로는 부족하고 탭을 없앤다.
      const curation =
        tier === 'FULL'
          ? loaded
          : {
              ...loaded,
              featuredSeason: loaded.featuredSeason
                ? { ...loaded.featuredSeason, products: maskProducts(loaded.featuredSeason.products, tier) }
                : null,
              mdPicks: maskProducts(loaded.mdPicks, tier),
              byBenchmark: [],
              popular: maskProducts(loaded.popular, tier),
            }
      const categoryCount = (categories ?? []).reduce((sum, group) => sum + group.itemCount, 0)
      // 발주기관은 직접 계약을 받는 업체의 값만 본다(대표 2026-12-22, `forViewerList`) — 기업은 그대로
      const customerType = member?.customerType
      return {
        curation: {
          ...curation,
          featuredSeason: curation.featuredSeason
            ? { ...curation.featuredSeason, products: forViewerList(curation.featuredSeason.products, customerType) }
            : null,
          mdPicks: forViewerList(curation.mdPicks, customerType),
          byBenchmark: forViewerList(curation.byBenchmark, customerType),
          popular: forViewerList(curation.popular, customerType),
        },
        categoryCount,
      }
    },
    null,
    error => {
      if (!(error instanceof SemoFeedError)) return false
      console.error('[shop/home]', error.message)
      return true
    },
  )
}

// 기관 맞춤 선반 — 발주기관(BUYER) 계정만. 씨마켓 공고 이력으로 «우리 기관 / 비슷한 유형 기관» 이
// 자주 산 품목. 실패하거나 묶음에 없는 계정이면 선반 없이 그린다(섹션 단위 흡수).
type Shelves = Awaited<ReturnType<typeof fetchBuyerShelves>>

function loadShelves(member: ShopMember | null): Promise<Shelves> {
  if (member?.role !== 'BUYER') return Promise.resolve([])
  return loadSection(
    async () =>
      (await fetchBuyerShelves(member.memberId)).map(shelf => ({
        ...shelf,
        items: forViewerList(maskProducts(shelf.items, member.tier), member.customerType),
      })),
    [],
    error => {
      if (!(error instanceof SemoFeedError)) return false
      console.error('[shop/home shelves]', error.message)
      return true
    },
  )
}

function loadOrders(member: ShopMember | null): Promise<StorefrontOrder[]> {
  if (!member) return Promise.resolve([])
  return loadSection(
    async () => (await listOrders(member.memberKey)).orders,
    [],
    error => {
      if (!(error instanceof OrderError)) return false
      console.error('[shop/home orders]', error.status, error.message)
      return true
    },
  )
}

// 정기구독 상품(세모) + 포인트 잔액 힌트(포인트로 내는 기업·직원만 — 발주기관 구독은 후불이다, 12-16).
// 실패해도 히어로는 예상 산식으로 뜬다 — 섹션 단위 흡수.
type Subscription = { plans: SubscriptionPlan[]; pointBalance: number | null }

function loadSubscription(member: ShopMember | null): Promise<Subscription> {
  return loadSection(
    async () => {
      const [plans, pointBalance] = await Promise.all([
        semoListSubscriptionPlans(),
        // 직원은 소속 회원의 잔액 — 소속이 없으면 읽을 잔액이 없다(힌트를 접는다).
        member?.customerType === 'COMPANY' && !payerMissing(member)
          ? semoPointBalance(member.memberKey, semoPayerMemberId(member))
          : Promise.resolve(null),
      ])
      return { plans, pointBalance }
    },
    { plans: [], pointBalance: null },
    error => {
      if (!(error instanceof OrderError)) return false
      console.error('[shop/home subscriptions]', error.status, error.message)
      return true
    },
  )
}

/* ── 칸 — 자기 호출만 기다린다 ─────────────────────────────────────────────── */

async function TopSections({
  member,
  shelves,
  subscription,
}: {
  member: ShopMember | null
  shelves: Promise<Shelves>
  subscription: Promise<Subscription>
}) {
  const [shelfList, { plans, pointBalance }] = await Promise.all([shelves, subscription])
  return (
    <>
      {shelfList.length > 0 && (
        <div className="space-y-10">
          {shelfList.map(shelf => (
            <RecommendedCarousel key={shelf.kind} title={shelf.label} products={shelf.items} className="" limit={12} />
          ))}
        </div>
      )}

      <SubscriptionHero
        loggedIn={Boolean(member)}
        billing={member ? subscriptionBillingFor(member.customerType) : null}
        plans={plans}
        pointBalance={pointBalance}
      />
    </>
  )
}

async function CurationSection({ feed, today }: { feed: Promise<Feed>; today: string }) {
  const loaded = await feed
  if (!loaded) {
    return (
      <p role="alert" className="rounded-xl bg-[#FDECEC] px-4 py-3 text-sm leading-6 text-[#B3261E]">
        상품을 불러오지 못했습니다. 잠시 후 다시 열어 주세요.
      </p>
    )
  }
  const { curation } = loaded
  return (
    <>
      <SeasonStrip featured={curation.featuredSeason} others={curation.otherSeasons} today={today} />
      <MdCuration mdPicks={curation.mdPicks} byBenchmark={curation.byBenchmark} popular={curation.popular} />
    </>
  )
}

async function ReorderSection({
  member,
  orders,
  month,
}: {
  member: ShopMember | null
  orders: Promise<StorefrontOrder[]>
  month: string
}) {
  return (
    <ReorderPanel
      viewerName={member?.displayName ?? null}
      orders={await orders}
      month={month}
      customerType={member?.customerType ?? null}
    />
  )
}

async function CategoryLink({ feed }: { feed: Promise<Feed> }) {
  const categoryCount = (await feed)?.categoryCount ?? 0
  if (categoryCount === 0) return null
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-light-soft px-6 py-5">
      <p className="text-text text-sm">
        찾는 품목이 정해져 있다면 <strong className="font-semibold">전체 {categoryCount.toLocaleString('ko-KR')}품목</strong>에서
        분류·검색으로 바로 가세요.
      </p>
      <Link
        href="/shop/products"
        className="bg-primary hover:bg-primary-dark rounded-full px-5 py-2.5 text-sm font-semibold text-white transition-colors"
      >
        전체 상품 보기
      </Link>
    </div>
  )
}

/** 칸이 채워지기 전 자리 — 채워질 칸과 비슷한 높이로 잡아 아래가 덜 밀리게 한다. */
function SectionPlaceholder({ className }: { className: string }) {
  return <div aria-hidden="true" className={`bg-light-soft rounded-3xl ${className}`} />
}
