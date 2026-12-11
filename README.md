# ServerScope

A small **game server status API** in Node.js, built for the ESOF401 final assignment
*"From Code to Production: Package, Deploy and Observe a Small Application"*.

The app itself is small on purpose. The project is about running it the way real software runs:

| Phase | Tool | Where |
|---|---|---|
| Packaging | **Docker** (Engine + Compose) | `Dockerfile`, `docker-compose.yml` |
| Deployment (CI/CD) | **GitHub Actions** | `.github/workflows/ci.yml` |
| Monitoring | **Prometheus + Grafana** | `monitoring/` |
| Logging (bonus) | **Grafana Loki** (+ Grafana Alloy as the log shipper) | `logging/` |

![Architecture](docs/architecture.png)

## Endpoints

| Method | Path | What it does |
|---|---|---|
| GET | `/health` | App status, version and uptime |
| GET | `/servers` | List game servers. `?region=eu` filters. `?delay=1500` makes the request slow on purpose (demo) |
| GET | `/servers/:id` | One server, or 404 |
| POST | `/servers/:id/join` | Join a server. 409 if it is full or in maintenance. `broken-1` always fails with 500 (demo) |
| GET | `/metrics` | Prometheus metrics |

Every request writes one **JSON log line** to stdout with `level` = `info`, `warn` or `error`, for example:

```json
{"time":"2026-12-11T12:00:00.000Z","level":"error","msg":"request failed","service":"serverscope","student":"Name-Surname-ID","method":"POST","path":"/servers/broken-1/join","route":"/servers/:id/join","status":500,"durationMs":42,"error":"database connection lost while joining 'broken-1'"}
```

## Run everything with Docker (recommended)

Needs [Docker Desktop](https://www.docker.com/products/docker-desktop/).

```bash
cp .env.example .env          # then put your name/ID and a Grafana password in .env
docker compose up -d --build
```

| Service | URL |
|---|---|
| ServerScope API | http://localhost:3000/health |
| Prometheus | http://localhost:9090 (Status -> Targets shows `serverscope` UP) |
| Grafana | http://localhost:3001 (user `admin`, password from `.env`) -> Dashboards -> ServerScope |
| Alloy (log pipeline) | http://localhost:12345 |

In GitHub Codespaces, open the **Ports** tab and click the globe icon next to 3000, 3001 or 9090 instead of `localhost`.

Generate demo traffic (normal requests plus some 404/409/500 errors and slow requests):

```bash
node scripts/traffic.js http://localhost:3000 50
```

Stop everything: `docker compose down` (add `-v` to also delete the Prometheus/Grafana data).

## Run without Docker

Needs Node.js 20 or newer. There are no npm dependencies.

```bash
npm run build   # syntax check
npm test        # automated tests (node:test)
npm start       # http://localhost:3000
```

## CI/CD pipeline

`.github/workflows/ci.yml` runs on every push to `main`, on pull requests, and by hand (Actions -> CI -> Run workflow):

1. **build** - syntax-checks every source file and loads the modules
2. **test** - runs `npm test`
3. **package** - builds the Docker image, starts it and checks `/health`, then (on `main`) pushes it to
   `ghcr.io/<owner>/serverscope-esof401-final:latest` and `:<commit-sha>`

No secrets are stored in the repo: the registry login uses the built-in `GITHUB_TOKEN`, and the Grafana password comes from `.env`.

## Monitoring

- `monitoring/prometheus/prometheus.yml` - scrapes `app:3000/metrics` every 15 s
- `monitoring/prometheus/alert-rules.yml` - alerts: app down, 5xx error rate > 10 %, p95 response time > 1 s
- `monitoring/grafana/provisioning/` - adds the Prometheus data source and loads the dashboard on startup
- `monitoring/grafana/dashboards/serverscope.json` - panels: app up, requests/s, error rate, players online,
  request count by route, p95 response time by route, responses by status code, players per server

Metrics exposed by the app:

| Metric | Type | Meaning |
|---|---|---|
| `serverscope_http_requests_total{method,route,status}` | counter | Requests handled |
| `serverscope_http_request_duration_seconds{route}` | histogram | Response time |
| `serverscope_players_online{server,region}` | gauge | Players on each game server |
| `serverscope_server_online{server,region}` | gauge | 1 = online, 0 = maintenance |
| `serverscope_process_heap_bytes` | gauge | Memory in use |

## Logging (bonus)

- `logging/alloy/config.alloy` - Alloy finds the `app` container through the Docker socket, reads its stdout,
  parses each JSON line and turns the `level` field into a label, then pushes to Loki
- `logging/loki/loki-config.yml` - single-node Loki storing logs on its own volume

Search the logs in Grafana -> **Explore** -> data source **Loki**:

```logql
{job="serverscope"}                                   # all app logs
{job="serverscope", level="error"}                    # only errors (filter by level)
{job="serverscope"} |= "broken-1"                     # text search
{job="serverscope"} | json | status >= 400            # filter on a JSON field
```

## Project structure

```
src/            app code (server, routes, store, metrics, logger)
test/           automated tests
scripts/        build check and traffic generator
monitoring/     Prometheus and Grafana configuration
logging/        Loki and Alloy configuration (bonus)
docs/           architecture diagram
.github/        CI/CD pipeline
Dockerfile
docker-compose.yml
```
