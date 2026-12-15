import type { Request, Response } from 'express';

export interface RejectBody {
  statusCode: number;
  code: string;
  message: string;
  requestId: string;
  timestamp: string;
}

/**
 * The same JSON error shape ErrorFilter produces, for rejections raised in middleware:
 * those run before Nest routing, so the filter never sees them. Keeping one shape means
 * a client parses a 403 from the CORS allowlist exactly like a 403 from a controller.
 */
export function rejectJson(
  req: Request,
  res: Response,
  status: number,
  code: string,
  message: string,
): void {
  if (res.headersSent) return;
  const body: RejectBody = {
    statusCode: status,
    code,
    message,
    requestId: (req as Request & { id?: string }).id ?? 'unknown',
    timestamp: new Date().toISOString(),
  };
  res.status(status).json(body);
}
