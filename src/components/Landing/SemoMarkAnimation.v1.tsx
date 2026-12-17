// 시안 1 백업: 작은 네모가 튀어 열려 심볼이 됨
/**
 * 세모 심볼 애니메이션. 작은 네모(세모 두 개가 붙은 것)가 한 번 움츠렸다가 튀어 커지며
 * 대각선 이음매를 따라 벌어지고, 그 틈에서 막대가 튀어나와 심볼이 된다.
 *
 * 좌표는 0..100 네모 하나.
 *  - 왼쪽 위 세모:  x + y ≤ 33  (다 열렸을 때)
 *  - 오른쪽 아래 세모: x + y ≥ 167
 *  - 막대: 85 ≤ x + y ≤ 115, |x − y| ≤ 85
 * 움직임은 세 겹이다.
 *  - 전체(.whole): 가운데를 기준으로 0.3 → 0.24(움츠림) → 1(살짝 넘쳤다 돌아옴)
 *  - 세모(.tri): 직각 꼭짓점을 기준으로 1 → 0.33. 빗변이 대각선에서 멀어진다(= 열린다).
 *  - 막대(.bar-in): 가운데에서 길이·두께가 0 → 1, 끝에서 살짝 넘친다.
 *
 * loop 이면 열림 → 머묾 → 한 바퀴 돌며 작은 네모로 닫힘을 되풀이하고, 아니면 한 번 열리고 멈춘다.
 * 움직임 줄이기 설정이면 처음부터 열린 모양으로 둔다.
 */

type Props = {
  size?: number | string;
  color?: string;
  loop?: boolean;
  /** 한 바퀴(loop) 또는 열리는 데(once) 걸리는 시간, 초 */
  duration?: number;
  className?: string;
};

const OPEN = 0.33;
const SMALL = 0.3; // 시작 네모 크기
const SQUASH = 0.24; // 튀기 전 움츠림
// 막대: 대각선 길이 85√2, 두께 30/√2
const BAR_LEN = 85 * Math.SQRT2;
const BAR_THICK = 30 / Math.SQRT2;

const POP = "cubic-bezier(.2,1.45,.4,1)"; // 넘쳤다 돌아오는 튕김
const WIND = "cubic-bezier(.5,0,.75,0)"; // 움츠림·닫힘: 점점 빨라짐
const SPIN = "cubic-bezier(.55,0,.35,1)"; // 닫히며 한 바퀴: 빨라졌다가 작은 네모로 딱 멈춤

export function SemoMarkAnimationV1({
  size = 160,
  color = "#DB3D85",
  loop,
  duration,
  className,
}: Props) {
  const isLoop = loop ?? true;
  const dur = duration ?? (isLoop ? 2.4 : 0.9);
  const run = (name: string) =>
    `${name} ${dur}s linear ${isLoop ? "infinite" : "1"} ${isLoop ? "none" : "both"}`;
  const k = (t: string, tf?: string) =>
    `${t}${tf ? `; animation-timing-function: ${tf}` : ""}`;

  // loop: 0–12% 작은 네모가 움츠림, 12–36% 튀며 열림, 36–82% 머묾, 82–96% 한 바퀴 돌며 작은 네모로 닫힘
  const frames = isLoop
    ? `
@keyframes semo-v1-whole {
  0% { ${k(`transform: rotate(0deg) scale(${SMALL})`, WIND)} }
  12% { ${k(`transform: rotate(0deg) scale(${SQUASH})`, POP)} }
  36%, 82% { ${k("transform: rotate(0deg) scale(1)", SPIN)} }
  96%, 100% { transform: rotate(360deg) scale(${SMALL}); } }
@keyframes semo-v1-tri {
  0%, 12% { ${k("transform: scale(1)", POP)} }
  36%, 82% { ${k(`transform: scale(${OPEN})`, WIND)} }
  96%, 100% { transform: scale(1); } }
@keyframes semo-v1-bar {
  0%, 17% { ${k("transform: scale(.1, 0)", POP)} }
  40%, 80% { ${k("transform: scale(1, 1)", WIND)} }
  92%, 100% { transform: scale(.1, 0); } }`
    : `
@keyframes semo-v1-whole {
  0% { ${k(`transform: scale(${SMALL})`, WIND)} }
  25% { ${k(`transform: scale(${SQUASH})`, POP)} }
  100% { transform: scale(1); } }
@keyframes semo-v1-tri {
  0%, 25% { ${k("transform: scale(1)", POP)} }
  100% { transform: scale(${OPEN}); } }
@keyframes semo-v1-bar {
  0%, 38% { ${k("transform: scale(.1, 0)", POP)} }
  100% { transform: scale(1, 1); } }`;

  const css = `
.semo-mark-v1 .whole, .semo-mark-v1 .tri { transform-box: view-box; }
.semo-mark-v1 .whole { transform-origin: 50px 50px; animation: ${run("semo-v1-whole")}; }
.semo-mark-v1 .tri-a { transform-origin: 0 0; }
.semo-mark-v1 .tri-b { transform-origin: 100px 100px; }
.semo-mark-v1 .tri { animation: ${run("semo-v1-tri")}; }
.semo-mark-v1 .bar-in { animation: ${run("semo-v1-bar")}; transform-box: fill-box; transform-origin: center; }
${frames}
@media (prefers-reduced-motion: reduce) {
  .semo-mark-v1 .whole, .semo-mark-v1 .bar-in { animation: none; transform: none; }
  .semo-mark-v1 .tri { animation: none; transform: scale(${OPEN}); }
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
      className={`semo-mark-v1 ${className ?? ""}`}
      width={size}
      height={size}
      viewBox="-6 -6 112 112"
      role="img"
      aria-label="세모"
    >
      <style>{css}</style>
      <g className="whole">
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
        <g className="bar" transform="rotate(-45 50 50)">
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
