/**
 * 브라우저에 «사람마다 따로» 남기는 값 하나 — 배송지·연락처·쓰던 견적서가 쓴다.
 *
 * 사무실 PC 를 여럿이 쓰면 앞사람이 적은 이름·전화·주소가 다음 사람 주문 화면에 채워진다.
 * 장바구니(`cart.ts`)와 같은 규칙으로 나눈다.
 *   - 키는 `<이름>:<memberKey>`. 주인을 모르면 저장하지 않고 이번 페이지 동안만 든다.
 *   - 사람 구분 없이 쓰던 예전 키(`<이름>`)는 누구 것인지 모르므로 **읽지 않고 지운다.**
 */
export interface PersonStore<T> {
  subscribe: (listener: () => void) => () => void
  getSnapshot: () => T
  /** 서버 스냅샷은 매번 «같은» 참조여야 한다. 새 객체를 주면 무한 렌더가 된다. */
  getServerSnapshot: () => T
  /** null 을 주면 지운다(빈 값으로 돌아간다). */
  set: (next: T | null) => void
}

export function personStores<T>(name: string, empty: T, parse: (value: unknown) => T): (owner: string | null) => PersonStore<T> {
  const stores = new Map<string, PersonStore<T>>()
  let legacyDropped = false

  const create = (key: string | null): PersonStore<T> => {
    let snapshot = empty
    let loaded = key === null
    const listeners = new Set<() => void>()

    const read = (): T => {
      if (key === null) return empty
      try {
        const raw = window.localStorage.getItem(key)
        return raw ? parse(JSON.parse(raw)) : empty
      } catch {
        // 막힌 저장소(사파리 프라이빗)이거나 깨진 글 — 빈 값으로 본다.
        return empty
      }
    }

    return {
      subscribe(listener) {
        listeners.add(listener)
        // 구독(화면에 붙은 뒤)에서 지운다 — 렌더 중에 저장소를 고치지 않는다.
        if (!legacyDropped) {
          legacyDropped = true
          try {
            window.localStorage.removeItem(name)
          } catch {
            // 지우지 못해도 읽지 않는다.
          }
        }
        return () => {
          listeners.delete(listener)
        }
      },
      getSnapshot() {
        if (!loaded) {
          snapshot = read()
          loaded = true
        }
        return snapshot
      },
      getServerSnapshot: () => empty,
      set(next) {
        snapshot = next ?? empty
        loaded = true
        if (key !== null) {
          try {
            if (next === null) window.localStorage.removeItem(key)
            else window.localStorage.setItem(key, JSON.stringify(next))
          } catch {
            // 저장에 실패해도 화면 상태는 유지한다.
          }
        }
        listeners.forEach(notify => notify())
      },
    }
  }

  return owner => {
    // 서버 렌더에서는 모아 두지 않는다 — 다녀간 사람 수만큼 쌓인다.
    if (typeof window === 'undefined') return create(null)
    const mapKey = owner ?? ''
    let store = stores.get(mapKey)
    if (!store) {
      store = create(owner ? `${name}:${owner}` : null)
      stores.set(mapKey, store)
    }
    return store
  }
}
