import type { Metadata } from 'next'

import LegalDocument from '@/components/Landing/LegalDocument'
import { TERMS } from '@/config/legal/terms'
import { TENANT } from '@/config/tenant'

export const metadata: Metadata = {
  title: `이용약관 | ${TENANT.shopName}`,
  description: TERMS.intro,
}

export default function TermsPage() {
  return <LegalDocument document={TERMS} />
}
