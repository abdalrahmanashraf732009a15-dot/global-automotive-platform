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
      'tools/**/*.mjs',
      /* The root scripts/ tree is linted (see the Node-CLI block below); the app- and
         package-level script folders keep the treatment they had, because they are a separate
         body of work that was never part of this review. The old pattern here was the blanket
         "scripts anywhere", which hid the gate, the validator and their tests along with
         everything else. */
      'apps/**/scripts/**/*.mjs',
      'packages/**/scripts/**/*.mjs',
      '**/public/sw*.js',
      // generated esbuild bundle of tools/real-device/app.js (the source is linted)
      'apps/web/public/real-device/app.js',
      '**/*.cjs',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    /* The catalogue's Node CLIs: the sourcing scripts in data/3d-sourcing and the gate, the
       row builder and their tests in scripts/. They ship nothing, but they decide what enters
       the catalogue, so the linter reads them like shipped code (order 19 Dec 2026 §4). Both
       folders used to be blanket-ignored, which meant a new script there was read by nothing
       at all — the gate and the validator this review is about among them. Node's globals are
       declared here because the repo carries no globals package, and the list is the one these
       scripts use. */
    files: ['data/3d-sourcing/**/*.mjs', 'scripts/**/*.mjs'],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
      globals: {
        AbortController: 'readonly',
        AbortSignal: 'readonly',
        Buffer: 'readonly',
        clearInterval: 'readonly',
        clearTimeout: 'readonly',
        console: 'readonly',
        fetch: 'readonly',
        performance: 'readonly',
        process: 'readonly',
        setInterval: 'readonly',
        setTimeout: 'readonly',
        structuredClone: 'readonly',
        TextDecoder: 'readonly',
        TextEncoder: 'readonly',
        URL: 'readonly',
        URLSearchParams: 'readonly',
      },
    },
  },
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
