'use client'

import { useEffect, useEffectEvent, useId, useRef, useState, type RefObject } from 'react'
import { CreditCard, ExternalLink } from 'lucide-react'

import { TENANT } from '@/config/tenant'
import type { PaymentOptions } from '@/lib/order-types'
import { chargePoints, LoginRequiredError, PointChargeError } from '@/lib/place-order'
import {
  chargePlan,
  dialogChargeLabel,
  keepsChargeKey,
  minimumChargeNote,
  newChargeKey,
  POINT_CHARGE_MAX,
  type PointChargeReceipt,
} from '@/lib/point-charge'

const won = (n: number) => n.toLocaleString('ko-KR')

/** 카드 등록 창을 연 뒤 카드 목록을 다시 읽는 간격. */
const CARD_POLL_MS = 4_000
const REGISTER_WINDOW = 'popup,width=520,height=760'
const RELOAD_FAILED = '카드를 불러오지 못했습니다. 잠시 후 다시 눌러 주세요.'

/** 충전 뒤 주문이 어떻게 됐나 — `shortage` 면 세모가 «아직 모자란다» 고 답한 것이라 창을 그대로 둔다. */
export type OrderOutcome = 'placed' | 'shortage' | 'failed'

interface PointChargeDialogProps {
  /** 총 결제 금액(부가세·배송비 포함) — 결제 화면 요약과 같은 값. */
  orderTotal: number
  options: PaymentOptions
  /** 직원 계정 — 카드·포인트가 소속 회원의 것이고, 카드 등록은 기업(회원) 계정으로만 된다. */
  paysWithAffiliate: boolean
  /** 씨마켓 카드 등록 창. 주소를 모르는 환경이면 null — 등록 단추 대신 안내를 보인다. */
  registerUrl: string | null
  /**
   * 충전 키 — 결제 화면이 들고 있다. 결과를 모르는 충전(409·5xx·연결 끊김) 뒤에는 창을 닫았다 다시 열어도 같은 키로
   * 이어져 카드가 두 번 승인되지 않는다. 성공하거나 확정 거절(402 등)이면 비운다.
   */
  chargeKeyRef: RefObject<string | null>
  /** 카드·잔액을 다시 읽어 결제 화면에도 반영한다. */
  onRefresh: () => Promise<PaymentOptions>
  onCharged: (receipt: PointChargeReceipt) => void
  /** 잔액이 채워졌다 — 포인트로 주문을 접수한다. */
  onOrder: () => Promise<OrderOutcome>
  onLoginRequired: () => void
  onClose: () => void
}

type Phase = 'idle' | 'charging' | 'ordering'

/**
 * 포인트 충전 창 — 기업이 주문을 확정했는데 포인트가 모자랄 때 **주문 화면 위에** 뜬다(대표 2026-12-16).
 *
 * 기업끼리의 거래는 대금이 씨마켓에 예치된 뒤에 주문이 접수된다. 그래서 여기서 저장 카드로 **모자란 만큼만** 채우면
 * 주문까지 이어서 끝낸다. 화면을 옮기지 않으므로 뒤의 주문 내용은 그대로 남고, 닫아도 주문 화면으로 돌아간다.
 *
 * 카드 번호는 이 몰을 지나지 않는다 — 등록은 씨마켓이 여는 별도 창에서 하고, 여기는 등록된 카드 목록만 다시 읽는다
 * (씨마켓 창은 보안 설정 때문에 등록이 끝났다는 신호를 이 창에 보내지 못한다 — 돌아온 순간과 짧은 간격으로 다시 읽는다).
 */
export default function PointChargeDialog({
  orderTotal,
  options,
  paysWithAffiliate,
  registerUrl,
  chargeKeyRef,
  onRefresh,
  onCharged,
  onOrder,
  onLoginRequired,
  onClose,
}: PointChargeDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const knownCardIdsRef = useRef<Set<number>>(new Set())
  const ids = useId()

  const { cards, points } = options
  const [cardId, setCardId] = useState<number | null>(cards[0]?.id ?? null)
  const [password, setPassword] = useState('')
  const [phase, setPhase] = useState<Phase>('idle')
  const [registering, setRegistering] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const busy = phase !== 'idle'
  const plan = chargePlan(orderTotal, points.balance)
  const { shortage, amount } = plan
  // 모자란 만큼이 1,000원보다 적으면 최소 금액으로 올린다 — 올렸다는 것을 금액 칸 바로 밑에 말한다(대표 12-21).
  const minimumNote = minimumChargeNote(plan)
  const card = cards.find(row => row.id === cardId) ?? null
  const ready = card !== null && (!card.requiresPassword || /^\d{6}$/.test(password))
  const owner = paysWithAffiliate ? '소속 회원의' : '우리 회사'
  const canRegister = !paysWithAffiliate && registerUrl !== null
  // 카드가 없고 이 창에서 등록할 길도 없다 — 충전 단추 대신 «카드 다시 불러오기» 를 둔다.
  const noWayToCharge = cards.length === 0 && !canRegister

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  const reload = () => void onRefresh().catch(() => setError(RELOAD_FAILED))

  /** 등록 창을 연 뒤 새로 생긴 카드를 찾아 고른다. 저절로 다시 읽을 때(quiet)는 실패해도 문구를 깜빡이지 않는다. */
  const pickNewCard = async ({ quiet }: { quiet: boolean }) => {
    try {
      const next = await onRefresh()
      const added = next.cards.find(row => !knownCardIdsRef.current.has(row.id))
      if (!added) return
      setCardId(added.id)
      setPassword('')
      setRegistering(false)
      setError(null)
      setNotice(`${added.cardNickname} 카드를 불러왔습니다. 이 카드로 충전할 수 있습니다.`)
    } catch {
      if (!quiet) setError(RELOAD_FAILED)
    }
  }
  const pickNewCardQuietly = useEffectEvent(() => void pickNewCard({ quiet: true }))

  // 등록 창은 «끝났다» 를 알려 주지 못한다 — 이 화면으로 돌아온 순간과 짧은 간격으로 카드 목록을 다시 읽는다.
  useEffect(() => {
    if (!registering) return
    const check = () => {
      if (document.visibilityState === 'visible') pickNewCardQuietly()
    }
    window.addEventListener('focus', check)
    document.addEventListener('visibilitychange', check)
    const timer = window.setInterval(check, CARD_POLL_MS)
    return () => {
      window.removeEventListener('focus', check)
      document.removeEventListener('visibilitychange', check)
      window.clearInterval(timer)
    }
  }, [registering])

  const openRegister = (event: React.MouseEvent<HTMLAnchorElement>) => {
    knownCardIdsRef.current = new Set(cards.map(row => row.id))
    setRegistering(true)
    setNotice(null)
    setError(null)
    // 창이 막히면 링크가 새 탭으로 연다 — 어느 쪽이든 주문 화면과 이 창은 그대로 남는다. 등록 창이 이 화면을
    // 움직이지 못하게 opener 를 끊는다(링크는 rel=noreferrer 가 같은 일을 한다).
    const popup = window.open(event.currentTarget.href, 'cmarket-card-register', REGISTER_WINDOW)
    if (popup) {
      popup.opener = null
      event.preventDefault()
    }
  }

  const placeOrder = async () => {
    setPhase('ordering')
    const outcome = await onOrder()
    if (outcome === 'placed') return
    if (outcome === 'failed') {
      dialogRef.current?.close()
      return
    }
    setPhase('idle')
    setError('충전했지만 주문 금액에 아직 모자랍니다. 모자란 만큼 한 번 더 충전해 주세요.')
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (busy || !card || !ready) return
    setError(null)
    setNotice(null)
    setPhase('charging')
    // 앞 충전의 결과를 모르면 그 키가 남아 있다 — 같은 키로 보내야 씨마켓이 같은 충전으로 잇는다.
    chargeKeyRef.current ??= newChargeKey()

    let receipt: PointChargeReceipt
    try {
      receipt = await chargePoints({
        chargeKey: chargeKeyRef.current,
        amount,
        cardId: card.id,
        ...(card.requiresPassword ? { cardPassword: password } : {}),
      })
    } catch (reason) {
      setPhase('idle')
      if (reason instanceof LoginRequiredError) {
        onLoginRequired()
        dialogRef.current?.close()
        return
      }
      const status = reason instanceof PointChargeError ? reason.status : 0
      // 확정된 거절만 새 키로 간다. 결과를 모르면 같은 키를 들고 있어야 카드가 두 번 승인되지 않는다.
      if (!keepsChargeKey(status)) chargeKeyRef.current = null
      setError(reason instanceof Error ? reason.message : '포인트를 충전하지 못했습니다.')
      return
    }

    chargeKeyRef.current = null
    onCharged(receipt)
    if (receipt.balance < orderTotal) {
      setPhase('idle')
      setNotice(
        `${won(receipt.amount)}원을 충전했습니다. 주문하려면 ${won(orderTotal - receipt.balance)}원을 더 충전해 주세요.`,
      )
      return
    }
    // 충전하는 사이 창이 닫혔으면 주문을 대신 확정하지 않는다 — 주문 화면에서 다시 누르게 한다.
    if (dialogRef.current?.open) await placeOrder()
  }

  const submitLabel =
    phase === 'charging'
      ? '카드로 충전하는 중…'
      : phase === 'ordering'
        ? '충전했습니다. 주문을 접수하는 중…'
        : dialogChargeLabel(plan)

  const secondaryButton =
    'text-muted-strong hover:bg-bg mt-1 min-h-11 w-full cursor-pointer rounded-full px-6 py-3 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60'

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={`${ids}-title`}
      aria-describedby={`${ids}-lead`}
      onCancel={event => {
        if (busy) event.preventDefault()
      }}
      onClose={onClose}
      className="text-text m-auto max-h-[calc(100dvh-32px)] w-[min(480px,calc(100vw-32px))] overflow-y-auto overscroll-contain rounded-2xl bg-white p-6 shadow-[0_24px_64px_rgba(25,31,40,0.28)] backdrop:bg-[#191f28]/50"
    >
      <form onSubmit={handleSubmit}>
        <h2 id={`${ids}-title`} className="text-lg font-semibold tracking-[-0.03rem]">
          포인트를 충전하면 주문이 완료됩니다
        </h2>
        <p id={`${ids}-lead`} className="text-muted mt-2 text-sm leading-6">
          기업 간 거래는 대금이 {TENANT.orgName}에 예치된 뒤 주문이 접수됩니다. 모자란 포인트만 {owner} 저장 카드로
          충전하고 이어서 주문합니다.
        </p>

        <dl className="bg-blue-tint mt-4 grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1.5 rounded-xl px-4 py-3 text-sm">
          <dt className="text-muted">총 결제 금액</dt>
          <dd className="text-right tabular-nums">{won(orderTotal)}원</dd>
          <dt className="text-muted">{paysWithAffiliate ? '소속 회원 포인트' : '보유 포인트'}</dt>
          <dd className="text-right tabular-nums">{won(points.balance)}P</dd>
          <dt className="font-semibold">모자란 포인트</dt>
          <dd className="text-right font-semibold text-[#B3261E] tabular-nums">{won(shortage)}P</dd>
          {amount !== shortage && (
            <>
              <dt className="text-muted">이번 충전</dt>
              <dd className="text-right font-semibold tabular-nums">{won(amount)}원</dd>
            </>
          )}
        </dl>
        {minimumNote && (
          <p data-charge-note className="text-muted-strong mt-2 text-sm leading-6">
            {minimumNote}. 남는 {won(amount - shortage)}P는 다음 주문에 쓸 수 있습니다.
          </p>
        )}

        <fieldset className="mt-5" disabled={busy}>
          <legend className="text-sm font-semibold">충전할 카드</legend>
          {cards.length === 0 && (
            <p className="text-muted mt-2 text-sm leading-6">
              {paysWithAffiliate
                ? '소속 회원에 저장된 카드가 없습니다. 직원 계정으로는 카드를 등록할 수 없으니, 회사(회원) 계정으로 로그인해 카드를 등록해 주세요.'
                : canRegister
                  ? '저장된 카드가 없습니다. 카드를 등록하면 이 창에 바로 나타납니다.'
                  : `저장된 카드가 없고, 지금은 이 화면에서 카드 등록 창을 열 수 없습니다. ${TENANT.orgName}에서 카드를 등록한 뒤 아래 «카드 다시 불러오기»를 눌러 주세요.`}
            </p>
          )}
          {cards.length > 0 && (
            <div className="mt-2 space-y-2">
              {cards.map(row => (
                <label
                  key={row.id}
                  className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm transition-colors ${
                    cardId === row.id ? 'border-primary bg-blue-tint-2' : 'border-border hover:bg-bg bg-white'
                  }`}
                >
                  <input
                    type="radio"
                    name="cardId"
                    value={row.id}
                    checked={cardId === row.id}
                    onChange={() => {
                      setCardId(row.id)
                      setPassword('')
                    }}
                    className="accent-primary h-4 w-4 shrink-0"
                  />
                  <CreditCard
                    size={16}
                    className={`shrink-0 ${cardId === row.id ? 'text-primary' : 'text-muted'}`}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium break-words">{row.cardNickname}</span>
                    <span className="text-muted block tabular-nums">{row.maskedCardNumber}</span>
                  </span>
                </label>
              ))}
            </div>
          )}
        </fieldset>

        {canRegister && registerUrl && !busy && (
          <a
            href={registerUrl}
            target="_blank"
            rel="noreferrer"
            onClick={openRegister}
            className={`mt-2 flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-4 py-3 text-sm font-semibold transition-colors ${
              cards.length === 0
                ? 'border-primary text-primary hover:bg-blue-tint'
                : 'border-border text-muted-strong hover:bg-bg'
            }`}
          >
            {cards.length === 0 ? '카드 등록' : '다른 카드 등록'}
            <ExternalLink size={14} aria-hidden="true" />
            <span className="sr-only">(새 창)</span>
          </a>
        )}
        {registering && !busy && (
          <p className="text-muted mt-2 text-sm leading-6">
            새 창에서 카드를 등록해 주세요. 등록을 마치고 돌아오면 이 창에 카드가 나타납니다.{' '}
            <button
              type="button"
              onClick={() => void pickNewCard({ quiet: false })}
              className="text-primary inline-flex min-h-11 cursor-pointer items-center font-semibold underline underline-offset-2"
            >
              카드 다시 불러오기
            </button>
          </p>
        )}

        {card?.requiresPassword && (
          <div className="mt-4">
            <label htmlFor={`${ids}-password`} className="text-sm font-semibold">
              결제 확인 비밀번호 <span className="text-muted font-normal">(이 카드에 정한 숫자 6자리)</span>
            </label>
            <input
              id={`${ids}-password`}
              name="cardPassword"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              required
              maxLength={6}
              disabled={busy}
              value={password}
              onChange={event => setPassword(event.target.value.replace(/\D/g, '').slice(0, 6))}
              className="bg-bg focus-visible:outline-primary mt-1.5 block w-40 rounded-xl px-3 py-2.5 text-sm tracking-[0.3em] focus-visible:outline-2"
            />
          </div>
        )}

        <div aria-live="polite">
          {notice && <p className="bg-blue-tint text-muted-strong mt-4 rounded-xl px-4 py-3 text-sm leading-6">{notice}</p>}
          {busy && (
            <p className="text-muted mt-4 text-sm leading-6">처리 중에는 창을 닫지 마세요. 주문까지 이어서 진행됩니다.</p>
          )}
        </div>
        {error && (
          <p role="alert" className="mt-4 rounded-xl bg-[#FDECEC] px-4 py-3 text-sm leading-6 text-[#B3261E]">
            {error}
          </p>
        )}

        {noWayToCharge ? (
          <button
            type="button"
            onClick={reload}
            className="border-primary text-primary hover:bg-blue-tint mt-5 min-h-11 w-full cursor-pointer rounded-full border px-6 py-3.5 text-sm font-semibold transition-colors"
          >
            카드 다시 불러오기
          </button>
        ) : (
          <button
            type="submit"
            disabled={busy || !ready}
            className="bg-primary hover:bg-primary-dark mt-5 min-h-11 w-full cursor-pointer rounded-full px-6 py-4 text-sm font-semibold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitLabel}
          </button>
        )}
        {!busy && !ready && cards.length > 0 && (
          <p className="text-muted mt-2 text-center text-sm">
            {card ? '결제 확인 비밀번호 6자리를 입력해 주세요.' : '충전할 카드를 골라 주세요.'}
          </p>
        )}
        <button type="button" disabled={busy} onClick={() => dialogRef.current?.close()} className={secondaryButton}>
          주문 화면으로 돌아가기
        </button>

        <ul className="text-muted mt-3 list-disc space-y-1 pl-4 text-xs leading-5">
          {plan.capped && (
            <li>한 번에 {won(POINT_CHARGE_MAX)}원까지 충전됩니다. 충전한 뒤 남은 금액을 이어서 충전해 주세요.</li>
          )}
          <li>카드로 충전한 포인트는 주문에만 쓰고, 계좌로 출금할 수 없습니다.</li>
          <li>주문을 취소하면 결제한 금액은 포인트로 돌아옵니다.</li>
        </ul>
      </form>
    </dialog>
  )
}
