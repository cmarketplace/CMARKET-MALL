import { groupSupplierParts, isLivePart, isReplacedPart, partListNote, partSupplierLabel } from '@/lib/order-parts'
import type { StorefrontOrder } from '@/lib/order-types'

/**
 * 주문 내역(목록)의 업체 몫 요약 — 업체마다 한 줄: 이름 · 업체 주문번호 · 할 일(또는 지금 단계) · 금액.
 * 누르기는 주문 상세에서 한다. 몫이 없는 주문(옛 세모)은 아무것도 그리지 않는다. 서버 컴포넌트에서 그린다(훅 없음).
 */
export default function PartsSummary({ order }: { order: StorefrontOrder }) {
  const view = groupSupplierParts(order)
  if (!view) return null

  return (
    <ul aria-label="업체별 주문" className="mt-3 space-y-1.5">
      {view.parts.map(group => {
        const { part } = group
        const live = isLivePart(part)
        const note = partListNote(group)
        return (
          <li
            key={part.unitId}
            className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm ${live ? 'bg-white' : 'bg-bg'}`}
          >
            <span className="min-w-0">
              <span className={`block truncate font-medium ${live ? 'text-text' : 'text-muted'}`}>
                {partSupplierLabel(order, part)}
              </span>
              <span className="text-muted block font-mono text-xs break-all">{part.supplierOrderNo}</span>
            </span>
            <span className="flex shrink-0 flex-col items-end gap-0.5 text-right">
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                  note.todo
                    ? 'bg-primary text-white'
                    : part.status === 'DECLINED'
                      ? 'bg-[#FDECEC] text-[#B3261E]'
                      : 'bg-bg text-muted-strong'
                }`}
              >
                {note.text}
              </span>
              {/* 다른 업체로 바뀐 몫의 금액은 이어받은 몫에 있다 */}
              {!isReplacedPart(part) && (
                <span className={`text-xs font-semibold ${live ? 'text-text' : 'text-muted line-through'}`}>
                  {part.amount.toLocaleString('ko-KR')}원
                </span>
              )}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
