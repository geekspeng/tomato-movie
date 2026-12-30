FROM node:20-alpine as base
WORKDIR /app

RUN corepack enable

# Build layer
# 构建上下文必须是仓库根目录：docker build -f apps/proxy/Dockerfile .
FROM base as build

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/proxy/package.json apps/proxy/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile --filter @tomato-movie/proxy...

COPY apps/proxy apps/proxy
RUN pnpm --filter @tomato-movie/proxy build

# Production layer
FROM base as production

EXPOSE 3000
ENV NODE_ENV=production
COPY --from=build /app/apps/proxy/.output ./.output

CMD ["node", ".output/server/index.mjs"]
