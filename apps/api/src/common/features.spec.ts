import { FEATURE_DEFAULTS, features } from './features';

/**
 * The feature flags that hide the store and the dealer directory (order 060 WP57).
 * A flag is read from the environment on every call, so a deployment turns a surface
 * on without a different build, and a value that is neither "true" nor "false" falls
 * back to the order's default instead of switching a hidden surface on by accident.
 */

const KEYS = [
  'FEATURE_STORE',
  'FEATURE_DEALERS',
  'FEATURE_WORKSHOPS',
  'FEATURE_CONTACT',
  'NODE_ENV',
  'VERCEL_ENV',
  'GAP_PHASE',
] as const;

describe('features', () => {
  const saved: Record<string, string | undefined> = {};
  beforeAll(() => {
    for (const key of KEYS) saved[key] = process.env[key];
  });
  afterAll(() => {
    for (const key of KEYS) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  });
  afterEach(() => {
    for (const key of KEYS) delete process.env[key];
  });

  it('defaults to the order: store off, dealers off, service centres and contact on', () => {
    expect(features()).toEqual({
      store: false,
      dealers: false,
      workshops: true,
      contact: true,
    });
    expect(FEATURE_DEFAULTS).toEqual(features());
  });

  it('reads "true" and "false", whatever their case or surrounding spaces', () => {
    process.env.FEATURE_STORE = 'true';
    process.env.FEATURE_DEALERS = ' FALSE ';
    expect(features().store).toBe(true);
    expect(features().dealers).toBe(false);
  });

  it('keeps the default for an unset or empty flag', () => {
    process.env.FEATURE_WORKSHOPS = '';
    expect(features().workshops).toBe(true);
    delete process.env.FEATURE_STORE;
    expect(features().store).toBe(false);
  });

  it('never switches a hidden surface on from a value it does not understand', () => {
    process.env.FEATURE_STORE = 'yes';
    process.env.FEATURE_DEALERS = '1';
    expect(features().store).toBe(false);
    expect(features().dealers).toBe(false);
    process.env.FEATURE_CONTACT = 'nope';
    // A flag whose default is on stays on: the fallback is the default, not "off".
    expect(features().contact).toBe(true);
  });

  it('hard-closes store and dealers in production even when variables say true', () => {
    process.env.FEATURE_STORE = 'true';
    process.env.FEATURE_DEALERS = 'true';
    process.env.NODE_ENV = 'production';
    expect(features().store).toBe(false);
    expect(features().dealers).toBe(false);
  });
});
