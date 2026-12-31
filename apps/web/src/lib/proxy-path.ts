/**
 * A catch-all proxy path, made safe to join onto an API prefix.
 *
 * Segments arrive URL-decoded by the router, so a segment can itself contain
 * a slash (`..%2f..%2fmetrics` decodes to `../../metrics`). Joining that
 * verbatim would walk out of the proxy's own prefix into unrelated API
 * routes with the visitor's session. Refuse any segment that is empty, a
 * dot segment, or carries a separator/control character after decoding, and
 * re-encode what remains so the upstream path has exactly the segments the
 * browser asked for. Returns null when the path must be refused.
 */
export function safeProxyPath(path: string[]): string | null {
  if (!Array.isArray(path) || path.length === 0) return null;
  const segments: string[] = [];
  for (const raw of path) {
    let segment = raw;
    // Decode repeatedly so double-encoded separators cannot slip through.
    for (let i = 0; i < 3; i++) {
      try {
        const decoded = decodeURIComponent(segment);
        if (decoded === segment) break;
        segment = decoded;
      } catch {
        return null;
      }
    }
    if (
      segment === '' ||
      segment === '.' ||
      segment === '..' ||
      /[/\\?#]/.test(segment) ||
      [...segment].some((ch) => ch.charCodeAt(0) < 0x20 || ch.charCodeAt(0) === 0x7f)
    ) {
      return null;
    }
    segments.push(encodeURIComponent(segment));
  }
  return segments.join('/');
}
