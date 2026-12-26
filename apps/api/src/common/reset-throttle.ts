import { Inject, Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { APP_CONFIG, AppConfig } from '../config/env';
import { FixedWindowCounter } from './throttle/fixed-window';

/** One hour, not the edge limiter's minute: a reset link is a slower thing than a request. */
const HOUR_MS = 60 * 60 * 1000;

/**
 * The key a rate limit is counted on for one address.
 *
 * This is a **rate-limit key, not anonymisation**: the digest is stable, so the same
 * address lands in the same bucket, and anyone holding a candidate address can compute
 * it. It is here so the counter's memory never holds the address itself; it is not a
 * privacy measure and is not described as one anywhere.
 */
export const emailFingerprint = (email: string): string =>
  createHash('sha256').update(email.trim().toLowerCase()).digest('hex');

/**
 * Two hourly budgets on the password-reset request: one per address, one per client IP.
 *
 * It reuses the edge limiter's counter class with a one-hour window, so the two share
 * one behaviour (fixed window, bounded map, synchronous and I/O-free) and differ only in
 * window and key. Both are always counted, even when the first refuses, so a refusal
 * cannot be used to reset the other budget.
 *
 * A refusal is silent by design: the caller answers exactly what it answers to any other
 * request, because a different answer would say the address exists.
 */
@Injectable()
export class ResetThrottle {
  private readonly perEmail: FixedWindowCounter;
  private readonly perIp: FixedWindowCounter;

  constructor(@Inject(APP_CONFIG) cfg: AppConfig) {
    this.perEmail = new FixedWindowCounter(cfg.passwordReset.perEmailPerHour, HOUR_MS);
    this.perIp = new FixedWindowCounter(cfg.passwordReset.perIpPerHour, HOUR_MS);
  }

  /** True when both budgets still allow this request. Counts the request either way. */
  allow(email: string, ip?: string): boolean {
    const emailAllowed = this.perEmail.hit(emailFingerprint(email)).allowed;
    const ipAllowed = ip ? this.perIp.hit(ip.trim()).allowed : true;
    return emailAllowed && ipAllowed;
  }
}
