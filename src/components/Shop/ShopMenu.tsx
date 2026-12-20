'use client'

import Link from 'next/link'
import { useEffect, useId, useRef, useState } from 'react'
import { ChevronDown, Menu, X } from 'lucide-react'

import { activeShopMenuItem, type ShopMenuGroup, type ShopMenuItem } from '@/lib/shop-menu'

interface ShopMenuProps {
  /** 보일 묶음(`visibleShopMenu` 로 거른 것) */
  groups: ShopMenuGroup[]
  pathname: string
}

/** 좁은 화면의 «메뉴» 판. 넓은 화면의 묶음 키와 겹치지 않는 이름 */
const ALL = 'all'

/**
 * 머리말 두 번째 줄의 몰 메뉴.
 *
 * - 넓은 화면(lg 이상): 묶음 이름 네 개. 누르면 그 묶음의 칸이 아래로 펼쳐진다.
 * - 좁은 화면: «메뉴» 단추 하나. 누르면 네 묶음이 한 판에 다 펼쳐진다 —
 *   예전처럼 옆으로 밀어야 보이는 칸이 없다.
 *
 * 닫기: Esc(펼친 단추로 초점을 돌려준다) · 바깥 누르기 · 칸 누르기.
 * 다른 화면으로 가면 머리말이 새로 그려져 저절로 닫힌다.
 */
export default function ShopMenu({ groups, pathname }: ShopMenuProps) {
  const [open, setOpen] = useState<string | null>(null)
  const rootRef = useRef<HTMLElement>(null)
  const idPrefix = useId()
  const active = activeShopMenuItem(groups, pathname)

  useEffect(() => {
    if (!open) return

    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(null)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      rootRef.current?.querySelector<HTMLButtonElement>(`[data-menu-trigger="${open}"]`)?.focus()
      setOpen(null)
    }

    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const toggle = (key: string) => setOpen(previous => (previous === key ? null : key))
  const close = () => setOpen(null)

  return (
    <nav ref={rootRef} aria-label="쇼핑몰 메뉴" className="flex shrink-0 items-center">
      {/* ── 좁은 화면: 메뉴 단추 + 한 판 ── */}
      <button
        type="button"
        data-menu-trigger={ALL}
        onClick={() => toggle(ALL)}
        aria-expanded={open === ALL}
        aria-controls={`${idPrefix}-${ALL}`}
        className="text-muted-strong hover:bg-bg -ml-2 flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition-colors lg:hidden"
      >
        {open === ALL ? (
          <X aria-hidden="true" size={20} strokeWidth={1.6} />
        ) : (
          <Menu aria-hidden="true" size={20} strokeWidth={1.6} />
        )}
        메뉴
      </button>

      {open === ALL && (
        // 머리말(sticky) 바로 아래에 겹쳐 펼친다 — 본문을 밀어내지 않는다
        <div
          id={`${idPrefix}-${ALL}`}
          className="absolute inset-x-0 top-full max-h-[calc(100dvh-8rem)] overflow-y-auto border-t border-bg bg-white shadow-[0_12px_32px_rgba(24,45,82,0.16)] lg:hidden"
        >
          <div className="container-shop grid gap-5 py-5 sm:grid-cols-2">
            {groups.map(group => (
              <section key={group.key} aria-labelledby={`${idPrefix}-${group.key}-title`}>
                <h2 id={`${idPrefix}-${group.key}-title`} className="text-muted mb-2 text-sm font-semibold">
                  {group.label}
                </h2>
                <ul className="grid grid-cols-2 gap-1.5">
                  {group.items.map(item => (
                    <li key={item.key}>
                      <MenuLink item={item} current={item === active} onNavigate={close} variant="panel" />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </div>
      )}

      {/* ── 넓은 화면: 묶음 네 개, 누르면 아래로 ── */}
      <ul className="-ml-3 hidden items-center gap-1 lg:flex">
        {groups.map(group => {
          const isOpen = open === group.key
          const isCurrent = active !== null && group.items.includes(active)
          return (
            <li key={group.key} className="relative">
              <button
                type="button"
                data-menu-trigger={group.key}
                onClick={() => toggle(group.key)}
                aria-expanded={isOpen}
                aria-controls={`${idPrefix}-${group.key}`}
                className={`relative flex min-h-11 cursor-pointer items-center gap-1 px-3 text-sm transition-colors ${
                  isCurrent || isOpen ? 'text-text font-semibold' : 'text-muted hover:text-text'
                }`}
              >
                {group.label}
                <ChevronDown
                  aria-hidden="true"
                  size={15}
                  strokeWidth={1.8}
                  className={`text-muted transition-transform ${isOpen ? 'rotate-180' : ''}`}
                />
                {isCurrent && (
                  <span aria-hidden="true" className="bg-primary absolute inset-x-3 bottom-0 h-[2px] rounded-full" />
                )}
              </button>

              {isOpen && (
                <ul
                  id={`${idPrefix}-${group.key}`}
                  className="absolute top-full left-0 z-50 mt-1 min-w-44 rounded-xl bg-white p-1.5 shadow-[0_12px_32px_rgba(24,45,82,0.16)]"
                >
                  {group.items.map(item => (
                    <li key={item.key}>
                      <MenuLink item={item} current={item === active} onNavigate={close} variant="dropdown" />
                    </li>
                  ))}
                </ul>
              )}
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

function MenuLink({
  item,
  current,
  onNavigate,
  variant,
}: {
  item: ShopMenuItem
  current: boolean
  onNavigate: () => void
  variant: 'panel' | 'dropdown'
}) {
  const shape =
    variant === 'panel'
      ? `rounded-xl px-3.5 ${current ? '' : 'bg-bg'}`
      : 'rounded-lg px-3.5 whitespace-nowrap'
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={current ? 'page' : undefined}
      className={`flex min-h-11 items-center text-sm transition-colors ${shape} ${
        // 지금 화면 — 단추·탭과 같은 남색 계열(민트는 «좋은 상태» 표시에만 쓴다).
        // 휴대폰 판은 칸이 모두 회색이라 남색으로 채워 가르고, 넓은 화면 펼침 목록은 연회색 면에 남색 글자.
        current
          ? variant === 'panel'
            ? 'bg-primary text-white font-semibold'
            : 'bg-[#eceef1] text-primary font-semibold'
          : 'text-muted-strong hover:bg-bg-secondary'
      }`}
    >
      {item.label}
    </Link>
  )
}
