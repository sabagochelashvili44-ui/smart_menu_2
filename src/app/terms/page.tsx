import type { Metadata } from "next";
import { LandingShell } from "@/components/landing/landing-shell";
import { LegalContent } from "@/components/landing/pages/legal-content";

export const metadata: Metadata = {
  title: "Terms · AltaTab",
  description: "Terms and conditions for AltaTab.",
};

export default function TermsPage() {
  return (
    <LandingShell>
      <LegalContent kind="terms" />
    </LandingShell>
  );
}
