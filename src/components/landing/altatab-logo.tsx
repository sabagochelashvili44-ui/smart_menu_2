import Image from "next/image";
import { cn } from "@/lib/utils";

type AltatabLogoProps = {
  className?: string;
  markClassName?: string;
  wordmarkClassName?: string;
  showWordmark?: boolean;
  /** Brand mark image next to the wordmark. On by default. */
  showMark?: boolean;
  priority?: boolean;
};

/** AltaTab brand mark + wordmark for header/footer. */
export function AltatabLogo({
  className,
  markClassName,
  wordmarkClassName,
  showWordmark = true,
  showMark = true,
  priority = false,
}: AltatabLogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      {showMark ? (
        <span
          className={cn(
            "relative inline-block size-9 shrink-0 overflow-hidden rounded-md bg-[#F3E6D5] sm:size-10",
            markClassName,
          )}
        >
          <Image
            src="/landing/altatab-mark.png"
            alt=""
            fill
            sizes="40px"
            className="object-contain object-center p-[18%] [filter:contrast(1.08)_saturate(1.06)]"
            priority={priority}
            unoptimized
          />
        </span>
      ) : null}
      {showWordmark ? (
        <span
          className={cn(
            "text-[1.05rem] font-semibold tracking-[-0.04em] sm:text-lg",
            wordmarkClassName,
          )}
        >
          AltaTab
        </span>
      ) : null}
    </span>
  );
}
