/**
 * 몰 아래쪽 알림 한 줄 — «담았습니다 · 장바구니 보기», «뺐습니다 · 되돌리기».
 *
 * 장바구니는 화면 어디서든 바뀐다(목록 카드·상세·장바구니). 예전에는 바뀌어도 아무 말이 없어서
 * 담겼는지 몰라 한 번 더 누르거나, 실수로 뺀 줄을 다시 찾아 담아야 했다(data-38 문제 25·36).
 *
 * `cart.ts` 와 같은 외부 스토어다 — 알림을 띄우는 쪽(카드·장바구니 줄)이 그 사이에 화면에서
 * 사라져도(줄을 빼면 그 줄의 컴포넌트가 내려간다) 알림과 «되돌리기» 는 남아야 하기 때문이다.
 * 알림은 하나만 둔다. 새 알림이 오면 앞 알림을 덮는다.
 *
 * 띄운 화면(주소)에서만 보인다(`ShopToast.tsx`) — 다른 화면으로 가서 «되돌리기» 를 누르면
 * 무엇이 돌아오는지 손님이 볼 수 없다.
 */

export interface ShopToastAction {
  label: string
  /** 이동 단추(예: 장바구니 보기). */
  href?: string
  /** 그 자리에서 할 일(예: 되돌리기). 누르면 알림이 닫힌다. */
  onClick?: () => void
}

export interface ShopToast {
  id: number
  message: string
  action: ShopToastAction | null
  /** 띄운 화면의 주소(pathname). 다른 화면에서는 그리지 않는다. */
  path: string | null
}

/** 되돌리기처럼 손이 가야 하는 알림은 길게, 알리기만 하는 알림은 짧게 둔다. */
const DURATION_WITH_ACTION_MS = 10_000
const DURATION_MS = 5_000

let current: ShopToast | null = null
let seq = 0
let timer: ReturnType<typeof setTimeout> | null = null

const listeners = new Set<() => void>()

const notify = () => listeners.forEach(listener => listener())

export function subscribeToast(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getToastSnapshot(): ShopToast | null {
  return current
}

export function getToastServerSnapshot(): ShopToast | null {
  return null
}

export function showToast(message: string, action: ShopToastAction | null = null): number {
  seq += 1
  const path = typeof window === 'undefined' ? null : window.location.pathname
  current = { id: seq, message, action, path }
  if (timer) clearTimeout(timer)
  const id = seq
  timer = setTimeout(() => hideToast(id), action ? DURATION_WITH_ACTION_MS : DURATION_MS)
  notify()
  return id
}

/** id 를 주면 그 알림일 때만 닫는다 — 늦게 온 타이머가 새 알림을 닫지 않게. */
export function hideToast(id?: number): void {
  if (!current || (id !== undefined && current.id !== id)) return
  current = null
  if (timer) clearTimeout(timer)
  timer = null
  notify()
}
