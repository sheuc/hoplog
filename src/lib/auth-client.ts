// Browser side of Better Auth. Same origin, so no base URL is needed.

import { createAuthClient } from 'better-auth/react';

export const authClient = createAuthClient();
