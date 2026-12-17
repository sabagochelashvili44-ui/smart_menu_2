"use client";

import { useEffect, useRef, useState } from "react";
import { Bell, Check, Plus, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion";

/**
 * Simple 2D hero story (as requested):
 * 1) QR card + phone side-by-side
 * 2) Phone scans the table QR
 * 3) Menu opens on the phone with a light scroll
 *
 * Avoids nested CSS 3D (warping / z-fighting) and keeps a calm single timeline.
 */

type Phase = "intro" | "scan" | "lock" | "menu" | "hold";

/** One-shot timeline on first home visit (no loop). */
const T = {
  scan: 900,
  lock: 2800,
  menu: 3600,
  hold: 4400,
} as const;

/** Approx. iPhone 14 Pro Max proportions (430×932 logical). */
const PHONE = {
  frameW: "w-[270px] sm:w-[286px]",
  screenH: "h-[560px] sm:h-[590px]",
  minScene: "min-h-[600px] sm:min-h-[640px]",
} as const;

const DEMO_DISHES = [
  {
    name: "Garden Grill Plate",
    meta: "Mains · vegetarian",
    price: "₾14.00",
    image: "/landing/mock-dish-soup.jpg",
  },
  {
    name: "Creamy Demo Pasta",
    meta: "Mains · chef pick",
    price: "₾16.50",
    image: "/landing/mock-dish-khinkali.jpg",
  },
  {
    name: "Demo Red Pour",
    meta: "Drinks · glass",
    price: "₾10.00",
    image: "/landing/mock-dish-wine.jpg",
  },
] as const;

function qrFinderOn(x: number, y: number, ox: number, oy: number) {
  const px = x - ox;
  const py = y - oy;
  if (px < 0 || py < 0 || px > 4 || py > 4) return false;
  return (
    px === 0 ||
    px === 4 ||
    py === 0 ||
    py === 4 ||
    (px >= 1 && px <= 3 && py >= 1 && py <= 3)
  );
}

function QrGlyph({ className }: { className?: string }) {
  const size = 13;
  const cells: boolean[] = [];
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const finder =
        qrFinderOn(x, y, 0, 0) ||
        qrFinderOn(x, y, 8, 0) ||
        qrFinderOn(x, y, 0, 8);
      const inFinder =
        (x < 5 && y < 5) || (x > 7 && y < 5) || (x < 5 && y > 7);
      const noise =
        !inFinder && ((x * 3 + y * 5) % 4 === 0 || (x * y + 7) % 5 === 0);
      cells.push(finder || noise);
    }
  }

  return (
    <div
      aria-hidden
      className={cn("grid gap-[1.5px] rounded-sm bg-white p-1.5", className)}
      style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}
    >
      {cells.map((on, i) => (
        <span
          key={i}
          className={cn(
            "aspect-square rounded-[0.5px]",
            on ? "bg-[#1a0c0a]" : "bg-transparent",
          )}
        />
      ))}
    </div>
  );
}

function TableQrCard({ scanning }: { scanning: boolean }) {
  return (
    <div
      aria-hidden
      className={cn(
        "relative w-36 shrink-0 transition-transform duration-500 sm:w-40",
        scanning ? "scale-[1.03]" : "scale-100",
      )}
    >
      <div className="relative overflow-hidden rounded-2xl border border-[#c4a574]/40 bg-[linear-gradient(155deg,#5a3a26,#2f1c12)] p-3.5 shadow-[0_18px_40px_rgba(0,0,0,0.5)]">
        <div className="pointer-events-none absolute inset-0 opacity-30 [background-image:repeating-linear-gradient(90deg,rgba(255,255,255,0.05)_0_1px,transparent_1px_12px)]" />
        <div
          className={cn(
            "relative rounded-xl border-2 border-white bg-white p-3",
            scanning && "hero-qr-glow",
          )}
        >
          <QrGlyph className="w-full" />
          <p className="mt-2 text-center text-[9px] font-semibold tracking-[0.14em] text-[#6d0808] uppercase">
            Table QR
          </p>
          {scanning ? (
            <div className="pointer-events-none absolute inset-2 overflow-hidden rounded-md">
              <div className="hero-beam absolute inset-x-0 h-0.5 bg-[#6d0808]/70 shadow-[0_0_8px_rgba(109,8,8,0.45)]" />
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function ScanScreen({
  active,
  locked,
}: {
  active: boolean;
  locked: boolean;
}) {
  return (
    <div className="relative flex h-full flex-col bg-[#140a08]">
      <div className="h-5 shrink-0" />
      <div className="relative min-h-0 flex-1">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,#3a2418_0%,#140a08_78%)]" />
        <div className="absolute top-[40%] left-1/2 size-36 -translate-x-1/2 -translate-y-1/2">
          <span className="absolute top-0 left-0 h-6 w-6 rounded-tl-md border-t-2 border-l-2 border-[#f6e7c1]" />
          <span className="absolute top-0 right-0 h-6 w-6 rounded-tr-md border-t-2 border-r-2 border-[#f6e7c1]" />
          <span className="absolute bottom-0 left-0 h-6 w-6 rounded-bl-md border-b-2 border-l-2 border-[#f6e7c1]" />
          <span className="absolute right-0 bottom-0 h-6 w-6 rounded-br-md border-r-2 border-b-2 border-[#f6e7c1]" />
          {active && !locked ? (
            <div className="absolute inset-4 overflow-hidden rounded-sm">
              <div className="hero-beam absolute inset-x-0 h-0.5 rounded-full bg-[#f6e7c1] shadow-[0_0_10px_rgba(246,231,193,0.75)]" />
            </div>
          ) : null}
        </div>
        <div className="absolute inset-x-0 bottom-6 flex flex-col items-center gap-2">
          {locked ? (
            <div className="hero-lock flex size-8 items-center justify-center rounded-full bg-[#f6e7c1] text-[#3a0a0a]">
              <Check className="size-3.5" strokeWidth={2.5} aria-hidden />
            </div>
          ) : active ? (
            <div className="h-1 w-20 overflow-hidden rounded-full bg-white/15">
              <div className="hero-progress h-full rounded-full bg-[#f6e7c1]" />
            </div>
          ) : (
            <p className="text-[9px] font-medium tracking-[0.16em] text-[#f6e7c1]/7 uppercase">
              Aim at table QR
            </p>
          )}
          {active || locked ? (
            <p className="text-[9px] font-medium tracking-[0.16em] text-[#f6e7c1]/85 uppercase">
              {locked ? "Ready" : "Scanning"}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function MenuScreen({ playScroll }: { playScroll: boolean }) {
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!playScroll || !listRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const el = listRef.current;
    let cancelled = false;
    const wait = (ms: number) =>
      new Promise<void>((resolve) => {
        window.setTimeout(resolve, ms);
      });

    void (async () => {
      await wait(450);
      if (cancelled) return;
      el.scrollTo({ top: 70, behavior: "smooth" });
      await wait(900);
      if (cancelled) return;
      el.scrollTo({ top: 0, behavior: "smooth" });
    })();

    return () => {
      cancelled = true;
    };
  }, [playScroll]);

  return (
    <div className="flex h-full flex-col bg-[#eeead7]">
      <div className="h-5 shrink-0" />
      <div className="shrink-0 border-b border-[#757d6f]/30 bg-[#eeead7]">
        <div className="flex items-center gap-2 px-2.5 py-2">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#6d0808] text-[8px] font-semibold text-[#f6e7c1]">
            AT
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11px] font-semibold text-[#2d0000]">
              AltaTab Demo
            </p>
            <p className="text-[9px] text-[#5c4038]">Table 1</p>
          </div>
          <div className="flex shrink-0 gap-0.5">
            <span className="flex h-5 min-w-6 items-center justify-center rounded bg-[#6d0808] px-1 text-[7px] font-semibold text-[#f3ebe0]">
              KA
            </span>
            <span className="flex h-5 min-w-6 items-center justify-center rounded border border-[#757d6f]/40 px-1 text-[7px] font-semibold text-[#757d6f]">
              EN
            </span>
          </div>
        </div>
        <div className="border-t border-[#757d6f]/30 px-2.5 py-2">
          <div className="relative">
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-2 size-3 -translate-y-1/2 text-[#757d6f]"
            />
            <div className="flex h-7 items-center rounded-lg border border-[#6d0808]/15 bg-[#e4dfc8] pr-2 pl-7">
              <span className="text-[9px] text-[#5c4038]/70">Search dishes…</span>
            </div>
          </div>
          <div className="mt-1.5 flex gap-1">
            <span className="rounded-full bg-[#6d0808] px-2 py-0.5 text-[8px] font-medium text-[#f3ebe0]">
              All
            </span>
            <span className="rounded-full border border-[#757d6f]/30 bg-[#f7f4eb] px-2 py-0.5 text-[8px] font-medium text-[#5c4038]">
              Mains
            </span>
            <span className="rounded-full border border-[#757d6f]/30 bg-[#f7f4eb] px-2 py-0.5 text-[8px] font-medium text-[#5c4038]">
              Drinks
            </span>
          </div>
        </div>
      </div>

      <div
        ref={listRef}
        className="min-h-0 flex-1 space-y-2 overflow-y-auto px-2.5 pt-2.5 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {DEMO_DISHES.map((dish) => (
          <article
            key={dish.name}
            className="overflow-hidden rounded-xl border border-[#757d6f]/30 bg-[#f7f4eb]"
          >
            <div className="flex gap-2 p-1.5">
              <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-[#e4dfc8]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={dish.image}
                  alt=""
                  className="size-full object-cover"
                />
              </div>
              <div className="min-w-0 flex-1 py-0.5">
                <div className="flex items-start justify-between gap-1">
                  <div className="min-w-0">
                    <p className="truncate text-[10px] font-semibold text-[#2d0000]">
                      {dish.name}
                    </p>
                    <p className="mt-0.5 truncate text-[8px] text-[#5c4038]">
                      {dish.meta}
                    </p>
                  </div>
                  <p className="shrink-0 text-[10px] font-semibold tabular-nums text-[#6d0808]">
                    {dish.price}
                  </p>
                </div>
                <span className="mt-1.5 inline-flex h-6 items-center gap-0.5 rounded-md bg-[#6d0808] px-2 text-[8px] font-semibold text-[#f3ebe0]">
                  <Plus className="size-2.5" aria-hidden />
                  Add
                </span>
              </div>
            </div>
          </article>
        ))}
      </div>

      <div className="shrink-0 rounded-t-2xl border-t border-[#757d6f]/25 bg-[#FAF6F0] p-2">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[9px] font-semibold text-[#2d0000]">Your table</p>
            <p className="text-[8px] text-[#5c4038]">2 items · ready to send</p>
          </div>
          <p className="text-[10px] font-semibold tabular-nums text-[#6d0808]">
            ₾30.50
          </p>
        </div>
        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
          <div className="flex h-8 items-center justify-center gap-1 rounded-lg border-2 border-[#D4AF37] bg-[#FAF6F0]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/chef-icon.png" alt="" className="h-5 w-5 object-contain" />
            <span className="text-[8px] font-semibold text-[#5A121A]">Chef</span>
          </div>
          <div className="flex h-8 items-center justify-center gap-1 rounded-lg bg-[#5A121A] text-white">
            <Bell className="size-3" aria-hidden />
            <span className="text-[8px] font-semibold">Waiter</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function HeroPhoneMock({ className }: { className?: string }) {
  const [animPhase, setPhase] = useState<Phase>("intro");
  const reduced = usePrefersReducedMotion();
  // Reduced motion skips the animation and shows the finished state.
  const phase: Phase = reduced ? "hold" : animPhase;
  const timeoutsRef = useRef<number[]>([]);

  useEffect(() => {
    if (reduced) return;

    let alive = true;
    const clearBag = () => {
      for (const id of timeoutsRef.current) window.clearTimeout(id);
      timeoutsRef.current = [];
    };
    const at = (ms: number, fn: () => void) => {
      timeoutsRef.current.push(
        window.setTimeout(() => {
          if (alive) fn();
        }, ms),
      );
    };

    // Play once on mount — never restart.
    clearBag();
    at(T.scan, () => setPhase("scan"));
    at(T.lock, () => setPhase("lock"));
    at(T.menu, () => setPhase("menu"));
    at(T.hold, () => setPhase("hold"));

    return () => {
      alive = false;
      clearBag();
    };
  }, [reduced]);

  const scanning = !reduced && (phase === "scan" || phase === "lock");
  const showMenu = reduced || phase === "menu" || phase === "hold";
  const phoneScanningPose = scanning;

  return (
    <div className={cn("relative mx-auto w-[min(100%,480px)]", className)}>
      <style>{`
        @keyframes hero-enter {
          from { opacity: 0; transform: translateY(14px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes hero-beam {
          0% { top: 12%; }
          100% { top: 84%; }
        }
        @keyframes hero-progress {
          from { transform: translateX(-100%); }
          to { transform: translateX(0); }
        }
        @keyframes hero-qr-glow {
          0%, 100% { box-shadow: 0 0 0 0 rgba(246,231,193,0); }
          50% { box-shadow: 0 0 0 6px rgba(246,231,193,0.16); }
        }
        @keyframes hero-lock {
          from { opacity: 0; transform: scale(0.8); }
          to { opacity: 1; transform: scale(1); }
        }
        @keyframes hero-menu-in {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes hero-phone-scan {
          from { transform: translateX(0) rotate(0deg); }
          to { transform: translateX(-10px) rotate(-8deg); }
        }
        @keyframes hero-phone-settle {
          from { transform: translateX(-10px) rotate(-8deg); }
          to { transform: translateX(0) rotate(0deg); }
        }
        @keyframes hero-table-fade {
          from { opacity: 1; transform: translateX(0); }
          to { opacity: 0; transform: translateX(-12px); }
        }

        .hero-root { animation: hero-enter 0.7s cubic-bezier(0.22, 1, 0.36, 1) both; }
        .hero-beam { animation: hero-beam 1.05s linear infinite alternate; }
        .hero-progress { width: 100%; animation: hero-progress 1.8s linear both; }
        .hero-qr-glow { animation: hero-qr-glow 1.3s ease-in-out infinite; }
        .hero-lock { animation: hero-lock 0.3s cubic-bezier(0.22, 1, 0.36, 1) both; }
        .hero-menu-in { animation: hero-menu-in 0.45s ease both; }
        .hero-phone-scan {
          animation: hero-phone-scan 0.55s cubic-bezier(0.22, 1, 0.36, 1) both;
          transform-origin: 50% 90%;
        }
        .hero-phone-settle {
          animation: hero-phone-settle 0.55s cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        .hero-table-fade {
          animation: hero-table-fade 0.5s ease forwards;
          pointer-events: none;
        }

        @media (prefers-reduced-motion: reduce) {
          .hero-root, .hero-beam, .hero-progress, .hero-qr-glow,
          .hero-lock, .hero-menu-in, .hero-phone-scan, .hero-phone-settle,
          .hero-table-fade { animation: none !important; }
        }
      `}</style>

      <div
        aria-hidden
        className="pointer-events-none absolute -inset-10 -z-10 rounded-full bg-[radial-gradient(circle,rgba(246,231,193,0.2),transparent_70%)] blur-2xl"
      />

      <div
        className={cn(
          "hero-root relative flex items-center justify-center gap-4 pb-2 pt-4 sm:gap-5",
          PHONE.minScene,
        )}
      >
        {!reduced && phase !== "hold" ? (
          <div
            className={cn("shrink-0", phase === "menu" && "hero-table-fade")}
          >
            <TableQrCard scanning={scanning} />
          </div>
        ) : null}

        {scanning ? (
          <div
            aria-hidden
            className="hidden h-px w-5 shrink-0 bg-[linear-gradient(90deg,transparent,#f6e7c1,transparent)] sm:block"
          />
        ) : null}

        {/* ~iPhone 14 Pro Max frame (430×932 logical aspect) */}
        <div
          className={cn(
            "relative z-10 shrink-0",
            PHONE.frameW,
            phoneScanningPose && "hero-phone-scan",
            (phase === "menu" || phase === "hold") &&
              !reduced &&
              "hero-phone-settle",
          )}
        >
          <div className="relative overflow-hidden rounded-[2.6rem] border border-[#f6e7c1]/40 bg-[#1a0c0a] p-[9px] shadow-[0_26px_60px_rgba(0,0,0,0.55)]">
            <div
              aria-hidden
              className="absolute top-4 left-1/2 z-20 h-5.5 w-24 -translate-x-1/2 rounded-full bg-black/90"
            />
            <div
              className={cn(
                "relative overflow-hidden rounded-[2.05rem] bg-[#eeead7]",
                PHONE.screenH,
              )}
            >
              {scanning || phase === "intro" ? (
                <ScanScreen
                  active={phase === "scan"}
                  locked={phase === "lock"}
                />
              ) : null}
              {showMenu ? (
                <div
                  className={cn(
                    "absolute inset-0",
                    phase === "menu" && !reduced && "hero-menu-in",
                  )}
                >
                  <MenuScreen playScroll={phase === "hold"} />
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
