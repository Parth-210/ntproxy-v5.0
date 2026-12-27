# The app for hosting. Settings come from the host, never from a file in here.
FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY server.js schema.sql ./
COPY lib ./lib
COPY routes ./routes
COPY public ./public
USER node
EXPOSE 3000
CMD ["node", "server.js"]
