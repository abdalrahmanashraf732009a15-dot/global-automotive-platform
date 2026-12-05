import '../src/tokens.css';
import type { Preview } from '@storybook/react';

/**
 * WERKS is a dark-only palette.
 *
 * Every colour token in `src/tokens.css` is measured against the #0B0C0D page
 * surface, and the application never renders these components on a light
 * surface. Storybook's own default canvas is white, which measures the palette
 * out of its context: the design's light foreground (#f3f3f1) and its dimmed
 * grey (#8c9299) are built for #0B0C0D and cannot reach 4.5:1 on #ffffff.
 *
 * So the canvas here is the real page surface. This is not a way of hiding a
 * contrast failure: no colour in a component is overridden, and if any of these
 * components ever has to render on a light surface, that is a real defect to
 * fix rather than something this background can cover. See the "Palette /
 * DarkSurfaceOnly" story for the measured pairs.
 */
const WERKS_SURFACE = '#0B0C0D';
const WERKS_FOREGROUND = '#f3f3f1';

/**
 * The application's base element rule (apps/web/src/app/globals.css:112) is not
 * part of the token sheet, so a Storybook canvas without it measures anchors in
 * the browser's default link blue (#0000ee, 2.08:1 on #0B0C0D) rather than in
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
      document.documentElement.style.background = WERKS_SURFACE;
      document.body.style.background = WERKS_SURFACE;
      document.body.style.color = WERKS_FOREGROUND;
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
