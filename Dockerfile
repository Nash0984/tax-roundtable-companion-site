# syntax=docker/dockerfile:1

FROM --platform=linux/amd64 node:26-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@10.26.1 --activate
WORKDIR /app

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json tsconfig.json ./
COPY patches ./patches
COPY lib ./lib
COPY scripts ./scripts
COPY artifacts/api-server ./artifacts/api-server
COPY artifacts/tax-roundtable ./artifacts/tax-roundtable
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @workspace/api-server run build
RUN BASE_PATH=/ pnpm --filter @workspace/tax-roundtable run build

FROM --platform=linux/amd64 node:26-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080
ENV STATIC_PUBLIC_DIR=/app/public
ENV APPLY_DB_UPDATES=true
ENV DB_DIR=/app/db

COPY --from=build /app/artifacts/api-server/dist ./dist
COPY --from=build /app/artifacts/tax-roundtable/dist/public ./public
COPY --from=build /app/lib/db/migrations ./db/migrations
COPY --from=build /app/lib/db/seeds ./db/seeds

USER node
EXPOSE 8080

CMD ["node", "--enable-source-maps", "dist/index.mjs"]
