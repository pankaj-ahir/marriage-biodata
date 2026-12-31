import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";
import { TEMPLATES } from "@/lib/templates";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const staticPages: MetadataRoute.Sitemap = [
    {
      url: `${SITE_URL}/`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${SITE_URL}/templates`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.9,
    },
  ];
  // Individual template deep-links help Search Console indexing
  const templatePages: MetadataRoute.Sitemap = TEMPLATES.slice(0, 50).map((tpl) => ({
    url: `${SITE_URL}/templates?id=${encodeURIComponent(tpl.id)}`,
    lastModified: now,
    changeFrequency: "monthly" as const,
    priority: 0.6,
  }));
  return [...staticPages, ...templatePages];
}
