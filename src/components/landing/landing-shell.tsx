"use client";

import {
  createContext,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useSearchParams } from "next/navigation";
import { AltatabHeader } from "@/components/landing/altatab-header";
import { LandingFooter } from "@/components/landing/landing-footer";
import {
  LandingLocaleProvider,
} from "@/components/landing/landing-locale";
import { RequestAccessModal } from "@/components/landing/request-access-modal";

export const ADMIN_LOGIN_HREF = "/login";

type LandingActions = {
  openAccess: () => void;
};

const LandingActionsContext = createContext<LandingActions | null>(null);

export function useLandingActions() {
  const ctx = useContext(LandingActionsContext);
  if (!ctx) {
    throw new Error("useLandingActions must be used within LandingShell");
  }
  return ctx;
}

function ShellAccessBridge({ onOpenAccess }: { onOpenAccess: () => void }) {
  const searchParams = useSearchParams();
  useEffect(() => {
    if (searchParams.get("access") === "1") onOpenAccess();
  }, [searchParams, onOpenAccess]);
  return null;
}

function LandingShellInner({ children }: { children: ReactNode }) {
  const [accessOpen, setAccessOpen] = useState(false);
  const openAccess = useCallback(() => setAccessOpen(true), []);
  const actions = useMemo(() => ({ openAccess }), [openAccess]);

  return (
    <LandingActionsContext.Provider value={actions}>
      <div className="landing-root flex min-h-full flex-col overflow-x-clip bg-[#140806] text-[#2d0000]">
        <style>{`
          html { scroll-behavior: smooth; }
          @media (prefers-reduced-motion: reduce) {
            html { scroll-behavior: auto; }
          }
        `}</style>

        <AltatabHeader
          signInHref={ADMIN_LOGIN_HREF}
          onRequestAccess={openAccess}
        />

        <Suspense fallback={null}>
          <ShellAccessBridge onOpenAccess={openAccess} />
        </Suspense>

        <main className="flex-1">{children}</main>

        <LandingFooter />

        <RequestAccessModal open={accessOpen} onOpenChange={setAccessOpen} />
      </div>
    </LandingActionsContext.Provider>
  );
}

export function LandingShell({ children }: { children: ReactNode }) {
  return (
    <LandingLocaleProvider>
      <LandingShellInner>{children}</LandingShellInner>
    </LandingLocaleProvider>
  );
}
