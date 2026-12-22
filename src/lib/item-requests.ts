import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import {
  CANCELABLE_ITEM_REQUEST_STATUSES,
  type CreateItemRequestInput,
  type ItemRequest,
  type ItemRequestDone,
  type ItemRequestList,
} from '@/lib/item-request-types'
import { semoItemRequestBody } from '@/lib/item-request-validate'
import { isRequestStub } from '@/lib/mall-requests'
import { PostpaidMallError } from '@/lib/postpaid-mall-stub'
import { RequestLedgerMissingError, semoRequestFetch } from '@/lib/semo-request-fetch'

/**
 * 링크로 물품등록 요청 클라이언트 — **서버 전용.** 세모 `/external/storefronts/{slug}/item-requests`(세모 #2167).
 *
 *   POST /item-requests                  남기기(같은 clientRequestKey 로 다시 보내면 처음 요청을 돌려준다)
 *   GET  /item-requests?ownerKey=…       내 요청 — 최근 것부터 100건, 등록된 요청에는 지금 살 수 있는 물품이 붙는다
 *   POST /item-requests/{id}/cancel      거두기 — 접수·확인 중일 때만
 *
 * 채번·상태·물품 잇기·등록 알림(벨·문자·이메일)·관리자 메일은 전부 세모가 한다. 몰은 남기기·목록·거두기만 부른다.
 * 세모 키가 없는 환경에서는 `var/mall-item-requests-stub.json` 에 남긴다 — **아무에게도 전달되지 않는다**
 * (화면이 그 사실을 적는다, `isRequestStub`).
 */

/** 세모 `ParseUUIDPipe` 와 같은 모양 — 아니면 세모까지 가지 않고 «없음» 이다. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isItemRequestId(id: string): boolean {
  return UUID.test(id)
}

export async function createItemRequest(ownerKey: string, input: CreateItemRequestInput): Promise<ItemRequest> {
  if (isRequestStub()) return stubCreate(ownerKey, input)
  return semoRequestFetch<ItemRequest>('/item-requests', {
    method: 'POST',
    body: JSON.stringify(semoItemRequestBody(ownerKey, input)),
  })
}

/**
 * 최근 100건. 세모에 이 경로가 아직 없으면 남긴 요청도 있을 수 없다 — 빈 목록이다.
 * 몰 홈(등록 알림 띠)은 `timeoutMs` 를 짧게 준다 — 세모가 느려도 첫 화면이 기다리지 않게.
 */
export async function listItemRequests(ownerKey: string, timeoutMs?: number): Promise<ItemRequest[]> {
  if (isRequestStub()) return stubRows().filter(row => row.ownerKey === ownerKey).map(publicView)
  try {
    const page = await semoRequestFetch<ItemRequestList>(`/item-requests?ownerKey=${encodeURIComponent(ownerKey)}`, undefined, timeoutMs)
    return page.items
  } catch (error) {
    if (error instanceof RequestLedgerMissingError) return []
    throw error
  }
}

export async function cancelItemRequest(ownerKey: string, id: string): Promise<void> {
  if (!isItemRequestId(id)) throw new PostpaidMallError(404, '물품등록 요청을 찾을 수 없습니다.')
  if (isRequestStub()) return stubCancel(ownerKey, id)
  await semoRequestFetch<ItemRequestDone>(`/item-requests/${encodeURIComponent(id)}/cancel`, {
    method: 'POST',
    body: JSON.stringify({ ownerKey }),
  })
}

/* ── 로컬 스텁 원장 ───────────────────────────────────────────────── */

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
    // 첫 실행이거나 파일이 깨졌다 — 빈 원장에서 시작한다.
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

  const row: StubRow = {
    id: randomUUID(),
    requestNo: `RQ-LOCAL-${String(rows.length + 1).padStart(4, '0')}`,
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
  if (!row) throw new PostpaidMallError(404, '물품등록 요청을 찾을 수 없습니다.')
  if (row.status === 'CANCELED') return
  if (!CANCELABLE_ITEM_REQUEST_STATUSES.includes(row.status)) {
    throw new PostpaidMallError(409, '이미 처리가 끝난 요청이라 취소할 수 없습니다.')
  }
  saveRows(rows.map(entry => (entry.id === id ? { ...entry, status: 'CANCELED' as const } : entry)))
}
