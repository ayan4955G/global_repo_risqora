# Stage 1: Build Portal React client
FROM node:22-alpine AS client-builder

WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

# Stage 2: Build Super Admin React UI
FROM node:22-alpine AS super-admin-builder

WORKDIR /app/super-admin
COPY super-admin/package*.json ./
RUN npm install
COPY super-admin/ ./
RUN npm run build

# Stage 3: Production Portal Server + Static UIs
FROM node:22-alpine AS runtime

WORKDIR /app/server
COPY server/package*.json ./
RUN npm ci --omit=dev

COPY server/src ./src
COPY config /app/config
COPY --from=client-builder /app/client/dist /app/client/dist
COPY --from=super-admin-builder /app/super-admin/dist /app/super-admin/dist

ENV NODE_ENV=production \
    PORT=4000 \
    APPS_CONFIG_PATH=/app/config/apps.json

EXPOSE 4000

HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4000/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "src/index.js"]
