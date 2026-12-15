import type { Html } from './jsx';

/**
 * The JSX namespace the API compiles templates against.
 *
 * There is no React here: the factory is `h` from `./jsx` and the fragment factory is
 * `Fragment` (both set in `apps/api/tsconfig.json`). An element is the markup it
 * produced. Intrinsic tags are typed loosely on purpose — the runtime decides what an
 * attribute means, and `h` escapes every value it writes.
 *
 * The file name is not `jsx.d.ts` on purpose: TypeScript drops a `.d.ts` that sits
 * next to a `.ts` with the same base name, and `jsx.ts` is the runtime itself.
 */
declare global {
  namespace JSX {
    type Element = Html;
    interface ElementChildrenAttribute {
      children: unknown;
    }
    interface IntrinsicElements {
      [tag: string]: Record<string, unknown>;
    }
  }
}
