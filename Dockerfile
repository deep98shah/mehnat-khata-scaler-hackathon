# Mehnat Khata — single container: builds the PWA, then serves it + the API from Node.js on port 3000.
FROM node:20-alpine AS web
WORKDIR /app/frontend
COPY frontend/package.json frontend/yarn.lock ./
RUN yarn install --frozen-lockfile --network-timeout 600000
COPY frontend/ ./
RUN yarn build

FROM node:20-alpine
ENV NODE_ENV=production PORT=3000 DATA_DIR=/data STATIC_DIR=/app/frontend/dist
WORKDIR /app/server
COPY server/package.json server/yarn.lock ./
RUN yarn install --frozen-lockfile --production
COPY server/ ./
COPY --from=web /app/frontend/dist /app/frontend/dist
RUN mkdir -p /data
VOLUME ["/data"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "index.js"]
