'use strict';

const http = require('node:http');
const { createApp } = require('./app');
const { createLogger } = require('./logger');

const logger = createLogger();
const port = Number(process.env.PORT) || 3000;

const server = http.createServer(createApp({ logger }));

server.listen(port, () => {
  logger.info('ServerScope started', { port, nodeVersion: process.version });
});

// Docker sends SIGTERM on "docker compose down": finish open requests, then exit.
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    logger.info('shutting down', { signal });
    server.close(() => process.exit(0));
  });
}
