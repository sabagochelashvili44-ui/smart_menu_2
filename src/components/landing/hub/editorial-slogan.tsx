"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion";
import { useLandingLocale } from "@/components/landing/landing-locale";

export function EditorialSlogan({ className }: { className?: string }) {
  const sectionRef = useRef<HTMLElement>(null);
  const [inView, setSloganIn] = useState(false);
  const [animKey, setAnimKey] = useState(0);
  const reduced = usePrefersReducedMotion();
  const { t } = useLandingLocale();
  const sloganIn = inView || reduced;

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || reduced) return;

    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setSloganIn(false);
          // Next frame: re-enable so CSS animation runs every time the section enters view
          requestAnimationFrame(() => {
            setAnimKey((k) => k + 1);
            setSloganIn(true);
          });
        } else {
          setSloganIn(false);
        }
      },
      { threshold: 0.18, rootMargin: "0px 0px -6% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [reduced]);

  return (
    <section
      ref={sectionRef}
      className={cn("relative w-full overflow-x-clip", className)}
    >
      <style>{`
        @keyframes editorial-line-in {
          from {
            opacity: 0;
            transform: translateX(-4.5rem);
            filter: blur(4px);
          }
          to {
            opacity: 1;
            transform: translateX(0);
            filter: blur(0);
          }
        }
        .editorial-line {
          display: block;
          width: max-content;
          max-width: 100%;
          opacity: 0;
          transform: translateX(-4.5rem);
        }
        .editorial-line.is-in {
          animation: editorial-line-in 1.15s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        .editorial-line.is-in.delay-2 {
          animation-delay: 0.38s;
        }
        @media (prefers-reduced-motion: reduce) {
          .editorial-line.is-in {
            animation: none !important;
            opacity: 1 !important;
            transform: none !important;
            filter: none !important;
          }
        }
      `}</style>

      <div aria-hidden className="absolute inset-0 z-0 bg-[#1A1410]" />

      <div className="relative z-20 mx-auto flex min-h-[560px] w-full max-w-[1100px] flex-col items-center justify-center gap-10 px-5 py-12 sm:px-8 lg:flex-row lg:items-center lg:justify-between lg:gap-12 lg:px-8 lg:py-0">
        <div className="relative z-20 flex w-full min-w-0 flex-1 items-center justify-center overflow-visible lg:max-w-[560px] lg:justify-start">
          <h2
            className="w-full max-w-full text-center text-[1.85rem] font-semibold tracking-[-0.035em] text-[#f3ebe0] sm:text-[2.4rem] md:text-[2.75rem] lg:text-left lg:text-[clamp(2.25rem,3.2vw,3.05rem)]"
            style={{ lineHeight: 1.18 }}
          >
            <span
              key={`l1-${animKey}`}
              className={cn(
                "editorial-line mx-auto whitespace-nowrap lg:mx-0",
                sloganIn && "is-in",
              )}
            >
              {t.sloganLine1}
            </span>
            <span
              key={`l2-${animKey}`}
              className={cn(
                "editorial-line mx-auto mt-[0.14em] whitespace-nowrap delay-2 lg:mx-0",
                sloganIn && "is-in",
              )}
            >
              {t.sloganLine2}
            </span>
          </h2>
        </div>

        <div className="relative flex w-full shrink-0 items-center justify-center lg:w-auto">
          {/* +10% vs previous 290×380 / 350×460 / 390×520 */}
          <div className="relative h-[418px] w-[319px] sm:h-[506px] sm:w-[385px] lg:h-[572px] lg:w-[429px]">
            <Image
              src="/landing/altatab-wooden-stand-final.png"
              alt=""
              fill
              sizes="429px"
              className="object-contain object-center"
              priority
            />
          </div>
        </div>
      </div>
    </section>
  );
}
