# Debian slim rather than alpine: Prisma's query engine needs OpenSSL/glibc.
FROM node:22-slim
WORKDIR /app

RUN apt-get update -y \
 && apt-get install -y --no-install-recommends openssl \
 && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
# Dev deps kept on purpose: the prisma CLI runs `migrate deploy` at startup.
RUN npm ci

COPY prisma ./prisma
RUN npx prisma generate

COPY src ./src
COPY scripts ./scripts

# Defaults only — both can still be overridden with -e at `docker run`.
ARG BETTER_AUTH_URL=http://localhost:4000
ARG CORS_ORIGIN=http://localhost:5173

ENV NODE_ENV=production \
    PORT=4000 \
    DATABASE_URL=file:/data/mock.db \
    BETTER_AUTH_URL=$BETTER_AUTH_URL \
    CORS_ORIGIN=$CORS_ORIGIN

RUN mkdir -p /data && chown -R node:node /data /app
USER node
VOLUME /data
EXPOSE 4000

# Apply migrations, seed the demo data (upserts, safe to rerun), then start.
CMD ["sh", "-c", "npx prisma migrate deploy && node src/seed.js && node src/server.js"]
