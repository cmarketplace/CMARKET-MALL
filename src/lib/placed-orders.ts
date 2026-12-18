/**
 * 방금 낸 주문의 손 기록 — 결제 화면이 남기고 주문 완료 화면이 읽는다(시험: `placed-orders.test.mjs`).
 *
 * 주문 완료 화면은 주문번호로 주문을 다시 조회한다. 그 조회가 실패하면(세모 지연·연결 끊김) 예전에는
 * «주문을 찾을 수 없습니다» 가 떴고, 주문한 품목이 장바구니에 그대로 남아 담당자가 한 번 더 주문했다
 * (data-38 문제 5). 그래서 결제 화면이 주문이 선 순간 «이 번호로 이 품목들을 냈다» 를 적어 둔다:
 *
 *   - 조회가 실패해도 «주문번호 ○○ 접수됨» 이라고 말할 수 있다(내가 방금 낸 번호라는 걸 안다).
 *   - 주문한 품목을 장바구니에서 **한 번만** 뺀다. 같은 영수증을 다시 열어도(새로고침·뒤로 가기)
 *     그 사이 다시 담은 같은 품목을 또 빼지 않는다.
 *
 * 탭이 닫히면 사라지는 sessionStorage 에 두고, 막힌 환경(사파리 프라이빗 등)에서는 이 페이지의
 * 메모리로만 든다 — 결제 화면에서 완료 화면으로는 페이지를 새로 읽지 않고 넘어가므로 그래도 이어진다.
 * 장바구니 저장(키·모양)과는 별개다.
 */

export interface PlacedOrderNote {
  orderNo: string
  /** 이 주문으로 나간 장바구니 품목 id */
  itemIds: string[]
  /** 장바구니에서 이미 뺐는가 */
  cleared: boolean
}

const STORAGE_KEY = 'cpoint.placedOrders'
/** 최근 몇 건만 든다 — 한 탭에서 그 이상 연달아 주문하는 일은 드물고, 오래된 것은 필요 없다. */
const KEEP = 5

let memory: PlacedOrderNote[] = []

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage
  } catch {
    return null
  }
}

function readAll(): PlacedOrderNote[] {
  const store = storage()
  if (!store) return memory
  try {
    const parsed: unknown = JSON.parse(store.getItem(STORAGE_KEY) ?? '[]')
    if (!Array.isArray(parsed)) return memory
    const notes = parsed.filter(
      (note): note is PlacedOrderNote =>
        typeof note?.orderNo === 'string' && Array.isArray(note.itemIds) && typeof note.cleared === 'boolean',
    )
    // 저장소가 비었는데 메모리에 있으면(쓰기가 막혔던 경우) 메모리를 믿는다.
    return notes.length > 0 ? notes : memory
  } catch {
    return memory
  }
}

function writeAll(notes: PlacedOrderNote[]): void {
  memory = notes
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify(notes))
  } catch {
    // 쓰지 못해도 메모리에 남았다 — 이 페이지 안에서는 이어진다.
  }
}

/** 결제 화면 — 주문이 선 직후, 완료 화면으로 넘어가기 전에 부른다. */
export function rememberPlacedOrder(orderNo: string, itemIds: string[]): void {
  const rest = readAll().filter(note => note.orderNo !== orderNo)
  writeAll([{ orderNo, itemIds: [...new Set(itemIds)], cleared: false }, ...rest].slice(0, KEEP))
}

/** 이 탭에서 방금 낸 주문인가. 아니면 null. */
export function findPlacedOrder(orderNo: string): PlacedOrderNote | null {
  return readAll().find(note => note.orderNo === orderNo) ?? null
}

/**
 * 장바구니에서 뺄 품목 — 아직 안 뺐을 때만 주고, 준 뒤에는 «뺐음» 으로 적는다.
 * 방금 낸 주문이 아니거나 이미 뺐으면 빈 배열.
 */
export function takeItemsToClear(orderNo: string): string[] {
  const notes = readAll()
  const note = notes.find(row => row.orderNo === orderNo)
  if (!note || note.cleared) return []
  writeAll(notes.map(row => (row.orderNo === orderNo ? { ...row, cleared: true } : row)))
  return note.itemIds
}
