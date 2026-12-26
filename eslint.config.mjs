import { defineConfig } from 'eslint/config'
import tseslint from 'typescript-eslint'

const sizeLimit = (max) => ['error', { max, skipBlankLines: true, skipComments: true }]

export default defineConfig([
  tseslint.configs.recommended,
  {
    files: ['src/**/*.ts', 'server/**/*.ts'],
    rules: {
      complexity: ['error', 8],
      'max-depth': ['error', 3],
      'max-params': ['error', 3],
      'max-lines': sizeLimit(200),
      'max-lines-per-function': sizeLimit(40),
      'no-warning-comments': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
    },
  },
  { files: ['src/services/mock/seed.ts'], rules: { 'max-lines': 'off' } },
])
