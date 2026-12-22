import ContactLine from '@/components/Status/ContactLine'
import { loginErrorMessage } from '@/lib/login-messages'

/**
 * 로그인이 실패해서 돌아왔을 때 — 왜 안 됐는지(사람 말) + 계속 안 되면 어디로 묻는지.
 *
 * 화면이 자기 문구로 따로 적는 코드(입장 기관 아님 · 설정 없음)는 이유 칸을 비우고 연락처만 붙인다.
 * 코드 → 문구 표는 `lib/login-messages.ts`.
 */
export function LoginErrorNotice({ code }: { code: string | undefined }) {
  if (!code) return null
  const reason = loginErrorMessage(code)

  return (
    <>
      {reason ? (
        <p role="alert" className="mt-6 rounded-2xl bg-[#fdecec] px-4 py-3 text-base leading-7 break-keep text-[#b42318]">
          {reason}
        </p>
      ) : null}
      <div className="mt-3">
        <ContactLine />
      </div>
    </>
  )
}
