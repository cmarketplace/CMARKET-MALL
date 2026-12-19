import { TENANT } from '@/config/tenant'
import type { AmountRowKey } from '@/lib/cart-amounts'
import { formatKDateTime } from '@/lib/kdate'
import { routeSummary } from '@/lib/order-types'
import { quoteAmountRows, quoteLineAmount } from '@/lib/quote-document'
import type { StorefrontQuote } from '@/lib/quote-types'

const won = (n: number) => n.toLocaleString('ko-KR')
const AMOUNT_ROW_LABEL: Record<AmountRowKey, string> = { supply: '공급가액', vat: '부가세', shipping: '배송비' }

/** 줄 칸 — 휴대폰은 «번호 · 품명 · 금액» 세 칸, 넓은 화면과 인쇄는 다섯 칸(번호·품명·수량·단가·금액). */
const ROW_GRID =
  'grid grid-cols-[1.75rem_minmax(0,1fr)_auto] gap-x-3 sm:grid-cols-[2rem_minmax(0,1fr)_4.5rem_7rem_8rem] print:grid-cols-[2rem_minmax(0,1fr)_4.5rem_7rem_8rem]'
const WIDE_ONLY = 'hidden text-right tabular-nums sm:block print:block'

/**
 * 견적서 종이 — 화면과 인쇄가 같은 것을 그린다. 숫자는 세모가 확정한 값(한 건 조회 응답)만 싣는다.
 *
 *   싣는 것   견적번호 · 발급일 · 유효기간 · 받는 분 · 품목(수량·단가·금액) · 공급가액 · 배송비 · 부가세 · 총액
 *             · 계약 상대·세금계산서(견적서에 경로가 적혀 있을 때) · 발급처(`tenant.ts` 의 회사 정보)
 *   싣지 않는 것  공급기업 손님에게 공급사 실명·업체 수(viewer-mask 규칙 — 경쟁이 몇이나 붙었는지도 정보다) ·
 *             회사 직인(그림이 없다) · 응답에 없는 값(기관명 등)
 */
export default function QuoteDocument({
  quote,
  viewer,
  expired,
}: {
  quote: StorefrontQuote
  viewer: { name: string; namesVisible: boolean } | null
  expired: boolean
}) {
  const subscription = quote.kind === 'SUBSCRIPTION' ? quote.subscription : null
  const namesVisible = viewer?.namesVisible === true
  const summary = quote.route ? routeSummary(quote.route, quote.supplierCount) : null
  const totalLabel = subscription ? '월 예상 금액' : '총 결제 금액'

  const conditions: [string, string][] = [
    [
      '유효기간',
      subscription
        ? `${formatKDateTime(quote.validUntil)}까지`
        : `${formatKDateTime(quote.validUntil)}까지 — 이 기간 안에 견적번호 ${quote.quoteNo}로 주문하면 견적서 단가로 주문됩니다. 품목이나 수량을 바꾸면 적용되지 않습니다.`,
    ],
    ...(summary
      ? ([
          ['계약 상대', summary.counterpart],
          ['세금계산서', summary.invoice],
        ] as [string, string][])
      : []),
    ...(namesVisible && !subscription ? ([['공급사', `${quote.supplierCount}곳`]] as [string, string][]) : []),
    ...(subscription ? ([['구독 금액', '예상 금액이며 견적 확정 시 달라질 수 있습니다.']] as [string, string][]) : []),
  ]

  return (
    <article
      aria-label={`견적서 ${quote.quoteNo}`}
      className="text-text mt-6 rounded-2xl border border-border p-5 sm:p-8 print:mt-0 print:rounded-none print:border-0 print:p-0"
    >
      <header className="border-text flex flex-wrap items-end justify-between gap-4 border-b-2 pb-4">
        <div>
          <p className="text-muted text-sm font-medium">{TENANT.shopName}</p>
          <h2 className="mt-1 text-3xl font-semibold tracking-[0.4em]">견적서</h2>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-sm">
          <dt className="text-muted">견적번호</dt>
          <dd className="font-mono font-semibold break-all">{quote.quoteNo}</dd>
          <dt className="text-muted">발급일</dt>
          <dd className="tabular-nums">{formatKDateTime(quote.createdAt)}</dd>
          <dt className="text-muted">유효기간</dt>
          <dd className="tabular-nums">{formatKDateTime(quote.validUntil)}까지</dd>
        </dl>
      </header>
      {expired && (
        <p className="mt-3 inline-block rounded-xs border border-[#B3261E] px-2.5 py-1 text-sm font-semibold text-[#B3261E]">
          유효기간이 지난 견적서입니다
        </p>
      )}

      {/* 받는 분 · 발급처 */}
      <section className="mt-5 grid gap-4 sm:grid-cols-2 print:grid-cols-2">
        <div>
          <p className="text-muted text-xs font-semibold">받는 분</p>
          <p className="mt-1 text-lg font-semibold break-keep">{viewer ? `${viewer.name} 귀하` : '로그인한 담당자 귀하'}</p>
          <p className="text-muted mt-1 text-sm">아래와 같이 견적합니다.</p>
          <div className="bg-blue-tint mt-3 rounded-xl px-4 py-3 print:border print:border-border">
            <p className="text-muted text-sm font-semibold">{totalLabel} (부가세 포함)</p>
            <p className="text-primary mt-0.5 text-2xl font-semibold tabular-nums">{won(quote.total)}원</p>
          </div>
        </div>
        <div className="rounded-xl border border-border p-4 text-sm">
          <p className="text-muted text-xs font-semibold">발급처</p>
          <p className="mt-1 font-semibold">
            {TENANT.companies.operator.name} · {TENANT.shopName}
          </p>
          <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 leading-6">
            {(
              [
                ['대표', TENANT.business.ceo],
                ['사업자등록번호', TENANT.business.registrationNo],
                ['주소', TENANT.business.address],
                ['전화', TENANT.business.tel],
                ['이메일', TENANT.business.email],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-muted">{label}</dt>
                <dd className="break-words">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* 품목 */}
      <section className="mt-6" aria-label="견적 품목">
        <div className={`${ROW_GRID} border-text text-muted hidden border-b py-2 text-xs font-semibold sm:grid print:grid`}>
          <span>번호</span>
          <span>{subscription ? '구독' : '품명 · 규격'}</span>
          <span className="text-right">수량</span>
          <span className="text-right">단가</span>
          <span className="text-right">금액</span>
        </div>
        <ol className="divide-border divide-y border-b border-border">
          {subscription ? (
            <li className={`${ROW_GRID} py-3 text-sm break-inside-avoid`}>
              <span className="text-muted tabular-nums">1</span>
              <div className="min-w-0">
                <p className="font-medium">{subscription.planName} 정기구독</p>
                <p className="text-muted mt-0.5">
                  {subscription.people}명 · {subscription.frequencyLabel} · 한 달 기준
                </p>
                <p className="text-muted mt-0.5 sm:hidden print:hidden">월 {won(subscription.monthlyEstimate)}원(부가세 별도)</p>
              </div>
              <span className={WIDE_ONLY}>1개월</span>
              <span className={WIDE_ONLY}>
                {won(subscription.monthlyEstimate)}원
                {/* 월 예상은 세모에 보낸 공급가액이다 — 포함가 줄과 섞여 읽히지 않게 넓은 화면·인쇄에도 적는다 */}
                <span className="text-muted block">부가세 별도</span>
              </span>
              <strong className="self-end text-right font-semibold tabular-nums sm:self-start print:self-start">
                {won(subscription.monthlyEstimate)}원
              </strong>
            </li>
          ) : (
            quote.lines.map((line, index) => {
              const { unitPrice, amount, note } = quoteLineAmount(line)
              const spec = [line.spec, line.unit].filter(Boolean).join(' · ')
              return (
                <li key={`${line.itemId}-${index}`} className={`${ROW_GRID} py-3 text-sm break-inside-avoid`}>
                  <span className="text-muted tabular-nums">{index + 1}</span>
                  <div className="min-w-0">
                    <p className="font-medium break-words">{line.name}</p>
                    {spec && <p className="text-muted mt-0.5 break-words">{spec}</p>}
                    {namesVisible && line.supplierName && (
                      <p className="text-muted mt-0.5">공급사 {line.supplierName}</p>
                    )}
                    <p className="text-muted mt-0.5 tabular-nums sm:hidden print:hidden">
                      {won(unitPrice)}원{note ? `(${note})` : ''} × {line.quantity}
                    </p>
                  </div>
                  <span className={WIDE_ONLY}>{won(line.quantity)}</span>
                  <span className={WIDE_ONLY}>
                    {won(unitPrice)}원
                    {note && <span className="text-muted block">{note}</span>}
                  </span>
                  <strong className="self-end text-right font-semibold tabular-nums sm:self-start print:self-start">
                    {won(amount)}원
                  </strong>
                </li>
              )
            })
          )}
        </ol>
      </section>

      {/* 합계 — 세모가 확정한 값 그대로(줄 금액을 더하지 않는다: 부가세는 합계에서 한 번만 나온다).
        * 새 견적서는 배송비를 부가세 포함으로, 스위치 전 옛 견적서는 그대로(`quoteAmountRows`) */}
      <dl className="mt-4 ml-auto w-full max-w-sm space-y-1.5 text-sm break-inside-avoid">
        {quoteAmountRows(quote)
          // 구독 견적은 배송비를 따로 셈하지 않는다(월 예상 금액에 들어 있다) — «무료» 로 적지 않는다.
          .filter(row => !(subscription && row.key === 'shipping'))
          .map(row => [AMOUNT_ROW_LABEL[row.key], row.text])
          .map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-4">
            <dt className="text-muted">{label}</dt>
            <dd className="font-medium tabular-nums">{value}</dd>
          </div>
        ))}
        <div className="border-text flex items-center justify-between gap-4 border-t pt-2">
          <dt className="font-semibold">{totalLabel}</dt>
          <dd className="text-primary text-lg font-semibold tabular-nums">{won(quote.total)}원</dd>
        </div>
      </dl>

      {/* 조건 */}
      <dl className="mt-6 grid grid-cols-1 gap-x-4 gap-y-1.5 border-t border-border pt-4 text-sm leading-6 break-inside-avoid sm:grid-cols-[6rem_minmax(0,1fr)] print:grid-cols-[6rem_minmax(0,1fr)]">
        {conditions.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted font-semibold sm:font-normal print:font-normal">{label}</dt>
            <dd className="mb-1.5 sm:mb-0 print:mb-0">{value}</dd>
          </div>
        ))}
      </dl>

      <p className="text-muted mt-6 text-xs leading-5">
        {TENANT.shopName}에서 발급한 견적서입니다. 문의할 때 견적번호 {quote.quoteNo}를 알려 주세요.
      </p>
    </article>
  )
}
