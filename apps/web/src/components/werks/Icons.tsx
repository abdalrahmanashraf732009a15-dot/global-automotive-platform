/**
 * The line icons the identity needs, drawn inline.
 *
 * They are stroke-only and inherit currentColor, so they take the colour of the
 * text they sit next to and cost no image request. Each one is aria-hidden: the
 * label beside it already says what it means, and a screen reader reading both
 * would say it twice.
 */

type IconProps = { className?: string };

/*
 * One <svg> for every mark in this file, so the size and the class cannot be
 * forgotten one icon at a time. An SVG with a viewBox and no width paints at the
 * width of its container, which is how the four feature icons once filled the
 * home page; scripts/icon-sizing.test.mjs fails the build if any SVG in src/
 * arrives without a class and both dimensions.
 */
function Svg({
  children,
  className,
  strokeWidth = 1.7,
}: {
  children: React.ReactNode;
  className?: string;
  strokeWidth?: number;
}) {
  return (
    <svg
      className={className ? `icon ${className}` : 'icon'}
      viewBox="0 0 24 24"
      width={24}
      height={24}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

/** Crossed tools: the service bay. */
function Services() {
  return (
    <Svg>
      <path d="M3.6 20.4l6.6-6.6" />
      <path d="M13.8 10.2l6.6-6.6" />
      <circle cx="4.8" cy="19.2" r="1.8" />
      <path d="M16.4 3.4l4.2 4.2" />
    </Svg>
  );
}

/** A gauge: the technology in the car. */
function Tech() {
  return (
    <Svg>
      <path d="M4 17a8 8 0 1 1 16 0" />
      <path d="M12 17l4.2-4.6" />
      <circle cx="12" cy="17" r="1.3" />
    </Svg>
  );
}

/** A shield with a tick: the guarantee. */
function Quality() {
  return (
    <Svg>
      <path d="M12 3.2l7 2.9v5.4c0 4.4-2.9 7.7-7 9.3-4.1-1.6-7-4.9-7-9.3V6.1z" />
      <path d="M9.2 12l2.2 2.2 3.6-4" />
    </Svg>
  );
}

/** A headset: the support line. */
function Support() {
  return (
    <Svg>
      <path d="M4.2 14.4v-2.2a7.8 7.8 0 0 1 15.6 0v2.2" />
      <rect x="2.4" y="13.2" width="4.2" height="6.4" rx="2.1" />
      <rect x="17.4" y="13.2" width="4.2" height="6.4" rx="2.1" />
      <path d="M19.5 19.6v.3a2.4 2.4 0 0 1-2.4 2.4h-3" />
    </Svg>
  );
}

const ICONS = { services: Services, tech: Tech, quality: Quality, support: Support };

export type FeatureIconName = keyof typeof ICONS;

/**
 * One of the four feature-bar marks, chosen by the key the message file uses.
 * The tile around it is the size that matters: the mark inside stays at 20px.
 */
export function FeatureIcon({ name }: { name: string }) {
  const Icon = ICONS[name as FeatureIconName] ?? Services;
  return (
    <span className="feature-icon">
      <Icon />
    </span>
  );
}

/** The chevron a link carries. The stylesheet mirrors it under [dir='rtl']. */
export function Chev({ className }: IconProps) {
  return (
    <Svg className={className} strokeWidth={2}>
      <path d="M9.5 5.5l6.5 6.5-6.5 6.5" />
    </Svg>
  );
}
