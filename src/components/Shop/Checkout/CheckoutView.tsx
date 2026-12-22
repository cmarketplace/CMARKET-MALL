'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { CreditCard, FileText } from 'lucide-react'

import { useShop } from '@/app/providers/ShopProvider'
import ShopNav from '@/components/Shop/ShopNav'
import { useCartCombination } from '@/components/Shop/Cart/useCartCombination'
import { TENANT } from '@/config/tenant'
import {
  amountRows,
  calculateCartAmounts,
  customerPriceNote,
  customerUnitPrice,
  type AmountRowKey,
} from '@/lib/cart-amounts'
import { directContracts, sumContractAmounts } from '@/lib/direct-contracts'
import { supplierKey, supplierLabel } from '@/lib/offer-pricing'
import {
  allowedPaymentMethods,
  DEAL_TYPE_LABEL,
  isPrepaid,
  ORDER_ROUTE_LABEL,
  orderRouteFor,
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
  newOrderKey,
  placeOrder,
  toOrderLine,
} from '@/lib/place-order'
import { isQuoteValid, quoteMatchesLines, QUOTE_UNUSABLE_CODE } from '@/lib/quote-types'
import { SHIP_TO_FIELDS, shipToFieldProblems, type ShipToField } from '@/lib/ship-to'
import { rememberPlacedOrder } from '@/lib/placed-orders'
import {
  forgetOrderKey,
  markOrderOutcome,
  markOrderPlaced,
  orderCartFingerprint,
  orderRetryNotice,
  parseOrderRetry,
  peekOrderRetry,
  subscribeOrderRetry,
  takeOrderKey,
} from '@/lib/order-retry-key'
import { activeQuoteStoreFor, shipToStoreFor } from '@/lib/remembered'

/** 서버 렌더에는 sessionStorage 가 없다 — 재시도 알림은 브라우저에서만 그린다. */
const noRetryOnServer = () => null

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
 * 주문 확정 — 계약 상대와 금액을 보여 주고, 기업이면 결제수단까지 고른다.
 *
 * 경로는 고르지 않는다 — 고객 유형이 정한다(`orderRouteFor`, 대표 2026-12-16 «발주기관은 업체와 직접 계약만»).
 * 결제수단은 `allowedPaymentMethods`(세모 서버 규칙의 사본)가 거른다:
 *   발주기관  공급사 직접 구매 · 세금계산서 후불만. 공급사마다 계약·계산서가 따로 서고(공급사별 금액을 보인다),
 *            지금 내는 돈은 없다. 직접 계약할 상대가 없는 품목(실명 없음·직접 구매를 받지 않는 업체)이 섞이면
 *            주문을 막고 그 품목을 알린다.
 *   공급기업  경로 선택 없음(안전결제 고정) · 카드·포인트 선불만 · 업체 조합 없음 —
 *            세모가 최저가 공급사로 확정하고 «씨마켓 구매대행» 으로 남긴다. 씨마켓 직원 계정도
 *            여기다(2026-09-16) — 소속 회원의 카드·포인트로 결제한다.
 *
 * 카드·포인트는 **주문 등록과 같은 요청에서** 씨마켓이 승인한다. 거절되면 주문은 남지 않고
 * 세모가 보낸 사유(카드 거절·잔액 부족·연동 미설정)가 그대로 이 화면에 뜬다.
 */
export default function CheckoutView({
  viewerName,
  customerType,
  paysWithAffiliate,
  payerBlockedMessage,
}: CheckoutViewProps) {
  const router = useRouter()
  const isCompany = customerType === 'COMPANY'
  // 공급기업은 장바구니에 남은 조합 방식·고른 업체를 쓰지 않는다 — 세모가 결제할 최저가 조합으로 그린다.
  const { cartItems, result } = useCartCombination({ lowestOnly: isCompany })
  // 배송지·견적서는 장바구니와 같은 사람의 것만 읽는다 — 같은 PC 의 다음 사람에게 앞사람 주소가 채워지지 않게
  const { cartOwner } = useShop()
  const shipToStore = shipToStoreFor(cartOwner)
  const quoteStore = activeQuoteStoreFor(cartOwner)
  const shipTo = useSyncExternalStore(shipToStore.subscribe, shipToStore.getSnapshot, shipToStore.getServerSnapshot)
  const activeQuote = useSyncExternalStore(quoteStore.subscribe, quoteStore.getSnapshot, quoteStore.getServerSnapshot)

  const [chosenMethod, setChosenMethod] = useState<PaymentMethod | null>(null)
  const [paymentOptions, setPaymentOptions] = useState<PaymentOptionsState>({ status: 'idle' })
  const [selectedCardId, setSelectedCardId] = useState<number | null>(null)
  const [cardPassword, setCardPassword] = useState('')
  const [isPlacing, setIsPlacing] = useState(false)
  const [orderError, setOrderError] = useState<string | null>(null)
  const [needsLogin, setNeedsLogin] = useState(false)
  /**
   * 재시도 키 — 실패해서 다시 누를 때 **같은 키**를 보내야 주문·결제가 한 건만 생긴다. 키는 장바구니 지문
   * (품목·업체·수량·결제 방법)과 함께 이 탭에 남는다(`order-retry-key.ts`). 시간 초과 뒤 새로고침·화면 이동을 해도
   * 같은 장바구니면 같은 키가 나가고, 장바구니가 다르면 새 키다. 지난 주문의 결과를 모르면 이 화면이 알림을 띄운다.
   */
  const orderRetry = parseOrderRetry(useSyncExternalStore(subscribeOrderRetry, peekOrderRetry, noRetryOnServer))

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

  const wholeOrderAmounts = calculateCartAmounts(
    lines.map(line => ({
      unitPrice: unitPriceOf(line),
      unitGrossPrice: grossOf(line),
      taxFree: taxFreeOf(line),
      quantity: line.quantity,
    })),
    { shippingParts: result.shippingParts },
  )

  // 경로는 고객 유형이 정한다 — 발주기관은 공급사 직접 구매, 기업은 씨마켓 안전결제(대표 2026-12-16).
  const effectiveRoute: OrderRoute = orderRouteFor(customerType)
  // 직접 계약할 상대가 없는 품목 — 업체 실명이 없거나(미제공) 직접 구매를 받지 않는 업체(«링크로 사기» 상품 등).
  // 발주기관에게는 다른 경로가 없으므로 섞이면 주문을 받을 수 없다.
  const directBlockers = isCompany ? [] : lines.filter(line => !line.offer.directPurchase || !line.offer.supplierId)
  // 공급사마다 따로 서는 계약의 금액(부가세·배송비 포함) — 세모가 공급사별 계약을 세우는 규칙과 같다(`direct-contracts.ts`).
  // 견적서로 잠근 줄은 견적 단가로 셈한다(요약 금액과 같은 줄).
  const contracts = isCompany
    ? []
    : directContracts(
        lines.map(line => ({
          supplierKey: supplierKey(line.offer),
          label: supplierLabel(line.offer),
          unitPrice: unitPriceOf(line),
          unitGrossPrice: grossOf(line),
          taxFree: taxFreeOf(line),
          quantity: line.quantity,
        })),
        result.groups,
      )
  // 발주기관이 내는 돈은 업체별 계산서의 합이다 — 총 결제 금액·금액 줄도 업체별 계약 금액의 합으로 보인다(대표 2026-12-21).
  // 업체마다 부가세를 따로 사사오입하므로 한 번에 셈한 값과 몇 원 다를 수 있다. 기업은 씨마켓 한 곳이라 한 번에 셈한 값이다.
  // 직접 계약할 수 없는 업체(막힌 품목의 업체)는 계약이 서지 않으므로 합에서 빼고 그 줄에는 값을 보이지 않는다(대표 2026-12-22).
  const blockedSuppliers = new Set(directBlockers.map(line => supplierKey(line.offer)))
  const amounts = isCompany
    ? wholeOrderAmounts
    : sumContractAmounts(contracts.filter(contract => !blockedSuppliers.has(contract.supplierKey)))

  // 고를 수 있는 결제수단은 고객 유형 × 경로가 정한다. 경로를 바꿔 지금 고른 수단이 사라지면 첫 번째로.
  const methods = allowedPaymentMethods(customerType, effectiveRoute)
  const paymentMethod: PaymentMethod =
    chosenMethod && methods.includes(chosenMethod) ? chosenMethod : methods[0]
  const prepaid = isPrepaid(paymentMethod)
  const summary = routeSummary(effectiveRoute, n, paymentMethod)
  const cartFingerprint = orderCartFingerprint(
    lines.map(line => ({ itemId: line.product.id, offerId: line.offer.offerId, quantity: line.quantity })),
    `${effectiveRoute}:${paymentMethod}`,
  )
  const retryNotice = orderRetryNotice(orderRetry, cartFingerprint, isPlacing)
  /** 지난 주문의 결과를 모르고 장바구니도 그때와 같다 — 단추가 «다시 확인» 이 된다(같은 키라 두 번 서지 않는다). */
  const isRecheck = retryNotice?.kind === 'unknown' && retryNotice.sameCart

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
    shipToStore.set({ ...shipTo, [field]: field === 'tel' ? value || null : value })

  const handleOrder = async () => {
    if (lines.length === 0 || isPlacing || !cardReady || payBlocked || directBlockers.length > 0) return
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

    const orderKey = takeOrderKey(cartFingerprint, newOrderKey)

    try {
      const order = await placeOrder({
        shipTo,
        items: lines.map(toOrderLine),
        clientOrderKey: orderKey,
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
      // 키는 주문 완료 화면이 이 품목을 장바구니에서 뺄 때 지운다 — 그 화면이 열리기 전에 다시 눌러도 같은 주문이다.
      markOrderPlaced(orderKey, order.orderNo)
      quoteStore.set(null)
      router.push(`/shop/order-complete?orderNo=${encodeURIComponent(order.orderNo)}`)
    } catch (error) {
      setIsPlacing(false)
      if (error instanceof LoginRequiredError) {
        // 몰 서버가 세모에 보내기 전에 막았다 — 주문은 서지 않았다. 키는 예전처럼 그대로 둔다.
        markOrderOutcome(orderKey, 'rejected')
        setNeedsLogin(true)
        return
      }
      // 확정된 거절(4xx: 카드 거절·잔액 부족·규칙 위반)만 새 주문 키로 간다 — 세모가 그 주문을 접었다
      // (같은 키는 «이미 취소된 주문 키» 로 거절된다). 시간 초과·연결 끊김·5xx 는 결제가 이미 됐거나
      // 진행 중일 수 있어 **같은 키를 유지**한다. 여기서 키를 버리면 다시 누를 때 새 주문이 서서 같은
      // 카드가 한 번 더 승인됐다(2026-09-16 검수).
      const definitive = error instanceof OrderSubmitError && error.isDefinitive
      if (definitive) {
        forgetOrderKey(orderKey)
      } else {
        // 결과 모름 — 아래 알림이 같은 키로 다시 확인하게 한다(새로고침해도 남는다).
        markOrderOutcome(orderKey, 'unknown')
      }
      // 견적서가 만료됐거나 세모에 없으면(배포 전 몰 원장에서 받은 번호 등) 내려놓는다 — 들고 있으면
      // 다시 눌러도 같은 이유로 계속 막힌다.
      if (error instanceof OrderSubmitError && error.code === QUOTE_UNUSABLE_CODE) {
        quoteStore.set(null)
      }
      // 결과 모름은 아래 «지난 주문의 결과» 알림이 말한다 — 같은 말을 두 번 띄우지 않는다. 503 은 세모 문구
      // (결제 처리 중·연동 미설정)가 담당자에게 필요해서 그대로 함께 보인다.
      setOrderError(error instanceof OrderSubmitError && (definitive || error.status === 503) ? error.message : null)
    }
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

  const orderButtonLabel = isPlacing
    ? prepaid
      ? '결제하고 주문을 접수하는 중…'
      : '주문을 접수하는 중…'
    : isRecheck
      ? '주문 결과 다시 확인하기'
      : effectiveRoute === 'DIRECT'
      ? `공급사 ${n}곳에 발주 확정`
      : paymentMethod === 'CARD'
        ? '카드로 결제하고 주문 확정'
        : paymentMethod === 'POINT'
          ? '포인트로 결제하고 주문 확정'
          : '안전결제(후불)로 주문 확정'

  return (
    <main className="min-h-screen bg-white">
      <ShopNav showBack />

      <div className="container-shop py-10 lg:py-14">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h1 className="text-text text-xl font-semibold tracking-[-0.03rem]">{isCompany ? '주문 방법 선택' : '주문 확정'}</h1>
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
                  {TENANT.safePaymentCounterpart} 한 곳이고, 공급사는 {TENANT.orgName}이 정합니다(업체 선택 없음). 결제는
                  카드 또는 {TENANT.orgName} 포인트 선불이며 후불은 고를 수 없습니다.
                  {paysWithAffiliate && ' 카드·포인트는 소속 회원의 것으로 결제됩니다.'}
                </p>
                <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                  {[
                    ['계약 상대', summary.counterpart],
                    ['세금계산서', summary.invoice],
                    ['결제', '주문 시 카드 또는 포인트로 선불'],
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

            {/* ── 발주기관: 공급사마다 따로 서는 계약 — 고를 경로가 없다(대표 2026-12-16) ── */}
            {!isCompany && (
              <section
                aria-labelledby="direct-contracts-title"
                className="border-primary bg-blue-tint rounded-2xl border p-5"
              >
                <p className="text-primary text-xs font-semibold">
                  {ORDER_ROUTE_LABEL.DIRECT} · {PAYMENT_METHOD_LABEL.TAX_INVOICE}
                </p>
                <h2 id="direct-contracts-title" className="text-text mt-1 text-base font-semibold">
                  {n > 1 ? `공급사 ${n}곳과 직접 계약합니다` : '공급사와 직접 계약합니다'}
                </h2>
                <p className="text-muted mt-2 text-sm leading-5 break-keep">
                  {n > 1
                    ? `업체 ${n}곳과 각각 계약하고, 계산서도 업체마다 받습니다.`
                    : '업체와 직접 계약하고, 계산서도 그 업체에게서 받습니다.'}{' '}
                  교환·반품도 그 업체와 직접 처리합니다.
                </p>

                <ul aria-label="공급사별 계약 금액" className="divide-bg mt-4 divide-y rounded-xl bg-white px-4">
                  {contracts.map(contract => (
                    <li
                      key={contract.supplierKey}
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 py-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="text-text font-medium break-keep wrap-anywhere">{contract.label}</p>
                        <p className="text-muted mt-0.5 text-xs leading-5 break-keep">
                          {contract.lineCount}품목 ·{' '}
                          {blockedSuppliers.has(contract.supplierKey) ? (
                            <span className="font-semibold text-[#B3261E]">직접 계약 불가</span>
                          ) : (
                            <>
                              배송비 {contract.shippingPayable > 0 ? `${won(contract.shippingPayable)}원` : '무료'}
                              {contract.shipmentCount > 1 && ` (${contract.shipmentCount}건)`} · 계산서 1장
                            </>
                          )}
                        </p>
                      </div>
                      {blockedSuppliers.has(contract.supplierKey) ? (
                        <span className="text-muted-strong text-sm font-semibold">계약 불가</span>
                      ) : (
                        <strong className="text-text font-semibold tabular-nums">{won(contract.amounts.total)}원</strong>
                      )}
                    </li>
                  ))}
                </ul>
                <p className="text-muted mt-2 text-right text-xs leading-5">
                  업체별 금액(부가세·배송비 포함)을 더한 값이 총 결제 금액입니다
                </p>

                <div className="mt-4 rounded-xl bg-white px-4 py-3">
                  <p className="text-text text-sm font-semibold">지금 내는 돈은 없습니다</p>
                  <p className="text-muted mt-1 text-sm leading-5 break-keep">
                    납품 검수 뒤 {n > 1 ? `업체 ${n}곳이 각각` : '업체가'} 세금계산서를 보내면, 그 업체 계좌로
                    냅니다.
                  </p>
                </div>

                {directBlockers.length > 0 && (
                  <div
                    role="alert"
                    className="mt-4 rounded-xl bg-[#FDECEC] px-4 py-3 text-sm leading-5 text-[#B3261E]"
                  >
                    <p className="font-semibold">업체와 직접 계약할 수 없는 상품이 있어 주문할 수 없습니다</p>
                    <ul className="mt-1 list-disc pl-5">
                      {directBlockers.map(line => (
                        <li key={line.product.id} className="break-keep wrap-anywhere">
                          {line.product.name}
                        </li>
                      ))}
                    </ul>
                    <p className="mt-1">장바구니에서 이 상품을 빼고 주문해 주세요.</p>
                  </div>
                )}
              </section>
            )}

            {/* ── 결제 수단 (안전결제) ── */}
            {effectiveRoute === 'SAFE' && (
              <div className="mt-6 rounded-2xl bg-light-soft p-5">
                <p className="text-text text-sm font-semibold">결제 수단</p>
                <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="결제 수단">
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
                  </div>
                )}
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
                      {/* 발주기관이 직접 계약할 수 없는 줄은 값을 보이지 않는다(대표 2026-12-22) */}
                      {directBlockers.includes(line)
                        ? `${line.quantity}개 · 직접 계약 업체 없음`
                        : `${won(customerUnitOf(line))}원 × ${line.quantity} · ${customerPriceNote(taxFreeOf(line))}`}
                    </p>
                  </div>
                  <strong className="text-text self-end font-semibold tabular-nums">
                    {directBlockers.includes(line) ? '—' : `${won(customerUnitOf(line) * line.quantity)}원`}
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
            <p className="text-muted mt-1 text-right text-xs leading-5">
              부가세·배송비 포함{!isCompany && ' · 지금 내는 돈은 없습니다'}
            </p>

            {needsLogin && (
              <p className="mt-4 rounded-xl bg-highlight-soft px-4 py-3 text-sm leading-6 text-highlight-strong">
                주문하려면 씨마켓 계정으로 로그인해 주세요.{' '}
                <Link href="/login?next=/shop/checkout" className="font-semibold underline underline-offset-2">
                  로그인하러 가기
                </Link>
              </p>
            )}
            {/* 지난 주문의 결과를 모른다 · 섰는데 완료 화면이 아직 안 열렸다 — 같은 키로 다시 확인하는 길(`order-retry-key.ts`) */}
            {retryNotice?.kind === 'unknown' && (
              <div role="status" className="bg-highlight-soft text-text mt-4 rounded-xl px-4 py-3 text-sm leading-6">
                <p className="font-semibold">지난 주문의 결과를 아직 확인하지 못했습니다</p>
                <p className="text-muted-strong mt-1">
                  {retryNotice.sameCart
                    ? '주문 내역에서 주문이 들어갔는지 먼저 확인해 주세요. 없으면 «주문 결과 다시 확인하기» 를 누르세요 — 이미 들어간 주문이면 그 주문으로 이어지고, 두 번 결제되지 않습니다.'
                    : '장바구니(품목·업체·수량·결제 방법)가 그때와 달라 이번에는 새 주문으로 접수됩니다. 먼저 주문 내역에서 지난 주문이 들어갔는지 확인해 주세요.'}
                </p>
                {retryNotice.sameCart && paymentMethod === 'CARD' && (
                  <p className="text-muted-strong mt-1">카드 비밀번호는 저장하지 않으니 다시 입력해 주세요.</p>
                )}
                <Link
                  href="/shop/orders"
                  className="text-primary mt-1 inline-flex min-h-9 items-center font-semibold underline underline-offset-4"
                >
                  주문 내역 보기
                </Link>
              </div>
            )}
            {retryNotice?.kind === 'placed' && (
              <div role="status" className="bg-highlight-soft text-text mt-4 rounded-xl px-4 py-3 text-sm leading-6">
                <p className="font-semibold">
                  방금 낸 주문(<span className="font-mono select-all">{retryNotice.orderNo}</span>)이 접수되었습니다
                </p>
                <p className="text-muted-strong mt-1">다시 주문하지 말고 주문 완료 화면에서 확인해 주세요.</p>
                <Link
                  href={`/shop/order-complete?orderNo=${encodeURIComponent(retryNotice.orderNo)}`}
                  className="text-primary mt-1 inline-flex min-h-9 items-center font-semibold underline underline-offset-4"
                >
                  주문 확인하기
                </Link>
              </div>
            )}
            {orderError && (
              <p role="alert" className="mt-4 rounded-xl bg-[#FDECEC] px-4 py-3 text-sm leading-5 text-[#B3261E]">
                {orderError}
              </p>
            )}

            <button
              type="button"
              onClick={handleOrder}
              disabled={isPlacing || !cardReady || payBlocked || directBlockers.length > 0}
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
                : '후불이므로 지금 결제되지 않습니다. 납품 검수 뒤 업체마다 세금계산서를 보내면 그 업체 계좌로 냅니다.'}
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
    </main>
  )
}
