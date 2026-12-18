'use client'

import { useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ExternalLink } from 'lucide-react'

import {
  CANCELABLE_ITEM_REQUEST_STATUSES,
  ITEM_REQUEST_STATUS_HINT,
  ITEM_REQUEST_STATUS_LABEL,
  type ItemRequest,
  type ItemRequestStatus,
  type RegisteredItem,
} from '@/lib/item-request-types'
import { formatKDateTime } from '@/lib/kdate'
import { productImage } from '@/lib/product-image'
import { cancelItemRequest } from '@/lib/send-request'

const STATUS_TONE: Record<ItemRequestStatus, string> = {
  RECEIVED: 'bg-blue-tint-2 text-primary',
  IN_REVIEW: 'bg-blue-tint-2 text-primary',
  REGISTERED: 'bg-highlight-soft text-highlight-strong',
  REJECTED: 'bg-bg text-muted-strong',
  CANCELED: 'bg-bg text-muted-strong',
}

/** 물품등록 요청 목록 — 등록된 것은 그 자리에서 사러 간다. */
export default function ItemRequestList({ requests }: { requests: ItemRequest[] }) {
  return (
    <ol className="mt-4 space-y-3">
      {requests.map(request => (
        <ItemRequestCard key={request.id} request={request} />
      ))}
    </ol>
  )
}

function ItemRequestCard({ request }: { request: ItemRequest }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const gone = request.status === 'REGISTERED' && !request.item

  const cancel = async () => {
    if (!window.confirm('이 물품등록 요청을 취소할까요?')) return
    setBusy(true)
    setError(null)
    try {
      await cancelItemRequest(request.id)
      router.refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '취소하지 못했습니다.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="border-border rounded-2xl border bg-white p-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_TONE[request.status]}`}>
          {ITEM_REQUEST_STATUS_LABEL[request.status]}
        </span>
        <span className="text-muted ml-auto text-xs tabular-nums">{request.requestNo}</span>
      </div>
      <p className="text-text mt-2 text-base font-semibold break-words">{request.title}</p>
      <p className="text-muted mt-0.5 text-xs">
        {formatKDateTime(request.createdAt)} 접수{request.quantity && ` · ${request.quantity}`}
      </p>
      <p className="text-muted mt-2 text-sm leading-6">
        {gone ? '등록했던 물품을 지금은 팔지 않습니다. 아직 필요하시면 링크를 다시 남겨 주세요.' : ITEM_REQUEST_STATUS_HINT[request.status]}
      </p>

      {request.item && <RegisteredItemRow item={request.item} />}
      {request.replyNote && (
        <p className="bg-light-soft text-text mt-3 rounded-lg px-3 py-2 text-sm leading-6 break-words whitespace-pre-line">
          <span className="text-muted block text-xs font-semibold">세모네모 담당자</span>
          {request.replyNote}
        </p>
      )}

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <a
          href={request.url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-muted-strong hover:bg-bg -ml-2.5 inline-flex min-h-11 items-center gap-1.5 rounded-control px-2.5 text-xs font-semibold"
        >
          남긴 링크 열기 <ExternalLink size={14} aria-hidden="true" />
          <span className="sr-only">(새 창)</span>
        </a>
        {CANCELABLE_ITEM_REQUEST_STATUSES.includes(request.status) && (
          <button
            type="button"
            onClick={cancel}
            disabled={busy}
            className="ml-auto min-h-11 cursor-pointer rounded-control px-2.5 text-xs font-semibold text-[#B3261E] hover:bg-[#FDECEC] disabled:opacity-60"
          >
            {busy ? '취소하는 중…' : '요청 취소'}
          </button>
        )}
      </div>

      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-[#FDECEC] px-4 py-3 text-sm leading-5 text-[#B3261E]">
          {error}
        </p>
      )}
    </li>
  )
}

/** 등록된 상품 한 줄 — 사진·이름·«구매하러 가기». 가격은 부가세 포함가로 보이는 상품 화면에서 본다. */
export function RegisteredItemRow({ item }: { item: RegisteredItem }) {
  const detail = [item.manufacturer, item.unit].filter(Boolean).join(' · ')
  return (
    <div className="bg-highlight-soft mt-3 flex flex-col gap-3 rounded-xl p-3 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <Image
          src={productImage({ imageUrl: item.imageUrl, name: item.name })}
          alt=""
          width={56}
          height={56}
          className="h-14 w-14 shrink-0 rounded-media bg-white object-cover"
        />
        <div className="min-w-0">
          <p className="text-text line-clamp-2 text-sm font-semibold break-words">{item.name}</p>
          {detail && <p className="text-muted-strong mt-0.5 truncate text-xs">{detail}</p>}
        </div>
      </div>
      <Link
        href={`/shop/${item.id}`}
        className="bg-primary hover:bg-primary-dark inline-flex min-h-12 shrink-0 items-center justify-center rounded-control px-5 text-sm font-semibold text-white transition-colors"
      >
        구매하러 가기<span className="sr-only"> — {item.name}</span>
      </Link>
    </div>
  )
}
