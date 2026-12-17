"use client";

import { useId } from "react";

/**
 * 세모 심볼 애니메이션 (시안 3). 글자를 뚫은 네모 블록이 세모 두 개로 쪼개져 할인(%) 아이콘이 된다.
 *
 *  1. 네모 블록 안에 «NE / MO» 가 2×2 로 뚫려 있다(글자 = 바탕이 비치는 구멍). 네모.
 *  2. N 이 90° 돌아 번개 모양 S 가 되며 «SE / MO». 세모.
 *  3. 글자 구멍이 한꺼번에 오므라들며 꽉 찬 네모(= 세모 두 개가 붙은 것)가 된다.
 *  4. 한 번 움츠렸다가 대각선을 따라 쪼개지고, 세모는 모서리로 물러나고,
 *     틈에서 막대가 튀어나와 % 모양이 된다.
 *  5. (loop) 머물다가 한 바퀴 돌며 네모로 닫히고, «NE / MO» 구멍이 다시 뚫린다.
 *
 * 좌표: 네모 0..100.
 *  - 글자 칸: 여백 10, 칸 35, 칸 사이 10 → S(10,10) E(55,10) M(10,55) O(55,55)
 *  - 글자는 높이 100 짜리로 그려 0.35 배로 넣는다. 세로획 26 · 가로획 20 · 속공간 20.
 *  - 다 열린 심볼: 왼쪽 위 세모 x + y ≤ 33, 오른쪽 아래 세모 x + y ≥ 167,
 *    막대 85 ≤ x + y ≤ 115, |x − y| ≤ 85
 *
 * 움직임 줄이기 설정이면 처음부터 다 열린 심볼로 둔다.
 */

type Props = {
  size?: number | string;
  color?: string;
  loop?: boolean;
  /** 한 바퀴(loop) 또는 끝까지(once) 걸리는 시간, 초 */
  duration?: number;
  className?: string;
};

const OPEN = 0.33;
const SQUASH = 0.9;
const BAR_LEN = 85 * Math.SQRT2;
const BAR_THICK = 30 / Math.SQRT2;

const POP = "cubic-bezier(.2,1.45,.4,1)"; // 넘쳤다 돌아오는 튕김
const WIND = "cubic-bezier(.5,0,.75,0)"; // 점점 빨라짐
const SPIN = "cubic-bezier(.55,0,.35,1)"; // 빨라졌다가 딱 멈춤
const TURN = "cubic-bezier(.6,-.3,.3,1.25)"; // 살짝 당겼다가 넘쳐 들어가는 회전

// ── 글자 (높이 100 상자) ──────────────────────────────────────────────
const V = 26; // 세로획
const H = 20; // 가로획
const f = (n: number) => +n.toFixed(2);
const poly = (pts: [number, number][]) =>
  `M${pts.map(([x, y]) => `${f(x)} ${f(y)}`).join(" L")} Z`;

// S: 번개 모양 — 위 가로획, 왼쪽 위 → 오른쪽 아래 사선, 아래 가로획.
// 90° 돌리면 사선 방향이 바뀌어 И 가 되므로, 사선 끝 두 점만 옮겨 Z 로 바꿔 둔다 → Z 를 90° 돌리면 N.
// 시작은 N(= Z 를 90° 돌린 것), 90° 더 돌면서 Z → S 로 바꾸면 S(180° 돌려도 같은 모양)가 된다.
const A = 37;
const sPts = (p3y: number, p8y: number) =>
  (
    [
      [0, 0],
      [100, 0],
      [100, H],
      [A, p3y],
      [100, 100 - H],
      [100, 100],
      [0, 100],
      [0, 100 - H],
      [100 - A, p8y],
      [0, H],
    ] as [number, number][]
  )
    .map(([x, y]) => `${f(x)},${f(y)}`)
    .join(" ");
const S_POINTS = sPts(H, 100 - H);
const Z_POINTS = sPts(100 - H, H);
// E: 세로획 + 가로획 셋(가운데는 조금 짧게)
const E_PATH = poly([
  [0, 0],
  [100, 0],
  [100, H],
  [V, H],
  [V, 40],
  [86, 40],
  [86, 60],
  [V, 60],
  [V, 100 - H],
  [100, 100 - H],
  [100, 100],
  [0, 100],
]);
// M: 위 가로획 + 세로획 셋. 너비 118 로 그려 100 에 맞게 가로로 줄인다.
const M_W = 118;
const M_PATH = poly([
  [0, 0],
  [M_W, 0],
  [M_W, 100],
  [M_W - V, 100],
  [M_W - V, H],
  [M_W - V - 20, H],
  [M_W - V - 20, 100],
  [V + 20, 100],
  [V + 20, H],
  [V, H],
  [V, 100],
  [0, 100],
]);
// O: 네모 고리
const O_PATH = `${poly([
  [0, 0],
  [100, 0],
  [100, 100],
  [0, 100],
])} ${poly([
  [V, H],
  [V, 100 - H],
  [100 - V, 100 - H],
  [100 - V, H],
])}`;

const CELL = 35;
const LETTERS: { d: string; x: number; y: number; sx?: number }[] = [
  { d: "", x: 10, y: 10 }, // S/N — 따로 그린다
  { d: E_PATH, x: 55, y: 10 },
  { d: M_PATH, x: 10, y: 55, sx: 100 / M_W },
  { d: O_PATH, x: 55, y: 55 },
];

export function SemoMarkAnimation({
  size = 240,
  color = "#DB3D85",
  loop,
  duration,
  className,
}: Props) {
  const maskId = `semo-letters-${useId().replace(/:/g, "")}`;
  const isLoop = loop ?? true;
  const dur = duration ?? (isLoop ? 4.6 : 2.2);
  const run = (name: string) =>
    `${name} ${dur}s linear ${isLoop ? "infinite" : "1"} ${isLoop ? "none" : "both"}`;
  const k = (t: string, tf?: string) =>
    `${t}${tf ? `; animation-timing-function: ${tf}` : ""}`;

  // loop (4.6초): 0–14% NEMO, 14–20% N 이 돌아 S(SEMO), 32–38% 글자가 한꺼번에 메워지며 움츠림,
  // 38–54% 쪼개져 열림, 54–80% 머묾, 80–90% 한 바퀴 돌며 닫힘, 90–100% NEMO 가 다시 뚫림
  const frames = isLoop
    ? `
@keyframes sm-turn {
  0%, 14% { ${k("transform: rotate(90deg)", TURN)} }
  20%, 90% { transform: rotate(180deg); }
  90.1%, 100% { transform: rotate(90deg); } }
@keyframes sm-let { 0%, 32% { ${k("transform: scale(1)", WIND)} } 38%, 90% { ${k("transform: scale(0)", POP)} } 100% { transform: scale(1); } }
@keyframes sm-whole {
  0%, 32% { ${k("transform: rotate(0deg) scale(1)", WIND)} }
  38% { ${k(`transform: rotate(0deg) scale(${SQUASH})`, POP)} }
  52%, 80% { ${k("transform: rotate(0deg) scale(1)", SPIN)} }
  90%, 100% { transform: rotate(360deg) scale(1); } }
@keyframes sm-tri {
  0%, 38% { ${k("transform: scale(1)", POP)} }
  54%, 80% { ${k(`transform: scale(${OPEN})`, SPIN)} }
  90%, 100% { transform: scale(1); } }
@keyframes sm-bar {
  0%, 42% { ${k("transform: scale(.1, 0)", POP)} }
  58%, 79% { ${k("transform: scale(1, 1)", WIND)} }
  87%, 100% { transform: scale(.1, 0); } }`
    : `
@keyframes sm-turn { 0%, 10% { ${k("transform: rotate(90deg)", TURN)} } 22%, 100% { transform: rotate(180deg); } }
@keyframes sm-let { 0%, 40% { ${k("transform: scale(1)", WIND)} } 50%, 100% { transform: scale(0); } }
@keyframes sm-whole {
  0%, 40% { ${k("transform: scale(1)", WIND)} }
  50% { ${k(`transform: scale(${SQUASH})`, POP)} }
  100% { transform: scale(1); } }
@keyframes sm-tri { 0%, 50% { ${k("transform: scale(1)", POP)} } 100% { transform: scale(${OPEN}); } }
@keyframes sm-bar { 0%, 56% { ${k("transform: scale(.1, 0)", POP)} } 100% { transform: scale(1, 1); } }`;

  const css = `
.semo-mark .whole, .semo-mark .tri { transform-box: view-box; }
.semo-mark .whole { transform-origin: 50px 50px; animation: ${run("sm-whole")}; }
.semo-mark .tri-a { transform-origin: 0 0; }
.semo-mark .tri-b { transform-origin: 100px 100px; }
.semo-mark .tri { animation: ${run("sm-tri")}; }
.semo-mark .bar-in { animation: ${run("sm-bar")}; transform-box: fill-box; transform-origin: center; }
.semo-mark .let { transform-box: fill-box; transform-origin: center; animation: ${run("sm-let")}; }
.semo-mark .turn { transform-box: fill-box; transform-origin: center; animation: ${run("sm-turn")}; }
${frames}
@media (prefers-reduced-motion: reduce) {
  .semo-mark * { animation: none !important; }
  .semo-mark .let { transform: scale(0); }
  .semo-mark .turn { transform: rotate(180deg); }
  .semo-mark .tri { transform: scale(${OPEN}); }
}`;

  const r = 3; // 모서리 둥글기: 같은 색 선을 둘러 깎는다
  const paint = {
    fill: color,
    stroke: color,
    strokeWidth: r * 2,
    strokeLinejoin: "round" as const,
  };

  return (
    <svg
      className={`semo-mark ${className ?? ""}`}
      width={size}
      height={size}
      viewBox="-10 -10 120 120"
      role="img"
      aria-label="semo"
    >
      <style>{css}</style>
      <mask
        id={maskId}
        maskUnits="userSpaceOnUse"
        x={-60}
        y={-60}
        width={220}
        height={220}
      >
        <rect x={-60} y={-60} width={220} height={220} fill="#fff" />
        {LETTERS.map((l, i) => (
          <g
            key={i}
            transform={`translate(${l.x} ${l.y}) scale(${(CELL / 100) * (l.sx ?? 1)} ${CELL / 100})`}
          >
            {i === 0 ? (
              <g className="let">
                <polygon className="turn" points={Z_POINTS} fill="#000">
                  {/* 도는 동안 사선 끝을 옮겨 Z ↔ S. sm-turn(회전)과 같은 시각표 */}
                  <animate
                    attributeName="points"
                    dur={`${dur}s`}
                    repeatCount={isLoop ? "indefinite" : 1}
                    fill="freeze"
                    calcMode="spline"
                    keyTimes={isLoop ? "0;.14;.2;.9;.901;1" : "0;.1;.22;1"}
                    keySplines={Array(isLoop ? 5 : 3)
                      .fill(".6 0 .3 1")
                      .join(";")}
                    values={(isLoop
                      ? [
                          Z_POINTS,
                          Z_POINTS,
                          S_POINTS,
                          S_POINTS,
                          Z_POINTS,
                          Z_POINTS,
                        ]
                      : [Z_POINTS, Z_POINTS, S_POINTS, S_POINTS]
                    ).join(";")}
                  />
                </polygon>
              </g>
            ) : (
              <path className="let" d={l.d} fill="#000" fillRule="evenodd" />
            )}
          </g>
        ))}
      </mask>

      <g className="whole">
        <g mask={`url(#${maskId})`}>
          <polygon
            className="tri tri-a"
            points={`${r},${r} ${100 - r},${r} ${r},${100 - r}`}
            {...paint}
          />
          <polygon
            className="tri tri-b"
            points={`${100 - r},${r} ${100 - r},${100 - r} ${r},${100 - r}`}
            {...paint}
          />
        </g>
        <g transform="rotate(-45 50 50)">
          <rect
            className="bar-in"
            x={50 - BAR_LEN / 2 + r}
            y={50 - BAR_THICK / 2 + r}
            width={BAR_LEN - r * 2}
            height={BAR_THICK - r * 2}
            {...paint}
          />
        </g>
      </g>
    </svg>
  );
}
