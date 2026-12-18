import Link from 'next/link'
import { ChevronRight } from 'lucide-react'

import { HubHeader } from '../Requests/RequestKit'

/** 지난 회차·다음 회차 한 칸 — 이번 회차처럼 보이지 않게 이름표를 먼저 붙인다. */
export interface RoundNote {
  /** «지난 회차» / «다음 회차» */
  label: string
  title: string
  detail: string
  /** 그 회차 품목을 몰에서 찾는 길(선택) */
  items?: { label: string; href: string }[]
}

/** 이미 있는 다른 길 — 전체 상품·구해드림·정기구독·내 요청 등 */
export interface RoundPath {
  href: string
  label: string
  hint: string
}

/**
 * 열린 회차가 없는 행사 화면(공동구매·연간 단가계약) — «지금 열린 회차가 없습니다» 와 다른 길.
 *
 * 끝난 회차는 «지난 회차» 로만 적는다. «다음 회차 알림» 신청은 두지 않는다 — 신청을 받아 보낼 곳
 * (세모 알림·요청 원장의 종류)이 아직 없어서, 누를 수 있는 단추를 만들면 거짓 약속이 된다.
 */
export default function NoOpenRound({
  eyebrow,
  title,
  description,
  notes,
  paths,
}: {
  eyebrow: string
  title: string
  description: string
  notes: RoundNote[]
  paths: RoundPath[]
}) {
  return (
    <div className="space-y-8">
      <HubHeader eyebrow={eyebrow} title={title} description={description} />

      {notes.length > 0 && (
        <ul className="grid gap-3 lg:grid-cols-2">
          {notes.map(note => (
            <li key={note.label} className="bg-light-soft border-border rounded-2xl border px-5 py-4">
              <p className="text-muted text-xs font-semibold">{note.label}</p>
              <p className="text-text mt-1 text-base font-semibold">{note.title}</p>
              <p className="text-muted mt-1 text-sm leading-6">{note.detail}</p>
              {note.items && note.items.length > 0 && (
                <div className="mt-3">
                  <p className="text-muted-strong text-sm">이 회차 품목은 몰에서 바로 찾아볼 수 있습니다.</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {note.items.map(item => (
                      <Link
                        key={`${item.label}:${item.href}`}
                        href={item.href}
                        className="border-border text-text hover:border-primary hover:text-primary inline-flex min-h-11 items-center rounded-full border bg-white px-4 text-sm font-semibold transition-colors"
                      >
                        {item.label}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <section aria-labelledby="no-open-round-paths">
        <h2 id="no-open-round-paths" className="text-text text-base font-semibold">
          지금 필요한 물건은 이렇게 구하세요
        </h2>
        <ul className="mt-3 grid gap-3 sm:grid-cols-3">
          {paths.map(path => (
            <li key={path.href}>
              <Link
                href={path.href}
                className="border-border hover:border-primary group flex h-full min-h-11 items-start justify-between gap-3 rounded-2xl border bg-white p-5 transition-colors"
              >
                <span>
                  <span className="text-text group-hover:text-primary block text-base font-semibold transition-colors">
                    {path.label}
                  </span>
                  <span className="text-muted mt-1 block text-sm leading-6">{path.hint}</span>
                </span>
                <ChevronRight size={18} strokeWidth={1.5} aria-hidden="true" className="text-muted mt-0.5 shrink-0" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
