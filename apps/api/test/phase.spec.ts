import { assertPhaseAllowed, PHASES } from '../src/config/phase';

const LOCAL = 'http://localhost:3000';

describe('assertPhaseAllowed', () => {
  it('defaults to the private phase when GAP_PHASE is unset or blank', () => {
    expect(PHASES).toEqual(['private', 'public']);
    expect(assertPhaseAllowed({ webOrigins: [LOCAL] })).toBe('private');
    expect(assertPhaseAllowed({ phase: '   ', webOrigins: [LOCAL] })).toBe('private');
  });

  it('refuses a phase it does not know', () => {
    expect(() => assertPhaseAllowed({ phase: 'staging', webOrigins: [LOCAL] })).toThrow(
      /GAP_PHASE must be one of private or public \(got "staging"\)/,
    );
  });

  it('treats every localhost spelling as local', () => {
    for (const origin of [
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      'http://[::1]:3000',
      'http://app.localhost:3000',
    ]) {
      expect(assertPhaseAllowed({ webOrigins: [origin] })).toBe('private');
    }
  });

  it('ignores blank origins instead of refusing them', () => {
    expect(assertPhaseAllowed({ webOrigins: ['', '   ', LOCAL] })).toBe('private');
  });

  it('refuses a production origin in the private phase', () => {
    expect(() => assertPhaseAllowed({ webOrigins: ['https://example.com'] })).toThrow(
      /refuses a production origin/,
    );
  });

  it('refuses an origin it cannot parse in the private phase', () => {
    expect(() => assertPhaseAllowed({ webOrigins: ['not a url'] })).toThrow(
      /refuses a production origin/,
    );
  });

  it('refuses NODE_ENV=production with no explicit phase', () => {
    expect(() => assertPhaseAllowed({ nodeEnv: 'production', webOrigins: [LOCAL] })).toThrow(
      /NODE_ENV=production with no GAP_PHASE/,
    );
  });

  it('allows NODE_ENV=production once the phase is stated as private', () => {
    expect(
      assertPhaseAllowed({ nodeEnv: 'production', phase: 'private', webOrigins: [LOCAL] }),
    ).toBe('private');
  });

  it('accepts public mode once the flag is set and every origin is https', () => {
    expect(
      assertPhaseAllowed({
        phase: 'public',
        licensedAssetsConfirmed: 'TRUE',
        webOrigins: ['https://gap.example'],
      }),
    ).toBe('public');
  });

  it('refuses public mode without the licensed-assets flag', () => {
    const run = (): unknown =>
      assertPhaseAllowed({ phase: 'public', webOrigins: ['https://gap.example'] });
    expect(run).toThrow(/public\/commercial mode refused/);
    expect(run).toThrow(/GAP_LICENSED_ASSETS_CONFIRMED=true/);
  });

  it('refuses public mode that would serve only localhost', () => {
    expect(() =>
      assertPhaseAllowed({
        phase: 'public',
        licensedAssetsConfirmed: 'true',
        webOrigins: [LOCAL],
      }),
    ).toThrow(/a real https domain/);
  });

  it('refuses public mode with a plain-http origin', () => {
    expect(() =>
      assertPhaseAllowed({
        phase: 'public',
        licensedAssetsConfirmed: 'true',
        webOrigins: ['http://gap.example'],
      }),
    ).toThrow(/https for every public origin/);
  });

  it('refuses public mode with an origin it cannot parse', () => {
    expect(() =>
      assertPhaseAllowed({
        phase: 'public',
        licensedAssetsConfirmed: 'true',
        webOrigins: ['https://gap.example', 'not a url'],
      }),
    ).toThrow(/could not be parsed: not a url/);
  });
});
