import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { BulkApproveDto } from './dto/bulk-approve.dto';

describe('BulkApproveDto reason', () => {
  const ids = ['11111111-1111-4111-8111-111111111111'];

  it('refuses a spaces-only reason, like single approval does', async () => {
    const dto = plainToInstance(BulkApproveDto, { ids, reason: '   ' });
    const errors = await validate(dto);
    expect(errors.some((e) => e.property === 'reason')).toBe(true);
  });

  it('trims a real reason before it reaches the audit row', async () => {
    const dto = plainToInstance(BulkApproveDto, { ids, reason: '  licence checked  ' });
    expect(await validate(dto)).toHaveLength(0);
    expect(dto.reason).toBe('licence checked');
  });
});
