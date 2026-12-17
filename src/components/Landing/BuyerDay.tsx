import Image from 'next/image'

import { RevealCard, RevealSection, RevealTitle } from './SectionReveal'

/**
 * «내 얘기네» — 구매 담당자의 하루를 시간 순서로 적는다.
 *
 * 손님 후기가 아니라 흔한 상황이다. 따옴표를 붙이거나 이름을 달아 누가 한 말처럼 보이게 하지 않는다.
 * 사진은 생성 이미지(견적서를 견주는 손)이고 고객 사진이 아니다.
 */
const DAY: { time: string; title: string; body: string }[] = [
  { time: '09:20', title: '토너 하나에 전화 세 통', body: '견적 좀 보내 주세요. 같은 말을 업체마다 되풀이합니다.' },
  { time: '14:00', title: '업체마다 다른 견적서', body: '양식도 단위도 달라서 엑셀에 다시 옮겨 적습니다.' },
  { time: '17:40', title: '의무구매 실적이 모자라다는 연락', body: '어느 업체에서 사야 인정되는지 또 찾아봅니다.' },
]

export default function BuyerDay() {
  return (
    <RevealSection className="bg-white py-20 sm:py-32">
      <div className="container-landing grid gap-12 lg:grid-cols-[1fr_1.05fr] lg:gap-20">
        <RevealTitle className="lg:sticky lg:top-28 lg:self-start">
          <h2 className="landing-h2">
            물건 하나 사는데
            <br />
            하루가 다 갑니다
          </h2>
          <div className="relative mt-9 aspect-[3/2] overflow-hidden rounded-lg sm:mt-12">
            <Image
              src="/images/landing/quote-comparison.webp"
              alt="책상에 견적서 여러 장을 펼쳐 놓고 하나씩 비교하는 모습"
              fill
              sizes="(min-width: 1024px) 600px, 92vw"
              className="object-cover grayscale"
            />
          </div>
        </RevealTitle>

        <RevealCard className="lg:pt-6">
          <ol>
            {DAY.map(item => (
              <li key={item.time} className="border-border border-t py-8 last:border-b sm:py-11">
                <time className="text-primary text-lg font-semibold tabular-nums sm:text-xl">{item.time}</time>
                <h3 className="text-text mt-2 text-[26px] leading-[1.32] font-semibold sm:text-4xl">{item.title}</h3>
                <p className="text-muted mt-3 text-base leading-[1.7] sm:text-lg">{item.body}</p>
              </li>
            ))}
          </ol>
        </RevealCard>
      </div>
    </RevealSection>
  )
}
