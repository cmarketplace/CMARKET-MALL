'use client'

import { useSyncExternalStore } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { X } from 'lucide-react'

import { getToastServerSnapshot, getToastSnapshot, hideToast, subscribeToast } from '@/lib/shop-toast'

/**
 * 몰 아래쪽 알림(`lib/shop-toast.ts`) — 몰 공통 껍데기(`ShopProvider`)에 하나만 둔다.
 *
 * 알림 칸(`aria-live`)은 늘 그려 두고 내용만 바꾼다 — 칸이 알림과 함께 생기면 화면 읽기 프로그램이
 * 첫 알림을 놓친다. 띄운 화면을 떠나면 그리지 않는다(되돌리기가 무엇을 되돌리는지 보이지 않는 자리).
 */
export default function ShopToast() {
  const toast = useSyncExternalStore(subscribeToast, getToastSnapshot, getToastServerSnapshot)
  const pathname = usePathname()
  const visible = toast !== null && (toast.path === null || toast.path === pathname)

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4 sm:bottom-6"
    >
      {visible && toast && (
        <div className="bg-text pointer-events-auto flex w-full max-w-md items-center gap-2 rounded-2xl py-1.5 pr-1.5 pl-4 text-sm text-white shadow-lg">
          <p className="min-w-0 flex-1 py-2 leading-5 break-keep">{toast.message}</p>
          {toast.action?.href ? (
            <Link
              href={toast.action.href}
              onClick={() => hideToast(toast.id)}
              className="text-accent flex min-h-11 shrink-0 items-center rounded-xl px-3 font-semibold hover:bg-white/10"
            >
              {toast.action.label}
            </Link>
          ) : toast.action ? (
            <button
              type="button"
              onClick={() => {
                toast.action?.onClick?.()
                hideToast(toast.id)
              }}
              className="text-accent flex min-h-11 shrink-0 cursor-pointer items-center rounded-xl px-3 font-semibold hover:bg-white/10"
            >
              {toast.action.label}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => hideToast(toast.id)}
            aria-label="알림 닫기"
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl text-white/70 hover:bg-white/10 hover:text-white"
          >
            <X size={16} strokeWidth={2} />
          </button>
        </div>
      )}
    </div>
  )
}
