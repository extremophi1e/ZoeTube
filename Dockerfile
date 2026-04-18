FROM node:22-bookworm-slim

WORKDIR /app

RUN npm install -g npm@11.11.0

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

RUN npm run build

ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000

CMD ["sh", "-c", "node scripts/wait-for-postgres.mjs && npm run db:push && exec npm run start -- --hostname 0.0.0.0 --port ${PORT:-3000}"]
