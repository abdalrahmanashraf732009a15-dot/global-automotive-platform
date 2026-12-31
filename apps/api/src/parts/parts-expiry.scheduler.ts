import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PartsMarketplaceService } from './parts-marketplace.service';

/**
 * The 30-day expiry sweep, scheduled inside the API process.
 *
 * Search/detail/dealer reads already hide a published offer the moment
 * `expires_at` passes (`expires_at > now()` in SQL), so a late sweep never
 * shows a dead offer to a buyer. The sweep is what moves the stored status
 * to `expired`, which is what the dealer's own list and the review flow read:
 * an expired offer can only come back through review, never by confirming
 * availability on a stale row.
 *
 * No queue or cron dependency: one interval per process, an immediate run at
 * boot (a deploy must not wait an hour to retire offers that died while the
 * API was down), an overlap guard, and `unref()` so the timer never keeps a
 * shutting-down process alive. The UPDATE is idempotent, so several API
 * instances sweeping at once retire each offer exactly once between them.
 *
 * Tuning (environment):
 * - `PARTS_EXPIRY_SWEEP_MS`: interval in ms. Default 1 hour, floor 60s.
 * - `PARTS_EXPIRY_SWEEP_ENABLED=false`: disable (tests, one-off scripts).
 */
export const DEFAULT_SWEEP_MS = 60 * 60 * 1000;
export const MIN_SWEEP_MS = 60 * 1000;

export function sweepIntervalMs(env: NodeJS.ProcessEnv = process.env): number | null {
  if ((env.PARTS_EXPIRY_SWEEP_ENABLED ?? '').trim().toLowerCase() === 'false') return null;
  const raw = Number(env.PARTS_EXPIRY_SWEEP_MS);
  if (!Number.isFinite(raw) || raw <= 0) return DEFAULT_SWEEP_MS;
  return Math.max(MIN_SWEEP_MS, Math.floor(raw));
}

@Injectable()
export class PartsExpiryScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PartsExpiryScheduler.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(private readonly marketplace: PartsMarketplaceService) {}

  onModuleInit(): void {
    const interval = sweepIntervalMs();
    if (interval === null) {
      this.logger.log('parts expiry sweep disabled by PARTS_EXPIRY_SWEEP_ENABLED=false');
      return;
    }
    void this.sweep('startup');
    this.timer = setInterval(() => void this.sweep('interval'), interval);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** One sweep. Never throws: a failed sweep is logged and retried next tick. */
  async sweep(reason: 'startup' | 'interval' | 'manual' = 'manual'): Promise<number> {
    if (this.running) return 0;
    this.running = true;
    try {
      const { expired } = await this.marketplace.expireStale();
      if (expired > 0) this.logger.log(`expired ${expired} part offer(s) (${reason} sweep)`);
      return expired;
    } catch (error) {
      this.logger.error(
        `parts expiry sweep failed (${reason}): ${error instanceof Error ? error.message : String(error)}`,
      );
      return 0;
    } finally {
      this.running = false;
    }
  }
}
