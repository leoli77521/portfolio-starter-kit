# AdSense 排查与修复记录

日期：2026-10-26（America/Los_Angeles）。站点：https://tolearn.blog

## 已确认的根因

生产页面的 Funding Choices 返回广告三个用途状态均为 `3`（NOT_APPLICABLE），Analytics 状态为 `4`（NOT_CONFIGURED）；TCF API 明确返回 `gdprApplies: false`。

原实现只在 `ad_storage === 'granted'` 时加载 SDK 和请求广告，但只把 FC 状态 `1` 转为 granted。于是无需征求同意的这次访问永久停在 denied，没有广告脚本、广告节点或广告请求。这是代码阻断，不能用填充率解释。

复现页面：https://tolearn.blog/blog/from-chatbots-to-ai-agents-quiet-revolution

## 修复

- 将广告请求资格与四个 Consent Mode 授权状态分开，不把“不适用”伪造成用户授权。
- FC 状态 `3` 还须当前 TCF API 明确确认 GDPR 不适用，才能解锁广告。地区未知、拒绝、未配置及 API 错误继续阻断。
- FC 派生资格还须等待当前实例的 `CONSENT_DATA_READY`，并重新读取当前 TCF 地区。单独的 `CONSENT_MODE_DATA_READY` 可能先于实际同意窗口，不能作为完整就绪信号。
- GDPR 适用且同意窗口等待选择时阻断广告；拒绝、撤回及 API 替换优先于旧的 FC 状态。保留有效 TCF 显式授权的兼容处理。
- SDK 与广告位读取同一资格状态，在异步加载和请求前再次检查；保留既有重试、节点去重和撤回处理。
- 服务端 HTML 输出环境变量驱动的 `google-adsense-account` 元标签，使首页账户验证不依赖广告同意或客户端脚本。

元标签属于验证兼容改进。原有 ads.txt 也可用于验证，不能仅凭缺少元标签认定网站曾被拒审。

## 已排除的问题

- `/ads.txt` HTTP 200、`text/plain`，发布商为 `pub-8944496077703633`，与客户端配置一致。
- 文章广告位配置为 `5086618750`，in-article 布局参数存在。
- 没有全局 CSP 拦截 Google 广告；文章及首页可正常访问。
- 原有广告与隐私修复已经包含在旧生产构建中，不能简单归因于未部署。

## 线上验证

最终发布后，正常非 GDPR 访问得到：

- 广告 SDK HTTP 200，`window.adsbygoogle` 为 object。
- 实际广告请求 `/pagead/ads` HTTP 200；请求参数 `gdpr=0`，文章广告尺寸 `846x280`、slot `5086618750`。
- 广告节点 `data-adsbygoogle-status=done`，Google 返回 `data-ad-status=unfilled`。
- 四个本地 Consent Mode 值仍为 denied；没有伪造授权。
- 首页原始 HTML 包含正确账户元标签。

Google 官方 GDPR 预览参数会出现 TCF `cmpuishown`、`gdprApplies=true`，FC 仍返回状态 `3` 的情况。最终验证同意窗口可见且尚未选择时：完整同意数据未就绪、资格为 false、SDK 为 undefined、广告节点和广告资源请求均为 0。未点击任何同意按钮或广告。

脱敏浏览器证据：[正常访问](./adsense-audit-2026-10-26/normal-after.json)、[GDPR 等待选择](./adsense-audit-2026-10-26/gdpr-after.json)。

验证通过：全量 109 项测试、生产构建（含类型与 lint 检查）、Cloudflare 发布预演、独立代码复核及上述两条生产浏览器流程。

## 账户层面仍需核实

`unfilled` 只说明这次自动化浏览器请求没有填充广告，不能代表所有真实流量的填充率，也不能据此认定账户被封、网站被拒或某项政策违规。当前检查浏览器未登录 AdSense；尚未取得「网站 → tolearn.blog」及「政策中心」的状态。已请求用户提供原文，未改动账户、支付或后台政策设置。

## 官方参考

- [Privacy & messaging JavaScript API](https://developers.google.com/funding-choices/fc-api-docs)：FC 状态、数据就绪回调及分离标签加载与授权判断的示例。
- [Connect your site to AdSense](https://support.google.com/adsense/answer/7584263?hl=en)：支持账户 meta 验证，网站须获得批准才能展示广告。

## 发布与回滚

- 修复前生产版本：`9d86b67b-0575-4b44-b807-29cd183b0e29`。
- 第一轮修复版本：`d4d96967-1125-4588-a036-8f93ad04afbe`。
- 第二轮验证版本：`c89b0763-8983-45ef-993a-89882fd83691`。
- 最终版本：`2807aea8-16ca-4324-9662-93c5ce988386`，已发布到原有 Cloudflare Workers 域名及路由。

状态：DONE_WITH_CONCERNS。代码加载阻断与同意窗口竞态已修复并上线；本次未填充的账户层面原因尚待后台状态确认。

保留工作区原有未提交改动；本轮未创建提交或推送 Git 分支。

## 2026-10-28：ads.txt「未找到」跟进

用户截图确认网站状态为「准备就绪」，ads.txt 状态为「未找到」。截图中的日期列没有表头，未将其解释为最近抓取时间。

发布前实测 HTTP/HTTPS × 主域名/www 共四条路径均返回 200、text/plain 及正确发布商记录；模拟 Googlebot 与 Google-adstxt User-Agent 的请求也返回 200（模拟 UA 不等于来自 Google 真实爬虫的验证）。robots 未禁止 ads.txt。没有发现当前 404、乱码、发布遗漏或发布商编号与项目配置不一致的证据。

本轮只给 `public/ads.txt` 补齐末尾 LF，保持原发布商编号和授权内容，同步到部署资产后重新发布。缺少 LF 不是已证实的「未找到」根因，不能宣称后台状态已因此修复。没有改动广告、同意逻辑、Worker 脚本或配置；发布日志只上传 `/ads.txt` 一项资产，Worker 脚本 etag 与前版一致。

生产版本 `3c91c890-ccf8-4ae1-8173-41b91352f1f0`，100% 流量。发布后四条路径均返回 200、text/plain、59 字节、正确记录及 LF。

网站文件已规范并上线。AdSense 后台仍须在「网站 → tolearn.blog → 检查是否更新」请求重新检查；本次未在账户中执行该操作，也未确认后台已变为「已授权」。[Google 官方步骤](https://support.google.com/adsense/answer/12171612?hl=zh-Hans)说明了重新检查入口；[官方排查说明](https://support.google.com/adsense/answer/12171244?hl=zh-Hans)说明状态可能需要几天，广告请求较少时最多一个月。
