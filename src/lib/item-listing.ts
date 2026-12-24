import type { ProductListing } from '@/components/Shop/product.data'
import { remoteImage } from '@/lib/product-image'

/**
 * 물품 등록 정보(세모 #2265, 대표 2026-12-23) — 추가 사진·상세 이미지·상세 설명·유의사항을 화면이 쓸 모양으로 고른다.
 *
 * 세모는 **상품 하나를 볼 때만** 이 칸을 싣는다(목록에는 없다). 칸이 없거나 비면 `null` 을 돌려주고,
 * 화면은 그때 아무것도 더 그리지 않는다 — 옛 세모와 붙어도 지금 화면 그대로다.
 * 화면·네트워크 없이 시험하려고 `semo-feed.ts` 밖에 둔다(`item-listing.test.mjs`).
 */

/** 세모 한도(추가 사진 9장·상세 이미지 10장)와 같다 — 더 오면 앞에서부터 이만큼만 쓴다 */
export const MAX_EXTRA_IMAGES = 9
export const MAX_DETAIL_IMAGES = 10

/** 세모 응답에서 이 파일이 읽는 칸(`StorefrontItemResponseDto`) */
export interface ListingFields {
  extraImageUrls?: unknown
  detailImageUrls?: unknown
  description?: unknown
  notice?: unknown
}

/**
 * 사진 주소 목록 — 화면에 쓸 수 있는 주소만(허용 호스트·https, `remoteImage`), 겹치는 주소는 한 번만, 순서는 그대로.
 * 허용 밖 주소를 넘기면 `_next/image` 가 400 을 내 깨진 그림이 보인다 — 그럴 바엔 뺀다.
 */
export function listingImages(value: unknown, max: number, skip: readonly string[] = []): string[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>(skip)
  const out: string[] = []
  for (const item of value) {
    const url = typeof item === 'string' ? remoteImage(item) : null
    if (!url || seen.has(url)) continue
    seen.add(url)
    out.push(url)
    if (out.length >= max) break
  }
  return out
}

/** 일반 글 — 앞뒤 빈칸을 떼고, 빈 글은 없음으로. HTML 로 그리지 않는다(화면은 줄바꿈만 살린다) */
export function listingText(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\r\n?/g, '\n').trim() : ''
}

/** 세모 상품 한 줄 → 등록 정보. 보일 것이 하나도 없으면 null */
export function toListing(row: ListingFields, mainImage?: string | null): ProductListing | null {
  // 대표 사진과 같은 주소가 추가 사진에 또 있으면 같은 그림이 두 번 보인다
  const extraImages = listingImages(row.extraImageUrls, MAX_EXTRA_IMAGES, mainImage ? [mainImage] : [])
  const detailImages = listingImages(row.detailImageUrls, MAX_DETAIL_IMAGES)
  const description = listingText(row.description)
  const notice = listingText(row.notice)
  if (extraImages.length === 0 && detailImages.length === 0 && !description && !notice) return null
  return { extraImages, detailImages, description, notice }
}

/** 업체가 적은 유의사항(오퍼의 `supplierNotice`) — 빈 글은 null */
export function supplierNoticeOf(value: unknown): string | null {
  return listingText(value) || null
}
