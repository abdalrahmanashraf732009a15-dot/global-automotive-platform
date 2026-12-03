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
  429: 'RATE_LIMITED',
};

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
      this.log.error(exception instanceof Error ? exception.stack : String(exception));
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
