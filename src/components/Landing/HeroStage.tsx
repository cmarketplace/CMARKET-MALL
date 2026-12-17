'use client'

import Image from 'next/image'
import { useEffect, useState } from 'react'
import { Pause, Play } from 'lucide-react'

import { SHOWCASE_CATEGORIES } from '@/config/category-showcase'

/**
 * 첫 장면의 무대 — 네모 위에 상품이 서고, 업체 세 곳의 가격표가 차례로 붙은 뒤 가장 낮은 가격이 살아난다.
 *
 * 세모네모가 하는 일(한 상품을 여러 업체가 팔고, 그 가격을 견줘 산다)을 글보다 먼저 눈으로 보게 하려는 것이다.
 * 도형은 이름에서 왔다: 네모는 상품이 서는 자리, 세모는 그 뒤에서 방향을 만든다.
 *
 * 가격은 **예시**다. 공개 화면이라 실제 단가를 싣지 않으며, 예시라는 말을 무대 바로 밑에 항상 적어 둔다.
 * 업체 이름도 지어내지 않고 «업체 가·나·다» 로 둔다.
 *
 * 저절로 넘어가므로 멈춤 단추를 둔다. 상품을 직접 고르면 그 자리에서 멈춘다.
 */
const ROTATE_MS = 4600

const OFFERS: Record<string, [number, number, number]> = {
  office: [128_000, 119_000, 108_000],
  post: [46_500, 43_900, 39_800],
  reagent: [84_000, 79_500, 71_000],
  snack: [58_000, 54_500, 49_900],
  supplies: [97_000, 91_000, 83_500],
}

const SUPPLIERS = ['업체 가', '업체 나', '업체 다']

/** 가격표 자리 — 낮을수록 앞으로 나온다. 마지막 줄이 가장 낮은 가격이다. */
const TAG_SPOTS = [
  'top-[7%] left-0 sm:left-[-4%]',
  'top-[30%] right-0 sm:right-[-5%]',
  'bottom-[6%] left-[4%] sm:left-[-7%]',
]

const won = (value: number) => value.toLocaleString('ko-KR')

export default function HeroStage() {
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(true)

  useEffect(() => {
    if (!playing) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = setTimeout(() => setIndex(current => (current + 1) % SHOWCASE_CATEGORIES.length), ROTATE_MS)
    return () => clearTimeout(timer)
  }, [index, playing])

  const current = SHOWCASE_CATEGORIES[index]
  const prices = OFFERS[current.id]
  const gap = Math.max(...prices) - Math.min(...prices)

  return (
    <div className="relative mx-auto w-full max-w-[600px]">
      <div className="relative aspect-square">
        {/* 세모 */}
        <div
          aria-hidden="true"
          className="absolute top-0 right-[14%] h-[40%] w-[46%] bg-mint [clip-path:polygon(50%_0,100%_100%,0_100%)]"
        />
        {/* 네모 — 상품마다 색이 바뀐다 */}
        <div
          aria-hidden="true"
          className="absolute inset-x-[9%] top-[15%] bottom-[9%] rounded-[36px] transition-colors duration-700 sm:rounded-[48px]"
          style={{ backgroundColor: current.tile }}
        />

        {SHOWCASE_CATEGORIES.map((category, i) => (
          <Image
            key={category.id}
            src={category.image}
            alt={i === index ? category.label : ''}
            aria-hidden={i !== index}
            fill
            sizes="(min-width: 1024px) 600px, 90vw"
            priority={i === 0}
            className={`object-contain p-[13%] pt-[17%] transition-[opacity,transform] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              i === index ? 'scale-100 opacity-100' : 'scale-90 opacity-0'
            }`}
          />
        ))}

        <ul key={current.id} aria-label={`${current.label} 예시 가격`}>
          {prices.map((price, i) => {
            const lowest = i === prices.length - 1
            return (
              <li
                key={SUPPLIERS[i]}
                className={`animate-tag-in absolute rounded-2xl px-4 py-3 shadow-[0_18px_40px_rgba(8,4,32,0.34)] sm:px-5 sm:py-4 ${TAG_SPOTS[i]} ${
                  lowest ? 'bg-mint text-ink' : 'bg-white text-text'
                }`}
                style={{ animationDelay: `${250 + i * 420}ms` }}
              >
                <span className={`block text-xs font-semibold sm:text-sm ${lowest ? 'text-ink' : 'text-muted'}`}>
                  {SUPPLIERS[i]}
                  {lowest && ' · 가장 낮은 가격'}
                </span>
                <span
                  className={`block leading-tight font-semibold tabular-nums ${
                    lowest ? 'text-[28px] sm:text-[40px]' : 'text-xl sm:text-2xl'
                  }`}
                >
                  {won(price)}
                  <span className="ml-0.5 text-[0.6em]">원</span>
                </span>
              </li>
            )
          })}
        </ul>
      </div>

      <div className="mt-5 flex items-center justify-between gap-3">
        <div role="group" aria-label="예시 상품 고르기" className="flex gap-2">
          {SHOWCASE_CATEGORIES.map((category, i) => (
            <button
              key={category.id}
              type="button"
              aria-label={category.label}
              aria-pressed={i === index}
              onClick={() => {
                setIndex(i)
                setPlaying(false)
              }}
              className={`relative h-12 w-12 cursor-pointer overflow-hidden rounded-xl transition sm:h-14 sm:w-14 ${
                i === index ? 'ring-mint ring-2 ring-offset-2 ring-offset-ink' : 'opacity-60 hover:opacity-100'
              }`}
              style={{ backgroundColor: category.tile }}
            >
              <Image src={category.image} alt="" fill sizes="56px" className="object-contain p-1.5" />
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setPlaying(value => !value)}
          aria-label={playing ? '자동 넘김 멈추기' : '자동으로 넘기기'}
          className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/25 text-white/80 transition-colors hover:border-white/60 hover:text-white"
        >
          {playing ? <Pause size={16} /> : <Play size={16} />}
        </button>
      </div>

      <p className="text-on-dark-muted mt-4 text-sm">
        {current.label}, 업체에 따라 <strong className="text-mint font-semibold">{won(gap)}원</strong> 차이
        <span className="text-on-dark-subtle block sm:inline">
          <span className="hidden sm:inline"> · </span>이해를 돕기 위한 예시 가격입니다
        </span>
      </p>
    </div>
  )
}
