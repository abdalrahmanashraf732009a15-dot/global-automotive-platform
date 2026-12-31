import { publicRegistrationOpen, requireSurfaceOpen, surfaceOpen } from './surface-flags';

describe('surface flags (branch review, production closed)', () => {
  it('are closed by default and for any value other than open', () => {
    expect(surfaceOpen('account', {})).toBe(false);
    expect(surfaceOpen('garage', { VISION_GARAGE: 'closed' })).toBe(false);
    expect(surfaceOpen('communityViewer', { VISION_COMMUNITY_VIEWER: 'true' })).toBe(false);
  });

  it('open only where the deployment explicitly opens them', () => {
    expect(surfaceOpen('account', { VISION_ACCOUNT: 'open' })).toBe(true);
    expect(
      surfaceOpen('communityViewer', { VERCEL_ENV: 'preview', VISION_COMMUNITY_VIEWER: 'open' }),
    ).toBe(true);
    expect(surfaceOpen('garage', { VISION_ACCOUNT: 'open' })).toBe(false);
  });

  it('are hard-closed in production whatever the variables say', () => {
    const open = { VISION_ACCOUNT: 'open', VISION_GARAGE: 'open', VISION_COMMUNITY_VIEWER: 'open' };
    expect(surfaceOpen('account', { ...open, VERCEL_ENV: 'production' })).toBe(false);
    expect(surfaceOpen('garage', { ...open, GAP_PHASE: 'public' })).toBe(false);
    expect(surfaceOpen('communityViewer', { ...open, VERCEL_ENV: 'production' })).toBe(false);
  });

  it('refuse with a named code while closed', () => {
    expect(() => requireSurfaceOpen('garage', {})).toThrow(
      expect.objectContaining({ response: expect.objectContaining({ code: 'FEATURE_CLOSED' }) }),
    );
    expect(() => requireSurfaceOpen('garage', { VISION_GARAGE: 'open' })).not.toThrow();
  });
});

describe('public registration production lock', () => {
  it('opens only explicitly outside production', () => {
    expect(publicRegistrationOpen({})).toBe(false);
    expect(publicRegistrationOpen({ PUBLIC_REGISTRATION: 'open' })).toBe(true);
    expect(publicRegistrationOpen({ PUBLIC_REGISTRATION: 'open', VERCEL_ENV: 'preview' })).toBe(
      true,
    );
  });

  it('is hard-closed in production whatever the variable says', () => {
    expect(publicRegistrationOpen({ PUBLIC_REGISTRATION: 'open', VERCEL_ENV: 'production' })).toBe(
      false,
    );
    expect(publicRegistrationOpen({ PUBLIC_REGISTRATION: 'open', GAP_PHASE: 'public' })).toBe(
      false,
    );
    expect(
      publicRegistrationOpen({ PUBLIC_REGISTRATION: 'open', VERCEL_ENV: ' Production ' }),
    ).toBe(false);
  });
});
