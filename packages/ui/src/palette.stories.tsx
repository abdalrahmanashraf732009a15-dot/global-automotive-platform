/**
 * WERKS palette, measured on the surface it is designed for.
 *
 * These colours are dark-only. The application never renders them on a light
 * surface, and Storybook's canvas is set to #0B0C0D for the same reason (see
 * .storybook/preview.ts). The last story here spells out what happens if they
 * are ever put on white, so the limitation is visible instead of hidden.
 */
import type { Meta } from '@storybook/react';
import type { ReactNode } from 'react';

const meta: Meta = { title: 'Palette' };
export default meta;

const Rows = ({ children }: { children: ReactNode }) => (
  <ul style={{ listStyle: 'none', padding: 0, display: 'grid', gap: 8, margin: 0 }}>{children}</ul>
);

export const DarkSurfaceOnly = () => (
  <div style={{ display: 'grid', gap: 16, maxWidth: 720 }}>
    <p style={{ margin: 0 }}>
      The WERKS palette is dark-only: every colour below is measured against the #0B0C0D page
      surface and the #101214 card surface, which is where the app renders them.
    </p>
    <Rows>
      <li style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <span
          aria-hidden
          style={{
            width: 24,
            height: 24,
            flex: '0 0 24px',
            background: '#0B0C0D',
            border: '1px solid #ffffff33',
          }}
        />
        <code style={{ fontFamily: 'var(--gap-font-mono)' }}>#f3f3f1</code>
        <span>--gap-fg on --gap-bg</span>
        <span style={{ color: 'var(--gap-fg-dim)' }}>17.62:1 on bg</span>
      </li>
      <li style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <span
          aria-hidden
          style={{
            width: 24,
            height: 24,
            flex: '0 0 24px',
            background: '#101214',
            border: '1px solid #ffffff33',
          }}
        />
        <code style={{ fontFamily: 'var(--gap-font-mono)' }}>#f3f3f1</code>
        <span>--gap-fg on --gap-surface</span>
        <span style={{ color: 'var(--gap-fg-dim)' }}>16.9:1 on surface</span>
      </li>
      <li style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <span
          aria-hidden
          style={{
            width: 24,
            height: 24,
            flex: '0 0 24px',
            background: '#0B0C0D',
            border: '1px solid #ffffff33',
          }}
        />
        <code style={{ fontFamily: 'var(--gap-font-mono)' }}>#8c9299</code>
        <span>--gap-fg-dim on --gap-bg</span>
        <span style={{ color: 'var(--gap-fg-dim)' }}>6.23:1 on bg</span>
      </li>
      <li style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <span
          aria-hidden
          style={{
            width: 24,
            height: 24,
            flex: '0 0 24px',
            background: '#101214',
            border: '1px solid #ffffff33',
          }}
        />
        <code style={{ fontFamily: 'var(--gap-font-mono)' }}>#8c9299</code>
        <span>--gap-fg-dim on --gap-surface</span>
        <span style={{ color: 'var(--gap-fg-dim)' }}>5.98:1 on surface</span>
      </li>
      <li style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <span
          aria-hidden
          style={{
            width: 24,
            height: 24,
            flex: '0 0 24px',
            background: '#0B0C0D',
            border: '1px solid #ffffff33',
          }}
        />
        <code style={{ fontFamily: 'var(--gap-font-mono)' }}>#e5430f</code>
        <span>--gap-accent on --gap-bg</span>
        <span style={{ color: 'var(--gap-fg-dim)' }}>4.79:1 on bg</span>
      </li>
      <li style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <span
          aria-hidden
          style={{
            width: 24,
            height: 24,
            flex: '0 0 24px',
            background: '#101214',
            border: '1px solid #ffffff33',
          }}
        />
        <code style={{ fontFamily: 'var(--gap-font-mono)' }}>#e5430f</code>
        <span>--gap-accent on --gap-surface</span>
        <span style={{ color: 'var(--gap-fg-dim)' }}>4.6:1 on surface</span>
      </li>
      <li style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <span
          aria-hidden
          style={{
            width: 24,
            height: 24,
            flex: '0 0 24px',
            background: '#e5430f',
            border: '1px solid #ffffff33',
          }}
        />
        <code style={{ fontFamily: 'var(--gap-font-mono)' }}>#0b0c0d</code>
        <span>--gap-accent-ink on --gap-accent</span>
        <span style={{ color: 'var(--gap-fg-dim)' }}>4.79:1 on accent fill</span>
      </li>
      <li style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <span
          aria-hidden
          style={{
            width: 24,
            height: 24,
            flex: '0 0 24px',
            background: '#f0521e',
            border: '1px solid #ffffff33',
          }}
        />
        <code style={{ fontFamily: 'var(--gap-font-mono)' }}>#0b0c0d</code>
        <span>--gap-fg on --gap-accent (hover)</span>
        <span style={{ color: 'var(--gap-fg-dim)' }}>5.53:1 on accent hover</span>
      </li>
      <li style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <span
          aria-hidden
          style={{
            width: 24,
            height: 24,
            flex: '0 0 24px',
            background: '#0B0C0D',
            border: '1px solid #ffffff33',
          }}
        />
        <code style={{ fontFamily: 'var(--gap-font-mono)' }}>#ff9d9d</code>
        <span>--gap-error on --gap-bg</span>
        <span style={{ color: 'var(--gap-fg-dim)' }}>9.85:1 on bg</span>
      </li>
      <li style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <span
          aria-hidden
          style={{
            width: 24,
            height: 24,
            flex: '0 0 24px',
            background: '#101214',
            border: '1px solid #ffffff33',
          }}
        />
        <code style={{ fontFamily: 'var(--gap-font-mono)' }}>#ff9d9d</code>
        <span>--gap-error on --gap-surface</span>
        <span style={{ color: 'var(--gap-fg-dim)' }}>9.44:1 on surface</span>
      </li>
      <li style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <span
          aria-hidden
          style={{
            width: 24,
            height: 24,
            flex: '0 0 24px',
            background: '#0f2a1b',
            border: '1px solid #ffffff33',
          }}
        />
        <code style={{ fontFamily: 'var(--gap-font-mono)' }}>#b9f6ce</code>
        <span>badge verified</span>
        <span style={{ color: 'var(--gap-fg-dim)' }}>12.53:1 on badge fill</span>
      </li>
      <li style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <span
          aria-hidden
          style={{
            width: 24,
            height: 24,
            flex: '0 0 24px',
            background: '#3a2c05',
            border: '1px solid #ffffff33',
          }}
        />
        <code style={{ fontFamily: 'var(--gap-font-mono)' }}>#ffd98a</code>
        <span>badge warning</span>
        <span style={{ color: 'var(--gap-fg-dim)' }}>10.08:1 on badge fill</span>
      </li>
      <li style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <span
          aria-hidden
          style={{
            width: 24,
            height: 24,
            flex: '0 0 24px',
            background: '#2a1111',
            border: '1px solid #ffffff33',
          }}
        />
        <code style={{ fontFamily: 'var(--gap-font-mono)' }}>#ffd7d7</code>
        <span>alert error</span>
        <span style={{ color: 'var(--gap-fg-dim)' }}>13.44:1 on alert fill</span>
      </li>
      <li style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <span
          aria-hidden
          style={{
            width: 24,
            height: 24,
            flex: '0 0 24px',
            background: '#0B0C0D',
            border: '1px solid #ffffff33',
          }}
        />
        <code style={{ fontFamily: 'var(--gap-font-mono)' }}>#ffc400</code>
        <span>--gap-yellow on --gap-bg</span>
        <span style={{ color: 'var(--gap-fg-dim)' }}>12.26:1 on bg</span>
      </li>
      <li style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <span
          aria-hidden
          style={{
            width: 24,
            height: 24,
            flex: '0 0 24px',
            background: '#0B0C0D',
            border: '1px solid #ffffff33',
          }}
        />
        <code style={{ fontFamily: 'var(--gap-font-mono)' }}>#22c55e</code>
        <span>--gap-green on --gap-bg</span>
        <span style={{ color: 'var(--gap-fg-dim)' }}>8.59:1 on bg</span>
      </li>
      <li style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <span
          aria-hidden
          style={{
            width: 24,
            height: 24,
            flex: '0 0 24px',
            background: '#0B0C0D',
            border: '1px solid #ffffff33',
          }}
        />
        <code style={{ fontFamily: 'var(--gap-font-mono)' }}>#ef4444</code>
        <span>--gap-error(red) on --gap-bg</span>
        <span style={{ color: 'var(--gap-fg-dim)' }}>5.2:1 on bg</span>
      </li>
    </Rows>
  </div>
);

export const NotForLightSurfaces = () => (
  <div style={{ display: 'grid', gap: 16, maxWidth: 720 }}>
    <p style={{ margin: 0 }}>
      The same tokens measured on a white page. None of them is intended for a light surface, and no
      screen in the app uses one: the light foreground reaches only 1.11:1 on #FFFFFF and the dimmed
      grey 3.14:1, both below AA for normal text. If a component ever has to sit on a light surface,
      that is a real defect to fix in the palette, not something a Storybook background can cover.
    </p>
    <Rows>
      <li style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <span
          aria-hidden
          style={{
            width: 24,
            height: 24,
            flex: '0 0 24px',
            background: '#f3f3f1',
            border: '1px solid #ffffff33',
          }}
        />
        <code style={{ fontFamily: 'var(--gap-font-mono)' }}>#f3f3f1</code>
        <span>--gap-fg on #FFFFFF</span>
        <span style={{ color: 'var(--gap-fg-dim)' }}>1.11:1 — FAILS AA</span>
      </li>
      <li style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <span
          aria-hidden
          style={{
            width: 24,
            height: 24,
            flex: '0 0 24px',
            background: '#8c9299',
            border: '1px solid #ffffff33',
          }}
        />
        <code style={{ fontFamily: 'var(--gap-font-mono)' }}>#8c9299</code>
        <span>--gap-fg-dim on #FFFFFF</span>
        <span style={{ color: 'var(--gap-fg-dim)' }}>3.14:1 — FAILS AA</span>
      </li>
      <li style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <span
          aria-hidden
          style={{
            width: 24,
            height: 24,
            flex: '0 0 24px',
            background: '#e5430f',
            border: '1px solid #ffffff33',
          }}
        />
        <code style={{ fontFamily: 'var(--gap-font-mono)' }}>#e5430f</code>
        <span>--gap-accent on #FFFFFF</span>
        <span style={{ color: 'var(--gap-fg-dim)' }}>4.08:1 — FAILS AA for normal text</span>
      </li>
    </Rows>
  </div>
);
