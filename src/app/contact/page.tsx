import type { Metadata } from "next";
import { LandingShell } from "@/components/landing/landing-shell";
import { ContactContent } from "@/components/landing/pages/contact-content";

export const metadata: Metadata = {
  title: "დაგვიკავშირდით · AltaTab",
  description:
    "გაქვთ შეკითხვა, გსურთ პერსონალური დემო ან გაინტერესებთ, როგორ მოერგება AltaTab თქვენს ობიექტს? მოგვწერეთ.",
};

export default function ContactPage() {
  return (
    <LandingShell>
      <ContactContent />
    </LandingShell>
  );
}
