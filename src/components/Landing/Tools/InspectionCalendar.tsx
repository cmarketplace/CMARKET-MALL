import { LEGAL_BASIS_NOTE, LEGAL_INSPECTIONS } from '@/config/legal-inspections'

/**
 * 법정 점검 주기 — 무엇을 얼마나 자주, 누가.
 *
 * 대상 규모를 반드시 함께 적는다. «모든 사무실이 해야 한다» 로 읽히면 거짓이 된다. 과태료 금액처럼
 * 확인하지 않은 말은 쓰지 않는다.
 */
export default function InspectionCalendar() {
  return (
    <div>
      <h3 className="text-text text-2xl leading-[1.35] font-semibold sm:text-[32px]">우리 건물, 점검할 때가 됐을까요?</h3>
      <ul className="mt-7 grid gap-2.5 sm:gap-4 lg:grid-cols-2">
        {LEGAL_INSPECTIONS.map(inspection => (
          <li key={inspection.key} className="rounded-2xl bg-white px-5 py-5 last:lg:col-span-2 sm:px-7 sm:py-6">
            <p className="text-text text-lg font-semibold sm:text-xl">{inspection.name}</p>
            <p className="text-primary mt-1.5 text-base leading-snug font-semibold sm:text-lg">{inspection.cycle}</p>
            <p className="text-muted-strong mt-3 text-sm leading-6 sm:text-base">
              <span className="text-muted">대상 </span>
              {inspection.appliesTo}
            </p>
            <p className="text-muted mt-1 text-sm">{inspection.law}</p>
          </li>
        ))}
      </ul>
      <p className="text-muted mt-5 text-sm">{LEGAL_BASIS_NOTE}</p>
    </div>
  )
}
