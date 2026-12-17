import type { Metadata } from "next";
import { LandingShell } from "@/components/landing/landing-shell";
import { FeaturesContent } from "@/components/landing/pages/features-content";

export const metadata: Metadata = {
  title: "ფუნქციები · AltaTab",
  description:
    "რატომ სჭირდება რესტორანს AltaTab — ციფრული მენიუ, მრავალენოვანი სერვისი, AI შეფი, მაგიდის კალათა, სამზარეულო, ანალიტიკა და უსაფრთხო წვდომა.",
};

export default function FeaturesPage() {
  return (
    <LandingShell>
      <FeaturesContent />
    </LandingShell>
  );
}
