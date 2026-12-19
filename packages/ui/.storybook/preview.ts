import '../src/tokens.css';
import type { Preview } from '@storybook/react';

/**
 * The canvas is the surface the app actually renders on.
 *
 * The identity in `src/tokens.css` is the light VISION palette: the page is
 * --gap-bg (#F0F3F8), the ink is --gap-fg (#0B1B33), cards are white. This file
 * still painted the retired dark WERKS canvas (#0B0C0D) with the retired light
 * foreground (#f3f3f1) on it, so every story was measured on a surface the app
 * never renders: the text-field labels measured 1.13:1 (dark ink on a dark
 * canvas) and the palette captions 3.27:1, and axe reported both as contrast
 * failures in components that clear AA on the real page (--gap-fg on --gap-bg
 * is 15.49:1, measured in the token sheet).
 *
 * So the canvas follows the token sheet now instead of a hard-coded pair: the
 * background is var(--gap-bg) and the inherited ink var(--gap-fg). A component
 * that cannot pass on this surface has a real defect, and this canvas shows it
 * rather than covering it. The one dark surface in the identity, the studio
 * stage, is documented on its own in Palette / DarkSurfaceOnly.
 */
const CANVAS_SURFACE = 'var(--gap-bg)';
const CANVAS_FOREGROUND = 'var(--gap-fg)';

/**
 * The application's base element rule (apps/web/src/app/globals.css:112) is not
 * part of the token sheet, so a Storybook canvas without it measures anchors in
 * the browser's default link blue (#0000ee, 2.08:1 on the page) rather than in
 * the app's inherited foreground. Mirroring that one rule keeps the canvas
 * honest; no component style is overridden here.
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
      document.documentElement.style.background = CANVAS_SURFACE;
      document.body.style.background = CANVAS_SURFACE;
      document.body.style.color = CANVAS_FOREGROUND;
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
