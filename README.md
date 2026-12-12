# ToLearn Blog

Production codebase for [ToLearn Blog](https://tolearn.blog) — an editorial technical publication covering AI systems, coding agents, search visibility (SEO/GEO), and modern web engineering.

## Stack

- **Framework**: Next.js 14 (App Router) + React 18 + TypeScript
- **Runtime & Deployment**: Cloudflare Workers via `@opennextjs/cloudflare`, static assets + build-versioned Edge HTML caching (`cloudflare-worker.js`)
- **Styling**: Tailwind CSS v4 + Geist fonts (`dark` / `light` theme)
- **Content**: Local MDX posts (`app/blog/posts`) with 5 localized variants (`app/blog/translations/{zh,de,fr,th,pt}`) precompiled with `@mdx-js/mdx` and `next-intl`
- **SEO & Growth**: App Router `sitemap.ts` + localized sitemaps, `robots.ts`, JSON-LD structured data, RSS (`/rss`), build-time static OG PNGs (`/og/*.png`), `llms.txt`, and AI topic hubs
- **Analytics & Monetization**: Google Analytics 4 + Consent Mode v2, Google AdSense (English articles, consent-gated), ConvertKit Newsletter, Giscus comments

## Getting Started

This project uses **pnpm**.

```bash
pnpm install
pnpm dev
```

## Common Scripts

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Generate i18n/MDX/search/OG/llms assets and start Next.js dev server |
| `pnpm build` | Prepare generated assets and build Next.js production bundle |
| `pnpm cf:build` | Build Cloudflare Workers OpenNext bundle and copy prerendered SEO files |
| `pnpm cf:deploy` | Build and deploy to Cloudflare Workers |
| `pnpm typecheck` | Run TypeScript strict check (`tsc --noEmit`) |
| `pnpm test` | Run all Node.js unit, SEO, security, and MDX completeness tests (`scripts/*.test.js`) |
| `pnpm audit:bundle` | Enforce Cloudflare Worker `handler.mjs` gzipped size budget |
| `pnpm audit:i18n` | Audit translation completeness and freshness |
| `pnpm audit:indexing` | Audit GSC indexing candidates |
| `pnpm audit:benchmark` | Audit benchmark evidence ledger |

## Key Environment Variables

See [`.env.example`](.env.example) for the full list:

- `NEXT_PUBLIC_GA_ID` — Google Analytics 4 measurement ID
- `NEXT_PUBLIC_ADSENSE_ID` / `NEXT_PUBLIC_IN_ARTICLE_AD_SLOT` — Google AdSense publisher & slot IDs
- `CONVERTKIT_API_KEY` / `CONVERTKIT_FORM_ID` — Server-side newsletter credentials
- `CRON_SECRET` / `INTERNAL_ADMIN_SECRET` — Bearer token for `/api/cron/seo-monitor`, `/api/seo-health`, and `/api/seo-metrics`
- `CACHE_INVALIDATION_TOKEN` — Bearer token for `POST /api/search` cache invalidation
- `ENABLE_INTERNAL_SEO_PAGES` — Set to `true` to expose `/seo-audit` and `/seo-dashboard` in production
- `NEXT_PUBLIC_ENABLE_VITALS_BEACON` — Set to `true` only when `ANALYTICS_WEBHOOK_URL` is configured
