'use client'

import { useId, useState } from 'react'
import { useRouter } from 'next/navigation'
import { BellRing, ClipboardPaste, Link2, PackagePlus } from 'lucide-react'

import { extractUrl, LINK_SHOPS } from '@/lib/link-shops'

import { RevealCard, RevealSection } from '../SectionReveal'
import SectionHeading from './SectionHeading'

const STEPS = [
  { icon: ClipboardPaste, title: '링크 남기기', body: '쇼핑몰에서 «공유하기»로 복사한 글을 그대로 붙여 넣어도 됩니다.' },
  { icon: PackagePlus, title: '담당자가 등록', body: '물품을 대 줄 공급사를 찾아 세모네모에 올립니다. 비슷한 상품이 이미 있으면 바로 보여 드립니다.' },
  { icon: BellRing, title: '알림 받고 구매', body: '등록되면 문자나 이메일로 알려 드립니다. 주소를 눌러 가격을 보고 바로 구매하세요.' },
]

/**
 * «인터넷에서 본 그 제품 사고 싶어요» — 링크를 남기면 몰에 등록해 드린다(2026-12-16 대표 결정, 그 전에는 «링크로 사기»).
 *
 * 공개 화면이라 여기서는 접수하지 않는다. 링크를 들고 몰 안의 요청 화면으로 넘어간다(비로그인이면 로그인 안내가 먼저 선다).
 */
export default function LinkRequestSection() {
  const router = useRouter()
  const id = useId()
  const [text, setText] = useState('')
  const [missing, setMissing] = useState(false)

  return (
    <RevealSection id="link-request" className="py-16 sm:py-20">
      <div className="container-content px-5 sm:px-10">
        <SectionHeading
          eyebrow="인터넷에서 본 그 제품"
          title={
            <>
              링크만 남기면
              <br />
              <span className="keyword-gradient-glow">등록해 드립니다</span>
            </>
          }
          description="사고 싶은 상품의 링크를 붙여 넣으세요. 담당자가 공급사를 찾아 세모네모에 올리고, 등록되면 알려 드립니다. 그때 바로 구매하시면 됩니다."
        />

        <RevealCard className="mt-12">
          <form
            noValidate
            aria-label="링크로 물품등록 요청"
            onSubmit={event => {
              event.preventDefault()
              if (!extractUrl(text)) {
                setMissing(true)
                event.currentTarget.querySelector('input')?.focus()
                return
              }
              // 글 그대로 넘긴다 — 공유 글에 적힌 상품 이름을 다음 화면이 채워 준다.
              router.push(`/shop/request?type=link&url=${encodeURIComponent(text.trim().slice(0, 2000))}`)
            }}
            className="mx-auto max-w-3xl rounded-lg bg-[var(--hub-card)] p-4 sm:p-5"
          >
            <label htmlFor={id} className="text-text mb-2 block text-sm font-semibold">
              상품 링크
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Link2 size={18} aria-hidden="true" className="text-violet pointer-events-none absolute top-1/2 left-4 -translate-y-1/2" />
                <input
                  id={id}
                  name="url"
                  value={text}
                  onChange={event => {
                    setText(event.target.value)
                    setMissing(false)
                  }}
                  placeholder="https://"
                  inputMode="url"
                  enterKeyHint="go"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  aria-invalid={missing || undefined}
                  aria-describedby={missing ? `${id}-error` : `${id}-hint`}
                  className="text-text focus-visible:ring-violet h-13 w-full rounded-control border border-[#8A8F99] bg-white pr-4 pl-11 text-base outline-none focus-visible:ring-2 aria-invalid:border-[#B3261E]"
                />
              </div>
              <button
                type="submit"
                className="bg-violet hover:bg-violet-strong h-13 shrink-0 cursor-pointer rounded-control px-6 text-sm font-semibold text-white transition-colors"
              >
                물품등록 요청하기
              </button>
            </div>
            {missing ? (
              <p id={`${id}-error`} role="alert" className="mt-3 text-sm text-[#B3261E]">
                https:// 로 시작하는 상품 페이지 주소를 붙여 넣어 주세요.
              </p>
            ) : (
              <p id={`${id}-hint`} className="text-muted mt-3 text-xs leading-5">
                {LINK_SHOPS.map(shop => shop.name).join(' · ')} 등 · 그 밖의 쇼핑몰 링크도 받습니다
              </p>
            )}
          </form>

          <ol className="mt-8 grid gap-4 md:grid-cols-3">
            {STEPS.map((step, index) => (
              <li key={step.title} className="rounded-lg bg-[var(--hub-card)] p-6">
                <span className="flex items-center gap-3">
                  <span className="bg-violet flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold text-white">{index + 1}</span>
                  <step.icon size={22} aria-hidden="true" className="text-violet" />
                </span>
                <span className="text-text mt-4 block text-lg font-semibold">{step.title}</span>
                <span className="text-muted mt-2 block text-sm leading-6 break-keep">{step.body}</span>
              </li>
            ))}
          </ol>
        </RevealCard>
      </div>
    </RevealSection>
  )
}
