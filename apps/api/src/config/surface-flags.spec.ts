import {
  isDeclaredReviewDeployment,
  openApiDocsShouldMount,
  publicRegistrationOpen,
  requireSurfaceOpen,
  surfaceGuard,
  surfaceOpen,
} from './surface-flags';

describe('surface flags (expanded launch, storage production-closed)', () => {
  it('are closed by default and for any value other than open', () => {
    expect(surfaceOpen('account', {})).toBe(false);
    expect(surfaceOpen('garage', { VISION_GARAGE: 'closed' })).toBe(false);
    expect(surfaceOpen('communityViewer', { VISION_COMMUNITY_VIEWER: 'true' })).toBe(false);
    expect(surfaceOpen('communityPhotoUpload', {})).toBe(false);
    expect(surfaceOpen('partPhotoUpload', {})).toBe(false);
    expect(surfaceOpen('adminMediaUpload', {})).toBe(false);
    expect(surfaceOpen('communityPhotoUpload', { VISION_COMMUNITY_PHOTO_UPLOAD: 'true' })).toBe(
      false,
    );
  });

  it('open only where the deployment explicitly opens them', () => {
    expect(surfaceOpen('account', { VISION_ACCOUNT: 'open' })).toBe(true);
    expect(
      surfaceOpen('communityViewer', { VERCEL_ENV: 'preview', VISION_COMMUNITY_VIEWER: 'open' }),
    ).toBe(true);
    expect(
      surfaceOpen('communityPhotoUpload', {
        VERCEL_ENV: 'preview',
        VISION_COMMUNITY_PHOTO_UPLOAD: 'open',
      }),
    ).toBe(true);
    expect(surfaceOpen('garage', { VISION_ACCOUNT: 'open' })).toBe(false);
    /* Opening the viewer never opens photo upload. */
    expect(surfaceOpen('communityPhotoUpload', { VISION_COMMUNITY_VIEWER: 'open' })).toBe(false);
  });

  it('open recognised production only for launchable surfaces; storage stays hard-closed', () => {
    const open = {
      VISION_ACCOUNT: 'open',
      VISION_GARAGE: 'open',
      VISION_COMMUNITY_VIEWER: 'open',
      VISION_COMMUNITY_PHOTO_UPLOAD: 'open',
      VISION_PART_PHOTO_UPLOAD: 'open',
      VISION_ADMIN_MEDIA_UPLOAD: 'open',
    };
    expect(surfaceOpen('account', { ...open, VERCEL_ENV: 'production' })).toBe(true);
    expect(surfaceOpen('garage', { ...open, GAP_PHASE: 'public' })).toBe(true);
    expect(
      surfaceOpen('communityViewer', { ...open, VERCEL_ENV: 'production', GAP_PHASE: 'public' }),
    ).toBe(true);
    expect(
      surfaceOpen('account', { ...open, VERCEL_ENV: 'production', GAP_PHASE: 'preview' }),
    ).toBe(false);
    expect(surfaceOpen('garage', { ...open, VERCEL_ENV: 'preview', GAP_PHASE: 'public' })).toBe(
      false,
    );
    expect(surfaceOpen('communityViewer', { ...open, NODE_ENV: 'production' })).toBe(false);
    /* Storage decision: no variable adopts temporary local disk as
       production storage for community photos. */
    expect(surfaceOpen('communityPhotoUpload', { ...open, VERCEL_ENV: 'production' })).toBe(false);
    expect(surfaceOpen('communityPhotoUpload', { ...open, GAP_PHASE: 'public' })).toBe(false);
    expect(surfaceOpen('communityPhotoUpload', { ...open, NODE_ENV: 'production' })).toBe(false);
    expect(surfaceOpen('partPhotoUpload', { ...open, VERCEL_ENV: 'production' })).toBe(false);
    expect(surfaceOpen('partPhotoUpload', { ...open, GAP_PHASE: 'public' })).toBe(false);
    expect(surfaceOpen('partPhotoUpload', { ...open, NODE_ENV: 'production' })).toBe(false);
    expect(surfaceOpen('adminMediaUpload', { ...open, VERCEL_ENV: 'production' })).toBe(false);
    expect(surfaceOpen('adminMediaUpload', { ...open, GAP_PHASE: 'public' })).toBe(false);
    expect(surfaceOpen('adminMediaUpload', { ...open, NODE_ENV: 'production' })).toBe(false);
    /* An undeclared production runtime is production too: a copied variable
       must not open a surface there. A declared preview/private review
       deployment stays reviewable. */
    expect(surfaceOpen('garage', { ...open, NODE_ENV: 'production' })).toBe(false);
    expect(surfaceOpen('garage', { ...open, NODE_ENV: 'production', VERCEL_ENV: 'preview' })).toBe(
      true,
    );
    expect(surfaceOpen('garage', { ...open, NODE_ENV: 'production', GAP_PHASE: 'private' })).toBe(
      true,
    );
    /* VERCEL_ENV=development is not a review declaration: copied into a
       production runtime it must not unlock surfaces or registration. */
    expect(
      surfaceOpen('garage', { ...open, NODE_ENV: 'production', VERCEL_ENV: 'development' }),
    ).toBe(false);
    expect(
      publicRegistrationOpen({
        PUBLIC_REGISTRATION: 'open',
        NODE_ENV: 'production',
        VERCEL_ENV: 'development',
      }),
    ).toBe(false);
    expect(isDeclaredReviewDeployment({ VERCEL_ENV: 'development' })).toBe(false);
    /* Unknown declarations fail closed instead of impersonating preview. */
    expect(
      surfaceOpen('garage', { ...open, NODE_ENV: 'production', VERCEL_ENV: 'prodution' }),
    ).toBe(false);
    expect(surfaceOpen('garage', { ...open, GAP_PHASE: 'staging' })).toBe(false);
    expect(isDeclaredReviewDeployment({ VERCEL_ENV: 'preview' })).toBe(true);
    expect(isDeclaredReviewDeployment({ GAP_PHASE: 'private' })).toBe(true);
    expect(isDeclaredReviewDeployment({ VERCEL_ENV: 'prodution' })).toBe(false);
    expect(openApiDocsShouldMount('off', {})).toBe(true);
    expect(openApiDocsShouldMount('off', { VERCEL_ENV: 'preview' })).toBe(false);
    expect(openApiDocsShouldMount('off', { GAP_PHASE: 'private' })).toBe(false);
    expect(openApiDocsShouldMount('public', { VERCEL_ENV: 'preview' })).toBe(true);
    expect(openApiDocsShouldMount('off', { VERCEL_ENV: 'production' })).toBe(false);
    expect(openApiDocsShouldMount('public', { VERCEL_ENV: 'production' })).toBe(false);
  });

  it('refuse with a named code while closed', () => {
    expect(() => requireSurfaceOpen('garage', {})).toThrow(
      expect.objectContaining({ response: expect.objectContaining({ code: 'FEATURE_CLOSED' }) }),
    );
    expect(() => requireSurfaceOpen('garage', { VISION_GARAGE: 'open' })).not.toThrow();
    expect(() =>
      requireSurfaceOpen('communityPhotoUpload', {
        VISION_COMMUNITY_PHOTO_UPLOAD: 'open',
        VERCEL_ENV: 'production',
      }),
    ).toThrow(
      expect.objectContaining({ response: expect.objectContaining({ code: 'FEATURE_CLOSED' }) }),
    );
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
    expect(publicRegistrationOpen({ PUBLIC_REGISTRATION: 'open', NODE_ENV: 'production' })).toBe(
      false,
    );
  });

  it('guard form refuses before interceptors when closed, passes when open', () => {
    const Guard = surfaceGuard('partPhotoUpload');
    const prev = process.env.VISION_PART_PHOTO_UPLOAD;
    try {
      delete process.env.VISION_PART_PHOTO_UPLOAD;
      expect(() => new Guard().canActivate()).toThrow(
        expect.objectContaining({ response: expect.objectContaining({ code: 'FEATURE_CLOSED' }) }),
      );
      process.env.VISION_PART_PHOTO_UPLOAD = 'open';
      expect(new Guard().canActivate()).toBe(true);
    } finally {
      if (prev === undefined) delete process.env.VISION_PART_PHOTO_UPLOAD;
      else process.env.VISION_PART_PHOTO_UPLOAD = prev;
    }
  });
});
