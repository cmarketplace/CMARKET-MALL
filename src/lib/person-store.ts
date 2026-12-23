/**
 * 브라우저에 «사람마다 따로» 남기는 값 하나 — 배송지·연락처·쓰던 견적서가 쓴다.
 *
 * 사무실 PC 를 여럿이 쓰면 앞사람이 적은 이름·전화·주소가 다음 사람 주문 화면에 채워진다.
 * 장바구니(`cart.ts`)와 같은 규칙으로 나눈다.
 *   - 키는 `<이름>:<memberKey>`. 주인을 모르면 저장하지 않고 이번 페이지 동안만 든다.
 *   - 사람 구분 없이 쓰던 예전 키(`<이름>`)는 누구 것인지 모르므로 **읽지 않고 지운다.**
 *   - 다만 `legacy: 'adopt'` 로 만든 값(찜·가격 메모·월 예산)은 이름·전화·주소가 아니고 지워지면 다시
 *     적어야 하므로, 예전 키를 **그 브라우저에 처음 들어온 사람이 한 번 이어받고** 예전 키를 지운다.
 *     그 뒤로는 사람마다 따로다. 주인을 모르는 동안에는 예전 키를 건드리지 않는다.
 *   - 다른 탭에서 바꾼 값도 따라온다(`storage` 이벤트) — 같은 몰을 두 탭에 띄워 두는 일이 흔하다.
 */
export interface PersonStore<T> {
  subscribe: (listener: () => void) => () => void
  getSnapshot: () => T
  /** 서버 스냅샷은 매번 «같은» 참조여야 한다. 새 객체를 주면 무한 렌더가 된다. */
  getServerSnapshot: () => T
  /** null 을 주면 지운다(빈 값으로 돌아간다). */
  set: (next: T | null) => void
}

export interface PersonStoreOptions {
  /** 예전 공용 키를 어떻게 할지 — 기본은 읽지 않고 지운다(`drop`). `adopt` 는 처음 들어온 사람이 한 번 이어받는다. */
  legacy?: 'drop' | 'adopt'
}

export function personStores<T>(
  name: string,
  empty: T,
  parse: (value: unknown) => T,
  options: PersonStoreOptions = {},
): (owner: string | null) => PersonStore<T> {
  const stores = new Map<string, PersonStore<T>>()
  const adopt = options.legacy === 'adopt'
  let legacyDropped = false

  const create = (key: string | null): PersonStore<T> => {
    let snapshot = empty
    let loaded = key === null
    const listeners = new Set<() => void>()

    const read = (): T => {
      if (key === null) return empty
      try {
        // 내 키가 아직 없으면 이어받을 예전 값을 본다 — 여기서는 읽기만 하고, 옮겨 적기는 구독에서 한다.
        const raw = window.localStorage.getItem(key) ?? (adopt ? window.localStorage.getItem(name) : null)
        return raw ? parse(JSON.parse(raw)) : empty
      } catch {
        // 막힌 저장소(사파리 프라이빗)이거나 깨진 글 — 빈 값으로 본다.
        return empty
      }
    }

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== key) return
      snapshot = read()
      loaded = true
      listeners.forEach(notify => notify())
    }

    return {
      subscribe(listener) {
        listeners.add(listener)
        // 구독(화면에 붙은 뒤)에서 지운다 — 렌더 중에 저장소를 고치지 않는다.
        // 이어받는 값은 주인을 알 때까지 예전 키를 남겨 둔다(아는 사람이 들어와야 넘겨줄 수 있다).
        if (!legacyDropped && (!adopt || key !== null)) {
          legacyDropped = true
          try {
            if (adopt && key !== null && window.localStorage.getItem(key) === null) {
              const legacy = window.localStorage.getItem(name)
              if (legacy !== null) window.localStorage.setItem(key, legacy)
            }
            window.localStorage.removeItem(name)
          } catch {
            // 지우지 못해도 읽지 않는다.
          }
        }

        // 다른 탭이 내 키를 바꿨거나 저장소를 통째로 비웠을 때(`event.key === null`) 다시 읽는다.
        // 창 리스너는 스토어마다 하나 — 첫 구독에 달고 마지막 구독이 빠지면 뗀다.
        if (key !== null && listeners.size === 1) window.addEventListener('storage', handleStorage)

        return () => {
          listeners.delete(listener)
          if (listeners.size === 0) window.removeEventListener('storage', handleStorage)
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
