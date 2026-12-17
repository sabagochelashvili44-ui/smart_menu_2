import type { Metadata } from "next";
import { LandingShell } from "@/components/landing/landing-shell";
import { HowItWorksContent } from "@/components/landing/pages/how-it-works-content";

export const metadata: Metadata = {
  title: "როგორ მუშაობს · AltaTab",
  description:
    "როგორ მუშაობს AltaTab სტუმრისა და რესტორნისთვის — QR, AI შეფი, მაგიდის კალათა, სამზარეულოს დაფა და ანალიტიკა.",
};

export default function HowItWorksPage() {
  return (
    <LandingShell>
      <HowItWorksContent />
    </LandingShell>
  );
}
