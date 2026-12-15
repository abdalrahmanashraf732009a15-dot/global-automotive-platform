import '../src/tokens.css';
import type { Preview } from '@storybook/react';

/**
 * The canvas follows the palette; it does not pin a surface of its own.
 *
 * Every colour in `src/tokens.css` is measured against the tokens it is drawn on
 * (`--gap-bg` for the page, `--gap-surface` for a card), and every component
 * takes its colours from those tokens. A canvas fixed to a literal surface
 * measures the components against a colour the palette does not own: it was
 * #0B0C0D here, left from the earlier dark identity, and against today's light
 * palette that turned every label into a 1.13:1 pair and every dimmed line into
 * 3.27:1. axe reported those as the components' failures, which is what a canvas
 * out of step with the palette always looks like.
 *
 * So the canvas reads the page surface and the page foreground from the tokens.
 * This is not a way of hiding a contrast failure: no colour in a component is
 * overridden, and a component that does not clear its contrast on the real page
 * still fails here. The "Palette" stories measure the tokens themselves.
 */
const CANVAS_BG = 'var(--gap-bg)';
const CANVAS_FG = 'var(--gap-fg)';

/**
 * The application's base element rule (apps/web/src/app/globals.css) is not part
 * of the token sheet, so a Storybook canvas without it measures anchors in the
 * browser's default link blue rather than in the app's inherited foreground.
 * Mirroring that one rule keeps the canvas honest; no component style is
 * overridden here.
 */
const BASE_CSS = 'a { color: inherit; text-decoration: none; }';

const preview: Preview = {
  globalTypes: {
    dir: { description: 'Text direction', toolbar: { items: ['ltr', 'rtl'], dynamicTitle: true } },
  },
  initialGlobals: { dir: 'ltr' },
  decorators: [
    (Story, ctx) => {
      document.documentElement.dir = ctx.globals.dir;
      document.documentElement.style.background = CANVAS_BG;
      document.body.style.background = CANVAS_BG;
      document.body.style.color = CANVAS_FG;
      document.body.style.margin = '0';
      document.body.style.padding = '1rem';
      if (!document.getElementById('gap-base-css')) {
        const style = document.createElement('style');
        style.id = 'gap-base-css';
        style.textContent = BASE_CSS;
        document.head.appendChild(style);
      }
      return Story();
    },
  ],
};
export default preview;
