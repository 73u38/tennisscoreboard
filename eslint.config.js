// ESLint (npm run lint): catches real bugs (undefined names, hooks called conditionally, unused code). Style is not checked.
import js from '@eslint/js'
import globals from 'globals'
import react from 'eslint-plugin-react'
import hooks from 'eslint-plugin-react-hooks'

export default [
  { ignores: ['dist/', 'android/', 'ios/', 'node_modules/', 'functions/node_modules/', 'backups/', 'coverage/'] },
  js.configs.recommended,
  { linterOptions: { reportUnusedDisableDirectives: 'off' } },
  {
    files: ['**/*.{js,jsx,mjs}'],
    languageOptions: {
      ecmaVersion: 'latest', sourceType: 'module',
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.browser, ...globals.node, __APP_VERSION__: 'readonly', __PUSH__: 'readonly' },
    },
    plugins: { react, 'react-hooks': hooks },
    settings: { react: { version: '18' } },
    rules: {
      'react/jsx-uses-vars': 'error', 'react/jsx-uses-react': 'off', 'react/jsx-key': 'warn', 'react/jsx-no-undef': 'error',
      'react-hooks/rules-of-hooks': 'error', 'react-hooks/exhaustive-deps': 'off',
      'no-unused-vars': ['warn', { args: 'none', ignoreRestSiblings: true, caughtErrors: 'none' }],
      'no-empty': ['warn', { allowEmptyCatch: true }],
    },
  },
  { files: ['tests/**', 'rules/**'], languageOptions: { globals: { ...globals.vitest } } },
]
