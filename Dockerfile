FROM oven/bun:1-alpine

RUN apk add --no-cache ffmpeg

WORKDIR /app

COPY package.json bun.lock* ./
RUN bun install --frozen-lockfile --production

COPY . .

ENV NODE_ENV=production
ENV DATA_DIR=/app/data
ENV CACHE_DIR=/app/data/cache
ENV AUTH_DIR=/app/baileys_auth

VOLUME ["/app/data", "/app/baileys_auth"]

CMD ["bun", "run", "index.ts"]
