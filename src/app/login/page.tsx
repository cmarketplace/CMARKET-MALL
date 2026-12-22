import { redirect } from 'next/navigation'

import { signInWithCmarket } from '@/app/actions/auth'
import { LoginErrorNotice } from '@/app/login/LoginErrorNotice'
import { SignInButton } from '@/app/login/SignInButton'
import { auth } from '@/auth'
import { SemoNemoLogo } from '@/components/Landing/SemoNemoLogo'
import { TENANT } from '@/config/tenant'
import { IS_SSO_CONFIGURED, isAllowedGroup, safeNextPath } from '@/lib/shop-auth'

/**
 * 로그인 화면.
 *
 * 비로그인으로 몰(`/shop`)에 오면 `proxy.ts` 가 여기로 보낸다(2026-09-08). 이 몰은 씨마켓
 * 회원만 이용할 수 있고, 그 사실과 회원가입 문을 한 화면에서 보여 준 뒤 씨마켓 로그인으로
 * 넘긴다. 씨마켓 사이드바에서 오는 무클릭 진입(`/api/auth/start`)은 이 화면을 거치지 않는다.
 * 기관 자격 거절·설정 미비·로그인 취소 후 복귀도 여기서 사유를 보고 다시 시도한다.
 */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>
}) {
  const { next, error } = await searchParams

  // 설정이 없으면 세션도 없다 — `auth()` 는 AUTH_SECRET 없이는 던진다. 먼저 접는다.
  if (!IS_SSO_CONFIGURED) {
    return (
      <LoginShell>
        <p className="text-muted-strong mt-5 text-base leading-7">
          로그인이 아직 열리지 않았습니다. 씨마켓 SSO 연동 값이 설정되면 이 화면에서 바로
          로그인할 수 있습니다.
        </p>
      </LoginShell>
    )
  }

  const session = await auth()

  // 이미 자격을 갖춘 세션이면 로그인 화면을 보여줄 이유가 없다.
  if (session?.user && isAllowedGroup(session.user.groupCode)) {
    redirect(safeNextPath(next))
  }

  return (
    <LoginShell>
      {/* 가독성(대표 12-22): 본문 16px 이상·진한 회색(muted-strong, 11.9:1)·넉넉한 줄 간격, 한 문단에 몰던 설명을
          짧은 문장으로 나눈다. 휴대폰에서도 같은 크기다. 문구의 뜻은 그대로다. */}
      <p className="text-text mt-7 text-2xl leading-snug font-bold">씨마켓 회원 로그인이 필요합니다</p>
      <p className="text-muted-strong mt-3 text-[17px] leading-7">
        세모네모는 씨마켓 회원만 이용할 수 있습니다.
      </p>

      <ul className="mt-5 space-y-3 rounded-2xl bg-[#f4f5f6] px-5 py-4 text-base leading-7">
        <li>
          <span className="text-text block font-bold">발주기관</span>
          <span className="text-muted-strong block">공급사별 단가를 비교해 업체와 직접 계약합니다.</span>
        </li>
        <li>
          <span className="text-text block font-bold">기업 회원</span>
          <span className="text-muted-strong block">씨마켓 포인트로 결제합니다.</span>
        </li>
      </ul>

      {/* 기업 회원이 «몰에 따로 가입해야 하나» 를 묻지 않게 — 로그인은 씨마켓 SSO 하나뿐이다(auth.ts) */}
      <p className="text-muted-strong mt-5 text-base leading-7">
        씨마켓에서 쓰는 아이디 그대로 로그인합니다. 이 몰에 따로 가입하지 않습니다.
      </p>

      {error === 'not_allowed' ? (
        <p className="mt-6 rounded-2xl bg-[#fdecec] px-4 py-3 text-base leading-7 text-[#b42318]">
          로그인은 되었지만 이 몰을 이용할 수 있는 기관 계정이 아닙니다. 담당자에게 문의해
          주세요.
        </p>
      ) : null}

      {error === 'not_configured' ? (
        <p className="mt-6 rounded-2xl bg-[#fdecec] px-4 py-3 text-base leading-7 text-[#b42318]">
          로그인 설정이 완료되지 않아 지금은 입장할 수 없습니다.
        </p>
      ) : null}

      {/* 위 둘 말고 Auth.js 가 붙여 오는 실패 이유(취소·오래된 로그인 창 등) + 연락처 */}
      <LoginErrorNotice code={error} />

      <form action={signInWithCmarket} className="mt-7">
        <input type="hidden" name="redirectTo" value={safeNextPath(next)} />
        <SignInButton label={error ? '다시 시도' : '씨마켓 계정으로 로그인'} />
      </form>

      {/* 가입 화면으로 바로 가는 주소가 아직 없어 씨마켓 홈페이지로 연다 — 글도 그렇게 적는다(tenant.ts).
          단추 아래에 줄을 긋고 따로 세워, 로그인 단추와 헷갈리지 않으면서 또렷하게 보이게 한다. */}
      <div className="border-border mt-6 border-t pt-5 text-center">
        <p className="text-muted-strong text-base leading-7">아직 씨마켓 회원이 아니라면</p>
        <a
          href={TENANT.signupUrl}
          target="_blank"
          rel="noreferrer"
          className="text-primary mt-1 inline-block text-base font-bold underline underline-offset-4"
        >
          씨마켓 홈페이지에서 회원가입<span className="sr-only">(새 창)</span>
        </a>
        <p className="text-muted-strong text-base leading-7">한 뒤 이용하세요.</p>
      </div>
    </LoginShell>
  )
}

/**
 * 로그인 화면의 껍데기. 자체 ID/PW 폼을 두지 않는다 — 자격증명이 두 벌로 갈리고,
 * 사용자가 씨마켓 비밀번호를 다른 도메인에 넣는 습관을 배운다(피싱 표면).
 */
function LoginShell({ children }: { children: React.ReactNode }) {
  return (
    // 몰과 같은 랜딩 색(.shop-theme) — 로그인 화면은 /shop 레이아웃 밖이라 여기서 따로 입힌다(옛 파란 단추 없앰)
    <main className="shop-theme bg-[#f4f5f6] flex min-h-screen items-center justify-center px-4 sm:px-6">
      <div className="w-full max-w-md rounded-2xl bg-white p-7 shadow-[0_18px_48px_rgba(25,31,40,0.08)] sm:p-10">
        <SemoNemoLogo title={TENANT.shopName} className="block h-8 w-auto text-[#343434]" />

        <h1 className="sr-only">{TENANT.shopName}</h1>

        {children}
      </div>
    </main>
  )
}
