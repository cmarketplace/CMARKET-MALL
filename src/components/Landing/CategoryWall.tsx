import Image from 'next/image'
import Link from 'next/link'
import { ArrowUpRight } from 'lucide-react'

import { SHOWCASE_CATEGORIES } from '@/config/category-showcase'

import { RevealCard, RevealSection, RevealTitle } from './SectionReveal'

/**
 * 상품 진열 — 다섯 갈래를 한꺼번에 편다.
 *
 * 예전에는 저절로 흐르는 띠라 휴대폰에서 한 장만 보였고, 나머지가 있는 줄 몰랐다.
 * 누르면 몰 검색으로 간다. 검색어를 왜 분류 이름으로 두지 않는지는 `category-showcase.ts` 에 적어 두었다.
 */
const SPANS = ['col-span-2 lg:col-span-7', 'lg:col-span-5', 'lg:col-span-4', 'lg:col-span-4', 'lg:col-span-4']

export default function CategoryWall() {
  return (
    <RevealSection id="categories" className="bg-blue-tint py-20 sm:py-32">
      <div className="container-landing">
        <RevealTitle>
          <h2 className="landing-h2">
            사무실부터 실험실,
            <br />
            현장까지 채웁니다
          </h2>
        </RevealTitle>

        <RevealCard className="mt-10 grid grid-cols-2 gap-3 sm:mt-14 sm:gap-5 lg:grid-cols-12">
          {SHOWCASE_CATEGORIES.map((category, i) => (
            <Link
              key={category.id}
              href={`/shop/products?q=${encodeURIComponent(category.query)}`}
              className={`group relative flex h-[230px] flex-col justify-between overflow-hidden rounded-[24px] p-5 sm:h-[340px] sm:p-8 ${SPANS[i]}`}
              style={{ backgroundColor: category.tile }}
            >
              <span className="text-ink relative z-10 flex items-start justify-between gap-2">
                <span className="text-xl leading-tight font-semibold sm:text-[32px]">{category.label}</span>
                <ArrowUpRight aria-hidden="true" className="h-6 w-6 shrink-0 transition-transform group-hover:translate-x-1 group-hover:-translate-y-1 sm:h-8 sm:w-8" />
              </span>
              <span
                aria-hidden="true"
                className={`absolute right-0 bottom-0 ${i === 0 ? 'h-[82%] w-[72%]' : 'h-[68%] w-full sm:h-[74%]'}`}
              >
                <Image
                  src={category.image}
                  alt=""
                  fill
                  sizes="(min-width: 1024px) 560px, 60vw"
                  className="object-contain object-bottom p-2 transition-transform duration-500 ease-out group-hover:scale-105 sm:p-5"
                />
              </span>
            </Link>
          ))}
        </RevealCard>
      </div>
    </RevealSection>
  )
}
