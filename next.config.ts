import type { NextConfig } from "next";

/**
 * 모든 응답에 붙이는 보안 머리말.
 *
 *  - `frame-ancestors 'self'` · `X-Frame-Options` — 남의 사이트가 이 몰을 틀(iframe) 안에 넣어 로그인한 사람의
 *    클릭을 훔치지 못하게 한다(주문·취소·구매확정이 버튼 한 번이다). 씨마켓도 이 몰을 틀에 넣지 않는다 —
 *    사이드바에서 화면 전환으로 넘어온다.
 *  - `nosniff` — 오류 본문·내려받는 파일을 브라우저가 스크립트로 추측해 실행하지 않게.
 *  - `Referrer-Policy` — 바깥 링크(«링크로 바로 사기»)로 나갈 때 주문번호·검색어가 든 주소 전체를 넘기지 않는다.
 *
 * 스크립트 출처를 묶는 CSP(`script-src`)는 여기 넣지 않았다 — Next 인라인 스크립트에 nonce 를 다는 작업이 따로
 * 필요하고, 틀리면 화면이 통째로 선다.
 */
const SECURITY_HEADERS = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
];

const nextConfig: NextConfig = {
  // 응답마다 «Next.js 로 만들었다» 를 알릴 이유가 없다.
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
  images: {
    /**
     * 최적화한 사진(`/_next/image`)을 7일 담아 둔다(Next 16 기본 4시간). 목록 한 쪽에 사진 120장이 실려, 4시간마다 다시
     * 줄이고 브라우저가 다시 받는 값이 컸다. 더 길게(30일) 두지 않는 것은 공급사 «사진 고치기»가 같은 주소로
     * 덮어쓰는지 아직 모르기 때문이다 — 틀려도 옛 사진이 남는 기간이 짧은 쪽(12-22 수노).
     *
     * **사진을 바꿀 땐 파일 이름(주소)을 바꾼다.** 이 캐시는 지울 길이 없다(node_modules/next/dist/docs …/image.md
     * «There is no mechanism to invalidate the cache» — 캐시 키는 주소·폭·품질·형식뿐, 파일 내용이 아니다). 응답도
     * `Cache-Control: public, max-age=<이 값>, must-revalidate` 로 나가 브라우저가 그동안 다시 묻지 않는다 — 같은 이름으로
     * 덮어쓴 사진은 이미 본 사람에게 최대 7일 옛 사진으로 남는다(#70 처럼). 주소 뒤 `?v=` 는 `localPatterns` 없이는
     * 막히므로(Next 16) 이름을 바꾼다. 세모 저장소의 공급사 사진도 같은 주소로 덮어쓰면 같은 일이 난다.
     * SVG(분류 그림·목업·사진 없음 그림)는 최적화를 거치지 않고 그대로 나가 이 값과 상관없다(next/image 기본 로더).
     */
    minimumCacheTTL: 7 * 24 * 60 * 60,
    /**
     * 세모 피드가 내려주는 상품 사진의 호스트.
     *
     * next/image 는 allowlist 에 없는 원격 호스트를 최적화하지 않고 `_next/image` 가
     * 400 을 낸다 — 이미지가 «깨진» 게 아니라 요청 자체가 거부된다. 그래서 여기에
     * 올리지 않으면 피드에 URL 이 있어도 화면에는 안 나온다.
     *
     * **`product-image.ts` 의 `ALLOWED_IMAGE_SOURCES` 와 같이 움직여야 한다.** 한쪽만 늘리면
     * 그 호스트의 사진이 통째로 사라진다(그때는 대표 이미지로 떨어지는 게 낫다).
     */
    remotePatterns: [
      {
        protocol: "https",
        hostname: "image.officedepot.co.kr",
        pathname: "/**",
      },
      // 우체국 B2B몰 — 선장품·생활/주방 사진
      {
        protocol: "https",
        hostname: "image.epost.go.kr",
        pathname: "/btob/**",
      },
      // 세모 저장소(운영·스테이징) — 공급사가 올려 승인된 사진
      {
        protocol: "https",
        hostname: "iznoxdtmpthtdjrzglsp.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
      {
        protocol: "https",
        hostname: "ywujufqyvpxmboxvqvhs.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
    ],
  },
};

export default nextConfig;
