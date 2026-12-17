import type { Metadata } from "next";
import { LandingShell } from "@/components/landing/landing-shell";
import { LegalContent } from "@/components/landing/pages/legal-content";

export const metadata: Metadata = {
  title: "Privacy · AltaTab",
  description: "Privacy policy for AltaTab.",
};

export default function PrivacyPage() {
  return (
    <LandingShell>
      <LegalContent kind="privacy" />
    </LandingShell>
  );
}
