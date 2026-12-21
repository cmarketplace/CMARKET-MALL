import Image from 'next/image'
import Link from 'next/link'

import Price from '../Price'
import type { Product } from '../product.data'
import { productCustomerPrice, productPriceNote } from '@/lib/offer-pricing'

interface RecommendedProductsProps {
  products: Product[]
  currentProductId: string
  className?: string
}

export default function RecommendedProducts({
  products,
  currentProductId,
  className = 'mt-14',
}: RecommendedProductsProps) {
  const recommendedProducts = products.filter(product => product.id !== currentProductId).slice(0, 6)

  if (recommendedProducts.length === 0) return null

  return (
    <section className={`${className} border-t border-bg bg-white px-5 py-10 sm:px-7`}>
      <h2 className="text-text text-xl font-bold">추천 상품</h2>

      <div className="mt-8 grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
        {recommendedProducts.map(product => (
          <Link key={product.id} href={`/shop/${product.id}`} className="group">
            {/* Image */}
            {/* 목록 카드와 같은 사진 칸 — 흰 면·얇은 선, 사진은 안쪽 여백 안 가운데 */}
            <div className="relative aspect-square overflow-hidden rounded-[20px] bg-white shadow-[inset_0_0_0_1px_var(--color-border)]">
              <span className="absolute inset-[9%]">
                <Image
                  src={product.img}
                  alt={product.name}
                  fill
                  sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, (max-width: 1280px) 20vw, 16.66vw"
                  className="object-contain transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                />
              </span>
            </div>

            {/* Info */}
            <div className="px-1 pt-4">
              <h3 className="text-text line-clamp-2 text-sm leading-snug font-semibold sm:text-base">
                {product.name}
              </h3>

              {/* 발주기관에게 직접 계약 업체가 없는 상품은 값 대신 그 말(대표 2026-12-22) */}
              {product.directUnavailable ? (
                <p className="text-muted-strong mt-2 text-sm font-semibold">직접 계약 업체 없음</p>
              ) : (
                <Price price={productCustomerPrice(product)} note={productPriceNote(product)} className="mt-2" />
              )}
            </div>
          </Link>
        ))}
      </div>
    </section>
  )
}
