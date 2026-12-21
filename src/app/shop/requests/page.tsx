import Link from 'next/link'

import ShopNav from '@/components/Shop/ShopNav'
import ItemRequestList from '@/components/Shop/Requests/ItemRequestList'
import RequestList from '@/components/Shop/Requests/RequestList'
import { listItemRequests } from '@/lib/item-requests'
import { isRequestStub, listMallRequests } from '@/lib/mall-requests'
import { OrderError } from '@/lib/orders'
import { getShopMember } from '@/lib/shop-member'

// 방금 보낸 요청이 바로 보여야 한다.
export const dynamic = 'force-dynamic'

type Loaded<T> = { rows: T[]; error: string | null }

/**
 * 원장 하나를 읽는다. «요청 없음» 과 «못 불러옴» 을 같은 모양으로 그리지 않고, 한쪽이 죽어도 다른 쪽은 보인다.
 * 세모가 준 4xx·503 문구는 담당자가 읽을 말이라 그대로, 그 밖의 실패(세모 5xx·연결 실패)는 일반 문구로 접는다.
 */
async function load<T>(label: string, read: () => Promise<T[]>): Promise<Loaded<T>> {
  try {
    return { rows: await read(), error: null }
  } catch (error) {
    console.error(`[shop/requests page] ${label}`, error instanceof OrderError ? error.status : '', error instanceof Error ? error.message : error)
    const readable = error instanceof OrderError && (error.status < 500 || error.status === 503)
    return { rows: [], error: readable ? error.message : '요청을 불러오지 못했습니다. 잠시 후 다시 열어 주세요.' }
  }
}

/**
 * 내 요청 — 링크로 물품등록 요청(등록되면 바로 구매)과 서비스 견적·공동구매 참여·연간 계약 신청·구해드림의 진행 상황.
 * 정본은 둘 다 세모다(물품등록 요청 `item-requests.ts` · 견적 요청 `mall-requests.ts`).
 */
export default async function ShopRequestsPage() {
  const member = await getShopMember()
  const [items, others] = member
    ? await Promise.all([
        load('item-requests', () => listItemRequests(member.memberKey)),
        load('requests', () => listMallRequests(member.memberKey)),
      ])
    : [null, null]
  const registered = items?.rows.filter(request => request.status === 'REGISTERED' && request.item).length ?? 0

  return (
    <main className="bg-white">
      <ShopNav showBack />
      <div className="container-shop py-10 lg:py-14">
        <div className="mx-auto w-full max-w-2xl">
          <h1 className="text-text text-2xl font-semibold">내 요청</h1>
          <p className="text-muted mt-1 text-sm leading-6">
            링크로 남긴 물품은 등록되면 여기서 바로 구매하실 수 있습니다. 견적 요청은 견적서가 도착하면 견적 번호가 붙습니다.
          </p>
          {isRequestStub() && (
            <p className="bg-highlight-soft text-highlight-strong mt-4 rounded-xl px-4 py-2.5 text-xs font-semibold">
              세모 연동이 없는 환경입니다 — 여기 보이는 요청은 로컬에만 남고 담당자에게 전달되지 않습니다.
            </p>
          )}

          {!items || !others ? (
            <p className="bg-light-soft text-muted mt-6 rounded-lg px-5 py-6 text-sm">로그인하면 내 요청을 볼 수 있습니다.</p>
          ) : (
            <>
              {items.error && <LoadError message={items.error} />}
              {items.rows.length > 0 && (
                <section aria-labelledby="item-requests-title" className="mt-8">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <h2 id="item-requests-title" className="text-text text-lg font-semibold">
                      링크로 물품등록 요청
                    </h2>
                    <Link href="/shop/request?type=link" className="text-primary inline-flex min-h-11 items-center text-sm font-semibold hover:underline">
                      링크 남기기 ›
                    </Link>
                  </div>
                  {registered > 0 && (
                    <p className="text-highlight-strong mt-1 text-sm font-semibold">등록된 물품 {registered}건 — 바로 구매하실 수 있어요.</p>
                  )}
                  <ItemRequestList requests={items.rows} />
                </section>
              )}

              {others.error && <LoadError message={others.error} />}
              {others.rows.length > 0 && (
                <section aria-labelledby="other-requests-title" className="mt-10">
                  <h2 id="other-requests-title" className="text-text text-lg font-semibold">
                    견적·그 밖의 요청
                  </h2>
                  <RequestList requests={others.rows} />
                </section>
              )}

              {!items.error && !others.error && items.rows.length + others.rows.length === 0 && <Empty />}
            </>
          )}
        </div>
      </div>
    </main>
  )
}

function LoadError({ message }: { message: string }) {
  return (
    <p role="alert" className="mt-6 rounded-xl bg-[#FDECEC] px-4 py-3 text-sm leading-5 text-[#B3261E]">
      {message}
    </p>
  )
}

function Empty() {
  return (
    <div className="bg-light-soft mt-6 rounded-lg px-5 py-10 text-center">
      <p className="text-muted text-sm">아직 보낸 요청이 없습니다.</p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <Link
          href="/shop/request?type=link"
          className="bg-primary hover:bg-primary-dark rounded-full px-5 py-2.5 text-sm font-semibold text-white transition-colors"
        >
          링크로 물품등록 요청
        </Link>
        <Link href="/shop/services" className="text-primary bg-blue-tint-2 rounded-full px-5 py-2.5 text-sm font-semibold">
          사무실 관리 견적
        </Link>
        <Link href="/shop/request?type=sourcing" className="text-primary bg-blue-tint-2 rounded-full px-5 py-2.5 text-sm font-semibold">
          구해드림
        </Link>
      </div>
    </div>
  )
}
