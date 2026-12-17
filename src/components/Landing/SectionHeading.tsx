import type { ReactNode } from 'react'

import { RevealTitle } from './SectionReveal'

/** 섹션 제목 묶음 — 작은 보라 글자, 가운데 큰 제목(보라 강조어 하나), 옅은 설명. 규격을 여기 한 곳에만 둔다. */
export default function SectionHeading({
  eyebrow,
  title,
  description,
  align = 'center',
}: {
  eyebrow?: string
  title: ReactNode
  description?: ReactNode
  align?: 'center' | 'left'
}) {
  return (
    <RevealTitle className={align === 'center' ? 'mx-auto max-w-3xl text-center' : 'text-center lg:text-left'}>
      {eyebrow && <p className="text-violet text-sm font-semibold sm:text-base">{eyebrow}</p>}
      <h2 className={`text-text text-[30px] leading-[1.32] font-semibold sm:text-[40px] lg:text-[46px] ${eyebrow ? 'mt-3' : ''}`}>{title}</h2>
      {description && <p className="text-muted mt-5 text-base leading-[1.8] sm:text-lg">{description}</p>}
    </RevealTitle>
  )
}

/** 보라 단추 — 히어로·마무리와 같은 모양. */
export const landingButtonClass =
  'bg-violet hover:bg-violet-strong inline-flex h-13 items-center justify-center gap-1.5 rounded-control px-7 text-base font-semibold text-white transition-colors'

export const landingGhostButtonClass =
  'text-violet-strong bg-violet-soft hover:bg-accent inline-flex h-13 items-center justify-center gap-1.5 rounded-control px-6 text-base font-semibold transition-colors'
