import '../src/tokens.css';
import type { Preview } from '@storybook/react';
const preview: Preview = {
  globalTypes: {
    dir: { description: 'Text direction', toolbar: { items: ['ltr', 'rtl'], dynamicTitle: true } },
  },
  initialGlobals: { dir: 'ltr' },
  decorators: [
    (Story, ctx) => {
      document.documentElement.dir = ctx.globals.dir;
      return Story();
    },
  ],
};
export default preview;
