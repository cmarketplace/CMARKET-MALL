import { isPrepaid, PAYMENT_METHOD_LABEL, type StorefrontOrder } from '@/lib/order-types'

/** 주문 취소를 누르기 전에 보일 말 — 무엇이 취소되고 얼마가 어디로 돌아오나. */
export interface CancelAsk {
  /** 처음 단추 — 업체가 여럿이면 «전체» 를 붙인다(한 업체 몫만 취소하는 «취소 확정» 과 헷갈리지 않게) */
  label: string
  question: string
  items: string
  refund: string
  confirmLabel: string
}

export function cancelAsk(
  order: Pick<StorefrontOrder, 'items' | 'totalPayable' | 'paymentMethod' | 'supplierCount'>,
): CancelAsk {
  const many = order.supplierCount > 1
  const label = many ? '주문 전체 취소' : '주문 취소'
  const first = order.items[0]?.name
  const rest = order.items.length - 1
  const what = first ? `${first}${rest > 0 ? ` 외 ${rest}종` : ''}` : '이 주문의 모든 품목'
  return {
    label,
    question: many ? `업체 ${order.supplierCount}곳의 주문을 모두 취소할까요?` : '이 주문을 취소할까요?',
    items: what,
    refund:
      isPrepaid(order.paymentMethod) && order.paymentMethod
        ? `취소하면 ${order.totalPayable.toLocaleString('ko-KR')}원이 ${PAYMENT_METHOD_LABEL[order.paymentMethod]}(으)로 돌아가요.`
        : '아직 결제한 금액이 없어 돌려받을 돈은 없어요.',
    confirmLabel: `네, ${label}`,
  }
}
