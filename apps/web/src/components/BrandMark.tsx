/**
 * The VISION brand mark: two open chevrons, the frame's own drawing.
 *
 * Traced from the owner's reference (ref-01) rather than drawn by hand: two
 * nested V strokes with straight edges, a sharp mitered apex and flat tops, the
 * back one lighter and the front one in the ink, offset right and down. No
 * curve anywhere, because the reference has none. Decorative (aria-hidden): the
 * wordmark beside it carries the name, so a screen reader never hears it twice.
 */
export function BrandMark() {
  return (
    <>
      <svg
        className="brand-mark"
        viewBox="-1 -1 35 32"
        width={33}
        height={30}
        aria-hidden="true"
        focusable="false"
      >
        <path
          className="chev chev-back"
          d="M2.2 1.4 13.6 23.2 25 1.4"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.6"
          strokeLinecap="butt"
          strokeLinejoin="miter"
          opacity="0.55"
        />
        <path
          className="chev chev-front"
          d="M7.4 3.4 18.8 25.2 30.2 3.4"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.6"
          strokeLinecap="butt"
          strokeLinejoin="miter"
        />
      </svg>
      <span className="brand-word">VISION</span>
    </>
  );
}
