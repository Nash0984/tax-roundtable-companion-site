# One image for the website and the automation jobs.
#   Website (Cloud Run service):  node server.js
#   Jobs (Cloud Run jobs):        node dist/jobs/run-job.mjs <job name>
# Job names: topic-reader, corrections-sync, daily-checks (irs-source-watcher + review-check),
#            or irs-source-watcher and review-check on their own.

FROM node:24-slim AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
# --ignore-scripts: no package runs its own install script. The build and tests pass without them.
RUN npm ci --ignore-scripts

FROM node:24-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=dependencies /app/node_modules ./node_modules
COPY . .
RUN npm run build

# The jobs load Firestore and Google API packages from node_modules at run time.
FROM node:24-slim AS production-dependencies
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts

FROM node:24-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=8080 \
    HOSTNAME=0.0.0.0
COPY --from=production-dependencies /app/node_modules ./node_modules
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
COPY --from=build /app/dist ./dist
USER node
EXPOSE 8080
CMD ["node", "server.js"]
