'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { createApp } = require('../src/app');
const { createLogger } = require('../src/logger');

// Silent logger so test output stays clean.
const lines = [];
const logger = createLogger({ level: 'debug', stream: { write: (line) => lines.push(JSON.parse(line)) } });

let server;
let base;

before(async () => {
  server = http.createServer(createApp({ logger }));
  await new Promise((resolve) => server.listen(0, resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => new Promise((resolve) => server.close(resolve)));

test('GET /health returns ok', async () => {
  const res = await fetch(`${base}/health`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, 'ok');
  assert.equal(body.service, 'serverscope');
});

test('GET /servers lists servers and filters by region', async () => {
  const all = await (await fetch(`${base}/servers`)).json();
  assert.ok(all.servers.length >= 4);
  assert.ok(all.servers.every((s) => !('faulty' in s)), 'internal fields are hidden');

  const eu = await (await fetch(`${base}/servers?region=eu`)).json();
  assert.ok(eu.servers.length > 0);
  assert.ok(eu.servers.every((s) => s.region === 'eu'));
});

test('GET /servers/:id returns one server or 404', async () => {
  const ok = await fetch(`${base}/servers/eu-1`);
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).id, 'eu-1');

  const missing = await fetch(`${base}/servers/nope`);
  assert.equal(missing.status, 404);
});

test('POST /servers/:id/join adds a player', async () => {
  const before = (await (await fetch(`${base}/servers/us-1`)).json()).players;
  const res = await fetch(`${base}/servers/us-1/join`, { method: 'POST' });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).server.players, before + 1);
});

test('joining a full or closed server returns 409', async () => {
  assert.equal((await fetch(`${base}/servers/eu-2/join`, { method: 'POST' })).status, 409);
  assert.equal((await fetch(`${base}/servers/asia-1/join`, { method: 'POST' })).status, 409);
});

test('an internal failure returns 500 and writes an error log', async () => {
  const res = await fetch(`${base}/servers/broken-1/join`, { method: 'POST' });
  assert.equal(res.status, 500);
  const errorLog = lines.find((l) => l.level === 'error' && l.route === '/servers/:id/join');
  assert.ok(errorLog, 'an error log line was written');
  assert.match(errorLog.error, /database connection lost/);
});

test('GET /metrics exposes Prometheus metrics', async () => {
  const res = await fetch(`${base}/metrics`);
  assert.equal(res.status, 200);
  const text = await res.text();
  assert.match(text, /# TYPE serverscope_http_requests_total counter/);
  assert.match(text, /serverscope_http_requests_total\{method="GET",route="\/health",status="200"\} \d+/);
  assert.match(text, /serverscope_http_request_duration_seconds_bucket\{route="\/servers",le="\+Inf"\} \d+/);
  assert.match(text, /serverscope_players_online\{server="eu-1",region="eu"\} \d+/);
});
