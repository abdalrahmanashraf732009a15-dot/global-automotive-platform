#!/usr/bin/env node
/**
 * Report generator: triage every open pull request on the repository into four
 * mutually exclusive buckets and write a Markdown report plus a TSV extract.
 *
 * Read-only against GitHub: this script only queries the API. It does not
 * comment, label, close, merge or review anything.
 *
 * Data source: GitHub GraphQL API (the `gh` CLI on this machine is not
 * authenticated, so the API is called directly with a token from the
 * environment). No token is stored in this file.
 *
 * Usage:
 *   GITHUB_TOKEN=... node scripts/triage-prs.ts
 *   GITHUB_TOKEN=... node scripts/triage-prs.ts --out-md docs/reports/open-prs.md \
 *     --out-tsv docs/reports/open-prs.tsv --limit 500
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

interface Options {
  owner: string;
  repo: string;
  limit: number;
  outMd: string;
  outTsv: string;
  staleDraftDays: number;
}

interface PullRequestNode {
  number: number;
  title: string;
  url: string;
  isDraft: boolean;
  mergeable: string;
  mergeStateStatus: string;
  updatedAt: string;
  createdAt: string;
  author: { login: string } | null;
  headRefName: string;
  baseRefName: string;
}

interface PageInfo {
  hasNextPage: boolean;
  endCursor: string | null;
}

interface GraphQlResponse {
  data?: {
    repository?: {
      pullRequests?: {
        totalCount: number;
        pageInfo: PageInfo;
        nodes: PullRequestNode[];
      };
    };
  };
  errors?: { message: string }[];
}

type Bucket = 'ready' | 'needs-work' | 'draft-recent' | 'draft-stale';

const BUCKET_LABEL: Record<Bucket, string> = {
  ready: 'Ready',
  'needs-work': 'Needs work',
  'draft-recent': 'Recent draft (under 5 days)',
  'draft-stale': 'Stale draft (5 days or more)',
};

const BUCKET_ACTION: Record<Bucket, string> = {
  ready: 'Review first, then ask the owner for written approval to merge, one PR at a time.',
  'needs-work': 'Send back for a fix or a rebase; do not merge. Re-triage after the next push.',
  'draft-recent': 'Leave alone. The author is still working; check again next week.',
  'draft-stale':
    'Ask the owner whether to keep, hand over or close. Do not close anything unasked.',
};

const QUERY = `query OpenPullRequests($owner: String!, $repo: String!, $cursor: String) {
  repository(owner: $owner, name: $repo) {
    pullRequests(states: OPEN, first: 100, after: $cursor, orderBy: { field: UPDATED_AT, direction: DESC }) {
      totalCount
      pageInfo { hasNextPage endCursor }
      nodes {
        number
        title
        url
        isDraft
        mergeable
        mergeStateStatus
        updatedAt
        createdAt
        author { login }
        headRefName
        baseRefName
      }
    }
  }
}`;

function parseArgs(argv: string[]): Options {
  const options: Options = {
    owner: 'abdalrahmanashraf732009a15-dot',
    repo: 'global-automotive-platform',
    limit: 500,
    outMd: 'docs/reports/open-prs.md',
    outTsv: 'docs/reports/open-prs.tsv',
    staleDraftDays: 5,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    const value = argv[i + 1];
    if (!value) continue;
    if (flag === '--owner') {
      options.owner = value;
      i += 1;
    } else if (flag === '--repo') {
      options.repo = value;
      i += 1;
    } else if (flag === '--limit') {
      options.limit = Number.parseInt(value, 10);
      i += 1;
    } else if (flag === '--out-md') {
      options.outMd = value;
      i += 1;
    } else if (flag === '--out-tsv') {
      options.outTsv = value;
      i += 1;
    } else if (flag === '--stale-draft-days') {
      options.staleDraftDays = Number.parseInt(value, 10);
      i += 1;
    }
  }
  return options;
}

function requireToken(): string {
  const token = process.env.GITHUB_TOKEN ?? '';
  if (token.trim() === '') {
    throw new Error(
      'GITHUB_TOKEN is not set. The gh CLI is not authenticated here, so the API needs a token in the environment: ' +
        'GITHUB_TOKEN=... node scripts/triage-prs.ts',
    );
  }
  return token.trim();
}

async function fetchPage(
  token: string,
  options: Options,
  cursor: string | null,
): Promise<{ totalCount: number; pageInfo: PageInfo; nodes: PullRequestNode[] }> {
  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      'user-agent': 'vision-triage-report',
    },
    body: JSON.stringify({
      query: QUERY,
      variables: { owner: options.owner, repo: options.repo, cursor },
    }),
  });
  const body = (await response.json()) as GraphQlResponse;
  if (!response.ok || body.errors) {
    const detail =
      body.errors?.map((error) => error.message).join('; ') ?? `HTTP ${response.status}`;
    throw new Error(`GitHub GraphQL request failed: ${detail}`);
  }
  const pullRequests = body.data?.repository?.pullRequests;
  if (!pullRequests) {
    throw new Error(
      'GitHub GraphQL response had no repository.pullRequests; check the owner and repo names.',
    );
  }
  return pullRequests;
}

async function fetchOpenPullRequests(
  token: string,
  options: Options,
): Promise<{ totalCount: number; nodes: PullRequestNode[] }> {
  const nodes: PullRequestNode[] = [];
  let cursor: string | null = null;
  let totalCount = 0;
  for (let page = 0; page < 20; page += 1) {
    const result = await fetchPage(token, options, cursor);
    totalCount = result.totalCount;
    nodes.push(...result.nodes);
    if (!result.pageInfo.hasNextPage || nodes.length >= options.limit) break;
    cursor = result.pageInfo.endCursor;
  }
  return { totalCount, nodes: nodes.slice(0, options.limit) };
}

function ageDays(updatedAt: string, now: number): number {
  const then = Date.parse(updatedAt);
  if (Number.isNaN(then)) return 0;
  return Math.floor((now - then) / 86_400_000);
}

function bucketOf(pr: PullRequestNode, age: number, staleDraftDays: number): Bucket {
  if (pr.isDraft) {
    return age >= staleDraftDays ? 'draft-stale' : 'draft-recent';
  }
  if (pr.mergeable === 'MERGEABLE' && pr.mergeStateStatus === 'CLEAN') return 'ready';
  return 'needs-work';
}

function tableCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

function shortDate(iso: string): string {
  return iso.slice(0, 10);
}

function mdTable(rows: PullRequestNode[], ages: Map<number, number>): string[] {
  const out: string[] = [];
  out.push(
    '| PR | Title | Author | Head → base | mergeable | mergeStateStatus | Updated | Age (days) |',
  );
  out.push('| --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const pr of rows) {
    const author = pr.author?.login ?? 'ghost';
    const title = pr.title.length > 90 ? `${pr.title.slice(0, 87)}...` : pr.title;
    out.push(
      `| [#${pr.number}](${pr.url}) | ${tableCell(title)} | ${author} | \`${tableCell(pr.headRefName)}\` → ` +
        `\`${tableCell(pr.baseRefName)}\` | ${pr.mergeable} | ${pr.mergeStateStatus} | ${shortDate(pr.updatedAt)} | ` +
        `${ages.get(pr.number) ?? 0} |`,
    );
  }
  if (rows.length === 0) out.push('| — | (none) | — | — | — | — | — | — |');
  return out;
}

function tsvRow(pr: PullRequestNode): string {
  const author = pr.author?.login ?? 'ghost';
  const fields = [
    String(pr.number),
    pr.isDraft ? 'true' : 'false',
    pr.mergeable,
    pr.mergeStateStatus,
    pr.updatedAt,
    author,
    pr.headRefName,
    pr.baseRefName,
    pr.title,
  ];
  return fields.map((field) => field.replace(/\t/g, ' ').replace(/\r?\n/g, ' ')).join('\t');
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  const token = requireToken();
  const startedAt = Date.now();
  const { totalCount, nodes } = await fetchOpenPullRequests(token, options);

  const ages = new Map<number, number>();
  for (const pr of nodes) ages.set(pr.number, ageDays(pr.updatedAt, startedAt));

  const buckets: Record<Bucket, PullRequestNode[]> = {
    ready: [],
    'needs-work': [],
    'draft-recent': [],
    'draft-stale': [],
  };
  for (const pr of nodes) {
    buckets[bucketOf(pr, ages.get(pr.number) ?? 0, options.staleDraftDays)].push(pr);
  }

  const generatedAt = new Date()
    .toISOString()
    .replace('T', ' ')
    .replace(/\.\d+Z$/, ' UTC');
  const report: string[] = [];
  report.push('# Open pull requests — triage');
  report.push('');
  report.push(`Generated ${generatedAt} by \`scripts/triage-prs.ts\`.`);
  report.push('');
  report.push(
    `Data source: **GitHub GraphQL API**, called directly with a token from the environment, because the \`gh\` CLI ` +
      `is installed but not authenticated on this machine. No \`gh\` command produced any number in this report.`,
  );
  report.push('');
  report.push(
    `Scope: every open pull request on \`${options.owner}/${options.repo}\` (API reports ${totalCount} open; ` +
      `${nodes.length} read, cap ${options.limit}). Nothing was merged, commented on, labelled, closed or reviewed.`,
  );
  report.push('');
  report.push('## 1. Bucket definition');
  report.push('');
  report.push('| Bucket | Rule |');
  report.push('| --- | --- |');
  report.push(
    '| Ready | `mergeable = MERGEABLE` **and** `mergeStateStatus = CLEAN` **and** not a draft. The only bucket a ' +
      'merge could ever come from, and only after the owner writes his approval. |',
  );
  report.push(
    '| Needs work | Not a draft, but not both mergeable and clean (conflicts, failing checks, behind base, blocked, unknown). |',
  );
  report.push(
    `| Recent draft | A draft whose last update is under ${options.staleDraftDays} days old: still in progress. |`,
  );
  report.push(
    `| Stale draft | A draft whose last update is ${options.staleDraftDays} days old or older: nobody is pushing it. |`,
  );
  report.push('');
  report.push(
    'The four buckets are mutually exclusive and cover every open pull request exactly once.',
  );
  report.push('');
  report.push('## 2. Counts');
  report.push('');
  report.push('| Bucket | Open PRs |');
  report.push('| --- | --- |');
  for (const bucket of ['ready', 'needs-work', 'draft-recent', 'draft-stale'] as Bucket[]) {
    report.push(`| ${BUCKET_LABEL[bucket]} | ${buckets[bucket].length} |`);
  }
  report.push(`| **Total** | **${nodes.length}** |`);
  report.push('');
  report.push(
    `> **No merge without written owner approval.** This report proposes actions; it approves nothing. Every merge ` +
      `into \`main\` (or into any other branch) needs the owner\u2019s explicit written word for that specific pull ` +
      `request. A green \`mergeStateStatus\` is a precondition, not a permission.`,
  );
  report.push('');
  for (const bucket of ['ready', 'needs-work', 'draft-recent', 'draft-stale'] as Bucket[]) {
    report.push(
      `## 3.${['ready', 'needs-work', 'draft-recent', 'draft-stale'].indexOf(bucket) + 1} ${BUCKET_LABEL[bucket]} (${buckets[bucket].length})`,
    );
    report.push('');
    report.push(`**Proposed action:** ${BUCKET_ACTION[bucket]}`);
    report.push('');
    report.push(...mdTable(buckets[bucket], ages));
    report.push('');
  }
  report.push('## 4. Machine-readable extract');
  report.push('');
  report.push(
    `The same rows are in \`${options.outTsv}\` (tab separated, one header line): ` +
      '`number`, `isDraft`, `mergeable`, `status`, `updatedAt`, `author`, `head`, `base`, `title`.',
  );
  report.push('');
  report.push('## 5. Reproducing this report');
  report.push('');
  report.push('```text');
  report.push('GITHUB_TOKEN=... node scripts/triage-prs.ts');
  report.push('npx prettier@3 --write docs/reports/open-prs.md');
  report.push('```');
  report.push('');
  report.push(
    'The token is read from the environment and never written to the report or to the repository. Age in days is ' +
      'measured from `updatedAt` to the moment the script ran.',
  );
  report.push('');

  const mdPath = resolve(process.cwd(), options.outMd);
  const tsvPath = resolve(process.cwd(), options.outTsv);
  mkdirSync(dirname(mdPath), { recursive: true });
  mkdirSync(dirname(tsvPath), { recursive: true });

  const tsvLines = [
    [
      'number',
      'isDraft',
      'mergeable',
      'status',
      'updatedAt',
      'author',
      'head',
      'base',
      'title',
    ].join('\t'),
    ...[...nodes].sort((a, b) => a.number - b.number).map(tsvRow),
  ];
  writeFileSync(tsvPath, `${tsvLines.join('\n')}\n`, 'utf8');
  writeFileSync(mdPath, `${report.join('\n')}\n`, 'utf8');

  console.log(
    `triage-prs: source GitHub GraphQL API (gh CLI not authenticated), repo ${options.owner}/${options.repo}`,
  );
  console.log(`triage-prs: open PRs ${nodes.length} (API totalCount ${totalCount})`);
  console.log(
    `triage-prs: ready ${buckets.ready.length}, needs-work ${buckets['needs-work'].length}, ` +
      `draft-recent ${buckets['draft-recent'].length}, draft-stale ${buckets['draft-stale'].length}`,
  );
  console.log(`triage-prs: wrote ${options.outMd} and ${options.outTsv}`);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`triage-prs: failed: ${message}`);
  process.exitCode = 1;
});
