'use client'

import { useRef, useState, type KeyboardEvent } from 'react'
import { Calculator, CalendarCheck, Landmark, Wallet } from 'lucide-react'

import SectionHeading from '../SectionHeading'
import { RevealCard, RevealSection } from '../SectionReveal'
import BudgetFill from './BudgetFill'
import InspectionCalendar from './InspectionCalendar'
import MandatoryCalculator from './MandatoryCalculator'
import OrgPicks from './OrgPicks'

/**
 * 구매 담당자 도구 — 의무구매 계산 · 예산 채우기 · 기관별 품목 · 법정 점검.
 *
 * 예전 랜딩에서는 하나하나가 섹션이라 화면이 길었다. 첫 초안에서 모두 뺐다가 다시 넣기로 했고
 * (2026-12-17 대표 «기존 디자인을 해치지 않는 선에서 다시 추가»), 이야기 흐름이 늘어지지 않도록
 * 섹션 **하나**에 탭으로 모았다. 도구를 더할 때도 섹션을 늘리지 말고 여기에 탭으로 더한다.
 *
 * 숨은 탭도 지우지 않고 `hidden` 으로만 감춘다 — 계산하던 금액이 탭을 옮겼다 오면 사라지면 안 된다.
 *
 * «견적 받기» 단추는 두지 않는다. 요청 접수(세모 #2167·#2169)가 운영에 없어 눌러도 접수되지 않는다.
 */
const TOOLS = [
  { key: 'mandatory', icon: Calculator, label: '의무구매 계산', Panel: MandatoryCalculator },
  { key: 'budget', icon: Wallet, label: '남은 예산 채우기', Panel: BudgetFill },
  { key: 'org', icon: Landmark, label: '기관별 품목', Panel: OrgPicks },
  { key: 'inspection', icon: CalendarCheck, label: '법정 점검 주기', Panel: InspectionCalendar },
] as const

export default function BuyerTools() {
  const [active, setActive] = useState(0)
  const tabs = useRef<(HTMLButtonElement | null)[]>([])

  const onKeyDown = (event: KeyboardEvent) => {
    const last = TOOLS.length - 1
    const next = {
      ArrowRight: active === last ? 0 : active + 1,
      ArrowDown: active === last ? 0 : active + 1,
      ArrowLeft: active === 0 ? last : active - 1,
      ArrowUp: active === 0 ? last : active - 1,
      Home: 0,
      End: last,
    }[event.key]
    if (next === undefined) return
    event.preventDefault()
    setActive(next)
    tabs.current[next]?.focus()
  }

  return (
    <RevealSection id="tools" className="bg-white py-16 sm:py-24">
      <div className="container-content px-5 sm:px-10">
        <SectionHeading
          eyebrow="구매 담당자 도구"
          title={
            <>
              담당자가 챙길 일,
              <br />
              <span className="keyword-gradient-glow">한곳에</span> 모았습니다
            </>
          }
        />

        <RevealCard className="mt-12 sm:mt-14">
          <div role="tablist" aria-label="구매 담당자 도구" onKeyDown={onKeyDown} className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
            {TOOLS.map(({ key, icon: Icon, label }, i) => {
              const selected = i === active
              return (
                <button
                  key={key}
                  ref={el => {
                    tabs.current[i] = el
                  }}
                  type="button"
                  role="tab"
                  id={`tool-tab-${key}`}
                  aria-selected={selected}
                  aria-controls={`tool-panel-${key}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setActive(i)}
                  className={`flex min-h-[92px] cursor-pointer flex-col items-start justify-between gap-3 rounded-md p-4 text-left text-base font-semibold transition-colors sm:min-h-[128px] sm:p-6 sm:text-xl ${
                    selected ? 'bg-navy text-white' : 'bg-blue-tint text-text hover:bg-blue-tint-2'
                  }`}
                >
                  <Icon aria-hidden="true" className={`h-6 w-6 sm:h-7 sm:w-7 ${selected ? 'text-mint' : 'text-primary'}`} />
                  {label}
                </button>
              )
            })}
          </div>

          {TOOLS.map(({ key, Panel }, i) => (
            <div
              key={key}
              role="tabpanel"
              id={`tool-panel-${key}`}
              aria-labelledby={`tool-tab-${key}`}
              hidden={i !== active}
              tabIndex={0} // 누를 것이 없는 탭(법정 점검)도 키보드로 내용에 닿게 한다
              className="bg-blue-tint focus-visible:outline-primary mt-2.5 focus-visible:outline-2 rounded-lg p-5 sm:mt-4 sm:p-10 lg:p-12"
            >
              <Panel />
            </div>
          ))}
        </RevealCard>
      </div>
    </RevealSection>
  )
}
