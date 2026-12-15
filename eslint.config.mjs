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
      '**/public/sw*.js',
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
  {
    // The API's templates are JSX compiled by the API's own factory (`jsxFactory: "h"`
    // in apps/api/tsconfig.json). typescript-eslint does not count the factory
    // identifier as a use, so it is exempted here and nowhere else.
    files: ['apps/api/src/email/templates/**/*.tsx'],
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^h$' },
      ],
    },
  },
);
