import { Fragment } from 'react';

/**
 * Bidi isolation for mixed Arabic/Latin text.
 *
 * Arabic UI copy carries Latin runs: generation codes (E30, G82), brand and part
 * names (Brembo, Akrapovič), measurements (20 inch). Left inline, the bidi
 * algorithm reorders the neutral characters around them, so a code can end up on
 * the wrong side of the sentence it belongs to. Every Latin run is therefore
 * wrapped in <bdi dir="ltr" lang="en">: isolated from the Arabic around it, and
 * pronounced in English by a screen reader.
 *
 * The split happens on the rendered string, not on the message keys, so a
 * translator can add a Latin term to any string and it is isolated without a
 * code change.
 */
const LATIN_RUN =
  /[\p{Script=Latin}\p{Nd}][\p{Script=Latin}\p{Nd} .,+'’&/×:-]*[\p{Script=Latin}\p{Nd}]|[\p{Script=Latin}\p{Nd}]/gu;

/** One Latin term, isolated. Use it when the term is a whole message value. */
export function Latin({ children }: { children: React.ReactNode }) {
  return (
    <bdi dir="ltr" lang="en">
      {children}
    </bdi>
  );
}

/** A sentence that may mix Arabic and Latin: every Latin run is isolated. */
export function Mixed({ text }: { text: string }) {
  const out: React.ReactNode[] = [];
  let last = 0;
  let key = 0;
  LATIN_RUN.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = LATIN_RUN.exec(text)) !== null) {
    if (m.index > last) out.push(<Fragment key={key++}>{text.slice(last, m.index)}</Fragment>);
    out.push(<Latin key={key++}>{m[0]}</Latin>);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(<Fragment key={key++}>{text.slice(last)}</Fragment>);
  return <>{out}</>;
}
