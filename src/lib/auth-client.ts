import { sentinelClient } from '@better-auth/infra/client';
import {
  customSessionClient,
  inferAdditionalFields,
} from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';

import type auth from './auth';

type Auth = typeof auth;

export default createAuthClient({
  plugins: [
    inferAdditionalFields<Auth>(),
    customSessionClient<Auth>(),
    // Device fingerprint for Sentinel; solves its proof-of-work challenges.
    ...(process.env.NODE_ENV === 'production' &&
    process.env.NEXT_PUBLIC_AUTH_INFRA !== 'off'
      ? [
          sentinelClient({
            identifyUrl: process.env.NEXT_PUBLIC_SENTINEL_IDENTIFY_URL,
            autoSolveChallenge: true,
            identifyOptions: {
              timeout: 5000, // 5 seconds
            },
          }),
        ]
      : []),
  ],
});
