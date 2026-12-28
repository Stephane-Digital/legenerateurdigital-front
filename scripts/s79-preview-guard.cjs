'use strict';
// Strict preview-only build: never publish or connect to a production API.
const expected = {
  VERCEL_ENV: 'preview',
  VERCEL_GIT_COMMIT_REF: 'release/s7.9-certified',
  NEXT_PUBLIC_API_URL: 'https://lgd-trial-shield-backend-test.onrender.com',
  NEXT_PUBLIC_API_BASE_URL: 'https://lgd-trial-shield-backend-test.onrender.com',
  NEXT_PUBLIC_LGD_ALEX_COMMANDS: 'true',
  NEXT_PUBLIC_LGD_ALEX_INTERTOOLS: 'true',
  NEXT_PUBLIC_LGD_ALEX_INTERTOOLS_STRATEGY: 'true',
};
const mismatches = Object.keys(expected).filter(key => process.env[key] !== expected[key]);
if (mismatches.length) {
  console.error('S7.9 Preview build refused: ' + mismatches.join(', '));
  process.exit(1);
}
console.log('S7.9 Preview only: exact branch, isolated TEST backend, flags verified.');
