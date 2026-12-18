import type { Metadata } from "next";
import localFont from "next/font/local";

import { TENANT } from "@/config/tenant";
import "./globals.css";

/*
 * 한글 글꼴 — Pretendard Variable 을 두 파일로 나눠 쓴다(`scripts/subset-font.py` 가 만든다).
 *
 * 예전에는 첫 화면마다 1.96MB 한 벌을 통째로 받았다. 이제 화면에 거의 늘 나오는 글자(영문·숫자·기호·
 * KS X 1001 한글 2,350자·이 저장소 화면 문구)만 담은 «자주» 파일을 먼저 받고, 그 밖의 글자(드문 음절·
 * 라틴 확장·가나 등)가 화면에 있을 때만 «나머지» 파일을 받는다. 두 파일을 합치면 원본 글자가 다 있어
 * 글자가 빠져 시스템 글꼴로 바뀌는 일이 없다.
 *
 *  - 자주: 미리 받는다(preload). unicode-range 는 맡는 블록 — 한글 음절 전체를 맡고, 파일에 없는
 *    음절은 다음 글꼴(나머지)로 넘어간다.
 *  - 나머지: 미리 받지 않는다. unicode-range 는 그 파일이 실제로 가진 글자만 — 원본에도 없는 글자
 *    (이모지·한자)는 맡지 않아 괜히 받지 않는다.
 *  - 둘 다 대체 글꼴 보정(adjustFontFallback)을 끈다. 켜 두면 «자주» 와 «나머지» 사이에 Arial 이 끼어
 *    나머지 파일에 있는 라틴 확장 글자를 Arial 로 그린다.
 *
 * 글꼴 이름: Pretendard 는 SIL OFL 1.1 이고 «Pretendard» 가 예약 이름이다. 자른 파일은 수정본이라
 * 파일·글꼴 이름을 «Semonemo Sans» 로 바꿨다(저작권·라이선스 표기는 파일 안에 그대로 있다).
 * unicode-range 값은 스크립트가 출력하는 값과 같아야 한다(`--check` 로 확인).
 */
const sansCommon = localFont({
  src: "./fonts/SemonemoSans-Common.woff2",
  variable: "--font-pretendard",
  display: "swap",
  weight: "45 920",
  adjustFontFallback: false,
  declarations: [
    {
      prop: "unicode-range",
      value: "U+0000-00FF, U+2000-206F, U+20A9, U+20AC, U+2100-215F, U+2190-21FF, U+2200-22FF, U+2460-24FF, U+25A0-25FF, U+2600-27BF, U+3000-303F, U+3131-318F, U+3200-33FF, U+AC00-D7A3, U+FEFF, U+FF01-FF5E",
    },
  ],
});

const sansRest = localFont({
  src: "./fonts/SemonemoSans-Rest.woff2",
  variable: "--font-pretendard-rest",
  display: "swap",
  weight: "45 920",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: "unicode-range",
      value: "U+0100-0148, U+014A-01C3, U+01C5-031E, U+0321-0377, U+037A-037F, U+0384-038A, U+038C, U+038E-03A1, U+03A3-03E1, U+03F0-049D, U+04A0-04FF, U+052F, U+0E3F, U+1D43, U+1D47-1D49, U+1D4D, U+1D4F-1D50, U+1D52, U+1D56-1D58, U+1D5B, U+1D62-1D65, U+1D9C, U+1DA0, U+1DBB, U+1DBF-1DF5, U+1DFC-1F15, U+1F18-1F1D, U+1F20-1F45, U+1F48-1F4D, U+1F50-1F57, U+1F59, U+1F5B, U+1F5D, U+1F5F-1F7D, U+1F80-1FB4, U+1FB6-1FC4, U+1FC6-1FD3, U+1FD6-1FDB, U+1FDD-1FEF, U+1FF2-1FF4, U+1FF6-1FFE, U+2070-2071, U+2074-208E, U+2090-209C, U+20A0-20A8, U+20AA-20AB, U+20AD-20BF, U+20DB-20DE, U+20E8, U+20F0, U+2160-2188, U+2303, U+2305, U+2318, U+2325-2327, U+2329-232B, U+2380, U+2387, U+238B, U+23CE-23CF, U+2423, U+27EF, U+27F5-27FA, U+2985-2986, U+2B06, U+2B12-2B13, U+2B1C, U+2C7C, U+2C7F, U+2DFF, U+2E18, U+3041-3094, U+3099-309E, U+30A1-30FE, U+A69F, U+A7FF, U+A92E, U+E000, U+E002-E05E, U+E06A-E080, U+E093-E096, U+E0A5-E0E6, U+E0F3-E11C, U+E11E-E12A, U+E131-E147, U+E14E-E164, U+EE01-EE05, U+F000-F057, U+F6C3, U+FE20-FE2D, U+FF5F-FF60, U+FFA1-FFBE, U+FFC2-FFC7, U+FFCA-FFCF, U+FFD2-FFD7, U+FFDA-FFDC, U+FFE0-FFE1, U+FFE5-FFE6, U+1F10B, U+1F12F-1F149, U+1F150-1F16B, U+1F170-1F189, U+1F850, U+1F852, U+F0000-F0002, U+AC00-D7A3",
    },
  ],
});

export const metadata: Metadata = {
  title: TENANT.shopName,
  description: `${TENANT.orgName} ${TENANT.shopName} 쇼핑몰`,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ko"
      className={`${sansCommon.variable} ${sansRest.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
