import { personStores } from '@/lib/person-store'

/**
 * 월 예산 — 담당자가 적어 두는 이 브라우저만의 값(`BudgetWidget`). 사람마다 따로다(`person-store.ts`).
 *
 * 기관 예산 시스템과 이어지기 전의 자리표시다. 사무실 PC 를 여럿이 쓰면 앞사람이 적은 예산이 다음
 * 사람 홈에 떴다 — 주인은 장바구니와 같다(`useShop().cartOwner`). 사람 구분 없이 쓰던 예전 키는 처음
 * 들어온 사람이 한 번 이어받는다. 예전 값은 숫자 글자(`"3000000"`)라 그대로 읽힌다.
 */
export const monthlyBudgetStoreFor = personStores<number | null>(
  'cpoint.monthlyBudget',
  null,
  value => {
    const amount = typeof value === 'number' ? value : NaN
    return Number.isFinite(amount) && amount > 0 ? amount : null
  },
  { legacy: 'adopt' },
)
