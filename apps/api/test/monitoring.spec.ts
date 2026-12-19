import { INestApplication } from '@nestjs/common';
import { mkdirSync } from 'node:fs';
import request from 'supertest';
import { LogCapture, createApp, testConfig, v1 } from './helpers';

/**
 * WP25: monitoring and alerting.
 *
 * These assert the three things an operator relies on: the health route reports
 * what it observed, the scrape is real Prometheus text built from the traffic
 * that actually went through this process, and every log line carries the
 * request and trace ids of the request that wrote it without carrying personal
 * data.
 */
describe('monitoring endpoints', () => {
  let app: INestApplication;
  const logs = new LogCapture();

  beforeAll(async () => {
    // The media check is a real write probe, so the directory the config names
    // has to exist: in a deployment that is the mount, here it is a temp path.
    mkdirSync(testConfig().mediaDir, { recursive: true });
    app = await createApp({}, logs);
  });
  afterAll(async () => {
    await app.close();
  });

  it('GET /health answers with the state of each dependency', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);
    expect(res.body).toMatchObject({ status: 'ok', database: 'up', build: 'test-sha' });
    expect(Date.parse(res.body.timestamp)).not.toBeNaN();
    const checks = res.body.checks as Array<{ name: string; status: string; durationMs: number }>;
    expect(checks.map((c) => c.name).sort()).toEqual([
      'database',
      'media_storage',
      'migrations',
      'redis',
    ]);
    expect(checks.find((c) => c.name === 'database')?.status).toBe('up');
    // The scratch database is migrated by the test setup, so the count this
    // build ships and the count the database reports have to agree.
    const migrations = (
      res.body.checks as Array<{ name: string; status: string; detail: string }>
    ).find((c) => c.name === 'migrations')!;
    expect(migrations.status).toBe('up');
    const [, applied, expected] = /^migrations: (\d+) applied, (\d+) expected$/.exec(
      migrations.detail,
    ) as RegExpExecArray;
    expect(Number(applied)).toBe(Number(expected));
    // No REDIS_URL in the test config: reported, not failed.
    expect(checks.find((c) => c.name === 'redis')?.status).toBe('skipped');
    for (const check of checks) expect(typeof check.durationMs).toBe('number');
  });

  it('GET /health/live answers without touching a dependency', async () => {
    const res = await request(app.getHttpServer()).get('/health/live').expect(200);
    expect(res.body).toMatchObject({ status: 'ok' });
    expect(res.body.uptimeSeconds).toBeGreaterThanOrEqual(0);
  });

  it('GET /metrics is Prometheus text built from the requests that were served', async () => {
    await request(app.getHttpServer()).get('/health').expect(200);
    await request(app.getHttpServer()).get(v1('/nope')).expect(404);
    const res = await request(app.getHttpServer()).get('/metrics').expect(200);
    expect(res.headers['content-type']).toContain('text/plain');
    expect(res.headers['content-type']).toContain('version=0.0.4');
    expect(res.headers['cache-control']).toBe('no-store');
    const body = res.text;
    expect(body).toContain('# TYPE http_requests_total counter');
    expect(body).toContain('http_requests_total{method="GET",route="/health",status="200"}');
    // A request that matched no route is labelled as such, never by its URL.
    expect(body).toContain('http_requests_total{method="GET",route="unmatched",status="404"}');
    expect(body).toContain('# TYPE http_request_duration_seconds histogram');
    expect(body).toContain('http_request_duration_seconds_count{method="GET",route="/health"}');
    expect(body).toContain('health_check_status{check="database"} 1');
    expect(body).toContain('db_pool_connections{state="total"}');
    expect(body).toContain('process_uptime_seconds');
    expect(body).toContain('app_info{build="test-sha"');
    // A scrape never carries personal data or a secret.
    expect(body).not.toMatch(/@example\.com|Bearer |password/i);
  });

  it('joins an incoming trace and answers with a traceparent', async () => {
    const traceId = '4bf92f3577b34da6a3ce929d0e0e4736';
    const parentSpan = '00f067aa0ba902b7';
    const res = await request(app.getHttpServer())
      .get('/health')
      .set('traceparent', `00-${traceId}-${parentSpan}-01`)
      .set('X-Request-Id', 'trace-test-1')
      .expect(200);
    expect(res.headers.traceparent).toMatch(new RegExp(`^00-${traceId}-[0-9a-f]{16}-01$`));
    expect(res.headers.traceparent).not.toBe(`00-${traceId}-${parentSpan}-01`);
    expect(res.headers['x-request-id']).toBe('trace-test-1');
  });

  it('writes JSON log lines with the request and trace ids and no personal data', async () => {
    // /health takes no query DTO, so both values reach the logger's request
    // line and the assertions below are about the logger, not about validation.
    await request(app.getHttpServer())
      .get('/health')
      .query({ email: 'ali@example.com', token: 'secret-token-value' })
      .set('X-Request-Id', 'log-test-1')
      .set('traceparent', '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01')
      .expect(200);
    const text = logs.text();
    const lines = text
      .split('\n')
      .filter((line) => line.includes('"requestId":"log-test-1"'))
      .map((line) => JSON.parse(line) as Record<string, unknown>);
    expect(lines.length).toBeGreaterThan(0);
    const httpLine = lines.find((line) => (line.req as { url?: string } | undefined)?.url);
    expect(httpLine).toBeDefined();
    expect(httpLine?.traceId).toBe('4bf92f3577b34da6a3ce929d0e0e4736');
    expect(httpLine?.spanId).toMatch(/^[0-9a-f]{16}$/);
    expect(String((httpLine?.req as { url: string }).url)).toBe('/health');
    expect(text).not.toContain('ali@example.com');
    expect(text).not.toContain('secret-token-value');
  });
});

describe('monitoring when the database is unreachable', () => {
  let app: INestApplication;
  const logs = new LogCapture();

  beforeAll(async () => {
    // Port 1 on loopback: nothing listens there, so the pool refuses immediately.
    app = await createApp({ databaseUrl: 'postgresql://gap:x@127.0.0.1:1/gap_dev' }, logs);
  });
  afterAll(async () => {
    await app.close();
  });

  it('answers 503 in the documented error shape and says which check failed', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(503);
    expect(res.body).toMatchObject({ statusCode: 503, code: 'DATABASE_DOWN' });
    expect(res.body.requestId).toMatch(/^[0-9A-Z]{26}$/);
    const scrape = await request(app.getHttpServer()).get('/metrics').expect(200);
    expect(scrape.text).toContain('health_check_status{check="database"} 0');
    expect(scrape.text).toContain('health_checks_total{check="database",status="down"} 1');
  });

  it('reports the 503 to the error tracker as a structured event', async () => {
    await request(app.getHttpServer()).get('/health').expect(503);
    const event = logs
      .text()
      .split('\n')
      .filter((line) => line.includes('"event"'))
      .map((line) => JSON.parse(line) as { event?: { tags?: Record<string, string> } })
      .find((line) => line.event?.tags?.source === 'http_5xx');
    expect(event).toBeDefined();
    expect(event?.event?.tags).toMatchObject({ route: '/health', status_code: '503' });
    expect(event?.event?.tags?.trace_id).toMatch(/^[0-9a-f]{32}$/);
  });
});
