import {
  DEFAULT_SWEEP_MS,
  MIN_SWEEP_MS,
  PartsExpiryScheduler,
  sweepIntervalMs,
} from './parts-expiry.scheduler';
import type { PartsMarketplaceService } from './parts-marketplace.service';

const fakeMarketplace = (expireStale: jest.Mock) =>
  ({ expireStale }) as unknown as PartsMarketplaceService;

describe('sweepIntervalMs', () => {
  it('defaults to hourly and floors small values', () => {
    expect(sweepIntervalMs({})).toBe(DEFAULT_SWEEP_MS);
    expect(sweepIntervalMs({ PARTS_EXPIRY_SWEEP_MS: '1000' })).toBe(MIN_SWEEP_MS);
    expect(sweepIntervalMs({ PARTS_EXPIRY_SWEEP_MS: '900000' })).toBe(900_000);
    expect(sweepIntervalMs({ PARTS_EXPIRY_SWEEP_MS: 'junk' })).toBe(DEFAULT_SWEEP_MS);
  });

  it('can be disabled explicitly', () => {
    expect(sweepIntervalMs({ PARTS_EXPIRY_SWEEP_ENABLED: 'false' })).toBeNull();
    expect(sweepIntervalMs({ PARTS_EXPIRY_SWEEP_ENABLED: ' FALSE ' })).toBeNull();
  });
});

describe('PartsExpiryScheduler', () => {
  afterEach(() => {
    delete process.env.PARTS_EXPIRY_SWEEP_ENABLED;
    jest.useRealTimers();
  });

  it('sweeps at startup, then on the interval, and stops on destroy', async () => {
    jest.useFakeTimers();
    process.env.PARTS_EXPIRY_SWEEP_MS = String(MIN_SWEEP_MS);
    const expireStale = jest.fn().mockResolvedValue({ expired: 2 });
    const scheduler = new PartsExpiryScheduler(fakeMarketplace(expireStale));
    scheduler.onModuleInit();
    expect(expireStale).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(MIN_SWEEP_MS * 2);
    expect(expireStale).toHaveBeenCalledTimes(3);
    scheduler.onModuleDestroy();
    await jest.advanceTimersByTimeAsync(MIN_SWEEP_MS * 2);
    expect(expireStale).toHaveBeenCalledTimes(3);
    delete process.env.PARTS_EXPIRY_SWEEP_MS;
  });

  it('does not sweep when disabled', () => {
    process.env.PARTS_EXPIRY_SWEEP_ENABLED = 'false';
    const expireStale = jest.fn().mockResolvedValue({ expired: 0 });
    const scheduler = new PartsExpiryScheduler(fakeMarketplace(expireStale));
    scheduler.onModuleInit();
    expect(expireStale).not.toHaveBeenCalled();
    scheduler.onModuleDestroy();
  });

  it('never overlaps sweeps and never throws on a database failure', async () => {
    let release!: (v: { expired: number }) => void;
    const expireStale = jest
      .fn()
      .mockImplementationOnce(() => new Promise((resolve) => (release = resolve)))
      .mockRejectedValueOnce(new Error('db down'));
    const scheduler = new PartsExpiryScheduler(fakeMarketplace(expireStale));
    const first = scheduler.sweep();
    await expect(scheduler.sweep()).resolves.toBe(0);
    release({ expired: 3 });
    await expect(first).resolves.toBe(3);
    await expect(scheduler.sweep()).resolves.toBe(0);
    expect(expireStale).toHaveBeenCalledTimes(2);
  });
});
