FROM node:22-alpine

ENV NODE_ENV=production
WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev

COPY prisma ./prisma
RUN npx prisma generate

COPY src ./src
COPY scripts ./scripts

EXPOSE 4000

# Keep the hosted API process unprivileged.
USER node

# Apply only committed, additive Prisma migrations before starting the API.
CMD ["sh", "-c", "npx prisma migrate deploy && node src/server.mjs"]
