/**
 * 주문 재시도 키를 **이 탭에** 남긴다 — 장바구니 내용(품목·업체·수량·결제 방법)의 지문과 함께(대표 12-22 «안전장치»,
 * 시험: `order-retry-key.test.mjs`).
 *
 * 예전에는 키를 결제 화면의 `useRef` 에만 들고 있었다. 주문 POST 가 시간 초과된 뒤 새로고침하거나 다른 화면에
 * 다녀오면 키가 사라지고, 다시 누르면 새 키라 세모가 늦게 세운(결제한) 첫 주문과 **두 건**이 될 수 있었다.
 * 이제 같은 장바구니로 다시 누르면 같은 키가 나가고, 세모는 그 키의 주문을 새로 만들지 않고 이어 준다
 * (결제됐으면 그 주문, 진행 중이면 503 — `api/shop/orders` 라우트 주석).
 *
 * 언제 지우나
 * - 장바구니(지문)가 다르면 그 키는 쓰지 않는다 — 주문 확정을 누를 때 지문을 대어 보고 새 키로 바꾼다.
 * - 확정된 거절(4xx: 카드 거절·잔액 부족·규칙 위반)이면 지운다 — 세모가 그 주문을 접었고 같은 키는 «이미 취소된
 *   주문 키» 로 거절된다(예전과 같은 규칙).
 * - 주문이 서면(성공 응답) «섰음 + 주문번호» 로 적어 두고, **주문 완료 화면이 그 품목을 장바구니에서 뺄 때** 지운다
 *   (`settleOrderKey`). 그 사이 다시 눌러도 같은 키라 같은 주문으로 이어진다.
 * - 탭을 닫으면 sessionStorage 와 함께 사라진다.
 *
 * 개인정보는 넣지 않는다 — 키·지문(품목 id·업체·수량을 섞은 해시)·상태·주문번호뿐이다. 배송지·카드 비밀번호는 적지 않는다.
 * sessionStorage 를 못 쓰면(막힌 사파리 등) 이 페이지 메모리로 접힌다 — 새로고침에는 못 버티지만 예전 `useRef` 보다는
 * 낫다(화면을 옮겨 다녀와도 남는다).
 */

const KEY = 'cpoint.order-retry'

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/**
 * - `sending`  — 보냈고 답을 기다린다. 새로고침 뒤에 이 값이 보이면 답을 못 받은 것이다(«결과 모름» 과 같다).
 * - `unknown`  — 결과를 모른다(시간 초과·연결 끊김·5xx). 세모가 주문을 세웠는지·결제했는지 모른다.
 * - `rejected` — 몰 서버가 세모에 보내기 전에 막았다(로그인 끝). 주문은 서지 않았다. 키는 그대로 둔다(예전과 같다).
 * - `placed`   — 주문이 섰다. 주문 완료 화면이 품목을 장바구니에서 뺄 때 지운다.
 */
export type OrderRetryState = 'sending' | 'unknown' | 'rejected' | 'placed'

export interface OrderRetry {
  key: string
  /** `orderCartFingerprint` 값 */
  cart: string
  state: OrderRetryState
  /** `placed` 일 때 그 주문번호 */
  orderNo: string | null
}

/** sessionStorage 를 못 쓸 때 대신 쓰는 이 페이지의 메모리. sessionStorage 가 되면 비어 있다. */
const memory = new Map<string, string>()

/** `useSyncExternalStore` 구독자 — 이 탭의 결제 화면이 알림을 다시 그린다. */
const listeners = new Set<() => void>()

function sessionStore(): StorageLike | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage
  } catch {
    return null
  }
}

function readRaw(store: StorageLike | null): string | null {
  try {
    const raw = store?.getItem(KEY)
    if (raw != null) return raw
  } catch {
    // 읽기가 막혔다 — 메모리로 접는다.
  }
  return memory.get(KEY) ?? null
}

function writeRaw(store: StorageLike | null, value: string): void {
  try {
    if (!store) throw new Error('no sessionStorage')
    store.setItem(KEY, value)
    memory.delete(KEY)
  } catch {
    memory.set(KEY, value)
    // 예전에 적힌 값이 남아 있으면 메모리보다 먼저 읽힌다 — 지워 둔다.
    try {
      store?.removeItem(KEY)
    } catch {
      // 지우기도 막혔으면 읽기도 막혀 있다(메모리로 접힌다).
    }
  }
  notify()
}

function removeRaw(store: StorageLike | null): void {
  memory.delete(KEY)
  try {
    store?.removeItem(KEY)
  } catch {
    // 막혔으면 남은 값도 못 읽는다.
  }
  notify()
}

function notify() {
  for (const listener of listeners) listener()
}

const STATES: readonly OrderRetryState[] = ['sending', 'unknown', 'rejected', 'placed']

/** 저장된 글 → 값. 모양이 틀리면(옛 판·손상) 없는 것으로 본다. */
export function parseOrderRetry(raw: string | null): OrderRetry | null {
  if (!raw) return null
  try {
    const value = JSON.parse(raw) as Partial<Record<keyof OrderRetry | 'v', unknown>> | null
    if (!value || value.v !== 1) return null
    if (typeof value.key !== 'string' || !value.key) return null
    if (typeof value.cart !== 'string' || !value.cart) return null
    if (!STATES.includes(value.state as OrderRetryState)) return null
    return {
      key: value.key,
      cart: value.cart,
      state: value.state as OrderRetryState,
      orderNo: typeof value.orderNo === 'string' && value.orderNo ? value.orderNo : null,
    }
  } catch {
    return null
  }
}

function save(store: StorageLike | null, retry: OrderRetry): void {
  writeRaw(store, JSON.stringify({ v: 1, ...retry }))
}

/**
 * 장바구니 지문 — 품목 id·고른 업체(오퍼)·수량, 그리고 결제 방법(경로·수단). 줄 순서는 따지지 않는다.
 * 품목 id 를 그대로 적지 않고 해시로 줄인다(줄이 많아도 짧고, 저장소에 품목 목록이 남지 않는다).
 */
export function orderCartFingerprint(
  lines: readonly { itemId: string; offerId?: string | null; quantity: number }[],
  payment: string,
): string {
  const text = lines
    .map(line => `${line.itemId}\u0001${line.offerId ?? ''}\u0001${line.quantity}`)
    .sort()
    .join('\u0002')
  return `${payment}:${lines.length}:${hash53(`${payment}\u0003${text}`)}`
}

/** 짧은 비암호 해시(cyrb53). 같은 글이면 같은 값 — 비교용일 뿐 비밀을 지키는 용도가 아니다. */
function hash53(text: string): string {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < text.length; i += 1) {
    const ch = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}

/**
 * 이번 주문에 보낼 키. 이 탭에 같은 장바구니의 키가 있으면 그것을, 없거나 장바구니가 다르면 새 키를 만들어 적는다.
 * 적은 상태는 `sending` 이다 — 답을 받으면 `markOrderOutcome`·`markOrderPlaced`·`forgetOrderKey` 로 바꾼다.
 */
export function takeOrderKey(cart: string, makeKey: () => string, store: StorageLike | null = sessionStore()): string {
  const current = parseOrderRetry(readRaw(store))
  const key = current && current.cart === cart ? current.key : makeKey()
  save(store, { key, cart, state: 'sending', orderNo: null })
  return key
}

/** 답이 «결과 모름» 이거나 세모에 가기 전 «거절» 이었다. 키는 그대로 둔다 — 같은 장바구니로 다시 누르면 같은 키다. */
export function markOrderOutcome(
  key: string,
  state: 'unknown' | 'rejected',
  store: StorageLike | null = sessionStore(),
): void {
  const current = parseOrderRetry(readRaw(store))
  if (!current || current.key !== key) return
  save(store, { ...current, state, orderNo: null })
}

/** 확정된 거절(4xx) — 세모가 그 주문을 접었다. 다음 시도는 새 키로 간다. */
export function forgetOrderKey(key: string, store: StorageLike | null = sessionStore()): void {
  const current = parseOrderRetry(readRaw(store))
  if (current?.key === key) removeRaw(store)
}

/** 주문이 섰다. 주문 완료 화면이 품목을 뺄 때까지 남긴다(`settleOrderKey`). */
export function markOrderPlaced(key: string, orderNo: string, store: StorageLike | null = sessionStore()): void {
  const current = parseOrderRetry(readRaw(store))
  if (!current || current.key !== key) return
  save(store, { ...current, state: 'placed', orderNo })
}

/** 주문 완료 화면이 이 주문을 열었다 — 이 주문의 키면 지운다. 다른 주문(주문 내역에서 연 것)은 건드리지 않는다. */
export function settleOrderKey(orderNo: string, store: StorageLike | null = sessionStore()): void {
  const current = parseOrderRetry(readRaw(store))
  if (current?.state === 'placed' && current.orderNo === orderNo) removeRaw(store)
}

/** 지금 이 탭의 값(글 그대로). `useSyncExternalStore` 의 스냅샷 — 글이라 같은 값이면 같은 참조다. */
export function peekOrderRetry(store: StorageLike | null = sessionStore()): string | null {
  return readRaw(store)
}

export function subscribeOrderRetry(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/**
 * 결제 화면이 띄울 알림. 이 화면이 지금 보내는 중이면(`isPlacing`) 없다.
 * - `unknown` — 지난 주문의 결과를 모른다(새로고침 뒤 `sending` 도 여기). `sameCart` 면 다시 눌러 같은 주문으로 확인한다.
 * - `placed`  — 주문은 섰지만 주문 완료 화면이 아직 열리지 않았다. 그 화면으로 가는 길을 준다.
 */
export function orderRetryNotice(
  retry: OrderRetry | null,
  cart: string,
  isPlacing: boolean,
): { kind: 'unknown'; sameCart: boolean } | { kind: 'placed'; orderNo: string } | null {
  if (!retry || isPlacing) return null
  if (retry.state === 'placed' && retry.orderNo) return { kind: 'placed', orderNo: retry.orderNo }
  if (retry.state === 'unknown' || retry.state === 'sending') return { kind: 'unknown', sameCart: retry.cart === cart }
  return null
}
