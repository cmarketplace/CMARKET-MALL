// 시안 2 백업: semo 글자(번개 s → N 회전) → o 네모가 심볼로 열림
/**
 * 세모 심볼 애니메이션. «semo» 글자로 시작해서, 마지막 o 가 심볼로 바뀐다.
 *
 *  0. s 는 각진 번개 모양. 90° 돌며 N 이 됐다가(nemo), 같은 방향으로 90° 더 돌아 s 로 온다.
 *  1. semo 가 보인다. o 는 구멍 없는 각진 네모(= 세모 두 개가 붙은 것) 그대로다.
 *     sem 을 같은 굵기·같은 높이의 각진 고딕으로 그려서, 꽉 찬 네모가 o 로 읽히게 한다.
 *  2. sem 은 왼쪽으로 빠지며 사라지고, 네모는 가운데로 가면서 한 번 움츠렸다가
 *     튀어 커지고, 대각선을 따라 벌어져 그 틈에서 막대가 튀어나온다.
 *  3. (loop) 머물다가 한 바퀴 돌며 네모로 닫히고, o 자리로 돌아간 뒤 sem 이 다시 나온다.
 *
 * 좌표
 *  - 바깥 viewBox: 글자 높이 0..100, 글자 높이 100, 세로획 26·가로획 20·속공간 20. s 0, e 120, m 240(너비 118), o 378..478.
 *  - 심볼은 o 자리에 놓인 0..100 네모(안쪽 svg) 안에서 그리고, 바깥 그룹으로 옮기고 키운다.
 *    - 왼쪽 위 세모: x + y ≤ 33, 오른쪽 아래 세모: x + y ≥ 167 (다 열렸을 때)
 *    - 막대: 85 ≤ x + y ≤ 115, |x − y| ≤ 85
 *
 * 움직임 줄이기 설정이면 글자 없이 완성된 심볼만 보인다.
 */

type Props = {
  /** 가로 크기 */
  size?: number | string;
  color?: string;
  loop?: boolean;
  /** 한 바퀴(loop) 또는 끝까지(once) 걸리는 시간, 초 */
  duration?: number;
  className?: string;
};

const OPEN = 0.33;
const BIG = 2; // 다 열린 심볼 크기(글자 높이의 배수)
const SQUASH = 0.85;
const E_X = 120;
const M_X = 240;
const O_X = 378; // m 너비 118 + 글자 사이 20
const MOVE = (O_X + 100) / 2 - (O_X + 50); // o 가운데 → 전체 가운데
const BAR_LEN = 85 * Math.SQRT2;
const BAR_THICK = 30 / Math.SQRT2;

const POP = "cubic-bezier(.2,1.45,.4,1)"; // 넘쳤다 돌아오는 튕김
const WIND = "cubic-bezier(.5,0,.75,0)"; // 점점 빨라짐
const SPIN = "cubic-bezier(.55,0,.35,1)"; // 빨라졌다가 딱 멈춤
const GLIDE = "cubic-bezier(.65,0,.3,1)";
const TURN = "cubic-bezier(.6,-.3,.3,1.25)"; // 살짝 당겼다가 넘쳐 들어가는 회전

// ── 글자: 모두 0..100 정사각형, 가로획·세로획 굵기 T, 속공간(틈) G 하나로 맞춘다 ──
// 가로획 셋 + 틈 둘 = 100 → T = (100 − 2G) / 3
// 세로획 V 는 조금 굵게, 가로획 H 는 조금 가늘게(글자가 단단해 보이는 보통의 비율),
// 속공간 C 와 글자 사이도 모두 C 하나로 맞춘다. 가로획 셋 + 속공간 둘 = 100.
const V = 26;
const H = 20;
const C = 20;
const f = (n: number) => +n.toFixed(2);

const poly = (pts: [number, number][]) =>
  `M${pts.map(([x, y]) => `${f(x)} ${f(y)}`).join(" L")} Z`;

// e: 위 가로획 · 눈(닫힌 속공간) · 가운데 가로획 · 오른쪽으로 열린 속공간 · 아래 가로획
const E_PATH = [
  poly([
    [0, 0],
    [100, 0],
    [100, 2 * H + C],
    [V, 2 * H + C],
    [V, 2 * H + 2 * C],
    [100, 2 * H + 2 * C],
    [100, 100],
    [0, 100],
  ]),
  poly([
    [V, H],
    [V, H + C],
    [100 - V, H + C],
    [100 - V, H],
  ]),
].join(" ");

// m: 위 가로획 + 세로획 셋, 사이 속공간 C → 너비 3V + 2C
const M_W = 3 * V + 2 * C;
const M_PATH = poly([
  [0, 0],
  [M_W, 0],
  [M_W, 100],
  [M_W - V, 100],
  [M_W - V, H],
  [M_W - V - C, H],
  [M_W - V - C, 100],
  [V + C, 100],
  [V + C, H],
  [V, H],
  [V, 100],
  [0, 100],
]);

// s: 번개 모양 — 위 가로획, 왼쪽 위 → 오른쪽 아래 사선, 아래 가로획.
// 사선은 가로 폭 A 로, 수직 두께가 세로획 V 와 비슷하게 잡는다.
// 90° 돌리면 사선 방향이 바뀌어 И 가 되므로, 도는 동안 사선 끝 두 점만 위아래로 옮겨
// Z 로 바꾼다 → Z 를 90° 돌리면 N. 180° 까지 돌면서 다시 s 로 바꾸면 처음 모양과 같다.
const A = 37;
const sPts = (p3y: number, p8y: number) =>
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
  ]
    .map(([x, y]) => `${f(x)},${f(y)}`)
    .join(" ");
const S_POINTS = sPts(H, 100 - H); // s (\ 사선)
const Z_POINTS = sPts(100 - H, H); // z (/ 사선) — 90° 돌면 N

export function SemoMarkAnimationV2({
  size = 360,
  color = "#DB3D85",
  loop,
  duration,
  className,
}: Props) {
  const isLoop = loop ?? true;
  const dur = duration ?? (isLoop ? 5.6 : 2.6);
  const run = (name: string) =>
    `${name} ${dur}s linear ${isLoop ? "infinite" : "1"} ${isLoop ? "none" : "both"}`;
  const k = (t: string, tf?: string) =>
    `${t}${tf ? `; animation-timing-function: ${tf}` : ""}`;
  const big = `scale(${BIG})`;

  // loop (5.6초): 0–8% semo, 8–13.5% s 가 90° 돌며 N(nemo), 25–30.5% 90° 더 돌아 다시 s,
  // 40–60% sem 빠지고 네모가 가운데로 가며 튀어 열림, 60–83% 머묾,
  // 83–91% 한 바퀴 돌며 닫힘, 90–97% o 자리로 돌아감, 93–100% sem 이 다시 나옴
  const frames = isLoop
    ? `
@keyframes sm2-s {
  0%, 8% { ${k("transform: rotate(0deg)", TURN)} }
  13.5%, 25% { ${k("transform: rotate(90deg)", TURN)} }
  30.5%, 100% { transform: rotate(180deg); } }
@keyframes sm2-sem {
  0%, 40% { ${k("opacity: 1; transform: translateX(0)", GLIDE)} }
  50%, 93% { ${k("opacity: 0; transform: translateX(-36px)", GLIDE)} }
  100% { opacity: 1; transform: translateX(0); } }
@keyframes sm2-mv {
  0%, 40% { ${k("transform: translateX(0)", GLIDE)} }
  51.4%, 90% { ${k(`transform: translateX(${MOVE}px)`, GLIDE)} }
  97%, 100% { transform: translateX(0); } }
@keyframes sm2-whole {
  0%, 40% { ${k("transform: rotate(0deg) scale(1)", WIND)} }
  46.4% { ${k(`transform: rotate(0deg) scale(${SQUASH})`, POP)} }
  60%, 83% { ${k(`transform: rotate(0deg) ${big}`, SPIN)} }
  91.4%, 100% { transform: rotate(360deg) scale(1); } }
@keyframes sm2-tri {
  0%, 46.4% { ${k("transform: scale(1)", POP)} }
  60%, 83% { ${k(`transform: scale(${OPEN})`, SPIN)} }
  91.4%, 100% { transform: scale(1); } }
@keyframes sm2-bar {
  0%, 50% { ${k("transform: scale(.1, 0)", POP)} }
  63%, 82% { ${k("transform: scale(1, 1)", WIND)} }
  88.6%, 100% { transform: scale(.1, 0); } }`
    : `
@keyframes sm2-s {
  0%, 5% { ${k("transform: rotate(0deg)", TURN)} }
  16%, 26% { ${k("transform: rotate(90deg)", TURN)} }
  37%, 100% { transform: rotate(180deg); } }
@keyframes sm2-sem { 0%, 44% { ${k("opacity: 1; transform: translateX(0)", GLIDE)} } 62%, 100% { opacity: 0; transform: translateX(-36px); } }
@keyframes sm2-mv { 0%, 44% { ${k("transform: translateX(0)", GLIDE)} } 66%, 100% { transform: translateX(${MOVE}px); } }
@keyframes sm2-whole {
  0%, 44% { ${k("transform: scale(1)", WIND)} }
  52% { ${k(`transform: scale(${SQUASH})`, POP)} }
  100% { transform: ${big}; } }
@keyframes sm2-tri { 0%, 52% { ${k("transform: scale(1)", POP)} } 100% { transform: scale(${OPEN}); } }
@keyframes sm2-bar { 0%, 60% { ${k("transform: scale(.1, 0)", POP)} } 100% { transform: scale(1, 1); } }`;

  const css = `
.semo-mark-v2 .sem, .semo-mark-v2 .mv, .semo-mark-v2 .whole, .semo-mark-v2 .tri { transform-box: view-box; }
.semo-mark-v2 .sem { animation: ${run("sm2-sem")}; }
.semo-mark-v2 .s-glyph { transform-box: fill-box; transform-origin: center; animation: ${run("sm2-s")}; }
.semo-mark-v2 .mv { animation: ${run("sm2-mv")}; }
.semo-mark-v2 .whole { transform-origin: ${O_X + 50}px 50px; animation: ${run("sm2-whole")}; }
.semo-mark-v2 .tri-a { transform-origin: 0 0; }
.semo-mark-v2 .tri-b { transform-origin: 100px 100px; }
.semo-mark-v2 .tri { animation: ${run("sm2-tri")}; }
.semo-mark-v2 .bar-in { animation: ${run("sm2-bar")}; transform-box: fill-box; transform-origin: center; }
${frames}
@media (prefers-reduced-motion: reduce) {
  .semo-mark-v2 * { animation: none !important; }
  .semo-mark-v2 .s-glyph { transform: none; }
  .semo-mark-v2 .sem { opacity: 0; }
  .semo-mark-v2 .mv { transform: translateX(${MOVE}px); }
  .semo-mark-v2 .whole { transform: ${big}; }
  .semo-mark-v2 .tri { transform: scale(${OPEN}); }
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
      className={`semo-mark-v2 ${className ?? ""}`}
      width={size}
      viewBox="-12 -68 502 236"
      role="img"
      aria-label="semo"
      overflow="visible"
    >
      <style>{css}</style>

      <g className="sem" fill={color} fillRule="evenodd">
        <polygon className="s-glyph" points={S_POINTS}>
          {/* 도는 동안 사선 끝을 옮겨 s ↔ z. sm2-s(회전)와 같은 시각표 */}
          <animate
            attributeName="points"
            dur={`${dur}s`}
            repeatCount={isLoop ? "indefinite" : 1}
            fill="freeze"
            calcMode="spline"
            keyTimes={isLoop ? "0;.08;.135;.25;.305;1" : "0;.05;.16;.26;.37;1"}
            keySplines={Array(5).fill(".6 0 .3 1").join(";")}
            values={[
              S_POINTS,
              S_POINTS,
              Z_POINTS,
              Z_POINTS,
              S_POINTS,
              S_POINTS,
            ].join(";")}
          />
        </polygon>
        <path d={E_PATH} transform={`translate(${E_X} 0)`} />
        <path d={M_PATH} transform={`translate(${M_X} 0)`} />
      </g>

      <g className="mv">
        <g className="whole">
          <svg
            x={O_X}
            y={0}
            width={100}
            height={100}
            viewBox="0 0 100 100"
            overflow="visible"
          >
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
          </svg>
        </g>
      </g>
    </svg>
  );
}
