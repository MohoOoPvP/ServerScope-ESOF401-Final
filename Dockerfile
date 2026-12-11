# Small official Node.js image (Alpine Linux keeps it light).
FROM node:24-alpine

# Links the image to the GitHub repo, so the pipeline may push it to ghcr.io.
LABEL org.opencontainers.image.source="https://github.com/MohoOoPvP/ServerScope-ESOF401-Final"
LABEL org.opencontainers.image.description="ServerScope - game server status API (ESOF401)"

ENV NODE_ENV=production
WORKDIR /app

# The app has no npm dependencies, so only the source is copied.
COPY package.json ./
COPY src ./src

# Do not run as root inside the container.
USER node

EXPOSE 3000

# Docker marks the container "unhealthy" if /health stops answering.
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://localhost:3000/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "src/server.js"]
