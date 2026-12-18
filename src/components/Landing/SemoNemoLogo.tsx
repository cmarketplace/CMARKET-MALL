/**
 * semo% / nemo% 로고. 대표가 만든 로고(2026-12-17) 그대로이고, 맨 앞 글자만 슬롯처럼
 * 위로 굴러 s ↔ n 이 바뀐다. 뒤 글자(e·m·꽃)는 그 자리에 있다가, n 이 s 보다 넓은
 * 만큼만 옆으로 밀린다. 바뀔 때 꽃이 반 바퀴 돈다.
 *
 * 좌표는 원본 SVG(글자 높이 82~84) 단위. 간격은 대표 시안 스크린샷에서 쟀다.
 * 글자색은 currentColor — 밝은 바탕엔 남색, 어두운 바탕엔 흰색으로 쓰면 된다.
 * 움직임 줄이기 설정이면 semo 로 멈춰 있다.
 */

type Props = {
  className?: string;
  /** 한 바퀴(semo → nemo → semo) 시간, 초 */
  duration?: number;
  /** 꽃 색 */
  flower?: string;
  title?: string;
  /** 로딩용 — 글자는 똑같이 바뀌고, 꽃은 쉬지 않고 빙글빙글 돈다 */
  loading?: boolean;
};

const S_PATH =
  "M54.0286 5C55.8 5.66667 56.6857 7 56.6857 9V29C56.6857 31 55.8 31.6667 54.0286 31L43.4 26C38.9714 24 36.3143 25 36.3143 28C36.3143 31 39.8571 33 46.0571 36C58.4571 42 62 50 62 61C62 76 52.2571 84 34.5429 84C23.0286 84 12.4 83 3.54286 82C1.77143 82 0.885714 81 0.885714 79V56C0.885714 54 1.77143 53.3333 3.54286 54C9.74286 57 15.0571 59 18.6 59C23.0286 59 23.0286 56 19.4857 54C7.08571 48 0 40 0 27C0 10 10.6286 0 25.6857 0C36.3143 0 46.0571 2 54.0286 5Z";
const N_PATH =
  "M3 0H26C28 0 29 1 29 3V10C35 3 44 0 54 0C73 0 82 12 82 33V79C82 81 81 82 79 82H53C51 82 50 81 50 79V38C50 31 47 27 41 27C35 27 32 31 32 38V79C32 81 31 82 29 82H3C1 82 0 81 0 79V3C0 1 1 0 3 0Z";
const E_PATH =
  "M83 46H34C36 54 43 57 54 57C63 57 71 55 77 52C79 51.3333 80 52 80 54V72C80 74 79 75.3333 77 76C67 80 58 82 47 82C18 82 0 66 0 41C0 16 17 0 42 0C68 0 84 16 84 39V43C84 45 83.6667 46 83 46ZM33 31H52C52 24 48 20 43 20C37 20 33 24 33 31Z";
const M_PATH =
  "M6 0H28C30 0 31 1 31 3V9C36 3 42 0 50 0C60 0 67 4 71 11C77 4 84 0 93 0C110 0 116 13 116 33V79C116 81 115 82 113 82H89C87 82 86 81 86 79V37C86 30 84 27 80 27C75 27 73 31 73 37V79C73 81 72 82 70 82H46C44 82 43 81 43 79V37C43 30 41 27 37 27C32 27 30 31 30 37V79C30 81 29 82 27 82H3C1 82 0 81 0 79V3C0 1 2 0 6 0Z";
const FLOWER_PATH =
  "M43.3405 15.53C45.9995 12.3392 47.0631 3.83066 52.9127 1.17174C58.7623 -2.01898 65.6756 1.70352 66.2073 7.55317C66.7391 10.7439 65.6756 14.9982 66.2073 17.1253C69.3981 15.53 73.6524 9.14852 78.4384 8.08495C83.7563 7.02138 88.5424 10.2121 89.6059 14.4664C91.7331 20.316 87.4788 26.6975 85.3516 30.42C82.6927 35.206 90.1377 31.4835 94.392 32.0153C99.7099 32.5471 103.432 36.8014 102.369 42.1192C101.305 47.9689 93.8602 51.1596 89.0741 53.2868C86.947 54.3503 92.2649 55.9457 95.4556 59.6682C99.7099 63.3907 100.773 68.1768 98.6463 72.431C95.4556 78.8125 86.4152 78.2807 79.502 76.1535C79.502 80.4078 83.2245 88.9164 78.9702 93.1707C74.7159 97.425 68.3345 95.2978 65.1438 92.1071C63.0166 89.98 61.4213 86.7893 60.3577 87.321C58.7623 87.8528 57.6988 93.7025 54.5081 97.425C50.7856 101.679 44.4041 102.211 40.6816 98.4885C36.9591 94.766 37.4909 89.4482 37.4909 85.7257C37.4909 81.4714 34.3002 86.2575 31.1095 88.3846C27.387 92.6389 20.4738 93.1707 16.2195 89.4482C11.4334 86.2575 11.9652 80.4078 14.6241 76.1535C16.2195 74.0264 18.8784 72.431 19.4102 70.8357C18.8784 69.2403 10.9016 69.7721 6.64732 68.1768C1.32946 66.5814 -0.797679 62.3271 0.265893 57.0093C1.32946 51.1596 7.17911 49.0325 13.0288 46.3735C9.83804 43.1828 5.05197 40.5239 4.52018 35.206C3.45661 29.8882 6.11554 25.1021 10.3698 23.5067C15.6877 20.8478 18.8784 23.5067 23.1327 24.5703C23.6645 22.4432 21.0055 17.1253 22.0691 12.871C23.1327 7.02138 27.9188 3.83066 33.2366 4.36245C38.0227 4.89424 40.1498 10.7439 43.3405 15.53Z";

/** s 의 실제 폭은 62 라 e 를 바짝(틈 3) 붙이고, n(82) 일 때는 시안의 nemo 간격(틈 5)이 되도록 뒤 글자를 민다 */
const SHIFT = 22;

const CSS = `
.snl-s, .snl-n, .snl-rest, .snl-flower {
  animation-duration: var(--snl-dur);
  animation-delay: var(--snl-delay, 0s);
  animation-iteration-count: infinite;
  animation-timing-function: cubic-bezier(.7,0,.2,1);
}
.snl-s { animation-name: snl-s; }
.snl-n { animation-name: snl-n; transform: translateY(100px); opacity: 0; }
.snl-rest { animation-name: snl-rest; }
.snl-flower {
  animation-name: snl-flower;
  transform-box: fill-box;
  transform-origin: center;
}
.snl-flower-spin {
  animation: snl-spin 1.6s linear infinite;
  transform-box: fill-box;
  transform-origin: center;
}
@keyframes snl-spin { to { transform: rotate(360deg); } }
@keyframes snl-s {
  0%, 40%     { transform: translateY(0);      opacity: 1; }
  45%         { transform: translateY(-100px); opacity: 1; }
  45.1%, 89.9%{ transform: translateY(100px);  opacity: 0; }
  90%         { transform: translateY(100px);  opacity: 1; }
  95%, 100%   { transform: translateY(0);      opacity: 1; }
}
@keyframes snl-n {
  0%, 39.9%   { transform: translateY(100px);  opacity: 0; }
  40%         { transform: translateY(100px);  opacity: 1; }
  45%, 90%    { transform: translateY(0);      opacity: 1; }
  95%         { transform: translateY(-100px); opacity: 1; }
  95.1%, 100% { transform: translateY(100px);  opacity: 0; }
}
@keyframes snl-rest {
  0%, 40%  { transform: translateX(0); }
  45%, 90% { transform: translateX(${SHIFT}px); }
  95%, 100%{ transform: translateX(0); }
}
@keyframes snl-flower {
  0%, 40%  { transform: rotate(0deg); }
  45%, 90% { transform: rotate(180deg); }
  95%, 100%{ transform: rotate(360deg); }
}
@media (prefers-reduced-motion: reduce) {
  .snl-s, .snl-n, .snl-rest, .snl-flower, .snl-flower-spin { animation: none; }
}
`;

export function SemoNemoLogo({
  className,
  duration = 5,
  flower = "#C4A3D5",
  title = "semo",
  loading = false,
}: Props) {
  return (
    <svg
      viewBox={`0 -12 ${273 + SHIFT + 106} 108`}
      className={className}
      role="img"
      aria-label={title}
      style={{
        ["--snl-dur" as string]: `${duration}s`,
        // 로딩은 금방 끝난다 — 첫 바뀜(40% 지점)이 0.4초 만에 오도록 앞부분을 건너뛴다
        ["--snl-delay" as string]: loading ? `${0.4 - duration * 0.4}s` : "0s",
        overflow: "visible",
      }}
    >
      <style>{CSS}</style>
      <defs>
        {/* 첫 글자 칸 — 이 밖으로 나간 글자는 보이지 않는다 */}
        <clipPath id="snl-slot">
          <rect x={-4} y={-4} width={82 + 6} height={92} />
        </clipPath>
      </defs>

      <g fill="currentColor">
        <g clipPath="url(#snl-slot)">
          <path className="snl-s" d={S_PATH} />
          <path className="snl-n" d={N_PATH} />
        </g>

        <g className="snl-rest">
          <path d={E_PATH} transform="translate(65 0)" />
          <path d={M_PATH} transform="translate(155 0)" />
          <g transform="translate(273 -10)">
            <g className={loading ? "snl-flower-spin" : "snl-flower"}>
              <path d={FLOWER_PATH} fill={flower} />
              <line
                x1={66}
                y1={33}
                x2={38.1}
                y2={66.6}
                stroke="#fff"
                strokeWidth={7}
                strokeLinecap="round"
              />
              <ellipse cx={39.6} cy={41} rx={3.55} ry={3.63} fill="#fff" />
              <ellipse cx={65.6} cy={61.3} rx={3.55} ry={3.63} fill="#fff" />
            </g>
          </g>
        </g>
      </g>
    </svg>
  );
}
