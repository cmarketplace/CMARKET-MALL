import { RevealCard, RevealSection, RevealTitle } from './SectionReveal'

/**
 * 셋 — 결제. 기관과 기업이 서로 다르게 낸다는 것을 반씩 나눈 면으로 보여 준다.
 *
 * 지금 운영에서 되는 것만 적는다(`CheckoutView.tsx`): 발주기관은 세금계산서 후불을 고를 수 있고, 기업은
 * 카드·포인트로 먼저 낸다. 포인트를 카드로 충전하는 팝업(몰 #27)은 아직 운영에 없어 적지 않는다.
 */
export default function PointPayment() {
  return (
    <RevealSection id="payment" className="bg-white py-20 sm:py-32">
      <div className="container-landing">
        <RevealTitle>
          <p className="landing-point text-primary">POINT 3</p>
          <h2 className="landing-h2 mt-4">
            결제는 하던 대로
            <br />
            하시면 됩니다
          </h2>
        </RevealTitle>

        <RevealCard className="mt-12 grid gap-4 sm:mt-16 lg:grid-cols-2 lg:gap-5">
          <div className="bg-mint text-ink flex min-h-[260px] flex-col justify-between rounded-[28px] p-7 sm:min-h-[360px] sm:p-11">
            <p className="text-xl font-semibold sm:text-2xl">발주기관</p>
            <div>
              <p className="text-[64px] leading-none font-semibold sm:text-[104px]">후불</p>
              <p className="mt-5 text-[17px] leading-[1.6] sm:text-xl">먼저 받고, 세금계산서로 나중에 결제할 수 있습니다.</p>
            </div>
          </div>
          <div className="bg-ink flex min-h-[260px] flex-col justify-between rounded-[28px] p-7 text-white sm:min-h-[360px] sm:p-11">
            <p className="text-xl font-semibold sm:text-2xl">기업</p>
            <div>
              <p className="text-[52px] leading-none font-semibold sm:text-[84px] xl:text-[96px]">카드·포인트</p>
              <p className="text-on-dark-muted mt-5 text-[17px] leading-[1.6] sm:text-xl">카드나 포인트로 바로 결제합니다.</p>
            </div>
          </div>
        </RevealCard>
      </div>
    </RevealSection>
  )
}
