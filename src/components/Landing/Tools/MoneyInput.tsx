const won = (value: number) => value.toLocaleString("ko-KR");

/** 금액 칸 — 숫자만 받고 세 자리마다 쉼표를 찍는다. 값은 쉼표 없는 글자로 들고 있는다. */
export default function MoneyInput({
  label,
  hideLabel = false,
  value,
  onChange,
  placeholder = "0",
  size = "md",
}: {
  label: string;
  hideLabel?: boolean;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  size?: "md" | "lg";
}) {
  return (
    <label className="block">
      <span
        className={hideLabel ? "sr-only" : "text-text text-base font-semibold"}
      >
        {label}
      </span>
      <span className={`relative block ${hideLabel ? "" : "mt-2"}`}>
        <input
          value={value ? won(Number(value)) : ""}
          onChange={(event) =>
            onChange(event.target.value.replace(/\D/g, "").slice(0, 12))
          }
          inputMode="numeric"
          autoComplete="off"
          placeholder={placeholder}
          className={`text-text border-border placeholder:text-muted rounded-control focus-visible:outline-primary w-full border bg-white text-right font-semibold tabular-nums focus-visible:outline-2 focus-visible:outline-offset-1 ${
            size === "lg"
              ? "h-16 pr-12 pl-5 text-2xl sm:h-18 sm:text-[32px]"
              : "h-12 pr-9 pl-3 text-base"
          }`}
        />
        <span
          aria-hidden="true"
          className={`text-muted pointer-events-none absolute top-1/2 -translate-y-1/2 ${size === "lg" ? "right-5 text-lg" : "right-3 text-sm"}`}
        >
          원
        </span>
      </span>
    </label>
  );
}
