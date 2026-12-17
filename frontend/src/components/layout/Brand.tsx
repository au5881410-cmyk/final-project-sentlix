import Image from "next/image";
import mark from "@/app/icon.svg";

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <Image src={mark} alt="" unoptimized className="h-auto w-[35px]" width={35} height={39} />
      <span className={compact ? "sr-only" : "text-[1.375rem] font-extrabold tracking-[-0.045em]"}>SentinelX</span>
    </span>
  );
}
