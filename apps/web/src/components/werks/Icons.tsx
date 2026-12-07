/**
 * The line icons the identity needs, drawn inline.
 *
 * They are stroke-only and inherit currentColor, so they take the colour of the
 * text they sit next to and cost no image request. Each one is aria-hidden: the
 * label beside it already says what it means, and a screen reader reading both
 * would say it twice.
 */

type IconProps = { className?: string };

const BASE = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.7,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  focusable: 'false' as const,
};

/** Crossed tools: the service bay. */
function Services() {
  return (
    <svg {...BASE}>
      <path d="M3.6 20.4l6.6-6.6" />
      <path d="M13.8 10.2l6.6-6.6" />
      <circle cx="4.8" cy="19.2" r="1.8" />
      <path d="M16.4 3.4l4.2 4.2" />
    </svg>
  );
}

/** A gauge: the technology in the car. */
function Tech() {
  return (
    <svg {...BASE}>
      <path d="M4 17a8 8 0 1 1 16 0" />
      <path d="M12 17l4.2-4.6" />
      <circle cx="12" cy="17" r="1.3" />
    </svg>
  );
}

/** A shield with a tick: the guarantee. */
function Quality() {
  return (
    <svg {...BASE}>
      <path d="M12 3.2l7 2.9v5.4c0 4.4-2.9 7.7-7 9.3-4.1-1.6-7-4.9-7-9.3V6.1z" />
      <path d="M9.2 12l2.2 2.2 3.6-4" />
    </svg>
  );
}

/** A headset: the support line. */
function Support() {
  return (
    <svg {...BASE}>
      <path d="M4.2 14.4v-2.2a7.8 7.8 0 0 1 15.6 0v2.2" />
      <rect x="2.4" y="13.2" width="4.2" height="6.4" rx="2.1" />
      <rect x="17.4" y="13.2" width="4.2" height="6.4" rx="2.1" />
      <path d="M19.5 19.6v.3a2.4 2.4 0 0 1-2.4 2.4h-3" />
    </svg>
  );
}

/** A car in profile: the build itself. */
function Car() {
  return (
    <svg {...BASE}>
      <path d="M3.4 15.4h17.2" />
      <path d="M4.8 15.4l1.7-4.3a2.7 2.7 0 0 1 2.5-1.7h6a2.7 2.7 0 0 1 2.5 1.7l1.7 4.3" />
      <path d="M6.1 15.4v1.9M17.9 15.4v1.9" />
      <circle cx="8.2" cy="17.9" r="1.7" />
      <circle cx="15.8" cy="17.9" r="1.7" />
    </svg>
  );
}

const ICONS = {
  services: Services,
  tech: Tech,
  quality: Quality,
  support: Support,
  guarantee: Quality,
  car: Car,
};

export type FeatureIconName = keyof typeof ICONS;

/** One of the four feature-bar marks, chosen by the key the message file uses. */
export function FeatureIcon({ name }: { name: string }) {
  const Icon = ICONS[name as FeatureIconName] ?? Services;
  return <Icon />;
}

/** The chevron a link carries. The stylesheet mirrors it under [dir='rtl']. */
export function Chev({ className }: IconProps) {
  return (
    <svg className={className} {...BASE} strokeWidth={2}>
      <path d="M9.5 5.5l6.5 6.5-6.5 6.5" />
    </svg>
  );
}
