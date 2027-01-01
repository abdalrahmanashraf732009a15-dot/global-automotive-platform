import { Models3dService } from './3d.service';

describe('Models3dService archived models', () => {
  it.each(['in_review', 'published', 'draft'])(
    'archived is terminal: %s is refused',
    async (status) => {
      const client = {
        query: jest.fn(async () => ({
          rows: [{ status: 'archived', license_id: 'lic-1', poly_count: 1000 }],
        })),
      };
      const admin = {
        transaction: jest.fn(async (fn: (c: unknown) => Promise<unknown>) => fn(client)),
        audit: jest.fn(async () => undefined),
      };
      const svc = new Models3dService({} as never, admin as never);
      await expect(
        svc.setStatus('model-1', { status } as never, { id: 'admin-1' } as never),
      ).rejects.toMatchObject({ response: { code: 'INVALID_TRANSITION' } });
      expect(client.query).toHaveBeenCalledTimes(1);
    },
  );
});
