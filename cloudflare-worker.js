import nextWorker from './.open-next/worker.js'

export {
  DOQueueHandler,
  DOShardedTagCache,
  BucketCachePurge,
} from './.open-next/worker.js'

export default {
  fetch(request, env, ctx) {
    const url = new URL(request.url)
    if (url.hostname === 'www.tolearn.blog') {
      url.hostname = 'tolearn.blog'
      return Response.redirect(url, 308)
    }
    return nextWorker.fetch(request, env, ctx)
  },
  async scheduled(_event, env, ctx) {
    if (!env.CRON_SECRET) {
      console.error('Missing CRON_SECRET for scheduled SEO monitoring')
      return
    }

    ctx.waitUntil((async () => {
      const response = await nextWorker.fetch(
        new Request('https://tolearn.blog/api/cron/seo-monitor', {
          headers: {authorization: `Bearer ${env.CRON_SECRET}`},
        }),
        env,
        ctx
      )
      if (!response.ok) {
        console.error('Scheduled SEO monitoring failed:', response.status, await response.text())
      }
    })())
  },
}
