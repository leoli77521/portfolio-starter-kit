# ToLearn Blog

Production codebase for [ToLearn Blog](https://tolearn.blog) — an editorial technical publication and programmatic SEO platform covering AI systems, coding agents, search visibility (SEO/GEO), and modern web engineering.

## Stack

- **Framework**: Next.js 14 (App Router) + React 18 + TypeScript
- **Styling**: Tailwind CSS v4 + Geist fonts (`dark` / `light` theme)
- **Content**: Local MDX posts (`app/blog/posts`) with 5 localized variants (`app/blog/translations/{zh,de,fr,th,pt}`) powered by `next-intl` and `next-mdx-remote`
- **SEO & Growth**: Native App Router `sitemap.ts` + localized sitemaps, `robots.ts`, JSON-LD structured data, RSS (`/rss`), dynamic OG images (`/og`), pSEO templates & solutions, and AI topic hubs
- **Analytics & Monetization**: Google Analytics 4 + Consent Mode v2, Google AdSense (English articles, consent-gated), Vercel Analytics & Speed Insights, ConvertKit Newsletter, Giscus comments

## Getting Started

This project uses **pnpm**.

```bash
pnpm install
pnpm dev
```

## Common Scripts

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Generate i18n manifest & search indexes, then start Next.js dev server |
| `pnpm build` | Generate i18n manifest & search indexes, then build for production |
| `pnpm test` | Run all Node.js test suites (`scripts/*.test.js`) |
| `pnpm audit:i18n` | Audit translation completeness and freshness |
| `pnpm audit:i18n:quality` | Audit translation quality |
| `pnpm audit:indexing` | Audit GSC indexing candidates |
| `pnpm metrics:audit` | Audit SEO monitoring snapshot completeness |
| `pnpm audit:benchmark` | Audit benchmark evidence ledger |

## Key Environment Variables

See [`.env.example`](.env.example) for the full list. Important runtime variables:

- `NEXT_PUBLIC_GA_ID` — Google Analytics 4 measurement ID
- `NEXT_PUBLIC_ADSENSE_ID` / `NEXT_PUBLIC_IN_ARTICLE_AD_SLOT` — Google AdSense publisher & slot IDs
- `CONVERTKIT_API_KEY` / `CONVERTKIT_FORM_ID` — Server-side newsletter subscription credentials
- `CRON_SECRET` / `SEO_HEALTH_SECRET` — Bearer token for `/api/cron/seo-monitor` and `POST /api/seo-health`
- `CACHE_INVALIDATION_TOKEN` — Bearer token for `POST /api/search` cache invalidation
- `INTERNAL_DASHBOARD_ENABLED` — Set to `true` to expose `/seo-audit`, `/seo-dashboard`, and `/api/seo-metrics` in production
- `NEXT_PUBLIC_ENABLE_VITALS_WEBHOOK` — Set to `true` to forward client Web Vitals beacons to `/api/vitals`
