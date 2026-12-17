"use client";

import {
  Children,
  createContext,
  Fragment,
  isValidElement,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

/**
 * 섹션 진입 모션 — 02·03·04 가 같은 리듬으로 들어온다.
 *
 *   제목  ─ 650ms ─▶
 *      └ 180ms 뒤 카드 ─ 800ms ─▶
 *            └ 카드가 다 앉은 뒤에야 카드 **안쪽** 애니메이션이 시작된다
 *
 * 일관성은 «제목 + 카드»의 등장에서만 온다. 카드 안에서 무엇이 움직이는지는 섹션마다
 * 달라도 된다 — 같은 연출을 세 번 반복하면 세 번째 섹션은 아무도 안 본다.
 *
 * 되감아 올라가도 다시 재생하지 않는다. 스크롤할 때마다 글자가 다시 떠오르면
 * 읽던 자리를 놓친다(관찰자는 한 번 걸리면 `disconnect`).
 *
 * 모션 최소화 설정에서는 `globals.css` 의 전역 규칙이 transition 을 0 으로 만들어
 * 결과 상태만 즉시 보인다 — 여기서 따로 분기하지 않는다.
 */

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

export const TITLE_MS = 600;
export const CARD_DELAY_MS = 180;
export const CARD_MS = 800;

/** 카드가 완전히 앉는 시점. 카드 안쪽 애니메이션은 이때부터 돈다. */
export const CARD_SETTLED_MS = CARD_DELAY_MS + CARD_MS;

/** 기본값 `true` — 감싸는 섹션이 없으면 게이트 없이 그냥 보인다. */
const RevealContext = createContext(true);

export function useRevealed() {
  return useContext(RevealContext);
}

export function RevealSection({
  children,
  className,
  id,
}: {
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  const ref = useRef<HTMLElement>(null);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    // 25% ~ 35% 섹션 노출 시 1회 발동
    const ratio = Math.min(
      0.28,
      (window.innerHeight * 0.6) / Math.max(el.offsetHeight, 1),
    );

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (
            entry.isIntersecting &&
            entry.intersectionRatio >= ratio - 0.001
          ) {
            setRevealed(true);
            observer.disconnect();
          }
        }
      },
      { threshold: ratio },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      ref={ref}
      id={id}
      data-revealed={revealed ? "true" : "false"}
      className={`${className || ""} ${revealed ? "is-visible has-animated" : ""}`}
    >
      <RevealContext.Provider value={revealed}>
        {children}
      </RevealContext.Provider>
    </section>
  );
}

/** 제목 묶음 — 묶음은 나타나기만 하고, 움직임은 안쪽 `RevealLines`·`RevealFade` 가 맡는다. */
export function RevealTitle({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const revealed = useRevealed();

  return (
    <div
      data-revealed={revealed ? "true" : "false"}
      className={`${className || ""} ${revealed ? "is-visible has-animated" : ""}`}
      style={{
        opacity: revealed ? 1 : 0,
        transition: `opacity ${TITLE_MS / 2}ms ${EASE}`,
      }}
    >
      {children}
    </div>
  );
}

/** 카드 — 날아오지 않는다. 살짝 내려앉는다(28px · 0.985배). */
export function RevealCard({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const revealed = useRevealed();

  return (
    <div
      className={className}
      style={{
        opacity: revealed ? 1 : 0,
        transform: revealed ? "none" : "translateY(28px) scale(0.985)",
        transition: `opacity ${CARD_MS}ms ${EASE} ${CARD_DELAY_MS}ms, transform ${CARD_MS}ms ${EASE} ${CARD_DELAY_MS}ms`,
      }}
    >
      {children}
    </div>
  );
}

/** 제목 한 줄이 올라오는 시간과, 다음 줄이 뒤따르는 간격. */
export const LINE_MS = 900;
export const LINE_STAGGER_MS = 130;

/** 제목을 `<br />` 기준으로 줄로 나눈다. 조각(<>…</>) 안쪽까지 펼쳐서 본다. */
function splitLines(children: ReactNode): ReactNode[][] {
  const lines: ReactNode[][] = [[]];
  const walk = (nodes: ReactNode) => {
    Children.toArray(nodes).forEach((node) => {
      if (
        isValidElement<{ children?: ReactNode }>(node) &&
        node.type === Fragment
      )
        walk(node.props.children);
      else if (isValidElement(node) && node.type === "br") lines.push([]);
      else lines[lines.length - 1].push(node);
    });
  };
  walk(children);
  return lines.filter((line) => line.length > 0);
}

/**
 * 섹션 제목 — 줄마다 아래 가림막 뒤에서 밀려 올라온다(130ms 간격으로 한 줄씩).
 *
 * 글자가 흐려졌다 나타나는 대신 «떠오르는» 움직임이라, 섹션이 바뀌는 순간을 눈이 따라간다.
 * 가림막(overflow-hidden)에 받침 여백을 줘서 아래로 내려가는 획이 잘리지 않게 한다.
 */
export function RevealLines({ children }: { children: ReactNode }) {
  const revealed = useRevealed();

  return splitLines(children).map((line, i) => (
    <span key={i} className="-mb-[0.12em] block overflow-hidden pb-[0.12em]">
      <span
        className="inline-block"
        style={{
          transform: revealed ? "none" : "translateY(110%)",
          transition: `transform ${LINE_MS}ms ${EASE} ${i * LINE_STAGGER_MS}ms`,
        }}
      >
        {line}
      </span>
    </span>
  ));
}

/** 제목이 다 올라온 뒤 옅게 따라 나오는 것(섹션 설명 등). */
export function RevealFade({
  children,
  delay = 0,
}: {
  children: ReactNode;
  delay?: number;
}) {
  const revealed = useRevealed();

  return (
    <div
      style={{
        opacity: revealed ? 1 : 0,
        transform: revealed ? "none" : "translateY(10px)",
        transition: `opacity ${TITLE_MS}ms ${EASE} ${delay}ms, transform ${TITLE_MS}ms ${EASE} ${delay}ms`,
      }}
    >
      {children}
    </div>
  );
}
