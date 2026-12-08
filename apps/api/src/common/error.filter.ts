import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

export interface ErrorBody {
  statusCode: number;
  code: string;
  message: string;
  requestId: string;
  timestamp: string;
  details?: unknown;
}

const DEFAULT_CODES: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'FILE_TOO_LARGE',
  415: 'UNSUPPORTED_MEDIA_TYPE',
  429: 'RATE_LIMITED',
};

const CLIENT_MESSAGES: Record<number, string> = {
  413: 'Request body is too large',
  415: 'Unsupported media type',
};

/**
 * body-parser and multer raise plain errors that carry an HTTP status instead of Nest
 * HttpExceptions. A 1 MB JSON body arrived as an unhandled PayloadTooLargeError, was
 * answered with 500 Internal server error, and was written to the error log: a client
 * mistake recorded as a server fault, which is exactly what hides a real failure from
 * monitoring. Anything in the 4xx range is now answered with its own status and a stable
 * code and is not logged at error level. Only 5xx reaches the error log.
 */
function clientStatusOf(exception: unknown): number | null {
  if (typeof exception !== 'object' || exception === null) return null;
  const e = exception as { status?: unknown; statusCode?: unknown };
  const raw =
    typeof e.status === 'number'
      ? e.status
      : typeof e.statusCode === 'number'
        ? e.statusCode
        : null;
  if (raw === null || raw < 400 || raw > 499) return null;
  return raw;
}

/** One error shape everywhere: { statusCode, code, message, requestId, timestamp }. */
@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly log = new Logger('ErrorFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const res = http.getResponse<Response>();
    const req = http.getRequest<Request & { id?: string }>();
    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_ERROR';
    let message = 'Internal server error';
    let details: unknown;

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const r = exception.getResponse();
      code = DEFAULT_CODES[statusCode] ?? 'ERROR';
      message = exception.message;
      if (typeof r === 'object' && r !== null) {
        const o = r as Record<string, unknown>;
        if (typeof o.code === 'string') code = o.code;
        if (typeof o.message === 'string') message = o.message;
        else if (Array.isArray(o.message)) {
          message = 'Validation failed';
          code = 'VALIDATION_FAILED';
          details = o.message;
        }
        if (o.details !== undefined) details = o.details;
      }
    } else {
      const clientStatus = clientStatusOf(exception);
      if (clientStatus !== null) {
        statusCode = clientStatus;
        code = DEFAULT_CODES[clientStatus] ?? 'CLIENT_ERROR';
        message = CLIENT_MESSAGES[clientStatus] ?? 'Request could not be processed';
      } else {
        this.log.error(exception instanceof Error ? exception.stack : String(exception));
      }
    }

    const body: ErrorBody = {
      statusCode,
      code,
      message,
      requestId: req.id ?? 'unknown',
      timestamp: new Date().toISOString(),
      ...(details !== undefined ? { details } : {}),
    };
    res.status(statusCode).json(body);
  }
}
