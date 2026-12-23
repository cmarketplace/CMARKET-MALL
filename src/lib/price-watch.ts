import { personStores, type PersonStore } from '@/lib/person-store'

/**
 * 가격 메모 — 상품마다 «이 값이면 산다» 를 적어 두는 이 브라우저만의 기록. 사람마다 따로다(`person-store.ts`).
 *
 * 소모품은 «지금 살까, 기다릴까» 가 반복된다. 상품마다 희망 단가를 적어 두고, 다음에
 * 상세를 열었을 때 지금 값이 그 아래면 표시한다. `bookmarks.ts` 와 같은 외부 스토어다.
 *
 * ⚠️ **알림을 보내는 장치는 없다** — 저장은 이 브라우저(localStorage)에만 되고 메일·문자·앱 알림은
 * 가지 않는다(그 축은 세모/씨마켓 알림 인프라에 붙일 일). 그래서 화면은 «관심 가격»·종 아이콘처럼
 * 알림을 약속하는 말·그림을 쓰지 않고 «메모» 라고 부른다. 알림이 생기면 그때 이름을 다시 정한다.
 *
 * 저장 키는 `cpoint.priceWatch:<사람>`. 사람 구분 없이 쓰던 예전 키(`cpoint.priceWatch`)는 처음 들어온
 * 사람이 한 번 이어받는다 — 이미 적어 둔 메모가 사라지지 않게. 주인은 장바구니와 같다(`useShop().cartOwner`).
 */

export interface PriceWatch {
  productId: string
  targetPrice: number
  createdAt: string
}

const EMPTY: PriceWatch[] = []

export const priceWatchStoreFor = personStores<PriceWatch[]>(
  'cpoint.priceWatch',
  EMPTY,
  value => {
    if (!Array.isArray(value)) return EMPTY
    const rows = value.filter(
      (row): row is PriceWatch => typeof row?.productId === 'string' && typeof row?.targetPrice === 'number',
    )
    return rows.length > 0 ? rows : EMPTY
  },
  { legacy: 'adopt' },
)

export function setPriceWatch(store: PersonStore<PriceWatch[]>, productId: string, targetPrice: number): void {
  const rest = store.getSnapshot().filter(row => row.productId !== productId)
  store.set([...rest, { productId, targetPrice, createdAt: new Date().toISOString() }])
}

export function clearPriceWatch(store: PersonStore<PriceWatch[]>, productId: string): void {
  const rest = store.getSnapshot().filter(row => row.productId !== productId)
  // 다 지우면 키도 지운다.
  store.set(rest.length > 0 ? rest : null)
}
