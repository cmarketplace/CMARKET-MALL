import { TENANT } from '@/config/tenant'

/**
 * 문의처 — `tenant.ts` 에 있는 운영자 전화·메일(바닥글과 같은 값)만 쓴다.
 * 운영 시간·담당 부서 같은 값은 설정에 없어서 적지 않는다(지어내지 않는다).
 * 이름·전화·메일은 저마다 한 덩어리로 둔다 — 좁은 화면에서 메일 주소가 가운데서 끊기지 않게.
 */
export default function ContactLine({ lead = '계속 안 되면 알려 주세요.' }: { lead?: string }) {
  const { tel, email } = TENANT.business

  return (
    <p className="text-muted text-sm leading-6 break-keep">
      {lead}
      <br />
      <span className="whitespace-nowrap">{TENANT.companies.operator.name}</span>{' '}
      <a href={`tel:${tel}`} className="text-muted-strong hover:text-primary font-semibold whitespace-nowrap underline underline-offset-2">
        {tel}
      </a>
      {' · '}
      <a href={`mailto:${email}`} className="text-muted-strong hover:text-primary font-semibold whitespace-nowrap underline underline-offset-2">
        {email}
      </a>
    </p>
  )
}
