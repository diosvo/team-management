import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { ApiGuard, enumValues } from '@/utils/enum';

/**
 * The proxy skips `/api`, so a route handler is unguarded unless it is built
 * with `apiRoute` (src/lib/api-route.ts). This test fails for any exported
 * HTTP method that bypasses it, including routes nobody wrote a test for.
 */

const API_DIR = join(process.cwd(), 'src/app/api');
const METHODS = 'GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS';

/** `ApiGuard.SESSION`, `ApiGuard.CRON`, … — the only accepted first arguments. */
const GUARDS = enumValues(ApiGuard).map(
  (guard) => `ApiGuard.${guard.toUpperCase()}`,
);

const routeFiles = readdirSync(API_DIR, { recursive: true, encoding: 'utf8' })
  .filter((file) => /(^|\/)route\.(ts|tsx|js)$/.test(file))
  .map((file) => join(API_DIR, file));

/** Exported methods that are not `export const METHOD = apiRoute(...)`. */
function unguardedExports(source: string): Array<string> {
  const problems: Array<string> = [];

  for (const [, name] of source.matchAll(
    new RegExp(`export\\s+(?:async\\s+)?function\\s+(${METHODS})\\b`, 'g'),
  )) {
    problems.push(`${name} is a plain function`);
  }

  for (const [, value] of source.matchAll(
    new RegExp(`export\\s+const\\s+(?:${METHODS})\\s*=\\s*([^\\n]*)`, 'g'),
  )) {
    if (!/^apiRoute\b/.test(value!)) problems.push(`= ${value!.trim()}`);
  }

  if (/export\s+(?:const|let|var)\s*\{/.test(source)) {
    problems.push('destructured export');
  }

  for (const [, names] of source.matchAll(/export\s*\{([^}]*)\}/g)) {
    if (new RegExp(`\\b(${METHODS})\\b`).test(names!)) {
      problems.push(`re-export { ${names!.trim()} }`);
    }
  }

  for (const [, guard] of source.matchAll(
    /apiRoute(?:<[^(]*>)?\(\s*([^,)]+)/g,
  )) {
    if (!GUARDS.includes(guard!.trim()))
      problems.push(`guard ${guard!.trim()}`);
  }

  return problems;
}

describe('API route guard', () => {
  test('finds the route handlers', () => {
    expect(routeFiles.length).toBeGreaterThan(0);
  });

  test.each(routeFiles.map((file) => [relative(process.cwd(), file), file]))(
    '%s exports only apiRoute handlers',
    (_, file) => {
      const source = readFileSync(file, 'utf8');

      expect(source).toMatch(
        new RegExp(`export\\s+const\\s+(${METHODS})\\s*=\\s*apiRoute\\b`),
      );
      expect(unguardedExports(source)).toEqual([]);
    },
  );

  test.each([
    ['export async function GET() {}', ['GET is a plain function']],
    ['export function POST() {}', ['POST is a plain function']],
    ['export const GET = handler;', ['= handler;']],
    [
      'export const { GET, POST } = toNextJsHandler(h);',
      ['destructured export'],
    ],
    ['export { GET } from "./x";', ['re-export { GET }']],
    ['export { helper };', []],
    ["export const GET = apiRoute('public', h);", ["guard 'public'"]],
    ['export const GET = apiRoute(ApiGuard.PUBLIC, h);', []],
    ['export const GET = apiRoute<Ctx>(\n  ApiGuard.SESSION,', []],
    ['export const POST = apiRoute(ApiGuard.SIGNED, verify, h);', []],
  ])('flags %s', (source, expected) => {
    expect(unguardedExports(source)).toEqual(expected);
  });
});
