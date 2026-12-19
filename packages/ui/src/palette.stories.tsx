/**
 * The palette, measured on the surface each colour is for.
 *
 * These two stories documented the retired WERKS palette: a #0B0C0D dark page,
 * an #f3f3f1 foreground and an #8c9299 dim grey, none of which the token sheet
 * holds any more. They kept rendering those light-on-dark pairs on a hard-coded
 * dark canvas, so axe measured them against a surface the app does not have and
 * reported contrast failures in colours that are no longer in the build.
 *
 * They now document what the tokens actually hold: the studio stage, which is
 * the identity's one dark surface, and the values that were measured on the
 * light page and rejected. Every ratio below is computed from the hex values
 * with the WCAG relative-luminance formula; check-contrast.mjs re-measures the
 * pairs the site itself uses on every build.
 */
import type { Meta } from '@storybook/react';
import type { CSSProperties, ReactNode } from 'react';

const meta: Meta = { title: 'Palette' };
export default meta;

const Rows = ({ children }: { children: ReactNode }) => (
  <ul style={{ listStyle: 'none', padding: 0, display: 'grid', gap: 8, margin: 0 }}>{children}</ul>
);

const Row = ({
  swatch,
  hex,
  pair,
  ratio,
}: {
  swatch: string;
  hex: string;
  pair: string;
  ratio: string;
}) => (
  <li
    style={{
      display: 'grid',
      gridTemplateColumns: '24px auto auto 1fr',
      columnGap: 12,
      alignItems: 'center',
    }}
  >
    <span
      aria-hidden
      style={{
        width: 24,
        height: 24,
        flex: '0 0 24px',
        background: swatch,
        border: '1px solid #7e8ca366',
        borderRadius: 4,
      }}
    />
    <code style={{ fontFamily: 'var(--gap-font-mono)' }}>{hex}</code>
    <span>{pair}</span>
    <span style={{ color: 'var(--palette-row-dim)' }}>{ratio}</span>
  </li>
);

export const DarkSurfaceOnly = () => (
  <div
    style={
      {
        display: 'grid',
        gap: 16,
        maxWidth: 720,
        background: 'var(--gap-surface-inverse)',
        color: 'var(--gap-fg-inverse)',
        padding: 24,
        borderRadius: 'var(--gap-radius-lg)',
        '--palette-row-dim': 'var(--gap-fg-inverse-dim)',
      } as CSSProperties
    }
  >
    <p style={{ margin: 0 }}>
      The studio stage is the identity&apos;s one dark surface (--gap-surface-inverse, #0B1526). Its
      colours are measured against that surface and nothing else; every other screen in the app is
      light. These are the pairs the studio renders, each ratio computed from the hex values.
    </p>
    <Rows>
      <Row
        swatch="#eaf0fa"
        hex="#eaf0fa"
        pair="--gap-fg-inverse on --gap-surface-inverse"
        ratio="15.96:1"
      />
      <Row
        swatch="#a9b6c9"
        hex="#a9b6c9"
        pair="--gap-fg-inverse-dim on --gap-surface-inverse"
        ratio="8.89:1"
      />
      <Row
        swatch="#7fa9ff"
        hex="#7fa9ff"
        pair="--gap-inverse-accent on --gap-surface-inverse"
        ratio="7.85:1"
      />
      <Row
        swatch="#93a0b3"
        hex="#93a0b3"
        pair="--gap-studio-label on --gap-studio-card"
        ratio="5.49:1"
      />
      <Row
        swatch="#4f9dff"
        hex="#4f9dff"
        pair="--gap-studio-value on --gap-studio-card"
        ratio="5.69:1"
      />
      <Row
        swatch="#3ecf8e"
        hex="#3ecf8e"
        pair="--gap-studio-note on --gap-studio-card"
        ratio="7.29:1"
      />
      <Row
        swatch="#28c8e5"
        hex="#04222b"
        pair="--gap-studio-cyan-ink on --gap-studio-cyan"
        ratio="8.26:1"
      />
    </Rows>
  </div>
);

export const NotForLightSurfaces = () => (
  <div
    style={
      {
        display: 'grid',
        gap: 16,
        maxWidth: 720,
        '--palette-row-dim': 'var(--gap-fg-dim)',
      } as CSSProperties
    }
  >
    <p style={{ margin: 0 }}>
      The light page is the surface the identity is built on, and these are the values that were
      measured on it and rejected. They are recorded so the next person does not have to rediscover
      them: each one sits under the 4.5:1 floor for normal text, and the token that carries the same
      job beside it.
    </p>
    <Rows>
      <Row
        swatch="#1d6bfb"
        hex="#1d6bfb"
        pair="#1D6BFB as text on --gap-bg"
        ratio="4.15:1 — rejected; text uses --gap-accent-text #1A5FD8 (5.14:1)"
      />
      <Row
        swatch="#8c9299"
        hex="#8c9299"
        pair="#8C9299 on --gap-surface"
        ratio="3.14:1 — rejected; --gap-fg-dim #5B6472 (5.98:1)"
      />
      <Row
        swatch="#8c9299"
        hex="#8c9299"
        pair="#8C9299 on --gap-bg"
        ratio="2.82:1 — rejected; --gap-fg-dim #5B6472 (5.38:1)"
      />
      <Row
        swatch="#f3f3f1"
        hex="#f3f3f1"
        pair="#F3F3F1 on --gap-surface"
        ratio="1.11:1 — the retired dark-identity foreground, invisible on the light page (1.00:1 on --gap-bg); ink is --gap-fg #0B1B33 (17.23:1)"
      />
    </Rows>
  </div>
);
