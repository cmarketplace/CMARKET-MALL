'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { CreditCard, FileText } from 'lucide-react'

import ShopNav from '@/components/Shop/ShopNav'
import PointChargeDialog, { type OrderOutcome } from '@/components/Shop/Checkout/PointChargeDialog'
import { useCartCombination } from '@/components/Shop/Cart/useCartCombination'
import { TENANT } from '@/config/tenant'
import {
  amountRows,
  calculateCartAmounts,
  customerPriceNote,
  customerUnitPrice,
  type AmountRowKey,
} from '@/lib/cart-amounts'
import {
  allowedPaymentMethods,
  DEAL_TYPE_LABEL,
  isPrepaid,
  ORDER_ROUTE_LABEL,
  PAYMENT_METHOD_LABEL,
  routeSummary,
  type CustomerType,
  type OrderRoute,
  type OrderShipTo,
  type PaymentMethod,
  type PaymentOptions,
} from '@/lib/order-types'
import {
  LoginRequiredError,
  OrderSubmitError,
  fetchPaymentOptions,
  getActiveQuoteServerSnapshot,
  getActiveQuoteSnapshot,
  getShipToServerSnapshot,
  getShipToSnapshot,
  newOrderKey,
  placeOrder,
  setActiveQuote,
  setShipTo,
  subscribeActiveQuote,
  subscribeShipTo,
  toOrderLine,
} from '@/lib/place-order'
import { chargePlan, checkoutChargeLabel, checkoutChargeNote } from '@/lib/point-charge'
import { isQuoteValid, quoteMatchesLines, QUOTE_UNUSABLE_CODE } from '@/lib/quote-types'
import { SHIP_TO_FIELDS, shipToFieldProblems, type ShipToField } from '@/lib/ship-to'
import { useShop } from '@/app/providers/ShopProvider'
import { syncPrices } from '@/lib/cart'
import { refreshLinkPrices } from '@/lib/link-items-client'
import { readAtLabel } from '@/lib/link-items-types'
import { rememberPlacedOrder } from '@/lib/placed-orders'

interface CheckoutViewProps {
  /** 로그인한 담당자 이름. 없으면 주문 버튼이 로그인 문으로 안내한다. */
  viewerName: string | null
  /**
   * 발주기관(INSTITUTION) / 공급기업(COMPANY — 공급사·직원). 서버가 세션 역할로 정한 값이고, 주문 API 와
   * 세모가 같은 판정을 다시 한다 — 여기서는 «고를 수 있는 것» 만 미리 거른다.
   */
  customerType: CustomerType
  /** 직원 계정 — 카드·포인트가 본인 것이 아니라 소속 회원의 것이다(씨마켓이 회원 단위로만 둔다). 문구만 바꾼다. */
  paysWithAffiliate: boolean
  /** 결제 명의를 정할 수 없는 사유(소속 회원이 없는 직원). 있으면 결제수단을 읽지 않고 이 말을 보여 준다. */
  payerBlockedMessage: string | null
  /**
   * 씨마켓 카드 등록 창(기업만). 기업은 포인트로만 결제하고 모자라면 주문 확정 때 저장 카드로 충전한다 — 카드가 없으면
   * 충전 창이 이 창을 연다. 주소를 모르는 환경이면 null(충전 창이 등록 단추 대신 안내를 보인다).
   */
  cardRegisterUrl: string | null
}

/** idle = 아직 안 읽음(카드·포인트를 고른 순간 읽기 시작한다) → ready | error. */
type PaymentOptionsState =
  | { status: 'idle' }
  | { status: 'ready'; data: PaymentOptions }
  | { status: 'error'; message: string }

const won = (n: number) => n.toLocaleString('ko-KR')
const AMOUNT_ROW_LABEL: Record<AmountRowKey, string> = { supply: '공급가액', vat: '부가세', shipping: '배송비' }
const formatDate = (iso: string) =>
  new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', timeZone: 'Asia/Seoul' }).format(
    new Date(iso),
  )

/**
 * 주문 방법 선택 — 씨마켓 안전결제 / 공급사 직접 구매, 그리고 결제수단.
 *
 * 두 경로는 같은 장바구니·같은 조합 위에 선다(`useCartCombination`). 다른 것은 «누구와
 * 계약하고, 계산서가 몇 장이고, 문제 생기면 누구에게 말하나» 다. 가격은 같다(2026-09-14 D3).
 *
 * 고객 유형이 화면을 가른다(`allowedPaymentMethods` — 세모 서버 규칙의 사본):
 *   발주기관  경로 2개 · 안전결제면 후불·카드·포인트, 직접 구매면 후불만.
 *   공급기업  경로 선택 없음(안전결제 고정) · 포인트 선불 하나 · 업체 조합 없음 —
 *            세모가 최저가 공급사로 확정하고 «씨마켓 구매대행» 으로 남긴다. 씨마켓 직원 계정도
 *            여기다(2026-09-16) — 소속 회원의 포인트로 결제한다.
 *            대금이 씨마켓에 예치된 뒤 주문이 접수된다(2026-12-16) — 카드는 포인트 충전에만 쓴다. 잔액이
 *            모자라면 주문 확정 단추가 이 화면 위에 충전 창(`PointChargeDialog`)을 열고, 모자란 만큼 충전한 뒤
 *            포인트로 주문한다(눌렀다가 «잔액 부족» 으로 거절되는 일이 없다).
 *
 * 카드·포인트는 **주문 등록과 같은 요청에서** 씨마켓이 승인한다. 거절되면 주문은 남지 않고
 * 세모가 보낸 사유(카드 거절·잔액 부족·연동 미설정)가 그대로 이 화면에 뜬다.
 */
export default function CheckoutView({
  viewerName,
  customerType,
  paysWithAffiliate,
  payerBlockedMessage,
  cardRegisterUrl,
}: CheckoutViewProps) {
  const router = useRouter()
  const isCompany = customerType === 'COMPANY'
  // 공급기업은 장바구니에 남은 조합 방식·고른 업체를 쓰지 않는다 — 세모가 결제할 최저가 조합으로 그린다.
  const { cartItems, result } = useCartCombination({ lowestOnly: isCompany })
  const shipTo = useSyncExternalStore(subscribeShipTo, getShipToSnapshot, getShipToServerSnapshot)
  const activeQuote = useSyncExternalStore(
    subscribeActiveQuote,
    getActiveQuoteSnapshot,
    getActiveQuoteServerSnapshot,
  )

  const [route, setRoute] = useState<OrderRoute>('SAFE')
  const [chosenMethod, setChosenMethod] = useState<PaymentMethod | null>(null)
  const [paymentOptions, setPaymentOptions] = useState<PaymentOptionsState>({ status: 'idle' })
  const [selectedCardId, setSelectedCardId] = useState<number | null>(null)
  const [cardPassword, setCardPassword] = useState('')
  const [isPlacing, setIsPlacing] = useState(false)
  const [orderError, setOrderError] = useState<string | null>(null)
  /** 결제 직전 다시 읽은 링크 상품 가격 — 바뀌었으면 주문을 멈추고 알린다 */
  const [linkNotice, setLinkNotice] = useState<{ tone: 'changed' | 'info'; lines: string[] } | null>(null)
  const { linkBuyEnabled } = useShop()
  const [needsLogin, setNeedsLogin] = useState(false)
  const orderKeyRef = useRef<string | null>(null)
  const [chargeOpen, setChargeOpen] = useState(false)
  /** 포인트 충전 키 — 결과를 모르는 충전 뒤에는 충전 창을 닫았다 다시 열어도 같은 키로 이어진다(`PointChargeDialog`). */
  const chargeKeyRef = useRef<string | null>(null)
  const orderButtonRef = useRef<HTMLButtonElement>(null)

  const lines = result.lines
  const n = result.supplierCount

  // 견적서는 지금 조합과 같고 유효기간 안일 때만 쓴다 — 그때 세모가 견적 단가로 주문을 세우므로 화면도
  // 견적 단가로 그린다. 조합이 다르면 견적번호를 보내지 않는다(보내면 화면과 다른 공급사·금액으로 결제된다).
  const quoteMatches = activeQuote
    ? quoteMatchesLines(activeQuote, lines.map(toOrderLine), { ignoreOffers: isCompany })
    : false
  const quoteUsable = activeQuote ? isQuoteValid(activeQuote) && quoteMatches : false
  const lockedLines = new Map(
    quoteUsable && activeQuote ? activeQuote.lines.map(line => [line.itemId, line] as const) : [],
  )
  const unitPriceOf = (line: (typeof lines)[number]) => lockedLines.get(line.product.id)?.unitPrice ?? line.unitPrice
  // 견적 단가로 잠근 줄은 포함가·과세 구분도 견적서 것을 쓴다 — 지금 카탈로그 값을 섞으면 발급 뒤 바뀐
  // 품목에서 견적서·주문서 합계와 갈린다(세모는 견적서의 과세 구분까지 잠근다).
  const grossOf = (line: (typeof lines)[number]) => {
    const locked = lockedLines.get(line.product.id)
    return locked ? (locked.unitGrossPrice ?? null) : line.unitGrossPrice
  }
  const taxFreeOf = (line: (typeof lines)[number]) => {
    const locked = lockedLines.get(line.product.id)
    return locked ? locked.taxFree === true : line.taxFree
  }

  // 고객에게 보이는 단가(부가세 포함). 잠근 줄은 견적서의 단가·포함가·과세 구분으로 계산한다.
  const customerUnitOf = (line: (typeof lines)[number]) =>
    lockedLines.has(line.product.id)
      ? customerUnitPrice({ unitPrice: unitPriceOf(line), unitGrossPrice: grossOf(line), taxFree: taxFreeOf(line) })
      : line.customerUnitPrice

  const amounts = calculateCartAmounts(
    lines.map(line => ({
      unitPrice: unitPriceOf(line),
      unitGrossPrice: grossOf(line),
      taxFree: taxFreeOf(line),
      quantity: line.quantity,
    })),
    { shippingParts: result.shippingParts },
  )

  // 직접 구매가 막히는 이유 — 안전결제 전용 업체가 섞였거나, 업체 실명이 없거나(미제공).
  const directBlockers = lines.filter(
    line => !line.offer.directPurchase || !line.offer.supplierId,
  )
  const directAvailable = !isCompany && lines.length > 0 && directBlockers.length === 0
  const effectiveRoute: OrderRoute = isCompany || (route === 'DIRECT' && !directAvailable) ? 'SAFE' : route

  // 고를 수 있는 결제수단은 고객 유형 × 경로가 정한다. 경로를 바꿔 지금 고른 수단이 사라지면 첫 번째로.
  const methods = allowedPaymentMethods(customerType, effectiveRoute)
  const paymentMethod: PaymentMethod =
    chosenMethod && methods.includes(chosenMethod) ? chosenMethod : methods[0]
  const prepaid = isPrepaid(paymentMethod)
  const summary = routeSummary(effectiveRoute, n, paymentMethod)

  // 카드·포인트를 고른 순간에만 결제창 재료를 읽는다 — 후불만 쓰는 기관에 씨마켓 연동 오류를
  // 보여 줄 이유가 없다. 한 번 읽으면 그 화면에서는 다시 읽지 않는다.
  // 결제 명의가 없으면(소속 회원이 없는 직원) 읽지 않는다 — 라우트가 403 을 줄 것을 알고 있다.
  const payBlocked = prepaid && payerBlockedMessage !== null
  const needsOptions = effectiveRoute === 'SAFE' && prepaid && !payBlocked
  const optionsLoading = needsOptions && paymentOptions.status === 'idle'
  useEffect(() => {
    if (!needsOptions || paymentOptions.status !== 'idle') return
    // 상태는 응답이 온 뒤에만 바꾼다(«불러오는 중» 은 idle 에서 파생). 개발 모드의 이중 실행은
    // 같은 값을 두 번 쓸 뿐이라 해가 없다.
    fetchPaymentOptions()
      .then(data => {
        setPaymentOptions({ status: 'ready', data })
        // 카드가 하나뿐이면 고르게 하지 않는다.
        if (data.cards.length === 1) setSelectedCardId(data.cards[0].id)
      })
      .catch(error => {
        if (error instanceof LoginRequiredError) {
          setNeedsLogin(true)
          setPaymentOptions({ status: 'error', message: error.message })
          return
        }
        setPaymentOptions({
          status: 'error',
          message: error instanceof Error ? error.message : '결제수단을 불러오지 못했습니다.',
        })
      })
  }, [needsOptions, paymentOptions.status])

  const cards = paymentOptions.status === 'ready' ? paymentOptions.data.cards : []
  const points = paymentOptions.status === 'ready' ? paymentOptions.data.points : null
  const selectedCard = cards.find(card => card.id === selectedCardId) ?? null
  const cardReady =
    paymentMethod !== 'CARD' ||
    (selectedCard !== null && (!selectedCard.requiresPassword || /^\d{6}$/.test(cardPassword)))
  const pointShortage = points ? Math.max(0, amounts.total - points.balance) : 0
  // 기업은 모자라면 주문 확정 단추가 충전 창을 연다 — 단추 글도 «충전하고 주문» 으로 미리 말한다(실제 충전 금액으로).
  const chargesFirst = isCompany && paymentMethod === 'POINT' && pointShortage > 0
  const charge = points ? chargePlan(amounts.total, points.balance) : null

  // 배송지 — 떠난 칸, 또는 확정을 한 번 누른 뒤에는 모든 칸의 문제를 그 칸 밑에 보인다. 고치는 대로 문구가 사라진다.
  // 규칙은 주문 API 와 같은 한 벌(`shipToFieldProblems`)이고, 화면은 연락처만 더 꼭 받는다.
  const [shipToTouched, setShipToTouched] = useState<ReadonlySet<ShipToField>>(() => new Set())
  const [shipToChecked, setShipToChecked] = useState(false)
  const shipToProblems = shipToFieldProblems(shipTo, { requireTel: true })
  const firstShipToProblem = SHIP_TO_FIELDS.find(field => shipToProblems[field])
  const shipToShown = (field: ShipToField) =>
    shipToChecked || shipToTouched.has(field) ? shipToProblems[field] : undefined
  const shipToInputId = (field: ShipToField) => `ship-to-${field}`

  const setField = (field: keyof OrderShipTo) => (value: string) =>
    setShipTo({ ...shipTo, [field]: field === 'tel' ? value || null : value })

  const loadPaymentOptions = async (): Promise<PaymentOptions> => {
    const data = await fetchPaymentOptions()
    setPaymentOptions({ status: 'ready', data })
    return data
  }

  /** 주문할 만큼 포인트가 있나. 모자라면 충전 창을 열고 false — 화면의 잔액이 옛것일 수 있어 다시 읽고 정한다. */
  const hasEnoughPoints = async (): Promise<boolean> => {
    if (points && pointShortage === 0) return true
    try {
      const data = await loadPaymentOptions()
      if (data.points.balance >= amounts.total) return true
      setChargeOpen(true)
    } catch (error) {
      if (error instanceof LoginRequiredError) setNeedsLogin(true)
      else setOrderError(error instanceof Error ? error.message : '포인트 잔액을 불러오지 못했습니다.')
    }
    return false
  }

  const handleOrder = async () => {
    if (lines.length === 0 || isPlacing || !cardReady || payBlocked) return
    // 배송지가 비었거나 틀리면 보내지 않는다 — 주문 API 가 같은 규칙으로 400 을 낼 주문이다. 모든 칸의 문구를 켜고,
    // 그린 뒤에 첫 칸으로 초점을 옮긴다(화면 읽기 프로그램이 그 칸의 문구를 함께 읽는다).
    if (firstShipToProblem) {
      flushSync(() => setShipToChecked(true))
      document.getElementById(shipToInputId(firstShipToProblem))?.focus()
      return
    }
    setOrderError(null)
    setNeedsLogin(false)
    setIsPlacing(true)

    // «링크로 바로 사기» 상품은 주문 직전에 인터넷 판매가를 다시 읽는다. 바뀌었으면 새 단가로 장바구니를 고치고 멈춘다 —
    // 손님이 바뀐 금액을 보고 다시 눌러야 결제된다(같은 키로 이어지지 않게 주문 키도 아직 만들지 않는다).
    if (linkBuyEnabled && !orderKeyRef.current) {
      const linkLines = lines.filter(line => line.offer.link)
      if (linkLines.length > 0) {
        const checked = await refreshLinkPrices(linkLines.map(line => line.product.id))
        const changed = (checked ?? []).filter(item => item.changed)
        if (changed.length > 0) {
          await syncPrices()
          const nameOf = (itemId: string) => lines.find(line => line.product.id === itemId)?.product.name ?? '링크 상품'
          setLinkNotice({
            tone: 'changed',
            lines: changed.map(
              item =>
                `${nameOf(item.itemId).slice(0, 40)}: 인터넷 판매가 ${won(item.before.linkPrice)}원 → ${won(item.after.linkPrice)}원` +
                (item.after.readAt ? `(${readAtLabel(item.after.readAt)} 기준)` : ''),
            ),
          })
          setIsPlacing(false)
          return
        }
        const unreadable = (checked ?? []).filter(item => item.status === 'unreadable' || item.status === 'customer')
        setLinkNotice(
          checked === null || unreadable.length > 0
            ? {
                tone: 'info',
                lines: ['쇼핑몰 가격을 지금 다시 확인하지 못한 상품이 있어 마지막으로 확인한 가격으로 주문합니다. 씨마켓이 구매 전에 확인합니다.'],
              }
            : null,
        )
      }
    }

    // 기업은 대금(포인트)이 있어야 주문이 접수된다 — 모자라면 주문을 보내지 않고 충전 창을 연다. 주문 키가 남아 있으면
    // 앞 주문의 결과를 아직 모르는 것이라(그 주문이 포인트를 이미 썼을 수 있다) 충전을 권하지 않고 같은 키로 먼저 묻는다.
    if (isCompany && !orderKeyRef.current && !(await hasEnoughPoints())) {
      setIsPlacing(false)
      return
    }
    if ((await submitOrder()) === 'shortage') setChargeOpen(true)
  }

  const submitOrder = async (): Promise<OrderOutcome> => {
    setIsPlacing(true)
    orderKeyRef.current ??= newOrderKey()

    try {
      const order = await placeOrder({
        shipTo,
        items: lines.map(toOrderLine),
        clientOrderKey: orderKeyRef.current,
        route: effectiveRoute,
        paymentMethod,
        quoteNo: quoteUsable && activeQuote ? activeQuote.quoteNo : null,
        payment:
          paymentMethod === 'CARD' && selectedCard
            ? {
                cardId: selectedCard.id,
                ...(selectedCard.requiresPassword ? { cardPassword } : {}),
              }
            : null,
        shipping: result.shipping,
        shippingTaxFree: result.shippingTaxFree,
        shippingParts: result.shippingParts,
      })
      // 주문이 섰다 — 완료 화면이 주문 조회에 실패해도 «접수됨» 을 말하고 이 품목만 장바구니에서 빼도록 적어 둔다.
      rememberPlacedOrder(order.orderNo, lines.map(line => line.product.id))
      orderKeyRef.current = null
      setActiveQuote(null)
      router.push(`/shop/order-complete?orderNo=${encodeURIComponent(order.orderNo)}`)
      return 'placed'
    } catch (error) {
      setIsPlacing(false)
      if (error instanceof LoginRequiredError) {
        setNeedsLogin(true)
        return 'failed'
      }
      // 확정된 거절(4xx: 카드 거절·잔액 부족·규칙 위반)만 새 주문 키로 간다 — 세모가 그 주문을 접었다
      // (같은 키는 «이미 취소된 주문 키» 로 거절된다). 시간 초과·연결 끊김·5xx 는 결제가 이미 됐거나
      // 진행 중일 수 있어 **같은 키를 유지**한다. 여기서 키를 버리면 다시 누를 때 새 주문이 서서 같은
      // 카드가 한 번 더 승인됐다(2026-09-16 검수).
      if (error instanceof OrderSubmitError && error.isDefinitive) {
        orderKeyRef.current = null
      }
      // 견적서가 만료됐거나 세모에 없으면(배포 전 몰 원장에서 받은 번호 등) 내려놓는다 — 들고 있으면
      // 다시 눌러도 같은 이유로 계속 막힌다.
      if (error instanceof OrderSubmitError && error.code === QUOTE_UNUSABLE_CODE) {
        setActiveQuote(null)
      }
      // 기업 포인트 주문의 402 는 세모의 «포인트 잔액 부족» 이다(다른 창에서 포인트를 썼거나 화면 잔액이 옛것) — 잔액을
      // 다시 읽어 충전 창에서 이어 간다. 못 읽으면 아래 문구로 남긴다.
      if (isCompany && error instanceof OrderSubmitError && error.status === 402) {
        const refreshed = await loadPaymentOptions().catch(() => null)
        if (refreshed) return 'shortage'
      }
      setOrderError(
        error instanceof OrderSubmitError
          ? error.message
          : '연결이 끊겨 결제 결과를 확인하지 못했습니다. 주문 내역에서 먼저 확인해 주세요. 없으면 다시 누르세요 — 같은 주문으로 이어집니다.',
      )
      return 'failed'
    }
  }

  /** 충전 창에서 이어지는 주문 — 거절이 확정되면 충전한 포인트가 그대로 있음을 함께 알린다. */
  const orderAfterCharge = async (): Promise<OrderOutcome> => {
    const outcome = await submitOrder()
    // 주문 키가 남아 있으면 결과를 모르는 것이라 «포인트가 남았다» 고 말하지 않는다.
    if (outcome === 'failed' && orderKeyRef.current === null) {
      setOrderError(current => current && `${current} 충전한 포인트는 그대로 있으니 다시 충전하지 않아도 됩니다.`)
    }
    return outcome
  }

  const inputClass =
    'text-text placeholder:text-muted w-full rounded-xl bg-bg px-3 py-2.5 text-sm focus-visible:outline-primary focus-visible:outline-2'

  /** 배송지 칸의 공통 속성 — 이름표와 잇는 id, 필수, 틀림 표시와 그 문구 연결, 떠날 때 확인. */
  const shipToInputProps = (field: ShipToField) => {
    const problem = shipToShown(field)
    return {
      id: shipToInputId(field),
      required: true,
      'aria-invalid': problem ? true : undefined,
      'aria-describedby': problem ? `${shipToInputId(field)}-error` : undefined,
      onBlur: () => setShipToTouched(current => (current.has(field) ? current : new Set(current).add(field))),
      className: `${inputClass} mt-1.5${problem ? ' ring-1 ring-[#B3261E]' : ''}`,
    }
  }
  const shipToError = (field: ShipToField) => {
    const problem = shipToShown(field)
    return problem ? (
      <p id={`${shipToInputId(field)}-error`} className="mt-1 text-xs leading-5 text-[#B3261E]">
        {problem}
      </p>
    ) : null
  }

  if (cartItems.length === 0 || lines.length === 0) {
    return (
      <main className="min-h-screen bg-white">
        <ShopNav showBack />
        <div className="container-shop py-16 text-center">
          <h1 className="text-text text-xl font-semibold">주문할 상품이 없습니다</h1>
          <p className="text-muted mt-2 text-sm">장바구니에서 주문할 품목을 선택해 주세요.</p>
          <Link
            href="/shop/cart"
            className="bg-primary hover:bg-primary-dark mt-6 inline-block rounded-full px-6 py-3 text-sm font-semibold text-white transition-colors"
          >
            장바구니로
          </Link>
        </div>
      </main>
    )
  }

  const routeCards: { key: OrderRoute; title: string; who: string; steps: string[] }[] = [
    {
      key: 'SAFE',
      title: ORDER_ROUTE_LABEL.SAFE,
      who: `${TENANT.orgName}이 대금을 받아 공급사에 정산합니다. 담당자는 ${TENANT.orgName} 한 곳만 상대합니다.`,
      steps: ['발주', '공급사 납품', '검수', `${TENANT.orgName}에 결제`, `${TENANT.orgName} → 공급사 정산`],
    },
    {
      key: 'DIRECT',
      title: ORDER_ROUTE_LABEL.DIRECT,
      who: '공급사와 직접 계약합니다. 기존 거래처와 이어서 거래할 때 알맞습니다.',
      steps: ['발주', '공급사 납품', '검수', '공급사별 결제'],
    },
  ]

  const orderButtonLabel = isPlacing
    ? prepaid
      ? '결제하고 주문을 접수하는 중…'
      : '주문을 접수하는 중…'
    : effectiveRoute === 'DIRECT'
      ? `공급사 ${n}곳에 발주 확정`
      : paymentMethod === 'CARD'
        ? '카드로 결제하고 주문 확정'
        : chargesFirst && charge
          ? checkoutChargeLabel(charge)
          : paymentMethod === 'POINT'
            ? '포인트로 결제하고 주문 확정'
            : '안전결제(후불)로 주문 확정'

  return (
    <main className="min-h-screen bg-white">
      <ShopNav showBack />

      <div className="container-shop py-10 lg:py-14">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h1 className="text-text text-xl font-semibold tracking-[-0.03rem]">주문 방법 선택</h1>
          {activeQuote && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold ${
                quoteUsable ? 'bg-highlight-soft text-highlight-strong' : 'bg-bg text-muted'
              }`}
            >
              <FileText size={13} />
              견적서 {activeQuote.quoteNo}
              {quoteUsable
                ? ` · ${formatDate(activeQuote.validUntil)}까지 잠금`
                : !quoteMatches
                  ? ' · 장바구니 구성이 달라 적용 안 됨'
                  : ' · 만료'}
            </span>
          )}
        </div>

        {/* grid-cols-1 + 왼쪽 칸 min-w-0 — 없으면 휴대폰(390px)에서 비교표(min-w 520px)가 칸을 밀어 화면이 옆으로 넘친다 */}
        <div className="mt-8 grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0">
            {/* ── 공급기업: 경로 선택 없음 · 씨마켓 구매대행 안내 ── */}
            {isCompany && (
              <section
                aria-label="거래 형태"
                className="border-primary bg-blue-tint rounded-2xl border p-5"
              >
                <p className="text-primary text-xs font-semibold">{DEAL_TYPE_LABEL.CMARKET_AGENCY}</p>
                <h2 className="text-text mt-1 text-base font-semibold">{TENANT.orgName} 한 곳과 거래합니다</h2>
                <p className="text-muted mt-2 text-sm leading-5">
                  {paysWithAffiliate ? '직원' : '공급기업'} 계정의 주문은 {TENANT.orgName}이 최저가 공급사에게서 사서
                  판매하는 «{DEAL_TYPE_LABEL.CMARKET_AGENCY}»입니다. 계약·세금계산서 상대는{' '}
                  {TENANT.safePaymentCounterpart} 한 곳이고, 공급사는 {TENANT.orgName}이 정합니다(업체 선택 없음). 결제는{' '}
                  {TENANT.orgName}에 먼저 예치한 포인트로 하고, 대금이 예치되면 주문이 접수됩니다. 포인트가 모자라면 주문을
                  확정할 때 저장 카드로 모자란 만큼만 충전합니다.
                  {paysWithAffiliate && ' 포인트와 충전 카드는 소속 회원의 것입니다.'}
                </p>
                <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                  {[
                    ['계약 상대', summary.counterpart],
                    ['세금계산서', summary.invoice],
                    ['결제', '주문 시 포인트로 선불 (모자라면 카드로 충전)'],
                    ['문제 생기면', summary.support],
                  ].map(([label, value]) => (
                    <div key={label} className="contents">
                      <dt className="text-muted">{label}</dt>
                      <dd className="text-text">{value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}

            {/* ── 발주기관: 경로 카드 ── */}
            {!isCompany && (
              <div className="grid gap-4 md:grid-cols-2" role="radiogroup" aria-label="주문 방법">
                {routeCards.map(card => {
                  const active = effectiveRoute === card.key
                  const disabled = card.key === 'DIRECT' && !directAvailable
                  const detail = routeSummary(card.key, n, card.key === 'SAFE' ? paymentMethod : 'TAX_INVOICE')
                  return (
                    <button
                      key={card.key}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      disabled={disabled}
                      onClick={() => setRoute(card.key)}
                      className={`flex cursor-pointer flex-col gap-3 rounded-2xl border p-5 text-left transition-colors disabled:cursor-not-allowed ${
                        active ? 'border-primary bg-blue-tint' : 'border-border bg-white hover:bg-light-soft'
                      } ${disabled ? 'opacity-60' : ''}`}
                    >
                      <span className="flex items-center gap-2.5">
                        <span
                          aria-hidden="true"
                          className={`flex h-[18px] w-[18px] items-center justify-center rounded-full border-2 ${
                            active ? 'border-primary' : 'border-border'
                          }`}
                        >
                          {active && <span className="bg-primary h-2 w-2 rounded-full" />}
                        </span>
                        <span className="text-text text-base font-semibold">{card.title}</span>
                      </span>
                      <span className="text-muted text-sm leading-5">{card.who}</span>
                      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                        {[
                          ['계약 상대', detail.counterpart],
                          ['세금계산서', detail.invoice],
                          ['결제', detail.payment],
                          ['배송', detail.shipping],
                          ['문제 생기면', detail.support],
                        ].map(([label, value]) => (
                          <div key={label} className="contents">
                            <dt className="text-muted">{label}</dt>
                            <dd className="text-text">{value}</dd>
                          </div>
                        ))}
                      </dl>
                      <span className="text-muted flex flex-wrap items-center gap-1 text-sm">
                        {card.steps.map((step, index) => (
                          <span key={step} className="contents">
                            {index > 0 && <span aria-hidden="true">→</span>}
                            <span className="bg-white rounded-md px-1.5 py-0.5">{step}</span>
                          </span>
                        ))}
                      </span>
                      {disabled && (
                        <span className="text-[#B3261E] text-sm leading-5">
                          {directBlockers.some(line => !line.offer.supplierId)
                            ? '공급사 실명이 없는 품목이 있어 직접 계약할 수 없습니다.'
                            : `안전결제 전용 업체가 ${directBlockers.length}품목에 있습니다. 장바구니에서 업체를 바꾸면 열립니다.`}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            )}

            {/* ── 비교표 (발주기관만 — 공급기업에겐 비교할 다른 경로가 없다) ── */}
            {!isCompany && (
              <div className="mt-6 overflow-x-auto">
                <table className="w-full min-w-[520px] text-sm">
                  <thead>
                    <tr className="text-muted text-left text-sm">
                      <th className="w-32 py-2 font-medium" />
                      <th className="py-2 font-medium">{ORDER_ROUTE_LABEL.SAFE}</th>
                      <th className="py-2 font-medium">{ORDER_ROUTE_LABEL.DIRECT}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-bg">
                    {[
                      [
                        '상품·배송 합계',
                        `${won(amounts.total)}원(부가세 포함)`,
                        `${won(amounts.total)}원(부가세 포함) · 두 경로 같은 가격`,
                      ],
                      ['계약 상대', `${TENANT.orgName} 1곳`, `공급사 ${n}곳`],
                      ['세금계산서', '1장', `${n}장`],
                      ['결제 횟수', '1회', `${n}회`],
                      ['결제수단', '세금계산서 후불 · 카드 · 포인트', '세금계산서 후불'],
                      ['교환·반품 창구', TENANT.orgName, '각 공급사'],
                    ].map(([label, safe, direct]) => (
                      <tr key={label}>
                        <td className="text-muted py-2.5 pr-3">{label}</td>
                        <td className={`py-2.5 pr-3 ${effectiveRoute === 'SAFE' ? 'text-text font-semibold' : 'text-muted'}`}>
                          {safe}
                        </td>
                        <td className={`py-2.5 ${effectiveRoute === 'DIRECT' ? 'text-text font-semibold' : 'text-muted'}`}>
                          {direct}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* ── 결제 수단 (안전결제) ── */}
            {effectiveRoute === 'SAFE' && (
              <div className="mt-6 rounded-2xl bg-light-soft p-5">
                <p className="text-text text-sm font-semibold">
                  결제 수단{methods.length === 1 && ` · ${PAYMENT_METHOD_LABEL[methods[0]]}`}
                </p>
                {/* 고를 것이 하나뿐이면(기업 — 포인트) 단추 줄을 감추고 제목에 수단을 적는다 */}
                <div
                  className="mt-3 flex flex-wrap gap-2"
                  role="radiogroup"
                  aria-label="결제 수단"
                  hidden={methods.length === 1}
                >
                  {methods.map(method => (
                    <button
                      key={method}
                      type="button"
                      role="radio"
                      aria-checked={paymentMethod === method}
                      onClick={() => setChosenMethod(method)}
                      className={`cursor-pointer rounded-control border px-4 py-2.5 text-sm transition-colors ${
                        paymentMethod === method
                          ? 'border-primary bg-blue-tint-2 text-primary font-semibold'
                          : 'border-border bg-white text-text hover:bg-bg'
                      }`}
                    >
                      {PAYMENT_METHOD_LABEL[method]}
                      {method === 'TAX_INVOICE' && <span className="text-muted ml-1 text-sm">· 납품 후 30일</span>}
                    </button>
                  ))}
                </div>

                {/* 결제 명의 없음 — 카드·포인트를 읽지 않고 사유만 */}
                {payBlocked && (
                  <p role="alert" className="mt-4 rounded-xl bg-[#FDECEC] px-4 py-3 text-sm leading-5 text-[#B3261E]">
                    {payerBlockedMessage}
                  </p>
                )}

                {paymentMethod === 'TAX_INVOICE' && (
                  <p className="text-muted mt-3 text-sm leading-5">
                    지금 결제되지 않습니다. 납품 검수 후 {TENANT.orgName}이 청구서와 세금계산서를 발행합니다.
                    {!isCompany && ` 직접 구매를 고르면 카드·포인트 결제창은 사라지고 공급사 ${n}곳의 계좌가 안내됩니다.`}
                  </p>
                )}

                {/* 카드 — 씨마켓 결제관리에 저장된 카드 중 하나 */}
                {paymentMethod === 'CARD' && !payBlocked && (
                  <div className="mt-4" aria-label="결제 카드">
                    <p className="text-text text-sm font-semibold">
                      {paysWithAffiliate && '소속 회원의 '}
                      {TENANT.orgName} 결제관리에 저장된 카드
                    </p>
                    {optionsLoading && (
                      <p className="text-muted mt-2 text-sm">저장된 카드를 불러오는 중…</p>
                    )}
                    {paymentOptions.status === 'error' && (
                      <p role="alert" className="mt-2 rounded-xl bg-[#FDECEC] px-4 py-3 text-sm leading-5 text-[#B3261E]">
                        {paymentOptions.message}
                      </p>
                    )}
                    {paymentOptions.status === 'ready' && cards.length === 0 && (
                      <p className="text-muted mt-2 text-sm leading-5">
                        저장된 카드가 없습니다. {TENANT.orgName} 결제관리에서 카드를 등록한 뒤 다시 시도하거나, 다른
                        결제수단을 골라 주세요.
                      </p>
                    )}
                    {cards.length > 0 && (
                      <div className="mt-2 space-y-2" role="radiogroup" aria-label="저장된 카드">
                        {cards.map(card => {
                          const active = selectedCardId === card.id
                          return (
                            <button
                              key={card.id}
                              type="button"
                              role="radio"
                              aria-checked={active}
                              onClick={() => {
                                setSelectedCardId(card.id)
                                setCardPassword('')
                              }}
                              className={`flex w-full cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors ${
                                active ? 'border-primary bg-blue-tint-2' : 'border-border bg-white hover:bg-bg'
                              }`}
                            >
                              <CreditCard size={16} className={active ? 'text-primary' : 'text-muted'} aria-hidden="true" />
                              <span className="min-w-0 flex-1">
                                <span className="text-text block font-medium">{card.cardNickname}</span>
                                <span className="text-muted block text-sm tabular-nums">{card.maskedCardNumber}</span>
                              </span>
                              {card.requiresPassword && (
                                <span className="text-muted shrink-0 text-sm">비밀번호 확인</span>
                              )}
                            </button>
                          )
                        })}
                      </div>
                    )}
                    {selectedCard?.requiresPassword && (
                      <div className="mt-3">
                        <label htmlFor="card-password" className="text-text text-sm font-semibold">
                          결제 확인 비밀번호 <span className="text-muted font-normal">(숫자 6자리 · 이 카드에 설정된 값)</span>
                        </label>
                        <input
                          id="card-password"
                          type="password"
                          inputMode="numeric"
                          autoComplete="off"
                          maxLength={6}
                          value={cardPassword}
                          onChange={event => setCardPassword(event.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder="••••••"
                          className={`${inputClass} mt-1.5 w-40 tracking-[0.3em]`}
                        />
                      </div>
                    )}
                    <p className="text-muted mt-3 text-sm leading-5">
                      주문 확정과 동시에 {TENANT.orgName} 결제창(빌키)으로 승인됩니다. 거절되면 주문은 남지 않습니다.
                    </p>
                  </div>
                )}

                {/* 포인트 — 잔액과 결제 후 잔액 */}
                {paymentMethod === 'POINT' && !payBlocked && (
                  <div className="mt-4" aria-label="포인트 잔액">
                    {optionsLoading && (
                      <p className="text-muted text-sm">포인트 잔액을 불러오는 중…</p>
                    )}
                    {paymentOptions.status === 'error' && (
                      <p role="alert" className="rounded-xl bg-[#FDECEC] px-4 py-3 text-sm leading-5 text-[#B3261E]">
                        {paymentOptions.message}
                      </p>
                    )}
                    {points && (
                      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                        <dt className="text-muted">{paysWithAffiliate ? '소속 회원 포인트' : '사용 가능 포인트'}</dt>
                        <dd className="text-text font-semibold tabular-nums">{won(points.balance)}P</dd>
                        <dt className="text-muted">이번 결제</dt>
                        <dd className="text-text tabular-nums">−{won(amounts.total)}P</dd>
                        <dt className="text-muted">결제 후 잔액</dt>
                        <dd className={`tabular-nums ${pointShortage > 0 ? 'text-[#B3261E] font-semibold' : 'text-text'}`}>
                          {pointShortage > 0 ? `${won(pointShortage)}P 부족` : `${won(points.balance - amounts.total)}P`}
                        </dd>
                      </dl>
                    )}
                    <p className="text-muted mt-3 text-sm leading-5">
                      보너스 → 충전 → 판매대금 순으로 차감됩니다. 취소하면 같은 순서로 돌아옵니다.
                    </p>
                    {chargesFirst && charge && (
                      <p className="bg-blue-tint text-muted-strong mt-3 rounded-xl px-4 py-3 text-sm leading-6">
                        {checkoutChargeNote(charge)} 충전한 금액이 {TENANT.orgName}에 예치되면 바로 주문이 접수됩니다.
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
            {effectiveRoute === 'DIRECT' && (
              <div className="mt-6 rounded-2xl bg-light-soft p-5">
                <p className="text-text text-sm font-semibold">결제 · {PAYMENT_METHOD_LABEL.TAX_INVOICE}</p>
                <p className="text-muted mt-2 text-sm leading-5">
                  납품 검수 후 공급사 {n}곳이 각각 세금계산서를 발행하고, 계좌로 후불 결제합니다.
                  카드·포인트 결제는 {TENANT.orgName}이 받는 안전결제에서만 고를 수 있습니다.
                </p>
              </div>
            )}

            {/* ── 배송지 — 칸마다 보이는 이름표, 칸을 떠나면(또는 확정을 누르면) 그 칸의 문제를 바로 밑에 ── */}
            <section aria-labelledby="ship-to-title" className="mt-6 rounded-2xl bg-light-soft p-5">
              <h2 id="ship-to-title" className="text-text text-sm font-semibold">
                배송지
              </h2>
              <p className="text-muted mt-1 text-xs leading-5">
                네 칸 모두 적어야 주문할 수 있습니다. 마지막에 적은 배송지가 미리 채워집니다.
              </p>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor={shipToInputId('name')} className="text-text block text-xs font-semibold">
                    받는 곳·받는 분 <span className="text-muted font-normal">(기관·부서와 받는 분 이름)</span>
                  </label>
                  <input
                    {...shipToInputProps('name')}
                    value={shipTo.name}
                    onChange={event => setField('name')(event.target.value)}
                    placeholder="예: ○○연구소 구매팀 홍길동"
                    maxLength={60}
                    autoComplete="organization"
                  />
                  {shipToError('name')}
                </div>
                <div>
                  <label htmlFor={shipToInputId('tel')} className="text-text block text-xs font-semibold">
                    연락처 <span className="text-muted font-normal">(배송 때 연락받을 번호)</span>
                  </label>
                  <input
                    {...shipToInputProps('tel')}
                    type="tel"
                    value={shipTo.tel ?? ''}
                    onChange={event => setField('tel')(event.target.value)}
                    placeholder="예: 010-1234-5678"
                    maxLength={20}
                    inputMode="tel"
                    autoComplete="tel"
                  />
                  {shipToError('tel')}
                </div>
              </div>
              <div className="mt-4 grid gap-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
                <div>
                  <label htmlFor={shipToInputId('zip')} className="text-text block text-xs font-semibold">
                    우편번호 <span className="text-muted font-normal">(5자리)</span>
                  </label>
                  <input
                    {...shipToInputProps('zip')}
                    value={shipTo.zip}
                    onChange={event => setField('zip')(event.target.value.replace(/\D/g, '').slice(0, 5))}
                    placeholder="숫자 5자리"
                    maxLength={5}
                    inputMode="numeric"
                    autoComplete="postal-code"
                  />
                  {shipToError('zip')}
                </div>
                <div>
                  <label htmlFor={shipToInputId('address')} className="text-text block text-xs font-semibold">
                    주소 <span className="text-muted font-normal">(층·호수까지)</span>
                  </label>
                  <input
                    {...shipToInputProps('address')}
                    value={shipTo.address}
                    onChange={event => setField('address')(event.target.value)}
                    placeholder="도로명 주소와 상세 주소"
                    maxLength={200}
                    autoComplete="street-address"
                  />
                  {shipToError('address')}
                </div>
              </div>
            </section>
          </div>

          {/* ── 요약 ── */}
          <aside className="rounded-2xl bg-light-soft p-6 lg:sticky lg:top-24">
            <p className="text-primary text-xs font-semibold">
              {ORDER_ROUTE_LABEL[effectiveRoute]} 주문
              {isCompany && ` · ${DEAL_TYPE_LABEL.CMARKET_AGENCY}`}
            </p>
            {viewerName && <p className="text-muted mt-1 text-xs">주문자 {viewerName}</p>}

            <ol className="divide-bg mt-4 divide-y divide-dashed rounded-xl bg-white px-4">
              {lines.map(line => (
                <li key={line.product.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p className="text-text truncate font-medium">{line.product.name}</p>
                    <p className="text-muted mt-0.5 break-words break-keep">
                      {!isCompany && line.offer.supplierName ? `${line.offer.supplierName} · ` : ''}
                      {won(customerUnitOf(line))}원 × {line.quantity} · {customerPriceNote(taxFreeOf(line))}
                    </p>
                  </div>
                  <strong className="text-text self-end font-semibold tabular-nums">
                    {won(customerUnitOf(line) * line.quantity)}원
                  </strong>
                </li>
              ))}
            </ol>

            <dl className="mt-4 space-y-2 text-sm">
              {[
                // 배송비는 부가세 포함으로 보인다 — 면세 줄만 있으면 배송비도 면세(`amountRows`, 대표 2026-12-19)
                ...amountRows(amounts, { shippingTaxFree: result.shippingTaxFree }).map(
                  row => [AMOUNT_ROW_LABEL[row.key], row.text],
                ),
                ['결제수단', PAYMENT_METHOD_LABEL[paymentMethod]],
                [
                  '계약 상대',
                  effectiveRoute === 'SAFE'
                    ? TENANT.safePaymentCounterpart
                    : [...new Set(result.groups.map(group => group.label))].join(', '),
                ],
                ['계산서', summary.invoice],
              ].map(([label, value]) => (
                <div key={label} className="flex items-start justify-between gap-3">
                  <dt className="text-muted shrink-0">{label}</dt>
                  <dd className="text-text text-right font-medium">{value}</dd>
                </div>
              ))}
            </dl>

            {/* 금액 이름은 «총 결제 금액» 하나 — 언제 결제되는지는 아래 글이 말한다 */}
            <div className="border-bg mt-4 flex items-end justify-between border-t border-dashed pt-4">
              <span className="text-text font-semibold">총 결제 금액</span>
              <strong className="text-primary text-2xl font-semibold tabular-nums">{won(amounts.total)}원</strong>
            </div>
            <p className="text-muted mt-1 text-right text-xs leading-5">부가세·배송비 포함</p>

            {needsLogin && (
              <p className="mt-4 rounded-xl bg-highlight-soft px-4 py-3 text-sm leading-6 text-highlight-strong">
                주문하려면 씨마켓 계정으로 로그인해 주세요.{' '}
                <Link href="/login?next=/shop/checkout" className="font-semibold underline underline-offset-2">
                  로그인하러 가기
                </Link>
              </p>
            )}
            {linkNotice && (
              <div
                role={linkNotice.tone === 'changed' ? 'alert' : 'status'}
                className={`mt-4 rounded-xl px-4 py-3 text-sm leading-5 ${
                  linkNotice.tone === 'changed' ? 'bg-[#FDECEC] text-[#B3261E]' : 'bg-blue-tint text-muted-strong'
                }`}
              >
                {linkNotice.tone === 'changed' && <p className="font-semibold">인터넷 판매가가 바뀌어 단가를 새 가격으로 고쳤어요</p>}
                <ul className="mt-1 space-y-0.5">
                  {linkNotice.lines.map(line => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
                {linkNotice.tone === 'changed' && <p className="mt-1">바뀐 금액을 확인하고 다시 주문해 주세요.</p>}
              </div>
            )}
            {orderError && (
              <p role="alert" className="mt-4 rounded-xl bg-[#FDECEC] px-4 py-3 text-sm leading-5 text-[#B3261E]">
                {orderError}
              </p>
            )}

            <button
              ref={orderButtonRef}
              type="button"
              onClick={handleOrder}
              disabled={isPlacing || !cardReady || payBlocked}
              className="bg-primary hover:bg-primary-dark mt-5 w-full cursor-pointer rounded-full px-6 py-4 text-sm font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
            >
              {orderButtonLabel}
            </button>
            {paymentMethod === 'CARD' && !cardReady && !isPlacing && !payBlocked && (
              <p className="text-muted mt-2 text-center text-sm">
                {selectedCard ? '결제 확인 비밀번호 6자리를 입력해 주세요.' : '결제할 카드를 골라 주세요.'}
              </p>
            )}
            <Link
              href="/shop/cart"
              className="text-muted-strong hover:bg-bg mt-2 block w-full rounded-full px-6 py-3 text-center text-sm font-semibold transition-colors"
            >
              장바구니로
            </Link>
            <p className="text-muted mt-3 text-sm leading-5">
              {prepaid
                ? `주문 확정과 동시에 ${TENANT.orgName}에 결제됩니다. 공급사가 수락하기 전에는 취소할 수 있고, 취소하면 전액 되돌아옵니다.`
                : '후불이므로 지금 결제되지 않습니다. 납품 검수 후 청구서가 발행됩니다.'}
            </p>
            {/* 이용약관 제4조(몰의 주문·결제·취소·반품엔 이 약관)·제20조(개인정보)를 옮긴 말. «주문하면 약관에 동의한 것으로 본다»
              * 는 조항은 약관에 없어 적지 않는다. 새 창으로 열어 적던 배송지가 날아가지 않게 한다. */}
            <div className="border-bg mt-3 border-t border-dashed pt-3 text-xs leading-5">
              <p className="text-muted">주문·결제·취소·반품에는 {TENANT.shopName} 이용약관이 적용됩니다.</p>
              <div className="flex flex-wrap gap-x-4">
                <Link
                  href="/terms"
                  target="_blank"
                  className="text-muted-strong hover:text-primary inline-flex min-h-11 items-center font-semibold underline underline-offset-2 sm:min-h-8"
                >
                  이용약관 보기<span className="sr-only"> 새 창으로 열기</span>
                </Link>
                <Link
                  href="/privacy"
                  target="_blank"
                  className="text-muted-strong hover:text-primary inline-flex min-h-11 items-center font-semibold underline underline-offset-2 sm:min-h-8"
                >
                  개인정보처리방침<span className="sr-only"> 새 창으로 열기</span>
                </Link>
              </div>
            </div>
          </aside>
        </div>
      </div>

      {chargeOpen && paymentOptions.status === 'ready' && (
        <PointChargeDialog
          orderTotal={amounts.total}
          options={paymentOptions.data}
          paysWithAffiliate={paysWithAffiliate}
          registerUrl={cardRegisterUrl}
          chargeKeyRef={chargeKeyRef}
          onRefresh={loadPaymentOptions}
          onCharged={receipt =>
            setPaymentOptions(current =>
              current.status === 'ready'
                ? {
                    status: 'ready',
                    data: { ...current.data, points: { ...current.data.points, balance: receipt.balance } },
                  }
                : current,
            )
          }
          onOrder={orderAfterCharge}
          onLoginRequired={() => setNeedsLogin(true)}
          onClose={() => {
            setChargeOpen(false)
            // 창이 뜰 때 주문 단추가 «접수 중» 으로 잠겨 있어 브라우저가 초점을 돌려줄 곳을 잃는다.
            orderButtonRef.current?.focus()
          }}
        />
      )}
    </main>
  )
}
