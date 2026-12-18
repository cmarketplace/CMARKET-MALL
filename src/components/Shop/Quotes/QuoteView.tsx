'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Printer, RotateCw } from 'lucide-react'

import { fetchQuote, LoginRequiredError, QuoteLookupError } from '@/lib/place-order'
import { isQuoteValid, type StorefrontQuote } from '@/lib/quote-types'
import { formatKDateTime } from '@/lib/kdate'
import ShopNav from '../ShopNav'
import QuoteActions from './QuoteActions'
import QuoteDocument from './QuoteDocument'

export interface QuoteViewer {
  /** 받는 분 — 세션의 이름. 견적서의 주인과 같은 사람이다(남의 견적서는 조회가 404). */
  name: string
  /** 공급사 실명을 실어도 되는 등급인가(발주기관 FULL). 공급기업 손님에게는 싣지 않는다(viewer-mask). */
  namesVisible: boolean
  /** 업체를 고르지 않는 손님(공급기업) — 세모가 최저가로 정한다. */
  lowestOnly: boolean
}

type LoadState =
  | { status: 'loading' }
  | { status: 'ready'; quote: StorefrontQuote }
  | { status: 'notFound' }
  | { status: 'failed'; message: string | null; needsLogin: boolean }

/**
 * 견적서 보기 — 불러오기·없음·못 불러옴을 가르고, 다 불러오면 종이(`QuoteDocument`)와 주문 칸(`QuoteActions`).
 *
 * «없는 견적서»(404 — 남의 번호도 같다)와 «지금 못 불러옴»(연결·세모 지연)을 같은 말로 덮지 않는다.
 * 앞의 것은 다시 눌러도 같고, 뒤의 것은 다시 불러오면 된다.
 *
 * 인쇄: 화면 전용 칸(머리말·단추·안내)은 `print:hidden` 이고 종이만 남는다. 브라우저 인쇄 창에서
 * «PDF로 저장» 을 고르면 파일이 된다 — 세모에 견적서 PDF API 가 없어서 이 길이다.
 */
export default function QuoteView({
  quoteNo,
  viewer,
  fromRequests,
}: {
  quoteNo: string
  viewer: QuoteViewer | null
  fromRequests: boolean
}) {
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let alive = true
    fetchQuote(quoteNo)
      .then(quote => {
        if (alive) setState({ status: 'ready', quote })
      })
      .catch(error => {
        if (!alive) return
        if (error instanceof QuoteLookupError && error.notFound) {
          setState({ status: 'notFound' })
          return
        }
        setState({
          status: 'failed',
          needsLogin: error instanceof LoginRequiredError,
          // 4xx·503 은 서버가 손님이 읽을 말로 준다. 연결 끊김·5xx 는 기본 문구로 둔다.
          message:
            error instanceof QuoteLookupError && error.status >= 400 && error.status !== 502 ? error.message : null,
        })
      })
    return () => {
      alive = false
    }
  }, [quoteNo, attempt])

  const retry = () => {
    setState({ status: 'loading' })
    setAttempt(count => count + 1)
  }

  return (
    <main className="bg-white">
      <div className="print:hidden">
        <ShopNav showBack />
      </div>
      {/* 인쇄 여백 — A4 한 장 기준. 화면에는 영향이 없다 */}
      <style>{'@page { size: A4; margin: 14mm 12mm; }'}</style>

      <div className="container-shop py-10 lg:py-14 print:max-w-none print:p-0">
        <div className="mx-auto w-full max-w-3xl print:max-w-none">
          {state.status === 'ready' ? (
            <Ready quote={state.quote} viewer={viewer} />
          ) : state.status === 'loading' ? (
            <div aria-busy="true">
              <h1 className="text-text text-2xl font-semibold">견적서를 불러오는 중</h1>
              <div className="bg-light-soft mt-6 rounded-2xl p-5">
                <p className="text-muted text-xs font-medium">견적번호</p>
                <p className="text-text mt-0.5 font-mono text-lg font-semibold break-all">{quoteNo}</p>
                <p role="status" className="text-muted mt-3 text-sm">
                  잠시만 기다려 주세요…
                </p>
              </div>
            </div>
          ) : (
            <Unavailable
              quoteNo={quoteNo}
              notFound={state.status === 'notFound'}
              message={state.status === 'failed' ? state.message : null}
              needsLogin={state.status === 'failed' && state.needsLogin}
              fromRequests={fromRequests}
              onRetry={retry}
            />
          )}
        </div>
      </div>
    </main>
  )
}

function Ready({ quote, viewer }: { quote: StorefrontQuote; viewer: QuoteViewer | null }) {
  // 유효 여부는 보는 순간의 시계로 정한다. 주문 라우트가 서버 시계로 한 번 더 막는다(지난 견적은 409).
  const valid = isQuoteValid(quote)

  return (
    <>
      {/* 화면 전용 머리 — 인쇄 단추와 유효 여부 */}
      <div className="print:hidden">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-text text-2xl font-semibold">견적서 보기</h1>
            <p className="text-muted mt-1 text-sm leading-6">
              인쇄하거나 PDF로 저장해 품의에 붙이세요. 인쇄 창에서 «PDF로 저장» 을 고르면 파일로 받습니다.
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="text-text hover:bg-bg inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-border bg-white px-5 text-sm font-semibold transition-colors"
          >
            <Printer size={16} strokeWidth={2} aria-hidden="true" />
            인쇄 · PDF 저장
          </button>
        </div>
        <p
          className={`mt-4 rounded-xl px-4 py-3 text-sm leading-6 ${
            valid ? 'bg-highlight-soft text-highlight-strong' : 'bg-[#FDECEC] text-[#B3261E]'
          }`}
        >
          {valid
            ? quote.kind === 'CART'
              ? `${formatKDateTime(quote.validUntil)}까지 유효합니다. 이 기간 안에 이 견적번호로 주문하면 견적서 단가로 주문됩니다.`
              : `${formatKDateTime(quote.validUntil)}까지 유효합니다.`
            : `유효기간(${formatKDateTime(quote.validUntil)})이 지났습니다.${quote.kind === 'CART' ? ' 이 견적서 단가로는 주문할 수 없습니다.' : ''}`}
        </p>
      </div>

      <QuoteDocument quote={quote} viewer={viewer} expired={!valid} />

      <div className="print:hidden">
        <QuoteActions quote={quote} valid={valid} lowestOnly={viewer?.lowestOnly ?? true} />
      </div>
    </>
  )
}

function Unavailable({
  quoteNo,
  notFound,
  message,
  needsLogin,
  fromRequests,
  onRetry,
}: {
  quoteNo: string
  notFound: boolean
  message: string | null
  needsLogin: boolean
  fromRequests: boolean
  onRetry: () => void
}) {
  const backTo = `/shop/quotes/${encodeURIComponent(quoteNo)}${fromRequests ? '?from=requests' : ''}`

  return (
    <>
      <h1 className="text-text text-2xl font-semibold">
        {notFound ? '견적서를 찾을 수 없습니다' : '견적서를 불러오지 못했습니다'}
      </h1>
      <div className="bg-light-soft mt-6 rounded-2xl p-5">
        <p className="text-muted text-xs font-medium">견적번호</p>
        <p className="text-text mt-0.5 font-mono text-lg font-semibold break-all">{quoteNo}</p>
        <p role={notFound ? undefined : 'status'} className="text-text mt-3 text-sm leading-6">
          {notFound
            ? fromRequests
              ? '몰에서 이 번호의 견적서를 찾지 못했습니다. 세모네모 담당자가 몰 밖에서 만든 견적서 번호일 수 있습니다. 내 요청의 담당자 회신을 확인해 주세요.'
              : '주소가 잘못되었거나 다른 계정의 견적서입니다. 장바구니에서 견적서를 다시 발급할 수 있습니다.'
            : needsLogin
              ? '로그인이 끊겨 견적서를 불러오지 못했습니다. 다시 로그인하면 이어서 볼 수 있습니다.'
              : (message ?? '잠시 후 다시 불러와 주세요.')}
        </p>
      </div>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        {needsLogin ? (
          <Link
            href={`/login?next=${encodeURIComponent(backTo)}`}
            className="bg-primary hover:bg-primary-dark flex min-h-12 flex-1 items-center justify-center rounded-full px-6 text-sm font-semibold text-white transition-colors"
          >
            다시 로그인
          </Link>
        ) : (
          !notFound && (
            <button
              type="button"
              onClick={onRetry}
              className="bg-primary hover:bg-primary-dark flex min-h-12 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold text-white transition-colors"
            >
              <RotateCw size={16} strokeWidth={2} aria-hidden="true" />
              다시 불러오기
            </button>
          )
        )}
        <Link
          href={fromRequests ? '/shop/requests' : '/shop/cart'}
          className={`flex min-h-12 flex-1 items-center justify-center rounded-full px-6 text-sm font-semibold transition-colors ${
            notFound ? 'bg-primary hover:bg-primary-dark text-white' : 'text-muted-strong hover:bg-bg bg-light-soft'
          }`}
        >
          {fromRequests ? '내 요청으로' : '장바구니로'}
        </Link>
      </div>
    </>
  )
}
