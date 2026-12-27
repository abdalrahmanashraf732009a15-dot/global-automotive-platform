import pino, { DestinationStream, Logger } from 'pino';
import pinoHttp from 'pino-http';
import { currentTrace } from '../monitoring/trace-context';

/** Anything that can carry a secret is removed before a log line is written. */
export const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-api-key"]',
  'req.headers["x-forwarded-for"]',
  'res.headers["set-cookie"]',
  'req.body',
  'req.query.token',
  'req.query.signature',
  'req.query.sig',
  '*.password',
  '*.email',
  '*.phone',
  '*.refreshToken',
  '*.accessToken',
  '*.token',
];

/**
 * Every line carries the request and trace identity of the work that wrote it,
 * so one request can be followed across its log lines, its error report and
 * the response header the client was given. Outside a request the store is
 * empty and the line is written without ids, which is what a boot line is.
 */
export function traceMixin(): Record<string, string> {
  const trace = currentTrace();
  if (!trace) return {};
  return { requestId: trace.requestId, traceId: trace.traceId, spanId: trace.spanId };
}

/**
 * A logger for one level. A missing level is `info`, not an error: pino refuses `undefined`
 * with "default level:undefined must be included in custom levels", and a config that lost
 * its level would then stop the process - or, worse, stop whatever built a logger - instead
 * of logging at the level the platform logs at by default. A caller that wants silence asks
 * for 'silent' explicitly.
 */
export function buildLogger(level: string, stream?: DestinationStream): Logger {
  return pino(
    {
      level: level || 'info',
      redact: { paths: REDACT_PATHS, censor: '[redacted]' },
      mixin: traceMixin,
    },
    stream,
  );
}

/** Removes the query string, so a signed URL never reaches a log line. */
export function stripQuery(url: string | undefined): string {
  return (url ?? '').split('?')[0];
}

export function httpLogger(logger: Logger) {
  return pinoHttp({
    logger,
    genReqId: (req) => (req as unknown as { id: string }).id,
    serializers: {
      req: (req: {
        id: string;
        method: string;
        url: string;
        headers: Record<string, unknown>;
      }) => ({
        id: req.id,
        method: req.method,
        url: stripQuery(req.url),
        headers: { authorization: req.headers.authorization, cookie: req.headers.cookie },
      }),
      res: (res: { statusCode: number; getHeaders?: () => Record<string, unknown> }) => ({
        statusCode: res.statusCode,
        headers: { 'set-cookie': res.getHeaders?.()['set-cookie'] },
      }),
    },
  });
}
