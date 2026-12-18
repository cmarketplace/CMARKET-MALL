/**
 * 물품등록 요청의 모양과 규칙 — **클라이언트에서도 쓸 수 있는 부분**만.
 *
 * 손님이 인터넷에서 본 상품 링크를 남기면 담당자가 공급사를 찾아 몰에 올리고, 올라가면 손님에게 알린다
 * (2026-12-16 대표 결정 — «링크로 사기» 를 바꾼 것). 정본은 세모 `/external/storefronts/{slug}/item-requests`.
 * 견적을 받는 다른 요청(`request-types.ts`)과 원장이 다르다 — 이쪽은 끝이 «상품» 이라 바로 살 수 있다.
 */

export type ItemRequestStatus = 'RECEIVED' | 'IN_REVIEW' | 'REGISTERED' | 'REJECTED' | 'CANCELED'

export const ITEM_REQUEST_STATUS_LABEL: Record<ItemRequestStatus, string> = {
  RECEIVED: '접수',
  IN_REVIEW: '확인 중',
  REGISTERED: '등록 완료',
  REJECTED: '등록 못 함',
  CANCELED: '취소',
}

export const ITEM_REQUEST_STATUS_HINT: Record<ItemRequestStatus, string> = {
  RECEIVED: '담당자가 링크를 확인하기 전입니다. 등록되면 남겨 주신 연락처로 알려 드립니다.',
  IN_REVIEW: '담당자가 이 물품을 대 줄 공급사를 찾고 있습니다. 등록되면 남겨 주신 연락처로 알려 드립니다.',
  REGISTERED: '요청하신 물품을 세모네모에 등록했습니다.',
  REJECTED: '이번에는 등록하지 못했습니다.',
  CANCELED: '취소한 요청입니다.',
}

/** 담당자가 답을 낸 뒤에는 거둘 것이 없다. */
export const CANCELABLE_ITEM_REQUEST_STATUSES: readonly ItemRequestStatus[] = ['RECEIVED', 'IN_REVIEW']

/**
 * 요청이 이어진 몰 상품. 세모가 단가도 주지만 받지 않는다 — 공급가액이라 부가세 포함가로 보이는 상품 화면과
 * 다른 값이 된다. 가격은 상품 화면에서 본다.
 */
export interface RegisteredItem {
  id: string
  name: string
  unit: string | null
  manufacturer: string | null
  imageUrl: string | null
}

export interface ItemRequest {
  id: string
  /** 사람이 부르는 번호. 예) RQ261217-0001 */
  requestNo: string
  status: ItemRequestStatus
  url: string
  title: string
  quantity: string | null
  memo: string | null
  /** 담당자가 남긴 안내(등록하지 못한 까닭 등) */
  replyNote: string | null
  createdAt: string
  registeredAt: string | null
  /** 등록된 상품. 등록 전이거나 지금은 팔지 않으면 null */
  item: RegisteredItem | null
}

/** 손님이 적은 칸 그대로 — 화면과 서버가 같은 규칙(`item-request-validate.ts`)으로 본다. */
export interface ItemRequestDraft {
  /** 주소 또는 쇼핑몰 «공유하기» 로 복사한 글 */
  link: string
  title: string
  quantity: string
  memo: string
  organizationName: string
  contactName: string
  contactPhone: string
  contactEmail: string
}

/** 몰 → 세모. 명의(ownerKey)는 서버 라우트가 세션에서 채운다. */
export interface CreateItemRequestInput {
  clientRequestKey: string
  url: string
  title: string
  quantity?: string
  memo?: string
  organizationName?: string
  contactName: string
  contactPhone?: string
  contactEmail?: string
}

const DAY_MS = 24 * 60 * 60 * 1000
/** 몰 홈에서 «등록됐어요» 를 보이는 동안 */
export const REGISTERED_NOTICE_DAYS = 14

/** 등록됐는데 아직 안 산 것 — 최근 등록 순, 같은 상품은 한 번. 산 뒤에도 사라고 하지 않는다. */
export function itemsWaitingToBuy(
  requests: ItemRequest[],
  orders: { status: string; createdAt: string; items: { itemId: string }[] }[],
  now: number,
): ItemRequest[] {
  const seen = new Set<string>()
  return requests
    .filter(request => {
      if (request.status !== 'REGISTERED' || !request.item || !request.registeredAt) return false
      const registeredAt = Date.parse(request.registeredAt)
      if (!(now - registeredAt < REGISTERED_NOTICE_DAYS * DAY_MS)) return false
      const itemId = request.item.id
      return !orders.some(
        order =>
          order.status !== 'CANCELED' &&
          Date.parse(order.createdAt) >= registeredAt &&
          order.items.some(line => line.itemId === itemId),
      )
    })
    .sort((a, b) => Date.parse(b.registeredAt as string) - Date.parse(a.registeredAt as string))
    .filter(request => {
      const itemId = (request.item as RegisteredItem).id
      if (seen.has(itemId)) return false
      seen.add(itemId)
      return true
    })
}
