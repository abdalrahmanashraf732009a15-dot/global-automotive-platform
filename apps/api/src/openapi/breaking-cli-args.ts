/**
 * Argument parsing for `scripts/check-openapi-breaking.ts`, kept pure so the
 * invocation forms CI and the docs use are unit-tested instead of discovered
 * by a red pipeline.
 *
 * pnpm forwards everything after the script name verbatim, including a bare
 * `--` separator (npm strips it, pnpm does not), so
 * `pnpm --filter @gap/api openapi:breaking -- --base <ref>` hands the script
 * `['--', '--base', '<ref>']`. Accepting that form alongside the canonical
 * pnpm form (`... openapi:breaking --base <ref>`) and `--base=<ref>` means
 * the documented command and the CI command cannot silently diverge again.
 *
 * Anything else returns null and the caller exits 2: a missing, empty, or
 * flag-like ref, unknown flags, duplicates, or extra arguments never reach
 * the comparison, so the gate fails closed rather than comparing nothing.
 */
export function parseBaseArgument(args: readonly string[]): string | null {
  let rest = [...args];
  while (rest[0] === '--') rest = rest.slice(1);

  let ref: string | undefined;
  if (rest.length === 2 && rest[0] === '--base') {
    ref = rest[1];
  } else if (rest.length === 1 && rest[0].startsWith('--base=')) {
    ref = rest[0].slice('--base='.length);
  }
  if (!ref || ref.startsWith('-')) return null;
  return ref;
}
