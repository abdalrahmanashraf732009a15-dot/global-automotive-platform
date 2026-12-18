import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/.next/**',
      '**/coverage/**',
      '**/node_modules/**',
      '**/storybook-static/**',
      '**/next-env.d.ts',
      '**/scripts/**/*.mjs',
      'tools/**/*.mjs',
      // catalogue build scripts: Node CLIs, not shipped code (same treatment as tools/)
      'data/3d-sourcing/**/*.mjs',
      '**/public/sw-*.js',
      // generated esbuild bundle of tools/real-device/app.js (the source is linted)
      'apps/web/public/real-device/app.js',
      '**/*.cjs',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['tools/real-device/app.js'],
    languageOptions: {
      globals: {
        window: 'readonly',
        document: 'readonly',
        navigator: 'readonly',
        performance: 'readonly',
        location: 'readonly',
        screen: 'readonly',
        innerWidth: 'readonly',
        innerHeight: 'readonly',
        devicePixelRatio: 'readonly',
        requestAnimationFrame: 'readonly',
        setTimeout: 'readonly',
        fetch: 'readonly',
        URL: 'readonly',
        URLSearchParams: 'readonly',
        atob: 'readonly',
        Blob: 'readonly',
        Uint8Array: 'readonly',
      },
    },
  },
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
);
