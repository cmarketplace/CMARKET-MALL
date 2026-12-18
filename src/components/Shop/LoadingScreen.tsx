import { SemoNemoLogo } from "@/components/Landing/SemoNemoLogo";

/** 화면을 불러오는 동안 — 헤더처럼 semo ↔ nemo 가 바뀌고, 그 옆에서 꽃(%)이 계속 돈다. */
export function LoadingScreen({ className = "min-h-dvh" }: { className?: string }) {
  return (
    <div role="status" className={`flex w-full items-center justify-center ${className}`}>
      <SemoNemoLogo loading title="불러오는 중" className="h-10 w-auto text-[#343434] sm:h-12" />
    </div>
  );
}
