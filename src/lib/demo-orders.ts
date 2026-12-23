import type {
  CustomerType,
  DeclinedPart,
  OrderItem,
  OrderRoute,
  OrderShipment,
  OrderStatus,
  PartChange,
  PaymentMethod,
  StorefrontOrder,
  SupplierAccount,
  SupplierPart,
} from '@/lib/order-types'

/**
 * 데모 주문 — **세모 키 없는 로컬 데모(SHOP_DEMO_MEMBER)에서만** 스텁 원장에 한 번 넣는 예시 주문(`order-parts-stub.ts`).
 *
 * 세모가 업체 몫(data-47)을 아직 내보내지 않아, 몫·송장·대금 단계를 눌러 볼 주문이 데모에 있어야 한다. 모양은 세모
 * `supplierParts` 계약 그대로이고, 금액은 몫마다 «공급가액 + 부가세 10% + 배송비(부가세 포함)» 로 맞춰 주문 합계와 같다
 * (시험: `order-parts.test.mjs`). 날짜·번호는 고정이다 — 다시 띄워도 같은 화면이 나온다.
 *
 * 업체 이름·계좌는 지어낸 예시다(예금주에 «예시» 를 붙인다). 실제 주문·결제는 없다.
 */

interface DemoLine {
  itemId: string
  name: string
  spec: string | null
  unit: string | null
  quantity: number
  unitPrice: number
}

interface DemoShipment {
  courierName: string
  courierCode: string
  trackingNo: string
  status: string
  shippedAt: string
  deliveredAt?: string
}

interface DemoPart {
  supplier: string
  status: SupplierPart['status']
  lines: DemoLine[]
  /** 배송비(부가세 포함). 무료면 0 */
  shipping: number
  deliveredAt?: string
  confirmedAt?: string
  shipments?: DemoShipment[]
  contract?: boolean
  /** 직접 구매 대금 — 규칙: NOT_DUE →(구매확정)→ DUE → SENT → RECEIVED. 거절·취소된 몫은 없음(세모가 null) */
  payment?: {
    state: string
    /** 반품이 끝나 보낼 금액에서 빠진 몫(부가세 포함). 없으면 0 */
    returned?: number
    sentAt?: string
    payerName?: string
    receivedAt?: string
    account: SupplierAccount | null
  }
  declined?: { reason: string; declinedAt: string; refundStatus: DeclinedPart['refundStatus'] }
  /** 업체가 거절해 확정을 기다린다(세모 #2247) — PENDING 몫에만. 손님이 «취소 확정» 을 누르면 `declined` 처럼 빠진다. */
  declineRequest?: { reason: string; requestedAt: string; dueAt: string }
  /** 씨마켓 관리자의 대체 제안(세모 #2250) — 손님이 «동의»·«거절» 을 누른다. */
  change?: Omit<PartChange, 'changeId' | 'amountBefore'>
}

interface DemoOrder {
  orderNo: string
  createdAt: string
  status: OrderStatus
  route: OrderRoute
  paymentMethod: PaymentMethod
  parts: DemoPart[]
}

const LINE = {
  a4: { itemId: 'st-a4-80', name: '더블에이 A4 복사용지 80g 2,500매 (5권)', spec: 'A4 · 80g/㎡', unit: '박스' },
  toner: { itemId: 'st-toner-d111s', name: '삼성 정품 토너 MLT-D111S 검정', spec: '1,000매', unit: '개' },
  pen: { itemId: 'st-monami-153', name: '모나미 153 볼펜 검정 0.7mm 12자루', spec: '0.7mm · 검정', unit: '다스' },
  postit: { itemId: 'st-postit-654', name: '포스트잇 654 노랑 76×76mm 12패드', spec: '76×76mm · 100매×12', unit: '팩' },
  tissue: { itemId: 'st-kleenex-180', name: '크리넥스 미용티슈 180매 × 6입', spec: '180매 × 6', unit: '팩' },
  cup: { itemId: 'st-papercup-65', name: '종이컵 6.5oz 1,000개', spec: '6.5oz · 50개×20줄', unit: '박스' },
  glove: { itemId: 'st-nitrile-m', name: '니트릴 장갑 M 100매', spec: 'M · 파우더프리', unit: '박스' },
  mask: { itemId: 'st-kf94-50', name: 'KF94 마스크 대형 50매 (개별포장)', spec: 'KF94 · 대형 · 개별포장', unit: '박스' },
  nut: { itemId: 'st-gift-nut-30', name: '추석 선물세트 · 견과 5종 (30인 단체)', spec: '견과 5종 각 200g', unit: '세트' },
  hangwa: { itemId: 'st-gift-hangwa', name: '한과 선물세트 프리미엄 (유과·약과·정과)', spec: '1.2kg · 3단', unit: '세트' },
  beaker: { itemId: 'st-beaker-500', name: '파이렉스 비커 500mL (눈금)', spec: '500mL · 저형', unit: '개' },
  ethanol: { itemId: 'st-ethanol-95', name: '에탄올 95% 시약급 4L', spec: '95% · 4L', unit: '병' },
} as const

const line = (key: keyof typeof LINE, quantity: number, unitPrice: number): DemoLine => ({ ...LINE[key], quantity, unitPrice })

const account = (bankName: string, accountNumber: string, holder: string): SupplierAccount => ({
  bankName,
  accountNumber,
  holder: `${holder} (예시)`,
})

/** 발주기관(직접 구매) 예시 — 업체 둘 이상인 주문을 단계마다 하나씩. */
const INSTITUTION_ORDERS: DemoOrder[] = [
  {
    // 대체 제안 두 가지 — 같은 품목을 다른 업체가(금액 오름) · 다른 품목으로(금액 내림)
    orderNo: 'CPM202612220009',
    createdAt: '2026-12-22T00:20:00.000Z',
    status: 'MATCHED',
    route: 'DIRECT',
    paymentMethod: 'TAX_INVOICE',
    parts: [
      {
        supplier: '한빛오피스(주)',
        status: 'ACCEPTED',
        lines: [line('a4', 2, 24_500)],
        shipping: 0,
        shipments: [],
        contract: true,
        payment: { state: 'NOT_DUE', account: account('신한은행', '140-012-345678', '한빛오피스(주)') },
      },
      {
        supplier: '그린위생',
        status: 'PENDING',
        lines: [line('glove', 10, 8_400)],
        shipping: 3_000,
        payment: { state: 'NOT_DUE', account: null },
        declineRequest: {
          reason: '이번 달 재고가 없습니다.',
          requestedAt: '2026-12-22T01:10:00.000Z',
          dueAt: '2026-12-23T15:00:00.000Z',
        },
        change: {
          kind: 'SUPPLIER',
          toSupplierName: '서울MRO',
          lines: [{ name: LINE.glove.name, spec: LINE.glove.spec, unit: LINE.glove.unit, quantity: 10 }],
          amountAfter: 100_900,
          reason: '원래 업체에 재고가 없어 같은 상품을 바로 보낼 수 있는 업체로 바꿔 드리려 합니다.',
          respondDueAt: '2026-12-23T15:00:00.000Z',
        },
      },
      {
        supplier: '대한문구유통',
        status: 'PENDING',
        lines: [line('pen', 10, 3_300)],
        shipping: 0,
        payment: { state: 'NOT_DUE', account: null },
        change: {
          kind: 'PRODUCT',
          toSupplierName: '대한문구유통',
          lines: [{ name: '모나미 153 볼펜 검정 1.0mm 12자루', spec: '1.0mm · 검정', unit: '다스', quantity: 10 }],
          amountAfter: 34_100,
          reason: '0.7mm 가 품절되어 1.0mm 로 보내 드리려 합니다.',
          respondDueAt: '2026-12-23T15:00:00.000Z',
        },
      },
    ],
  },
  {
    // 업체 한 곳이 거절해 확정 대기(12-22 화 10:30 거절 → 23일 수 밤 12시 기한) → «업체 거절 확인» · «취소 확정»
    orderNo: 'CPM202612220007',
    createdAt: '2026-12-22T00:40:00.000Z',
    status: 'MATCHED',
    route: 'DIRECT',
    paymentMethod: 'TAX_INVOICE',
    parts: [
      {
        supplier: '한빛오피스(주)',
        status: 'ACCEPTED',
        lines: [line('a4', 2, 24_500)],
        shipping: 0,
        shipments: [],
        contract: true,
        payment: { state: 'NOT_DUE', account: account('신한은행', '140-012-345678', '한빛오피스(주)') },
      },
      {
        supplier: '대한문구유통',
        status: 'PENDING',
        lines: [line('postit', 5, 9_800), line('pen', 4, 3_300)],
        shipping: 3_000,
        payment: { state: 'NOT_DUE', account: null },
        declineRequest: {
          reason: '이번 주 재고가 모자라 납기를 맞추기 어렵습니다.',
          requestedAt: '2026-12-22T01:30:00.000Z',
          dueAt: '2026-12-23T15:00:00.000Z',
        },
      },
    ],
  },
  {
    // 수락·배송 중 + 수락 대기 + 거절 한 곳
    orderNo: 'CPM202612180001',
    createdAt: '2026-12-18T01:20:00.000Z',
    status: 'SHIPPING',
    route: 'DIRECT',
    paymentMethod: 'TAX_INVOICE',
    parts: [
      {
        supplier: '한빛오피스(주)',
        status: 'ACCEPTED',
        lines: [line('a4', 4, 24_500), line('toner', 2, 62_000)],
        shipping: 0,
        shipments: [
          { courierName: 'CJ대한통운', courierCode: 'CJ', trackingNo: '601234567890', status: 'IN_TRANSIT', shippedAt: '2026-12-19T06:00:00.000Z' },
          { courierName: '한진택배', courierCode: 'HANJIN', trackingNo: '420711883021', status: 'SHIPPED', shippedAt: '2026-12-20T07:30:00.000Z' },
        ],
        contract: true,
        payment: { state: 'NOT_DUE', account: account('신한은행', '140-012-345678', '한빛오피스(주)') },
      },
      {
        supplier: '대한문구유통',
        status: 'PENDING',
        lines: [line('pen', 10, 3_300)],
        shipping: 3_000,
        payment: { state: 'NOT_DUE', account: null },
      },
      {
        supplier: '그린위생',
        status: 'DECLINED',
        lines: [line('glove', 10, 8_400)],
        shipping: 0,
        declined: { reason: '재고가 없어 이번 달 안에 보내기 어렵습니다.', declinedAt: '2026-12-18T05:10:00.000Z', refundStatus: 'NOT_CHARGED' },
      },
    ],
  },
  {
    // 도착 → 구매확정 단추 + 확정 끝나 대금 보낼 차례(계좌 있음)
    orderNo: 'CPM202612120002',
    createdAt: '2026-12-12T02:05:00.000Z',
    status: 'DELIVERED',
    route: 'DIRECT',
    paymentMethod: 'TAX_INVOICE',
    parts: [
      {
        supplier: '한빛오피스(주)',
        status: 'ACCEPTED',
        lines: [line('cup', 3, 21_000), line('tissue', 4, 8_900)],
        shipping: 3_000,
        deliveredAt: '2026-12-20T04:00:00.000Z',
        shipments: [
          {
            courierName: 'CJ대한통운',
            courierCode: 'CJ',
            trackingNo: '601298765432',
            status: 'DELIVERED',
            shippedAt: '2026-12-18T06:00:00.000Z',
            deliveredAt: '2026-12-20T04:00:00.000Z',
          },
        ],
        contract: true,
        payment: { state: 'NOT_DUE', account: account('신한은행', '140-012-345678', '한빛오피스(주)') },
      },
      {
        supplier: '그린위생',
        status: 'ACCEPTED',
        lines: [line('mask', 10, 14_000)],
        shipping: 0,
        deliveredAt: '2026-12-17T03:00:00.000Z',
        confirmedAt: '2026-12-19T00:30:00.000Z',
        shipments: [
          {
            courierName: '롯데택배',
            courierCode: 'LOTTE',
            trackingNo: '255501234567',
            status: 'DELIVERED',
            shippedAt: '2026-12-15T08:00:00.000Z',
            deliveredAt: '2026-12-17T03:00:00.000Z',
          },
        ],
        contract: true,
        // 한 상자는 반품이 끝나 보낼 금액에서 빠졌다(14,000 + 부가세)
        payment: { state: 'DUE', returned: 15_400, account: account('기업은행', '123-456789-01-011', '그린위생') },
      },
    ],
  },
  {
    // 모두 확정(세모는 SETTLED) — 계좌 미등록 업체 + 보냈다고 알린 업체 → «계산서·대금 남음»
    orderNo: 'CPM202612050003',
    createdAt: '2026-12-05T01:40:00.000Z',
    status: 'SETTLED',
    route: 'DIRECT',
    paymentMethod: 'TAX_INVOICE',
    parts: [
      {
        supplier: '대한문구유통',
        status: 'ACCEPTED',
        lines: [line('nut', 5, 39_500)],
        shipping: 0,
        deliveredAt: '2026-12-10T05:00:00.000Z',
        confirmedAt: '2026-12-11T01:00:00.000Z',
        shipments: [
          {
            courierName: '우체국택배',
            courierCode: 'EPOST',
            trackingNo: '6865012345678',
            status: 'DELIVERED',
            shippedAt: '2026-12-08T06:00:00.000Z',
            deliveredAt: '2026-12-10T05:00:00.000Z',
          },
        ],
        contract: true,
        payment: { state: 'DUE', account: null },
      },
      {
        supplier: '서울MRO',
        status: 'ACCEPTED',
        lines: [line('ethanol', 4, 18_500)],
        shipping: 3_000,
        deliveredAt: '2026-12-09T04:00:00.000Z',
        confirmedAt: '2026-12-11T01:05:00.000Z',
        shipments: [
          {
            courierName: '업체 직접 배송',
            courierCode: 'DIRECT',
            trackingNo: '',
            status: 'DELIVERED',
            shippedAt: '2026-12-09T01:00:00.000Z',
            deliveredAt: '2026-12-09T04:00:00.000Z',
          },
        ],
        contract: true,
        payment: {
          state: 'SENT',
          sentAt: '2026-12-15T02:00:00.000Z',
          payerName: '데모연구원 재무팀',
          account: account('국민은행', '612301-04-123456', '서울MRO'),
        },
      },
    ],
  },
  {
    // 업체 모두 입금 확인 → «거래 완료»
    orderNo: 'CPM202611250004',
    createdAt: '2026-11-25T03:00:00.000Z',
    status: 'SETTLED',
    route: 'DIRECT',
    paymentMethod: 'TAX_INVOICE',
    parts: [
      {
        supplier: '한빛오피스(주)',
        status: 'ACCEPTED',
        lines: [line('postit', 10, 10_200)],
        shipping: 0,
        deliveredAt: '2026-11-28T04:00:00.000Z',
        confirmedAt: '2026-11-29T00:00:00.000Z',
        shipments: [
          {
            courierName: 'CJ대한통운',
            courierCode: 'CJ',
            trackingNo: '601200001111',
            status: 'DELIVERED',
            shippedAt: '2026-11-26T06:00:00.000Z',
            deliveredAt: '2026-11-28T04:00:00.000Z',
          },
        ],
        contract: true,
        payment: {
          state: 'RECEIVED',
          sentAt: '2026-12-02T02:00:00.000Z',
          receivedAt: '2026-12-03T01:00:00.000Z',
          account: account('신한은행', '140-012-345678', '한빛오피스(주)'),
        },
      },
      {
        supplier: '대한문구유통',
        status: 'ACCEPTED',
        lines: [line('hangwa', 2, 53_000)],
        shipping: 0,
        deliveredAt: '2026-11-27T04:00:00.000Z',
        confirmedAt: '2026-11-29T00:01:00.000Z',
        shipments: [
          {
            courierName: '한진택배',
            courierCode: 'HANJIN',
            trackingNo: '420700002222',
            status: 'DELIVERED',
            shippedAt: '2026-11-26T07:00:00.000Z',
            deliveredAt: '2026-11-27T04:00:00.000Z',
          },
        ],
        contract: true,
        payment: {
          state: 'RECEIVED',
          sentAt: '2026-12-02T02:05:00.000Z',
          payerName: '데모연구원 재무팀',
          receivedAt: '2026-12-04T01:00:00.000Z',
          account: account('우리은행', '1005-301-123456', '대한문구유통'),
        },
      },
    ],
  },
]

/** 기업(씨마켓 구매대행·포인트 선불) 예시 — 업체 이름은 가린다(몰 서버가 비우는 것과 같다). */
const COMPANY_ORDERS: DemoOrder[] = [
  {
    // 업체가 하나뿐인데 거절해 확정 대기 — 확정하면 주문이 취소되고 포인트가 돌아간다
    orderNo: 'CPM202612220008',
    createdAt: '2026-12-22T02:10:00.000Z',
    status: 'MATCHED',
    route: 'SAFE',
    paymentMethod: 'POINT',
    parts: [
      {
        supplier: '그린위생',
        status: 'PENDING',
        lines: [line('glove', 6, 8_400)],
        shipping: 3_000,
        declineRequest: {
          reason: '주문하신 크기(M)가 단종되어 보내 드릴 수 없습니다.',
          requestedAt: '2026-12-22T04:00:00.000Z',
          dueAt: '2026-12-23T15:00:00.000Z',
        },
      },
    ],
  },
  {
    // 한 몫은 도착(구매확정 단추), 한 몫은 배송 중(단추 잠김)
    orderNo: 'CPM202612150005',
    createdAt: '2026-12-15T02:30:00.000Z',
    status: 'SHIPPING',
    route: 'SAFE',
    paymentMethod: 'POINT',
    parts: [
      {
        supplier: '서울MRO',
        status: 'ACCEPTED',
        lines: [line('beaker', 6, 6_800)],
        shipping: 3_000,
        deliveredAt: '2026-12-19T05:00:00.000Z',
        shipments: [
          {
            courierName: 'CJ대한통운',
            courierCode: 'CJ',
            trackingNo: '601277778888',
            status: 'DELIVERED',
            shippedAt: '2026-12-17T06:00:00.000Z',
            deliveredAt: '2026-12-19T05:00:00.000Z',
          },
        ],
      },
      {
        supplier: '그린위생',
        status: 'ACCEPTED',
        lines: [line('glove', 5, 8_700)],
        shipping: 3_000,
        shipments: [
          { courierName: '롯데택배', courierCode: 'LOTTE', trackingNo: '255509998888', status: 'IN_TRANSIT', shippedAt: '2026-12-20T06:00:00.000Z' },
        ],
      },
    ],
  },
  {
    // 몫 하나(업체 주문번호 = 주문번호) · 구매확정 끝 → 기업 주문은 지금처럼 «거래 완료»
    orderNo: 'CPM202612010006',
    createdAt: '2026-12-01T02:00:00.000Z',
    status: 'SETTLED',
    route: 'SAFE',
    paymentMethod: 'POINT',
    parts: [
      {
        supplier: '한빛오피스(주)',
        status: 'ACCEPTED',
        lines: [line('a4', 2, 24_500)],
        shipping: 3_000,
        deliveredAt: '2026-12-03T04:00:00.000Z',
        confirmedAt: '2026-12-04T01:00:00.000Z',
        shipments: [
          {
            courierName: '한진택배',
            courierCode: 'HANJIN',
            trackingNo: '420733334444',
            status: 'DELIVERED',
            shippedAt: '2026-12-02T06:00:00.000Z',
            deliveredAt: '2026-12-03T04:00:00.000Z',
          },
        ],
      },
    ],
  },
]

/** 부가세 포함 배송비 → 공급가액 */
const shippingSupplyOf = (gross: number) => Math.round(gross / 1.1)

function partAmounts(part: DemoPart) {
  const supply = part.lines.reduce((sum, row) => sum + row.unitPrice * row.quantity, 0)
  const vat = Math.round(supply / 10)
  const shippingSupply = shippingSupplyOf(part.shipping)
  return { supply, vat, shippingSupply, shippingVat: part.shipping - shippingSupply, amount: supply + vat + part.shipping }
}

function buildOrder(memberKey: string, customerType: CustomerType, spec: DemoOrder): StorefrontOrder {
  const company = customerType === 'COMPANY'
  const single = spec.parts.length === 1
  let seq = 0
  const items: OrderItem[] = []
  const parts: SupplierPart[] = []
  const shipments: OrderShipment[] = []
  const declinedParts: DeclinedPart[] = []
  const totals = { supply: 0, vat: 0, shipping: 0, shippingPayable: 0, payable: 0 }
  const quote = `SE${spec.orderNo.slice(-8)}`

  spec.parts.forEach((part, index) => {
    const unitNo = index + 1
    const unitId = `demo-${spec.orderNo}-${unitNo}`
    const supplierOrderNo = single ? spec.orderNo : `${spec.orderNo}_${unitNo}`
    const live = part.status !== 'DECLINED' && part.status !== 'CANCELED'
    const lineItems: OrderItem[] = part.lines.map(row => ({
      seq: ++seq,
      itemId: row.itemId,
      name: row.name,
      spec: row.spec,
      unit: row.unit,
      quantity: row.quantity,
      unitPrice: row.unitPrice,
      offerId: null,
      supplierName: company ? null : part.supplier,
    }))
    const amounts = partAmounts(part)

    // 거절된 몫의 품목·금액은 주문에서 빠진다(세모 #2224) — 거절 정보가 품목을 싣는다.
    if (live) {
      items.push(...lineItems)
      totals.supply += amounts.supply
      totals.vat += amounts.vat + amounts.shippingVat
      totals.shipping += amounts.shippingSupply
      totals.shippingPayable += part.shipping
      totals.payable += amounts.amount
    }
    if (part.declined) {
      declinedParts.push({
        supplierOrderNo,
        reason: part.declined.reason,
        declinedAt: part.declined.declinedAt,
        amount: amounts.amount,
        refundStatus: part.declined.refundStatus,
        items: lineItems.map(item => ({ name: item.name, spec: item.spec, unit: item.unit, quantity: item.quantity })),
      })
    }

    part.shipments?.forEach((shipment, shipmentIndex) =>
      shipments.push({
        id: `${unitId}-s${shipmentIndex + 1}`,
        unitId,
        courierCode: shipment.courierCode,
        courierName: shipment.courierName,
        trackingNo: shipment.trackingNo || null,
        status: shipment.status,
        shippedAt: shipment.shippedAt,
        deliveredAt: shipment.deliveredAt ?? null,
      }),
    )

    parts.push({
      unitId,
      unitNo,
      supplierOrderNo,
      supplierName: company ? null : part.supplier,
      status: part.status,
      itemSeqs: lineItems.map(item => item.seq),
      amount: amounts.amount,
      deliveredAt: part.deliveredAt ?? null,
      ...(part.declineRequest ? { declineRequest: { ...part.declineRequest } } : {}),
      ...(part.change
        ? {
            change: {
              ...part.change,
              changeId: `${unitId}-c1`,
              toSupplierName: company ? null : part.change.toSupplierName,
              amountBefore: amounts.amount,
            },
          }
        : {}),
      shippedAt: part.shipments?.[0]?.shippedAt ?? null,
      cancelRequest: null,
      confirmed: Boolean(part.confirmedAt),
      confirmedAt: part.confirmedAt ?? null,
      contract: part.contract
        ? { id: `demo-contract-${spec.orderNo.slice(-4)}-${unitNo}`, contractNumber: `${quote}_${unitNo}`, quoteRequestNumber: quote }
        : null,
      payment:
        spec.route === 'DIRECT' && part.payment
          ? {
              state: part.payment.state,
              amount: amounts.amount - (part.payment.returned ?? 0),
              sentAt: part.payment.sentAt ?? null,
              payerName: part.payment.payerName ?? null,
              receivedAt: part.payment.receivedAt ?? null,
              account: part.payment.account,
            }
          : null,
    })
  })

  return {
    orderNo: spec.orderNo,
    status: spec.status,
    memberId: memberKey,
    customerType,
    dealType: company ? 'CMARKET_AGENCY' : 'SUPPLIER_DIRECT',
    route: spec.route,
    paymentMethod: spec.paymentMethod,
    quoteNo: null,
    shipToName: company ? '예시공급사 물류창고' : '데모연구원 본관 자재팀',
    shipToZip: company ? '13487' : '34141',
    shipToAddress: company ? '경기도 성남시 분당구 판교역로 166 (예시)' : '대전광역시 유성구 대학로 99 본관 1층 (예시)',
    shipToTel: '02-0000-0000',
    totalSupply: totals.supply,
    totalShipping: totals.shipping,
    shippingTaxFree: 0,
    shippingPayable: totals.shippingPayable,
    totalVat: totals.vat,
    totalPayable: totals.payable,
    supplierCount: company ? 1 : parts.filter(part => part.status !== 'DECLINED' && part.status !== 'CANCELED').length,
    canceledAt: null,
    createdAt: spec.createdAt,
    items,
    supplierParts: parts,
    shipments,
    ...(declinedParts.length > 0 ? { declinedParts } : {}),
  }
}

/** 그 데모 회원의 예시 주문(최근 것이 앞). 발주기관과 기업이 다른 주문을 받는다. */
export function demoOrdersFor(memberKey: string, customerType: CustomerType): StorefrontOrder[] {
  const specs = customerType === 'COMPANY' ? COMPANY_ORDERS : INSTITUTION_ORDERS
  return specs.map(spec => buildOrder(memberKey, customerType, spec))
}
