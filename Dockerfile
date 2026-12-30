FROM node:24-bookworm-slim AS base
WORKDIR /store
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package*.json ./
COPY prisma ./prisma
RUN npm ci && npx prisma generate

FROM base AS api
COPY api ./api
COPY tsconfig.json ./
RUN npx tsc
ENV NODE_ENV=production HOST=0.0.0.0
USER node
EXPOSE 4000
CMD ["sh","-c","npx prisma migrate deploy && node dist/api/main.js"]

FROM base AS web
ARG API_ORIGIN=http://api:4000
ARG PUBLIC_URL=http://localhost:3000
ENV API_ORIGIN=$API_ORIGIN PUBLIC_URL=$PUBLIC_URL NEXT_TELEMETRY_DISABLED=1
COPY api/groups.ts api/small-photos.ts ./api/
COPY web ./web
RUN npx next build web --webpack && chown -R node:node web/.next
ENV NODE_ENV=production
USER node
EXPOSE 3000
CMD ["node","node_modules/next/dist/bin/next","start","web"]
