import type { MetadataRoute } from "next";

const SITE_URL = "http://localhost:3000";

const PUBLIC_ROUTES = ["/", "/apply"] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_ROUTES.map((route) => ({
    url: `${SITE_URL}${route}`,
  }));
}
