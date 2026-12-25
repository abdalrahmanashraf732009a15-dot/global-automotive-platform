import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  ALLOWED_SOURCES,
  assessCandidate,
  assetIdFor,
  matchOf,
  photoKeyOf,
  rankCandidates,
  registryEntry,
  statedYears,
  type Candidate,
  type CarIdentity,
} from '../real-image-pipeline.js';

/** The catalogue car the tests source a picture for: a 2022 Toyota GR86 (ZN8). */
const GR86: CarIdentity = {
  make: 'Toyota',
  model: 'GR86',
  slug: 'toyota-gr86',
  generationCode: 'ZN8',
  startYear: 2021,
  endYear: 2026,
  modelYear: 2022,
};

/** A candidate that passes every rule, so a test can break exactly one of them. */
function goodCandidate(overrides: Partial<Candidate> = {}): Candidate {
  return {
    source: 'wikimedia',
    title: '2022 Toyota GR86 ZN8 front.jpg',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:2022_Toyota_GR86_ZN8_front.jpg',
    licenseRaw: 'CC0',
    licenseUrl: 'http://creativecommons.org/publicdomain/zero/1.0/deed.en',
    attribution: 'A Photographer',
    width: 3000,
    height: 2000,
    statedYear: 2022,
    statedGenerationCode: 'ZN8',
    downloadUrl: 'https://upload.wikimedia.org/example.jpg',
    ...overrides,
  };
}

describe('the source list', () => {
  it('is the four the order names, and nothing else', () => {
    assert.deepEqual([...ALLOWED_SOURCES], ['dealer', 'wikimedia', 'pexels', 'unsplash']);
  });
});

describe('assessCandidate', () => {
  it('accepts a CC0 Wikimedia photograph of the car itself', () => {
    const verdict = assessCandidate(goodCandidate(), GR86);
    assert.deepEqual(verdict, { ok: true, match: 'exact' });
  });

  it('refuses an AI-generated picture, whatever its licence says', () => {
    const verdict = assessCandidate(
      goodCandidate({ title: 'AI-generated Toyota GR86 render.jpg' }),
      GR86,
    );
    assert.equal(verdict.ok, false);
    assert.match(verdict.ok === false ? verdict.reason : '', /AI-generated/);
  });

  it('refuses a picture described as machine-generated even when the title looks clean', () => {
    const verdict = assessCandidate(
      goodCandidate({ description: 'made with midjourney, no camera' }),
      GR86,
    );
    assert.equal(verdict.ok, false);
    assert.match(verdict.ok === false ? verdict.reason : '', /AI-generated/);
  });

  it('refuses a Google Images or Pinterest result by host', () => {
    for (const host of [
      'https://www.google.com/imgres?q=gr86',
      'https://i.pinimg.com/originals/x.jpg',
    ]) {
      const verdict = assessCandidate(goodCandidate({ sourceUrl: host }), GR86);
      assert.equal(verdict.ok, false, host);
    }
  });

  it('refuses CC BY-SA, the non-commercial and the no-derivative classes', () => {
    for (const licence of ['CC BY-SA 4.0', 'CC BY-NC 4.0', 'CC BY-ND 4.0', 'CC BY-NC-SA 4.0']) {
      const verdict = assessCandidate(goodCandidate({ licenseRaw: licence }), GR86);
      assert.equal(verdict.ok, false, licence);
    }
  });

  it('refuses a licence with no URL, which is the order’s "no source without license_url"', () => {
    const verdict = assessCandidate(goodCandidate({ licenseUrl: null }), GR86);
    assert.equal(verdict.ok, false);
    assert.match(verdict.ok === false ? verdict.reason : '', /licence_url is null/);
  });

  it('refuses a licence URL that is not a URL', () => {
    const verdict = assessCandidate(goodCandidate({ licenseUrl: 'see the file page' }), GR86);
    assert.equal(verdict.ok, false);
  });

  it('refuses CC-BY with no author credit, because the licence requires one', () => {
    const verdict = assessCandidate(
      goodCandidate({ licenseRaw: 'CC BY 4.0', attribution: '' }),
      GR86,
    );
    assert.equal(verdict.ok, false);
    assert.match(verdict.ok === false ? verdict.reason : '', /author credit/);
  });

  it('accepts CC-BY when the author is recorded', () => {
    const verdict = assessCandidate(
      goodCandidate({ licenseRaw: 'CC BY 4.0', attribution: 'OWS Photography' }),
      GR86,
    );
    assert.equal(verdict.ok, true);
  });

  it('refuses a dealer photograph with no written permission on record', () => {
    const verdict = assessCandidate(
      goodCandidate({ source: 'dealer', licenseRaw: 'proprietary-source', permission: null }),
      GR86,
    );
    assert.equal(verdict.ok, false);
    assert.match(verdict.ok === false ? verdict.reason : '', /permission/);
  });

  it('accepts a dealer photograph that carries the permission, the date and the document', () => {
    const verdict = assessCandidate(
      goodCandidate({
        source: 'dealer',
        licenseRaw: 'proprietary-source',
        permission: {
          recordedBy: 'the dealer, by email',
          recordedAt: '2026-12-16',
          documentUrl: 'https://dealer.example/permission.pdf',
        },
      }),
      GR86,
    );
    assert.equal(verdict.ok, true);
  });

  it('refuses a licence the source may not serve', () => {
    const verdict = assessCandidate(
      goodCandidate({ source: 'wikimedia', licenseRaw: 'Pexels License' }),
      GR86,
    );
    assert.equal(verdict.ok, false);
    assert.match(verdict.ok === false ? verdict.reason : '', /may serve/);
  });

  it('refuses a photograph below the minimum size', () => {
    const verdict = assessCandidate(goodCandidate({ width: 800, height: 600 }), GR86);
    assert.equal(verdict.ok, false);
  });

  it('refuses a photograph of a different car', () => {
    const verdict = assessCandidate(
      goodCandidate({ title: '2022 Toyota Corolla front.jpg' }),
      GR86,
    );
    assert.equal(verdict.ok, false);
    assert.match(verdict.ok === false ? verdict.reason : '', /not an exact match/);
  });
});

describe('matchOf', () => {
  it('is exact when the source states the catalogue’s own model year', () => {
    assert.equal(matchOf(goodCandidate(), GR86), 'exact');
  });

  it('is the generation when the source states the generation code', () => {
    assert.equal(matchOf(goodCandidate({ statedYear: 2025 }), GR86), 'generation');
  });

  it('is the generation when the stated year is inside the generation range', () => {
    assert.equal(matchOf(goodCandidate({ statedYear: 2023 }), GR86), 'generation');
  });

  it('is no match when the stated year is outside the generation range', () => {
    const candidate = goodCandidate({ title: '2015 Toyota GR86 front.jpg', statedYear: 2015 });
    assert.equal(matchOf(candidate, GR86), null);
  });

  it('is no match when no year and no code is stated', () => {
    const candidate = goodCandidate({ title: 'Toyota GR86 front.jpg', statedYear: null });
    assert.equal(matchOf(candidate, GR86), null);
  });

  it('does not accept a generation code that belongs to another car', () => {
    assert.equal(
      matchOf(goodCandidate({ statedYear: null }), { ...GR86, generationCode: 'FL5' }),
      null,
    );
  });
});

describe('statedYears', () => {
  it('reads a four-digit model year', () => {
    assert.deepEqual(statedYears('2015 Mazda MX-5 ND front.jpg'), [2015]);
  });

  it('reads the two-digit year a North American plate writes', () => {
    assert.deepEqual(statedYears('24 Honda CR-V EX-L.jpg'), [2024]);
    assert.deepEqual(statedYears('22 Honda CR-V Hybrid Touring.jpg'), [2022]);
  });

  it('reads no year out of a title that states none', () => {
    assert.deepEqual(statedYears('Honda Civic Type R (FL5) front.jpg'), []);
  });
});

describe('rankCandidates', () => {
  it('prefers the exact match over the generation match', () => {
    const exact = {
      candidate: goodCandidate({ title: '2022 Toyota GR86 a.jpg' }),
      match: 'exact' as const,
    };
    const generation = {
      candidate: goodCandidate({ title: '2025 Toyota GR86 b.jpg' }),
      match: 'generation' as const,
    };
    assert.equal(rankCandidates([generation, exact])[0], exact);
  });

  it('prefers CC0 over CC-BY when the match is the same', () => {
    const cc0 = { candidate: goodCandidate({ title: 'a.jpg' }), match: 'exact' as const };
    const ccBy = {
      candidate: goodCandidate({ title: 'b.jpg', licenseRaw: 'CC BY 4.0' }),
      match: 'exact' as const,
    };
    assert.equal(rankCandidates([ccBy, cc0])[0], cc0);
  });

  it('prefers a landscape photograph over a taller, larger one', () => {
    const landscape = {
      candidate: goodCandidate({ title: 'a.jpg', width: 1600, height: 1000 }),
      match: 'exact' as const,
    };
    const portrait = {
      candidate: goodCandidate({ title: 'b.jpg', width: 4000, height: 6000 }),
      match: 'exact' as const,
    };
    assert.equal(rankCandidates([portrait, landscape])[0], landscape);
  });

  it('prefers the larger photograph when match and licence are the same', () => {
    const large = {
      candidate: goodCandidate({ title: 'a.jpg', width: 4000, height: 2200 }),
      match: 'exact' as const,
    };
    const small = {
      candidate: goodCandidate({ title: 'b.jpg', width: 2000, height: 1100 }),
      match: 'exact' as const,
    };
    assert.equal(rankCandidates([small, large])[0], large);
  });
});

describe('the registry entries', () => {
  it('records the picture and leaves it off the page', () => {
    const entry = registryEntry(GR86, goodCandidate(), 'exact', '2026-12-16');
    assert.equal(entry.display_status, 'not_displayed');
    assert.equal(entry.verified_by, null);
    assert.equal(entry.id, 'img-real-toyota-gr86');
  });

  it('names the licence family in the reason, which the database guard requires', () => {
    const entry = registryEntry(GR86, goodCandidate(), 'exact', '2026-12-16');
    assert.match(entry.reason, /CC0/);
  });

  it('names CC-BY for a CC-BY picture', () => {
    const entry = registryEntry(
      GR86,
      goodCandidate({ licenseRaw: 'CC BY 4.0' }),
      'exact',
      '2026-12-16',
    );
    assert.match(entry.reason, /CC-BY/);
  });
});

describe('body style', () => {
  const coupe: CarIdentity = { ...GR86, bodyStyle: 'coupe' };

  it('refuses a convertible for a coupe row, which is what order 062 rejected', () => {
    const verdict = assessCandidate(
      goodCandidate({
        title: 'Ford Mustang Convertible (S650) front.jpg',
        description: 'Ford Mustang Convertible',
      }),
      { ...coupe, make: 'Ford', model: 'Mustang' },
    );
    assert.equal(verdict.ok, false);
    assert.match(verdict.ok === false ? verdict.reason : '', /convertible/);
  });

  it('accepts a coupe title for a coupe row', () => {
    const verdict = assessCandidate(
      goodCandidate({ title: '2022 Toyota GR86 coupe front.jpg' }),
      coupe,
    );
    assert.equal(verdict.ok, true);
  });

  it('accepts a title that names no body style', () => {
    const verdict = assessCandidate(goodCandidate(), coupe);
    assert.equal(verdict.ok, true);
  });

  it('reads roadster and convertible as one style, so an MX-5 is not refused for its own word', () => {
    const mx5: CarIdentity = {
      make: 'Mazda',
      model: 'MX-5 Miata',
      slug: 'mazda-mx-5-miata',
      generationCode: 'ND',
      startYear: 2015,
      endYear: 2024,
      modelYear: 2024,
      bodyStyle: 'roadster',
    };
    const verdict = assessCandidate(
      goodCandidate({ title: 'Mazda MX-5 ND convertible 2024.jpg', description: '' }),
      mx5,
    );
    assert.equal(verdict.ok, true);
  });
});

describe('the keys', () => {
  it('names the asset after the model, not the row', () => {
    assert.equal(assetIdFor(GR86), 'img-real-toyota-gr86');
  });

  it('keys the photo by make, model and year, the way the catalogue looks it up', () => {
    assert.equal(photoKeyOf(GR86), 'toyota/gr86/2022');
  });
});
