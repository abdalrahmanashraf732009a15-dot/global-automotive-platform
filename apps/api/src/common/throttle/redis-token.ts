/** DI token for the shared rate-limit Redis client (null when REDIS_URL is unset). */
export const RATE_LIMIT_REDIS = Symbol('RATE_LIMIT_REDIS');
