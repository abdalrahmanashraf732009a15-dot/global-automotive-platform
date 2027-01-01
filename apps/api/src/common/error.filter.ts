import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ErrorTracker } from '../monitoring/error-tracker';
import { routeLabel } from '../monitoring/metrics.middleware';
import { scrubStack } from '../monitoring/pii';
import { currentTrace } from '../monitoring/trace-context';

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
  /* One code for every refusal, whichever layer produced it: the edge limiter and the
     per-client throttler must not be told apart by a client that only wants to back off. */
  429: 'RATE_LIMIT_EXCEEDED',
};

/**
 * One error shape everywhere: { statusCode, code, message, requestId, timestamp }.
 *
 * A 5xx is also handed to the error tracker, with the request and trace ids
 * that are already in the response, so the report and the log line it belongs
 * to can be found from either side. A 4xx is not: a rejected request is the
 * API working, and reporting those would bury the ones that are not.
 */
@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly log = new Logger('ErrorFilter');

  constructor(private readonly tracker?: ErrorTracker) {}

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
        else if (o.errors !== undefined) details = o.errors;
      }
    } else {
      this.log.error(scrubStack(exception instanceof Error ? exception.stack : String(exception)));
    }

    if (statusCode >= 500) {
      this.tracker?.capture(exception, {
        source: exception instanceof HttpException ? 'http_5xx' : 'unhandled',
        requestId: req.id,
        trace: currentTrace(),
        method: req.method,
        route: routeLabel(req),
        statusCode,
      });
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
