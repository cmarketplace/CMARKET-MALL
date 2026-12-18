import Link from 'next/link'
import { LogIn } from 'lucide-react'

import StatusPanel, { STATUS_PRIMARY } from '@/components/Status/StatusPanel'
import { loginPathFor } from '@/lib/login-messages'

/**
 * 몰 API 가 401 을 돌려줬다 — 로그인(몰 세션, auth.ts 의 1시간)이 끝났다.
 *
 * «상품을 불러오지 못했습니다 · 잠시 후 다시» 로 두면 손님은 기다렸다가 같은 실패를 또 본다.
 * 다시 로그인하는 길만 열고, 로그인한 뒤 `next`(보던 주소)로 돌아오게 한다.
 */
export default function LoginExpiredNotice({ next }: { next: string }) {
  return (
    <StatusPanel
      icon={LogIn}
      title="로그인이 끝났습니다"
      as="h2"
      role="alert"
      actions={
        <Link href={loginPathFor(next)} className={STATUS_PRIMARY}>
          다시 로그인
        </Link>
      }
    >
      다시 로그인하면 보던 화면으로 돌아옵니다.
    </StatusPanel>
  )
}
