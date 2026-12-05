/**
 * Resolve a path that sits relative to the script file, from that script's own URL.
 *
 * `new URL(rel, import.meta.url).pathname` is not a file path. On Windows a file URL's
 * pathname is `/C:/Users/...`, with a slash before the drive letter, and `mkdirSync` and
 * `readFileSync` cannot use it: `mkdirSync(dir, { recursive: true })` throws
 * `ENOENT ... mkdir 'C:\Users\...'` because the string it was handed is not the path it
 * reports. On Linux the two spellings happen to be the same string, which is why this passed
 * CI for months and only failed on a Windows machine.
 *
 * `options.windows` exists so a Linux CI run can assert the Windows result instead of
 * trusting it: it is Node's own `fileURLToPath(url, { windows: true })`, not a re-implementation.
 */
import { fileURLToPath } from 'node:url';

export function pathFromScript(relativePath, scriptUrl, options = {}) {
  const url = new URL(relativePath, scriptUrl);
  return options.windows ? fileURLToPath(url, { windows: true }) : fileURLToPath(url);
}
