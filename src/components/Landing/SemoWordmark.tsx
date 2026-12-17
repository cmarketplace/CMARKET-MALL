"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * semo 워드마크. 첫 글자 s 가 반 바퀴 돌면서 n 으로 바뀌고(semo → nemo), 다시 돌아온다.
 *
 * 글자는 폰트가 아니라 선(stroke) 한 줄로 그린다. s 와 «뒤집힌 n(= u)» 을
 * 같은 개수의 베지어 조각으로 그려 두고, 점을 섞으면서 180° 돌리면
 * 다 돌았을 때 u 가 n 으로 읽힌다.
 *
 * variant
 *  - "line": 얇고 단정한 고딕. 둥근 글자는 엑스하이트보다 살짝 크게(오버슈트) 그린다.
 *  - "tile": 글자마다 원·사각 칸에 넣고 조금씩 기울인 굵은 글자.
 *  - "heavy": 넓고 네모난 아주 굵은 디스플레이 고딕. 속공간은 가로 틈만 남는다.
 */

type Pt = [number, number];
type Curve = [Pt, Pt, Pt]; // c1, c2, end

// ── 글자 모양: 높이 0..100 상자, 선의 가운데 줄 ──────────────────────────────

const line = (a: Pt, b: Pt): Curve => [
  [a[0] + (b[0] - a[0]) / 3, a[1] + (b[1] - a[1]) / 3],
  [a[0] + ((b[0] - a[0]) * 2) / 3, a[1] + ((b[1] - a[1]) * 2) / 3],
  b,
];

type GlyphSet = {
  stroke: number;
  gap: number;
  w: { s: number; e: number; m: number; o: number };
  /** s 와 n 은 조각 수가 같아야 섞을 수 있다 */
  s: { start: Pt; curves: Curve[] };
  n: { start: Pt; curves: Curve[] };
  e: string;
  m: string;
  o: string;
};

/** 얇고 단정한 고딕 — 둥근 글자는 엑스하이트보다 살짝 크게 */
const LINE: GlyphSet = {
  stroke: 15,
  gap: 10,
  w: { s: 70, e: 86, m: 112, o: 92 },
  s: {
    start: [60, 23],
    curves: [
      [[56, 12], [46, 6], [35, 6]],
      [[21, 6], [11, 14], [11, 27]],
      [[11, 40], [23, 44], [35, 47]],
      [[48, 50], [59, 55], [59, 72]],
      [[59, 86], [48, 94], [35, 94]],
      [[22, 94], [12, 88], [8, 76]],
    ],
  },
  n: {
    start: [7.5, 100],
    curves: [
      line([7.5, 100], [7.5, 70]),
      line([7.5, 70], [7.5, 40]),
      [[7.5, 20.5], [19, 7.5], [35, 7.5]],
      [[51, 7.5], [62.5, 20.5], [62.5, 40]],
      line([62.5, 40], [62.5, 70]),
      line([62.5, 70], [62.5, 100]),
    ],
  },
  e: "M7.5 49 H78.5 C78.5 25.7 62.6 6 43 6 C23.4 6 7.5 25.7 7.5 50 C7.5 74.3 23.4 94 43 94 C56 94 66.5 88 73 78",
  m: "M7.5 100 V40 C7.5 20.5 17 7.5 31.75 7.5 C46.5 7.5 56 20.5 56 40 V100 M56 40 C56 20.5 65.5 7.5 80.25 7.5 C95 7.5 104.5 20.5 104.5 40 V100",
  o: "M46 6 C67.3 6 84.5 25.7 84.5 50 C84.5 74.3 67.3 94 46 94 C24.7 94 7.5 74.3 7.5 50 C7.5 25.7 24.7 6 46 6 Z",
};

/**
 * 아주 굵은 디스플레이 고딕 — 넓고 네모난 몸, 둥근 모서리, 끝은 반듯하게 자르고
 * 속공간은 가로로 가는 틈(E 의 팔 사이 같은)만 남긴다. 가로획 셋이 들어가도록 굵기 28.
 */
const HEAVY: GlyphSet = {
  stroke: 28,
  gap: 5,
  w: { s: 92, e: 96, m: 142, o: 100 },
  s: {
    start: [80, 14],
    curves: [
      line([80, 14], [42, 14]),
      [[26.5, 14], [14, 22], [14, 32]],
      [[14, 42], [26.5, 50], [42, 50]],
      line([42, 50], [50, 50]),
      [[65.5, 50], [78, 58], [78, 68]],
      [[78, 78], [65.5, 86], [50, 86]],
      line([50, 86], [12, 86]),
    ],
  },
  n: {
    start: [14, 100],
    curves: [
      line([14, 100], [14, 74]),
      line([14, 74], [14, 46]),
      [[14, 28], [26, 14], [42, 14]],
      line([42, 14], [50, 14]),
      [[66, 14], [78, 28], [78, 46]],
      line([78, 46], [78, 74]),
      line([78, 74], [78, 100]),
    ],
  },
  e: "M14 50 H82 V46 C82 28 68 14 50 14 H46 C28 14 14 28 14 46 V54 C14 72 28 86 46 86 H82",
  m: "M14 100 V46 C14 28 24 14 38 14 H47 C61 14 71 28 71 46 V100 M71 46 C71 28 81 14 95 14 H104 C118 14 128 28 128 46 V100",
  o: "M50 14 H54 C72 14 86 28 86 46 V54 C86 72 72 86 54 86 H46 C28 86 14 72 14 54 V46 C14 28 28 14 46 14 Z",
};

const mix = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const fmt = ([x, y]: Pt) => `${x.toFixed(2)} ${y.toFixed(2)}`;

/**
 * s → u(= n 을 180° 돌린 모양) 섞기. u 는 반대 방향(끝점부터)으로 따라가야
 * s 의 위·아래 끝과 짝이 맞아 꼬이지 않는다. 섞으면서 180° 돌리면 n 이 된다.
 */
function makeMorph(g: GlyphSet) {
  const flip = ([x, y]: Pt): Pt => [g.w.s - x, 100 - y];
  const fwdStart = flip(g.n.start);
  const fwd = g.n.curves.map((c) => c.map(flip) as Curve);
  const uStart: Pt = fwd[fwd.length - 1][2];
  const uCurves: Curve[] = fwd
    .map((c, i) => [c[1], c[0], i === 0 ? fwdStart : fwd[i - 1][2]] as Curve)
    .reverse();

  return (t: number) => {
    let d = `M${fmt(mix(g.s.start, uStart, t))}`;
    g.s.curves.forEach(([a1, a2, a3], i) => {
      const [b1, b2, b3] = uCurves[i];
      d += ` C${fmt(mix(a1, b1, t))} ${fmt(mix(a2, b2, t))} ${fmt(mix(a3, b3, t))}`;
    });
    return d;
  };
}
const MORPH = { line: makeMorph(LINE), heavy: makeMorph(HEAVY) };

// ── 움직임 ──────────────────────────────────────────────────────────────

const HOLD = 1600;
const TURN = 950;
const CYCLE = (HOLD + TURN) * 2;

const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
// 살짝 넘어갔다가 제자리로 오는 회전
const easeInOutBack = (t: number) => {
  const c = 1.1 * 1.525;
  return t < 0.5
    ? (Math.pow(2 * t, 2) * ((c + 1) * 2 * t - c)) / 2
    : (Math.pow(2 * t - 2, 2) * ((c + 1) * (t * 2 - 2) + c) + 2) / 2;
};

/** 시각(ms) → [모양 섞임 0..1, 회전 각도] */
function stateAt(ms: number): [number, number] {
  const p = ms % CYCLE;
  if (p < HOLD) return [0, 0];
  if (p < HOLD + TURN) {
    const t = (p - HOLD) / TURN;
    return [easeInOutCubic(t), 180 * easeInOutBack(t)];
  }
  if (p < HOLD * 2 + TURN) return [1, 180];
  const t = (p - HOLD * 2 - TURN) / TURN;
  // 돌아올 때도 같은 방향으로 계속 돈다(180 → 360)
  return [1 - easeInOutCubic(t), 180 + 180 * easeInOutBack(t)];
}

// ── 그리기 ──────────────────────────────────────────────────────────────

type Props = {
  className?: string;
  /** 글자 색. 기본은 currentColor */
  color?: string;
  /** false 면 움직이지 않고 semo 로만 보인다 */
  animate?: boolean;
  variant?: "line" | "tile" | "heavy";
};

export default function SemoWordmark({
  className,
  color = "currentColor",
  animate = true,
  variant = "line",
}: Props) {
  const g = variant === "heavy" ? HEAVY : LINE;
  const morph = variant === "heavy" ? MORPH.heavy : MORPH.line;
  const cx = g.w.s / 2;
  const pathRef = useRef<SVGPathElement>(null);
  const spinRef = useRef<SVGGElement>(null);

  useEffect(() => {
    if (!animate) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const [t, deg] = stateAt(now - start);
      pathRef.current?.setAttribute("d", morph(t));
      spinRef.current?.setAttribute("transform", `rotate(${deg.toFixed(2)} ${cx} 50)`);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [animate, morph, cx]);

  const s = (
    <g ref={spinRef}>
      <path ref={pathRef} d={morph(0)} />
    </g>
  );

  if (variant === "tile") return <Tiles className={className} color={color} s={s} />;

  const xE = g.w.s + g.gap;
  const xM = xE + g.w.e + g.gap;
  const xO = xM + g.w.m + g.gap;
  const width = xO + g.w.o;

  return (
    <svg className={className} viewBox={`-6 -6 ${width + 12} 112`} overflow="visible" role="img" aria-label="semo">
      <g fill="none" stroke={color} strokeWidth={g.stroke} strokeLinecap="butt" strokeLinejoin="round">
        {s}
        <path d={g.e} transform={`translate(${xE} 0)`} />
        <path d={g.m} transform={`translate(${xM} 0)`} />
        <path d={g.o} transform={`translate(${xO} 0)`} />
      </g>
    </svg>
  );
}

/** 글자마다 칸(원·사각)에 넣고 조금씩 기울인다. */
function Tiles({ className, color, s }: { className?: string; color: string; s: ReactNode }) {
  const CELL = 150;
  const FRAME = 4;
  const cells: { shape: "circle" | "square"; w: number; tilt: number; scale: number; glyph: ReactNode }[] = [
    { shape: "circle", w: LINE.w.s, tilt: 0, scale: 0.86, glyph: s },
    { shape: "square", w: LINE.w.e, tilt: -9, scale: 0.84, glyph: <path d={LINE.e} /> },
    { shape: "square", w: LINE.w.m, tilt: 7, scale: 0.8, glyph: <path d={LINE.m} /> },
    { shape: "circle", w: LINE.w.o, tilt: -6, scale: 0.84, glyph: <path d={LINE.o} /> },
  ];
  const width = CELL * cells.length;

  return (
    <svg className={className} viewBox={`-4 -4 ${width + 8} ${CELL + 8}`} role="img" aria-label="semo">
      {cells.map((c, i) => {
        const cx = CELL * i + CELL / 2;
        return (
          <g key={i}>
            {c.shape === "circle" ? (
              <circle cx={cx} cy={CELL / 2} r={CELL / 2} fill="none" stroke={color} strokeWidth={FRAME} />
            ) : (
              <rect
                x={CELL * i}
                y={0}
                width={CELL}
                height={CELL}
                fill="none"
                stroke={color}
                strokeWidth={FRAME}
              />
            )}
            <g
              transform={`translate(${cx} ${CELL / 2}) rotate(${c.tilt}) scale(${c.scale}) translate(${-c.w / 2} -50)`}
              fill="none"
              stroke={color}
              strokeWidth={30}
              strokeLinecap="butt"
              strokeLinejoin="round"
            >
              {c.glyph}
            </g>
          </g>
        );
      })}
    </svg>
  );
}
