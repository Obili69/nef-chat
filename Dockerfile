# ── Build stage ───────────────────────────────────────────────────────────────
FROM node:20-alpine AS builder
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev

# ── Runtime stage ─────────────────────────────────────────────────────────────
FROM node:20-alpine
WORKDIR /app

# Non-root user for security
RUN addgroup -S nefchat && adduser -S nefchat -G nefchat

COPY --from=builder /app/node_modules ./node_modules
COPY package.json   ./
COPY server.js      ./
COPY dra_content.js ./
RUN mkdir -p uploads
COPY public/        ./public/

# Uploads volume mountpoint
RUN mkdir -p /app/public/uploads && chown -R nefchat:nefchat /app

USER nefchat
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://localhost:3000/manifest.json || exit 1

CMD ["node", "server.js"]
