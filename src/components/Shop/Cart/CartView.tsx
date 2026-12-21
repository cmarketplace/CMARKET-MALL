"use client";

import { useEffect, useState } from "react";
import { Info, X } from "lucide-react";

import { syncPrices } from "@/lib/cart";

import ShopNav from "@/components/Shop/ShopNav";
import CartItem from "@/components/Shop/Cart/CartItem";
import CartSummary from "@/components/Shop/Cart/CartSummary";
import CombinationModes from "@/components/Shop/Cart/CombinationModes";
import DirectContractNote from "@/components/Shop/Cart/DirectContractNote";
import EmptyCart from "@/components/Shop/Cart/EmptyCart";
import RecommendedCarousel from "@/components/Shop/RecommendedCarousel";
import type { Product } from "@/components/Shop/product.data";
import { useShop } from "@/app/providers/ShopProvider";
import { useCartCombination } from "@/components/Shop/Cart/useCartCombination";
import type { CustomerType } from "@/lib/order-types";
import { cartSyncChangeText, describeCartSync, removedMessage, restoreCartLines, type CartSyncChange } from "@/lib/cart-feedback";
import { productCustomerPrice } from "@/lib/offer-pricing";
import { showToast } from "@/lib/shop-toast";

interface CartViewProps {
  /** 장바구니 하단 추천 상품. 피드를 못 불러오면 빈 배열이 오고 캐러셀은 렌더되지 않는다. */
  products: Product[];
  /** 예시 카탈로그로 도는 화면인가 — 조합 표 옆에 «예시» 를 붙인다. */
  isStub: boolean;
  /**
   * 발주기관 / 공급기업(공급사·직원). 서버가 세션 역할로 정한다. 공급기업은 업체 조합을 고르지 않는다 —
   * 공급사 실명이 보이는 직원(보기 FULL)이어도 조합 카드 없이 최저가로 계산한다.
   */
  customerType: CustomerType;
}

export default function CartView({ products, isStub, customerType }: CartViewProps) {
  const { removeFromCart } = useShop();
  const isCompany = customerType === "COMPANY";
  const {
    cartItems,
    selected,
    inputs,
    result,
    byMode,
    canSingle,
    plan,
    setMode,
    toggleSelect,
    setAllSelected,
  } = useCartCombination({ lowestOnly: isCompany });

  // 되돌리기(다시 담기)와 «맞추면서 바뀐 것» 안내
  const { addToCart } = useShop();
  const [syncChanges, setSyncChanges] = useState<CartSyncChange[]>([]);

  /*
   * 담아 둔 값은 «담던 순간» 의 사본이다. 며칠 전에 담은 줄이 그대로 남아 있으면
   * 합계가 지금 값과 다르므로, 이 화면이 열릴 때 한 번 최신값으로 맞춘다.
   * **공급사별 값도 이때 붙는다** — 목록에서 담은 상품은 오퍼가 비어 있어 조합을 계산할 수 없다.
   */
  useEffect(() => {
    void syncPrices().then(diff => {
      // 맞추면서 줄을 빼거나 값을 바꿨으면 말한다 — 말없이 바뀌면 손님은 담은 게 사라졌다고 읽는다.
      // 가격 잣대는 목록·상세가 보이는 고객 단가(부가세 포함 · 면세 그대로)다 — 공급가액으로 말하면 화면 값과 10% 어긋난다.
      if (diff) setSyncChanges(describeCartSync(diff.before, diff.after, productCustomerPrice));
    });
  }, []);

  // 줄 빼기(«−»·×·선택삭제)는 «되돌리기» 와 함께 — 실수로 뺀 줄을 다시 찾아 담지 않게(문제 36).
  const removeWithUndo = (productIds: string[]) => {
    const removed = cartItems.filter(item => productIds.includes(item.product.id));
    if (removed.length === 0) return;
    removed.forEach(item => removeFromCart(item.product.id));
    showToast(removedMessage(removed), {
      label: "되돌리기",
      onClick: () => restoreCartLines(removed, { addToCart, removeFromCart }),
    });
  };

  const isEmpty = cartItems.length === 0;
  const allSelected = !isEmpty && selected.length === cartItems.length;
  // 고를 업체가 없으면(제한 고객·오퍼 하나뿐) 조합 카드는 의미가 없다. 공급기업은 고를 권한이 없다.
  const hasChoices = !isCompany && cartItems.some(item => (item.product.offers ?? []).length > 1);
  const anonymous = !cartItems.some(item => (item.product.offers ?? []).some(offer => offer.supplierId));
  const assignedById = new Map(result.lines.map(line => [line.product.id, line]));

  return (
    <main className="min-h-screen bg-white">
      <ShopNav showBack />

      <div className="container-shop flex min-h-[calc(100svh-4rem)] flex-col py-10 lg:py-14">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-text text-xl font-semibold tracking-[-0.03rem]">
              장바구니{!isEmpty && ` · ${cartItems.length}품목`}
            </h1>
            {!isEmpty && (
              <p className="text-muted mt-2 text-sm">
                {hasChoices
                  ? "업체는 품목마다 가장 싼 곳(최저가 조합) 또는 한 업체(업체 최소화)로 정해집니다. 줄마다 직접 고를 수도 있고, 고른 줄은 방식이 바꾸지 않습니다."
                  : isCompany && !anonymous
                    ? "업체는 수량 기준 최저가로 자동 배정됩니다(씨마켓 구매대행). 주문은 씨마켓 안전결제로 진행됩니다."
                    : isCompany
                      ? "세모네모 판매가로 담겼습니다. 주문은 씨마켓 안전결제로 진행됩니다."
                      : "업체와 직접 계약하고, 대금은 업체마다 세금계산서로 후불 결제합니다."}
              </p>
            )}
          </div>
          {isStub && !isEmpty && (
            <span className="bg-highlight-soft text-highlight-strong rounded-full px-3 py-1 text-xs font-semibold">
              예시 데이터
            </span>
          )}
        </div>

        {syncChanges.length > 0 && (
          <div role="status" className="bg-blue-tint mt-6 flex items-start gap-3 rounded-xl px-4 py-3.5 text-sm sm:px-5">
            <Info size={18} strokeWidth={1.8} className="text-primary mt-0.5 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-text font-semibold">장바구니를 지금 판매 정보로 맞췄습니다</p>
              <ul className="text-muted-strong mt-1 space-y-1 leading-6">
                {syncChanges.map(change => (
                  <li key={`${change.kind}:${change.id}`}>
                    <strong className="text-text font-semibold">{change.name}</strong> — {cartSyncChangeText(change)}
                  </li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              onClick={() => setSyncChanges([])}
              aria-label="안내 닫기"
              className="text-muted hover:text-text -mt-2 -mr-2 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors"
            >
              <X size={16} strokeWidth={2} />
            </button>
          </div>
        )}

        {isEmpty ? (
          <div className="mt-8">
            <EmptyCart />
          </div>
        ) : (
          <div className="mt-8 grid items-start gap-8 lg:grid-cols-[1fr_360px]">
            <section className="space-y-3">
              {hasChoices && (
                <CombinationModes
                  mode={plan.mode}
                  byMode={byMode}
                  canSingle={canSingle}
                  onChange={setMode}
                  pinnedCount={result.lines.filter(line => line.pinned).length}
                />
              )}

              {/* 전체선택 줄 — 상태가 아니라 도구 줄이라 민트 대신 랜딩 연회색 면 */}
              <div className="flex items-center justify-between gap-4 rounded-xl bg-[#f4f5f6] px-5 py-3.5 sm:px-6">
                <label className="text-text flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={() => setAllSelected(!allSelected)}
                    aria-label="전체 선택"
                    className="accent-primary h-[18px] w-[18px] cursor-pointer"
                  />
                  전체선택
                  <span className="text-muted font-normal">
                    ({selected.length}/{cartItems.length})
                  </span>
                </label>

                <button
                  type="button"
                  onClick={() => removeWithUndo(selected.map(item => item.product.id))}
                  disabled={selected.length === 0}
                  className="text-muted hover:text-text flex min-h-11 cursor-pointer items-center text-sm transition-colors disabled:cursor-default disabled:opacity-40"
                >
                  선택삭제
                </button>
              </div>

              {cartItems.map(item => {
                const assigned = assignedById.get(item.product.id);
                const isSelected = Boolean(assigned);
                // 선택 해제된 줄은 조합에 없다 — 표시는 최저가 조합 기준으로 흐리게 그린다.
                const line =
                  assigned ??
                  byMode.best!.lines.find(candidate => candidate.product.id === item.product.id) ??
                  null;
                if (!line) return null;
                return (
                  <div key={item.product.id} className={isSelected ? undefined : "opacity-55"}>
                    <CartItem
                      line={line}
                      selected={isSelected}
                      onToggleSelect={toggleSelect}
                      onRemove={productId => removeWithUndo([productId])}
                      canChoose={!isCompany}
                    />
                    {!isCompany && <DirectContractNote product={item.product} />}
                  </div>
                );
              })}
            </section>

            <CartSummary
              result={result}
              mode={plan.mode}
              anonymous={anonymous}
              safeOnly={isCompany}
              inputs={inputs}
            />
          </div>
        )}

        {/* 담은 상품과 같은 분류를 앞에 — 장바구니는 브라우저에 있어, 받아 둔 추천 후보 안에서 차례만 바꾼다 */}
        <RecommendedCarousel
          products={products}
          excludeIds={cartItems.map(item => item.product.id)}
          relatedTo={cartItems.map(item => item.product)}
          className="mt-auto pt-14"
        />
      </div>
    </main>
  );
}
