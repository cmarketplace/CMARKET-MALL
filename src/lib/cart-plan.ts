import type { CombinationMode } from '@/lib/cart-combination'

/**
 * 장바구니의 «어떻게 살 것인가» — 장바구니 화면과 결제 화면이 같은 값을 봐야 한다.
 *
 *   mode           업체 조합 방식(최저가 조합 / 업체 최소화)
 *   deselectedIds  주문에서 뺀 줄. «선택된 것» 이 아니라 «해제한 것» 을 담는다 — 새로 담긴
 *                  상품이 자동으로 선택되고, 지워진 상품의 id 가 남아도 아무 영향이 없다.
 *
 * `cart.ts` 와 같은 외부 스토어(localStorage). 장바구니에서 «업체 최소화» 를 골라 놓고
 * 결제 화면으로 넘어갔는데 거기서 최저가 조합으로 다시 계산되면 총액이 달라진다.
 * 줄마다 손으로 고른 업체는 장바구니 줄(`CartLine.offerId`)에 있고, 여기는 계획뿐이다.
 *
 * 장바구니와 같은 주인(`cartStoreFor`)의 키에 둔다 — 줄은 사람별인데 «어떤 줄을 뺐나» 가
 * 브라우저 하나에 하나면 앞사람이 고른 모드·해제가 다음 사람 장바구니에 걸린다. 예전 키
 * (`cpoint.cartPlan`)는 장바구니와 같은 이유로 읽지 않고 지운다.
 */

export interface CartPlan {
  mode: CombinationMode
  deselectedIds: string[]
}

const KEY_PREFIX = 'cpoint.cartPlan:'

/** 사람 구분 없이 쓰던 예전 키. */
const LEGACY_KEY = 'cpoint.cartPlan'

const DEFAULT: CartPlan = { mode: 'best', deselectedIds: [] }

export function parseCartPlan(raw: string | null): CartPlan {
  try {
    const parsed = raw ? (JSON.parse(raw) as Partial<CartPlan> | null) : null
    if (!parsed || typeof parsed !== 'object') return DEFAULT
    return {
      // 예전 화면의 «직접 고르기»('manual')가 남은 브라우저도 있다 — 모르는 값은 모두 최저가 조합으로 읽는다.
      mode: parsed.mode === 'single' ? 'single' : 'best',
      deselectedIds: Array.isArray(parsed.deselectedIds)
        ? parsed.deselectedIds.filter((id): id is string => typeof id === 'string')
        : [],
    }
  } catch {
    return DEFAULT
  }
}

export interface CartPlanStore {
  subscribe: (listener: () => void) => () => void
  getSnapshot: () => CartPlan
  /** 서버 스냅샷은 매번 «같은» 참조여야 한다. */
  getServerSnapshot: () => CartPlan
  setMode: (mode: CombinationMode) => void
  setDeselectedIds: (deselectedIds: string[]) => void
}

let legacyDropped = false

/** `key` 가 null 이면 저장하지 않는다(주인을 모를 때). */
function createStore(key: string | null): CartPlanStore {
  let snapshot = DEFAULT
  let loaded = key === null
  const listeners = new Set<() => void>()

  const read = (): CartPlan => {
    if (key === null) return DEFAULT
    try {
      return parseCartPlan(window.localStorage.getItem(key))
    } catch {
      return DEFAULT
    }
  }

  const getSnapshot = () => {
    if (!loaded) {
      snapshot = read()
      loaded = true
    }
    return snapshot
  }

  const write = (next: CartPlan) => {
    snapshot = next
    loaded = true
    if (key !== null) {
      try {
        window.localStorage.setItem(key, JSON.stringify(next))
      } catch {
        // 저장에 실패해도 이번 페이지 동안은 유지된다.
      }
    }
    listeners.forEach(notify => notify())
  }

  return {
    subscribe(listener) {
      listeners.add(listener)
      if (!legacyDropped) {
        legacyDropped = true
        try {
          window.localStorage.removeItem(LEGACY_KEY)
        } catch {
          // 지우지 못해도 읽지 않는다.
        }
      }
      return () => listeners.delete(listener)
    },
    getSnapshot,
    getServerSnapshot: () => DEFAULT,
    setMode: mode => write({ ...getSnapshot(), mode }),
    setDeselectedIds: deselectedIds => write({ ...getSnapshot(), deselectedIds }),
  }
}

const stores = new Map<string, CartPlanStore>()

/** 이 사람의 장바구니 계획. 주인은 장바구니와 같다(`ShopProvider` 의 `cartOwner`). */
export function cartPlanStoreFor(owner: string | null): CartPlanStore {
  if (typeof window === 'undefined') return createStore(null)

  const mapKey = owner ?? ''
  let store = stores.get(mapKey)
  if (!store) {
    store = createStore(owner ? KEY_PREFIX + owner : null)
    stores.set(mapKey, store)
  }
  return store
}
