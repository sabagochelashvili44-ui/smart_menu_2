import type { Metadata } from "next";
import { LandingShell } from "@/components/landing/landing-shell";
import { AboutContent } from "@/components/landing/pages/about-content";

export const metadata: Metadata = {
  title: "ჩვენს შესახებ · AltaTab",
  description:
    "შექმნილი სარესტორნო რიტმისთვის — სტუმრის კომფორტი, ოპერაციული სიცხადე და გააზრებული გადაწყვეტილებები ერთ პლატფორმაში.",
};

export default function AboutPage() {
  return (
    <LandingShell>
      <AboutContent />
    </LandingShell>
  );
}
