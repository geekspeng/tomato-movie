# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概述

TomatoMovie 是基于 movie-web 的中文定制版，以 pnpm workspace monorepo 组织：

- `web` — 纯客户端 React SPA，用于观看电影和剧集。没有服务端，不做 SSR：元数据来自 TMDB，播放流由浏览器端从第三方资源站抓取（也可通过可选的 provider API 或浏览器扩展完成）。技术栈为 Vite、React 18、TypeScript（strict）、Zustand、Tailwind 和 i18next。
- `providers` — 资源站抓取库 `@tomato-movie/providers`（vite lib 模式构建到 `lib/`），供 web 通过 `workspace:*` 依赖使用。**非凡源（ffzy）实现在这里**（`src/providers/sources/ffzy/`）。
- `proxy` — CORS 代理 `@tomato-movie/proxy`（Nitro）。浏览器 JS 跨域读取第三方站响应要求对方返回 CORS 头，资源站 API 基本都不返回（含国内源如 ffzy），抓取请求必须经代理转发；播放流（m3u8，`CORS_ALLOWED`）由 hls.js 直连不走代理。可部署到 Cloudflare Workers（`wrangler.toml`）/ Node / Netlify Edge。

定制点：默认/回退语言为 `zh`，链接指向 `FreeServiceSource`，构建时注入广告脚本（见下文"构建流程"）。

账号后端不在本仓库（可选）：不配置 `VITE_BACKEND_URL` 时前端为游客模式，仅云同步/账号不可用。CORS 代理源码在本仓库 `proxy/`，部署后把实例地址填入 `VITE_CORS_PROXY_URL`（可逗号分隔多个做负载均衡；`|type=api;...|URL` 条目表示 provider API 服务端抓取，见 `web/src/utils/proxyUrls.ts`）。

## 命令

需要 Node 20 和 pnpm（由 `preinstall` 的 only-allow 强制）。所有命令在仓库根目录执行。

```bash
pnpm install        # 安装全部 workspace 依赖
pnpm dev            # 前端开发服务器（自动先构建 providers）；vite-plugin-checker 以右上角浮层提示 TS 错误
pnpm build          # 前端生产构建（先构建 providers），输出 web/dist/
pnpm build:pwa      # 带 service worker 构建（VITE_PWA_ENABLED=true）
pnpm build:proxy    # 构建代理（Nitro，Node 预设，输出 proxy/.output/）
pnpm test           # 前端 Vitest（jsdom 环境，当前无测试文件，--passWithNoTests）；单文件：pnpm --filter @tomato-movie/web test <path>
```

用 `pnpm --filter @tomato-movie/<web|providers|proxy> <script>` 直接操作单个项目。

仓库当前没有可用的 ESLint 配置或 lint 脚本（web 的 lint workflow 已被注释）。格式化使用 Prettier：`npx prettier --write <file>`（printWidth 160、`bracketSameLine`、分号、箭头函数参数始终加括号）。

## workspace 注意事项

- `@tomato-movie/providers` 通过 `workspace:*` 被 web 引用，其 `main`/`exports` 指向编译产物 `lib/`。修改 providers 源码后需要重新 build（`pnpm dev`/`pnpm build` 已自动先构建它）。providers 构建链中的 api-extractor 依赖 TS 5.4.2，不能随意升级其 typescript 解析。
- pnpm overrides 必须放在根 `package.json` 的 `pnpm.overrides`（rollup→wasm-node 等）；子包内的 overrides 会被忽略。pnpm override 的范围选择器按"满足范围"级联匹配，不要用来给不同项目钉不同版本。
- 关键版本已按旧仓库 lockfile 钉死精确值，避免浮动解析破坏类型检查：web `typescript@5.5.4`、`ofetch@1.3.4`；providers 保持 `^5.4.3`（解析到 5.9.x 可用）。
- `.npmrc` 中 `@tanstack` scope 单独走官方源（npmmirror 镜像曾缺 `@tanstack/virtual-core@3.22.4`）。
- 根目录统一 `pnpm-lock.yaml`；子包内不再有各自 lockfile。

## 环境变量与运行时配置

`web` 的 `pnpm dev` 需要 `web/.env`（参考 `web/example.env`）：`VITE_TMDB_READ_API_KEY`、`VITE_CORS_PROXY_URL`、`VITE_APP_DOMAIN`。其中 `VITE_TMDB_READ_API_KEY` 和代理是播放所必需的。

运行时配置通过 `web/src/setup/config.ts` 的 `conf()` 读取，优先级为：先 `import.meta.env.VITE_*`，再 `public/config.js` 提供的 `window.__CONFIG__`。由于 `conf()` 在调用时才读取（而非模块加载时），两种来源都可以生效。其他常用变量：`VITE_BACKEND_URL`、`VITE_NORMAL_ROUTER`、`VITE_HAS_ONBOARDING`、`VITE_DISALLOWED_IDS`、`VITE_CDN_REPLACEMENTS`、`VITE_TURNSTILE_KEY`、`VITE_ALLOW_AUTOPLAY`、`VITE_PWA_ENABLED`、`VITE_GOOGLE_ADS_ID`、`VITE_GOOGLE_TAG_ID`。

`VITE_CORS_PROXY_URL` 中的代理条目以逗号分隔；条目可以写成 `|type=api;...|URL`，表示它是 provider API 而不是 CORS 代理（见 `web/src/utils/proxyUrls.ts`）。`NORMAL_ROUTER=false`（默认）使用 `HashRouter`，`true` 使用 `BrowserRouter`。

## web 启动流程

`src/index.tsx` 挂载应用：PWA 注册、Google Analytics、旧版 store 导入、全局 CSS、`ErrorBoundary`、`TurnstileProvider`、`ThemeProvider`（全局应用主题）、同步器（`ProgressSyncer`、`BookmarkSyncer`、`SettingsSyncer`），最后是路由包裹的 `MigrationRunner` → `AuthWrapper` → `App`。

- `MigrationRunner` 执行 `initializeOldStores()`，在渲染前迁移旧 localStorage 数据。
- `AuthWrapper`（`useAuthRestore`）在渲染前从后端恢复账号会话。
- `App`（`src/setup/App.tsx`）定义路由：`/`、`/browse/:query?`、`/media/:media` 和 `/media/:media/:season/:episode`（播放器）、`/settings`、`/login`、`/register`、`/onboarding/*`、`/about`、`/admin`、`/dev*`。旧格式 URL 通过 `convertLegacyUrl` 转换；`/s/:query` 会做 TMDB 快速搜索并重定向。

## 状态管理（web）

所有状态使用 Zustand + `immer` 中间件；需要持久化的 store 使用 `persist`，localStorage key 以 `__MW::` 为前缀（如 `__MW::auth`、`__MW::locale`）。store 位于 `src/stores/<domain>/index.ts`，导出类似 `useAuthStore`、`useBookmarkStore` 的 hook。

- `src/stores/player/` 是一个由多个 slice 组成的 store（`casting`、`display`、`interface`、`playing`、`progress`、`source`、`thumbnails`，位于 `slices/`），由 `store.ts` 合并为 `usePlayerStore`。
- `src/stores/__old/` 仅用于兼容旧 localStorage —— 除 `migrations.ts` / `imports.ts` 外不要修改或引用它。
- 账号同步层位于各 store 旁边（`ProgressSyncer.tsx`、`BookmarkSyncer.tsx`、`SettingsSyncer.tsx`），登录后负责本地状态和后端的同步。
- `src/stores/auth` 保存 `AccountWithToken` 和 `backendUrl`；`src/backend/accounts/*` 基于 `ofetch` 实现登录/注册/会话/书签/进度/设置等后端接口（加密见 `backend/accounts/crypto.ts`）。

## 元数据与资源抓取

- `web/src/backend/metadata/`：TMDB 是主要元数据来源（`tmdb.ts`、`getmeta.ts`）；JustWatch（`justwatch.ts`）是旧的元数据路径。`MWMediaMeta`/`MWMediaType` 类型在 `metadata/types/mw.ts`。
- `providers`：所有资源站抓取器的实现。`web/src/backend/providers/providers.ts` 构建 `@tomato-movie/providers` 抓取器：若浏览器扩展处于激活状态，使用 `target: BROWSER_EXTENSION` 和 `makeExtensionFetcher()`；否则使用 `target: BROWSER` 加上负载均衡的 CORS 代理 fetcher。
- `web/src/backend/providers/fetchers.ts` 实现代理负载均衡（`getLoadbalancedProxyUrl`、`getLoadbalancedProviderApiUrl`）和 API token 注入（`X-Token` 请求头，由 `providerApi.ts` 持久化）。
- `web/src/backend/helpers/providerApi.ts`：provider API 模式。当配置了 API 类型的代理 URL 且没有激活扩展时，抓取通过服务端 SSE（`/scrape`、`/metadata`、`/scrape/source`、`/scrape/embed`）用 `EventSource` 进行，同时处理 token 刷新和 Turnstile。
- `web/src/backend/helpers/fetch.ts`：`proxiedFetch` 通过代理发送请求并附带 `destination=<url>` 参数；`mwFetch` 是直接 `ofetch`。

### 抓取 → 播放流程

`src/pages/PlayerView.tsx` → `useProviderScrape`（`src/hooks/useProviderScrape.tsx` 中的 `useScrape`）会调用 SSE provider API 或 `providers.runAll`，并通过抓取事件（`init`、`start`、`update`、`discoverEmbeds`）维护 `sources`/`sourceOrder`/`currentSource`。成功的 `RunOutput` 由 `components/player/utils/convertRunoutputToSource.ts` 转换进 player store 的 source slice，再交给 `components/player/`（`usePlayer.ts`，通过 `hls.js` 播放）。当扩展激活时，`backend/extension/streams.ts` 的 `prepareStream` 会在播放前设置域名规则。

### 浏览器扩展

`web/src/backend/extension/` 通过 `@plasmohq/messaging` 与配套扩展通信：`messaging.ts` 负责扩展检测/兼容性（`compatibility.ts`）、代理请求（`request.ts`）、流准备（`streams.ts`）以及后台页面控制（`plasmo.ts`）。`src/utils/extension.ts` 和 onboarding 页面负责扩展的安装引导。扩展本身是独立仓库（Plasmo 项目）。

## UI、主题与国际化（web）

- 样式使用 Tailwind（`tailwind.config.ts`）+ `tailwindcss-themer`；主题 token 在 `themes/`（`default.ts`、`all.ts`、`list/`）。当前主题以 class 形式挂在根元素（如 `theme-default`）；由 `src/stores/theme/index.tsx` 管理，`safeThemeList` 用于 safelist 主题 class。`plugins/figmaTokensToThemeTokens.mjs` 是从 Figma 导出 JSON 生成主题 token 的辅助脚本。
- 组件按职责分组在 `src/components/`（buttons、form、layout、media、overlays、player、text、text-inputs、utils）；页面在 `src/pages/`，页面局部组件在 `src/pages/parts/`。
- 国际化：`i18next` 初始化在 `src/setup/i18n.ts`；翻译 JSON 位于 `src/assets/locales/`，并在 `src/assets/languages.ts` 注册。语言保存在 `__MW::locale`，RTL 由 `LanguageProvider` 通过 `<html dir>` 设置。本项目的 `fallbackLng` 和默认语言为 `zh`。Vite 的 `manualChunks` 会把大体积非英语 locale 拆分成独立 chunk。
- 浮层路由使用 `src/hooks/useOverlayRouter.ts` 和 `src/stores/overlay/store.ts`（浮层状态由 URL query 参数驱动）。

## 构建流程（web/vite.config.mts）

- `million` 编译器（auto 模式）作用于 React 组件。
- `index.html` 是 Handlebars 模板，由 `plugins/handlebars.ts` 用 `routeDomain`、`domain`、`opensearchEnabled` 以及全部环境变量渲染；`src/assets/templates/opensearch.xml.hbs` 会被静态复制并渲染。`VITE_APP_DOMAIN` 和 `VITE_OPENSEARCH_ENABLED` 影响生成的 HTML。
- `createHtmlPlugin` 会向 `index.html` 注入广告相关值（`adsScriptSrc`、`adTagId`、`adsterraLink`），数据来自 `VITE_GOOGLE_ADS_ID` / `VITE_GOOGLE_TAG_ID`；广告标签位于 `index.html` 中。编辑该模板时请保留这些占位符。
- `vite-plugin-checker` 在开发时执行 TypeScript 检查（右上角错误浮层）。
- `manualChunks` 拆分 vendor 代码：`language-db`、`hls`、`auth`（node-forge/crypto-js）、`locales`（除 `en.json` 外的全部语言）、`react-dom`、`Icons`，以及 `caption-parsing`（dompurify/htmlparser2/subsrt-ts/parse5/entities/fuse）。
- `base` 为 `VITE_BASE_URL || "/"`。PWA 通过 `VITE_PWA_ENABLED=true` 按需启用。

## 部署

web 与 proxy 的 Dockerfile 都以**仓库根目录**为构建上下文（`docker build -f web/Dockerfile .` / `docker build -f proxy/Dockerfile .`），内含 workspace manifests + 分层构建（web 先构建 providers）。根目录 `docker-compose.yaml` 提供 web 服务（proxy 注释备用）。proxy 部署到 Cloudflare Workers：`pnpm --filter @tomato-movie/proxy build:cloudflare` 后 `wrangler deploy`。

## 约定与注意事项

- 路径别名 `@/*` → 各项目自己的 `src/*`（在各自 `tsconfig.json` 和 Vite 中均有配置）；优先使用 `@/` 绝对导入。
- `web/src/setup/constants.ts` 写死了品牌/仓库链接，并通过 `vite-plugin-package-version` 读取 `PACKAGE_VERSION`。
- `web/public/config.js` 是运行时配置的回退来源；不要删除它，它会在构建期环境变量为空时提供值。
- 代码风格需与现有代码一致：小型辅助函数放 `src/utils/`，请求逻辑放 `src/backend/helpers/`，领域类型紧邻使用方。React 组件为函数组件 + Tailwind class；如非必要不要新增依赖。
- 提交信息通常使用中文 Conventional Commits（如 `feat:接入本地 providers`）。
