/**
 * 링크로 물품등록 요청의 모양과 어휘 — **클라이언트에서도 쓸 수 있는 부분**만(`request-types.ts` 와 같은 분리).
 *
 * 손님이 인터넷에서 본 상품 링크를 남기면 세모 담당자가 공급사를 찾아 이 몰에 올리고, 올라가면 세모가 손님에게
 * 벨·문자·이메일로 알린다. 손님은 그 물품을 몰에서 산다(2026-12-16 대표 결정 — 링크로 바로 사던 길을 대신한다).
 *
 * 정본은 세모 `/external/storefronts/{slug}/item-requests`(세모 #2167, `storefront-item-requests/presentation/dto/
 * item-request.dto.ts`). 아래 칸 이름·값은 그 DTO 와 **똑같이** 둔다 — 한쪽만 바꾸면 `item-requests.test.mjs` 가 깨진다.
 * 견적 요청(`request-types.ts`)과 원장이 다르다: 이쪽의 끝은 견적서가 아니라 «몰에 올라간 물품» 이다.
 */

/** 세모 `ITEM_REQUEST_STATUSES` 와 같은 차례 */
export const ITEM_REQUEST_STATUSES = ['RECEIVED', 'IN_REVIEW', 'REGISTERED', 'REJECTED', 'CANCELED'] as const

export type ItemRequestStatus = (typeof ITEM_REQUEST_STATUSES)[number]

export const ITEM_REQUEST_STATUS_LABEL: Record<ItemRequestStatus, string> = {
  RECEIVED: '접수',
  IN_REVIEW: '확인 중',
  REGISTERED: '등록 완료',
  REJECTED: '등록 못 함',
  CANCELED: '취소',
}

export const ITEM_REQUEST_STATUS_HINT: Record<ItemRequestStatus, string> = {
  RECEIVED: '담당자가 링크를 확인하기 전입니다. 등록되면 남겨 주신 휴대폰·이메일로 알려 드립니다.',
  IN_REVIEW: '담당자가 이 물품을 대 줄 공급사를 찾고 있습니다. 등록되면 남겨 주신 휴대폰·이메일로 알려 드립니다.',
  REGISTERED: '요청하신 물품을 세모네모에 등록했습니다. 바로 구매하실 수 있습니다.',
  REJECTED: '이번에는 등록하지 못했습니다.',
  CANCELED: '취소한 요청입니다.',
}

/** 손님이 거둘 수 있는 상태 — 세모 `CANCELABLE_STATUSES` 와 같다. 담당자가 끝낸 요청은 취소하지 않는다. */
export const CANCELABLE_ITEM_REQUEST_STATUSES: readonly ItemRequestStatus[] = ['RECEIVED', 'IN_REVIEW']

export function isItemRequestStatus(value: unknown): value is ItemRequestStatus {
  return ITEM_REQUEST_STATUSES.some(status => status === value)
}

/** 화면에 보일 이름. 세모가 모르는 상태를 보내면(새 상태가 먼저 배포된 경우) 지어내지 않고 «확인 중» 으로 접는다. */
export function itemRequestStatusLabel(status: string): string {
  return isItemRequestStatus(status) ? ITEM_REQUEST_STATUS_LABEL[status] : ITEM_REQUEST_STATUS_LABEL.IN_REVIEW
}

/** 세모 `RegisteredMallItemDto` — 요청이 이어진, 지금 이 몰에서 파는 물품 */
export interface RegisteredMallItem {
  id: string
  name: string
  /**
   * 세모가 주는 몰 판매가(원, **공급가액 — 부가세 별도**). 화면에는 보이지 않는다: 상품 화면은 부가세 포함가라
   * 두 값이 다르게 읽힌다. 가격은 «구매하러 가기» 로 연 상품 화면에서 본다(세모 등록 알림 문자도 같은 까닭으로 가격을 뺀다).
   */
  price: number
  unit: string | null
  manufacturer: string | null
  imageUrl: string | null
}

/** 세모 `ItemRequestDto` */
export interface ItemRequest {
  id: string
  /** 사람이 부르는 번호. 예) RQ261217-0001 */
  requestNo: string
  status: ItemRequestStatus
  url: string
  title: string
  quantity: string | null
  memo: string | null
  /** 담당자가 남긴 안내(등록 못 하는 이유 등). 손님에게 보인다. */
  replyNote: string | null
  createdAt: string
  registeredAt: string | null
  /** 등록된 물품. 등록 전이거나 지금은 팔지 않으면 null */
  item: RegisteredMallItem | null
}

/** 세모 `ItemRequestListDto` — 최근 것부터 100건 */
export interface ItemRequestList {
  items: ItemRequest[]
}

/** 세모 `ItemRequestDoneDto` */
export interface ItemRequestDone {
  success: boolean
}

/**
 * 세모 `CreateItemRequestDto` — 몰 서버 → 세모 본문.
 * 명의(`ownerKey`)는 서버 라우트가 **세션에서** 채운다. 본문으로 받으면 남의 이름으로 요청이 선다.
 */
export interface SemoCreateItemRequestBody {
  ownerKey: string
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

/** 몰 화면이 보낸 것을 검사한 값 — 세모 본문에서 `ownerKey` 만 빠졌다. */
export type CreateItemRequestInput = Omit<SemoCreateItemRequestBody, 'ownerKey'>

/** 손님이 적은 칸 그대로 — 화면과 서버 라우트가 같은 규칙(`item-request-validate.ts`)으로 본다. */
export interface ItemRequestDraft {
  /** 주소, 또는 쇼핑몰 앱 «공유하기» 로 복사한 글 그대로 */
  link: string
  title: string
  quantity: string
  memo: string
  organizationName: string
  contactName: string
  contactPhone: string
  contactEmail: string
}
