import type { MetadataRoute } from "next";

const SITE = "https://www.altatab.com";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const paths = [
    "/",
    "/features",
    "/how-it-works",
    "/about",
    "/contact",
    "/login",
    "/privacy",
    "/terms",
  ] as const;

  return paths.map((path) => ({
    url: `${SITE}${path}`,
    lastModified: now,
    changeFrequency: path === "/" ? "weekly" : "monthly",
    priority: path === "/" ? 1 : 0.7,
  }));
}
