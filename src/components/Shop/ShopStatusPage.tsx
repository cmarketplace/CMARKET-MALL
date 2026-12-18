import ShopNav from './ShopNav'

/**
 * 몰 안 안내 화면의 껍데기 — 몰 머리말·메뉴를 그대로 두어, 길을 잃어도 메뉴로 바로 나갈 수 있게 한다.
 * 없는 화면 · 없는 상품 · 불러오기 실패 · 화면 오류 · 다시 로그인이 같이 쓴다.
 */
export default function ShopStatusPage({ children, showBack = false }: { children: React.ReactNode; showBack?: boolean }) {
  return (
    <main className="min-h-screen bg-white">
      <ShopNav showBack={showBack} />
      <div className="container-shop pb-24">{children}</div>
    </main>
  )
}
