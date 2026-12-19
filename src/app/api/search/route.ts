import { createFromSource } from 'fumadocs-core/search/server';

import { ApiGuard } from '@/utils/enum';

import { apiRoute } from '@/lib/api-route';

import { source } from '@/app/docs/_lib/source';

// Built once from static MDX: one index per language
export const dynamic = 'force-static';

const server = createFromSource(source);

export const GET = apiRoute(ApiGuard.PUBLIC, () => server.staticGET());
