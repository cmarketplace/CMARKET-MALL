import Link from 'next/link'

import type { LegalBlock, LegalDocumentContent } from '@/config/legal/types'
import { TENANT } from '@/config/tenant'

import LandingFooter from './LandingFooter'

/**
 * 약관·방침 화면. 길어서 앞에 차례를 두고, 항목은 표 대신 카드로 쌓는다 — 휴대폰에서 표가 옆으로
 * 넘치면 정작 읽어야 할 «누구에게 얼마 동안» 이 잘려 나간다.
 */
export default function LegalDocument({ document }: { document: LegalDocumentContent }) {
  return (
    <div className="landing-theme flex flex-1 flex-col break-keep">
      <header className="border-border border-b bg-white">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-5 sm:px-8">
          <Link href="/" className="text-text hover:text-primary inline-flex min-h-11 items-center text-lg font-semibold">
            {TENANT.shopName}
          </Link>
          <Link href="/shop" className="text-muted-strong hover:text-primary inline-flex min-h-11 items-center text-sm font-medium">
            쇼핑몰 바로가기
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-14 sm:px-8 sm:py-20">
        <h1 className="text-text text-[30px] leading-[1.32] font-semibold sm:text-[40px]">{document.title}</h1>
        <p className="text-muted mt-3 text-sm">시행일 {document.effectiveDate}</p>
        <p className="text-muted-strong mt-6 text-base leading-[1.8]">{document.intro}</p>

        <nav aria-label="차례" className="bg-violet-soft mt-10 rounded-2xl px-5 py-4 sm:px-7 sm:py-5">
          <ol className="grid gap-x-6 sm:grid-cols-2">
            {document.sections.map(section => (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  className="text-muted-strong hover:text-primary inline-flex min-h-10 items-center text-sm font-medium"
                >
                  {section.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        {document.sections.map(section => (
          <section key={section.id} id={section.id} aria-labelledby={`${section.id}-title`} className="mt-12 scroll-mt-6">
            <h2 id={`${section.id}-title`} className="text-text text-xl leading-[1.5] font-semibold">
              {section.title}
            </h2>
            <div className="mt-4 space-y-4">
              {section.body.map((block, index) => (
                <Block key={index} block={block} />
              ))}
            </div>
          </section>
        ))}
      </main>

      <LandingFooter />
    </div>
  )
}

function Block({ block }: { block: LegalBlock }) {
  if (typeof block === 'string') {
    return <p className="text-muted-strong text-base leading-[1.8]">{block}</p>
  }

  if ('list' in block) {
    return (
      <ul className="text-muted-strong list-disc space-y-2 pl-5 text-base leading-[1.8]">
        {block.list.map(item => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    )
  }

  if ('link' in block) {
    return (
      <p>
        <a
          href={block.link.url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary inline-flex min-h-11 items-center text-base font-semibold underline underline-offset-4"
        >
          {block.link.label}
          <span className="sr-only"> 새 창으로 열기</span>
        </a>
      </p>
    )
  }

  return (
    <div className="space-y-3">
      {block.entries.map(entry => (
        <div key={entry.name} className="border-border rounded-2xl border bg-white px-5 py-4 sm:px-6 sm:py-5">
          <h3 className="text-text text-base font-semibold">{entry.name}</h3>
          <dl className="mt-3 space-y-2">
            {entry.fields.map(([label, value]) => (
              <div key={label} className="grid gap-x-4 gap-y-0.5 text-sm leading-[1.7] sm:grid-cols-[9rem_1fr]">
                <dt className="text-muted">{label}</dt>
                <dd className="text-muted-strong [overflow-wrap:anywhere]">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </div>
  )
}
