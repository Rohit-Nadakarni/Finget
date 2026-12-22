FROM node:22-bookworm-slim

ENV NODE_ENV=production

WORKDIR /app
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --chown=node:node . .
USER node

EXPOSE 10000
CMD ["npm", "start"]
