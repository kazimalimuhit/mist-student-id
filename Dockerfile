FROM node:22-slim

WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/crypto ./packages/crypto
COPY server ./server
COPY apks ./apks

RUN npm ci --omit=dev --workspace=@demo-id/crypto --workspace=@demo-id/server

ENV NODE_ENV=production
ENV PORT=3001

EXPOSE 3001

CMD ["node", "server/src/index.js"]
