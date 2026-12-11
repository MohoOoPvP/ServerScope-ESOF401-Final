'use strict';

const { createStore } = require('./store');
const { createMetrics } = require('./metrics');
const { createLogger } = require('./logger');
const { version } = require('../package.json');

// GET /servers?delay=ms is a demo knob that makes a request slow on purpose,
// so slow responses show up on the dashboard. Capped to keep it harmless.
const MAX_DEMO_DELAY_MS = 3000;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Routes that Prometheus / Docker call all the time: logged at debug level only.
const QUIET_ROUTES = new Set(['/metrics', '/health']);

function createApp({ logger = createLogger(), store = createStore(), metrics = createMetrics() } = {}) {
  const startedAt = Date.now();

  // Decides the response. Sets ctx.route first, so metrics and logs
  // still know the route if something throws.
  async function handle(req, url, ctx) {
    const parts = url.pathname.split('/').filter(Boolean);
    const method = req.method;

    if (method === 'GET' && url.pathname === '/health') {
      ctx.route = '/health';
      return {
        status: 200,
        body: {
          status: 'ok',
          service: 'serverscope',
          version,
          uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
        },
      };
    }

    if (method === 'GET' && url.pathname === '/metrics') {
      ctx.route = '/metrics';
      return { status: 200, type: 'text/plain; version=0.0.4; charset=utf-8', body: metrics.render(store.list()) };
    }

    if (parts[0] === 'servers' && parts.length === 1 && method === 'GET') {
      ctx.route = '/servers';
      const delay = Math.min(Number(url.searchParams.get('delay')) || 0, MAX_DEMO_DELAY_MS);
      if (delay > 0) await sleep(delay);
      const region = url.searchParams.get('region');
      return { status: 200, body: { servers: store.list(region) } };
    }

    if (parts[0] === 'servers' && parts.length === 2 && method === 'GET') {
      ctx.route = '/servers/:id';
      const server = store.get(parts[1]);
      if (!server) return { status: 404, body: { error: `server '${parts[1]}' not found` } };
      return { status: 200, body: server };
    }

    if (parts[0] === 'servers' && parts.length === 3 && parts[2] === 'join' && method === 'POST') {
      ctx.route = '/servers/:id/join';
      const id = parts[1];
      await sleep(10 + Math.random() * 60); // pretend to talk to the game server
      const { result, server } = store.join(id); // throws for the faulty server

      if (result === 'not_found') return { status: 404, body: { error: `server '${id}' not found` } };
      if (result === 'full') {
        logger.warn('server is full', { server: id, players: server.players, maxPlayers: server.maxPlayers });
        return { status: 409, body: { error: `server '${id}' is full` } };
      }
      if (result === 'unavailable') {
        logger.warn('server is not accepting players', { server: id, serverStatus: server.status });
        return { status: 409, body: { error: `server '${id}' is ${server.status}` } };
      }
      logger.info('player joined server', { server: id, players: server.players, maxPlayers: server.maxPlayers });
      return { status: 200, body: { joined: true, server } };
    }

    ctx.route = 'not_found';
    return { status: 404, body: { error: 'route not found' } };
  }

  return async function requestHandler(req, res) {
    const start = process.hrtime.bigint();
    const url = new URL(req.url, 'http://localhost');
    const ctx = { route: 'not_found' };
    let response;

    try {
      response = await handle(req, url, ctx);
    } catch (err) {
      ctx.error = err.message;
      response = { status: 500, body: { error: 'internal server error' } };
    }

    const isJson = response.type === undefined;
    res.writeHead(response.status, { 'Content-Type': response.type || 'application/json' });
    res.end(isJson ? JSON.stringify(response.body) : response.body);

    const seconds = Number(process.hrtime.bigint() - start) / 1e9;
    metrics.observe(req.method, ctx.route, response.status, seconds);

    const fields = {
      method: req.method,
      path: url.pathname,
      route: ctx.route,
      status: response.status,
      durationMs: Math.round(seconds * 1000),
    };
    if (response.status >= 500) {
      logger.error('request failed', { ...fields, error: ctx.error });
    } else if (response.status >= 400) {
      logger.warn('request rejected', { ...fields, reason: response.body.error });
    } else if (QUIET_ROUTES.has(ctx.route)) {
      logger.debug('request completed', fields);
    } else {
      logger.info('request completed', fields);
    }
  };
}

module.exports = { createApp };
