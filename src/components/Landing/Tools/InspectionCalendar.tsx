import { LEGAL_INSPECTIONS } from "@/config/legal-inspections";

/**
 * 법정 점검 주기 — 무엇을 얼마나 자주, 누가.
 *
 * 대상 규모를 반드시 함께 적는다. «모든 사무실이 해야 한다» 로 읽히면 거짓이 된다. 과태료 금액처럼
 * 확인하지 않은 말은 쓰지 않는다.
 *
 * 랜딩 도구 틀에 한 화면으로 들어가게 일곱 가지를 한 줄씩 줄였다(이름 · 주기 · 대상). 근거 법령은 줄에서
 * 빼고 마우스를 올리면 보이게 둔다.
 */
export default function InspectionCalendar() {
  return (
    <ul className="space-y-1.5">
      {LEGAL_INSPECTIONS.map((inspection) => (
        <li
          key={inspection.key}
          title={inspection.law}
          className="rounded-[16px] bg-white px-4 py-3"
        >
          <p className="text-text text-base font-semibold">
            {inspection.name}
            <span className="text-primary ml-2 text-sm font-semibold">
              {inspection.cycle}
            </span>
          </p>
          <p className="text-muted mt-0.5 text-xs leading-5">
            대상 {inspection.appliesTo}
          </p>
        </li>
      ))}
    </ul>
  );
}
