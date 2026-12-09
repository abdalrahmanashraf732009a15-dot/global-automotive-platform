/**
 * The VISION brand mark: a drawn car outline over the wordmark.
 *
 * One component for the header and the footer, so the identity is spelled the
 * same way everywhere. The wrapper link supplies the layout class (.brand or
 * .site-foot-brand); this renders only the mark and the word. The SVG is
 * decorative (aria-hidden): the wordmark beside it carries the name, and a
 * screen reader that read both would say it twice.
 */
export function BrandMark() {
  return (
    <>
      <svg
        className="brand-mark"
        viewBox="0 0 46 19"
        width={46}
        height={19}
        aria-hidden="true"
        focusable="false"
      >
        <path
          d="M2.4 15.2c0-1.6 1.2-2.3 3.2-2.6l5-.7c2.8-3.7 6.4-5.6 10.4-5.6 4.2 0 7.6 1.8 10 4.8l7.4 1.3c3.2.5 5.2 1.2 5.2 3"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M13.2 11.6c2.4-3 5.2-4.2 8-4.2 3 0 5.6 1.2 7.8 3.8"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.1"
          strokeLinecap="round"
          opacity="0.6"
        />
      </svg>
      <span className="brand-word">VISION</span>
    </>
  );
}
