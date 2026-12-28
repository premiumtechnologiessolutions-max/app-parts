import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['prototypes/**', 'packages/assets/**', 'node_modules/**', 'dist/**'] },
  js.configs.recommended,
  {
    rules: {
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-var': 'error',
      'prefer-const': ['error', { destructuring: 'all' }],
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'none' }],
    },
  },
  { files: ['**/*.mjs'], languageOptions: { globals: globals.node } },
  {
    files: [
      'apps/web/public/**/*.js',
      'scripts/studio/*.js',
      'apps/demo/*.js',
      'apps/demo/engine.mjs',
      'apps/demo/test.mjs',
      'apps/demo/stand-ins/crypto.mjs',
    ],
    languageOptions: { globals: globals.browser },
  },
  { files: ['apps/web/public/sw.js'], languageOptions: { globals: globals.serviceworker } },
  {
    files: ['apps/web/public/**', 'packages/domain/src/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'Literal[regex.pattern=/\\(\\?<[=!]/]',
          message: 'iPhones before iOS 16.4 cannot read a lookbehind, and the whole file would fail to load.',
        },
      ],
    },
  },
  // Browser tests hand functions to the page, so both sets of globals are real there.
  { files: ['apps/web/test/**'], languageOptions: { globals: { ...globals.node, ...globals.browser } } },
];
