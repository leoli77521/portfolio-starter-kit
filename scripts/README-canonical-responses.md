# Audit captured canonical responses

Run this after checking a deployment, or when URL Inspection disagrees with the current page:

```sh
node scripts/audit-canonical-responses.js response-captures.json --strict > canonical-report.json
node --test scripts/canonical-responses.test.js
```

The input is one capture or an array. Capture the **original GET response HTML** through the approved browser workflow; do not substitute the hydrated DOM. The tool does not make network requests.

```json
{
  "requestedUrl": "https://tolearn.blog/blog/from-chatbots-to-ai-agents-quiet-revolution?utm_source=audit",
  "url": "https://tolearn.blog/blog/from-chatbots-to-ai-agents-quiet-revolution?utm_source=audit",
  "status": 200,
  "headers": {"content-type": "text/html; charset=utf-8"},
  "html": "<html><head><link rel=\"canonical\" href=\"https://tolearn.blog/blog/from-chatbots-to-ai-agents-quiet-revolution\"></head><body>Article</body></html>",
  "expectedCanonical": "https://tolearn.blog/blog/from-chatbots-to-ai-agents-quiet-revolution",
  "expectedIndexable": true
}
```

`headers` also accepts an array of `[name, value]` pairs, preserving repeated headers. Set `expectedIndexable: false` only for a deliberately excluded page. Local previews may have a localhost response URL while declaring the production canonical.

The audit requires HTTP 200, HTML, exactly one canonical in the explicit server-rendered head, the expected absolute canonical, no conflicting HTTP `Link` canonical, and the intended robots policy. It ignores canonical-looking strings in scripts and comments. This is a check of this project's explicit Next.js HTML head, not a general HTML repair parser.

Review redirects and the final response URL separately. Passing these checks does not establish robots.txt access, historical Googlebot behavior, Google's selected canonical, or recovery in the index. Preserve the capture date, deployment revision, and the stored and live URL Inspection results when investigating a mismatch. Keep full captures in `.local/`; a concise report can be saved with the SEO experiment records.

For the October 19 incident, the application already generates the article canonical through `generateMetadata` in `app/blog/[slug]/page.tsx`. The older `SEOCanonical` and `SEO` helper components have no callers. An old Google-selected external URL is not evidence that another canonical tag should be added.
