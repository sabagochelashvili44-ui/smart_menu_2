import type { Metadata } from "next";
import { HomeLanding } from "@/components/landing/home-landing";

export const metadata: Metadata = {
  title: "AltaTab · Digital QR Menu & AI Waiter",
  description:
    "QR digital menus with an AI chef assistant for restaurants — multilingual guests, smart upselling, and real-time waiter alerts.",
};

export default function Home() {
  return <HomeLanding />;
}
