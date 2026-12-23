import { personStores, type PersonStore } from '@/lib/person-store'

/**
 * 북마크 저장소 — 사람마다 따로(`person-store.ts`).
 *
 * `useSyncExternalStore` 용 외부 스토어로 만든 이유가 있다. 북마크는 «저장» 이라
 * localStorage 에 남아야 하는데, 서버 렌더에는 localStorage 가 없다. effect 로
 * 뒤늦게 채우면 setState-in-effect 가 되고(React Compiler 가 막는다), 초기값에서
 * 바로 읽으면 서버 결과와 달라져 하이드레이션이 깨진다.
 *
 * 외부 스토어는 이 경우를 위해 있는 API 다 — 하이드레이션 동안에는
 * `getServerSnapshot`(빈 목록)을 쓰고, 끝난 뒤 클라이언트 스냅샷으로 갈아탄다.
 *
 * 사무실 PC 를 여럿이 쓰면 앞사람이 찜한 품목이 다음 사람에게 떴다 — 주인은 장바구니와 같다
 * (`useShop().cartOwner`). 사람 구분 없이 쓰던 예전 키는 처음 들어온 사람이 한 번 이어받는다.
 */

/** 서버 스냅샷은 매번 «같은» 참조여야 한다. 새 배열을 주면 무한 렌더가 된다. */
const EMPTY: string[] = []

export const bookmarkStoreFor = personStores<string[]>(
  'cpoint.bookmarks',
  EMPTY,
  value => {
    // 손으로 고쳤거나 다른 버전이 쓴 값이 들어 있을 수 있다. 모양이 아니면 버린다.
    if (!Array.isArray(value)) return EMPTY
    const ids = value.filter((id): id is string => typeof id === 'string')
    return ids.length > 0 ? ids : EMPTY
  },
  { legacy: 'adopt' },
)

export function toggleBookmarkId(store: PersonStore<string[]>, productId: string): void {
  const current = store.getSnapshot()
  const next = current.includes(productId) ? current.filter(id => id !== productId) : [...current, productId]
  // 다 풀면 키를 지운다.
  store.set(next.length > 0 ? next : null)
}
