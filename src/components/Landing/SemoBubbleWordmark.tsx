/**
 * semo 워드마크 — 아주 굵은 둥근 획(끝이 동그란 선) 한 가지로 그리고,
 * 획과 글자가 겹치는 곳은 바탕색 가는 틈(헤어라인)으로 갈라 모양을 읽히게 한다.
 *
 * 그리는 법
 *  - 글자 높이 0..100, 획 굵기 W(=44). 좌표는 선의 가운데 줄.
 *  - 획 하나를 그릴 때 먼저 바탕색으로 W + 2·GAP 굵기, 그 위에 글자색으로 W 를 그린다.
 *    뒤에 그린 획이 앞 획을 GAP 만큼 파먹으면서 가는 틈이 생긴다.
 *  - 그리는 순서가 곧 «어느 획이 위에 오느냐» 다.
 *
 * 글자
 *  - s: 위·아래 가로획 위에 왼쪽 위 → 오른쪽 아래 사선을 얹은 번개 s
 *  - e: o 와 같은 동그라미에, 위에는 가로로 늘인 눈, 아래에는 오른쪽 끝까지 터진 입
 *  - m: 세로획 셋 + 둥근 아치 둘
 *  - o: 동그라미. 속공간은 가운데 작은 점만 남는다.
 */

type Props = {
  className?: string;
  color?: string;
  /** 바탕색. 가는 틈이 이 색으로 칠해진다. */
  bg?: string;
  width?: number | string;
};

const W = 44;
const GAP = 3;
const R = 50 - W / 2; // 둥근 획의 가운데 줄 반지름(28)

// 글자 위치(겹침 8 → 글자 사이도 가는 틈으로 갈린다). 글자 너비는 모두 100(m 만 156).
const X = { s: 0, e: 92, m: 190, o: 338 } as const;
const S_W = 100;
// o 가운데 점 구멍의 지름(= 2·R − W). e 는 이 구멍을 가로로 길게 늘인다.
const HOLE = 2 * R - W;
// e: 위에 짧은 눈(가로로 늘인 구멍), 그 아래 가운데에서 오른쪽 끝까지 터진 틈(e 의 입)
const E_EYE = { y: 37, half: 11 };
const E_MOUTH = { y: 61, from: 38, w: 10 };

// cut: 바탕색으로 이 굵기만큼 파낸다. w: 획 굵기(기본 W)
type Stroke = { d: string; cut?: number; w?: number };
const circle = (cx: number) =>
  `M${cx - R} 50 A${R} ${R} 0 1 1 ${cx + R} 50 A${R} ${R} 0 1 1 ${cx - R} 50`;

// 글자마다 획 목록, 그리는 순서대로(뒤에 그린 획이 위)
const STROKES: Stroke[] = [
  // s — 위·아래 가로획을 깔고, 왼쪽 위 → 오른쪽 아래 사선을 맨 위에 얹는다.
  //     사선 양옆으로 가는 틈 두 줄이 생겨 번개 모양 s 로 읽힌다.
  { d: `M${X.s + 22} 22 H${X.s + S_W - 22}` },
  { d: `M${X.s + 22} 78 H${X.s + S_W - 22}` },
  { d: `M${X.s + 22} 22 L${X.s + S_W - 22} 78` },
  // e — o 와 같은 동그라미에 눈과 입을 판다(입은 다음 글자 m 이 덮어 끝이 가는 틈으로 정리된다)
  // 점 하나를 굵기 100 으로 그린 꽉 찬 동그라미(가운데 점 구멍 없이)
  { d: `M${X.e + 50} 50 h0.01`, w: 100 },
  {
    d: `M${X.e + 50 - E_EYE.half} ${E_EYE.y} H${X.e + 50 + E_EYE.half}`,
    cut: HOLE,
  },
  { d: `M${X.e + E_MOUTH.from} ${E_MOUTH.y} H${X.e + 106}`, cut: E_MOUTH.w },
  // m — 한 획으로(안쪽에 틈이 안 생기게)
  {
    d: `M${X.m + 22} 78 V50 A${R} ${R} 0 0 1 ${X.m + 78} 50 V78 M${X.m + 78} 50 A${R} ${R} 0 0 1 ${X.m + 134} 50 V78`,
  },
  // o
  { d: circle(X.o + 50) },
];

const WIDTH = X.o + 100;

export function SemoBubbleWordmark({
  className,
  color = "#DB3D85",
  bg = "#111",
  width = 480,
}: Props) {
  return (
    <svg
      className={className}
      width={width}
      viewBox={`-4 -4 ${WIDTH + 8} 108`}
      role="img"
      aria-label="semo"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {STROKES.map(({ d, cut, w = W }, i) =>
        cut ? (
          <path key={i} d={d} stroke={bg} strokeWidth={cut} />
        ) : (
          <g key={i}>
            <path d={d} stroke={bg} strokeWidth={w + GAP * 2} />
            <path d={d} stroke={color} strokeWidth={w} />
          </g>
        ),
      )}
    </svg>
  );
}
