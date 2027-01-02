import {
  PenaltyRow,
  assessSpam,
  countLinks,
  isPenaltyActive,
  normalizeForDuplicate,
  penaltyExpiry,
  strongestPenalty,
  suggestedPenaltyLevel,
} from './moderation.domain';

const clean = { text: 'ركبت تيل فرامل جديد والعربية بقت أحسن', recentCount: 0, duplicateCount: 0 };

describe('assessSpam', () => {
  it('passes ordinary Arabic text with no links', () => {
    expect(assessSpam(clean)).toMatchObject({ score: 0, reasons: [], held: false, linkCount: 0 });
  });

  it('holds many-links content, but one link alone only scores', () => {
    const many = assessSpam({
      ...clean,
      text: 'اشتري من www.example.com و https://shop.example.net و example.org/offer',
    });
    expect(many).toMatchObject({ held: true, linkCount: 3 });
    expect(many.reasons).toContain('many_links');

    const one = assessSpam({ ...clean, text: 'شوف الفيديو https://example.com/v' });
    expect(one).toMatchObject({ score: 20, held: false });
    expect(one.reasons).toEqual(['link']);
  });

  it('does not read part numbers or phone numbers as links', () => {
    expect(countLinks('بوجيه NGK BKR6E-11 ورقمي 01001234567')).toBe(0);
    expect(countLinks('مقاس 205/55R16 على جنط 16')).toBe(0);
  });

  it('holds rapid posting and scores frequent posting below the threshold alone', () => {
    expect(assessSpam({ ...clean, recentCount: 5 })).toMatchObject({ held: true });
    expect(assessSpam({ ...clean, recentCount: 5 }).reasons).toContain('rapid_posting');
    const frequent = assessSpam({ ...clean, recentCount: 3 });
    expect(frequent).toMatchObject({ score: 35, held: false });
    // Frequent + one link crosses into a hold.
    expect(
      assessSpam({ text: 'https://example.com', recentCount: 3, duplicateCount: 0 }).held,
    ).toBe(true);
  });

  it('holds an exact duplicate repost', () => {
    const dup = assessSpam({ ...clean, duplicateCount: 1 });
    expect(dup).toMatchObject({ held: true });
    expect(dup.reasons).toContain('duplicate_content');
  });

  it('holds everything from a warned user and says why', () => {
    const warned = assessSpam({ ...clean, warned: true });
    expect(warned).toMatchObject({ score: 0, held: true });
    expect(warned.reasons).toEqual(['warned_user']);
  });

  it('scores repeated filler text', () => {
    const filler = assessSpam({
      text: 'بيع بيع بيع بيع بيع بيع بيع بيع بيع عربية',
      recentCount: 0,
      duplicateCount: 0,
    });
    expect(filler.reasons).toContain('repeated_text');
    expect(filler.score).toBe(30);
  });

  it('caps the score at 100', () => {
    const worst = assessSpam({
      text: 'www.a.com www.b.com www.c.com',
      recentCount: 9,
      duplicateCount: 2,
    });
    expect(worst.score).toBe(100);
    expect(worst.held).toBe(true);
  });
});

describe('normalizeForDuplicate', () => {
  it('folds Arabic variants, diacritics and punctuation', () => {
    expect(normalizeForDuplicate('أحلى عربية!!!')).toBe(normalizeForDuplicate('احلي عربيه'));
    expect(normalizeForDuplicate('بَوجيهات  جديدة')).toBe(normalizeForDuplicate('بوجيهات جديده'));
  });
});

const penalty = (over: Partial<PenaltyRow>): PenaltyRow => ({
  id: 'p1',
  level: 'warn',
  reason: 'spam',
  starts_at: '2026-12-01T00:00:00Z',
  expires_at: null,
  revoked_at: null,
  ...over,
});
const NOW = new Date('2026-12-31T00:00:00Z');

describe('penalties', () => {
  it('active means started, unrevoked and unexpired; permanent ban stays active', () => {
    expect(isPenaltyActive(penalty({ level: 'ban' }), NOW)).toBe(true);
    expect(isPenaltyActive(penalty({ expires_at: '2026-12-30T00:00:00Z' }), NOW)).toBe(false);
    expect(isPenaltyActive(penalty({ expires_at: '2027-01-01T00:00:00Z' }), NOW)).toBe(true);
    expect(isPenaltyActive(penalty({ revoked_at: '2026-12-02T00:00:00Z' }), NOW)).toBe(false);
    expect(isPenaltyActive(penalty({ starts_at: '2027-01-01T00:00:00Z' }), NOW)).toBe(false);
  });

  it('strongest live penalty wins, expired ones do not count', () => {
    const rows = [
      penalty({ id: 'w', level: 'warn' }),
      penalty({ id: 's', level: 'suspend', expires_at: '2027-01-07T00:00:00Z' }),
      penalty({ id: 'b', level: 'ban', expires_at: '2026-12-01T00:00:00Z' }),
    ];
    expect(strongestPenalty(rows, NOW)?.id).toBe('s');
    expect(strongestPenalty([], NOW)).toBeNull();
  });

  it('default lifetimes: warn 30d, suspend 7d, ban permanent unless given', () => {
    expect(penaltyExpiry('warn', undefined, NOW)?.toISOString()).toBe('2027-01-30T00:00:00.000Z');
    expect(penaltyExpiry('suspend', undefined, NOW)?.toISOString()).toBe(
      '2027-01-07T00:00:00.000Z',
    );
    expect(penaltyExpiry('ban', undefined, NOW)).toBeNull();
    expect(penaltyExpiry('ban', 90, NOW)?.toISOString()).toBe('2027-03-31T00:00:00.000Z');
  });

  it('escalates warn -> suspend -> ban by prior count', () => {
    expect(suggestedPenaltyLevel(0)).toBe('warn');
    expect(suggestedPenaltyLevel(1)).toBe('suspend');
    expect(suggestedPenaltyLevel(4)).toBe('ban');
  });
});
