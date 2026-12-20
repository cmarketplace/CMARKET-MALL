'use client'

import { useEffect, useRef, useState } from 'react'
import { useSession } from 'next-auth/react'
import { LogOut, UserRound } from 'lucide-react'

import { signOutFromShop } from '@/app/actions/auth'
import { toShopIdentity } from '@/lib/shop-identity'

/**
 * 헤더의 «누가 로그인했나» + 로그아웃.
 *
 * 이 몰의 이용자에는 **사번 계정**이 섞여 이름만으로는 동명이인을 가릴 수 없다 — 펼친 화면에
 * 사번을 함께 보여준다. 좁은 화면에서는 이름을 감추고 아이콘만 남긴다(헤더가 장바구니와
 * 로고를 이미 쓰고 있어 이름까지 항상 걸면 줄이 밀린다). 정보는 감춰지지 않는다.
 *
 * 회원 계정은 이름 자리에 상호가 온다 — 기관 이름은 «한국파스퇴르연구소_테스트» 처럼 길다(2026-12-20 대표 화면).
 * 넓이를 정해 말줄임하고, 마우스를 올리면(title) 전체 이름이 보인다. 펼친 판에는 줄여 쓰지 않고 다 적는다.
 */
export default function ShopUserMenu() {
  const { data: session, status } = useSession()
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return

    const onPointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }

    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const identity = toShopIdentity(session ?? null)

  // 세션 복원 중이거나 로그인이 아직 붙지 않은 환경에서는 아무것도 그리지 않는다 —
  // 여기서 «담당자님» 같은 고정 문구를 넣으면 잘못된 신원이 잠깐이라도 화면에 걸린다.
  if (status === 'loading' || !identity) return null

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((previous) => !previous)}
        aria-expanded={open}
        aria-haspopup="menu"
        title={identity.displayName}
        className="text-primary hover:bg-white/70 flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-full px-2.5 py-2.5 text-base font-semibold whitespace-nowrap transition-colors sm:px-3"
      >
        <UserRound size={20} strokeWidth={1.5} className="shrink-0" />

        {/* 버튼이 flex 라 이 칸은 블록으로 서서 최대 너비·말줄임이 걸린다 */}
        <span className="hidden max-w-36 min-w-0 truncate sm:inline xl:max-w-48">{identity.displayName}</span>

        <span className="sr-only">계정 메뉴 열기</span>
      </button>

      {open && (
        <div
          role="menu"
          className="rounded-md absolute right-0 z-50 mt-2 w-64 overflow-hidden bg-white shadow-[0_12px_32px_rgba(1,35,80,0.18)]"
        >
          <div className="px-4 py-3.5">
            {/* 펼친 판은 넓이가 정해져 있다 — 긴 상호도 줄여 쓰지 않고 줄을 바꿔 다 적는다 */}
            <p className="text-text text-base leading-6 font-semibold break-all">{identity.displayName}</p>

            <p className="text-muted mt-1 truncate text-sm">
              {identity.isEmployee ? '사번' : '아이디'} {identity.memberId}
            </p>

            {identity.affiliation && (
              <p className="text-muted mt-0.5 truncate text-sm">{identity.affiliation}</p>
            )}
          </div>

          {/* 주문 내역은 머리말 바로가기와 메뉴 «내 구매» 에 있다 — 여기에 세 번째로 두지 않는다 */}
          <div className="bg-border h-px" aria-hidden="true" />

          <form action={signOutFromShop}>
            <button
              type="submit"
              role="menuitem"
              className="text-muted hover:bg-bg flex w-full cursor-pointer items-center gap-2 px-4 py-3.5 text-left text-base font-semibold transition-colors"
            >
              <LogOut size={18} strokeWidth={1.8} />
              로그아웃
            </button>
          </form>
        </div>
      )}
    </div>
  )
}
