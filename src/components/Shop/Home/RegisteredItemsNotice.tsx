import Link from 'next/link'

import { RegisteredItemRow } from '@/components/Shop/Requests/ItemRequestList'
import type { ItemRequest } from '@/lib/item-request-types'

const SHOWN = 3

/** 몰 홈 맨 위 — 요청한 물품이 올라왔으니 사러 가자는 알림. 사거나 14일이 지나면 사라진다(`itemsWaitingToBuy`). */
export default function RegisteredItemsNotice({ requests }: { requests: ItemRequest[] }) {
  if (requests.length === 0) return null
  return (
    <section aria-labelledby="registered-items" className="border-border rounded-2xl border bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="registered-items" className="text-text text-lg font-semibold">
          요청하신 물품이 등록됐어요
        </h2>
        <Link href="/shop/requests" className="text-primary inline-flex min-h-11 items-center text-sm font-semibold hover:underline">
          {requests.length > SHOWN ? `${requests.length}개 모두 보기` : '내 요청 보기'}
        </Link>
      </div>
      {requests.slice(0, SHOWN).map(request => request.item && <RegisteredItemRow key={request.id} item={request.item} />)}
    </section>
  )
}
