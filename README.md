# TomatoMovie

基于 movie-web 的中文定制版，以 pnpm workspace monorepo 组织的完整项目生态。

## 结构

```
tomato-movie/
├── apps/
│   ├── web/        # 前端 React SPA（原 movie-web 定制 fork）
│   ├── backend/    # 账号/进度/书签/设置同步后端（Fastify + MikroORM）
│   └── proxy/      # CORS 代理（Nitro，可部署到 Cloudflare/AWS/Netlify/Node）
└── packages/
    └── providers/  # 资源站抓取库（@tomato-movie/providers）
```

## 命令

需要 Node 20+ 和 pnpm（由 `preinstall` 的 only-allow 强制）。

```bash
pnpm install       # 安装全部 workspace 依赖，并自动构建 providers
pnpm dev           # 启动前端开发服务器（自动先构建 providers）
pnpm build         # 构建前端生产包
pnpm build:pwa     # 带 service worker 构建
pnpm test          # 运行前端 Vitest
pnpm build:backend # 构建后端
pnpm build:proxy   # 构建代理
```

也可以用 filter 直接操作单个项目：

```bash
pnpm --filter @tomato-movie/web dev
pnpm --filter @tomato-movie/providers test
```

## 配置

- 前端：复制 `apps/web/example.env` 为 `apps/web/.env`，填入 `VITE_TMDB_READ_API_KEY`、`VITE_CORS_PROXY_URL`、`VITE_APP_DOMAIN`。
- 后端：需要 `apps/backend/.env`（数据库、Redis 等）。

## Docker

三个 Dockerfile 都使用仓库根目录作为构建上下文：

```bash
docker build -f apps/web/Dockerfile -t tomato-movie-web .
docker build -f apps/backend/Dockerfile -t tomato-movie-backend .
docker build -f apps/proxy/Dockerfile -t tomato-movie-proxy .
```

或使用根目录 `docker-compose.yaml`。
