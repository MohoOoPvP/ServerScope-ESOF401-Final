'use strict';

// Prometheus metrics written by hand in the Prometheus text format
// (no extra library, so every line can be explained).
// Prometheus scrapes GET /metrics every 15 seconds.

const BUCKETS = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5];

function createMetrics() {
  const requests = new Map(); // "method|route|status" -> count
  const durations = new Map(); // route -> { buckets[], sum, count }
  const startTime = Math.floor(Date.now() / 1000);

  function observe(method, route, status, seconds) {
    const key = `${method}|${route}|${status}`;
    requests.set(key, (requests.get(key) || 0) + 1);

    let h = durations.get(route);
    if (!h) {
      h = { buckets: BUCKETS.map(() => 0), sum: 0, count: 0 };
      durations.set(route, h);
    }
    BUCKETS.forEach((le, i) => {
      if (seconds <= le) h.buckets[i] += 1;
    });
    h.sum += seconds;
    h.count += 1;
  }

  function render(servers = []) {
    const out = [];

    out.push('# HELP serverscope_http_requests_total Total HTTP requests by method, route and status code.');
    out.push('# TYPE serverscope_http_requests_total counter');
    for (const [key, value] of requests) {
      const [method, route, status] = key.split('|');
      out.push(`serverscope_http_requests_total{method="${method}",route="${route}",status="${status}"} ${value}`);
    }

    out.push('# HELP serverscope_http_request_duration_seconds HTTP response time in seconds.');
    out.push('# TYPE serverscope_http_request_duration_seconds histogram');
    for (const [route, h] of durations) {
      BUCKETS.forEach((le, i) => {
        out.push(`serverscope_http_request_duration_seconds_bucket{route="${route}",le="${le}"} ${h.buckets[i]}`);
      });
      out.push(`serverscope_http_request_duration_seconds_bucket{route="${route}",le="+Inf"} ${h.count}`);
      out.push(`serverscope_http_request_duration_seconds_sum{route="${route}"} ${h.sum}`);
      out.push(`serverscope_http_request_duration_seconds_count{route="${route}"} ${h.count}`);
    }

    out.push('# HELP serverscope_players_online Players currently on each game server.');
    out.push('# TYPE serverscope_players_online gauge');
    for (const s of servers) {
      out.push(`serverscope_players_online{server="${s.id}",region="${s.region}"} ${s.players}`);
    }

    out.push('# HELP serverscope_server_online 1 if the game server is online, 0 otherwise.');
    out.push('# TYPE serverscope_server_online gauge');
    for (const s of servers) {
      out.push(`serverscope_server_online{server="${s.id}",region="${s.region}"} ${s.status === 'online' ? 1 : 0}`);
    }

    out.push('# HELP serverscope_process_heap_bytes Node.js heap memory in use.');
    out.push('# TYPE serverscope_process_heap_bytes gauge');
    out.push(`serverscope_process_heap_bytes ${process.memoryUsage().heapUsed}`);

    out.push('# HELP serverscope_process_start_time_seconds Start time of the process (unix seconds).');
    out.push('# TYPE serverscope_process_start_time_seconds gauge');
    out.push(`serverscope_process_start_time_seconds ${startTime}`);

    return out.join('\n') + '\n';
  }

  return { observe, render };
}

module.exports = { createMetrics, BUCKETS };
