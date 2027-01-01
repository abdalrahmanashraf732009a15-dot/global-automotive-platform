import {
  PHASES,
  PREVIEW_FORBIDDEN_VARIABLES,
  assertPhaseAllowed,
  previewLeakedVariables,
} from '../src/config/phase';

const LOCAL = 'http://localhost:3000';
const PREVIEW_HOST = 'gap-web-git-feat-preview-team.vercel.app';
const PREVIEW_ORIGIN = `https://${PREVIEW_HOST}`;

/** One preview deployment, as Vercel describes it. */
const preview = (over: Record<string, unknown> = {}) => ({
  phase: 'preview',
  vercelEnv: 'preview',
  vercelUrl: PREVIEW_HOST,
  webOrigins: [PREVIEW_ORIGIN],
  ...over,
});

describe('assertPhaseAllowed: the three phases', () => {
  it('knows exactly three phases', () => {
    expect(PHASES).toEqual(['private', 'preview', 'public']);
  });

  it('refuses a phase it does not know, and names all three', () => {
    expect(() => assertPhaseAllowed({ phase: 'staging', webOrigins: [LOCAL] })).toThrow(
      /GAP_PHASE must be one of private, preview or public \(got "staging"\)/,
    );
  });
});

describe('assertPhaseAllowed: private (the internal demo, unchanged)', () => {
  it('defaults to private when GAP_PHASE is unset or blank', () => {
    expect(assertPhaseAllowed({ webOrigins: [LOCAL] })).toBe('private');
    expect(assertPhaseAllowed({ phase: '   ', webOrigins: [LOCAL] })).toBe('private');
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

  it('refuses a production origin, preview deployment or not', () => {
    expect(() => assertPhaseAllowed({ webOrigins: ['https://example.com'] })).toThrow(
      /refuses a production origin/,
    );
    expect(() =>
      assertPhaseAllowed({ webOrigins: [PREVIEW_ORIGIN], vercelEnv: 'preview' }),
    ).toThrow(/VERCEL_ENV=preview requires GAP_PHASE=preview/);
    expect(() =>
      assertPhaseAllowed({ phase: 'private', webOrigins: [LOCAL], vercelEnv: 'preview' }),
    ).toThrow(/VERCEL_ENV=preview requires GAP_PHASE=preview/);
  });

  it('refuses an origin it cannot parse', () => {
    expect(() => assertPhaseAllowed({ webOrigins: ['not a url'] })).toThrow(
      /refuses a production origin/,
    );
  });

  it('refuses NODE_ENV=production with no explicit phase', () => {
    expect(() => assertPhaseAllowed({ nodeEnv: 'production', webOrigins: [LOCAL] })).toThrow(
      /NODE_ENV=production with no GAP_PHASE/,
    );
  });

  it('refuses a Vercel production deployment in private phase', () => {
    expect(() =>
      assertPhaseAllowed({
        nodeEnv: 'production',
        phase: 'private',
        vercelEnv: 'production',
        webOrigins: [LOCAL],
      }),
    ).toThrow(/VERCEL_ENV=production requires GAP_PHASE=public/);
  });

  it('allows NODE_ENV=production once the phase is stated as private', () => {
    expect(
      assertPhaseAllowed({ nodeEnv: 'production', phase: 'private', webOrigins: [LOCAL] }),
    ).toBe('private');
  });
});

describe('assertPhaseAllowed: preview (the restricted third mode)', () => {
  it('accepts a Vercel preview deployment on its own origin', () => {
    expect(assertPhaseAllowed(preview())).toBe('preview');
  });

  it('accepts the branch alias host as well as the deployment host', () => {
    expect(
      assertPhaseAllowed(
        preview({
          vercelUrl: 'gap-web-abc123-team.vercel.app',
          vercelBranchUrl: PREVIEW_HOST,
        }),
      ),
    ).toBe('preview');
  });

  it('refuses preview on a production deployment', () => {
    expect(() => assertPhaseAllowed(preview({ vercelEnv: 'production' }))).toThrow(
      /VERCEL_ENV=production requires GAP_PHASE=public/,
    );
  });

  it('reads deployment declarations case-insensitively, like surface flags', () => {
    /* `VERCEL_ENV=Preview` used to open review surfaces (flags lowercase)
       while skipping preview isolation (this gate compared literally). */
    expect(assertPhaseAllowed(preview({ phase: ' Preview ', vercelEnv: 'PREVIEW' }))).toBe(
      'preview',
    );
    expect(() =>
      assertPhaseAllowed({ phase: 'private', webOrigins: [LOCAL], vercelEnv: 'Preview' }),
    ).toThrow(/VERCEL_ENV=preview requires GAP_PHASE=preview/);
    expect(() =>
      assertPhaseAllowed({ phase: 'private', webOrigins: [LOCAL], vercelEnv: 'Production' }),
    ).toThrow(/VERCEL_ENV=production requires GAP_PHASE=public/);
  });

  it('refuses preview with no VERCEL_ENV at all', () => {
    expect(() => assertPhaseAllowed(preview({ vercelEnv: undefined }))).toThrow(
      /VERCEL_ENV=preview \(got nothing\)/,
    );
  });

  it('refuses a WEB_ORIGIN that is not this deployment host', () => {
    expect(() => assertPhaseAllowed(preview({ webOrigins: ['https://gap.example'] }))).toThrow(
      /must be this deployment's own https preview origin/,
    );
  });

  it('refuses a plain-http origin', () => {
    expect(() => assertPhaseAllowed(preview({ webOrigins: [`http://${PREVIEW_HOST}`] }))).toThrow(
      /must be this deployment's own https preview origin/,
    );
  });

  it('refuses an origin with a path', () => {
    expect(() =>
      assertPhaseAllowed(preview({ webOrigins: [`${PREVIEW_ORIGIN}/ar/cars`] })),
    ).toThrow(/must be this deployment's own https preview origin/);
  });

  it('refuses a list of origins', () => {
    expect(() =>
      assertPhaseAllowed(preview({ webOrigins: [PREVIEW_ORIGIN, 'https://gap.example'] })),
    ).toThrow(/requires exactly one WEB_ORIGIN \(got 2\)/);
  });

  it('refuses when Vercel gives it no host to check against', () => {
    expect(() =>
      assertPhaseAllowed(preview({ vercelUrl: undefined, vercelBranchUrl: undefined })),
    ).toThrow(/needs VERCEL_URL or VERCEL_BRANCH_URL/);
  });

  it('refuses public registration', () => {
    expect(() => assertPhaseAllowed(preview({ publicRegistrationOpen: true }))).toThrow(
      /refuses public registration/,
    );
    expect(assertPhaseAllowed(preview({ publicRegistrationOpen: false }))).toBe('preview');
  });
});

describe('assertPhaseAllowed: public (unchanged rules, plus the preview refusal)', () => {
  it('accepts public mode once the flag is set and every origin is https', () => {
    expect(
      assertPhaseAllowed({
        phase: 'public',
        licensedAssetsConfirmed: 'TRUE',
        webOrigins: ['https://gap.example'],
      }),
    ).toBe('public');
  });

  it('refuses public mode on a preview deployment', () => {
    expect(() =>
      assertPhaseAllowed({
        phase: 'public',
        licensedAssetsConfirmed: 'true',
        vercelEnv: 'preview',
        webOrigins: [PREVIEW_ORIGIN],
      }),
    ).toThrow(/VERCEL_ENV=preview requires GAP_PHASE=preview/);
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

describe('previewLeakedVariables (the preview cannot read production values)', () => {
  it('names the two production variables', () => {
    expect([...PREVIEW_FORBIDDEN_VARIABLES]).toEqual(['DATABASE_URL', 'JWT_ACCESS_SECRET']);
  });

  it('is empty for a clean preview environment', () => {
    expect(
      previewLeakedVariables({ PREVIEW_DATABASE_URL: 'x', PREVIEW_JWT_ACCESS_SECRET: 'y' }),
    ).toEqual([]);
    expect(previewLeakedVariables({ DATABASE_URL: '', JWT_ACCESS_SECRET: '   ' })).toEqual([]);
  });

  it('reports whichever production names are present', () => {
    expect(previewLeakedVariables({ DATABASE_URL: 'postgres://x' })).toEqual(['DATABASE_URL']);
    expect(previewLeakedVariables({ JWT_ACCESS_SECRET: 'x' })).toEqual(['JWT_ACCESS_SECRET']);
    expect(previewLeakedVariables({ DATABASE_URL: 'x', JWT_ACCESS_SECRET: 'y' })).toEqual([
      'DATABASE_URL',
      'JWT_ACCESS_SECRET',
    ]);
  });
});
