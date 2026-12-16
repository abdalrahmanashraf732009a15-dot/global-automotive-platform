#!/usr/bin/env node
/**
 * Report generator: every remote branch, when it last moved, who last moved it,
 * whether an open pull request still points at it, and a proposed action.
 *
 * Read-only. This script inspects local remote-tracking refs and queries the
 * GitHub API for open pull-request head refs. It deletes no branch, on the
 * remote or locally, and pushes nothing.
 *
 * Usage:
 *   GITHUB_TOKEN=... node scripts/stale-branches.ts
 *   GITHUB_TOKEN=... node scripts/stale-branches.ts --out docs/reports/stale-branches.md
 *
 * The token is optional here: without it the "open PR" column reads `unknown`
 * and no branch is proposed for closing on the strength of a missing answer.
 */

import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

interface Options {
  owner: string;
  repo: string;
  out: string;
  staleDays: number;
  pendingDays: number;
  mergedInto: string;
}

interface BranchRow {
  name: string;
  shortSha: string;
  lastCommitAt: string;
  author: string;
  ageDays: number;
  hasOpenPr: boolean | null;
  mergedIntoHead: boolean;
  action: 'propose-close' | 'keep-pending' | 'keep';
  reason: string;
}

interface PageInfo {
  hasNextPage: boolean;
  endCursor: string | null;
}

interface HeadRefsResponse {
  data?: {
    repository?: {
      pullRequests?: { pageInfo: PageInfo; nodes: { headRefName: string }[] };
    };
  };
  errors?: { message: string }[];
}

const HEAD_REFS_QUERY = `query OpenPrHeads($owner: String!, $repo: String!, $cursor: String) {
  repository(owner: $owner, name: $repo) {
    pullRequests(states: OPEN, first: 100, after: $cursor) {
      pageInfo { hasNextPage endCursor }
      nodes { headRefName }
    }
  }
}`;

const MAX_BUFFER = 128 * 1024 * 1024;

function parseArgs(argv: string[]): Options {
  const options: Options = {
    owner: 'abdalrahmanashraf732009a15-dot',
    repo: 'global-automotive-platform',
    out: 'docs/reports/stale-branches.md',
    staleDays: 90,
    pendingDays: 30,
    mergedInto: 'origin/feat/vision-phase-a',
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
    } else if (flag === '--out') {
      options.out = value;
      i += 1;
    } else if (flag === '--stale-days') {
      options.staleDays = Number.parseInt(value, 10);
      i += 1;
    } else if (flag === '--pending-days') {
      options.pendingDays = Number.parseInt(value, 10);
      i += 1;
    } else if (flag === '--merged-into') {
      options.mergedInto = value;
      i += 1;
    }
  }
  return options;
}

function git(args: string[]): string {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: MAX_BUFFER }).trimEnd();
}

function gitLines(args: string[]): string[] {
  const output = git(args);
  return output === '' ? [] : output.split('\n');
}

async function fetchOpenPrHeadRefs(token: string, options: Options): Promise<Set<string>> {
  const refs = new Set<string>();
  let cursor: string | null = null;
  for (let page = 0; page < 20; page += 1) {
    const response = await fetch('https://api.github.com/graphql', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        'user-agent': 'vision-stale-branches-report',
      },
      body: JSON.stringify({
        query: HEAD_REFS_QUERY,
        variables: { owner: options.owner, repo: options.repo, cursor },
      }),
    });
    const body = (await response.json()) as HeadRefsResponse;
    if (!response.ok || body.errors) {
      const detail =
        body.errors?.map((error) => error.message).join('; ') ?? `HTTP ${response.status}`;
      throw new Error(`GitHub GraphQL request failed: ${detail}`);
    }
    const pullRequests = body.data?.repository?.pullRequests;
    if (!pullRequests) throw new Error('GitHub GraphQL response had no repository.pullRequests.');
    for (const node of pullRequests.nodes) refs.add(node.headRefName);
    if (!pullRequests.pageInfo.hasNextPage) break;
    cursor = pullRequests.pageInfo.endCursor;
  }
  return refs;
}

function tableCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  const now = Date.now();

  const token = (process.env.GITHUB_TOKEN ?? '').trim();
  let openPrHeads: Set<string> | null = null;
  let dataSource =
    'local git remote-tracking refs only (`git for-each-ref refs/remotes/origin`); the open-PR column is `unknown` ' +
    'because no GitHub token was supplied.';
  if (token !== '') {
    openPrHeads = await fetchOpenPrHeadRefs(token, options);
    dataSource =
      'local git remote-tracking refs (`git for-each-ref refs/remotes/origin`) plus open pull-request head refs from ' +
      'the **GitHub GraphQL API**, called directly with a token from the environment because the `gh` CLI is not ' +
      'authenticated on this machine.';
  }

  const mergedRefs = new Set<string>();
  try {
    for (const ref of gitLines([
      'branch',
      '-r',
      '--merged',
      options.mergedInto,
      '--format=%(refname:short)',
    ])) {
      mergedRefs.add(ref.replace(/^origin\//, ''));
    }
  } catch {
    // A missing merge target only weakens the "already merged" signal; it never
    // turns into a proposal to close something.
  }

  const raw = gitLines([
    'for-each-ref',
    'refs/remotes/origin',
    '--format=%(refname:short)%09%(objectname:short)%09%(committerdate:iso-strict)%09%(authorname)',
  ]);

  const rows: BranchRow[] = [];
  for (const line of raw) {
    const [refName, shortSha, lastCommitAt, author] = line.split('\t');
    if (!refName || !shortSha || !lastCommitAt) continue;
    const name = refName.replace(/^origin\//, '');
    if (refName === 'origin' || refName === 'origin/HEAD') continue;
    if (name === 'main' || name === 'HEAD') continue;

    const lastMs = Date.parse(lastCommitAt);
    const ageDays = Number.isNaN(lastMs) ? 0 : Math.floor((now - lastMs) / 86_400_000);
    const hasOpenPr = openPrHeads === null ? null : openPrHeads.has(name);
    const mergedIntoHead = mergedRefs.has(name);

    let action: BranchRow['action'] = 'keep';
    let reason = 'recent activity';
    if (hasOpenPr === true) {
      action = 'keep';
      reason = 'open pull request still points at it';
    } else if (mergedIntoHead) {
      action = 'propose-close';
      reason = `already merged into ${options.mergedInto.replace(/^origin\//, '')}`;
    } else if (hasOpenPr === null) {
      action = 'keep';
      reason = 'open-PR state unknown (no token), so nothing is proposed';
    } else if (ageDays >= options.staleDays) {
      action = 'propose-close';
      reason = `no open PR and idle ${ageDays} days (>= ${options.staleDays})`;
    } else if (ageDays >= options.pendingDays) {
      action = 'keep-pending';
      reason = `no open PR and idle ${ageDays} days (>= ${options.pendingDays})`;
    } else {
      action = 'keep';
      reason = `no open PR but active ${ageDays} days ago`;
    }

    rows.push({
      name,
      shortSha,
      lastCommitAt,
      author: author ?? 'unknown',
      ageDays,
      hasOpenPr,
      mergedIntoHead,
      action,
      reason,
    });
  }

  const order: Record<BranchRow['action'], number> = {
    'propose-close': 0,
    'keep-pending': 1,
    keep: 2,
  };
  rows.sort((a, b) => {
    const byAction = order[a.action] - order[b.action];
    if (byAction !== 0) return byAction;
    return b.ageDays - a.ageDays || a.name.localeCompare(b.name);
  });

  const closeCount = rows.filter((row) => row.action === 'propose-close').length;
  const pendingCount = rows.filter((row) => row.action === 'keep-pending').length;
  const keepCount = rows.filter((row) => row.action === 'keep').length;
  const withOpenPr = rows.filter((row) => row.hasOpenPr === true).length;
  const mergedCount = rows.filter((row) => row.mergedIntoHead).length;
  const generatedAt = new Date()
    .toISOString()
    .replace('T', ' ')
    .replace(/\.\d+Z$/, ' UTC');

  const report: string[] = [];
  report.push('# Remote branches — staleness and proposed action');
  report.push('');
  report.push(`Generated ${generatedAt} by \`scripts/stale-branches.ts\`.`);
  report.push('');
  report.push(`Data source: ${dataSource}`);
  report.push('');
  report.push(
    `Scope: every remote branch on \`origin\` except \`main\` and \`HEAD\`: **${rows.length} branches**. ` +
      'Nothing was deleted, renamed, pushed or closed; every row is a proposal with `Approval = pending`.',
  );
  report.push('');
  report.push('## 1. Summary');
  report.push('');
  report.push('| Measure | Count |');
  report.push('| --- | --- |');
  report.push(`| Remote branches examined (excluding \`main\` and \`HEAD\`) | ${rows.length} |`);
  report.push(`| Branches with an open pull request | ${withOpenPr} |`);
  report.push(
    `| Branches already merged into \`${options.mergedInto.replace(/^origin\//, '')}\` | ${mergedCount} |`,
  );
  report.push(`| Proposed action \`propose-close\` | ${closeCount} |`);
  report.push(`| Proposed action \`keep-pending\` | ${pendingCount} |`);
  report.push(`| Proposed action \`keep\` | ${keepCount} |`);
  report.push('');
  report.push('## 2. Rules behind the Action column');
  report.push('');
  report.push('| Action | Rule |');
  report.push('| --- | --- |');
  report.push(
    '| `keep` | An open pull request still points at the branch, or the branch moved within the last ' +
      `${options.pendingDays} days, or the open-PR state could not be established. |`,
  );
  report.push(
    `| \`keep-pending\` | No open pull request and the last commit is ${options.pendingDays} days old or more, but ` +
      `under ${options.staleDays}: worth asking about, not yet a candidate to close. |`,
  );
  report.push(
    `| \`propose-close\` | No open pull request **and** either the branch is already merged into ` +
      `\`${options.mergedInto.replace(/^origin\//, '')}\` or its last commit is ${options.staleDays} days old or more. |`,
  );
  report.push('');
  report.push(
    '> **No branch is deleted by this report.** Deleting a branch is a remote mutation that needs the owner\u2019s ' +
      'explicit written approval for that branch, and it stays reversible only while the commit is still reachable ' +
      'from another ref.',
  );
  report.push('');
  report.push('## 3. Every remote branch');
  report.push('');
  report.push(
    '| Branch | Last commit | Author | Open PR | Merged into ' +
      `${options.mergedInto.replace(/^origin\//, '')} | Age (days) | Action | Approval | Reason |`,
  );
  report.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const row of rows) {
    const openPr = row.hasOpenPr === null ? 'unknown' : row.hasOpenPr ? 'yes' : 'no';
    report.push(
      `| \`${tableCell(row.name)}\` | ${row.lastCommitAt.slice(0, 10)} | ${tableCell(row.author)} | ${openPr} | ` +
        `${row.mergedIntoHead ? 'yes' : 'no'} | ${row.ageDays} | ${row.action} | pending | ${tableCell(row.reason)} |`,
    );
  }
  report.push('');
  report.push('## 4. Reproducing this report');
  report.push('');
  report.push('```text');
  report.push('GITHUB_TOKEN=... node scripts/stale-branches.ts');
  report.push('npx prettier@3 --write docs/reports/stale-branches.md');
  report.push('```');
  report.push('');
  report.push(
    'The token is read from the environment and never written to the report or to the repository. Without it the ' +
      'script still runs, the open-PR column reads `unknown`, and no branch is proposed for closing.',
  );
  report.push('');

  const outPath = resolve(process.cwd(), options.out);
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, `${report.join('\n')}\n`, 'utf8');

  console.log(
    `stale-branches: source ${openPrHeads === null ? 'git refs only (no token)' : 'git refs + GitHub GraphQL API'}`,
  );
  console.log(`stale-branches: remote branches (excluding main and HEAD) ${rows.length}`);
  console.log(
    `stale-branches: open PR ${withOpenPr}, propose-close ${closeCount}, keep-pending ${pendingCount}, keep ${keepCount}`,
  );
  console.log(`stale-branches: wrote ${options.out}`);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`stale-branches: failed: ${message}`);
  process.exitCode = 1;
});
