import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  CopyBlockScanner,
  MANIFEST_VERSION,
  UsageError,
  databaseName,
  digestQuery,
  humanBytes,
  parseArgs,
  parseDigestRows,
  parseTableList,
  quoteIdent,
  redactUrl,
  selectExpired,
  validateManifest,
} from '../lib.js';
import { pgConnection, urlForDatabase } from '../pg.js';

describe('parseArgs', () => {
  const spec = { value: ['out', 'retention-days'], flag: ['dry-run'] } as const;

  it('reads --key value and --key=value the same way', () => {
    const spaced = parseArgs(['--out', 'backups'], spec);
    const joined = parseArgs(['--out=backups'], spec);
    assert.equal(spaced.values.get('out'), 'backups');
    assert.equal(joined.values.get('out'), 'backups');
  });

  it('reads flags and positionals', () => {
    const args = parseArgs(['--dry-run', 'extra'], spec);
    assert.equal(args.flags.has('dry-run'), true);
    assert.deepEqual(args.positionals, ['extra']);
  });

  it('refuses an option it does not know, rather than ignoring it', () => {
    // A typo in --retention-days must not fall back to the default and delete more than asked.
    assert.throws(() => parseArgs(['--retention-day', '7'], spec), UsageError);
  });

  it('refuses a value option with no value', () => {
    assert.throws(() => parseArgs(['--out'], spec), UsageError);
  });
});

describe('redactUrl', () => {
  it('hides the password and keeps the rest', () => {
    const redacted = redactUrl('postgresql://gap:localdev_throwaway_7b3e91@localhost:5432/gap_dev');
    assert.equal(redacted.includes('localdev_throwaway_7b3e91'), false);
    assert.equal(redacted.includes('localhost:5432'), true);
    assert.equal(redacted.includes('gap_dev'), true);
  });

  it('leaves a URL with no password alone', () => {
    assert.equal(redactUrl('postgresql://gap@localhost:5432/gap_dev').includes('***'), false);
  });

  it('falls back to a pattern when the URL does not parse', () => {
    assert.equal(redactUrl('not a url://user:secret@host/db'), 'not a url://***@host/db');
  });
});

describe('databaseName', () => {
  it('reads the name and never the credentials', () => {
    assert.equal(databaseName('postgresql://gap:secret@localhost:5432/gap_dev'), 'gap_dev');
    assert.equal(
      databaseName('postgresql://gap@localhost:5432/postgres?sslmode=require'),
      'postgres',
    );
  });

  it('says unknown rather than throwing on nonsense', () => {
    assert.equal(databaseName('nonsense'), 'unknown');
  });
});

describe('humanBytes', () => {
  it('scales the unit', () => {
    assert.equal(humanBytes(512), '512 B');
    assert.equal(humanBytes(2048), '2.0 KiB');
    assert.equal(humanBytes(301832), '294.8 KiB');
  });
});

const DUMP_TEXT = [
  '--',
  '-- PostgreSQL database dump',
  '--',
  'SET statement_timeout = 0;',
  'COPY public.vehicles (id, make) FROM stdin;',
  '1\\tToyota',
  '2\\tNissan',
  '\\.',
  '',
  'COPY public.pgmigrations (id, name) FROM stdin;',
  '1\\t0019_image_cleanup',
  '\\.',
  "SELECT pg_catalog.setval('public.pgmigrations_id_seq', 1, true);",
].join('\n');

describe('CopyBlockScanner', () => {
  const scan = (text: string) => {
    const scanner = new CopyBlockScanner();
    for (const line of text.split('\n')) scanner.push(line);
    return scanner.finish();
  };

  it('counts the rows of every COPY block', () => {
    const blocks = scan(DUMP_TEXT);
    assert.equal(blocks.get('public.vehicles')?.rows, 2);
    assert.equal(blocks.get('public.pgmigrations')?.rows, 1);
  });

  it('hashes the same bytes to the same digest, and different bytes to a different one', () => {
    const first = scan(DUMP_TEXT).get('public.vehicles')?.sha256;
    const second = scan(DUMP_TEXT).get('public.vehicles')?.sha256;
    const changed = scan(DUMP_TEXT.replace('1\\tToyota', '1\\tToyotas')).get(
      'public.vehicles',
    )?.sha256;
    assert.equal(first, second);
    assert.notEqual(first, changed);
    assert.match(String(first), /^[0-9a-f]{64}$/);
  });

  it('refuses a dump that ends inside a COPY block', () => {
    assert.throws(() => scan('COPY public.vehicles (id) FROM stdin;\n1\n'), /ends inside/);
  });

  it('refuses a dump that copies the same table twice', () => {
    const twice =
      'COPY public.vehicles (id) FROM stdin;\n1\n\\.\nCOPY public.vehicles (id) FROM stdin;\n2\n\\.\n';
    assert.throws(() => scan(twice), /twice/);
  });

  it('ignores everything that is not a COPY block', () => {
    assert.equal(scan('SET x = 1;\n-- a comment\n').size, 0);
  });
});

describe('parseTableList', () => {
  const list = [
    ';',
    '; Archive created at 2026-12-15 02:00:00 UTC',
    ';     dbname: gap_dev',
    ';',
    '5; 2615 2200 SCHEMA - public gap',
    '1234; 1259 16400 TABLE public vehicles gap',
    '1235; 0 0 TABLE DATA public vehicles gap',
    '1236; 0 0 TABLE DATA public vehicle_configurations gap',
    '1237; 0 0 INDEX public vehicles_pkey gap',
  ].join('\n');

  it('takes the tables that carry data, once each, sorted', () => {
    assert.deepEqual(parseTableList(list), ['public.vehicle_configurations', 'public.vehicles']);
  });
});

describe('digestQuery', () => {
  it('quotes schema and table names', () => {
    const sql = digestQuery(['public.vehicles', 'vdv_internal.approval_context']);
    assert.match(sql, /FROM "public"\."vehicles"/);
    assert.match(sql, /FROM "vdv_internal"\."approval_context"/);
    assert.match(sql, /'public\.vehicles'/);
    assert.match(sql, /ORDER BY t;/);
  });

  it('quotes a quote inside a name', () => {
    assert.match(digestQuery(['public.a"b']), /FROM "public"\."a""b"/);
  });

  it('builds nothing for no tables', () => {
    assert.equal(digestQuery([]), '\nORDER BY t;');
  });

  it('quoteIdent doubles a quote inside a name', () => {
    assert.equal(quoteIdent('a"b'), '"a""b"');
  });
});

describe('parseDigestRows', () => {
  it('reads one row per table', () => {
    const rows = parseDigestRows('vehicles\t5\tdeadbeef\nusers\t0\t\n');
    assert.deepEqual(rows, [
      { table: 'vehicles', rows: 5, content_sha256: 'deadbeef' },
      { table: 'users', rows: 0, content_sha256: '' },
    ]);
  });

  it('refuses a line it cannot read', () => {
    assert.throws(() => parseDigestRows('vehicles\n'), /unexpected digest row/);
  });
});

describe('selectExpired', () => {
  const now = new Date('2026-12-15T12:00:00Z');
  const at = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

  it('keeps everything inside the window', () => {
    const entries = [
      { file: 'a.dump', created_at: at(1) },
      { file: 'b.dump', created_at: at(29) },
    ];
    assert.deepEqual(selectExpired(entries, now, 30, 7), []);
  });

  it('deletes what is older than the window', () => {
    const entries = [
      { file: 'old.dump', created_at: at(31) },
      { file: 'new.dump', created_at: at(1) },
    ];
    assert.deepEqual(selectExpired(entries, now, 30, 1), ['old.dump']);
  });

  it('never deletes the newest N, even when every backup is old', () => {
    const entries = [
      { file: 'a.dump', created_at: at(40) },
      { file: 'b.dump', created_at: at(50) },
      { file: 'c.dump', created_at: at(60) },
    ];
    assert.deepEqual(selectExpired(entries, now, 30, 2), ['c.dump']);
  });

  it('never deletes the backup just written', () => {
    const entries = [
      { file: 'just-written.dump', created_at: at(0) },
      { file: 'old.dump', created_at: at(45) },
    ];
    assert.deepEqual(selectExpired(entries, now, 30, 1, 'just-written.dump'), ['old.dump']);
  });
});

describe('validateManifest', () => {
  const good = {
    manifest_version: MANIFEST_VERSION,
    label: 'daily',
    database: 'gap_dev',
    created_at: '2026-12-15T02:00:00.000Z',
    finished_at: '2026-12-15T02:00:03.000Z',
    duration_ms: 3000,
    server_version: '16.16',
    pg_dump_version: 'pg_dump (PostgreSQL) 16.16',
    format: 'custom',
    file: 'gap-daily-20261215T020000Z.dump',
    bytes: 1024,
    sha256: 'a'.repeat(64),
    migration_head: '0019_image_cleanup',
    table_count: 1,
    row_count: 2,
    source_drift: [],
    retention_days: 30,
    tables: { vehicles: { rows: 2, copy_sha256: 'b'.repeat(64), content_sha256: 'c'.repeat(32) } },
  };

  it('accepts a manifest this version wrote', () => {
    assert.equal(validateManifest(good).database, 'gap_dev');
  });

  it('refuses another manifest version instead of guessing', () => {
    assert.throws(
      () => validateManifest({ ...good, manifest_version: 2 }),
      /manifest_version 2; this tool reads 1/,
    );
  });

  it('names what is missing', () => {
    const broken: Record<string, unknown> = { ...good };
    delete broken.sha256;
    assert.throws(() => validateManifest(broken), /missing: sha256/);
  });

  it('refuses a table count that does not match the table list', () => {
    assert.throws(() => validateManifest({ ...good, table_count: 5 }), /says 5 tables but lists 1/);
  });

  it('refuses something that is not an object', () => {
    assert.throws(() => validateManifest([1, 2, 3]), /not a JSON object/);
  });
});

describe('urlForDatabase', () => {
  it('strips query parameters that would redirect a scratch restore', () => {
    const url = urlForDatabase(
      'postgresql://gap@db.example:5432/anything?dbname=production&host=prod.example&sslmode=require#frag',
      'gap_restore_abcd1234',
    );
    assert.equal(url, 'postgresql://gap@db.example:5432/gap_restore_abcd1234?sslmode=require');
  });
});

describe('pgConnection', () => {
  it('refuses libpq override parameters instead of ignoring them', () => {
    assert.throws(
      () => pgConnection('postgresql://gap@localhost:5432/dev?host=prod.example&dbname=prod'),
      /override parameter\(s\) host, dbname/,
    );
  });

  it('strips inherited PG* settings so the URL alone decides the target', () => {
    const saved = process.env.PGSERVICE;
    process.env.PGSERVICE = 'production';
    try {
      const { env } = pgConnection('postgresql://gap@localhost:5432/dev');
      assert.equal(env.PGSERVICE, undefined);
      assert.equal(env.PGHOST, 'localhost');
      assert.equal(env.PGDATABASE, 'dev');
    } finally {
      if (saved === undefined) delete process.env.PGSERVICE;
      else process.env.PGSERVICE = saved;
    }
  });
});
