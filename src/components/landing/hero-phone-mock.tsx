"use client";

import { useEffect, useRef, useState } from "react";
import { Bell, Check, Plus, Search, UtensilsCrossed } from "lucide-react";
import { cn } from "@/lib/utils";
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion";

/**
 * Hero story, played once like a real phone camera scan:
 * 1) the table QR card sits next to the phone; the camera shows it blurred
 * 2) the phone tilts toward it, the camera focuses, the frame locks on
 * 3) an "Open menu" banner appears and is tapped
 * 4) the menu slides up, the card steps aside, a dish goes into the cart
 *
 * Everything moves with CSS transitions on persistent elements (nothing is
 * swapped mid-motion), so each step eases out of the previous one.
 */

const PHASES = [
  "intro", // camera open, QR out of frame and soft
  "aim", // phone tilts toward the card, QR slides into frame
  "focus", // image sharpens, corner brackets close in on the QR
  "found", // brackets lock, "Open menu" banner rises
  "tap", // banner pressed
  "open", // menu sheet slides up, phone straightens, card steps aside
  "add", // a dish is added to the table cart
] as const;
type Phase = (typeof PHASES)[number];

/** When each phase starts (ms after mount). */
const TIMELINE: [Phase, number][] = [
  ["aim", 900],
  ["focus", 1700],
  ["found", 2450],
  ["tap", 3350],
  ["open", 3650],
  ["add", 5300],
];

/** Approx. iPhone 14 Pro Max proportions (430×932 logical). */
const PHONE = {
  frameW: "w-[270px] sm:w-[286px]",
  screenH: "h-[560px] sm:h-[590px]",
  minScene: "min-h-[600px] sm:min-h-[640px]",
} as const;

const EASE = "ease-[cubic-bezier(0.22,1,0.36,1)]";
const EASE_IN_OUT = "ease-[cubic-bezier(0.65,0,0.35,1)]";

const DEMO_DISHES = [
  {
    name: "Pumpkin Cream Soup",
    meta: "Soups · vegetarian",
    price: "₾14.00",
    image: "/landing/mock-dish-soup.jpg",
  },
  {
    name: "Khinkali",
    meta: "Mains · chef pick",
    price: "₾16.50",
    image: "/landing/mock-dish-khinkali.jpg",
  },
  {
    name: "Saperavi",
    meta: "Wine · glass",
    price: "₾10.00",
    image: "/landing/mock-dish-wine.jpg",
  },
] as const;

/** Index of the dish the demo guest adds to the cart. */
const ADDED_DISH = 1;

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

const QR_SIZE = 13;
const QR_CELLS: boolean[] = (() => {
  const cells: boolean[] = [];
  for (let y = 0; y < QR_SIZE; y += 1) {
    for (let x = 0; x < QR_SIZE; x += 1) {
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
  return cells;
})();

function QrGlyph({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn("grid gap-[1.5px] rounded-sm bg-white p-1.5", className)}
      style={{ gridTemplateColumns: `repeat(${QR_SIZE}, minmax(0, 1fr))` }}
    >
      {QR_CELLS.map((on, i) => (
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

function TableQrCard({ aimedAt, found }: { aimedAt: boolean; found: boolean }) {
  return (
    <div
      aria-hidden
      className={cn(
        "relative w-28 shrink-0 transition-transform duration-700 sm:w-40",
        EASE,
        aimedAt ? "scale-[1.03]" : "scale-100",
      )}
    >
      <div className="relative overflow-hidden rounded-2xl border border-[#c4a574]/40 bg-[linear-gradient(155deg,#5a3a26,#2f1c12)] p-2.5 shadow-[0_18px_40px_rgba(0,0,0,0.5)] sm:p-3.5">
        <div className="pointer-events-none absolute inset-0 opacity-30 [background-image:repeating-linear-gradient(90deg,rgba(255,255,255,0.05)_0_1px,transparent_1px_12px)]" />
        <div
          className={cn(
            "relative rounded-xl border-2 border-white bg-white p-3 transition-shadow duration-700",
            EASE,
            found
              ? "shadow-[0_0_0_5px_rgba(246,231,193,0.28),0_0_28px_rgba(246,231,193,0.35)]"
              : aimedAt
                ? "shadow-[0_0_0_3px_rgba(246,231,193,0.14)]"
                : "shadow-none",
          )}
        >
          <QrGlyph className="w-full" />
          <p className="mt-2 text-center text-[9px] font-semibold tracking-[0.14em] text-[#6d0808] uppercase">
            Table QR
          </p>
        </div>
      </div>
    </div>
  );
}

/** Corner bracket of the camera frame; `pos` picks the corner. */
function Bracket({ pos, locked }: { pos: "tl" | "tr" | "bl" | "br"; locked: boolean }) {
  return (
    <span
      className={cn(
        "absolute h-6 w-6 border-[#f6e7c1] transition-all duration-500",
        EASE,
        pos === "tl" && "top-0 left-0 rounded-tl-lg border-t-2 border-l-2",
        pos === "tr" && "top-0 right-0 rounded-tr-lg border-t-2 border-r-2",
        pos === "bl" && "bottom-0 left-0 rounded-bl-lg border-b-2 border-l-2",
        pos === "br" && "right-0 bottom-0 rounded-br-lg border-r-2 border-b-2",
        locked
          ? "border-[3px] opacity-100 drop-shadow-[0_0_6px_rgba(246,231,193,0.8)]"
          : "opacity-80",
      )}
    />
  );
}

function CameraScreen({ reached }: { reached: (p: Phase) => boolean }) {
  const inFrame = reached("aim");
  const sharp = reached("focus");
  const locked = reached("found");
  const pressed = reached("tap");
  const hint = locked ? "" : sharp ? "Scanning…" : "Point at the table QR";

  return (
    <div className="relative flex h-full flex-col overflow-hidden bg-[#140a08]">
      {/* Camera feed: a warm, out-of-focus table with the QR card on it */}
      <div
        className={cn(
          "absolute inset-0 transition-[filter,transform] duration-700",
          EASE_IN_OUT,
          sharp ? "blur-0" : "blur-[1.5px]",
          inFrame ? "scale-100" : "scale-[1.06]",
        )}
      >
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,#4a2e1d_0%,#24140d_55%,#120806_100%)]" />
        <div className="absolute inset-x-0 bottom-0 h-1/3 bg-[linear-gradient(180deg,transparent,rgba(90,58,38,0.45))]" />
        <div className="absolute top-[14%] left-[12%] size-16 rounded-full bg-[#f6c98a]/10 blur-xl" />
        <div className="absolute top-[22%] right-[10%] size-10 rounded-full bg-[#f6c98a]/15 blur-lg" />

        {/* The QR card as the camera sees it */}
        <div
          className={cn(
            "absolute top-[42%] left-1/2 w-[112px] transition-[transform,opacity,filter] duration-[800ms]",
            EASE_IN_OUT,
            inFrame
              ? "-translate-x-1/2 -translate-y-1/2 -rotate-3 opacity-100"
              : "translate-x-[10%] -translate-y-[38%] rotate-[-9deg] opacity-70",
            sharp ? "blur-0" : "blur-[2.5px]",
          )}
        >
          <div className="rounded-lg bg-[linear-gradient(155deg,#5a3a26,#2f1c12)] p-1.5 shadow-[0_10px_24px_rgba(0,0,0,0.45)]">
            <div className="rounded-md bg-white p-1.5">
              <QrGlyph className="w-full p-0.5" />
            </div>
          </div>
        </div>
      </div>

      {/* Frame brackets: wide while searching, close in on the QR when focused */}
      <div
        className={cn(
          "absolute top-[42%] left-1/2 -translate-x-1/2 -translate-y-1/2 transition-[width,height] duration-500",
          EASE,
          sharp ? "size-[136px]" : "size-[176px]",
        )}
      >
        <Bracket pos="tl" locked={locked} />
        <Bracket pos="tr" locked={locked} />
        <Bracket pos="bl" locked={locked} />
        <Bracket pos="br" locked={locked} />
      </div>

      {/* Top hint */}
      <div className="absolute inset-x-0 top-12 flex justify-center">
        <p
          className={cn(
            "rounded-full bg-black/35 px-3 py-1 text-[9px] font-medium tracking-[0.12em] text-[#f6e7c1] uppercase backdrop-blur-sm transition-opacity duration-300",
            hint ? "opacity-100" : "opacity-0",
          )}
        >
          {hint || " "}
        </p>
      </div>

      {/* Detected-link banner, like the system camera's QR prompt */}
      <div className="absolute inset-x-3 bottom-16">
        <div
          className={cn(
            "flex items-center gap-2 rounded-2xl bg-[#faf6f0]/95 p-2 shadow-[0_10px_30px_rgba(0,0,0,0.4)] backdrop-blur transition-[transform,opacity,background-color] duration-500",
            EASE,
            locked ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0",
            pressed && "scale-[0.96] bg-[#ece3d3]",
          )}
        >
          <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[#6d0808] text-[#f6e7c1]">
            <UtensilsCrossed className="size-3.5" aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[10px] font-semibold text-[#2d0000]">
              AltaTab Demo · Table 1
            </p>
            <p className="truncate text-[8px] text-[#5c4038]">altatab.com</p>
          </div>
          <span className="shrink-0 rounded-full bg-[#6d0808] px-2.5 py-1 text-[8px] font-semibold text-[#f3ebe0]">
            Open menu
          </span>
        </div>
      </div>

      {/* Shutter, so it reads as a camera */}
      <div className="absolute inset-x-0 bottom-4 flex justify-center">
        <span className="size-8 rounded-full border-2 border-white/70 bg-white/15" />
      </div>
    </div>
  );
}

function MenuScreen({ added }: { added: boolean }) {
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
            <span className="flex h-5 min-w-6 items-center justify-center rounded border border-[#757d6f]/40 px-1 text-[7px] font-semibold text-[#757d6f]">
              KA
            </span>
            <span className="flex h-5 min-w-6 items-center justify-center rounded bg-[#6d0808] px-1 text-[7px] font-semibold text-[#f3ebe0]">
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
            {["All", "Soups", "Mains", "Wine"].map((chip, i) => (
              <span
                key={chip}
                className={cn(
                  "rounded-full px-2 py-0.5 text-[8px] font-medium",
                  i === 0
                    ? "bg-[#6d0808] text-[#f3ebe0]"
                    : "border border-[#757d6f]/30 bg-[#f7f4eb] text-[#5c4038]",
                )}
              >
                {chip}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-2 overflow-hidden px-2.5 pt-2.5 pb-1">
        {DEMO_DISHES.map((dish, index) => {
          const justAdded = added && index === ADDED_DISH;
          return (
            <article
              key={dish.name}
              className={cn(
                "overflow-hidden rounded-xl border bg-[#f7f4eb] transition-[border-color,box-shadow] duration-500",
                EASE,
                justAdded
                  ? "border-[#6d0808]/35 shadow-[0_4px_14px_rgba(109,8,8,0.12)]"
                  : "border-[#757d6f]/30",
              )}
            >
              <div className="flex gap-2 p-1.5">
                <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-[#e4dfc8]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={dish.image} alt="" className="size-full object-cover" />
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
                  <span
                    className={cn(
                      "mt-1.5 inline-flex h-6 items-center gap-0.5 rounded-md px-2 text-[8px] font-semibold transition-colors duration-300",
                      justAdded
                        ? "hero-tap bg-[#2f5d3a] text-white"
                        : "bg-[#6d0808] text-[#f3ebe0]",
                    )}
                  >
                    {justAdded ? (
                      <Check className="size-2.5" aria-hidden />
                    ) : (
                      <Plus className="size-2.5" aria-hidden />
                    )}
                    {justAdded ? "Added" : "Add"}
                  </span>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <div className="shrink-0 rounded-t-2xl border-t border-[#757d6f]/25 bg-[#FAF6F0] p-2">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[9px] font-semibold text-[#2d0000]">Your table</p>
            <p className="text-[8px] text-[#5c4038]">
              {added ? "2 items · ready to send" : "1 item"}
            </p>
          </div>
          <p
            key={added ? "after" : "before"}
            className={cn(
              "text-[10px] font-semibold tabular-nums text-[#6d0808]",
              added && "hero-bump",
            )}
          >
            {added ? "₾30.50" : "₾14.00"}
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
  // Reduced motion skips the story and shows the finished state.
  const phase: Phase = reduced ? "add" : animPhase;
  const reached = (p: Phase) => PHASES.indexOf(phase) >= PHASES.indexOf(p);
  const sceneRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const scene = sceneRef.current;
    if (reduced || !scene) return;
    let ids: number[] = [];
    // Play once, when most of the phone is on screen (on mobile it sits
    // below the fold, so starting on mount would play it unseen).
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        ids = TIMELINE.map(([next, ms]) =>
          window.setTimeout(() => setPhase(next), ms),
        );
      },
      { threshold: 0.55 },
    );
    observer.observe(scene);
    return () => {
      observer.disconnect();
      ids.forEach((id) => window.clearTimeout(id));
    };
  }, [reduced]);

  const aiming = reached("aim") && !reached("open");
  const menuOpen = reached("open");

  return (
    <div className={cn("relative mx-auto w-[min(100%,480px)]", className)}>
      <style>{`
        @keyframes hero-enter {
          from { opacity: 0; transform: translateY(14px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes hero-tap {
          0% { transform: scale(1); }
          35% { transform: scale(0.9); }
          100% { transform: scale(1); }
        }
        @keyframes hero-bump {
          0% { transform: translateY(0); }
          40% { transform: translateY(-3px); }
          100% { transform: translateY(0); }
        }
        .hero-root { animation: hero-enter 0.7s cubic-bezier(0.22, 1, 0.36, 1) both; }
        .hero-tap { animation: hero-tap 0.35s cubic-bezier(0.22, 1, 0.36, 1) both; }
        .hero-bump { animation: hero-bump 0.4s cubic-bezier(0.22, 1, 0.36, 1) 0.1s both; }
        @media (prefers-reduced-motion: reduce) {
          .hero-root, .hero-tap, .hero-bump { animation: none !important; }
        }
      `}</style>

      <div
        aria-hidden
        className="pointer-events-none absolute -inset-10 -z-10 rounded-full bg-[radial-gradient(circle,rgba(246,231,193,0.2),transparent_70%)] blur-2xl"
      />

      <div
        ref={sceneRef}
        className={cn(
          "hero-root relative flex items-center justify-center pb-2 pt-4",
          PHONE.minScene,
        )}
      >
        {/* The card steps aside once the menu is open: it fades and its
            width closes, so the phone glides to the centre instead of jumping. */}
        <div
          className={cn(
            "shrink-0 transition-[max-width,opacity,margin,transform] duration-[900ms]",
            EASE_IN_OUT,
            menuOpen
              ? "mr-0 max-w-0 -translate-x-3 opacity-0"
              : "mr-3 max-w-40 translate-x-0 opacity-100 sm:mr-5",
          )}
        >
          <TableQrCard aimedAt={aiming} found={reached("found") && !menuOpen} />
        </div>

        {/* ~iPhone 14 Pro Max frame (430×932 logical aspect) */}
        <div
          className={cn(
            "relative z-10 shrink-0 origin-[50%_90%] transition-transform duration-700",
            EASE_IN_OUT,
            PHONE.frameW,
            aiming ? "-translate-x-2 -rotate-[5deg]" : "translate-x-0 rotate-0",
          )}
        >
          <div className="relative overflow-hidden rounded-[2.6rem] border border-[#f6e7c1]/40 bg-[#1a0c0a] p-[9px] shadow-[0_26px_60px_rgba(0,0,0,0.55)]">
            <div
              aria-hidden
              className="absolute top-4 left-1/2 z-20 h-5.5 w-24 -translate-x-1/2 rounded-full bg-black/90"
            />
            <div
              className={cn(
                "relative overflow-hidden rounded-[2.05rem] bg-[#140a08]",
                PHONE.screenH,
              )}
            >
              <CameraScreen reached={reached} />
              {/* The menu opens as a sheet sliding up over the camera */}
              <div
                className={cn(
                  "absolute inset-0 transition-transform duration-700",
                  EASE,
                  menuOpen ? "translate-y-0" : "translate-y-full",
                )}
              >
                <MenuScreen added={reached("add")} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
