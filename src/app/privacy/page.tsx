import type { Metadata } from 'next'

import PolicyPending from '@/components/Landing/PolicyPending'
import { TENANT } from '@/config/tenant'

/** 글이 확정되기 전이라 검색에 걸리지 않게 둔다. 본문이 들어오면 `robots` 를 지운다. */
export const metadata: Metadata = {
  title: `개인정보처리방침 | ${TENANT.shopName}`,
  robots: { index: false },
}

export default function PrivacyPage() {
  return <PolicyPending title="개인정보처리방침" />
}
