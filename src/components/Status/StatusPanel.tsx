import type { LucideIcon } from 'lucide-react'

/**
 * «없음 · 실패 · 다시 로그인» 같은 안내 한 칸 — 그림표 · 제목 · 설명 · 길(단추) · 덧붙임.
 *
 * 몰(`ShopStatusPage`)과 몰 밖(`SiteFrame`)이 같이 쓴다. 색은 토큰만 쓰므로 랜딩 테마 안에서는
 * 저절로 먹색 단추가 된다. 화면 전체의 제목이면 `h1`, 목록 안에 끼우는 안내면 `h2`.
 */
interface StatusPanelProps {
  icon: LucideIcon
  title: string
  /** 설명 — 짧게 한두 문장 */
  children?: React.ReactNode
  /** 단추·링크들. `STATUS_PRIMARY` / `STATUS_SECONDARY` 를 쓴다 */
  actions?: React.ReactNode
  /** 연락처·오류 번호처럼 맨 아래 작게 붙는 것 */
  footnote?: React.ReactNode
  as?: 'h1' | 'h2'
  role?: 'alert' | 'status'
}

export default function StatusPanel({ icon: Icon, title, children, actions, footnote, as = 'h1', role }: StatusPanelProps) {
  const Heading = as

  return (
    <div role={role} className="mx-auto flex max-w-lg flex-col items-center py-16 text-center break-keep sm:py-24">
      <span aria-hidden="true" className="bg-blue-tint-2 text-primary flex h-14 w-14 items-center justify-center rounded-full">
        <Icon size={26} strokeWidth={1.6} />
      </span>

      <Heading className="text-text mt-5 text-xl leading-[1.4] font-semibold sm:text-2xl">{title}</Heading>

      {children ? <div className="text-muted mt-3 text-sm leading-6 text-balance sm:text-base sm:leading-7">{children}</div> : null}

      {actions ? <div className="mt-7 flex flex-wrap justify-center gap-2">{actions}</div> : null}

      {footnote ? <div className="mt-8 space-y-1">{footnote}</div> : null}
    </div>
  )
}

/** 먼저 누를 길 */
export const STATUS_PRIMARY =
  'bg-primary hover:bg-primary-dark inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold text-white transition-colors disabled:cursor-wait disabled:opacity-60'

/** 다른 길 */
export const STATUS_SECONDARY =
  'bg-bg hover:bg-bg-secondary text-muted-strong inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold transition-colors'
