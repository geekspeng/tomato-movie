# TomatoMovie

基于 movie-web 的中文定制版，以 pnpm workspace monorepo 组织。

## 结构

```
tomato-movie/
├── web/        # 前端 React SPA（原 movie-web 定制 fork）
└── providers/  # 资源站抓取库（@tomato-movie/providers，含非凡源）
```

前端是纯静态 SPA，可部署到 Cloudflare Pages / Vercel / Netlify / nginx 等。账号后端与 CORS 代理不在本仓库内：通过 `VITE_BACKEND_URL` / `VITE_CORS_PROXY_URL` 指向已部署实例即可。

## 命令

需要 Node 20+ 和 pnpm（由 `preinstall` 的 only-allow 强制）。

```bash
pnpm install       # 安装全部 workspace 依赖，并自动构建 providers
pnpm dev           # 启动前端开发服务器（自动先构建 providers）
pnpm build         # 构建前端生产包
pnpm build:pwa     # 带 service worker 构建
pnpm test          # 运行前端 Vitest
```

也可以用 filter 直接操作单个项目：

```bash
pnpm --filter @tomato-movie/web dev
pnpm --filter @tomato-movie/providers cli
```

## 配置

复制 `web/example.env` 为 `web/.env`，填入 `VITE_TMDB_READ_API_KEY`、`VITE_CORS_PROXY_URL`、`VITE_APP_DOMAIN`。播放必需 TMDB key 和 CORS 代理。

## Docker

使用仓库根目录作为构建上下文：

```bash
docker build -f web/Dockerfile -t tomato-movie-web .
```

或使用根目录 `docker-compose.yaml`。

## 部署到 Cloudflare Pages

- 构建命令：`pnpm --filter @tomato-movie/web build`（仓库根目录作为项目根）
- 输出目录：`web/dist`
- 环境变量：在面板配置 `VITE_TMDB_READ_API_KEY`、`VITE_CORS_PROXY_URL`、`VITE_APP_DOMAIN` 等
- 默认使用 HashRouter，无需 SPA 重写规则；若启用 `NORMAL_ROUTER=true`，在 `web/public/_redirects` 添加 `/* /index.html 200`
