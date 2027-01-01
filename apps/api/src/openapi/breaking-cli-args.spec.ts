import { parseBaseArgument } from './breaking-cli-args';

/**
 * The CI invocation once doubled the `--` separator
 * (`pnpm --filter @gap/api openapi:breaking -- --base "$OPENAPI_BASE"`),
 * pnpm forwarded it literally, and the breaking check exited 2 before
 * comparing anything — taking the whole API test job down with it. These
 * cases pin every accepted form and every fail-closed rejection.
 */
describe('parseBaseArgument', () => {
  it('accepts the canonical pnpm form', () => {
    expect(parseBaseArgument(['--base', 'origin/main'])).toBe('origin/main');
  });

  it('accepts a forwarded bare -- separator (the old CI/docs form)', () => {
    expect(parseBaseArgument(['--', '--base', '5548aac'])).toBe('5548aac');
  });

  it('accepts --base=<ref>, with or without the separator', () => {
    expect(parseBaseArgument(['--base=origin/main'])).toBe('origin/main');
    expect(parseBaseArgument(['--', '--base=origin/main'])).toBe('origin/main');
  });

  it('rejects a missing or empty ref', () => {
    expect(parseBaseArgument([])).toBeNull();
    expect(parseBaseArgument(['--'])).toBeNull();
    expect(parseBaseArgument(['--base'])).toBeNull();
    expect(parseBaseArgument(['--base', ''])).toBeNull();
    expect(parseBaseArgument(['--base='])).toBeNull();
  });

  it('rejects a flag-like ref, unknown flags, duplicates, and extra arguments', () => {
    expect(parseBaseArgument(['--base', '--force'])).toBeNull();
    expect(parseBaseArgument(['--base=-x'])).toBeNull();
    expect(parseBaseArgument(['--unknown', 'origin/main'])).toBeNull();
    expect(parseBaseArgument(['--base', 'a', '--base', 'b'])).toBeNull();
    expect(parseBaseArgument(['--base', 'a', 'extra'])).toBeNull();
    expect(parseBaseArgument(['origin/main'])).toBeNull();
  });
});
