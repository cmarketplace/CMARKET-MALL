import type { CatalogOffer, Product } from '@/components/Shop/product.data'
import { isStubCatalog } from '@/lib/catalog'
import type { LinkItemBasis, LinkItemRefresh } from '@/lib/link-items-types'
import { resolveSemoApi, storefrontUrl } from '@/lib/semo-api'

/**
 * 전에 링크로 담아 팔던 상품(«대신 사 드림» 오퍼)의 단가 근거 — **서버 전용.**
 *
 *   POST /external/storefronts/{slug}/link-items/refresh  주문 직전 다시 읽기
 *   POST /external/storefronts/{slug}/link-items/basis    가격 근거(장바구니 수량별 단가)
 *
 * 링크로 새로 담는 길은 2026-12-16 결정으로 없앴다 — 링크는 물품등록 요청으로 받는다(`item-requests.ts`).
 * 세모 키가 없는 환경(로컬 스텁 카탈로그)에는 링크 상품이 없으므로 빈 값을 준다.
 */

export class LinkItemsError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'LinkItemsError'
  }
}

const TIMEOUT_MS = 40_000

interface SemoErrorBody {
  success?: boolean
  data?: unknown
  message?: string | string[]
  error?: { code?: string; message?: string }
}

async function semoPost<T>(pathname: string, body: unknown, timeoutMs = TIMEOUT_MS): Promise<T> {
  const config = resolveSemoApi()
  const response = await fetch(storefrontUrl(config, pathname), {
    method: 'POST',
    headers: { 'X-API-Key': config.apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
    cache: 'no-store',
  })
  const payload = (await response.json().catch(() => null)) as (SemoErrorBody & { data?: T }) | null
  const raw = payload?.error?.message ?? payload?.message
  const message = Array.isArray(raw) ? raw.join(' ') : raw
  if (response.status === 404 && (!message || /^Cannot (GET|POST) /.test(message))) {
    console.error('[link-items] 세모에 URL 담기 경로가 없습니다(404):', pathname)
    throw new LinkItemsError(503, 'LINK_ITEMS_NOT_READY', '상품 가격을 다시 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.')
  }
  if (!response.ok || payload?.success === false || payload?.data === undefined) {
    throw new LinkItemsError(
      response.status >= 400 ? response.status : 502,
      payload?.error?.code ?? 'LINK_ITEMS_FAILED',
      message || `세모 응답 오류 (${response.status})`,
    )
  }
  return payload.data
}

/* ── 공개 함수 ─────────────────────────────────────────────────────── */

export async function refreshLinkItems(itemIds: string[]): Promise<LinkItemRefresh[]> {
  const ids = uniqueIds(itemIds, 30)
  if (ids.length === 0 || isStubCatalog()) return []
  const data = await semoPost<{ items: LinkItemRefresh[] }>('/link-items/refresh', { itemIds: ids })
  return data.items
}

export async function fetchLinkBasis(itemIds: string[]): Promise<LinkItemBasis[]> {
  const ids = uniqueIds(itemIds, 60)
  if (ids.length === 0 || isStubCatalog()) return []
  const data = await semoPost<{ items: LinkItemBasis[] }>('/link-items/basis', { itemIds: ids }, 10_000)
  return data.items
}

function uniqueIds(ids: string[], max: number): string[] {
  return [...new Set(ids.filter(id => /^[0-9a-zA-Z:-]{6,64}$/.test(id)))].slice(0, max)
}

/** 근거 → 오퍼에 붙일 모양 */
export function toOfferBasis(basis: LinkItemBasis): NonNullable<CatalogOffer['link']> {
  return {
    offeringId: basis.offeringId,
    url: basis.url,
    shopName: basis.shopName,
    linkPrice: basis.linkPrice,
    shipping: basis.shipping,
    errandFee: basis.errandFee,
    priceMethod: basis.priceMethod,
    readAt: basis.readAt,
    includeVat: basis.includeVat,
  }
}

/**
 * 상품들의 링크 오퍼에 가격 근거를 붙인다(장바구니 `ids=` 모드). 근거가 없거나 세모가 안 되면 받은 그대로 —
 * 그때 장바구니는 수량 1 기준 단가로 보이고, 주문 확정 금액은 세모가 수량별로 다시 정한다(더 싸지기만 한다).
 */
export async function attachLinkBasis(products: Product[]): Promise<Product[]> {
  if (products.length === 0) return products
  let basis: LinkItemBasis[] = []
  try {
    basis = await fetchLinkBasis(products.map(product => product.id))
  } catch (error) {
    console.error('[link-items basis]', error instanceof Error ? error.message : error)
    return products
  }
  if (basis.length === 0) return products
  const byOffering = new Map(basis.map(row => [row.offeringId, row]))
  const representative = new Map(basis.filter(row => row.isRepresentative).map(row => [row.itemId, row]))

  return products.map(product => {
    const offers = product.offers ?? []
    if (offers.length > 0) {
      const next = offers.map(offer => {
        const row = byOffering.get(offer.offerId)
        return row ? { ...offer, link: toOfferBasis(row) } : offer
      })
      return { ...product, offers: next }
    }
    const row = representative.get(product.id)
    return row ? { ...product, offers: [linkOffer(row.offeringId, product.basePrice, row)] } : product
  })
}

function linkOffer(offeringId: string, price: number, basis: LinkItemBasis): CatalogOffer {
  return {
    offerId: offeringId,
    price,
    priceRank: 1,
    supplierId: null,
    supplierName: null,
    leadDays: null,
    minQuantity: null,
    tiers: [],
    trend: [],
    trustScore: null,
    recentAwards: null,
    directPurchase: false,
    shippingFee: null,
    freeShippingOver: null,
    link: toOfferBasis(basis),
  }
}
