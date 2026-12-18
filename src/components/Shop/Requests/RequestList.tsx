'use client'

import { useId, useRef, useState, type KeyboardEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ChevronDown, ChevronUp, FileText } from 'lucide-react'

import {
  CANCELABLE_REQUEST_STATUSES,
  MALL_REQUEST_STATUS_HINT,
  MALL_REQUEST_STATUS_LABEL,
  MALL_REQUEST_TYPE_LABEL,
  type MallRequest,
} from '@/lib/request-types'
import { formatKDateTime } from '@/lib/kdate'
import { cancelMallRequest } from '@/lib/send-request'

const STATUS_TONE: Record<MallRequest['status'], string> = {
  RECEIVED: 'bg-blue-tint-2 text-primary',
  IN_REVIEW: 'bg-blue-tint-2 text-primary',
  QUOTED: 'bg-highlight-soft text-highlight-strong',
  CONFIRMED: 'bg-highlight-soft text-highlight-strong',
  CLOSED: 'bg-bg text-muted',
  CANCELED: 'bg-bg text-muted',
}


/** 내 요청 목록 — 카드마다 상태·견적 번호·운영자 회신, 펼치면 보낸 칸 그대로. */
export default function RequestList({ requests }: { requests: MallRequest[] }) {
  return (
    <ol className="mt-6 space-y-3">
      {requests.map(request => (
        <RequestCard key={request.id} request={request} />
      ))}
    </ol>
  )
}

function RequestCard({ request }: { request: MallRequest }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const cancelable = CANCELABLE_REQUEST_STATUSES.includes(request.status)
  const toggleRef = useRef<HTMLButtonElement>(null)
  const detailsId = useId()

  // 펼친 «보낸 내용» 은 Esc 로도 접는다 — 카드 안 어디에 초점이 있든 펼침 단추로 돌아간다.
  const closeOnEscape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !open) return
    setOpen(false)
    toggleRef.current?.focus()
  }

  const cancel = async () => {
    if (!window.confirm('이 요청을 취소할까요?')) return
    setBusy(true)
    setError(null)
    try {
      await cancelMallRequest(request.id)
      router.refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '취소하지 못했습니다.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <li onKeyDown={closeOnEscape} className="border-border rounded-2xl border bg-white p-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_TONE[request.status]}`}>
          {MALL_REQUEST_STATUS_LABEL[request.status]}
        </span>
        <span className="text-muted text-xs">{MALL_REQUEST_TYPE_LABEL[request.type]}</span>
        <span className="text-muted ml-auto text-sm tabular-nums">{request.requestNo}</span>
      </div>
      <p className="text-text mt-2 text-base font-semibold">{request.title}</p>
      <p className="text-muted mt-0.5 text-xs">{formatKDateTime(request.createdAt)} 접수</p>
      <p className="text-muted mt-2 text-sm leading-6">{MALL_REQUEST_STATUS_HINT[request.status]}</p>

      {request.quoteNo && (
        // 몰 밖에서 만든 번호일 수도 있다(세모 관리자 칸은 자유 글) — 그때 견적서 화면은 «몰에서 찾지 못함» 과
        // 담당자 회신 안내를 보여 준다(`?from=requests`).
        <Link
          href={`/shop/quotes/${encodeURIComponent(request.quoteNo)}?from=requests`}
          className="bg-highlight-soft text-highlight-strong mt-3 flex min-h-11 items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm font-semibold hover:underline"
        >
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <FileText size={16} aria-hidden="true" className="shrink-0" />
            <span className="break-all">견적서 {request.quoteNo}</span>
          </span>
          <span className="shrink-0">견적서 보기 ›</span>
        </Link>
      )}
      {request.replyNote && (
        <p className="bg-light-soft text-text mt-3 rounded-lg px-3 py-2 text-sm leading-6 whitespace-pre-line">
          <span className="text-muted block text-xs font-semibold">세모네모 담당자</span>
          {request.replyNote}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {/* 두 단추 모두 누르는 곳 44px(min-h-11) — 글씨는 그대로 두고 높이만 */}
        <button
          ref={toggleRef}
          type="button"
          onClick={() => setOpen(value => !value)}
          aria-expanded={open}
          aria-controls={detailsId}
          className="text-muted-strong hover:bg-bg inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-control px-2.5 text-xs font-semibold"
        >
          보낸 내용 {open ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
        </button>
        {cancelable && (
          <button
            type="button"
            onClick={cancel}
            disabled={busy}
            className="ml-auto inline-flex min-h-11 cursor-pointer items-center rounded-control px-2.5 text-xs font-semibold text-[#B3261E] hover:bg-[#FDECEC] disabled:opacity-60"
          >
            {busy ? '취소하는 중…' : '요청 취소'}
          </button>
        )}
      </div>

      {open && (
        <dl id={detailsId} className="bg-light-soft mt-2 grid gap-x-4 gap-y-1.5 rounded-xl p-4 text-sm sm:grid-cols-[120px_1fr]">
          {request.details.map((field, index) => (
            <div key={`${field.label}-${index}`} className="contents">
              <dt className="text-muted">{field.label}</dt>
              <dd className="text-text break-words whitespace-pre-line">{field.value}</dd>
            </div>
          ))}
          <dt className="text-muted">담당자</dt>
          <dd className="text-text">
            {request.contact.organization} · {request.contact.name} · {request.contact.tel}
          </dd>
        </dl>
      )}

      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-[#FDECEC] px-4 py-3 text-sm leading-5 text-[#B3261E]">
          {error}
        </p>
      )}
    </li>
  )
}
