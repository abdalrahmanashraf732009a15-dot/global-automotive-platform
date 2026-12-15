import { Child, Html, h } from './jsx';
import type { Locale } from './types';

/**
 * The shared shell for all four messages.
 *
 * Email is not the web: the shell is a table, the styles are inline, and the font is a
 * system stack. Custom fonts do not load in most clients (the brand's IBM Plex is
 * self-hosted on the site and would silently fall back), and a stylesheet in <head>
 * is dropped by Gmail, so everything that has to survive is written on the element.
 */
export const FONT_STACK =
  "'Segoe UI', 'Noto Naskh Arabic', 'Noto Sans Arabic', Tahoma, Arial, sans-serif";

const COLORS = {
  ink: '#0f172a',
  body: '#334155',
  muted: '#64748b',
  blue: '#1d4ed8',
  page: '#f1f5f9',
  card: '#ffffff',
  border: '#e2e8f0',
  quote: '#f8fafc',
};

const RESET = { margin: '0', padding: '0' };

export interface LayoutProps {
  locale: Locale;
  /** The document title, which is also the tab title in a webmail client. */
  title: string;
  /** The line a client shows next to the subject in the inbox list; hidden in the body. */
  preheader: string;
  heading: string;
  body: Child;
  footer: string;
}

export function EmailLayout(props: LayoutProps): Html {
  const rtl = props.locale === 'ar';
  const align = rtl ? 'right' : 'left';
  return (
    <html lang={props.locale} dir={rtl ? 'rtl' : 'ltr'}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="light only" />
        <title>{props.title}</title>
      </head>
      <body style={{ ...RESET, background: COLORS.page, fontFamily: FONT_STACK }}>
        <div
          style={{
            display: 'none',
            maxHeight: '0',
            overflow: 'hidden',
            opacity: '0',
            color: COLORS.page,
          }}
        >
          {props.preheader}
        </div>
        <table role="presentation" width="100%" cellPadding={0} cellSpacing={0} border={0}>
          <tr>
            <td align="center" style={{ padding: '24px 12px' }}>
              <table
                role="presentation"
                width="100%"
                cellPadding={0}
                cellSpacing={0}
                border={0}
                style={{
                  maxWidth: '600px',
                  background: COLORS.card,
                  border: `1px solid ${COLORS.border}`,
                  borderRadius: '16px',
                }}
              >
                <tr>
                  <td style={{ padding: '28px 28px 0', textAlign: align }}>
                    <div
                      style={{
                        fontSize: '18px',
                        fontWeight: '700',
                        letterSpacing: '0.14em',
                        color: COLORS.ink,
                        fontFamily: FONT_STACK,
                      }}
                    >
                      VISION
                    </div>
                  </td>
                </tr>
                <tr>
                  <td style={{ padding: '18px 28px 0', textAlign: align }}>
                    <h1
                      style={{
                        ...RESET,
                        marginBottom: '12px',
                        fontSize: '24px',
                        lineHeight: '1.35',
                        fontWeight: '700',
                        color: COLORS.ink,
                        fontFamily: FONT_STACK,
                      }}
                    >
                      {props.heading}
                    </h1>
                    {props.body}
                  </td>
                </tr>
                <tr>
                  <td
                    style={{
                      padding: '8px 28px 28px',
                      textAlign: align,
                      fontSize: '13px',
                      lineHeight: '1.7',
                      color: COLORS.muted,
                      fontFamily: FONT_STACK,
                    }}
                  >
                    {props.footer}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>
  );
}

export function Paragraph(props: { text: Child; muted?: boolean }): Html {
  return (
    <p
      style={{
        ...RESET,
        marginBottom: '14px',
        fontSize: '16px',
        lineHeight: '1.75',
        color: props.muted ? COLORS.muted : COLORS.body,
        fontFamily: FONT_STACK,
      }}
    >
      {props.text}
    </p>
  );
}

/** A list rendered as table rows: Gmail keeps a table's spacing, a <ul> loses its bullets. */
export function Bullets(props: { items: string[] }): Html {
  return (
    <table role="presentation" width="100%" cellPadding={0} cellSpacing={0} border={0}>
      <tbody>
        {props.items.map((item) => (
          <tr>
            <td
              style={{
                padding: '0 0 10px',
                fontSize: '16px',
                lineHeight: '1.7',
                color: COLORS.body,
                fontFamily: FONT_STACK,
              }}
            >
              {`• ${item}`}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Button(props: { href: string; label: string }): Html {
  return (
    <table
      role="presentation"
      cellPadding={0}
      cellSpacing={0}
      border={0}
      style={{ margin: '6px 0 18px' }}
    >
      <tr>
        <td style={{ background: COLORS.blue, borderRadius: '10px' }}>
          <a
            href={props.href}
            style={{
              display: 'inline-block',
              padding: '13px 24px',
              fontSize: '16px',
              fontWeight: '600',
              color: '#ffffff',
              textDecoration: 'none',
              fontFamily: FONT_STACK,
            }}
          >
            {props.label}
          </a>
        </td>
      </tr>
    </table>
  );
}

/** The same link in full, for the reader whose client refuses to follow a button. */
export function LinkFallback(props: { label: string; href: string }): Html {
  return (
    <p
      style={{
        ...RESET,
        marginBottom: '14px',
        fontSize: '13px',
        lineHeight: '1.7',
        color: COLORS.muted,
        fontFamily: FONT_STACK,
      }}
    >
      {props.label}
      {/* A URL is Latin text: it is laid out left-to-right and broken anywhere, so a long
          token wraps inside the card instead of running past its edge in an RTL message. */}
      <a
        href={props.href}
        dir="ltr"
        style={{
          display: 'block',
          marginTop: '6px',
          color: COLORS.blue,
          textAlign: 'left',
          wordBreak: 'break-all',
        }}
      >
        {props.href}
      </a>
    </p>
  );
}

/** A labelled block: the contact message echoed back, or a reference number. */
export function Quote(props: { lines: { label: string; value: string }[] }): Html {
  return (
    <table
      role="presentation"
      width="100%"
      cellPadding={0}
      cellSpacing={0}
      border={0}
      style={{
        background: COLORS.quote,
        border: `1px solid ${COLORS.border}`,
        borderRadius: '10px',
        marginBottom: '14px',
      }}
    >
      <tbody>
        {props.lines.map((line) => (
          <tr>
            <td style={{ padding: '12px 14px' }}>
              <div
                style={{
                  fontSize: '12px',
                  letterSpacing: '0.06em',
                  color: COLORS.muted,
                  fontFamily: FONT_STACK,
                }}
              >
                {line.label}
              </div>
              <div
                style={{
                  fontSize: '15px',
                  lineHeight: '1.7',
                  color: COLORS.ink,
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                  fontFamily: FONT_STACK,
                }}
              >
                {line.value}
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
