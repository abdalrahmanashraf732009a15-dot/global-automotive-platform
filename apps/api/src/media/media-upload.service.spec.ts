import { BadRequestException } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import {
  ALLOWED_LICENSE_TYPES,
  MODELS_3D_LICENSE_TYPES,
  MediaUploadService,
  UploadInput,
  isAllowedLicenseType,
} from './media-upload.service';

/** The policy the whole repo shares: the API lists may not drift from it. */
const policy = JSON.parse(
  readFileSync(join(__dirname, '../../../../tools/licenses/license-policy-2d.json'), 'utf8'),
) as { scopes: { media: string[] }; refused: string[] };
const policy3d = JSON.parse(
  readFileSync(join(__dirname, '../../../../tools/licenses/license-policy-3d.json'), 'utf8'),
) as { scopes: { models3d: string[] }; refused: string[] };

/** Any attempt to reach the database. Reaching it means the licence check let the upload through. */
const DB_TOUCHED = 'database touched before the licence check';

function service(): MediaUploadService {
  const db = {
    pool: {
      connect: () => {
        throw new Error(DB_TOUCHED);
      },
    },
  };
  const cfg = { mediaMaxBytes: 10_000_000 };
  const storage = {};
  // The three constructor arguments are the service's collaborators; this spec only
  // exercises the checks that run before any of them is used.
  return new MediaUploadService(db as never, cfg as never, storage as never);
}

async function input(licenseType: string): Promise<UploadInput> {
  const png = await sharp({
    create: { width: 4, height: 4, channels: 3, background: { r: 10, g: 20, b: 30 } },
  })
    .png()
    .toBuffer();
  return {
    image: png,
    evidence: Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n'),
    vehicleConfigurationId: '00000000-0000-0000-0000-000000000001',
    viewType: 'exterior',
    license: {
      licenseType,
      sourceUrl: 'https://example.test/licence',
      sourceName: 'Example licence',
      commercialUseAllowed: true,
    },
    actorUserId: '00000000-0000-0000-0000-000000000002',
  };
}

describe('upload licence policy (Order 018)', () => {
  it('accepts exactly the media allow-list in tools/licenses/license-policy-2d.json', () => {
    expect([...ALLOWED_LICENSE_TYPES]).toEqual(policy.scopes.media);
  });

  it('does not accept any licence type the policy refuses', () => {
    for (const refused of policy.refused) {
      expect(ALLOWED_LICENSE_TYPES as readonly string[]).not.toContain(refused);
    }
  });

  it('accepts exactly the 3D allow-list for a 3D licence (order 068 §4)', () => {
    expect([...MODELS_3D_LICENSE_TYPES]).toEqual(policy3d.scopes.models3d);
    // The two halves differ on ShareAlike and on nothing else that matters here.
    expect(isAllowedLicenseType('CC-BY-SA-4.0', '2d')).toBe(false);
    expect(isAllowedLicenseType('CC-BY-SA-4.0', '3d')).toBe(true);
    expect(isAllowedLicenseType('CC-BY-NC-4.0', '3d')).toBe(false);
    // The scope defaults to 2d, so an existing caller keeps the 2D rule.
    expect(isAllowedLicenseType('CC-BY-SA-4.0')).toBe(false);
  });

  it('refuses CC-BY-SA-4.0 before the image is read or the database is touched', async () => {
    const err = await service()
      .upload(await input('CC-BY-SA-4.0'))
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(BadRequestException);
    expect((err as BadRequestException).getResponse()).toMatchObject({
      code: 'UNKNOWN_LICENSE_TYPE',
    });
    // the message names the allow-list, so an operator knows what to record instead
    expect((err as BadRequestException).getResponse()).toMatchObject({
      message: expect.stringContaining('CC-BY-4.0'),
    });
  });

  it.each(['CC-BY-SA-4.0', 'CC-BY-NC-4.0', 'CC-BY-ND-4.0', 'CC-BY-NC-SA-4.0', 'CC-BY-NC-ND-4.0'])(
    'refuses %s',
    async (licenseType) => {
      await expect(service().upload(await input(licenseType))).rejects.toThrow(BadRequestException);
    },
  );

  it('accepts PUBLIC-DOMAIN as its own type, not as CC0', async () => {
    // Order 022 item 3: the endpoint must not fold a public-domain record into CC0-1.0.
    expect(ALLOWED_LICENSE_TYPES as readonly string[]).toContain('PUBLIC-DOMAIN');
    expect(ALLOWED_LICENSE_TYPES as readonly string[]).toContain('CC0-1.0');
    await expect(service().upload(await input('PUBLIC-DOMAIN'))).rejects.toThrow(DB_TOUCHED);
    await expect(service().upload(await input('public domain'))).rejects.toThrow(DB_TOUCHED);
  });

  it.each([...ALLOWED_LICENSE_TYPES])('lets %s past the licence check', async (licenseType) => {
    // Getting past the check means the upload reaches the database, which is where the
    // stubbed collaborator throws. Any other error would mean the licence was refused.
    await expect(service().upload(await input(licenseType))).rejects.toThrow(DB_TOUCHED);
  });
});
