# Desavii Armenia — apps/api production image.
# Per BACKEND_ARCHITECTURE.md §7/§58: the application runs OUTSIDE Docker
# during local development (nodemon, fast hot-reload against the Docker
# Compose backing services); this Dockerfile is for staging/production
# deploys only, and CI does not build it. Build it from the repository root:
#   docker build -f apps/api/Dockerfile .

# The version in .nvmrc.
FROM node:24.24.0-alpine AS base
WORKDIR /app

# Install dependencies for the whole workspace (npm workspaces need the
# root package.json + lockfile present to resolve @desavii/* packages).
FROM base AS deps
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY packages/config/package.json packages/config/package.json
COPY packages/shared/package.json packages/shared/package.json
COPY packages/types/package.json packages/types/package.json
# Production packages only. The root `prepare` script sets up git hooks with a
# development package, so it is dropped here.
RUN npm pkg delete scripts.prepare \
  && npm ci --omit=dev --workspace apps/api --include-workspace-root

FROM base AS runtime
ENV NODE_ENV=production
# Everything npm installed: apps/api has a node_modules of its own only when a
# version differs from the one at the root.
COPY --from=deps /app ./
COPY packages ./packages
COPY apps/api ./apps/api

WORKDIR /app/apps/api
EXPOSE 4000

# Readiness is checked via the real endpoint, not a synthetic Docker-only
# script — BACKEND_ARCHITECTURE.md §50's readiness/liveness distinction
# applies identically here.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://localhost:4000/health/live').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "src/server.js"]
