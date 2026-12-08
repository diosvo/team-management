import { NextResponse } from 'next/server';

import { DRIVE_ID_PATTERN } from '@/utils/drive';
import { ApiGuard } from '@/utils/enum';

import { apiRoute } from '@/lib/api-route';
import { driveParents, streamDriveFile } from '@/lib/drive';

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
export const GET = apiRoute<RouteContext<'/api/drive/[id]'>>(
  ApiGuard.SESSION,
  async (req, { user, params }) => {
    const { id } = await params;
    if (!DRIVE_ID_PATTERN.test(id)) {
      return NextResponse.json({ error: 'Invalid Drive id' }, { status: 400 });
    }

    // 404 rather than 403, so the route doesn't confirm other teams' files
    const notFound = () =>
      NextResponse.json({ error: 'Drive file unavailable' }, { status: 404 });

    if (!(await ownsDriveFile(user.team_id, id))) return notFound();

    const stream = await streamDriveFile(id, req.headers.get('range'));

    return stream ?? notFound();
  },
);
