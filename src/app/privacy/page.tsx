import type { Metadata } from 'next'

import LegalDocument from '@/components/Landing/LegalDocument'
import { PRIVACY } from '@/config/legal/privacy'
import { TENANT } from '@/config/tenant'

export const metadata: Metadata = {
  title: `개인정보처리방침 | ${TENANT.shopName}`,
  description: PRIVACY.intro,
}

export default function PrivacyPage() {
  return <LegalDocument document={PRIVACY} />
}
