# syntax=docker/dockerfile:1
FROM node:22-alpine

WORKDIR /app

# Ensure /app is owned by node before npm ci so node_modules/.vite is writable at runtime
RUN chown node:node /app

USER node

# Install dependencies first for Docker layer caching
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci

# Copy remaining frontend source
COPY --chown=node:node . .

EXPOSE 5173

CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--port", "5173"]
