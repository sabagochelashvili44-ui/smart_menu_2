import type { Metadata, Viewport } from "next";
import "@fontsource-variable/geist-mono/wght.css";
import "@fontsource-variable/noto-sans/wght.css";
import "@fontsource-variable/noto-sans-georgian/wght.css";
import "./globals.css";

const SITE_URL = "https://www.altatab.com";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "AltaTab · Digital QR Menu & AI Waiter",
    template: "%s · AltaTab",
  },
  description:
    "QR digital menus with an AI chef assistant for restaurants — multilingual guests, smart upselling, and real-time waiter alerts.",
  applicationName: "AltaTab",
  keywords: [
    "AltaTab",
    "QR menu",
    "digital menu",
    "restaurant",
    "AI waiter",
    "Georgia",
  ],
  authors: [{ name: "AltaTab" }],
  creator: "AltaTab",
  publisher: "AltaTab",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "ka_GE",
    url: SITE_URL,
    siteName: "AltaTab",
    title: "AltaTab · Digital QR Menu & AI Waiter",
    description:
      "QR digital menus with an AI chef assistant for restaurants — multilingual guests, smart upselling, and real-time waiter alerts.",
    images: [
      {
        url: "/brand/logo.png",
        width: 512,
        height: 512,
        alt: "AltaTab",
      },
    ],
  },
  twitter: {
    card: "summary",
    title: "AltaTab · Digital QR Menu & AI Waiter",
    description:
      "QR digital menus with an AI chef assistant for restaurants — multilingual guests, smart upselling, and real-time waiter alerts.",
    images: ["/brand/logo.png"],
  },
  icons: {
    icon: [
      { url: "/brand/favicon-48.png", type: "image/png", sizes: "48x48" },
      { url: "/brand/favicon-96.png", type: "image/png", sizes: "96x96" },
      { url: "/brand/icon-192.png", type: "image/png", sizes: "192x192" },
      { url: "/favicon.ico", sizes: "48x48" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
    },
  },
};

const organizationJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "AltaTab",
  url: SITE_URL,
  logo: `${SITE_URL}/brand/logo.png`,
  email: "menu@altatab.com",
  sameAs: [
    "https://www.facebook.com/altatab",
    "https://www.instagram.com/altatab",
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ka" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(organizationJsonLd),
          }}
        />
        {children}
      </body>
    </html>
  );
}
