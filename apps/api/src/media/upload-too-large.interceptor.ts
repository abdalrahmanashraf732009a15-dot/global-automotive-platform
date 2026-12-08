import {
  CallHandler,
  ExecutionContext,
  Inject,
  Injectable,
  NestInterceptor,
  PayloadTooLargeException,
} from '@nestjs/common';
import { Observable, catchError, throwError } from 'rxjs';
import { APP_CONFIG, AppConfig } from '../config/env';

/** Turns the multipart parser's "File too large" into the API's own FILE_TOO_LARGE answer that
 *  names the limit in bytes (MEDIA_MAX_BYTES), so a caller can show a clear message. The parser
 *  has already stopped reading the part by the time this runs. Listed before the file
 *  interceptor on the route, so it wraps it. */
@Injectable()
export class UploadTooLargeInterceptor implements NestInterceptor {
  constructor(@Inject(APP_CONFIG) private readonly cfg: AppConfig) {}

  intercept(_ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      catchError((err: unknown) =>
        throwError(() =>
          err instanceof PayloadTooLargeException
            ? new PayloadTooLargeException({
                code: 'FILE_TOO_LARGE',
                message: `A file is larger than the ${this.cfg.mediaMaxBytes} byte limit (${Math.floor(this.cfg.mediaMaxBytes / 1048576)} MB at the default)`,
                details: [`maxBytes=${this.cfg.mediaMaxBytes}`],
              })
            : err,
        ),
      ),
    );
  }
}
