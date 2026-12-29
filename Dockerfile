# syntax=docker/dockerfile:1

FROM --platform=linux/amd64 node:26-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN npm install -g pnpm@10.26.1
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

LABEL org.opencontainers.image.title="Free Tax Prep Roundtable" \
      org.opencontainers.image.source="https://github.com/Nash0984/tax-roundtable-companion-site" \
      org.opencontainers.image.licenses="MIT"

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 8080) + '/api/livez').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]

CMD ["node", "--enable-source-maps", "dist/index.mjs"]
