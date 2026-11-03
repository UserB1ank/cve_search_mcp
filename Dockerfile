FROM node:22-slim

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY bin ./bin
COPY src ./src

EXPOSE 8000

USER node

CMD ["node", "bin/cve-search-mcp.js", "--transport", "sse", "--port", "8000", "--host", "0.0.0.0"]
