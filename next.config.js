const createNextIntlPlugin = require('next-intl/plugin')
const {getLegacyBlogRedirects} = require('./app/lib/legacy-blog-redirects')

const withNextIntl = createNextIntlPlugin('./i18n/request.ts')

/** @type {import('next').NextConfig} */
const nextConfig = {
  // 启用静态导出优化
  trailingSlash: false,
  // 压缩配置
  compress: true,
  // SWC 最小化
  swcMinify: true,
  // 生产环境移除 console
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production' ? {
      exclude: ['error', 'warn'],
    } : false,
  },
  // 图片配置：关闭 Next/Vercel 图片优化，避免消耗转换额度
  images: {
    unoptimized: true,
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 3600,
    dangerouslyAllowSVG: true,
    contentDispositionType: 'attachment',
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
  },
  // 实验性功能优化
  experimental: {
    optimizePackageImports: ['lucide-react'],
  },
  // Apply these headers on both Vercel and Cloudflare.
  headers: async () => {
    return [{
      source: '/:path*',
      headers: [
        {key: 'X-Content-Type-Options', value: 'nosniff'},
        {key: 'X-Frame-Options', value: 'DENY'},
        {key: 'Referrer-Policy', value: 'origin-when-cross-origin'},
        {key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload'},
        {key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()'},
      ],
    }]
  },
  redirects: async () => {
    return [
      {source: '/sitemap', destination: '/sitemap.xml', permanent: true},
      {source: '/index.html', destination: '/', permanent: true},
      {source: '/index.php', destination: '/', permanent: true},
      {source: '/index.htm', destination: '/', permanent: true},
      ...getLegacyBlogRedirects(),
    ]
  },
}

module.exports = withNextIntl(nextConfig)
