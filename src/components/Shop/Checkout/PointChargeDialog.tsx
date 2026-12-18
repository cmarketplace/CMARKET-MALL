'use client'

import { useEffect, useEffectEvent, useId, useRef, useState } from 'react'
import { CreditCard, ExternalLink } from 'lucide-react'

import { TENANT } from '@/config/tenant'
import type { PaymentOptions } from '@/lib/order-types'
import { chargePoints, LoginRequiredError, newChargeKey, PointChargeError } from '@/lib/place-order'
import { chargeAmountFor, keepsChargeKey, POINT_CHARGE_MAX, type PointChargeReceipt } from '@/lib/point-charge'

const won = (n: number) => n.toLocaleString('ko-KR')

/** 카드 등록 창을 연 뒤 카드 목록을 다시 읽는 간격. */
const CARD_POLL_MS = 4_000
const REGISTER_WINDOW = 'popup,width=520,height=760'

/** 충전 뒤 주문이 어떻게 됐나 — `shortage` 면 세모가 «아직 모자란다» 고 답한 것이라 창을 그대로 둔다. */
export type OrderOutcome = 'placed' | 'shortage' | 'failed'

interface PointChargeDialogProps {
  orderTotal: number
  options: PaymentOptions
  /** 직원 계정 — 카드·포인트가 소속 기업의 것이고, 카드 등록은 기업 계정으로만 된다. */
  paysWithAffiliate: boolean
  /** 씨마켓 카드 등록 창. 주소를 모르는 환경이면 null. */
  registerUrl: string | null
  /** 카드·잔액을 다시 읽어 화면에 반영한다. */
  onRefresh: () => Promise<PaymentOptions>
  onCharged: (receipt: PointChargeReceipt) => void
  /** 잔액이 채워졌다 — 주문을 접수한다. */
  onOrder: () => Promise<OrderOutcome>
  onLoginRequired: () => void
  onClose: () => void
}

type Phase = 'idle' | 'charging' | 'ordering'

/**
 * 포인트 충전 창 — 기업이 주문을 확정했는데 포인트가 모자랄 때 **주문 화면 위에** 뜬다(대표 2026-12-16).
 *
 * 기업끼리의 거래는 대금이 씨마켓에 예치된 뒤에 주문이 접수된다. 그래서 여기서 카드로 부족분을 채우면 주문까지
 * 이어서 끝낸다. 화면을 옮기지 않으므로 뒤의 주문 내용은 그대로 남고, 닫아도 주문 화면으로 돌아간다.
 *
 * 카드 번호는 이 몰을 지나지 않는다 — 등록은 씨마켓이 여는 별도 창에서 하고, 여기는 등록된 카드 목록만 다시 읽는다.
 * (씨마켓 창은 보안 설정 때문에 등록이 끝났다는 신호를 이 창에 보내지 못한다.)
 */
export default function PointChargeDialog({
  orderTotal,
  options,
  paysWithAffiliate,
  registerUrl,
  onRefresh,
  onCharged,
  onOrder,
  onLoginRequired,
  onClose,
}: PointChargeDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const chargeKeyRef = useRef<string | null>(null)
  const ids = useId()

  const { cards, points } = options
  const [cardId, setCardId] = useState<number | null>(cards.length === 1 ? cards[0].id : null)
  const [password, setPassword] = useState('')
  const [phase, setPhase] = useState<Phase>('idle')
  const [registering, setRegistering] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const busy = phase !== 'idle'
  const shortage = Math.max(0, orderTotal - points.balance)
  const amount = chargeAmountFor(shortage)
  const completesOrder = amount >= shortage
  const card = cards.find(row => row.id === cardId) ?? null
  const ready = card !== null && (!card.requiresPassword || /^\d{6}$/.test(password))
  const owner = paysWithAffiliate ? '소속 기업' : '우리 기업'
  // 카드가 없고 등록 창 주소도 모르면 이 창에서는 충전할 길이 없다 — 충전 단추 대신 안내를 보인다.
  const cannotRegister = !paysWithAffiliate && cards.length === 0 && registerUrl === null

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  const refreshCards = useEffectEvent(async () => {
    const known = new Set(cards.map(row => row.id))
    try {
      const next = await onRefresh()
      const added = next.cards.find(row => !known.has(row.id))
      if (!added) return
      setCardId(added.id)
      setPassword('')
      setRegistering(false)
      setError(null)
      setNotice(`${added.cardNickname} 카드를 불러왔습니다. 이 카드로 충전할 수 있습니다.`)
    } catch {
      // 다음 확인에서 다시 읽는다 — 등록 중에 오류 문구를 깜빡이지 않는다.
    }
  })

  // 등록 창은 «끝났다» 를 알려 주지 못한다 — 이 화면으로 돌아온 순간과 짧은 간격으로 카드 목록을 다시 읽는다.
  useEffect(() => {
    if (!registering) return
    const check = () => {
      if (document.visibilityState === 'visible') void refreshCards()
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
    setRegistering(true)
    setNotice(null)
    // 창이 막히면 링크가 새 탭으로 연다 — 어느 쪽이든 주문 화면은 그대로 남는다.
    if (window.open(event.currentTarget.href, 'cmarket-card-register', REGISTER_WINDOW)) event.preventDefault()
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
    setError('충전했지만 주문 금액에 아직 모자랍니다. 부족한 만큼 한 번 더 충전해 주세요.')
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (busy || !card || !ready) return
    setError(null)
    setNotice(null)
    setPhase('charging')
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
      if (reason instanceof PointChargeError && !keepsChargeKey(status)) chargeKeyRef.current = null
      setError(
        reason instanceof PointChargeError
          ? reason.message
          : '연결이 끊겨 충전 결과를 확인하지 못했습니다. 다시 눌러 주세요. 같은 충전으로 이어져 두 번 결제되지 않습니다.',
      )
      return
    }

    chargeKeyRef.current = null
    onCharged(receipt)
    if (receipt.balance < orderTotal) {
      setPhase('idle')
      setNotice(`${won(receipt.amount)}원을 충전했습니다. ${won(orderTotal - receipt.balance)}P를 더 충전해 주세요.`)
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
        : completesOrder
          ? `${won(amount)}원 충전하고 주문 완료`
          : `${won(amount)}원 먼저 충전`

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={`${ids}-title`}
      aria-describedby={`${ids}-lead`}
      onCancel={event => {
        if (busy) event.preventDefault()
      }}
      onClose={onClose}
      className="m-auto w-[min(480px,calc(100vw-32px))] rounded-2xl bg-white p-6 shadow-xl backdrop:bg-black/45"
    >
      <form onSubmit={handleSubmit}>
        <h1 id={`${ids}-title`} className="text-text text-lg font-semibold">
          포인트를 충전해야 주문이 완료됩니다
        </h1>
        <p id={`${ids}-lead`} className="text-muted mt-2 text-sm leading-6">
          기업 간 거래는 대금이 {TENANT.orgName}에 예치된 뒤 주문이 접수됩니다. 부족한 포인트를 {owner} 카드로 충전해
          주세요.
        </p>

        <dl className="bg-light-soft mt-4 grid grid-cols-[1fr_auto] gap-y-1.5 rounded-xl px-4 py-3 text-sm">
          <dt className="text-muted">주문 금액</dt>
          <dd className="text-text text-right tabular-nums">{won(orderTotal)}원</dd>
          <dt className="text-muted">{paysWithAffiliate ? '소속 기업 포인트' : '보유 포인트'}</dt>
          <dd className="text-text text-right tabular-nums">{won(points.balance)}P</dd>
          <dt className="text-text font-semibold">부족한 포인트</dt>
          <dd className="text-right font-semibold text-[#B3261E] tabular-nums">{won(shortage)}P</dd>
        </dl>

        <fieldset className="mt-5" disabled={busy}>
          <legend className="text-text text-sm font-semibold">충전할 카드</legend>
          {cards.length === 0 && (
            <p className="text-muted mt-2 text-sm leading-6">
              {paysWithAffiliate
                ? '소속 기업에 등록된 카드가 없습니다. 직원 계정으로는 등록할 수 없으니, 기업 계정으로 로그인해 카드를 등록해 주세요.'
                : cannotRegister
                  ? `등록된 카드가 없고, 지금은 이 화면에서 카드 등록 창을 열 수 없습니다. ${TENANT.orgName}에서 카드를 등록한 뒤 아래 «카드 다시 불러오기»를 눌러 주세요.`
                  : '등록된 카드가 없습니다. 카드를 등록하면 여기에 나타납니다.'}
            </p>
          )}
          <div className="mt-2 space-y-2">
            {cards.map(row => (
              <label
                key={row.id}
                className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm transition-colors ${
                  cardId === row.id ? 'border-primary bg-blue-tint-2' : 'border-border bg-white hover:bg-bg'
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
                <CreditCard size={16} className="text-muted shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="text-text block font-medium">{row.cardNickname}</span>
                  <span className="text-muted block text-xs tabular-nums">{row.maskedCardNumber}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        {!paysWithAffiliate && registerUrl && !busy && (
          <a
            href={registerUrl}
            target="_blank"
            rel="noreferrer"
            onClick={openRegister}
            className={`mt-2 flex items-center justify-center gap-1.5 rounded-xl border px-4 py-3 text-sm font-semibold transition-colors ${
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
          <p className="text-muted mt-2 text-xs leading-5">
            새 창에서 카드를 등록해 주세요. 등록이 끝나면 이 화면에 카드가 나타납니다.{' '}
            <button
              type="button"
              onClick={() => void onRefresh().catch(() => setError('카드를 불러오지 못했습니다. 잠시 후 다시 눌러 주세요.'))}
              className="text-primary cursor-pointer font-semibold underline underline-offset-2"
            >
              카드 다시 불러오기
            </button>
          </p>
        )}

        {card?.requiresPassword && (
          <div className="mt-4">
            <label htmlFor={`${ids}-password`} className="text-text text-sm font-semibold">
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
              className="text-text bg-bg focus-visible:outline-primary mt-1.5 block w-40 rounded-xl px-3 py-2.5 text-sm tracking-[0.3em] focus-visible:outline-2"
            />
          </div>
        )}

        <div aria-live="polite">
          {notice && <p className="bg-blue-tint text-muted-strong mt-4 rounded-xl px-4 py-3 text-sm leading-5">{notice}</p>}
          {busy && (
            <p className="text-muted mt-4 text-xs leading-5">처리 중에는 창을 닫지 마세요. 주문까지 이어서 진행됩니다.</p>
          )}
        </div>
        {error && (
          <p role="alert" className="mt-4 rounded-xl bg-[#FDECEC] px-4 py-3 text-sm leading-5 text-[#B3261E]">
            {error}
          </p>
        )}

        {cannotRegister ? (
          <button
            type="button"
            onClick={() => void onRefresh().catch(() => setError('카드를 불러오지 못했습니다. 잠시 후 다시 눌러 주세요.'))}
            className="border-primary text-primary hover:bg-blue-tint mt-5 w-full cursor-pointer rounded-full border px-6 py-3.5 text-sm font-semibold transition-colors"
          >
            카드 다시 불러오기
          </button>
        ) : (
          <button
            type="submit"
            disabled={busy || !ready}
            className="bg-primary hover:bg-primary-dark mt-5 w-full cursor-pointer rounded-full px-6 py-3.5 text-sm font-semibold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitLabel}
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => dialogRef.current?.close()}
          className="text-muted-strong hover:bg-bg mt-1 w-full cursor-pointer rounded-full px-6 py-3 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60"
        >
          주문 화면으로 돌아가기
        </button>

        <ul className="text-muted mt-3 list-disc space-y-1 pl-4 text-xs leading-5">
          {amount > shortage && (
            <li>최소 1,000원부터 충전됩니다. 주문하고 남는 포인트는 다음 주문에 쓸 수 있습니다.</li>
          )}
          {!completesOrder && (
            <li>한 번에 {won(POINT_CHARGE_MAX)}원까지 충전됩니다. 충전한 뒤 남은 금액을 이어서 충전해 주세요.</li>
          )}
          <li>카드로 충전한 포인트는 주문과 수수료에만 쓰고, 계좌로 출금할 수 없습니다.</li>
          <li>주문을 취소하면 결제한 금액은 포인트로 돌아옵니다.</li>
        </ul>
      </form>
    </dialog>
  )
}
