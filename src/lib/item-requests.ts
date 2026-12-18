import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { PostpaidMallError } from '@/lib/postpaid-mall-stub'
import {
  CANCELABLE_ITEM_REQUEST_STATUSES,
  type CreateItemRequestInput,
  type ItemRequest,
} from '@/lib/item-request-types'
import { isSemoConfigured } from '@/lib/semo-api'
import { RequestLedgerMissingError, semoRequestFetch } from '@/lib/semo-request-fetch'

/**
 * 물품등록 요청 클라이언트 — **서버 전용.** 세모 `/external/storefronts/{slug}/item-requests`.
 *
 * 채번·상태·상품 잇기·등록 알림(문자·이메일·벨)은 전부 세모가 한다. 몰은 접수·목록·취소만 부른다.
 * 세모 키가 없는 환경에서는 `var/mall-item-requests-stub.json` 에 남긴다 — 아무에게도 전달되지 않는다.
 */

export async function createItemRequest(ownerKey: string, input: CreateItemRequestInput): Promise<ItemRequest> {
  if (!isSemoConfigured()) return stubCreate(ownerKey, input)
  return semoRequestFetch<ItemRequest>('/item-requests', {
    method: 'POST',
    body: JSON.stringify({ ownerKey, ...input }),
  })
}

/** 최근 100건. 세모에 이 기능이 아직 없으면 남긴 요청도 없다 — 빈 목록이다. */
export async function listItemRequests(ownerKey: string, timeoutMs?: number): Promise<ItemRequest[]> {
  if (!isSemoConfigured()) return stubRows().filter(row => row.ownerKey === ownerKey).map(publicView)
  try {
    const page = await semoRequestFetch<{ items: ItemRequest[] }>(
      `/item-requests?ownerKey=${encodeURIComponent(ownerKey)}`,
      undefined,
      timeoutMs,
    )
    return page.items
  } catch (error) {
    if (error instanceof RequestLedgerMissingError) return []
    throw error
  }
}

export async function cancelItemRequest(ownerKey: string, id: string): Promise<void> {
  if (!isSemoConfigured()) return stubCancel(ownerKey, id)
  await semoRequestFetch<{ success: boolean }>(`/item-requests/${encodeURIComponent(id)}/cancel`, {
    method: 'POST',
    body: JSON.stringify({ ownerKey }),
  })
}

/* ── 로컬 스텁 ─────────────────────────────────────────────────────── */

type StubRow = ItemRequest & { ownerKey: string; clientRequestKey: string }

const STORE_PATH = path.join(process.cwd(), 'var', 'mall-item-requests-stub.json')
const globalStore = globalThis as unknown as { __mallItemRequestsStub?: StubRow[] }

function stubRows(): StubRow[] {
  if (globalStore.__mallItemRequestsStub) return globalStore.__mallItemRequestsStub
  let rows: StubRow[] = []
  try {
    const parsed: unknown = JSON.parse(readFileSync(STORE_PATH, 'utf8'))
    if (Array.isArray(parsed)) rows = parsed as StubRow[]
  } catch {
    // 첫 실행이거나 파일이 깨졌다 — 빈 목록에서 시작한다.
  }
  globalStore.__mallItemRequestsStub = rows
  return rows
}

function saveRows(rows: StubRow[]): void {
  globalStore.__mallItemRequestsStub = rows
  try {
    mkdirSync(path.dirname(STORE_PATH), { recursive: true })
    writeFileSync(STORE_PATH, JSON.stringify(rows, null, 2), 'utf8')
  } catch {
    // 파일을 못 쓰는 환경에서는 메모리로만.
  }
}

function publicView(row: StubRow): ItemRequest {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { ownerKey, clientRequestKey, ...rest } = row
  return rest
}

function stubCreate(ownerKey: string, input: CreateItemRequestInput): ItemRequest {
  const rows = stubRows()
  const existing = rows.find(row => row.ownerKey === ownerKey && row.clientRequestKey === input.clientRequestKey)
  if (existing) return publicView(existing)

  const seq = rows.length + 1
  const row: StubRow = {
    id: `stub-item-${seq}`,
    requestNo: `RQ-LOCAL-${String(seq).padStart(4, '0')}`,
    status: 'RECEIVED',
    url: input.url,
    title: input.title,
    quantity: input.quantity ?? null,
    memo: input.memo ?? null,
    replyNote: null,
    createdAt: new Date().toISOString(),
    registeredAt: null,
    item: null,
    ownerKey,
    clientRequestKey: input.clientRequestKey,
  }
  saveRows([row, ...rows])
  return publicView(row)
}

function stubCancel(ownerKey: string, id: string): void {
  const rows = stubRows()
  const row = rows.find(entry => entry.id === id && entry.ownerKey === ownerKey)
  if (!row) throw new PostpaidMallError(404, '요청을 찾을 수 없습니다.')
  if (row.status === 'CANCELED') return
  if (!CANCELABLE_ITEM_REQUEST_STATUSES.includes(row.status)) {
    throw new PostpaidMallError(409, '이미 처리가 끝난 요청이라 취소할 수 없습니다.')
  }
  saveRows(rows.map(entry => (entry.id === id ? { ...entry, status: 'CANCELED' as const } : entry)))
}
