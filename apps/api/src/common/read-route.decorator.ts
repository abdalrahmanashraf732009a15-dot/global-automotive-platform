import { SetMetadata } from '@nestjs/common';

/**
 * Marks a route as a catalogue read, so the rate limiter gives it the read limit
 * (`RATE_LIMIT_READS_PER_MINUTE`, default 600 a minute) instead of the default one.
 *
 * Why a decorator and not a fixed @Throttle number: the limit belongs to the running
 * configuration, so a test or a deployment can set it and see it take effect. A decorator that
 * baked the number in at import time could only be changed by editing code.
 */
export const READ_ROUTE = 'gap:read-route';

/** `@ReadRoute()` on a handler or a controller: this route answers with the read limit. */
export const ReadRoute = (): MethodDecorator & ClassDecorator => SetMetadata(READ_ROUTE, true);
