# node:sqlite (catalog 片库) 需要 Node >= 22.5
FROM node:22-alpine as base
WORKDIR /app

RUN corepack enable

# Build layer
# 构建上下文必须是仓库根目录：docker build -f gateway/Dockerfile .
FROM base as build

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY gateway/package.json gateway/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile --filter @tomato-movie/gateway...

COPY gateway gateway
RUN pnpm --filter @tomato-movie/gateway build

# Production layer
FROM base as production

EXPOSE 3000
ENV NODE_ENV=production
COPY --from=build /app/gateway/.output ./.output

CMD ["node", ".output/server/index.mjs"]
