'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { RotateCw } from 'lucide-react'

import { STATUS_PRIMARY } from './StatusPanel'

/**
 * «다시 시도» — 이 화면의 서버 자료를 다시 받아 그린다.
 *
 * 오류 화면(error.tsx)은 Next 가 넘겨 주는 `unstable_retry` 를 `onRetry` 로 준다. 주지 않으면
 * `router.refresh()` 로 지금 주소를 서버에서 다시 그린다(피드가 돌아왔으면 그대로 상세가 뜬다).
 * 누르는 동안은 잠가 둔다 — 연타해도 한 번만 다시 받는다.
 */
export default function RetryButton({ onRetry, className = STATUS_PRIMARY }: { onRetry?: () => void; className?: string }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  return (
    <button
      type="button"
      disabled={pending}
      aria-busy={pending}
      onClick={() => startTransition(() => (onRetry ? onRetry() : router.refresh()))}
      className={className}
    >
      <RotateCw size={16} strokeWidth={1.8} aria-hidden="true" className={pending ? 'motion-safe:animate-spin' : undefined} />
      {pending ? '다시 불러오는 중…' : '다시 시도'}
    </button>
  )
}
