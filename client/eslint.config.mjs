import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import importPlugin from 'eslint-plugin-import';

/** @type {import('eslint').Linter.Config[]} */
export default [
  {
    ignores: [
      'node_modules/**',
      'dist/**',
      '.expo/**',
      'android/**',
      'ios/**',
      'desktop/**',
      'releases/**',
      'screens/**',
      'components/**',
      'lib/**',
      'hooks/**',
      'calls/**',
      'tests/**',
      'scripts/**',
      '**/*.js',
      'App.js',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{js,jsx,ts,tsx}'],
    plugins: {
      import: importPlugin,
    },
    settings: {
      'import/resolver': {
        node: { extensions: ['.js', '.jsx', '.ts', '.tsx'] },
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
      'no-empty': ['error', { allowEmptyCatch: true }],
      'import/no-restricted-paths': [
        'error',
        {
          zones: [
            {
              target: './src/chats',
              from: './src/admin',
              message: 'Consumer chats must not import admin module.',
            },
            {
              target: './src/rooms',
              from: './src/admin',
              message: 'Consumer rooms must not import admin module.',
            },
            {
              target: './src/explore',
              from: './src/admin',
              message: 'Consumer explore must not import admin module.',
            },
            {
              target: './src/drops',
              from: './src/admin',
              message: 'Consumer drops must not import admin module.',
            },
            {
              target: './src/settings',
              from: './src/admin',
              message: 'Consumer settings must not import admin module.',
            },
            {
              target: './src/auth',
              from: './src/admin',
              message: 'Consumer auth must not import admin module.',
            },
            {
              target: './src/shared',
              from: './src/admin',
              message: 'Shared layer must not import admin.',
            },
            {
              target: './src/shared',
              from: './src/chats',
              message: 'Shared must not import feature modules (use injection/callbacks).',
            },
            {
              target: './src/shared',
              from: './src/monetization',
              message: 'Shared must not import monetization.',
            },
          ],
        },
      ],
      'max-lines': [
        'warn',
        {
          max: 600,
          skipBlankLines: true,
          skipComments: true,
        },
      ],
    },
  },
  {
    files: ['src/**/screens/**/*.{ts,tsx}'],
    rules: {
      'max-lines': ['warn', { max: 400, skipBlankLines: true, skipComments: true }],
      '@typescript-eslint/no-require-imports': 'off',
      '@typescript-eslint/prefer-as-const': 'off',
    },
  },
];
