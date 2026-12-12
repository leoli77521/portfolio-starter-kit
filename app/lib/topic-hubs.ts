import type { Category } from '@/app/types'
import aiTopicClusters from '@/data/ai-topic-clusters.json'
import { normalizeTagName } from 'app/lib/tag-utils'

export interface TopicHub {
  slug: string
  title: string
  seoTitle?: string
  seoDescription?: string
  updatedAt?: string
  description: string
  longDescription: string
  relatedTags: string[]
  relatedCategories: Category[]
  targetKeywords: string[]
  icon: string
  featuredArticleSlugs?: string[]
  learningGoals?: string[]
  readingOrderDescription?: string
  learningGoalsDescription?: string
  guideTitle?: string
  guideDescription?: string
  guideSections?: {
    id?: string
    title: string
    body: string[]
    bullets?: string[]
    example?: {
      label: string
      language: string
      code: string
    }
    links?: {
      label: string
      href: string
    }[]
  }[]
  checklist?: {
    title: string
    description: string
    items: string[]
  }
  faq?: {
    question: string
    answer: string
  }[]
  conclusion?: {
    title: string
    body: string[]
  }
  coreTerms?: string[]
  referenceLinks?: {
    label: string
    href: string
    description: string
  }[]
  seriesTitle?: string
  seriesDescription?: string
  directoryHref?: string
}

const primaryHubBySlug = aiTopicClusters.primaryHubBySlug as Record<string, string>
const directoryHrefByHubSlug = new Map(
  aiTopicClusters.hubs.map((hub) => [hub.slug, hub.directoryHref])
)

/**
 * Topic Hubs - Curated collections of related content
 * Each hub aggregates posts by related tags to create comprehensive topic pages
 */
export const topicHubs: TopicHub[] = [
  {
    slug: 'ai-development-guide',
    title: 'AI Development Guide',
    description: 'Complete guide to building AI-powered applications with modern frameworks and tools.',
    longDescription: `Master the art of AI development with our comprehensive guide covering everything from fundamentals to advanced implementations. Learn how to build intelligent applications using cutting-edge frameworks like LangChain, integrate with powerful APIs from OpenAI and Anthropic, and create autonomous AI agents that can handle complex tasks. Whether you're just starting with AI development or looking to expand your expertise, this hub provides structured learning paths, practical tutorials, and real-world examples to accelerate your journey in AI engineering.`,
    relatedTags: ['AI Agents', 'LangChain', 'GPT', 'ChatGPT', 'Claude', 'Machine Learning', 'Prompt Engineering', 'AI Tools', 'AI Programming', 'Artificial Intelligence', 'Gemini'],
    relatedCategories: ['AI Technology', 'Technology'],
    targetKeywords: ['AI开发教程', 'AI development tutorial', 'build AI applications', 'LangChain guide', 'AI agent development'],
    icon: '🤖',
  },
  {
    slug: 'seo-fundamentals',
    title: 'SEO Fundamentals',
    seoTitle: 'SEO Fundamentals: Audit Your Website',
    seoDescription:
      'Audit one page from crawl to click: test HTTP responses, check indexing and canonicals, improve the answer, and measure changes in Search Console.',
    updatedAt: '2026-10-19',
    description:
      'Start with one important URL. Check whether Google can fetch it, whether it is indexed under the right canonical, and whether its answer gives searchers a reason to click.',
    longDescription:
      'SEO fundamentals connect five jobs: discovery, crawling, indexing, useful content, and measurement. Work through them in that order so that a server failure does not get mistaken for weak content, or a zero-click report for an indexing failure. This audit uses practical checks and lessons from maintaining ToLearn’s Next.js site on Cloudflare. You need a browser and Search Console access; the optional terminal example uses curl and ripgrep (rg).',
    relatedTags: ['SEO Optimization', 'Keyword Research', 'Technical SEO', 'Content Marketing', 'Analytics'],
    relatedCategories: ['SEO & Marketing', 'Web Development'],
    targetKeywords: ['SEO fundamentals', 'website SEO audit', 'Google Search Console indexing', 'canonical URL', 'Next.js SEO'],
    icon: '📈',
    featuredArticleSlugs: [
      'seo-optimization-guide',
      'ai-tools-seo-optimization',
      '2025-08-15-ai-content-pipeline-seo',
    ],
    learningGoals: [
      'Separate a failed fetch, an indexing decision, and a page that appears in search but receives no clicks.',
      'Check production responses, visible content, robots directives, and canonical signals for one URL.',
      'Handle real translations and untranslated language routes without creating conflicting indexing signals.',
      'Document a useful content change and compare its results with the same Search Console filters.',
    ],
    readingOrderDescription:
      'Use the audit below first. Then follow the publishing checklist, assess where AI tools can help, and build a repeatable review workflow.',
    learningGoalsDescription:
      'The outcome is a short evidence log for one page: what is broken, what you changed, and how you will verify it.',
    guideTitle: 'A Five-Step Website SEO Audit',
    guideDescription:
      'Choose a page that matters to readers. Save its current response, indexing state, and search performance before making changes.',
    guideSections: [
      {
        id: 'crawl',
        title: '1. Check the Production Response and Content',
        body: [
          'Open the public URL in a fresh browser session and follow its redirects. Confirm that the final page contains the article, rather than a login screen, error template, or empty application shell. Check that another relevant page links to it through a normal, crawlable link.',
          'ToLearn case: in October 2026, some language routes returned HTTP 503 and Cloudflare Error 1102. Worker logs recorded exceededCpu. A successful local build had not proved that production requests could complete within the runtime limit. We checked the deployed routes again after the runtime and rendering fixes; we did not treat the fix as proof of a ranking recovery.',
          'The command below makes a GET request, follows redirects, and saves both the response chain and the HTML. Replace the example URL. Review the final status and the saved document; repeat the check if a failure is intermittent. A browser fetch cannot establish what every Googlebot request received, so use verified server logs and URL Inspection for that evidence.',
        ],
        example: {
          label: 'Save a production response',
          language: 'bash',
          code: String.raw`# Replace this URL with the page you are auditing.
curl --silent --show-error --location \
  --dump-header response-headers.txt \
  --output response.html \
  'https://example.com/your-page'

# Inspect every status in the redirect chain.
rg --ignore-case '^HTTP/|^location:|^x-robots-tag:' response-headers.txt`,
        },
        bullets: [
          'If the final response is 5xx, investigate the hosting error and production logs before rewriting the title.',
          'If the response is 200, read the actual body. A successful status is only one requirement for indexing.',
          'Compare the initial HTML with the rendered page when JavaScript supplies important content or links.',
        ],
        links: [
          { label: 'Google’s minimum technical requirements', href: 'https://developers.google.com/search/docs/essentials/technical' },
          { label: 'Next.js performance checks', href: '/guides/nextjs-performance-optimization' },
        ],
      },
      {
        id: 'index',
        title: '2. Separate Indexability From Actual Indexing',
        body: [
          'Indexability means the page meets the technical conditions to be considered. Inspect robots.txt access, the HTML robots meta tag, any X-Robots-Tag response header, and whether useful text is available. A page can return 200 and still be excluded by noindex or not selected for indexing.',
          'If you deliberately use noindex, Google must be allowed to crawl the page to read that instruction. Blocking the URL in robots.txt is not a reliable way to remove it from the index.',
          'In Search Console, inspect the exact final URL. Record whether it is on Google, the last crawl date, the indexing reason, and the user-declared and Google-selected canonicals when available. Compare these with the current page. A sitemap helps Google discover URLs; submitting one does not guarantee indexing.',
          'Use the live test to investigate the page Google can fetch now. The stored inspection result describes the indexed state and may be older. A successful live test does not establish that Google has indexed the page or selected its current canonical.',
        ],
        bullets: [
          'Blocked or failed fetch: investigate access and responses.',
          'Crawled, currently not indexed: review the actual content, duplication, and indexing details; a new sitemap alone is not a diagnosis.',
          'Indexed with impressions but no clicks: move to query relevance and the search preview instead of repeatedly requesting indexing.',
        ],
        links: [
          { label: 'Read the URL Inspection results', href: 'https://support.google.com/webmasters/answer/9012289' },
          { label: 'How sitemaps work', href: 'https://developers.google.com/search/docs/crawling-indexing/sitemaps/overview' },
        ],
      },
      {
        id: 'canonical',
        title: '3. Align Canonicals, Links, and Language Routes',
        body: [
          'For duplicate versions of a page, choose a preferred URL and align the redirect destination, canonical link, internal links, and sitemap entry. Canonicalization is a signal to Google, which can select a different URL. Investigate a mismatch rather than assuming the tag alone has settled it.',
          'ToLearn case: our Next.js language routes included real translations and list pages that still displayed English. We kept untranslated list copies accessible, excluded them from indexing, pointed their canonicals to the English page, and removed them from language sitemaps and alternate-language annotations. That was a policy for duplicate English copies, not a reason to canonicalize every genuine translation to English.',
          'A reviewed, indexable translation should have an appropriate canonical in its own language and reciprocal hreflang links to available equivalent versions. Do not advertise missing translations as alternates. Our separate review gate keeps unfinished translations out of the index until they are ready for readers.',
          'For an unexpected Google-selected canonical, compare the stored crawl date with the live test and check the response, rendered content, redirects, and internal links. At ToLearn, a live test detected the current self-canonical declaration while the stored inspection still reported an older duplicate decision. We recorded the difference and kept recovery unconfirmed until the indexed result changed.',
        ],
        bullets: [
          'Check both the clean URL and common variants: old slug, language prefix, trailing slash, and protocol or hostname redirects.',
          'Verify that a sitemap lists the preferred, indexable URL and that navigation links to that same destination.',
          'For duplicates you want consolidated in Search, use consistent canonical signals instead of blocking crawling or using noindex as a canonicalization tool. Keep a separate editorial noindex policy for content you do not want indexed.',
        ],
        links: [
          { label: 'Consolidate duplicate URLs', href: 'https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls' },
          { label: 'Tell Google about localized versions', href: 'https://developers.google.com/search/docs/specialty/international/localized-versions' },
        ],
      },
      {
        id: 'content',
        title: '4. Improve the Answer and the Search Preview',
        body: [
          'Once the page is accessible and indexed, choose the task it should help a reader complete. Compare that task with the queries actually associated with the page. A definition query, a troubleshooting query, and a product comparison need different answers; adding all three to one page can make the purpose harder to see.',
          'Write a descriptive title and opening answer that accurately explain the value on the page. Google can generate a different title link or snippet. Character counts are editing aids, not ranking rules, and repeating a phrase in every heading does not add evidence.',
          'Add something the reader can use: a reproduced failure, a tested command, an original comparison, a screenshot with context, or a clear decision checklist. State what you observed and what remains unknown. For changing technical claims, link to the source and record when you checked it. Then add a descriptive internal link to the next useful explanation.',
        ],
        bullets: [
          'Check the page on a phone: readable text, usable navigation, stable images, and no obstructive overlays.',
          'Use structured data only when it accurately describes visible content and the page meets the relevant requirements. It does not guarantee a search feature.',
          'Improve the actual answer before changing the published date. Keep author information and references easy to find.',
        ],
        links: [
          { label: 'Google’s people-first content questions', href: 'https://developers.google.com/search/docs/fundamentals/creating-helpful-content' },
          { label: 'How Google generates title links', href: 'https://developers.google.com/search/docs/appearance/title-link' },
          { label: 'On-page publishing checklist', href: '/blog/seo-optimization-guide' },
        ],
      },
      {
        id: 'measure',
        title: '5. Measure the Change With Comparable Data',
        body: [
          'Save a baseline before editing: property, search type, date range, exact page filter, queries, clicks, impressions, click-through rate, and average position. Separate unavailable data from a measured zero. Use complete dates and equal-length comparison periods, and check country or device differences when the mix changes.',
          'Read the metrics together. Falling impressions with a similar average position can reflect changes in demand or query coverage; it does not identify the cause by itself. Average position also changes with the mix of queries. A handful of clicks is too little evidence to credit a title change with a reliable improvement.',
          'Write down the specific change and its intended effect. Recheck production immediately for technical regressions, then monitor indexing and page-query performance over time. Google’s recrawl and processing schedules vary, so avoid a fixed promise about when a ranking change will appear.',
        ],
        example: {
          label: 'A minimal change log',
          language: 'text',
          code: `Page: /your-page
Baseline: complete dates, same page/query filters
Observed issue: readers cannot find the setup requirements
Change: add tested setup steps and a descriptive section link
Technical check: final response, robots, canonical, rendered answer
Review: indexing state, same queries, impressions and clicks
Remaining uncertainty: demand changes and small sample size`,
        },
        links: [
          { label: 'Investigate a search traffic drop', href: 'https://developers.google.com/search/docs/monitor-debug/debugging-search-traffic-drops' },
          { label: 'Understand Search Console performance metrics', href: 'https://support.google.com/webmasters/answer/7576553' },
        ],
      },
    ],
    checklist: {
      title: 'Your One-Page SEO Audit Checklist',
      description:
        'Record evidence for each item. Fix the earliest failing step before treating the next one as the cause.',
      items: [
        'Save the exact URL, final response, redirect chain, and visible page content.',
        'Confirm that an existing relevant page links to this URL.',
        'Check robots.txt, robots meta, and response headers against the intended indexing policy.',
        'Record the stored URL Inspection result and its crawl date separately from the live test.',
        'Compare the declared canonical, Google-selected canonical, internal links, and sitemap URL.',
        'Verify language alternates only reference available, equivalent versions intended for indexing.',
        'Identify one reader task and answer it clearly in the title, opening, and main content.',
        'Add verifiable examples or evidence and link to the next useful page.',
        'Check mobile readability and production performance after the edit.',
        'Save a dated change log and compare the same page-query filters using complete periods.',
      ],
    },
    faq: [
      {
        question: 'What are SEO fundamentals?',
        answer:
          'SEO fundamentals are the practices that let search engines discover and fetch a page, understand its content, choose an appropriate URL for indexing, and match it to a useful search result. Begin with access and indexing, then improve the answer and measure how readers find it.',
      },
      {
        question: 'Does HTTP 200 mean my page is indexed?',
        answer:
          'No. A 200 status means the request succeeded. The response can still contain noindex, an error-like page, duplicate content, or too little useful information. Check the content and the stored URL Inspection result to establish the current indexing state.',
      },
      {
        question: 'Why does the live test pass while Search Console still shows a problem?',
        answer:
          'The live test checks the page Google can access now. The stored report reflects earlier crawling and processing. Passing the live test does not guarantee indexing or predict Google’s selected canonical. Compare the dates and keep monitoring the indexed result.',
      },
      {
        question: 'Should every translated URL point its canonical to English?',
        answer:
          'No. A genuine translation generally needs a suitable canonical in that language and correct language alternates. An English fallback displayed under another language route is a different case. Decide whether it should redirect or remain accessible under an explicit duplicate-content policy.',
      },
      {
        question: 'What should I do if a page gets impressions but no clicks?',
        answer:
          'Inspect its actual queries, position, country, and device mix. Check whether the title and snippet accurately describe an answer the searcher needs. Improve the page and preview for that task, then compare equivalent periods. Impressions alone do not establish why people did not click.',
      },
    ],
    conclusion: {
      title: 'Finish With an Evidence Log',
      body: [
        'Pick one important page and work through the five checks. Your next action should follow the evidence: repair a failed fetch, resolve conflicting URL signals, make the answer more useful, or investigate the queries already producing impressions.',
        'Keep the original observations, the change date, and the follow-up result together. A working page is a technical milestone; indexing and useful search visits require their own checks.',
      ],
    },
    coreTerms: [
      'Crawling',
      'Indexing',
      'Canonical URL',
      'Search intent',
      'Internal links',
      'Search Console',
    ],
    referenceLinks: [
      {
        label: 'Google SEO Starter Guide',
        href: 'https://developers.google.com/search/docs/fundamentals/seo-starter-guide',
        description: 'The official starting point for discovery, content, links, and search presentation.',
      },
      {
        label: 'URL Inspection',
        href: 'https://support.google.com/webmasters/answer/9012289',
        description: 'What the indexed result and live test can each establish.',
      },
      {
        label: 'Canonicalization Guidance',
        href: 'https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls',
        description: 'How redirects, canonical tags, and sitemap signals help consolidate duplicate URLs.',
      },
    ],
  },
  {
    slug: 'ai-tools-for-developers',
    title: 'AI Tools for Developers',
    description: 'Discover and master AI-powered tools that enhance developer productivity.',
    longDescription: `Supercharge your development workflow with our curated collection of AI-powered tools designed specifically for developers. From intelligent code completion with GitHub Copilot to automated code review with AI assistants, discover how artificial intelligence is transforming software development. This hub explores productivity boosters, code generation tools, AI-assisted debugging, and intelligent documentation generators. Learn which tools work best for different tasks, how to integrate them into your existing workflow, and tips for getting the most out of AI assistance in your daily coding.`,
    relatedTags: ['AI Tools', 'ChatGPT', 'Claude', 'Productivity', 'Developer Tools', 'Automation', 'AI Programming', 'Gemini'],
    relatedCategories: ['AI Technology', 'Productivity', 'Technology'],
    targetKeywords: ['开发者AI工具', 'AI tools for coding', 'developer productivity AI', 'AI code assistant', 'programming with AI'],
    icon: '🛠️',
    directoryHref: directoryHrefByHubSlug.get('ai-tools-for-developers'),
    featuredArticleSlugs: [
      'ai-agent-tools-comparison-2026',
      'ai-coding-tools-slower-productivity-paradox',
      'claude-ai-now-executes-code',
      '2026-03-10-google-gemini-phone-layer',
    ],
    learningGoals: [
      'Compare developer-facing AI tools by workflow fit instead of product hype.',
      'Understand where coding assistants speed teams up and where they can slow work down.',
      'Choose tool stacks based on autonomy, review needs, integration surface, and operating cost.',
    ],
  },
  {
    slug: 'nextjs-mastery',
    title: 'Next.js Mastery',
    description: 'Comprehensive Next.js tutorials from basics to production-ready applications.',
    longDescription: `Become a Next.js expert with our in-depth learning hub covering the React framework that powers modern web applications. From understanding the fundamentals of server-side rendering and static generation to mastering the new App Router and Server Components, this collection provides everything you need to build fast, scalable, and SEO-friendly web applications. Learn best practices for data fetching, authentication, API routes, and deployment strategies. Whether you're building a personal blog or an enterprise application, these tutorials will guide you through every step of the Next.js journey.`,
    relatedTags: ['Next.js', 'React', 'TypeScript', 'JavaScript', 'Web Development'],
    relatedCategories: ['Web Development', 'Technology'],
    targetKeywords: ['Next.js教程', 'Next.js tutorial', 'learn Next.js', 'React framework guide', 'server-side rendering'],
    icon: '⚡',
  },
  {
    slug: 'productivity-automation',
    title: 'Productivity & Automation',
    description: 'Automate your workflow and boost productivity with smart tools and techniques.',
    longDescription: `Transform your work efficiency with our comprehensive productivity and automation hub. Discover powerful techniques to automate repetitive tasks, streamline your development workflow, and reclaim hours of your day. From scripting and task automation to leveraging AI assistants for routine work, this collection helps you work smarter, not harder. Learn about workflow optimization tools, time management strategies specifically for developers, and how to build custom automation solutions that fit your unique needs. Boost your output while reducing burnout with proven productivity methods.`,
    relatedTags: ['Productivity', 'Automation', 'Developer Tools', 'AI Tools', 'Workflow'],
    relatedCategories: ['Productivity', 'Technology', 'AI Technology'],
    targetKeywords: ['开发者效率工具', 'developer productivity', 'workflow automation', 'automate coding tasks', 'productivity tips'],
    icon: '⚙️',
  },
  {
    slug: 'ai-coding-agent-stack',
    title: 'AI Coding Agent Stack',
    description: 'A practical path for understanding coding agent runtime design, tool systems, MCP integration, permissions, sessions, and extensibility.',
    longDescription: `Study how serious AI coding agents are put together beyond the model layer. This topic hub focuses on the architecture patterns that make coding agents usable in real developer workflows: runtime loops, tool execution, permission models, MCP-powered external capabilities, session continuity, hooks, plugins, and migration discipline. It is designed for readers who want to understand the operating environment around AI coding agents rather than only compare model demos or benchmark charts.`,
    relatedTags: ['AI Coding Agents', 'AI Agents', 'Developer Tools', 'AI Programming', 'MCP', 'Claw Code', 'Claude Code', 'Rust', 'Python', 'Automation'],
    relatedCategories: ['AI Technology', 'Technology'],
    targetKeywords: ['AI coding agent architecture', 'coding agent stack', 'AI developer tools', 'MCP coding agents', 'agent runtime design'],
    icon: '🧭',
    directoryHref: directoryHrefByHubSlug.get('ai-coding-agent-stack'),
    seriesTitle: 'Inside the AI Coding Agent Stack',
    seriesDescription:
      'A connected series on runtime architecture, tool systems, MCP integration, permissions, sessions, hooks, plugins, and migration discipline in modern coding agents.',
    featuredArticleSlugs: [
      '2026-04-02-claw-code-ai-coding-agent-architecture',
      'claw-code-usage-guide',
      '2026-04-02-rust-python-ai-agent-runtime-architecture',
      '2026-04-02-tooling-permissions-mcp-coding-agents',
      '2026-04-02-hooks-plugins-sessions-ai-agents',
      '2026-04-02-clean-room-rewrites-parity-audits-ai-agents',
    ],
    learningGoals: [
      'Understand the runtime layers that sit between a foundation model and a usable coding agent.',
      'See why tool registries, permission gates, and MCP integrations define real-world capability.',
      'Learn how sessions, hooks, and plugins turn an assistant into an extensible developer environment.',
      'Use parity audits and rewrite discipline to reason about agent migrations without losing behavior.',
    ],
  },
  {
    slug: 'ai-model-comparisons',
    title: 'AI Model Comparisons',
    description:
      'Benchmarks, pricing, open-source tradeoffs, and coding capability analysis for builders choosing AI models.',
    longDescription: `Model choice has become an engineering decision, not a leaderboard ritual. This hub organizes ToLearn analysis on coding benchmarks, reasoning claims, open-source model shifts, local hardware, and enterprise cost tradeoffs so builders can compare AI models in context. The goal is to connect benchmark results to real workflow decisions: which model to use, where the scaffold matters more than the score, when local AI changes the economics, and how much reliability teams should expect in production.`,
    relatedTags: [
      'LLM',
      'GPT-5',
      'Gemini',
      'DeepSeek',
      'Kimi K2',
      'Claude Opus 4.5',
      'Coding Benchmark',
      'SWE-bench',
      'LiveCodeBench',
      'AI benchmarks',
      'AI reasoning',
      'OpenAI',
      'Apple M5',
      'local AI',
      'open source',
    ],
    relatedCategories: ['AI Technology', 'Technology'],
    targetKeywords: [
      'AI model comparison',
      'LLM benchmark comparison',
      'best AI model for coding',
      'GPT-5 vs Claude vs Gemini',
      'open source AI models',
    ],
    icon: '📊',
    directoryHref: directoryHrefByHubSlug.get('ai-model-comparisons'),
    featuredArticleSlugs: [
      'llm-coding-benchmark-comparison-2026',
      'ai-benchmark-methodology',
      'gpt-5-for-coding',
      'gpt-5-enterprise-reality-check',
      'verbose-ai-beats-fast-ai-moonshot-k2',
    ],
    learningGoals: [
      'Read benchmark claims alongside scaffolding, cost, and production constraints.',
      'Compare proprietary and open-source model tradeoffs without flattening them into one score.',
      'Understand when local hardware, context windows, or tool interfaces change model selection.',
    ],
  },
  {
    slug: 'ai-search-geo',
    title: 'AI Search and GEO',
    seoTitle: 'AI Search Optimization & GEO Guide 2026',
    seoDescription:
      'Learn AI search optimization and GEO for 2026: answer-first content, citation-ready evidence, entity clarity, structured data, and measurable refresh workflows.',
    description:
      'A focused path on AI search, generative engine optimization, search reliability, and content visibility in answer engines.',
    longDescription: `AI search is changing the web traffic map. This hub gathers ToLearn work on answer engines, AI search reliability, content pipelines, GEO strategy, and the practical ways publishers can keep their work discoverable when users get more answers directly from AI interfaces. It is meant for builders and operators who need to connect SEO fundamentals with the realities of Google AI Overviews, Perplexity-style answers, and AI-mediated research flows.`,
    relatedTags: [
      'AI Search',
      'GEO',
      'SEO',
      'SEO Strategy',
      'Content Pipeline',
      'Search Engine Optimization',
      'Traditional Search',
      'Perplexity',
      'ChatGPT',
      'Claude',
      'Next.js',
      'pgvector',
    ],
    relatedCategories: ['AI Technology', 'SEO & Marketing', 'Web Development'],
    targetKeywords: [
      'AI search optimization',
      'generative engine optimization',
      'GEO strategy',
      'AI search vs Google',
      'AI content pipeline SEO',
    ],
    icon: '🔎',
    directoryHref: directoryHrefByHubSlug.get('ai-search-geo'),
    featuredArticleSlugs: [
      'ai-search-vs-traditional-search-reliability',
      '2025-08-15-ai-content-pipeline-seo',
      '2025-10-10-ai-search-rewriting-web-traffic-map',
    ],
    learningGoals: [
      'Understand how AI answers change publisher traffic and search behavior.',
      'Build content systems that support visibility in both search engines and answer engines.',
      'Use reliability, citations, and original analysis as durable search assets.',
    ],
    readingOrderDescription:
      'Start with the AI search visibility guide, move into the technical GEO model, then use the content pipeline article to operationalize quality checks and refreshes.',
    learningGoalsDescription:
      'This path helps publishers and builders improve retrieval, citation readiness, and useful click-through without treating AI search as a shortcut around SEO fundamentals.',
    guideSections: [
      {
        title: 'What Is AI Search Optimization?',
        body: [
          'AI search optimization is the practice of making a page easy for search and answer systems to retrieve, understand, verify, and cite. It builds on SEO rather than replacing it: a crawlable page with useful content, clear entities, descriptive headings, and credible sources remains the starting point.',
          'The practical shift is that an answer engine may use one small passage instead of sending a user through an entire result page. Every important section therefore needs to make sense on its own, answer a real question quickly, and preserve the evidence behind the claim.',
        ],
      },
      {
        title: 'AEO, GEO, and SEO: How They Fit Together',
        body: [
          'SEO focuses on discoverability and relevance in search results. Answer engine optimization (AEO) makes direct answers, lists, and comparison tables easier to surface. Generative engine optimization (GEO) extends that work by making the page more retrieval-ready, sourceable, and semantically clear for AI-generated responses.',
          'Do not create three separate versions of the same page. Build one useful page that satisfies the search intent, gives a concise answer before the detail, shows evidence and dates for changeable claims, and links to the next relevant source of depth.',
        ],
        bullets: [
          'SEO: crawlable URLs, intent alignment, topical relevance, and useful search snippets.',
          'AEO: concise definitions, lists, tables, and question-based headings that answer directly.',
          'GEO: citation-ready evidence, stable entity language, machine-readable structure, and original information worth retrieving.',
        ],
      },
      {
        title: 'Build Citation-Ready Content',
        body: [
          'Citation readiness is not a markup trick. It comes from making important statements specific, attributable, and easy to check. Name the source, distinguish observation from inference, state the date when freshness matters, and avoid inflating a small data point into a universal claim.',
          'Original research, tested workflows, benchmarks with methodology, and first-hand implementation notes are usually more durable than generic summaries. If a paragraph can be copied into an answer without losing its meaning or its evidence, it is more useful to readers and more legible to retrieval systems.',
        ],
      },
      {
        title: 'Structure Pages for Retrieval and Human Readers',
        body: [
          'Start with a short answer beneath a question-style heading, then add the caveats, methodology, examples, and next steps. Use tables when readers are comparing options and numbered steps when they need an execution sequence. Keep titles, H1s, summaries, and canonical URLs aligned to one intent.',
          'Structured data can clarify the page type and FAQ or HowTo content, but it cannot compensate for weak information. The underlying page needs clear HTML, a self-canonical URL, descriptive internal links, readable mobile layout, and no accidental noindex or duplicate-content issue.',
        ],
      },
      {
        title: 'Measure AI Search Visibility Without Guessing',
        body: [
          'Track the pages and queries that already earn impressions, then compare changes in clicks, CTR, average position, cited mentions where available, and qualified engagement after an update. Look for page-query pairs where the intent is clear but the current page does not answer the question early enough.',
          'Use a controlled refresh process: change the title or opening answer for a documented reason, record the publish date, request recrawling only for high-priority pages, and review the trend over several weeks. Avoid calling a short-term fluctuation a durable AI search gain.',
        ],
      },
    ],
    checklist: {
      title: 'AI Search and GEO Publishing Checklist',
      description:
        'Use this checklist for high-priority pages that need to work in classic search results and answer-engine retrieval.',
      items: [
        'Choose one query intent and write a title, H1, canonical URL, and opening answer that agree on the topic.',
        'Answer the primary question in the first 100 words, then add evidence, caveats, and deeper implementation detail.',
        'Use question headings, short lists, and comparison tables only when they make the answer easier to scan.',
        'Cite primary or authoritative sources for changeable facts, and label the date or methodology behind original data.',
        'Use stable names for entities, products, metrics, and concepts so related sections reinforce each other.',
        'Add descriptive internal links from the topic hub to the best supporting articles and back again.',
        'Keep thin, duplicated, unreviewed, or poorly localized pages out of the primary sitemap.',
        'Validate canonical tags, structured data, mobile readability, and indexability before requesting recrawl.',
        'Review Search Console impressions, CTR, position, and qualified engagement after each documented refresh.',
      ],
    },
    faq: [
      {
        question: 'What is AI search optimization?',
        answer:
          'AI search optimization makes content easier for search and answer systems to retrieve, understand, verify, and cite. It combines SEO fundamentals with direct answers, evidence, clear entities, structured content, and measurable refresh workflows.',
      },
      {
        question: 'Is GEO different from SEO?',
        answer:
          'GEO is an optimization layer, not a replacement for SEO. SEO helps a page be discovered and ranked; GEO emphasizes retrieval-ready passages, citation-ready evidence, stable entity language, and content that can be synthesized accurately in generative answers.',
      },
      {
        question: 'How can a page earn visibility in AI search?',
        answer:
          'Create a useful page with a direct answer, clear structure, original evidence or credible sources, current dates for changeable claims, and descriptive internal links. Then monitor the query-page pair in Search Console and refresh the section that does not satisfy intent.',
      },
      {
        question: 'Does structured data guarantee an AI citation?',
        answer:
          'No. Structured data helps systems understand page types and relationships, but it does not guarantee citation or ranking. Useful, accurate, well-sourced content that answers the query is still the essential requirement.',
      },
    ],
    conclusion: {
      title: 'Build for Useful Retrieval, Not Shortcut Rankings',
      body: [
        'The strongest AI search strategy is still a useful publishing strategy: make a page easy to crawl, clear about its topic, direct in its answer, careful with evidence, and connected to the next useful source of depth.',
        'Treat AI search as a reason to improve page quality and measurement discipline. The pages most likely to remain visible are those that offer something an answer engine can quote accurately and a reader can trust enough to continue exploring.',
      ],
    },
    coreTerms: [
      'AI search optimization',
      'generative engine optimization',
      'GEO strategy',
      'answer engine optimization',
      'AI Overviews',
      'citation readiness',
      'retrieval-ready content',
      'structured data',
    ],
    referenceLinks: [
      {
        label: 'Google: AI Features and Your Website',
        href: 'https://developers.google.com/search/docs/appearance/ai-features',
        description: 'Official guidance on how existing SEO practices apply to Google AI search features.',
      },
      {
        label: 'Google: Creating Helpful, Reliable, People-First Content',
        href: 'https://developers.google.com/search/docs/fundamentals/creating-helpful-content',
        description: 'Official baseline for content that helps users and search systems assess usefulness.',
      },
      {
        label: 'Google: Structured Data Introduction',
        href: 'https://developers.google.com/search/docs/appearance/structured-data/intro-structured-data',
        description: 'Official overview of structured data and its role in helping Google understand page content.',
      },
    ],
  },
  {
    slug: 'enterprise-ai-governance',
    title: 'Enterprise AI Governance',
    description:
      'Control planes, adoption strategy, safety, policy, and operating models for AI systems inside organizations.',
    longDescription: `Enterprise AI is moving from demos into governance. This hub collects analysis on control planes, agent registries, safety failures, adoption pressure, regulation, sustainability, and organizational readiness. It is designed for engineering leaders, operators, and builders who need to understand how AI systems behave once they leave isolated experiments and enter real businesses, policy environments, and user trust boundaries.`,
    relatedTags: [
      'Enterprise AI',
      'Governance',
      'AI Adoption',
      'AI Strategy',
      'Microsoft',
      'Agent 365',
      'AI Agents',
      'AI Infrastructure',
      'AI safety',
      'AI regulation',
      'AI ethics',
      'Sustainability',
      'Business Intelligence',
      'Future of Work',
    ],
    relatedCategories: ['AI Technology', 'Technology', 'Productivity'],
    targetKeywords: [
      'enterprise AI governance',
      'AI agent control plane',
      'AI adoption strategy',
      'AI safety governance',
      'enterprise AI operating model',
    ],
    icon: '🏢',
    directoryHref: directoryHrefByHubSlug.get('enterprise-ai-governance'),
    featuredArticleSlugs: [
      '2026-03-15-microsoft-agent-365-control-plane',
      'ai-detection-evaluation-guide',
      '2026-03-26-ai-war-wont-be-won-on-benchmarks-itll-be-won-in-distribution',
      '2026-03-18-ai-chatbot-era-ending-agent-systems',
      'when-ai-becomes-too-human',
    ],
    learningGoals: [
      'Recognize why enterprise AI needs identity, policy, observability, and governance layers.',
      'Separate adoption theater from durable operating models for AI systems.',
      'Track safety, regulation, and sustainability risks before they become scaling blockers.',
    ],
  },
]

/**
 * Get a topic hub by slug
 */
export function getTopicHub(slug: string): TopicHub | undefined {
  return topicHubs.find((hub) => hub.slug === slug)
}

/**
 * Get all topic hub slugs
 */
export function getTopicHubSlugs(): string[] {
  return topicHubs.map((hub) => hub.slug)
}

/**
 * Check if a post matches a topic hub by its tags
 */
export function postMatchesTopicHub(postTags: string[], hub: TopicHub): boolean {
  if (!postTags || postTags.length === 0) return false
  const normalizedPostTags = postTags.map((tag) => normalizeTagName(tag).toLowerCase())
  return hub.relatedTags.some((hubTag) =>
    normalizedPostTags.includes(normalizeTagName(hubTag).toLowerCase())
  )
}

export function getPrimaryHubSlugForPost(slug: string): string | null {
  return primaryHubBySlug[slug] || null
}

export function getPrimaryTopicHubForPost(post: {
  slug: string
  metadata?: {
    category?: string
    tags?: string[]
  }
}): TopicHub | null {
  const assignedHubSlug = getPrimaryHubSlugForPost(post.slug)
  if (assignedHubSlug) {
    return getTopicHub(assignedHubSlug) || null
  }

  if (post.metadata?.category !== 'AI Technology') {
    return null
  }

  return (
    topicHubs.find((hub) => postMatchesTopicHub(post.metadata?.tags || [], hub)) || null
  )
}

export function postBelongsToTopicHub(
  post: {
    slug: string
    metadata?: {
      tags?: string[]
    }
  },
  hub: TopicHub
): boolean {
  const assignedHubSlug = getPrimaryHubSlugForPost(post.slug)
  return assignedHubSlug === hub.slug || postMatchesTopicHub(post.metadata?.tags || [], hub)
}

export function getSiblingPostsForPost<
  TPost extends {
    slug: string
    metadata: {
      publishedAt: string
      tags?: string[]
    }
  },
>(currentSlug: string, allPosts: TPost[], limit = 3): TPost[] {
  const assignedHubSlug = getPrimaryHubSlugForPost(currentSlug)

  if (!assignedHubSlug) {
    return []
  }

  return allPosts
    .filter((post) => post.slug !== currentSlug && getPrimaryHubSlugForPost(post.slug) === assignedHubSlug)
    .sort(
      (left, right) =>
        new Date(right.metadata.publishedAt).getTime() -
        new Date(left.metadata.publishedAt).getTime()
    )
    .slice(0, limit)
}

export function getFeaturedSeriesContextForPost(slug: string) {
  for (const hub of topicHubs) {
    if (!hub.featuredArticleSlugs?.includes(slug)) {
      continue
    }

    const slugs = hub.featuredArticleSlugs
    const index = slugs.indexOf(slug)

    return {
      hub,
      index,
      total: slugs.length,
      previousSlug: index > 0 ? slugs[index - 1] : null,
      nextSlug: index < slugs.length - 1 ? slugs[index + 1] : null,
    }
  }

  return null
}
