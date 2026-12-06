# syntax=docker/dockerfile:1
# SmartOrder production image: build once, then run migrations and the server from the same image.
# Debian (glibc) rather than Alpine: @node-rs/argon2 ships a native binary for it.

FROM node:22-bookworm-slim AS build
# Prisma's engines need OpenSSL, which the slim image omits.
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
# postinstall runs `prisma generate`, which needs the schema and config.
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN npm ci
COPY . .
# NEXT_PUBLIC_* values are inlined into the browser bundle, so they are build arguments.
ARG NEXT_PUBLIC_POLL_INTERVAL_MS=1500
ENV NEXT_PUBLIC_POLL_INTERVAL_MS=$NEXT_PUBLIC_POLL_INTERVAL_MS \
    NEXT_TELEMETRY_DISABLED=1
# The build opens no database connection, but modules read DATABASE_URL when they are loaded.
# This placeholder exists for the build step only and is not part of the final image.
RUN DATABASE_URL="postgresql://build:build@localhost:5432/build" npm run build \
 && npm prune --omit=dev

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    UPLOAD_DIR=/data/uploads \
    PORT=3000
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
RUN mkdir -p /data/uploads && chown -R node:node /data /app
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/.next ./.next
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/prisma ./prisma
COPY --from=build --chown=node:node /app/src/generated ./src/generated
COPY --from=build --chown=node:node /app/src/server/pg-session.ts ./src/server/pg-session.ts
COPY --from=build --chown=node:node /app/scripts ./scripts
COPY --from=build --chown=node:node /app/package.json /app/prisma.config.ts /app/next.config.ts /app/tsconfig.json ./
USER node
VOLUME ["/data/uploads"]
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=40s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Apply pending migrations, then serve. Safe to run on every start.
CMD ["sh", "-c", "npx prisma migrate deploy && exec npx next start -H 0.0.0.0 -p 3000"]
