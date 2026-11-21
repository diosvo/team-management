import { type NextRequest, NextResponse } from 'next/server';

import { DRIVE_ID_PATTERN } from '@/utils/drive';

import { driveParents, streamDriveFile } from '@/lib/drive';

import { verifySession } from '@/actions/auth';
import { isTeamDriveItem } from '@/db/document';

/**
 * A file belongs to the member's team when the team links it directly (a
 * video document) or links the folder it sits in (an album).
 */
async function ownsDriveFile(team_id: string, file_id: string) {
  if (await isTeamDriveItem(team_id, [file_id])) return true;
  return isTeamDriveItem(team_id, await driveParents(file_id));
}

/**
 * Stream public Drive videos to signed-in users.
 * - Keep the API key on the server.
 * - Support native `<video>` playback and `Range` requests.
 */
export async function GET(
  req: NextRequest,
  ctx: RouteContext<'/api/drive/[id]'>,
) {
  const session = await verifySession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await ctx.params;
  if (!DRIVE_ID_PATTERN.test(id)) {
    return NextResponse.json({ error: 'Invalid Drive id' }, { status: 400 });
  }

  // 404 rather than 403, so the route doesn't confirm other teams' files
  const notFound = () =>
    NextResponse.json({ error: 'Drive file unavailable' }, { status: 404 });

  if (!(await ownsDriveFile(session.user.team_id, id))) return notFound();

  const stream = await streamDriveFile(id, req.headers.get('range'));

  return stream ?? notFound();
}
