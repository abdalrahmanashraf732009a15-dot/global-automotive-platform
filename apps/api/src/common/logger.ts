import pino, { DestinationStream, Logger } from 'pino';
import pinoHttp from 'pino-http';

/** Anything that can carry a secret is removed before a log line is written. */
export const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  'req.body',
  'req.query.token',
  'req.query.signature',
  'req.query.sig',
  '*.password',
  '*.refreshToken',
  '*.accessToken',
  '*.token',
];

export function buildLogger(level: string, stream?: DestinationStream): Logger {
  return pino({ level, redact: { paths: REDACT_PATHS, censor: '[redacted]' } }, stream);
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
