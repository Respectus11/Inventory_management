FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY tsconfig.json ./
COPY db ./db
COPY src ./src
RUN npm run build

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/db/migrations ./dist/db/migrations
COPY --from=builder /app/db/seeds ./dist/db/seeds
EXPOSE 4000
CMD ["node", "dist/src/server.js"]
