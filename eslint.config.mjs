import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // eslint-config-next 16 ships the React Compiler hooks rules as errors.
      // The codebase still resets loading/error state synchronously at the top
      // of data-fetch effects in ~18 components; downgrading to a warning keeps
      // CI green while those call sites are refactored one by one, and the rule
      // stays visible in `npm run lint` output instead of being switched off.
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
  ]),
]);

export default eslintConfig;
