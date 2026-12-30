FROM node:20-alpine
WORKDIR /app

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable

# 构建上下文必须是仓库根目录：docker build -f apps/backend/Dockerfile .
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/backend/package.json apps/backend/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile --filter @tomato-movie/backend...

# build source
COPY apps/backend apps/backend
RUN pnpm --filter @tomato-movie/backend build

# start server
EXPOSE 80
ENV MWB_SERVER__PORT=80
ENV NODE_ENV=production
WORKDIR /app/apps/backend
CMD ["pnpm", "run", "start"]
