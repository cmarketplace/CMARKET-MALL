'use client'

import { useId, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { X } from 'lucide-react'

import { RegisteredItemRow } from '@/components/Shop/Requests/ItemRequestList'
import type { ItemRequest } from '@/lib/item-request-types'
import {
  dismissedStorageKey,
  noticeToShow,
  readDismissed,
  REGISTERED_NOTICE_SHOWN,
  withDismissed,
} from '@/lib/registered-notice'

/*
 * 닫은 기록 — 브라우저 저장소(사람마다 키가 따로). 서버 렌더에는 저장소가 없어서 외부 스토어로 읽는다:
 * 하이드레이션 동안에는 «아직 모름»(null)으로 아무것도 그리지 않고, 끝난 뒤 저장된 값으로 갈아탄다 — 닫은 띠가 번쩍이지 않는다.
 * 저장소가 막힌 환경(사파리 프라이빗 등)에서는 이 탭 안에서만 기억한다.
 */
const memory = new Map<string, string>()
const listeners = new Set<() => void>()

function readRaw(key: string): string {
  try {
    const stored = window.localStorage.getItem(key)
    if (stored !== null) return stored
  } catch {
    // 저장소를 못 읽어도 띠는 그린다.
  }
  return memory.get(key) ?? ''
}

function writeRaw(key: string, value: string): void {
  memory.set(key, value)
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // 못 적으면 이 탭에서만 닫혀 있다.
  }
  listeners.forEach(notify => notify())
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  // 다른 탭에서 닫은 것도 따라온다.
  const onStorage = () => listener()
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

const unknownOnServer = () => null

/**
 * 몰 홈 맨 위 «요청하신 물품이 등록됐어요» — 링크로 요청한 물품이 올라왔으니 사러 가자는 띠.
 * 고르는 규칙(등록 완료·지금 파는 물품·14일·아직 안 삼)은 서버가 `registeredToBuy` 로 정해 넘기고, 여기서는 닫은 것만 뺀다.
 */
export default function RegisteredItemsNotice({ memberKey, candidates }: { memberKey: string; candidates: ItemRequest[] }) {
  const key = dismissedStorageKey(memberKey)
  const raw = useSyncExternalStore(subscribe, () => readRaw(key), unknownOnServer)
  const [closed, setClosed] = useState(false)
  const titleId = useId()

  if (raw === null) return null
  const shown = noticeToShow(candidates, readDismissed(raw))
  if (shown.length === 0) {
    return closed ? (
      <p role="status" className="sr-only">
        등록 알림을 닫았습니다. 등록된 물품은 «내 요청»에서 다시 볼 수 있습니다.
      </p>
    ) : null
  }

  const close = () => {
    writeRaw(key, withDismissed(readRaw(key), candidates))
    setClosed(true)
  }

  return (
    <section aria-labelledby={titleId} className="border-border rounded-2xl border bg-white p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={titleId} className="text-text text-lg font-semibold">
            요청하신 물품이 등록됐어요
          </h2>
          <p className="text-muted mt-1 text-sm leading-6">링크로 남기신 물품을 세모네모에 올렸습니다. 바로 구매하실 수 있어요.</p>
        </div>
        <button
          type="button"
          onClick={close}
          aria-label="등록 알림 닫기"
          className="text-muted-strong hover:bg-bg -mt-2 -mr-2 inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-control"
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      {shown.slice(0, REGISTERED_NOTICE_SHOWN).map(request => request.item && <RegisteredItemRow key={request.id} item={request.item} />)}
      <Link href="/shop/requests" className="text-primary mt-2 inline-flex min-h-11 items-center text-sm font-semibold hover:underline">
        {shown.length > REGISTERED_NOTICE_SHOWN ? `등록된 물품 ${shown.length}개 모두 보기 ›` : '내 요청에서 보기 ›'}
      </Link>
    </section>
  )
}
