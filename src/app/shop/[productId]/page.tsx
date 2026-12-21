import Image from "next/image";
import Link from "next/link";
import { CloudOff } from "lucide-react";
import { notFound } from "next/navigation";
import { after } from "next/server";

import ShopNav from "@/components/Shop/ShopNav";
import ShopStatusPage from "@/components/Shop/ShopStatusPage";
import RetryButton from "@/components/Status/RetryButton";
import StatusPanel, { STATUS_SECONDARY } from "@/components/Status/StatusPanel";
import DetailStatusIcon from "@/components/Shop/ProductDetail/DetailStatusIcon";
import ProductPurchase from "@/components/Shop/ProductDetail/ProductPurchase";
import ProductDetailTabs from "@/components/Shop/ProductDetail/ProductDetailTabs";
import ProductReactionBar from "@/components/Shop/ProductDetail/ProductReactionBar";
import ProductReviews from "@/components/Shop/ProductDetail/ProductReviews";
import { linkBuyEnabled } from "@/config/link-buy";
import { reactionsEnabled } from "@/config/reactions";
import {
  fetchProductWithOffers,
  fetchRelatedProducts,
  isStubCatalog,
  maskForViewer,
  maskProducts,
  SemoFeedError,
} from "@/lib/catalog";
import { forViewer, forViewerList } from "@/lib/direct-offers";
import { attachSocialProof } from "@/lib/reactions-server";
import { semoRecordView } from "@/lib/semo-reactions";
import { getShopMember } from "@/lib/shop-member";
import { attachLinkBasis } from "@/lib/semo-link-items";

interface ProductDetailPageProps {
  params: Promise<{ productId: string }>;
}

// «누가 보는가» 에 따라 실명이 가려지므로 요청마다 그린다.
export const dynamic = "force-dynamic";

export default async function ProductDetailPage({ params }: ProductDetailPageProps) {
  const { productId } = await params;

  /*
   * 필요한 것만 부른다 — 상품+공급사별 값 / 같은 카테고리 추천 / 보는 사람.
   * 실명 가림은 **서버**에서 한다: 비로그인 응답에 이름이 실리면 소스보기로 보인다.
   */
  let loaded;
  let member;
  try {
    [loaded, member] = await Promise.all([fetchProductWithOffers(productId), getShopMember()]);
  } catch (error) {
    // 피드 장애는 목록·홈처럼 여기서도 화면으로 접는다. 던지면 상세만 500 이 되고, 손님은
    // «이 상품이 사라졌다» 로 읽는다(운영에서 실제로 났던 사고 — 키는 있는데 피드가 거절).
    if (!(error instanceof SemoFeedError)) throw error;
    console.error("[shop/detail]", error.message);
    return <FeedUnavailable />;
  }
  if (!loaded) notFound();
  // «링크로 바로 사기» 상품이면 수량별 단가 근거를 오퍼에 붙인다(스위치가 꺼져 있으면 그대로).
  if (linkBuyEnabled()) [loaded] = await attachLinkBasis([loaded]);

  const tier = member?.tier ?? null;
  // 반응 스위치(SHOP_REACTIONS)가 꺼져 있으면 아래 셋은 아무것도 하지 않는다 — 화면이 지금과 같다.
  const reactions = reactionsEnabled();
  // 발주기관은 직접 계약을 받는 업체의 값만 본다(대표 2026-12-22, `forViewer`) — 오퍼는 그대로라 공급사 카드는 받지 않는 업체도 보인다
  const [product] = await attachSocialProof([forViewer(maskForViewer(loaded, tier), member?.customerType)], member ?? null);
  if (reactions && member) {
    // 열람 기록(판매자 카드 «기관 N곳이 다시 봤어요» 의 원천) — 응답을 보낸 뒤에 남긴다.
    after(() => semoRecordView(member.memberKey, loaded.id));
  }
  // 추천은 곁들이는 칸이다 — 못 받아도 상세는 떠야 한다.
  const related = await fetchRelatedProducts(product.categoryId).catch((error: unknown) => {
    if (!(error instanceof SemoFeedError)) throw error;
    console.error("[shop/detail related]", error.message);
    return [];
  });
  const products = forViewerList(maskProducts(related, tier), member?.customerType).filter(item => item.id !== product.id);

  const detailSpecs = [
    ["제조사", product.manufacturer],
    ["브랜드", product.brand],
    ["단위", product.unit],
    ["규격", product.spec1],
    [product.codeLabel === "CAS" ? "CAS" : "재질·타입", product.spec2],
    ["패키징", product.spec3],
  ].filter((row): row is [string, string] => Boolean(row[1]));

  return (
    <main className="min-h-screen bg-white">
      <ShopNav showBack />

      <div className="container-shop pb-24 pt-6">
        <section className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,.9fr)_minmax(460px,1.1fr)] lg:gap-14 xl:gap-20">
          <div className="min-w-0">
            {/* 오른쪽 구매 칸이 길다 — 넓은 화면에서는 사진이 따라 내려와 왼쪽이 비지 않게 한다.
              * 흰 칸에 얇은 선(목록 카드와 같다). 사진은 안쪽 여백 안에서 가운데 맞춤이라 가로로 긴 사진도 위아래 회색 띠가 없다. */}
            <div className="relative aspect-square overflow-hidden rounded-[28px] bg-white shadow-[inset_0_0_0_1px_var(--color-border)] lg:sticky lg:top-32">
              <span className="absolute inset-[7%]">
                <Image
                  src={product.img}
                  alt={product.name}
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 45vw"
                  // 사진 전체를 보인다 — cover 는 가로로 긴 사진의 양 끝(상품 일부)을 잘랐다
                  className="object-contain transition-transform duration-700 hover:scale-[1.015]"
                />
              </span>
            </div>
          </div>

          <div className="flex min-w-0 flex-col">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase text-primary">{product.tag}</span>
              {/* 발주기관에게 파는 업체가 모두 직접 계약을 받지 않는 상품은 «구매 가능» 이 아니다(대표 2026-12-22) */}
              {product.directUnavailable ? (
                <span className="inline-flex items-center rounded-full bg-bg px-2.5 py-1 text-xs font-semibold text-muted-strong">
                  직접 계약 업체 없음
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-highlight-soft px-2.5 py-1 text-xs font-semibold text-highlight-strong">
                  <DetailStatusIcon variant="availability" className="h-[15px] w-[15px]" />
                  {product.offerCount > 1 ? `${product.offerCount}개 공급사 판매 중` : "구매 가능"}
                </span>
              )}
            </div>

            <h1 className="mt-5 max-w-2xl text-2xl font-semibold leading-[1.3] text-text break-keep wrap-anywhere sm:text-3xl">
              {product.name}
            </h1>

            {product.code && (
              <p className="mt-3 text-xs text-muted">
                {product.codeLabel || "품번"} <span className="ml-2 font-medium text-text">{product.code}</span>
              </p>
            )}

            {reactions && (
              <ProductReactionBar
                productId={product.id}
                productName={product.name}
                socialProof={product.socialProof ?? null}
              />
            )}

            {/* 가림은 보기 등급(tier), 발주기관 줄은 고객 유형 — 업체는 누구도 고르지 않는다(수량 기준 최저가로 정해짐). */}
            <ProductPurchase
              product={product}
              isStub={isStubCatalog()}
              restricted={tier !== "FULL"}
              canChooseSupplier={member?.customerType === "INSTITUTION"}
            />
          </div>
        </section>

        <ProductDetailTabs
          product={product}
          products={products}
          detailSpecs={detailSpecs}
          reviewsSection={reactions ? <ProductReviews productId={product.id} /> : undefined}
        />
      </div>
    </main>
  );
}

/**
 * 피드 장애 — «없는 상품»(`not-found.tsx`)과 다른 화면이다. 상품이 사라진 게 아니라 잠깐 못 받은 것이라
 * 그렇게 적고, «다시 시도» 로 같은 주소를 서버에서 다시 그린다.
 */
function FeedUnavailable() {
  return (
    <ShopStatusPage showBack>
      <StatusPanel
        icon={CloudOff}
        title="상품 정보를 불러오지 못했습니다"
        role="alert"
        actions={
          <>
            <RetryButton />
            <Link href="/shop" className={STATUS_SECONDARY}>
              몰 홈으로
            </Link>
          </>
        }
      >
        세모 물품관리시스템 연결이 잠시 끊겼습니다. 상품이 없어진 것은 아닙니다. 잠시 후 다시 시도해 주세요.
      </StatusPanel>
    </ShopStatusPage>
  );
}
