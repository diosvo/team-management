'use server';

import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { Action, AuditSubject, Resource } from '@/utils/enum';
import { ResponseFactory } from '@/utils/response';

import { recordAudit, toChanges } from '@/lib/audit';

import { getDbErrorMessage } from '@/db/pg-error';
import {
  isPlayerInTeamScope,
  selectPlayerProgression,
  selectTeamProgression,
} from '@/db/progression';
import {
  deleteTestNote,
  insertTestNote,
  selectTestNote,
  selectTypeNote,
  updateTestNote,
} from '@/db/test-note';
import {
  TestNoteSchema,
  type TestNoteSchemaValues,
} from '@/schemas/periodic-testing';

import { withResource } from './auth';
import { revalidate } from './cache';
import { invalidInput } from './input';

const periodicTesting = withResource(Resource.PERIODIC_TESTING);

/** The note a save replaces: by id, else the player's note for the type. */
async function findNote(player_id: string, type_id?: string, note_id?: string) {
  if (note_id) return await selectTestNote(note_id);
  return type_id ? await selectTypeNote(player_id, type_id) : undefined;
}

export const getProgression = periodicTesting(
  'view',
  async function getProgression({ team_id }, type_id: string) {
    return await selectTeamProgression(team_id, type_id);
  },
);

export const getPlayerProgressionById = periodicTesting(
  'view',
  async function getPlayerProgressionById({ team_id }, player_id: string) {
    const progression = await selectPlayerProgression(team_id, player_id);
    if (!progression) notFound();
    return progression;
  },
);

/**
 * Adds or updates a note.
 * - Edits by `note_id`, else the player's note for that test type.
 * - General notes can be several.
 */
export const saveTestNote = periodicTesting(
  ['create', 'edit'],
  async function save(
    user,
    player_id: string,
    input: TestNoteSchemaValues,
    note_id?: string,
  ) {
    const parsed = TestNoteSchema.safeParse(input);
    if (!parsed.success) return await invalidInput();
    const { data } = parsed;

    const t = await getTranslations('actions.testNote');
    try {
      // test_note has no team_id: only annotate players this team can see.
      if (!(await isPlayerInTeamScope(user.team_id, player_id))) {
        return ResponseFactory.error(t('notFound'));
      }

      const values = {
        author_id: user.id,
        content: data.content,
        type_id: data.type_id || null,
        goal: data.type_id && data.goal ? data.goal : null,
      };
      const found = await findNote(player_id, data.type_id, note_id);
      const before = found?.player_id === player_id ? found : undefined;
      const existing = note_id ?? before?.note_id;

      if (existing) {
        await updateTestNote(existing, player_id, values);
      } else {
        await insertTestNote({ player_id, ...values });
      }

      await recordAudit(user, {
        resource: AuditSubject.TEST_NOTE,
        action: existing ? Action.EDIT : Action.CREATE,
        target_id: existing ?? player_id,
        changes: toChanges(before, { player_id, ...values }),
      });

      revalidate.testNotes(player_id);

      return ResponseFactory.success(t(existing ? 'updated' : 'added'));
    } catch (error) {
      const { message } = getDbErrorMessage(error);
      return ResponseFactory.error(message);
    }
  },
);

export const removeTestNote = periodicTesting(
  ['delete'],
  async function remove(user, note_id: string) {
    const t = await getTranslations('actions.testNote');
    try {
      const note = await selectTestNote(note_id);
      if (!note || !(await isPlayerInTeamScope(user.team_id, note.player_id))) {
        return ResponseFactory.error(t('notFound'));
      }

      const [deleted] = await deleteTestNote(note_id, note.player_id);
      if (deleted) revalidate.testNotes(deleted.player_id);

      await recordAudit(user, {
        resource: AuditSubject.TEST_NOTE,
        action: Action.DELETE,
        target_id: note_id,
        changes: toChanges(note),
      });

      return ResponseFactory.success(t('removed'));
    } catch (error) {
      const { message } = getDbErrorMessage(error);
      return ResponseFactory.error(message);
    }
  },
);
