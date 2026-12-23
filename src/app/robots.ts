import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

/**
 * Crawlers that may read nothing: those that collect pages to train AI models,
 * and a few others that feed them. Search engines are not in it. This is the
 * list Cloudflare's managed robots.txt carried on 2026-12-23, so the policy
 * lives in the repository and holds without Cloudflare (a fork, a local run).
 *
 * In production Cloudflare still puts its own block in front of this file:
 * Bot Preference Sync, with AI training set to Disallow, writes it and also
 * blocks those crawlers at the edge, even the ones that ignore robots.txt.
 * Its `Content-Signal` line is a directive Lighthouse does not know, so
 * Lighthouse calls the served file invalid; the owner keeps the edge block
 * over that score (2026-12-23). What this file writes is held to known
 * directives by robots.test.ts.
 */
export const BLOCKED_CRAWLERS = [
  "Amazonbot",
  "Applebot-Extended",
  "Bytespider",
  "CCBot",
  "ClaudeBot",
  "Diffbot",
  "Google-Extended",
  "GPTBot",
  "omgili",
  "anthropic-ai",
  "Claude-Web",
  "cohere-ai",
  "MistralAI-Training",
  "meta-externalagent",
  "GoogleOther",
  "Baiduspider",
  "PetalBot",
  "AwarioSmartBot",
  "AwarioRssBot",
  "Google-CloudVertexBot",
  "QualifiedBot",
  "Cotoyogi",
  "ICC-Crawler",
  "atlassian-bot",
  "FishBot",
  "BorderxBot",
  "NavuBot",
  "SemrushBot-SWA",
  "WARDBot",
  "magpie-crawler",
  "KimiBot",
  "CitibotSiteCrawler",
] as const;

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/api/", "/uploads/"],
      },
      { userAgent: [...BLOCKED_CRAWLERS], disallow: "/" },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
