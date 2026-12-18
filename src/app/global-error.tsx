'use client'

import './globals.css'

import { TENANT } from '@/config/tenant'

/**
 * 맨 바깥 껍데기(`app/layout.tsx`)까지 넘어졌을 때의 마지막 화면 — Next 기본 영어 화면 대신.
 * 이 화면은 바깥 껍데기를 대신하므로 `<html>`·`<body>` 를 스스로 그린다(글꼴은 시스템 글꼴).
 * 보통은 `error.tsx` · `shop/error.tsx` 가 먼저 받는다.
 */
export default function GlobalError({
  error,
  unstable_retry,
  reset,
}: {
  error: Error & { digest?: string }
  unstable_retry?: () => void
  reset?: () => void
}) {
  const retry = unstable_retry ?? reset
  const { tel, email } = TENANT.business

  return (
    <html lang="ko">
      <body className="flex min-h-screen items-center justify-center bg-white px-5">
        <title>{TENANT.shopName}</title>
        <div role="alert" className="max-w-md text-center break-keep">
          <h1 className="text-text text-xl leading-[1.4] font-semibold">화면을 보여 드리지 못했습니다</h1>
          <p className="text-muted mt-3 text-sm leading-6">잠깐 문제가 생겼습니다. 다시 시도해 주세요.</p>
          <div className="mt-7 flex flex-wrap justify-center gap-2">
            {retry ? (
              <button
                type="button"
                onClick={() => retry()}
                className="bg-primary hover:bg-primary-dark inline-flex min-h-11 cursor-pointer items-center rounded-full px-6 text-sm font-semibold text-white transition-colors"
              >
                다시 시도
              </button>
            ) : null}
            {/* 바깥 껍데기가 없는 상태라 화면 전환 대신 새로 연다 */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- 위와 같은 까닭 */}
            <a
              href="/"
              className="bg-bg hover:bg-bg-secondary text-muted-strong inline-flex min-h-11 items-center rounded-full px-6 text-sm font-semibold transition-colors"
            >
              첫 화면으로
            </a>
          </div>
          <p className="text-muted mt-8 text-sm leading-6">
            계속 안 되면 알려 주세요. {TENANT.companies.operator.name} {tel} · {email}
          </p>
          {error.digest ? <p className="text-muted mt-1 text-sm leading-6">오류 번호 {error.digest}</p> : null}
        </div>
      </body>
    </html>
  )
}
