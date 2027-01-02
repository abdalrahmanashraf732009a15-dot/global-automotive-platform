import {
  PHASES,
  PREVIEW_FORBIDDEN_VARIABLES,
  PREVIEW_MODE_REQUIREMENTS,
  PUBLIC_MODE_REQUIREMENTS,
  assertPhaseAllowed,
  previewLeakedVariables,
} from './phase';

const LOCAL = 'http://localhost:3000';
const PREVIEW_HOST = 'gap-web-git-feat-preview-team.vercel.app';
const PREVIEW_ORIGIN = `https://${PREVIEW_HOST}`;

const preview = (over: Record<string, unknown> = {}) => ({
  phase: 'preview',
  vercelEnv: 'preview',
  vercelUrl: PREVIEW_HOST,
  webOrigins: [PREVIEW_ORIGIN],
  ...over,
});

describe('phase constants', () => {
  it('names exactly the three phases and the requirement lists', () => {
    expect(PHASES).toEqual(['private', 'preview', 'public']);
    expect(PUBLIC_MODE_REQUIREMENTS.length).toBeGreaterThan(0);
    expect(PUBLIC_MODE_REQUIREMENTS[0]).toContain('GAP_LICENSED_ASSETS_CONFIRMED=true');
    expect(PREVIEW_MODE_REQUIREMENTS.length).toBeGreaterThan(0);
    expect(PREVIEW_MODE_REQUIREMENTS[0]).toContain('VERCEL_ENV=preview');
    expect([...PREVIEW_FORBIDDEN_VARIABLES]).toEqual(['DATABASE_URL', 'JWT_ACCESS_SECRET']);
  });
});

describe('previewLeakedVariables', () => {
  it('is empty when neither production name carries a value', () => {
    expect(previewLeakedVariables({})).toEqual([]);
    expect(previewLeakedVariables({ DATABASE_URL: '', JWT_ACCESS_SECRET: '   ' })).toEqual([]);
    expect(previewLeakedVariables({ PREVIEW_DATABASE_URL: 'postgres://preview/db' })).toEqual([]);
  });

  it('reports each leaked name, in registry order', () => {
    expect(previewLeakedVariables({ DATABASE_URL: 'postgres://prod/db' })).toEqual([
      'DATABASE_URL',
    ]);
    expect(previewLeakedVariables({ JWT_ACCESS_SECRET: 'secret' })).toEqual(['JWT_ACCESS_SECRET']);
    expect(
      previewLeakedVariables({ JWT_ACCESS_SECRET: 'secret', DATABASE_URL: 'postgres://prod/db' }),
    ).toEqual(['DATABASE_URL', 'JWT_ACCESS_SECRET']);
  });
});

describe('assertPhaseAllowed: unknown phase', () => {
  it('refuses a phase it does not know and names all three', () => {
    expect(() => assertPhaseAllowed({ phase: 'staging', webOrigins: [LOCAL] })).toThrow(
      /GAP_PHASE must be one of private, preview or public \(got "staging"\)/,
    );
  });
});

describe('assertPhaseAllowed: private', () => {
  it('defaults to private when the phase is unset or blank', () => {
    expect(assertPhaseAllowed({ webOrigins: [LOCAL] })).toBe('private');
    expect(assertPhaseAllowed({ phase: '', webOrigins: [LOCAL] })).toBe('private');
    expect(assertPhaseAllowed({ phase: '   ', webOrigins: [LOCAL] })).toBe('private');
    expect(assertPhaseAllowed({ phase: ' Private ', webOrigins: [LOCAL] })).toBe('private');
  });

  it('treats every localhost spelling as local and ignores blank origins', () => {
    for (const origin of [
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      'http://[::1]:3000',
      'http://app.localhost:3000',
    ]) {
      expect(assertPhaseAllowed({ webOrigins: [origin] })).toBe('private');
    }
    expect(assertPhaseAllowed({ webOrigins: ['', '   ', LOCAL] })).toBe('private');
    expect(assertPhaseAllowed({ webOrigins: [] })).toBe('private');
  });

  it('refuses a production or unparseable origin', () => {
    expect(() => assertPhaseAllowed({ webOrigins: ['https://example.com'] })).toThrow(
      /refuses a production origin.*https:\/\/example\.com/,
    );
    expect(() => assertPhaseAllowed({ webOrigins: ['not a url'] })).toThrow(
      /refuses a production origin/,
    );
  });

  it('refuses NODE_ENV=production with no explicit phase, whatever its case', () => {
    expect(() => assertPhaseAllowed({ nodeEnv: 'production', webOrigins: [LOCAL] })).toThrow(
      /NODE_ENV=production with no GAP_PHASE/,
    );
    expect(() => assertPhaseAllowed({ nodeEnv: ' Production ', webOrigins: [LOCAL] })).toThrow(
      /NODE_ENV=production with no GAP_PHASE/,
    );
    expect(
      assertPhaseAllowed({ nodeEnv: 'production', phase: 'private', webOrigins: [LOCAL] }),
    ).toBe('private');
    expect(assertPhaseAllowed({ nodeEnv: 'development', webOrigins: [LOCAL] })).toBe('private');
  });

  it('refuses a Vercel production or preview deployment labelled private', () => {
    expect(() =>
      assertPhaseAllowed({ phase: 'private', vercelEnv: 'production', webOrigins: [LOCAL] }),
    ).toThrow(/VERCEL_ENV=production requires GAP_PHASE=public \(got GAP_PHASE=private\)/);
    expect(() =>
      assertPhaseAllowed({ phase: 'private', vercelEnv: 'Preview', webOrigins: [LOCAL] }),
    ).toThrow(/VERCEL_ENV=preview requires GAP_PHASE=preview/);
    expect(
      assertPhaseAllowed({ phase: 'private', vercelEnv: 'development', webOrigins: [LOCAL] }),
    ).toBe('private');
  });
});

describe('assertPhaseAllowed: preview', () => {
  it('accepts its own deployment origin and the branch alias', () => {
    expect(assertPhaseAllowed(preview())).toBe('preview');
    expect(
      assertPhaseAllowed(
        preview({ vercelUrl: 'gap-web-abc123-team.vercel.app', vercelBranchUrl: PREVIEW_HOST }),
      ),
    ).toBe('preview');
    expect(
      assertPhaseAllowed(preview({ vercelUrl: undefined, vercelBranchUrl: PREVIEW_HOST })),
    ).toBe('preview');
  });

  it('normalises Vercel hosts given with a scheme, spaces or trailing slashes', () => {
    expect(assertPhaseAllowed(preview({ vercelUrl: ` https://${PREVIEW_HOST}/// ` }))).toBe(
      'preview',
    );
    expect(
      assertPhaseAllowed(
        preview({ vercelUrl: PREVIEW_HOST, vercelBranchUrl: `https://${PREVIEW_HOST}/` }),
      ),
    ).toBe('preview');
    expect(assertPhaseAllowed(preview({ webOrigins: [`${PREVIEW_ORIGIN}/`] }))).toBe('preview');
    expect(assertPhaseAllowed(preview({ phase: ' Preview ', vercelEnv: 'PREVIEW' }))).toBe(
      'preview',
    );
  });

  it('refuses preview outside a Vercel preview deployment', () => {
    expect(() => assertPhaseAllowed(preview({ vercelEnv: undefined }))).toThrow(
      /requires VERCEL_ENV=preview \(got nothing\)/,
    );
    expect(() => assertPhaseAllowed(preview({ vercelEnv: '  ' }))).toThrow(/got nothing/);
    expect(() => assertPhaseAllowed(preview({ vercelEnv: 'development' }))).toThrow(
      /requires VERCEL_ENV=preview \(got "development"\)/,
    );
    expect(() => assertPhaseAllowed(preview({ vercelEnv: 'production' }))).toThrow(
      /VERCEL_ENV=production requires GAP_PHASE=public/,
    );
  });

  it('refuses when Vercel gives no host to verify the origin against', () => {
    expect(() =>
      assertPhaseAllowed(preview({ vercelUrl: undefined, vercelBranchUrl: undefined })),
    ).toThrow(/needs VERCEL_URL or VERCEL_BRANCH_URL/);
    expect(() => assertPhaseAllowed(preview({ vercelUrl: ' ', vercelBranchUrl: '' }))).toThrow(
      /needs VERCEL_URL or VERCEL_BRANCH_URL/,
    );
  });

  it('requires exactly one origin', () => {
    expect(() => assertPhaseAllowed(preview({ webOrigins: [] }))).toThrow(
      /requires exactly one WEB_ORIGIN \(got 0\)/,
    );
    expect(() =>
      assertPhaseAllowed(preview({ webOrigins: [PREVIEW_ORIGIN, 'https://gap.example'] })),
    ).toThrow(/requires exactly one WEB_ORIGIN \(got 2\)/);
  });

  it('refuses an origin that is not this deployment https origin', () => {
    for (const origin of [
      'https://gap.example',
      `http://${PREVIEW_HOST}`,
      `${PREVIEW_ORIGIN}/ar/cars`,
      'not a url',
    ]) {
      expect(() => assertPhaseAllowed(preview({ webOrigins: [origin] }))).toThrow(
        /must be this deployment's own https preview origin/,
      );
    }
  });

  it('refuses public registration, allows it closed or unstated', () => {
    expect(() => assertPhaseAllowed(preview({ publicRegistrationOpen: true }))).toThrow(
      /refuses public registration/,
    );
    expect(assertPhaseAllowed(preview({ publicRegistrationOpen: false }))).toBe('preview');
    expect(assertPhaseAllowed(preview({ publicRegistrationOpen: undefined }))).toBe('preview');
  });
});

describe('assertPhaseAllowed: public', () => {
  const pub = (over: Record<string, unknown> = {}) => ({
    phase: 'public',
    licensedAssetsConfirmed: 'true',
    webOrigins: ['https://gap.example'],
    ...over,
  });

  it('accepts public mode with the flag and an https domain', () => {
    expect(assertPhaseAllowed(pub())).toBe('public');
    expect(assertPhaseAllowed(pub({ licensedAssetsConfirmed: 'TRUE' }))).toBe('public');
    expect(assertPhaseAllowed(pub({ vercelEnv: 'production' }))).toBe('public');
    expect(
      assertPhaseAllowed(pub({ webOrigins: ['https://gap.example', 'https://www.gap.example'] })),
    ).toBe('public');
    // A localhost origin alongside the real domain does not block public mode.
    expect(assertPhaseAllowed(pub({ webOrigins: ['https://gap.example', LOCAL] }))).toBe('public');
  });

  it('refuses public mode on a preview deployment', () => {
    expect(() =>
      assertPhaseAllowed(pub({ vercelEnv: 'preview', webOrigins: [PREVIEW_ORIGIN] })),
    ).toThrow(/VERCEL_ENV=preview requires GAP_PHASE=preview/);
  });

  it('refuses without the licensed-assets flag, naming what is missing', () => {
    for (const flag of [undefined, '', 'yes', '1']) {
      expect(() => assertPhaseAllowed(pub({ licensedAssetsConfirmed: flag }))).toThrow(
        /public\/commercial mode refused[\s\S]*GAP_LICENSED_ASSETS_CONFIRMED=true/,
      );
    }
  });

  it('refuses public mode serving only localhost or no origin at all', () => {
    expect(() => assertPhaseAllowed(pub({ webOrigins: [LOCAL] }))).toThrow(
      /a real https domain in WEB_ORIGIN/,
    );
    expect(() => assertPhaseAllowed(pub({ webOrigins: [] }))).toThrow(
      /a real https domain in WEB_ORIGIN/,
    );
  });

  it('refuses a plain-http public origin and names it', () => {
    expect(() =>
      assertPhaseAllowed(pub({ webOrigins: ['https://gap.example', 'http://gap.example'] })),
    ).toThrow(/https for every public origin \(these are not https: http:\/\/gap\.example\)/);
  });

  it('refuses an unparseable origin and names it', () => {
    expect(() =>
      assertPhaseAllowed(pub({ webOrigins: ['https://gap.example', 'not a url'] })),
    ).toThrow(/could not be parsed: not a url/);
  });

  it('lists every missing requirement at once', () => {
    let message = '';
    try {
      assertPhaseAllowed({ phase: 'public', webOrigins: ['http://gap.example', 'junk'] });
    } catch (err) {
      message = err instanceof Error ? err.message : String(err);
    }
    expect(message).toContain('GAP_LICENSED_ASSETS_CONFIRMED=true');
    expect(message).toContain('https for every public origin');
    expect(message).toContain('could not be parsed: junk');
  });
});
