import { toNextJsHandler } from 'better-auth/next-js';

import { ApiGuard } from '@/utils/enum';

import { apiRoute } from '@/lib/api-route';
import auth from '@/lib/auth';

// better-auth guards each of its own endpoints (sign-in is public by nature).
const handler = toNextJsHandler(auth.handler);

type Context = RouteContext<'/api/auth/[...all]'>;

export const GET = apiRoute<Context>(ApiGuard.PUBLIC, handler.GET);
export const POST = apiRoute<Context>(ApiGuard.PUBLIC, handler.POST);
