# syntax=docker/dockerfile:1
FROM node:22-alpine

WORKDIR /app

# Install dependencies first for Docker layer caching
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci

# Copy remaining frontend source
COPY --chown=node:node . .

USER node

EXPOSE 5173

CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--port", "5173"]
