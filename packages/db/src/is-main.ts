import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * True when this module was invoked directly, rather than imported.
 *
 * The old guard compared `import.meta.url` to a hand-built `file://${process.argv[1]}`. That
 * holds on Linux, where argv[1] is already an absolute posix path, and never holds on Windows,
 * where argv[1] is `C:\Users\...` so the string reads `file://C:\Users\...` while
 * `import.meta.url` reads `file:///C:/Users/...`. The seed then exited 0 having seeded nothing,
 * which is worse than failing: nothing reported an error.
 *
 * Comparing real paths instead makes both sides the same form on every platform.
 */
export function isDirectInvocation(moduleUrl: string, argv1: string | undefined): boolean {
  if (!argv1) return false;
  return fileURLToPath(moduleUrl) === resolve(argv1);
}
