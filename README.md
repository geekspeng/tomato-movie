# TomatoMovie

基于 movie-web 的中文定制版，以 pnpm workspace monorepo 组织。

## 结构

```
tomato-movie/
├── web/        # 前端 React SPA（原 movie-web 定制 fork）
├── providers/  # 资源站抓取库（@tomato-movie/providers，含非凡源）
├── proxy/      # CORS 代理（@tomato-movie/proxy，Nitro）
└── 根配置：package.json / pnpm-workspace.yaml / .npmrc / docker-compose.yaml / CLAUDE.md
```

为什么需要 proxy：浏览器 JS 跨域读取第三方站响应要求对方返回 CORS 头，资源站 API（含国内源）基本都不返回，抓取请求必须经代理转发；视频流本身由 hls.js 直连。账号后端可选且不在本仓库（`VITE_BACKEND_URL` 指向已部署实例，不配置即游客模式）。

## 命令

需要 Node 20+ 和 pnpm（由 `preinstall` 的 only-allow 强制）。

```bash
pnpm install       # 安装全部 workspace 依赖，并自动构建 providers
pnpm dev           # 启动前端开发服务器（自动先构建 providers）
pnpm build         # 构建前端生产包
pnpm build:pwa     # 带 service worker 构建
pnpm build:proxy   # 构建代理（Nitro）
pnpm test          # 运行前端 Vitest
```

也可以用 filter 直接操作单个项目：

```bash
pnpm --filter @tomato-movie/web dev
pnpm --filter @tomato-movie/providers cli
pnpm --filter @tomato-movie/proxy dev
```

## 配置

- 前端：复制 `web/example.env` 为 `web/.env`，填入 `VITE_TMDB_READ_API_KEY`、`VITE_CORS_PROXY_URL`（指向已部署的 proxy，结尾不带斜杠）、`VITE_APP_DOMAIN`。
- proxy：见 `proxy/README.md` 与 `proxy/wrangler.toml`。

## Docker

使用仓库根目录作为构建上下文：

```bash
docker build -f web/Dockerfile -t tomato-movie-web .
docker build -f proxy/Dockerfile -t tomato-movie-proxy .
```

或使用根目录 `docker-compose.yaml`（web 激活，proxy 注释备用）。

## 部署到 Cloudflare

- **前端（Pages）**：构建命令 `pnpm --filter @tomato-movie/web build`，输出目录 `web/dist`，环境变量在面板配置。默认 HashRouter 无需重写规则；启用 `NORMAL_ROUTER=true` 时在 `web/public/_redirects` 加 `/* /index.html 200`。
- **代理（Workers）**：`pnpm --filter @tomato-movie/proxy build:cloudflare` 后 `wrangler deploy`（`proxy/wrangler.toml` 已配置）。把分配的 `*.workers.dev` 地址填入前端 `VITE_CORS_PROXY_URL`。
- 国内注意：TMDB 是直连的（`api.themoviedb.org` / `api.tmdb.org`），国内用户需通过 `VITE_CDN_REPLACEMENTS` 指向可达镜像或自身网络可达。
