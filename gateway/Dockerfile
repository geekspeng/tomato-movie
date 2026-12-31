# node:sqlite (catalog 片库) 需要 Node >= 22.5
FROM node:22-alpine as base
WORKDIR /app

# 可选：国内构建传 NPM_CONFIG_REGISTRY=https://registry.npmmirror.com COREPACK_NPM_REGISTRY=https://registry.npmmirror.com
ARG NPM_CONFIG_REGISTRY
ENV NPM_CONFIG_REGISTRY=${NPM_CONFIG_REGISTRY}
ARG COREPACK_NPM_REGISTRY
ENV COREPACK_NPM_REGISTRY=${COREPACK_NPM_REGISTRY}
RUN corepack enable

# Build layer
# 构建上下文必须是仓库根目录：docker build -f gateway/Dockerfile .
FROM base as build

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY providers/package.json providers/
COPY web/package.json web/
COPY gateway/package.json gateway/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile --ignore-scripts

COPY providers providers
COPY gateway gateway
RUN pnpm --filter @tomato-movie/providers build && pnpm --filter @tomato-movie/gateway build

# Production layer
FROM base as production

EXPOSE 3000
ENV NODE_ENV=production
COPY --from=build /app/gateway/.output ./.output

CMD ["node", ".output/server/index.mjs"]
