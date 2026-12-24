"use client";

import Image from "next/image";
import { useState } from "react";

interface ProductGalleryProps {
  /** 대표 사진 + 추가 사진(순서대로). 두 장 이상일 때만 이 컴포넌트를 쓴다 */
  images: string[];
  name: string;
}

/**
 * 상품 사진 여러 장(세모 #2265 «추가 사진») — 큰 사진 한 장과 그 아래 작은 사진 줄.
 * 큰 사진 칸은 사진이 한 장일 때의 칸(`page.tsx`)과 같은 모양이다. 작은 사진을 누르면 큰 사진이 바뀐다.
 */
export default function ProductGallery({ images, name }: ProductGalleryProps) {
  const [index, setIndex] = useState(0);
  const current = images[Math.min(index, images.length - 1)];

  return (
    <div className="lg:sticky lg:top-32">
      <div className="relative aspect-square overflow-hidden rounded-[28px] bg-white shadow-[inset_0_0_0_1px_var(--color-border)]">
        <span className="absolute inset-[7%]">
          <Image
            key={current}
            src={current}
            alt={index === 0 ? name : `${name} 사진 ${index + 1}`}
            fill
            priority={index === 0}
            sizes="(max-width: 1024px) 100vw, 45vw"
            className="object-contain"
          />
        </span>
      </div>
      <ul aria-label="상품 사진" className="mt-3 grid grid-cols-5 gap-2 sm:grid-cols-6">
        {images.map((src, i) => (
          <li key={src}>
            <button
              type="button"
              aria-label={`사진 ${i + 1} 보기`}
              aria-pressed={i === index}
              onClick={() => setIndex(i)}
              className={`relative block aspect-square w-full cursor-pointer overflow-hidden rounded-xl bg-white transition-shadow ${
                i === index
                  ? "shadow-[inset_0_0_0_2px_var(--color-primary)]"
                  : "shadow-[inset_0_0_0_1px_var(--color-border)] hover:shadow-[inset_0_0_0_1px_var(--color-muted)]"
              }`}
            >
              <span className="absolute inset-[10%]">
                <Image src={src} alt="" fill sizes="96px" className="object-contain" />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
