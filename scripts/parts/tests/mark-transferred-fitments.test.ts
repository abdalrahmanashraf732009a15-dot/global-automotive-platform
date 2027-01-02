import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import {
  TRANSFERRED_FEED_CLAIMS,
  TRANSFERRED_SOURCE_KEYS,
  TRANSFERRED_SOURCE_URLS,
  markTransferredFitments,
  parseArgs,
} from '../mark-transferred-fitments.js';
import type { DbClient } from '../provenance.js';

const feed = (name: string) =>
  JSON.parse(readFileSync(new URL(`../feeds/${name}`, import.meta.url), 'utf8')) as {
    sku: string;
    sourceKey: string;
    sourceUrl: string;
  }[];

describe('the transferred fitment claims', () => {
  it('are the 7,260 NGK and 2,261 ATE feed rows, 9,521 in total', () => {
    const ngk = feed('ngk-2026-fitments.json');
    const ate = feed('ate-2026-drum-brakes-fitments.json');
    assert.equal(ngk.length, 7260);
    assert.equal(ate.length, 2261);
    assert.equal(ngk.length + ate.length, 9521);
    assert.equal(TRANSFERRED_FEED_CLAIMS['ngk-catalogue-2026'], ngk.length);
    assert.equal(TRANSFERRED_FEED_CLAIMS['ate-drum-brakes-2026'], ate.length);
  });

  it('every feed row is identified by the provenance the marking looks for', () => {
    const rows = [...feed('ngk-2026-fitments.json'), ...feed('ate-2026-drum-brakes-fitments.json')];
    for (const row of rows) {
      assert.ok(
        (TRANSFERRED_SOURCE_KEYS as readonly string[]).includes(row.sourceKey),
        `${row.sku}: unregistered transferred source ${row.sourceKey}`,
      );
      assert.ok(
        TRANSFERRED_SOURCE_URLS.some((url) => row.sourceUrl.startsWith(`${url}#page=`)),
        `${row.sku}: sourceUrl is not a page of a transferred catalogue`,
      );
    }
  });

  it('migration 0061 names the same sources and only ever marks unverified claims', () => {
    const sql = readFileSync(
      new URL(
        '../../../packages/db/migrations/0061_mark_transferred_fitment_claims.sql',
        import.meta.url,
      ),
      'utf8',
    );
    for (const url of TRANSFERRED_SOURCE_URLS) assert.ok(sql.includes(url), `0061 misses ${url}`);
    assert.match(sql, /SET is_reference_only = true/);
    assert.match(sql, /NOT cr\.is_reference_only/, 're-running marks nothing twice');
    assert.match(sql, /verification_status <> 'verified'/, 'verified rows are never demoted');
    assert.match(sql, /ck_compat_reference_not_verified/);
    assert.doesNotMatch(sql, /UPDATE products\b/, 'the 979 draft parts are not touched');
    assert.doesNotMatch(sql, /UPDATE part_fitments\b/, 'dealer fitments are not touched');
  });
});

describe('the marking script', () => {
  it('is a dry-run unless --apply is explicit', () => {
    assert.deepEqual(parseArgs([]), { apply: false });
    assert.deepEqual(parseArgs(['--dry-run']), { apply: false });
    assert.deepEqual(parseArgs(['--apply']), { apply: true });
    assert.throws(() => parseArgs(['--apply', '--dry-run']), /contradict/);
    assert.throws(() => parseArgs(['--force']), /unknown argument/);
  });

  const fakeClient = (seen: string[]): DbClient => ({
    connect: async () => undefined,
    end: async () => undefined,
    query: async <T>(text: string) => {
      seen.push(text);
      if (text.startsWith('UPDATE'))
        return { rows: [{ id: '1' }, { id: '2' }, { id: '3' }] as T[] };
      if (text.includes("verification_status = 'verified'")) return { rows: [{ n: 1 }] as T[] };
      if (text.includes('AND cr.is_reference_only')) return { rows: [{ n: 2 }] as T[] };
      return { rows: [{ n: 5 }] as T[] };
    },
  });

  it('a dry-run reports and writes nothing', async () => {
    const seen: string[] = [];
    const report = await markTransferredFitments(fakeClient(seen), { apply: false });
    assert.deepEqual(report, {
      transferred: 5,
      alreadyMarked: 2,
      markedNow: 0,
      verifiedLeftAlone: 1,
      dryRun: true,
    });
    assert.ok(!seen.some((q) => q.startsWith('UPDATE') || q === 'BEGIN'));
  });

  it('--apply marks in one transaction, only unmarked non-verified rows', async () => {
    const seen: string[] = [];
    const report = await markTransferredFitments(fakeClient(seen), { apply: true });
    assert.equal(report.markedNow, 3);
    assert.equal(report.dryRun, false);
    const update = seen.find((q) => q.startsWith('UPDATE'));
    assert.ok(update);
    assert.match(update, /SET is_reference_only = true/);
    assert.match(update, /NOT cr\.is_reference_only/);
    assert.match(update, /verification_status <> 'verified'/);
    assert.ok(seen.indexOf('BEGIN') < seen.indexOf(update));
    assert.ok(seen.indexOf('COMMIT') > seen.indexOf(update));
  });
});
