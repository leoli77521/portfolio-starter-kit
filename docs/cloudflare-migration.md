# Cloudflare 静态站发布说明

正式站点：https://tolearn.blog
备用地址：https://portfolio-starter-kit-6oo.pages.dev
Cloudflare Pages 项目：portfolio-starter-kit，生产部署分支参数 main。

## 每次发布

在本目录执行（首次运行先 pnpm install）：

```sh
pnpm build
pnpm test
pnpm deploy:cloudflare --branch main
```

构建产物为 out。仅上传静态 HTML、图片、搜索索引及重定向；不部署 Functions 或 Workers 计算服务。内容更新需要重新构建发布。已关闭旧的 Cloudflare Git 自动构建，避免旧分支配置覆盖本站。迁移代码保存在 codex/cloudflare-static-migration 分支。

.env.local 保留原站公开广告及分析配置，不要提交此文件。换电脑时从安全备份恢复 NEXT_PUBLIC_URL、NEXT_PUBLIC_ADSENSE_ID、NEXT_PUBLIC_GA_ID、NEXT_PUBLIC_IN_ARTICLE_AD_SLOT。首次部署需 wrangler login，只授权 account:read user:read pages:write。

## 功能调整

- 搜索改为浏览器读取各语言静态 JSON 索引。
- 分享图片在构建阶段生成，保留原文章、canonical、站点地图和广告同意逻辑。
- 原邮件订阅没有配置服务凭据，改为 RSS 订阅入口。
- SEO 面板读取每次部署时生成的快照，刷新不会执行服务器实时检查。
- 原服务器 API 和 OG 源码保留于 server-tools，原中间件保留为 middleware.vercel.ts，均不作为线上 API 部署。

## 回退

DNS 原记录见 dns-rollback.json。Cloudflare Pages 可回退到此前成功部署。若要切回 Vercel，先确认 Vercel 额度恢复且部署可用，再恢复 DNS；保留所有 TXT 验证记录。旧 Vercel 项目未删除。

## 成本

本方案使用 Pages 静态托管，没有开通付费 Workers 套餐。域名续费、外部服务仍独立计费。当前仅静态内容，不支持直接恢复依赖服务器的 API；新增功能先评估费用。
